// How a change fits the code round it: copies of functions that exist, new import cycles, new links between packages, new exports nothing uses.
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
const WORK = process.env.WORK,
  R = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const ts = createRequire(import.meta.url)('typescript');
const K = ts.SyntaxKind;
const git = (...a) =>
  execFileSync('git', ['-C', R, ...a], {
    encoding: 'utf8',
    maxBuffer: 1 << 29,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
const blobs = new Map();
const load = (ids) => {
  const need = [...new Set(ids)].filter((i) => !blobs.has(i));
  if (!need.length) return;
  const out = spawnSync('git', ['-C', R, 'cat-file', '--batch'], {
    input: need.join('\n') + '\n',
    maxBuffer: 1 << 30,
  }).stdout;
  let p = 0;
  for (const id of need) {
    const nl = out.indexOf(10, p);
    const size = Number(out.toString('utf8', p, nl).split(' ')[2]);
    blobs.set(id, out.toString('utf8', nl + 1, nl + 1 + size));
    p = nl + 1 + size + 1;
  }
};
const facts = new Map();
const flat = (s) => s.replace(/\s+/g, ' ').trim();
function read(id, path) {
  const key = `${id}|${path.endsWith('x')}`;
  if (facts.has(key)) return facts.get(key);
  const text = blobs.get(id);
  const f = ts.createSourceFile(
    path,
    text,
    ts.ScriptTarget.Latest,
    true,
    path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const imports = [],
    fns = [],
    exported = [];
  const spec = (n, typeOnly) => imports.push({ to: n.text, typeOnly });
  for (const n of f.statements) {
    if (ts.isImportDeclaration(n)) {
      const c = n.importClause;
      const typeOnly =
        !!c &&
        (c.isTypeOnly ||
          c.phaseModifier === K.TypeKeyword ||
          (!c.name &&
            c.namedBindings &&
            ts.isNamedImports(c.namedBindings) &&
            c.namedBindings.elements.length > 0 &&
            c.namedBindings.elements.every((e) => e.isTypeOnly)));
      spec(n.moduleSpecifier, typeOnly);
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier)
      spec(n.moduleSpecifier, n.isTypeOnly);
    if (n.modifiers?.some((m) => m.kind === K.ExportKeyword)) {
      if (ts.isVariableStatement(n))
        for (const d of n.declarationList.declarations) exported.push(d.name.getText(f));
      else if (n.name) exported.push(n.name.text);
    }
  }
  const tokens = (n) => {
    const out = [];
    const sc = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.JSX, n.getText(f));
    let t;
    while ((t = sc.scan()) !== K.EndOfFileToken) out.push(sc.getTokenText());
    return out;
  };
  const visit = (n) => {
    if (ts.isFunctionLike(n) && n.body) {
      const p = n.parent;
      const name = n.name?.getText(f) ?? (ts.isVariableDeclaration(p) ? p.name.getText(f) : '');
      if (name && name !== 'constructor') {
        const tk = tokens(n.body);
        if (tk.length >= 45) {
          const g = new Set();
          for (let i = 0; i + 5 <= tk.length; i++) g.add(tk.slice(i, i + 5).join(' '));
          fns.push({
            name,
            line: f.getLineAndCharacterOfPosition(n.getStart(f)).line + 1,
            n: tk.length,
            g,
            body: tk.join(' '),
          });
        }
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(f);
  const r = { imports, fns, exported, text };
  facts.set(key, r);
  return r;
}
const tree = (sha) => {
  const m = new Map();
  for (const l of git('ls-tree', '-r', sha, 'packages').split('\n')) {
    const x = /^\d+ blob (\w+)\t(.*)$/.exec(l);
    if (x && /^packages\/[^/]+\/src\/.*\.tsx?$/.test(x[2]) && !/\.d\.ts$/.test(x[2]))
      m.set(x[2], x[1]);
  }
  return m;
};
const resolve = (t, from, to) => {
  if (!to.startsWith('.')) {
    const m = /^@symbiote\/([a-z-]+)(\/.*)?$/.exec(to);
    return m ? `packages/${m[1]}/src/${m[2] ? m[2].slice(1) : 'index'}.ts` : null;
  }
  const p = posix.join(posix.dirname(from), to).replace(/\.js$/, '');
  for (const e of ['.ts', '.tsx']) if (t.has(p + e)) return p + e;
  return null;
};
function cycles(t) {
  const g = new Map();
  for (const [p, id] of t)
    g.set(
      p,
      read(id, p)
        .imports.filter((i) => !i.typeOnly)
        .map((i) => resolve(t, p, i.to))
        .filter((x) => x && t.has(x) && x !== p),
    );
  const idx = new Map(),
    low = new Map(),
    st = [],
    on = new Set(),
    out = [];
  let k = 0;
  const go = (v) => {
    idx.set(v, k);
    low.set(v, k++);
    st.push(v);
    on.add(v);
    for (const w of g.get(v) ?? []) {
      if (!idx.has(w)) {
        go(w);
        low.set(v, Math.min(low.get(v), low.get(w)));
      } else if (on.has(w)) low.set(v, Math.min(low.get(v), idx.get(w)));
    }
    if (low.get(v) === idx.get(v)) {
      const c = [];
      let w;
      do {
        w = st.pop();
        on.delete(w);
        c.push(w);
      } while (w !== v);
      if (c.length > 1) out.push(c.sort());
    }
  };
  for (const v of g.keys()) if (!idx.has(v)) go(v);
  return out;
}
const links = (t) => {
  const s = new Set();
  for (const [p, id] of t)
    for (const i of read(id, p).imports) {
      const m = /^@symbiote\/([a-z-]+)/.exec(i.to);
      if (m) s.add(`${p.split('/')[1]} → ${m[1]}${i.typeOnly ? ' (types)' : ''}`);
    }
  return s;
};
const [i, n] = process.argv.slice(2).map(Number);
const merges = git('log', '--merges', '--first-parent', 'main', '-80', '--format=%H %s')
  .trim()
  .split('\n')
  .filter((_, k) => k % n === i);
const rows = [];
for (const m of merges) {
  const [h, ...s] = m.split(' ');
  const base = git('merge-base', `${h}^1`, `${h}^2`).trim(),
    head = `${h}^2`;
  const tb = tree(base),
    th = tree(head);
  const ch = [...th].filter(([p, id]) => tb.get(p) !== id);
  if (
    !ch.length ||
    git('diff', '--name-only', base, head)
      .split('\n')
      .some((p) => p.startsWith('spikes/'))
  )
    continue;
  load([...tb.values(), ...th.values()]);
  const before = new Set();
  for (const [p, id] of tb) for (const f of read(id, p).fns) before.add(f.body);
  const all = [];
  for (const [p, id] of th) for (const f of read(id, p).fns) all.push({ ...f, p });
  const wasNames = new Set();
  for (const [p, id] of tb) for (const f of read(id, p).fns) wasNames.add(`${p}|${f.name}`);
  const fresh = all.filter((f) => !before.has(f.body) && ch.some(([p]) => p === f.p));
  const copies = [];
  for (const f of fresh) {
    let best = null;
    for (const o of all) {
      if (
        o === f ||
        (o.p === f.p &&
          o.line <= f.line + 400 &&
          (o.body.includes(f.body) || f.body.includes(o.body)))
      )
        continue;
      if (o.n < f.n * 0.6 || o.n > f.n * 1.7) continue;
      let k = 0;
      for (const x of f.g) if (o.g.has(x)) k++;
      const sim = k / Math.min(f.g.size, o.g.size);
      if (sim >= 0.6 && (!best || sim > best.sim))
        best = {
          sim: +sim.toFixed(2),
          name: o.name,
          p: o.p,
          line: o.line,
          known: before.has(o.body),
        };
    }
    if (best)
      copies.push({
        name: f.name,
        p: f.p,
        line: f.line,
        n: f.n,
        isNew: !wasNames.has(`${f.p}|${f.name}`),
        of: best,
      });
  }
  const cb = new Set(cycles(tb).map((c) => c.join(' '))),
    nc = cycles(th).filter((c) => !cb.has(c.join(' ')));
  const lb = links(tb),
    nl = [...links(th)].filter((l) => !lb.has(l));
  const eb = new Set([...tb].flatMap(([p, id]) => read(id, p).exported));
  const texts = [...th].map(([p, id]) => [p, read(id, p).text]);
  const unused = [];
  for (const [p, id] of ch)
    for (const e of read(id, p).exported) {
      if (eb.has(e) || /index\.ts$/.test(p)) continue;
      const re = new RegExp(`\\b${e.replace(/\$/g, '\\$')}\\b`);
      if (!texts.some(([q, t]) => q !== p && !/index\.ts$/.test(q) && re.test(t))) {
        const own = (
          read(id, p).text.match(new RegExp(`\\b${e.replace(/\$/g, '\\$')}\\b`, 'g')) ?? []
        ).length;
        unused.push({ name: e, p, own });
      }
    }
  rows.push({
    m: h.slice(0, 8),
    s: s
      .join(' ')
      .replace(/^Merge /, '')
      .slice(0, 60),
    fresh: fresh.length,
    copies,
    cycles: nc,
    links: nl,
    unused,
  });
}
writeFileSync(`${WORK}/structure-${i}.json`, JSON.stringify(rows));
console.log(i, rows.length);
