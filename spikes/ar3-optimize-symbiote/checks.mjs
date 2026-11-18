// AR3: how long the agents' own test and check runs took, from the transcripts: a foreground call
// from its request to its result, a background one to its notification. Read only.
// Usage: node checks.mjs <sessions.jsonl> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { bashCategory } from './categories.mjs';

const [file, out] = process.argv.slice(2);
const runs = [];
for (const l of readFileSync(file, 'utf8').split('\n')) {
  if (!l) continue;
  const s = JSON.parse(l);
  if (s.sub) continue;
  let reqTs = null;
  const open = {};
  for (const e of s.ev) {
    if (e[0] === 'q') reqTs = e[1];
    else if (e[0] === 'u' && e[2] === 'Bash') {
      const cat = bashCategory(e[3].cmd ?? '');
      if (/^(e2e|check|unit|build)/.test(cat)) open[e[1]] = { dir: s.dir, cat, at: reqTs, bg: e[3].bg, cmd: (e[3].cmd ?? '').slice(0, 160) };
    } else if (e[0] === 'r' && open[e[2]]) {
      const r = open[e[2]];
      if (!r.bg) {
        runs.push({ ...r, ms: Date.parse(e[1]) - Date.parse(r.at), failed: e[4] });
        delete open[e[2]];
      } else r.launched = e[1];
    } else if (e[0] === 'n' && open[e[2]]) {
      const r = open[e[2]];
      runs.push({ ...r, ms: Date.parse(e[1]) - Date.parse(r.at), failed: e[3] !== 'completed' || (e[4] != null && e[4] !== '0') });
      delete open[e[2]];
    }
  }
  for (const r of Object.values(open)) runs.push({ ...r, ms: null, failed: null });
}
writeFileSync(out, JSON.stringify(runs));
const by = {};
for (const r of runs) {
  const k = (r.dir.includes('TestCase') ? 'TestCase ' : 'Symbiote ') + r.cat;
  const t = (by[k] ??= { n: 0, timed: 0, ms: [], failed: 0 });
  t.n++;
  if (r.ms != null && r.ms >= 0) { t.timed++; t.ms.push(r.ms); }
  if (r.failed) t.failed++;
}
for (const [k, t] of Object.entries(by).sort()) {
  t.ms.sort((a, b) => a - b);
  console.log(k.padEnd(40), 'runs', String(t.n).padStart(5), 'timed', String(t.timed).padStart(5), 'median', (t.ms[t.ms.length >> 1] / 6e4).toFixed(1).padStart(5), 'min  total', (t.ms.reduce((a, x) => a + x, 0) / 36e5).toFixed(1).padStart(5), 'h  failed', t.failed);
}
