// AR3: the tables of the answer, from load.mjs's records (one file per repository).
// Usage: node analyze.mjs <repo git dir> <ws.json> [<ws.json>...]
// Lines changed come from each branch's merge commit on its target ("Merge <branch>…").
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [, , ...args] = process.argv;
const gitDirs = {};
const files = [];
for (const a of args) {
  if (a.includes('=')) {
    const [k, v] = a.split('=');
    gitDirs[k] = v;
  } else files.push(a);
}
const ws = files.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')));

const q = (xs, p) => {
  const s = xs.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null;
};
const med = (xs) => q(xs, 0.5);
const sum = (xs) => xs.reduce((a, x) => a + (x ?? 0), 0);
const f = (x, d = 0) => (x == null ? '–' : Number(x).toFixed(d));
const min = (msv) => (msv == null ? null : msv / 6e4);
const h = (msv) => (msv == null ? null : msv / 36e5);

// Lines changed by each branch's merge.
const merges = {};
for (const [repo, dir] of Object.entries(gitDirs)) {
  const log = execFileSync('git', ['-C', dir, 'log', '--merges', '--since=2026-10-31', '--format=%H %s', 'main'], { encoding: 'utf8' });
  for (const line of log.split('\n').filter(Boolean)) {
    const [sha, , branch] = line.split(' ');
    const m = /^Merge (?:branch ')?([^\s:']+)/.exec(line.slice(41));
    if (!m) continue;
    const stat = execFileSync('git', ['-C', dir, 'diff', '--shortstat', `${sha}^1`, sha], { encoding: 'utf8' });
    const ins = +(/(\d+) insertion/.exec(stat)?.[1] ?? 0);
    const del = +(/(\d+) deletion/.exec(stat)?.[1] ?? 0);
    const key = `${repo}:${m[1]}`;
    merges[key] ??= { lines: 0, merges: 0 };
    merges[key].lines += ins + del;
    merges[key].merges++;
  }
}
for (const w of ws) {
  const m = merges[`${w.repo}:${w.branch}`];
  w.lines = m?.lines ?? null;
  w.mergedTimes = m?.merges ?? 0;
}

function table(title, rows, cols) {
  console.log(`\n## ${title}\n`);
  console.log('| ' + cols.map((c) => c[0]).join(' | ') + ' |');
  console.log('|' + cols.map(() => '---').join('|') + '|');
  for (const r of rows) console.log('| ' + cols.map((c) => c[1](r)).join(' | ') + ' |');
}
function group(list, key) {
  const g = {};
  for (const w of list) (g[key(w)] ??= []).push(w);
  return Object.entries(g).sort((a, b) => sum(b[1].map((w) => w.usd)) - sum(a[1].map((w) => w.usd)));
}
const groupCols = [
  ['Group', ([k]) => k],
  ['Workspaces', ([, v]) => v.length],
  ['$', ([, v]) => f(sum(v.map((w) => w.usd)))],
  ['median $', ([, v]) => f(med(v.map((w) => w.usd)), 2)],
  ['p90 $', ([, v]) => f(q(v.map((w) => w.usd), 0.9), 2)],
  ['median lines', ([, v]) => f(med(v.map((w) => w.lines)))],
  ['median $ / 100 lines', ([, v]) => f(med(v.filter((w) => w.lines > 20).map((w) => (100 * w.usd) / w.lines)), 2)],
  ['median requests', ([, v]) => f(med(v.map((w) => w.requests)))],
  ['median max context k', ([, v]) => f(med(v.map((w) => w.maxCtx / 1000)))],
  ['median output k', ([, v]) => f(med(v.map((w) => w.out / 1000)))],
  ['median thinking k', ([, v]) => f(med(v.map((w) => w.thinking / 1000)))],
];

for (const repo of [...new Set(ws.map((w) => w.repo))]) {
  const list = ws.filter((w) => w.repo === repo);
  console.log(`\n# ${repo}: ${list.length} workspaces, $${f(sum(list.map((w) => w.usd)))} (subagents $${f(sum(list.map((w) => w.subUsd)), 2)})`);
  table('By kind', group(list, (w) => w.kind), groupCols);
  table('By effort the requests ran at', group(list, (w) => w.effortUsed ?? '?'), groupCols);
  table('By kind and effort', group(list.filter((w) => ['feature', 'fix'].includes(w.kind)), (w) => `${w.kind} ${w.effortUsed}`), groupCols);
  table('By plan first', group(list, (w) => (w.planFirst ? 'plan first' : 'no plan')), groupCols);
  table('By who started it', group(list, (w) => w.via ?? 'the page'), groupCols);

  // Quality and rework proxies by effort.
  table('Rework by effort (feature and fix)', group(list.filter((w) => ['feature', 'fix'].includes(w.kind)), (w) => w.effortUsed ?? '?'), [
    ['Effort', ([k]) => k],
    ['Workspaces', ([, v]) => v.length],
    ['approved twice or more', ([, v]) => v.filter((w) => w.verdicts.filter((x) => /approve/i.test(x.event ?? '')).length > 1).length],
    ['a merge check failed', ([, v]) => v.filter((w) => w.merges.some((m) => m.state === 'failed')).length],
    ["median person's messages", ([, v]) => f(med(v.map((w) => w.personMsgs)), 1)],
    ['merged', ([, v]) => v.filter((w) => w.mergedTimes > 0).length],
    ['median plan min', ([, v]) => f(med(v.map((w) => min(w.planMs))), 1)],
    ['median start→approval h', ([, v]) => f(med(v.map((w) => h(w.toApprovalMs))), 2)],
  ]);

  // Phases and actions.
  const phase = {};
  const action = {};
  for (const w of list) {
    for (const [k, v] of Object.entries(w.phases)) phase[k] = (phase[k] ?? 0) + v.usd;
    for (const [k, v] of Object.entries(w.actions)) action[k] = (action[k] ?? 0) + v.usd;
  }
  const tot = sum(Object.values(phase));
  table("Dollars by phase (a request's phase by the thread's times)", Object.entries(phase).sort((a, b) => b[1] - a[1]), [
    ['Phase', ([k]) => k],
    ['$', ([, v]) => f(v)],
    ['share', ([, v]) => f((100 * v) / tot, 1) + ' %'],
  ]);
  table('Dollars by what the request did next (its first tool call)', Object.entries(action).sort((a, b) => b[1] - a[1]), [
    ['Action', ([k]) => k],
    ['$', ([, v]) => f(v)],
    ['share', ([, v]) => f((100 * v) / tot, 1) + ' %'],
  ]);

  // Time.
  const timed = list.filter((w) => w.time.total > 0);
  console.log(`\n## Time (Claude Code's own counters, ${timed.length} workspaces)\n`);
  console.log(`- model (API) time: ${f(h(sum(timed.map((w) => w.time.api))), 1)} h; tools: ${f(h(sum(timed.map((w) => w.time.tool))), 1)} h; sessions open: ${f(h(sum(timed.map((w) => w.time.total))), 1)} h`);
  console.log(`- median per workspace: model ${f(min(med(timed.map((w) => w.time.api))))} min, tools ${f(min(med(timed.map((w) => w.time.tool))))} min, open ${f(min(med(timed.map((w) => w.time.total))))} min`);
  const pf = list.filter((w) => w.planMs != null);
  console.log(`- plan first: ${pf.length}; to the plan: median ${f(min(med(pf.map((w) => w.planMs))), 1)} min; the person's answer: median ${f(min(med(pf.map((w) => w.planWaitMs))), 1)} min, p90 ${f(min(q(pf.map((w) => w.planWaitMs), 0.9)), 1)} min, sum ${f(h(sum(pf.map((w) => w.planWaitMs))), 1)} h`);
  const waits = list.flatMap((w) => w.waits.map((x) => x.ms));
  console.log(`- the person's replies to a report: ${waits.length}; median ${f(min(med(waits)), 1)} min; within an hour ${waits.filter((x) => x < 36e5).length} (${f(h(sum(waits.filter((x) => x < 36e5))), 1)} h)`);
  const al = list.filter((w) => w.approvalToLandedMs != null);
  console.log(`- approval to landed: ${al.length}; median ${f(min(med(al.map((w) => w.approvalToLandedMs))), 1)} min`);

  // Checks and calls.
  const cats = {};
  for (const w of list) for (const [k, v] of Object.entries(w.byCat)) {
    const t = (cats[k] ??= { n: 0, ms: 0, failed: 0 });
    t.n += v.n;
    t.ms += v.ms;
    t.failed += v.failed;
  }
  table('Calls by kind (activity records; a background call to its notification)', Object.entries(cats).sort((a, b) => b[1].ms - a[1].ms).slice(0, 22), [
    ['Kind', ([k]) => k],
    ['calls', ([, v]) => v.n],
    ['hours', ([, v]) => f(h(v.ms), 1)],
    ['failed', ([, v]) => v.failed],
  ]);
  const suites = list.flatMap((w) => w.suiteRuns);
  console.log(`\n- whole e2e suite runs by the writers: ${suites.length} in ${list.filter((w) => w.suiteRuns.length).length} workspaces; timed ${suites.filter((s) => s.ms).length}, median ${f(min(med(suites.map((s) => s.ms))), 1)} min, ${f(h(sum(suites.map((s) => s.ms))), 1)} h; failed ${suites.filter((s) => s.ok === false).length}`);

  // Context.
  console.log(`\n## Context\n`);
  console.log(`- max context per workspace: median ${f(med(list.map((w) => w.maxCtx / 1000)))}k, p90 ${f(q(list.map((w) => w.maxCtx / 1000), 0.9))}k, max ${f(Math.max(...list.map((w) => w.maxCtx / 1000)))}k; over 300k: ${list.filter((w) => w.maxCtx > 3e5).length}; over 500k: ${list.filter((w) => w.maxCtx > 5e5).length}`);
  console.log(`- cache misses (over 20k uncached input): ${sum(list.map((w) => w.misses))} in ${list.filter((w) => w.misses).length} workspaces, $${f(sum(list.map((w) => w.missUsd)), 2)} (the request; the rewrite after it is not counted here)`);
  console.log(`- compactions: ${sum(list.map((w) => w.compactions))}; away summaries: ${sum(list.map((w) => w.aways))}`);
  const subs = list.flatMap((w) => w.subagents);
  const st = {};
  for (const s of subs) {
    const k = `${s.type} on ${s.models.join('+')}`;
    const t = (st[k] ??= { n: 0, usd: 0 });
    t.n++;
    t.usd += s.usd;
  }
  console.log(`- subagents: ${subs.length} in ${list.filter((w) => w.subagents.length).length} workspaces, $${f(sum(subs.map((s) => s.usd)), 2)}: ${Object.entries(st).map(([k, v]) => `${k} ×${v.n} $${f(v.usd, 2)}`).join('; ')}`);

  // Merges.
  const ml = list.flatMap((w) => w.merges);
  const states = {};
  for (const m of ml) states[m.state] = (states[m.state] ?? 0) + 1;
  console.log(`\n## Merges (logs from 4 November)\n\n- states: ${JSON.stringify(states)}`);
  console.log(`- workspaces with a failed merge check: ${list.filter((w) => w.merges.some((m) => m.state === 'failed')).length}; merged more than once: ${list.filter((w) => w.mergedTimes > 1).length}`);

  // Hive.
  const hv = list.filter((w) => w.hive);
  if (hv.length) {
    console.log(`\n## Hive (${hv.length} workspaces)\n`);
    const ch = hv.flatMap((w) => w.hiveChecks);
    const rv = hv.flatMap((w) => w.hiveReviews);
    console.log(`- rounds: median ${f(med(hv.map((w) => w.hiveRounds)))}, max ${Math.max(...hv.map((w) => w.hiveRounds))}; landed ${hv.filter((w) => w.hiveLanded).length}`);
    console.log(`- checks: ${ch.length}, passed ${ch.filter((c) => c.ok).length}, median ${f(min(med(ch.map((c) => c.ms))), 1)} min, ${f(h(sum(ch.map((c) => c.ms))), 1)} h`);
    const verd = {};
    for (const r of rv) verd[r.verdict] = (verd[r.verdict] ?? 0) + 1;
    console.log(`- reviews: ${rv.length} ${JSON.stringify(verd)}; findings kept ${sum(rv.map((r) => r.kept))}, dropped ${sum(rv.map((r) => r.dropped))}; $${f(sum(rv.map((r) => r.cost)), 2)} (median $${f(med(rv.map((r) => r.cost)), 2)}); ${f(h(sum(rv.map((r) => r.ms))), 1)} h (median ${f(min(med(rv.map((r) => r.ms))), 1)} min)`);
    console.log(`- writers: $${f(sum(hv.map((w) => w.usd)))}, median $${f(med(hv.map((w) => w.usd)), 2)}; steps ${JSON.stringify(hv.reduce((m, w) => { for (const [k, v] of Object.entries(w.hiveSteps)) m[k] = (m[k] ?? 0) + v; return m; }, {}))}`);
  }
}
