// places.mjs <folder> [settled-file to compare with]: the places left for a person, one break a line
import { existsSync, readFileSync } from 'node:fs';
const [dir, old] = process.argv.slice(2);
const j = JSON.parse(readFileSync(`${dir}/settled.json`, 'utf8'));
const was =
  old && existsSync(`${dir}/${old}`)
    ? new Set(
        JSON.parse(readFileSync(`${dir}/${old}`, 'utf8'))
          .breaks.filter((b) => /open|not run/.test(b.end ?? b.state))
          .map((b) => b.id),
      )
    : null;
const by = new Map(j.breaks.map((b) => [b.id, b]));
for (const p of j.places) {
  console.log(`* ${p.path.replace('packages/', '')} ${p.fn} ${p.from}–${p.to}`);
  for (const x of p.breaks ?? p.tries ?? []) {
    const b = typeof x === 'object' ? x : by.get(x);
    console.log(
      `     #${b.id} line ${b.line} ${b.kind} | ${(b.was ?? b.code ?? '').replace(/\s+/g, ' ').slice(0, 88)} | ${b.end ?? b.state} unit ${b.ran ?? '-'} browser ${b.e2e?.ran ?? b.eran ?? '-'}${was && !was.has(b.id) ? ' NEW' : ''}`,
    );
  }
}
console.log(JSON.stringify(j.sum));
