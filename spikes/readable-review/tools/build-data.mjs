// Makes one change's data for the prototype again, after its hand-over changed:
//
//   node build-data.mjs <small|feature|large> <graph.json>
//
// Checks the hand-over, cuts each step's lines out of the files' rows, and lists what no step shows.
// The rows are the app's own, read once from its Files page and kept in the data file.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { check } from './check-guide.mjs';

const [key, graphPath] = process.argv.slice(2);
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const git = (...args) =>
  execFileSync('git', ['-C', at('../../..'), ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
const graph = JSON.parse(readFileSync(graphPath, 'utf8'));
const [base, head] = [graph.revisions.base.mergeBase, graph.revisions.head.sha];
const raw = JSON.parse(readFileSync(at(`../guides/${key}.json`), 'utf8'));
const dataPath = at(`../prototype/data-${key}.js`);
const kept = new Function('window', `${readFileSync(dataPath, 'utf8')}; return window.GUIDES`)({});

const { bad, files: changed, logic } = check(raw, graph);
if (bad.length) {
  console.error(bad.join('\n'));
  process.exit(1);
}

/** Curly quotes in what a person reads; names of files, tests and symbols as they are. */
const AS_IS = ['test', 'file', 'symbol', 'branch', 'title', 'before', 'after'];
function curly(value, name) {
  if (typeof value === 'string') return AS_IS.includes(name) ? value : value.replace(/'/g, '’');
  if (Array.isArray(value)) return value.map((item) => curly(item));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, curly(v, k)]));
}
const guide = curly(raw);

const rowsOf = Object.fromEntries(kept[key].files.map((f) => [f.path, f.rows]));
const kindOf = new Map(
  changed.map((f) => [f.path, new Map(f.lines.map((x) => [x.s + x.l, x.kind]))]),
);
const withKind = (file, row) => {
  if (row.fold) return row;
  const { o, n, k, h, hang = '' } = row;
  const c = k === ' ' ? '' : (kindOf.get(file)?.get(k === '+' ? `+${n}` : `-${o}`) ?? '');
  return { o, n, k, h, hang, c };
};

/** The changed lines a step shows open: its comments are folded and do not count. */
const shown = new Set();
function cut({ file, from, to }) {
  const all = rowsOf[file].map((row) => withKind(file, row));
  let a = all.findIndex((r) => r.n >= from && r.k !== '-');
  let b = all.findLastIndex((r) => r.n && r.n <= to && r.k !== '-');
  while (a > 0 && all[a - 1].k === '-') a--; // what the first lines replace
  while (b + 1 < all.length && all[b + 1].k === '-') b++;
  // Up to three lines round it that say where it stands: unchanged ones, and the comment over it.
  const round = (i) => all[i] && !all[i].fold && (all[i].k === ' ' || all[i].c === 'comment');
  const empty = (r) => r?.k === ' ' && !r.h?.trim();
  for (let i = 0; i < 3 && round(a - 1); i++) a--;
  while (all[a]?.c === 'comment' && round(a - 1) && all[a - 1].c === 'comment') a--;
  for (let i = 0; i < 3 && round(b + 1); i++) b++;
  while (all[b]?.c === 'comment' || empty(all[b])) b--;
  while (empty(all[a])) a++;
  const rows = all.slice(a, b + 1);
  for (const r of rows) {
    if (r.fold || r.k === ' ' || r.c === 'comment') continue;
    shown.add(`${file}:${r.k}${r.k === '+' ? r.n : r.o}`);
  }
  return { file, from, to, rows };
}
const steps = guide.steps.map((step) => ({ ...step, places: step.places.map(cut) }));

/** What no step shows, by what it is; the logic first. */
const GROUPS = {
  Logic: ['logic'],
  'What is drawn': ['markup', 'styles'],
  Types: ['type'],
  Tests: ['tests'],
  Docs: ['docs'],
  Comments: ['comment'],
  Imports: ['import'],
  'Moved, not changed': ['moved'],
  'Brackets and blank lines': ['bracket', 'blank'],
};
const rest = Object.entries(GROUPS).flatMap(([name, kinds]) => {
  const files = changed.flatMap((f) => {
    const left = f.lines.filter(
      (x) => kinds.includes(x.kind) && !shown.has(`${f.path}:${x.s}${x.l}`),
    );
    const first = left.find((x) => x.s === '+')?.l ?? 0;
    return left.length ? [[f.path, left.length, first]] : [];
  });
  const lines = files.reduce((sum, f) => sum + f[1], 0);
  return lines ? [{ name, lines, files: files.sort((x, y) => y[1] - x[1]) }] : [];
});

/** Each case's test: its file and line. */
const tests = changed.flatMap((f) => {
  if (f.area !== 'tests') return [];
  try {
    return [[f.path, git('show', `${head}:${f.path}`).split('\n')]];
  } catch {
    return [];
  }
});
const table = {
  ...guide.table,
  rows: guide.table.rows.map((row) => {
    for (const [file, lines] of tests) {
      const line = lines.findIndex((l) => l.replace(/\\'/g, "'").includes(row.test)) + 1;
      if (line) return { ...row, file, line };
    }
    throw new Error(row.test);
  }),
};

const total = changed.reduce((sum, f) => sum + f.lines.length, 0);
const out = { ...kept[key], lead: guide.lead, table, decide: guide.decide, after: guide.after };
Object.assign(out, { open: guide.open, steps, rest, total, shown: shown.size, logic });
writeFileSync(dataPath, `(window.GUIDES ??= {}).${key} = ${JSON.stringify(out)};\n`);
console.log(
  `${key}: ${shown.size} of ${total} lines in ${steps.length} steps (from ${base.slice(0, 8)})`,
);
for (const g of rest) console.log(`   ${g.name}: ${g.lines} in ${g.files.length} files`);
