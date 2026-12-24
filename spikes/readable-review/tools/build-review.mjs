// One change as the new review page draws it: node build-review.mjs <small|feature|large>.
// It reads, in WORK: what tools/prove left for the merge, tools/checks' results, and three files that are not kept
// here: rows-<key>.json (the app's own highlighted lines of every changed file), titles.json and tests.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const WORK = process.env.WORK,
  R = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim(),
  key = process.argv[2];
const ts = createRequire(import.meta.url)('typescript');
const CH = {
  small: ['8179989c', 'fix/queue-landing-push'],
  feature: ['8785069a', 'feature/permission-mode-setting'],
  large: ['c7b4b553', 'feature/hive-reviewer-words'],
}[key];
const [m, branch] = CH,
  P = `${WORK}/${m}`;
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const git = (...a) =>
  execFileSync('git', ['-C', R, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 });
const settled = read(`${P}/settled.json`),
  { base, head } = settled;
const text = new Map();
const src = (p) => {
  if (!text.has(p)) text.set(p, git('show', `${head}:${p}`));
  return text.get(p);
};
const lineAt = (p, i) => src(p).slice(0, i).split('\n').length;
const colAt = (p, i) => i - (src(p).lastIndexOf('\n', i - 1) + 1);
const rows = Object.fromEntries(
  Object.entries(read(`${WORK}/rows-${key}.json`)).map(([f, r]) => [f.replace(/ \(.*\)$/, ''), r]),
);

// ---- the places: what no test notices ----
const flat = (s) => s.replace(/\s+/g, ' ').trim();
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const ids = new Set(settled.places.flatMap((p) => p.breaks)),
  left = settled.breaks.filter((b) => b.state === 'open' || b.state === 'not run'),
  kept = left.filter((b) => ids.has(b.id));
const fileOf = new Map();
const fnOf = (b) => {
  if (!fileOf.has(b.path))
    fileOf.set(
      b.path,
      ts.createSourceFile(b.path, src(b.path), 99, true, b.path.endsWith('x') ? 4 : 3),
    );
  const f = fileOf.get(b.path);
  let found = null;
  const v = (n) => {
    if (n.pos > b.at[0] || n.end < b.at[1]) return;
    if (ts.isFunctionLike(n) && n.body) {
      const p = n.parent;
      const name =
        n.name?.getText(f) ??
        (p && (ts.isVariableDeclaration(p) || ts.isPropertyAssignment(p)) ? p.name.getText(f) : '');
      if (name) found = { from: lineAt(b.path, n.getStart(f)), to: lineAt(b.path, n.end) };
    }
    ts.forEachChild(n, v);
  };
  v(f);
  return found;
};
const words = (b) => {
  const s = src(b.path);
  const own = flat(s.slice(...b.at));
  const call = /^(await |void )?([\w.$?]+)\((.*)\);?$/.exec(own);
  const short = (x, n) => {
    const c = /^(await |void )?([\w.$?]+)\((.*)\);?$/.exec(x);
    return x.length > n && c ? `${c[1] ?? ''}${c[2]}(…)` : cut(x.replace(/;$/, ''), n);
  };
  if (b.kind === 'half') {
    const after = /^[\s)]*(&&|\|\|)/.exec(s.slice(b.at[1])),
      before = /(&&|\|\|)[\s(]*$/.exec(s.slice(0, b.at[0]));
    const op = b.other === 'true' ? '&&' : '||';
    const mine =
      after?.[1] === op
        ? `${short(own, 52)} ${op}`
        : before?.[1] === op
          ? `${op} ${short(own, 52)}`
          : short(own, 56);
    return [mine, 'left out'];
  }
  if (b.kind === 'condition') return [short(own, 60), 'turned round'];
  if (b.kind === 'line')
    return [
      call && own.length > 46 ? `${call[1] ?? ''}${call[2]}(…)` : cut(own.replace(/;$/, ''), 60),
      'left out',
    ];
  if (b.kind === 'field') return [/^[\w$'"-]+/.exec(own)[0], 'left out'];
  if (b.kind === 'fallback') return [`?? ${short(own, 50)}`, 'left out'];
  if (b.kind === 'function') return [`${b.fn}()`, 'does nothing'];
  if (b.kind === 'limit') {
    const f = /(<=|>=|<|>)/.exec(b.was)[1];
    const o = { '<': '<=', '<=': '<', '>': '>=', '>=': '>' }[f];
    return [cut(b.was, 56), `with ${o} for ${f}`];
  }
  if (b.kind === 'sum') return [cut(b.was, 56), 'with the other sign'];
  if (b.kind === 'value') {
    const r = /^return\b/.test(b.was);
    const lit = /^return (true|false)/.exec(b.was);
    if (lit) return [`return ${lit[1]}`, `made ${lit[1] === 'true' ? 'false' : 'true'}`];
    return r
      ? [cut(b.was.replace(/;$/, ''), 56), 'gives nothing']
      : [cut(b.was.split(' = ')[0], 56), 'left empty'];
  }
  return [cut(own, 60), 'changed'];
};
const RANK = {
  line: 0,
  function: 0,
  condition: 1,
  half: 1,
  limit: 1,
  sum: 1,
  value: 2,
  field: 2,
  fallback: 2,
};
const groups = [];
for (const b of kept
  .map((b) => ({
    ...b,
    a: lineAt(b.path, b.at[0]),
    z: b.kind === 'function' ? lineAt(b.path, b.at[0]) : lineAt(b.path, b.at[1]),
  }))
  .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.a - b.a))) {
  const g = groups.at(-1);
  if (g && g.path === b.path && g.fn === b.fn && b.a - g.to <= 6) {
    g.to = Math.max(g.to, b.z);
    g.breaks.push(b);
  } else groups.push({ path: b.path, fn: b.fn, from: b.a, to: b.z, breaks: [b] });
}
/** A row's text with some of its columns marked: the marks close before a tag and open again after it. */
function mark(html, ranges) {
  let out = '',
    col = 0,
    open = false;
  for (let i = 0; i < html.length;) {
    if (html[i] === '<') {
      const j = html.indexOf('>', i) + 1;
      out += (open ? '</mark>' : '') + html.slice(i, j) + (open ? '<mark>' : '');
      i = j;
      continue;
    }
    let j = i + 1;
    if (html[i] === '&') j = html.indexOf(';', i) + 1;
    const now = ranges.some(([a, b]) => col >= a && col < b);
    if (now !== open) {
      out += now ? '<mark>' : '</mark>';
      open = now;
    }
    out += html.slice(i, j);
    col++;
    i = j;
  }
  return (out + (open ? '</mark>' : '')).replaceAll('<mark></mark>', '');
}
/** The lines worth showing round a place: the whole function if it is short, else the statements that hold the marks and the short ones beside them. */
function around(b, from, to) {
  fnOf(b);
  const f = fileOf.get(b.path),
    fn = fnOf(b);
  if (fn && fn.to - fn.from <= 20) return [fn.from, fn.to];
  const L = (pos) => lineAt(b.path, pos);
  let holder = null;
  const v = (n) => {
    if (L(n.getStart(f)) > from || L(n.end) < to) return;
    if (
      n.statements?.length &&
      L(n.statements[0].getStart(f)) <= from &&
      L(n.statements.at(-1).end) >= to
    )
      holder = n;
    ts.forEachChild(n, v);
  };
  ts.forEachChild(f, v);
  if (!holder) return [from - 8, to + 8];
  const st = [...holder.statements],
    span = (x) => L(x.end) - L(x.getStart(f)) + 1;
  const i = st.findIndex((x) => L(x.end) >= from),
    j = st.findLastIndex((x) => L(x.getStart(f)) <= to);
  let a = L(st[i].getStart(f)),
    z = L(st[j].end);
  if (st[i - 1] && span(st[i - 1]) <= 4) a = L(st[i - 1].getStart(f));
  if (st[j + 1] && span(st[j + 1]) <= 6) z = L(st[j + 1].end);
  return z - a > 26 ? [Math.max(a, from - 7), Math.min(z, to + 7)] : [a, z];
}
const places = groups.map((g) => {
  const [a, z] = around(g.breaks[0], g.from, g.to);
  const all = rows[g.path] ?? [];
  const marks = new Map();
  for (const b of g.breaks) {
    const e = b.kind === 'function' ? src(b.path).indexOf('\n', b.at[0]) : b.at[1];
    for (let l = b.a; l <= lineAt(b.path, e); l++) {
      const start =
        src(b.path)
          .split('\n')
          .slice(0, l - 1)
          .join('\n').length + (l > 1 ? 1 : 0);
      const line = src(b.path).split('\n')[l - 1];
      const from = Math.max(b.at[0] - start, line.search(/\S/)),
        to = Math.min(e - start, line.length);
      if (to > from) marks.set(l, [...(marks.get(l) ?? []), [from, to]]);
    }
  }
  let i = all.findIndex((r) => r.n >= a && r.k !== '-'),
    j = all.findLastIndex((r) => r.n && r.n <= z && r.k !== '-');
  if (i < 0) throw new Error(`no rows: ${g.path} ${a}`);
  while (all[i]?.k === ' ' && !all[i].h?.trim()) i++;
  const shown = all.slice(i, j + 1).map((r) =>
    r.fold
      ? { fold: r.fold }
      : {
          o: r.o,
          n: r.n,
          k: r.k,
          h: r.k !== '-' && marks.has(r.n) ? mark(r.h, marks.get(r.n)) : r.h,
          ...(r.hang ? { hang: r.hang } : {}),
        },
  );
  const missing = [...marks.keys()].filter((l) => !shown.some((r) => r.n === l && r.k !== '-'));
  if (missing.length) throw new Error(`marked lines not shown: ${g.path} ${missing}`);
  return {
    covers: g.breaks
      .filter((b) => b.kind === 'function' || b.at[1] - b.at[0] > 0)
      .map((b) => [b.a, lineAt(b.path, b.at[1])]),
    fn: g.fn || g.path.split('/').pop(),
    path: g.path,
    from: g.from,
    to: g.to,
    lines: [...marks.keys()].filter((l) => settled.lines[g.path]?.[l]).length,
    tries: g.breaks.map((b) => {
      const [code, said] = words(b);
      return { code, said, ran: b.state === 'not run' ? 0 : b.ran + (b.e2e?.ran ?? 0) };
    }),
    rows: shown,
    rank: Math.min(...g.breaks.map((b) => RANK[b.kind] ?? 2)),
    gist: [
      ...new Set(
        g.breaks.map((b) =>
          words(b)[0]
            .replace(/^(&&|\|\||\?\?|return|await) | (&&|\|\|)$/g, '')
            .replace(/^!(?=[\w(])/, '')
            .replace(/^\((.*)\)$/, '$1'),
        ),
      ),
    ].join(', '),
  };
});
// File by file, the file whose place does the most first; in a file, what does something before what holds a value.
const best = new Map();
for (const p of places) best.set(p.path, Math.min(best.get(p.path) ?? 9, p.rank));
const count = (path) => places.filter((p) => p.path === path).length;
const long = places.length > 15;
places.sort(
  (a, b) =>
    (long ? 0 : best.get(a.path) - best.get(b.path)) ||
    count(b.path) - count(a.path) ||
    (a.path < b.path ? -1 : a.path > b.path ? 1 : a.rank - b.rank || a.from - b.from),
);
for (const p of places) delete p.rank;

// ---- the whole change, line by line ----
const strip = Object.entries(settled.lines)
  .map(([path, st]) => ({
    path,
    s: Object.entries(st)
      .sort((a, b) => a[0] - b[0])
      .map(([l, x]) => {
        if (x !== 'left') return x === 'held' ? 'h' : 'q';
        let i = places.findIndex(
          (p) => p.path === path && p.rows.some((r) => r.n === +l && /<mark>/.test(r.h ?? '')),
        );
        if (i < 0)
          i = places.findIndex(
            (p) => p.path === path && p.covers.some(([a, z]) => l >= a && l <= z),
          );
        if (i < 0) throw new Error(`a line left without a place: ${path} ${l}`);
        return i;
      }),
  }))
  .map(({ path, s }) => {
    const runs = [];
    for (const x of s) {
      const r = runs.at(-1);
      if (r && r[0] === x) r[1]++;
      else runs.push([x, 1]);
    }
    return { path, runs };
  });
for (const p of places) delete p.covers;
const sum = (f) =>
  strip.reduce((a, x) => a + x.runs.filter(([k]) => f(k)).reduce((b, [, n]) => b + n, 0), 0);
const lines = {
  all: sum(() => true),
  held: sum((k) => k === 'h'),
  left: sum((k) => typeof k === 'number'),
  quiet: sum((k) => k === 'q'),
};

// ---- what older tests expect now, and the new tests on the old code ----
const behavior = read(`${WORK}/behavior.json`).find((x) => x.m === m);
const old = read(`${P}/old-code.json`);
const lineOf = (file, title) => {
  const l = src(file)
    .split('\n')
    .findIndex((x) => x.replace(/\\'/g, "'").includes(title.slice(0, 60)));
  return l + 1;
};
const order = (parts) => {
  const out = [...parts];
  for (let i = 0; i + 1 < out.length; i++)
    if (out[i].k === '+' && out[i + 1].k === '-') [out[i], out[i + 1]] = [out[i + 1], out[i]];
  return out;
};
const changed = behavior.rows.map((r) => ({
  parts: order(r.parts),
  ...(r.gone ? { gone: true } : {}),
  tests: r.tests.map((t) => ({ name: t.name, path: t.path, line: t.line })),
}));
const fresh = [
  ...old.fails.map((t) => ({ ...t, old: true })),
  ...old.passes.map((t) => ({ ...t, old: false })),
]
  .filter((t) => t.isNew)
  .map((t) => ({ name: t.title, path: t.file, line: lineOf(t.file, t.title), proven: t.old }))
  .sort(
    (a, b) =>
      Number(a.proven) - Number(b.proven) ||
      (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line),
  );

// ---- what else was looked at ----
const scan = [0, 1, 2, 3, 4, 5, 6, 7]
    .flatMap((i) => read(`${WORK}/scan-${i}.json`))
    .find((x) => x.m === m),
  shape = [0, 1, 2, 3].flatMap((i) => read(`${WORK}/structure-${i}.json`)).find((x) => x.m === m);
const numstat = Object.fromEntries(
  git('diff', '--numstat', base, head)
    .trim()
    .split('\n')
    .map((l) => {
      const [a, d, f] = l.split('\t');
      return [f, [+a, +d]];
    }),
);
const styles = Object.entries(numstat).filter(([f]) => /\.css$/.test(f));
const tests = read(`${WORK}/tests.json`)[key];
const facts = {
  tests,
  fresh: { all: fresh.length, proven: fresh.filter((t) => t.proven).length },
  removed: scan.tests.removed.length,
  off: (scan.tests.off ?? []).length,
  found: scan.found
    .filter((f) => /deletes|runs a program|network|ends a process/.test(f.kind))
    .map((f) => ({ kind: f.kind, path: f.path, line: f.line })),
  copies: shape.copies.length,
  cycles: (shape.cycles ?? []).length,
  packages: (shape.packages ?? shape.links ?? []).length,
  unused: shape.unused.filter((u) => u.own <= 1).length,
  settings: scan.settings,
  styles: styles.map(([f, [a]]) => ({ path: f, lines: a })),
};
const files = Object.keys(rows).map((f) => ({
  path: f,
  added: numstat[f]?.[0] ?? 0,
  removed: numstat[f]?.[1] ?? 0,
  rows: rows[f].map((r) =>
    r.fold
      ? { fold: r.fold }
      : { o: r.o, n: r.n, k: r.k, h: r.h, ...(r.hang ? { hang: r.hang } : {}) },
  ),
}));
const out = {
  key,
  branch,
  title: read(`${WORK}/titles.json`)[key],
  commits: +git('rev-list', '--count', `${base}..${head}`),
  head: head.slice(0, 7),
  lines,
  strip,
  places,
  changed,
  fresh,
  facts,
  files,
};
writeFileSync(
  new URL(`../prototype/data-${key}.js`, import.meta.url),
  `(window.REVIEWS ??= {}).${key} = ${JSON.stringify(out)};\n`,
);
console.log(
  key,
  JSON.stringify(lines),
  'breaks left',
  left.length,
  '→',
  kept.length,
  'places',
  places.length,
  'changed expectations',
  changed.length,
  'new tests',
  fresh.length,
  JSON.stringify(facts),
);
for (const p of places)
  console.log(
    '  ',
    p.fn,
    p.path.split('/').pop(),
    `${p.from}–${p.to}`,
    p.rows.length,
    'rows |',
    p.tries.map((t) => `${t.code} ${t.said} (${t.ran})`).join('; '),
  );
