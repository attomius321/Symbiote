// Measures normal mode's wires on this repository's real records, read only:
// `node spikes/normal-live-design/measure.mjs [--at=<ISO>] [--scan=<day>] [--json]`.
// With no option it prints the wire table's counts; `--scan=2026-11-19` lists the day's moments
// with the most agents in a turn at once, and what else held then (a plan waiting, a merge
// running, Nucleus starting work); `--at=<ISO>` prints every open workspace's state at that moment,
// the merge queue's and Nucleus's, as the takes draw them (`--json` for states.js).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const ROOT = process.env.SYMBIOTE_RECORDS ?? '/home/anton/projects/Symbiote/symbiote';
const STATE =
  process.env.SYMBIOTE_STATE ?? `${homedir()}/.cache/symbiote/state/Symbiote-e8cf43a060b0`;
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  }),
);

const jsonl = (file) =>
  existsSync(file)
    ? readFileSync(file, 'utf8')
        .split('\n')
        .filter(Boolean)
        .flatMap((l) => {
          try {
            return [JSON.parse(l)];
          } catch {
            return [];
          }
        })
    : [];
const walk = (dir, ext) =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true })
        .filter((f) => f.endsWith(ext))
        .map((f) => path.join(dir, f))
    : [];
const branchOf = (dir, file, ext) => path.relative(dir, file).slice(0, -ext.length);
const t = (iso) => Date.parse(iso);

// ---------- The records ----------

const workspaces = new Map();
for (const f of walk(`${ROOT}/workspaces`, '.json')) {
  const w = JSON.parse(readFileSync(f, 'utf8'));
  workspaces.set(w.branch, w);
}
const threads = new Map();
for (const f of walk(`${ROOT}/threads`, '.jsonl'))
  threads.set(branchOf(`${ROOT}/threads`, f, '.jsonl'), jsonl(f));
const activity = new Map();
for (const f of walk(`${ROOT}/activity`, '.jsonl'))
  activity.set(branchOf(`${ROOT}/activity`, f, '.jsonl'), jsonl(f));
const reviews = [];
for (const f of walk(`${ROOT}/reviews`, '.json')) {
  const r = JSON.parse(readFileSync(f, 'utf8'));
  for (const v of r.verdicts ?? []) reviews.push({ branch: r.branch, ...v });
}
const merges = existsSync(`${STATE}/merges.json`)
  ? JSON.parse(readFileSync(`${STATE}/merges.json`, 'utf8')).merges
  : [];
// Nucleus's tool calls. Each Symbiote tool call is written twice, by Claude Code's hook
// (`mcp__symbiote__x`) and by Symbiote's MCP server (`x`), with ids of their own: the server's
// copy is dropped when the hook's is within 2 s.
const nucleusAll = [
  ...jsonl(`${ROOT}/nucleus-activity.1.jsonl`),
  ...jsonl(`${ROOT}/nucleus-activity.jsonl`),
];
// Its conversation is in the same files: your prompts, its reports, notices, starts and ends.
const nucleusThread = nucleusAll.filter((l) => l.kind);
const hooked = nucleusAll.filter((l) => l.phase && l.tool.startsWith('mcp__symbiote__'));
const nucleus = nucleusAll.filter(
  (l) =>
    l.phase &&
    l.tool.startsWith('mcp__') ||
    /^[A-Z]/.test(l.tool) ||
    !hooked.some(
      (h) =>
        h.tool === `mcp__symbiote__${l.tool}` &&
        h.phase === l.phase &&
        Math.abs(t(h.at) - t(l.at)) < 2000,
    ),
);
const QUIET = 20 * 60_000;
const short = (tool) => tool.replace(/^mcp__symbiote__/, '');

// ---------- The wire table's counts ----------

function counts() {
  const kinds = {};
  const notices = {};
  const sentBy = {};
  const origins = {};
  let asksQuestion = 0;
  let asksTool = 0;
  for (const lines of threads.values())
    for (const l of lines) {
      kinds[l.kind] = (kinds[l.kind] ?? 0) + 1;
      if (l.kind === 'notice') notices[l.type] = (notices[l.type] ?? 0) + 1;
      if (l.kind === 'sent') sentBy[l.by ?? '?'] = (sentBy[l.by ?? '?'] ?? 0) + 1;
      if (l.kind === 'asks') l.tool === 'AskUserQuestion' ? asksQuestion++ : asksTool++;
      if (l.kind === 'prompt') origins[promptOrigin(l.text)] = (origins[promptOrigin(l.text)] ?? 0) + 1;
    }
  let tools = 0;
  let toolEnds = 0;
  for (const lines of activity.values())
    for (const l of lines) l.phase === 'start' ? tools++ : toolEnds++;
  const verdicts = {};
  for (const v of reviews) verdicts[v.event] = (verdicts[v.event] ?? 0) + 1;
  const mergeStates = {};
  for (const m of merges) mergeStates[m.state] = (mergeStates[m.state] ?? 0) + 1;
  const nTools = {};
  for (const l of nucleus) if (l.phase === 'start') nTools[short(l.tool)] = (nTools[short(l.tool)] ?? 0) + 1;
  const ws = [...workspaces.values()];
  // A plan sent for the OK: a plan-first workspace's first report, before its second prompt.
  let plans = 0;
  for (const w of ws) {
    if (!w.planFirst) continue;
    const lines = threads.get(w.branch) ?? [];
    const firstReport = lines.findIndex((l) => l.kind === 'report');
    if (firstReport >= 0) plans++;
  }
  return {
    records: {
      workspaces: ws.length,
      open: ws.filter((w) => !w.finished).length,
      viaNucleus: ws.filter((w) => w.via === 'nucleus').length,
      viaMcp: ws.filter((w) => w.via && w.via !== 'nucleus').length,
      planFirst: ws.filter((w) => w.planFirst).length,
      hive: ws.filter((w) => w.hive).length,
      merged: ws.filter((w) => w.merged).length,
      threads: threads.size,
      activityFiles: activity.size,
    },
    threadKinds: kinds,
    notices,
    sentBy,
    asks: { question: asksQuestion, tool: asksTool },
    prompts: origins,
    plansSent: plans,
    toolCalls: { started: tools, ended: toolEnds },
    verdicts,
    merges: { kept: merges.length, states: mergeStates, first: merges[0]?.queued },
    nucleus: {
      thread: nucleusThread
        .filter((l) => l.kind !== 'confirm')
        .reduce((c, l) => ({ ...c, [l.kind]: (c[l.kind] ?? 0) + 1 }), {}),
      prompts: nucleusThread
        .filter((l) => l.kind === 'prompt')
        .reduce((c, l) => ({ ...c, [promptOrigin(l.text)]: (c[promptOrigin(l.text)] ?? 0) + 1 }), {}),
      // Its Symbiote calls that change something wait for your Confirm in Symbiote.
      confirms: nucleusThread
        .filter((l) => l.kind === 'confirm')
        .reduce((c, l) => {
          const k = `${l.tool} ${l.answer ?? l.stage}`;
          return { ...c, [k]: (c[k] ?? 0) + 1 };
        }, {}),
      calls: nucleus.filter((l) => l.phase === 'start').length,
      first: nucleus[0]?.at,
      last: nucleus.at(-1)?.at,
      tools: Object.fromEntries(Object.entries(nTools).sort((a, b) => b[1] - a[1])),
    },
  };
}

// ---------- A workspace's state at a moment ----------

/**
 * What a workspace was doing at `at`, from its thread and activity alone (as the stream would
 * read them): in a turn (since its prompt, its last tool call), waiting for you (a plan, a
 * question, a permission, a report), or idle.
 */
function stateAt(w, at) {
  const T = t(at);
  if (t(w.created) > T) return null;
  if (w.finished && t(w.finished) <= T) return null;
  const lines = (threads.get(w.branch) ?? []).filter((l) => t(l.at) <= T);
  const acts = (activity.get(w.branch) ?? []).filter((l) => t(l.at) <= T);
  const last = (k) => lines.findLast((l) => k.includes(l.kind));
  const prompt = last(['prompt']);
  const report = last(['report']);
  const ended = last(['end']);
  const ask = last(['asks']);
  const notice = last(['notice']);
  const prompts = lines.filter((l) => l.kind === 'prompt').length;
  const reports = lines.filter((l) => l.kind === 'report').length;
  const tool = acts.findLast((l) => l.phase === 'start');
  const toolEnd = tool && acts.find((l) => l.id === tool.id && l.phase === 'end');
  const verdict = reviews
    .filter((v) => v.branch === w.branch && t(v.at) <= T)
    .sort((a, b) => t(a.at) - t(b.at))
    .at(-1);
  const merge = merges.find(
    (m) => m.branch === w.branch && t(m.queued) <= T && t(m.updated) > T,
  );
  const base = {
    branch: w.branch,
    title: w.title,
    kind: w.kind,
    via: w.via,
    planFirst: w.planFirst,
    model: w.agent?.model,
    effort: w.agent?.effort,
    created: w.created,
    prompts,
    reports,
  };
  const after = (a, b) => a && (!b || t(a.at) > t(b.at));
  const landed = merges.find((m) => m.branch === w.branch && m.landed && t(m.updated) <= T);
  if (landed) return { ...base, state: 'landed', since: landed.updated };
  if (merge) return { ...base, state: 'merging', since: merge.queued, merge: mergeAt(merge, at) };
  if (after(prompt, report) && !after(ended, prompt)) {
    // In a turn; a question or a permission asked in it waits for you.
    if (after(ask, prompt) && !acts.some((l) => t(l.at) > t(ask.at) && l.phase === 'start'))
      return {
        ...base,
        state: ask.tool === 'AskUserQuestion' ? 'asked' : 'permission',
        since: ask.at,
        what: ask.tool === 'AskUserQuestion' ? ask.questions?.[0]?.question : ask.tool,
      };
    if (after(notice, prompt) && notice.type === 'permission_prompt')
      return { ...base, state: 'permission', since: notice.at, what: notice.message };
    // A turn with no prompt or tool call for 20 min is not live: its session ended unrecorded.
    const lastAct = Math.max(t(prompt.at), tool ? t(tool.at) : 0);
    if (T - lastAct > QUIET) return { ...base, state: 'idle', since: new Date(lastAct).toISOString() };
    return {
      ...base,
      state: 'turn',
      since: prompt.at,
      tool: tool && {
        name: tool.tool,
        subject: tool.subject ?? tool.about,
        about: tool.about,
        at: tool.at,
        running: !toolEnd,
      },
      tools: acts.filter((l) => l.phase === 'start' && t(l.at) >= t(prompt.at)).length,
    };
  }
  if (report && after(report, prompt)) {
    const plan = w.planFirst && prompts === 1 && reports >= 1;
    return {
      ...base,
      state: verdict && t(verdict.at) > t(report.at) ? `verdict:${verdict.event}` : plan ? 'plan' : 'report',
      since: report.at,
      text: report.text?.slice(0, 600),
    };
  }
  return { ...base, state: 'idle', since: (ended ?? prompt ?? { at: w.created }).at };
}

function mergeAt(m, at) {
  const T = t(at);
  const started = m.check?.started && t(m.check.started) <= T;
  let step;
  if (started) {
    let s = t(m.check.started);
    for (const st of m.check.steps ?? []) {
      if (s + st.ms > T) {
        step = { command: st.command, since: new Date(s).toISOString() };
        break;
      }
      s += st.ms;
    }
  }
  return {
    queued: m.queued,
    phase: started ? 'checking' : 'queued',
    ...(step ? { step } : {}),
    commands: m.check?.commands,
    conflicts: m.conflicts ? true : undefined,
  };
}

function nucleusAt(at, minutes = 10) {
  const T = t(at);
  return nucleus
    .filter((l) => l.phase === 'start' && t(l.at) <= T && t(l.at) > T - minutes * 60_000)
    .map((l) => {
      const end = nucleus.find((e) => e.id === l.id && e.phase === 'end');
      let input = l.input ?? l.subject;
      return {
        at: l.at,
        tool: short(l.tool),
        about: l.about,
        subject: typeof input === 'string' ? input.slice(0, 200) : input,
        output: end?.output?.slice(0, 300),
      };
    });
}

/** Nucleus at `at`: in a turn (your prompt not yet answered) or waiting, and its last report. */
function nucleusTurnAt(at) {
  const T = t(at);
  const lines = nucleusThread.filter((l) => t(l.at) <= T);
  const prompt = lines.findLast((l) => l.kind === 'prompt');
  const report = lines.findLast((l) => l.kind === 'report');
  const turn = prompt && (!report || t(prompt.at) > t(report.at));
  return {
    state: turn ? 'turn' : 'waiting',
    prompt: prompt && { at: prompt.at, text: prompt.text?.slice(0, 300) },
    report: report && { at: report.at, text: report.text?.slice(0, 300) },
  };
}

function momentAt(at) {
  const open = [...workspaces.values()].filter((w) => !w.hive).map((w) => stateAt(w, at)).filter(Boolean);
  return {
    at,
    workspaces: open.filter((s) => s.state !== 'idle' || t(at) - t(s.since) < 6 * 3600_000),
    idle: open.filter((s) => s.state === 'idle').length,
    queue: merges
      .filter((m) => t(m.queued) <= t(at) && t(m.updated) > t(at))
      .map((m) => ({ branch: m.branch, ...mergeAt(m, at) })),
    landedToday: merges.filter(
      (m) => m.landed && t(m.updated) <= t(at) && m.updated.slice(0, 10) === at.slice(0, 10),
    ).length,
    nucleus: { ...nucleusTurnAt(at), calls: nucleusAt(at) },
  };
}

// ---------- The day's moments ----------

function scan(day) {
  const from = t(`${day}T00:00:00Z`);
  const rows = [];
  for (let T = from; T < from + 86_400_000; T += 30_000) {
    const at = new Date(T).toISOString();
    const open = [...workspaces.values()].filter((w) => !w.hive).map((w) => stateAt(w, at)).filter(Boolean);
    const turns = open.filter((s) => s.state === 'turn').length;
    const you = open.filter((s) => ['plan', 'asked', 'permission', 'report'].includes(s.state));
    const plan = open.filter((s) => s.state === 'plan').length;
    const merging = merges.filter((m) => t(m.queued) <= T && t(m.updated) > T).length;
    const starts = nucleusAt(at, 5).filter((n) => n.tool === 'start_workspace').length;
    rows.push({ at, turns, you: you.length, plan, merging, starts });
  }
  return rows;
}

// ---------- A moment as the takes draw it (`--export`) ----------

const HOME = homedir();
const shortHome = (text) => (text ?? '').split(HOME).join('~');
const { callKind } = await import('../../packages/viewer/src/workspaces/activity/classify.ts').catch(
  () => ({ callKind: () => null }),
);

/**
 * Where a thread's prompt came from: the brief; a background task's notification (Claude Code's
 * `<task-notification>`); a message Symbiote sent (`<agent-message>`, its `sent` record names
 * Nucleus, the merger or Hive); else typed by you.
 */
function promptOrigin(text) {
  const s = String(text ?? '');
  if (s.startsWith('You are starting')) return 'start';
  if (s.startsWith('<task-notification')) return 'task';
  if (s.startsWith('<agent-message')) return 'sent';
  return 'you';
}

/** Who sent a prompt: its origin, and for a sent one, who sent it. */
function promptBy(lines, prompt, index) {
  if (index === 0) return 'start';
  const origin = promptOrigin(prompt.text);
  if (origin !== 'you' && origin !== 'sent') return origin;
  const sent = lines
    .slice(0, index)
    .findLast((l) => l.kind === 'sent' && t(prompt.at) - t(l.at) < 5000);
  return sent?.by ?? (origin === 'sent' ? 'symbiote' : 'you');
}

function exportWorkspace(s, at) {
  const T = t(at);
  const w = workspaces.get(s.branch);
  const lines = (threads.get(s.branch) ?? []).filter((l) => t(l.at) <= T);
  const prompts = lines.filter((l) => l.kind === 'prompt');
  const lastPrompt = prompts.at(-1);
  const acts = (activity.get(s.branch) ?? []).filter((l) => t(l.at) <= T);
  const calls = acts
    .filter((l) => l.phase === 'start' && t(l.at) > T - 60 * 60_000)
    .map((l) => {
      const end = acts.find((e) => e.id === l.id && e.phase === 'end');
      return {
        at: l.at,
        tool: l.tool,
        kind: callKind(l) ?? 'other',
        about: shortHome(l.about ?? '').slice(0, 90),
        subject: shortHome(l.subject ?? '').replace(`${w.worktree}/`, '').slice(0, 90),
        ms: end ? end.ms ?? t(end.at) - t(l.at) : undefined,
        running: !end,
      };
    });
  // The hour as segments of one state each, from 30 s samples.
  const segments = [];
  for (let u = T - 60 * 60_000; u <= T; u += 30_000) {
    const st = stateAt(w, new Date(u).toISOString());
    const state = st ? st.state.replace(/^verdict:.*/, 'approved') : 'none';
    const last = segments.at(-1);
    if (last && last.state === state) last.to = new Date(u).toISOString();
    else segments.push({ state, from: new Date(u).toISOString(), to: new Date(u).toISOString() });
  }
  const marks = lines
    .filter((l) => t(l.at) > T - 60 * 60_000 && ['prompt', 'report', 'asks', 'sent'].includes(l.kind))
    .map((l) => ({
      at: l.at,
      kind: l.kind,
      ...(l.kind === 'prompt' ? { by: promptBy(lines, l, lines.indexOf(l) === lines.findIndex((x) => x.kind === 'prompt') ? 0 : lines.indexOf(l)) } : {}),
      ...(l.kind === 'sent' ? { by: l.by } : {}),
    }));
  const verdicts = reviews
    .filter((v) => v.branch === s.branch && t(v.at) <= T && t(v.at) > T - 60 * 60_000)
    .map((v) => ({ at: v.at, kind: 'verdict', event: v.event }));
  return {
    ...s,
    text: s.text ? shortHome(s.text).slice(0, 400) : undefined,
    what: s.what ? shortHome(s.what).slice(0, 200) : undefined,
    prompt: lastPrompt && {
      at: lastPrompt.at,
      by: promptBy(lines, lastPrompt, prompts.length === 1 ? 0 : lines.indexOf(lastPrompt)),
      text: shortHome(lastPrompt.text ?? '').slice(0, 200),
    },
    calls,
    segments,
    marks: [...marks, ...verdicts].sort((a, b) => t(a.at) - t(b.at)),
  };
}

function exportMoment(at) {
  const m = momentAt(at);
  const T = t(at);
  const nucleusCalls = nucleus
    .filter((l) => l.phase === 'start' && t(l.at) <= T && t(l.at) > T - 60 * 60_000)
    .map((l) => ({
      at: l.at,
      tool: short(l.tool),
      kind: l.tool.startsWith('mcp__') || !/^[A-Z]/.test(l.tool) ? 'symbiote' : callKind(l) ?? 'other',
      about: shortHome(l.about ?? '').slice(0, 90),
      branch: (() => {
        try {
          return JSON.parse(l.input ?? l.subject ?? '{}').branch;
        } catch {
          return /"branch":"([^"]+)"/.exec(l.input ?? l.subject ?? '')?.[1];
        }
      })(),
    }));
  return {
    ...m,
    workspaces: m.workspaces.map((s) => exportWorkspace(s, at)),
    nucleus: {
      ...m.nucleus,
      prompt: m.nucleus.prompt && { ...m.nucleus.prompt, text: shortHome(m.nucleus.prompt.text) },
      report: m.nucleus.report && { ...m.nucleus.report, text: shortHome(m.nucleus.report.text) },
      calls: nucleusCalls,
      // The hour: its turns (your prompt to its report) and what it said.
      hour: nucleusThread
        .filter(
          (l) => ['prompt', 'report'].includes(l.kind) && t(l.at) <= T && t(l.at) > T - 60 * 60_000,
        )
        .map((l) => ({ at: l.at, kind: l.kind, text: shortHome(l.text ?? '').slice(0, 120) })),
      confirms: nucleusThread
        .filter((l) => l.kind === 'confirm' && t(l.at) <= T && t(l.at) > T - 60 * 60_000)
        .map((l) => ({ at: l.at, tool: l.tool, words: l.words, stage: l.stage, answer: l.answer })),
    },
    // The merge queue's file keeps its last merges only: before the first, nothing is known.
    mergesKeptFrom: merges[0]?.queued,
    merges: merges
      .filter((q) => t(q.queued) <= T && t(q.updated) > T - 60 * 60_000)
      .map((q) => ({
        branch: q.branch,
        title: q.title,
        queued: q.queued,
        ended: q.updated,
        state: t(q.updated) <= T ? q.state : mergeAt(q, at).phase,
        step: t(q.updated) > T ? mergeAt(q, at).step : undefined,
        steps: q.check?.steps?.map((x) => ({ command: x.command, ms: x.ms })),
        checkStarted: q.check?.started,
        conflicts: q.conflicts,
        resolution: q.resolution && { agent: q.resolution.agent, ms: q.resolution.ms },
      })),
  };
}

if (args.export) {
  // `--export=<name>@<ISO>,…`: the moments as `src/moments.js` (window.MOMENTS).
  const out = {};
  for (const spec of args.export.split(',')) {
    const [name, at] = spec.split('@');
    out[name] = exportMoment(at);
  }
  console.log(`// Real moments of this repository's normal-mode records, by measure.mjs --export.\nwindow.MOMENTS = ${shortHome(JSON.stringify(out, null, 1))};`);
} else if (args.days) {
  // `--days=2026-10-20..2026-11-19`: per day, the most agents in a turn at once; overall, the
  // share of the time with any agent in a turn that had two or more, and the richest moments.
  const [a, b] = args.days.split('..');
  const all = [];
  for (let d = t(`${a}T00:00:00Z`); d <= t(`${b}T00:00:00Z`); d += 86_400_000) {
    const rows = scan(new Date(d).toISOString().slice(0, 10));
    all.push(...rows);
  }
  const busy = all.filter((r) => r.turns >= 1).length;
  const several = all.filter((r) => r.turns >= 2).length;
  const three = all.filter((r) => r.turns >= 3).length;
  const youAndTurns = all.filter((r) => r.turns >= 1 && r.you >= 1).length;
  console.log(
    `30 s samples with an agent in a turn: ${busy} (${((busy * 30) / 3600).toFixed(1)} h); with 2+: ${several} (${((100 * several) / busy).toFixed(0)} %); 3+: ${three} (${((100 * three) / busy).toFixed(0)} %); with an agent in a turn and one waiting for you: ${youAndTurns} (${((100 * youAndTurns) / busy).toFixed(0)} %)`,
  );
  console.log(`most at once: ${Math.max(...all.map((r) => r.turns))}`);
  const score = (r) => r.turns * 2 + (r.plan ? 3 : 0) + (r.merging ? 3 : 0) + (r.starts ? 3 : 0) + r.you;
  for (const r of [...all].sort((x, y) => score(y) - score(x)).slice(0, 20))
    console.log(`  ${r.at}  turns ${r.turns}  you ${r.you}  plan ${r.plan}  merging ${r.merging}  starts ${r.starts}`);
} else if (args.scan) {
  const rows = scan(args.scan);
  const max = Math.max(...rows.map((r) => r.turns));
  console.log(`most agents in a turn at once on ${args.scan}: ${max}`);
  const score = (r) => r.turns * 2 + (r.plan ? 3 : 0) + (r.merging ? 3 : 0) + (r.starts ? 3 : 0);
  console.log('the richest moments (turns, waiting for you, plans, merging, Nucleus starts):');
  for (const r of [...rows].sort((a, b) => score(b) - score(a)).slice(0, 15))
    console.log(`  ${r.at}  turns ${r.turns}  you ${r.you}  plan ${r.plan}  merging ${r.merging}  starts ${r.starts}`);
  // Busy minutes: the share of the day's 30 s samples with N agents in a turn.
  const hist = {};
  for (const r of rows) hist[r.turns] = (hist[r.turns] ?? 0) + 1;
  console.log('samples by agents in a turn:', hist);
} else if (args.at) {
  const m = momentAt(args.at);
  console.log(args.json ? JSON.stringify(m, null, 1) : m);
} else {
  console.log(JSON.stringify(counts(), null, 1));
}
