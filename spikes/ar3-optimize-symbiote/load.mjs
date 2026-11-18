// AR3: every workspace of a repository since a date as one record: its settings, its thread's
// phases, its calls, Hive's steps, its merges, and its transcripts' requests (extract.mjs).
// Read only. Usage:
//   node load.mjs <records dir (a copy of symbiote/)> <sessions.jsonl> <logs dir> <from> <to> <repo label> <out.json>
import { readFileSync, readdirSync, existsSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { toolCategory } from './categories.mjs';

const [sym, sessionsFile, logDir, from, to, label, out] = process.argv.slice(2);
const inWindow = (t) => !t || (t >= from && t <= to);

const jsonl = (p) =>
  existsSync(p)
    ? readFileSync(p, 'utf8')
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
function walk(dir, ext) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p, ext) : f.endsWith(ext) ? [p] : [];
  });
}
const ms = (a, b) => Date.parse(b) - Date.parse(a);
/** A shell command that writes files: a heredoc script that opens files to write, sed -i, cat > file. */
const writesFile = (c) =>
  /\bsed -i\b|\bperl -pi\b|\bcat >+ ?[^ ]+ <<|\btee [^|]*<</.test(c) ||
  (/<<\s*'?\w+'?/.test(c) && /open\([^)]*['"]w['"]|\.write_text\(|writeFileSync|\bs\.replace\(|\.replace\(old/.test(c));
const median = (xs) => {
  const s = xs.filter((x) => x != null).sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : null;
};

/** Who sent a prompt (AR2's labels by opening; `sent` notes are matched by the reader in the product). */
export function promptKind(text) {
  const t = text.trimStart();
  if (/^You are starting a new/.test(t)) return 'start';
  if (/^Symbiote ran the check on /.test(t)) return 'hive.check';
  if (/^A reviewer with a clean context/.test(t)) return 'hive.review';
  if (/^You ended your turn with /.test(t)) return 'hive.commit';
  if (/^You were stopped mid-turn/.test(t)) return 'hive.resume';
  if (/^Symbiote merged /.test(t)) return 'merge.failed';
  if (/^Approved the |^Address this review/.test(t)) return 'verdict';
  if (/^<task-notification>/.test(t)) return 'task';
  if (/^<agent-message|^\[Subagent hand-back\]/.test(t)) return 'subagent';
  if (/^Hive OKs your plan/.test(t)) return 'hive.plan';
  if (/^Hive could not land/.test(t)) return 'hive.land';
  if (/^Hive /.test(t) || /^This is Hive/.test(t)) return 'hive.other';
  return 'person';
}

// Transcripts, by folder.
const byDir = {};
for (const l of readFileSync(sessionsFile, 'utf8').split('\n')) {
  if (!l) continue;
  const s = JSON.parse(l);
  (byDir[s.dir] ??= []).push(s);
}

// Merges from Symbiote's logs (no repository field: the branch names, kept to this repository's).
const mergeLog = {};
for (const f of existsSync(logDir) ? readdirSync(logDir) : [])
  for (const l of jsonl(join(logDir, f)))
    if (/^merge /.test(l.msg ?? '') && l.branch && inWindow(l.time)) (mergeLog[l.branch] ??= []).push({ at: l.time, state: l.state });

const records = {};
for (const f of walk(join(sym, 'workspaces'), '.json')) {
  const b = relative(join(sym, 'workspaces'), f).slice(0, -5);
  try {
    records[b] = JSON.parse(readFileSync(f, 'utf8'));
  } catch {}
}

const result = [];
for (const [branch, rec] of Object.entries(records)) {
  if (!rec.created || rec.created < from || rec.created > to) continue;
  const thread = jsonl(join(sym, 'threads', `${branch}.jsonl`)).filter((e) => inWindow(e.at)).sort((a, b) => (a.at < b.at ? -1 : 1));
  const activity = jsonl(join(sym, 'activity', `${branch}.jsonl`)).filter((e) => inWindow(e.at));
  const hive = jsonl(join(sym, 'hive', `${branch}.jsonl`)).filter((e) => inWindow(e.at));
  const reviewDir = join(sym, 'reviews', branch);
  const verdicts = existsSync(reviewDir)
    ? readdirSync(reviewDir)
        .filter((f) => f.endsWith('.json'))
        .flatMap((f) => {
          try {
            return JSON.parse(readFileSync(join(reviewDir, f), 'utf8')).verdicts ?? [];
          } catch {
            return [];
          }
        })
        .filter((v) => inWindow(v.at))
    : [];

  // Calls, start and end by id; a background call's end is its task notification.
  const calls = new Map();
  for (const a of activity) {
    const c = calls.get(a.id) ?? { id: a.id, tool: a.tool };
    if (a.phase === 'start') Object.assign(c, { at: a.at, input: a.input ?? a.subject });
    else Object.assign(c, { endAt: a.at, ms: a.ms, failed: !!a.failed, background: a.background });
    calls.set(a.id, c);
  }
  for (const e of thread) {
    if (e.kind !== 'prompt' || !e.text?.startsWith('<task-notification>')) continue;
    const id = /<tool-use-id>([^<]+)</.exec(e.text)?.[1];
    const c = id && calls.get(id);
    if (c && c.at && !c.doneAt) Object.assign(c, { doneAt: e.at, doneOk: /<status>completed</.test(e.text) && !/exit code [1-9]/.test(e.text) });
  }
  const callList = [...calls.values()].filter((c) => c.at);
  const took = (c) => (c.doneAt ? ms(c.at, c.doneAt) : c.ms ?? null);
  const cat = (c) => (c.tool === 'Bash' ? toolCategory('Bash', { cmd: String(c.input ?? '') }) : toolCategory(c.tool ?? '', {}));
  const byCat = {};
  for (const c of callList) {
    const k = cat(c);
    const t = (byCat[k] ??= { n: 0, ms: 0, failed: 0 });
    t.n++;
    t.ms += took(c) ?? 0;
    if (c.failed || c.doneOk === false) t.failed++;
  }

  // Thread: prompts labelled, reports, the person's waits, phases.
  const events = thread.map((e) => (e.kind === 'prompt' ? { ...e, from: promptKind(e.text ?? '') } : e));
  const reports = events.filter((e) => e.kind === 'report');
  const person = events.filter((e) => e.kind === 'prompt' && e.from === 'person');
  const waits = [];
  for (let i = 0; i < events.length; i++) {
    if (events[i].kind !== 'report') continue;
    const next = events.slice(i + 1).find((x) => x.kind === 'prompt' || x.kind === 'report');
    if (next?.kind === 'prompt' && next.from === 'person') waits.push({ at: events[i].at, ms: ms(events[i].at, next.at) });
  }
  const start = events.find((e) => e.kind === 'prompt')?.at ?? rec.created;
  const firstReport = reports[0]?.at ?? null;
  // The plan's OK: the person's next message, or Hive's (HV4: Hive OKs a plan itself).
  const okEvent = rec.planFirst && firstReport ? events.find((e) => e.kind === 'prompt' && e.at > firstReport && (e.from === 'person' || e.from === 'hive.plan')) ?? null : null;
  const ok = okEvent?.at ?? null;
  const approved = verdicts.filter((v) => /approve/i.test(v.event ?? v.verdict ?? '')).map((v) => v.at).sort()[0] ?? null;
  const merges = mergeLog[branch] ?? [];
  const landed = merges.filter((m) => m.state === 'landed').map((m) => m.at).sort()[0] ?? null;

  // Transcripts: the worktree's folder; requests with their phase and the action that followed.
  const dir = (rec.worktree ?? '').replace(/[^A-Za-z0-9]/g, '-');
  const sessions = byDir[dir] ?? [];
  const req = [];
  let subUsd = 0;
  const subagents = [];
  let compactions = 0;
  let aways = 0;
  const time = { api: 0, tool: 0, total: 0 };
  for (const s of sessions) {
    const q = s.ev.filter((e) => e[0] === 'q');
    if (s.sub) {
      const u = q.reduce((a, e) => a + e[9], 0);
      subUsd += u;
      subagents.push({ type: s.meta?.agentType ?? '?', models: [...new Set(q.map((e) => e[2]))], usd: +u.toFixed(2), requests: q.length });
      continue;
    }
    if (s.costState) {
      time.api += s.costState.api ?? 0;
      time.tool += s.costState.tool ?? 0;
      time.total += s.costState.ms ?? 0;
    }
    compactions += s.ev.filter((e) => e[0] === 'c').length;
    aways += s.ev.filter((e) => e[0] === 'a').length;
    let cur = null;
    for (const e of s.ev) {
      if (e[0] === 'q') {
        cur = { at: e[1], model: e[2], effort: e[3], usd: e[9], ctx: e[4] + e[6] + e[7] + e[8], out: e[5], thinking: e[10] ?? 0, miss: e[4] > 20000, actions: [] };
        req.push(cur);
      } else if (e[0] === 'u' && cur) {
        // An edit: the Edit/Write tools, or a shell command that writes a file (a heredoc script, sed -i).
        const target = e[2] === 'Edit' || e[2] === 'Write' ? e[3].path ?? '' : e[2] === 'Bash' && writesFile(e[3].cmd ?? '') ? e[3].cmd : null;
        cur.actions.push(target !== null ? (/docs\/|README\.md|JOURNAL\.md|\.md\b/.test(target) ? 'edit docs' : /\/(test|e2e)\/|\.(test|spec)\./.test(target) ? 'edit tests' : 'edit code') : toolCategory(e[2], e[3]));
      }
    }
  }
  // The phase of a request: by the thread's times.
  const phaseOf = (t) => {
    if (rec.planFirst && firstReport && t <= firstReport) return 'plan';
    if (approved && t > approved) return 'after approval (merge, fixes)';
    return 'build (to approval)';
  };
  const phases = {};
  const actions = {};
  for (const r of req) {
    const p = (phases[phaseOf(r.at)] ??= { usd: 0, n: 0 });
    p.usd += r.usd;
    p.n++;
    const a = r.actions[0] ?? 'ends the turn (report)';
    const k = /^Bash: (e2e|check|unit|build|lint|install)/.test(a) ? 'runs a check or tests' : /^edit /.test(a) ? a : /^(Read|Bash: read|Bash: search|Grep)/.test(a) ? 'reads or searches' : /^Bash: git/.test(a) ? 'git' : a === 'ends the turn (report)' ? a : 'other tools';
    const t = (actions[k] ??= { usd: 0, n: 0 });
    t.usd += r.usd;
    t.n++;
  }
  const mainUsd = req.reduce((a, r) => a + r.usd, 0);
  const efforts = {};
  for (const r of req) efforts[r.effort ?? '?'] = (efforts[r.effort ?? '?'] ?? 0) + 1;

  // Hive's steps.
  const checks = hive.filter((h) => h.kind === 'check');
  const reviews = hive.filter((h) => h.kind === 'review');
  result.push({
    repo: label,
    branch,
    kind: rec.kind ?? branch.split('/')[0],
    model: rec.agent?.model ?? null,
    effort: rec.agent?.effort ?? null,
    effortUsed: Object.entries(efforts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    planFirst: !!rec.planFirst,
    via: rec.via ?? null,
    hive: hive.length > 0,
    created: rec.created,
    title: rec.title ?? null,
    briefChars: (rec.brief ?? '').length,
    usd: +(mainUsd + subUsd).toFixed(2),
    mainUsd: +mainUsd.toFixed(2),
    subUsd: +subUsd.toFixed(2),
    subagents,
    requests: req.length,
    maxCtx: Math.max(0, ...req.map((r) => r.ctx)),
    medianCtx: median(req.map((r) => r.ctx)),
    out: req.reduce((a, r) => a + r.out, 0),
    thinking: req.reduce((a, r) => a + r.thinking, 0),
    missUsd: +req.filter((r) => r.miss).reduce((a, r) => a + r.usd, 0).toFixed(2),
    misses: req.filter((r) => r.miss).length,
    compactions,
    aways,
    time,
    phases,
    actions,
    planMs: rec.planFirst && firstReport ? ms(start, firstReport) : null,
    planWaitMs: ok ? ms(firstReport, ok) : null,
    planOkBy: okEvent?.from ?? null,
    toApprovalMs: approved ? ms(start, approved) : null,
    approvalToLandedMs: approved && landed ? ms(approved, landed) : null,
    personMsgs: person.length,
    personTexts: person.map((p) => ({ at: p.at, text: (p.text ?? '').slice(0, 300) })),
    prompts: events.filter((e) => e.kind === 'prompt').reduce((m, e) => ((m[e.from] = (m[e.from] ?? 0) + 1), m), {}),
    sentBy: events.filter((e) => e.kind === 'sent').reduce((m, e) => ((m[`${e.by}:${e.key}`] = (m[`${e.by}:${e.key}`] ?? 0) + 1), m), {}),
    waits,
    reports: reports.length,
    calls: callList.length,
    byCat,
    suiteRuns: callList.filter((c) => /^Bash: e2e \(whole/.test(cat(c))).map((c) => ({ at: c.at, ms: took(c), ok: c.doneOk ?? !c.failed })),
    verdicts: verdicts.map((v) => ({ at: v.at, event: v.event ?? v.verdict, via: v.via })),
    merges,
    hiveRounds: Math.max(0, ...hive.map((h) => h.round ?? 0)),
    hiveChecks: checks.map((c) => ({ ok: c.ok, ms: c.ms })),
    hiveReviews: reviews.map((r) => ({ verdict: r.verdict, kept: r.kept, dropped: r.dropped, ms: r.ms, cost: r.cost })),
    hiveSteps: hive.map((h) => h.kind).reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {}),
    hiveLanded: hive.some((h) => h.kind === 'landed'),
  });
}
writeFileSync(out, JSON.stringify(result, null, 1));
const tot = result.reduce((a, w) => a + w.usd, 0);
console.log(label, result.length, 'workspaces;', result.filter((w) => w.requests).length, 'with transcripts; $', tot.toFixed(0));
