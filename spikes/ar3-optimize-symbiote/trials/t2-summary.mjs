// AR3 trial 2's table: each recorded round-1 review and its reruns, with the recorded review's
// own findings (from Symbiote's review log). Usage: node t2-summary.mjs [/tmp/ar3-t2] [repo cache key]
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const root = process.argv[2] ?? '/home/anton/ar3-t2';
const key = process.argv[3] ?? 'TestCase-72787a20691b';
const logs = join(homedir(), '.cache', 'symbiote', 'hive-reviews', key);
const results = readdirSync(root)
  .filter((d) => existsSync(join(root, d, 'result.json')))
  .map((d) => JSON.parse(readFileSync(join(root, d, 'result.json'), 'utf8')));
const branches = [...new Set(results.map((r) => r.branch))];
const settings = ['opus high', 'opus medium', 'opus xhigh', 'sonnet high'];
const f = (x, d = 2) => (x == null ? '–' : Number(x).toFixed(d));

/** The recorded review's findings: its log is the reviewer's stream-json, its last result line. */
function recorded(branch, commit) {
  const prefix = branch.replace(/\//g, '-') + '-';
  for (const file of readdirSync(logs).filter((x) => x.startsWith(prefix)).sort()) {
    const lines = readFileSync(join(logs, file), 'utf8').split('\n').filter((l) => l.includes('"type":"result"'));
    const last = lines.length ? JSON.parse(lines.at(-1)) : null;
    const init = readFileSync(join(logs, file), 'utf8').split('\n')[0];
    if (last?.structured_output && init.includes(branch.split('/').pop())) return { findings: last.structured_output.findings, cost: last.total_cost_usd, file };
  }
  return null;
}

console.log('| Review | Recorded (Opus high) | ' + settings.join(' | ') + ' |');
console.log('|' + '---|'.repeat(settings.length + 2));
const totals = Object.fromEntries(settings.map((s) => [s, { n: 0, findings: 0, cost: 0, ms: 0, found: 0 }]));
for (const b of branches) {
  const rs = results.filter((r) => r.branch === b);
  const rec = recorded(b, rs[0]?.commit);
  const cells = settings.map((s) => {
    const r = rs.find((x) => `${x.model} ${x.effort}` === s);
    if (!r) return '–';
    const t = totals[s];
    t.n++;
    t.findings += r.findings?.length ?? 0;
    t.found += (r.findings?.length ?? 0) > 0 ? 1 : 0;
    t.cost += r.cost ?? 0;
    t.ms += r.ms;
    return r.findings ? `${r.findings.length} ($${f(r.cost)}, ${f(r.ms / 6e4, 1)} min)` : `no answer`;
  });
  console.log(`| ${b} | ${rs[0]?.recorded?.verdict} ${rs[0]?.recorded?.kept} ($${f(rs[0]?.recorded?.cost)}) | ${cells.join(' | ')} |`);
}
console.log(`| **All** | | ${settings.map((s) => { const t = totals[s]; return t.n ? `${t.findings} in ${t.n}; ${t.found} of ${t.n} found any; $${f(t.cost / t.n)} and ${f(t.ms / t.n / 6e4, 1)} min a review` : '–'; }).join(' | ')} |`);
console.log('\nFindings, for reading by hand:\n');
for (const b of branches) {
  const rec = recorded(b);
  console.log(`### ${b}\n\n- recorded: ${(rec?.findings ?? []).map((x) => x.defect.slice(0, 160)).join(' / ') || 'none'}`);
  for (const r of results.filter((x) => x.branch === b)) console.log(`- ${r.model} ${r.effort}: ${(r.findings ?? []).map((x) => x.defect.slice(0, 160)).join(' / ') || 'none'}`);
  console.log('');
}
