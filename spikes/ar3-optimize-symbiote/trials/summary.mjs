// AR3 trial 1's table: every replay's cost, time, context, check runs, subagents and judgement.
// Usage: node summary.mjs [/tmp/ar3-trials] > table.md
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { bashCategory } from '../categories.mjs';
import { usd } from '../prices.mjs';

const root = process.argv[2] ?? '/home/anton/ar3-trials';
const rows = [];
function walk(dir) {
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    if (!f.isDirectory() || f.name === 'repo' || f.name === 'eval' || f.name.startsWith('review') || f.name.startsWith('cache') || f.name.startsWith('eval')) continue;
    const d = join(dir, f.name);
    if (existsSync(join(d, 'run.json'))) rows.push(d);
    else walk(d);
  }
}
walk(root);

const out = [];
for (const d of rows.sort()) {
  const run = JSON.parse(readFileSync(join(d, 'run.json'), 'utf8'));
  const evalFile = join(d, 'eval.json');
  const ev = existsSync(evalFile) ? JSON.parse(readFileSync(evalFile, 'utf8')) : null;
  const seen = new Set();
  let maxCtx = 0;
  let mainUsd = 0;
  let subUsd = 0;
  let thinking = 0;
  let output = 0;
  const tools = {};
  let agents = 0;
  const suite = [];
  // Usage from the run's own transcript (the stream's copies are partial): the main session and
  // its subagents, each message once. Tool calls from the stream.
  for (const line of readFileSync(join(d, 'stream.jsonl'), 'utf8').split('\n')) {
    if (!line) continue;
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    if (o.type !== 'assistant' || o.parent_tool_use_id) continue;
    for (const c of o.message.content ?? []) {
      if (c.type !== 'tool_use') continue;
      tools[c.name] = (tools[c.name] ?? 0) + 1;
      if (c.name === 'Agent' || c.name === 'Task') agents++;
      if (c.name === 'Bash' && /whole suite/.test(bashCategory(c.input.command ?? ''))) suite.push(c.input.command.slice(0, 80));
    }
  }
  const repoDir = join(d, 'repo');
  const realRepo = existsSync(repoDir) ? repoDir : join(dirname(d), 'plan', 'repo');
  const tdir = join(homedir(), '.claude', 'projects', realRepo.replace(/[^A-Za-z0-9]/g, '-'));
  const session = run.result?.session;
  const files = [];
  if (session && existsSync(join(tdir, `${session}.jsonl`))) files.push([join(tdir, `${session}.jsonl`), false]);
  if (session && existsSync(join(tdir, session, 'subagents')))
    for (const f of readdirSync(join(tdir, session, 'subagents'))) if (f.endsWith('.jsonl')) files.push([join(tdir, session, 'subagents', f), true]);
  let requests = 0;
  for (const [file, sub] of files) {
    const seenIds = new Set();
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.includes('"usage"')) continue;
      const o = JSON.parse(line);
      if (o.type !== 'assistant' || !o.message?.usage || seenIds.has(o.message.id) || o.message.model === '<synthetic>') continue;
      seenIds.add(o.message.id);
      const u = o.message.usage;
      const cw = u.cache_creation ?? {};
      const b = { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite5m: cw.ephemeral_5m_input_tokens ?? 0, cacheWrite1h: cw.ephemeral_1h_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens ?? 0) - (cw.ephemeral_5m_input_tokens ?? 0)) };
      const cost = usd(o.message.model, b);
      if (sub) subUsd += cost;
      else {
        requests++;
        mainUsd += cost;
        maxCtx = Math.max(maxCtx, b.input + b.cacheRead + b.cacheWrite5m + b.cacheWrite1h);
        output += b.output;
        thinking += u.output_tokens_details?.thinking_tokens ?? 0;
      }
    }
  }
  const rev = ev?.reviews?.['opus-high'];
  out.push({
    run: d.replace(root + '/', ''),
    effort: run.effort,
    cost: run.result?.cost ?? null,
    mainUsd,
    subUsd,
    wallMin: run.wallMs / 6e4,
    apiMin: (run.result?.apiMs ?? 0) / 6e4,
    turns: requests,
    maxCtx,
    output,
    thinking,
    suiteRuns: suite.length,
    agents,
    commits: run.commits,
    shortstat: run.shortstat,
    check: ev?.check ? (ev.checkOk ? 'pass' : ev.check.some((s) => !s.ok) ? `FAIL ${ev.check.find((s) => !s.ok).command}` : 'running') : '–',
    original: existsSync(join(d, 'orig-counts.txt'))
      ? readFileSync(join(d, 'orig-counts.txt'), 'utf8').trim()
      : ev?.originalTests ? [ev.originalTests.unit?.summary, ev.originalTests.e2e?.summary].filter(Boolean).join('; ') : '–',
    review: rev ? (rev.findings ? `${rev.findings.length} defects ($${rev.cost?.toFixed(2)})` : `no answer: ${rev.error?.slice(0, 60)}`) : '–',
  });
}
const f = (x, d = 2) => (x == null ? '–' : Number(x).toFixed(d));
console.log('| Run | Effort | $ (Claude Code) | main $ | subagents $ | wall min | model min | requests | largest request | output | thinking | whole-suite runs | Agent calls | commits | change | check | original tests | reviewer |');
console.log('|' + '---|'.repeat(18));
for (const r of out)
  console.log(`| ${r.run} | ${r.effort} | ${f(r.cost)} | ${f(r.mainUsd)} | ${f(r.subUsd)} | ${f(r.wallMin, 1)} | ${f(r.apiMin, 1)} | ${r.turns ?? '–'} | ${Math.round(r.maxCtx / 1000)}k | ${Math.round(r.output / 1000)}k | ${Math.round(r.thinking / 1000)}k | ${r.suiteRuns} | ${r.agents} | ${r.commits} | ${r.shortstat.replace(/ files? changed, /, 'f ').replace(/ insertions?\(\+\)/, '+').replace(/ deletions?\(-\)/, '-')} | ${r.check} | ${r.original} | ${r.review} |`);
