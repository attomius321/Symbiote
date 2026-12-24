// What older tests expect now that they did not before: each changed expectation as one small difference, the same ones together.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const WORK = process.env.WORK;
const ts = createRequire(import.meta.url)('typescript');
const K = ts.SyntaxKind;
/** An expectation as words: comments gone, a string in its words, each with the space that stood before it. */
export function words(code) {
  const sc = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, code);
  const out = [];
  let space = false;
  for (let t = sc.scan(); t !== K.EndOfFileToken; t = sc.scan()) {
    if (t === K.WhitespaceTrivia || t === K.NewLineTrivia) {
      space = true;
      continue;
    }
    if (t === K.SingleLineCommentTrivia || t === K.MultiLineCommentTrivia) {
      space = true;
      continue;
    }
    if (t === K.SlashToken || t === K.SlashEqualsToken) t = sc.reScanSlashToken();
    const s = sc.getTokenText();
    if (
      t === K.StringLiteral ||
      t === K.NoSubstitutionTemplateLiteral ||
      t === K.TemplateHead ||
      t === K.RegularExpressionLiteral
    ) {
      const q = s[0];
      const parts = s
        .split(/(\s+|(?<=[^\w\s])|(?=[^\w\s]))/)
        .filter((x) => x !== undefined && x !== '');
      for (const p of parts) {
        if (/^\s+$/.test(p)) {
          space = true;
          continue;
        }
        out.push({ s: p, sp: space, str: true });
        space = false;
      }
    } else {
      out.push({ s, sp: space });
      space = false;
    }
  }
  return out;
}
function diff(a, b) {
  const n = a.length,
    m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      L[i][j] = a[i].s === b[j].s ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  const push = (k, t) => {
    const l = out.at(-1);
    if (l && l.k === k) l.t.push(t);
    else out.push({ k, t: [t] });
  };
  let i = 0,
    j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i].s === b[j].s) {
      push('=', b[j]);
      i++;
      j++;
    } else if (j < m && (i === n || L[i][j + 1] >= L[i + 1][j])) push('+', b[j++]);
    else push('-', a[i++]);
  }
  return { out, same: L[0][0] / Math.max(n, m, 1) };
}
/** What a test expects: the matcher and its value. How the test finds the thing is left out. */
export function expected(code) {
  const f = ts.createSourceFile('x.ts', code, 99, true);
  let best = null;
  const v = (n) => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
      let e = n.expression.expression,
        not = '';
      while (ts.isPropertyAccessExpression(e)) {
        if (e.name.text === 'not') not = 'not ';
        e = e.expression;
      }
      if (
        ts.isCallExpression(e) &&
        /^expect(\.(poll|soft))?$/.test(e.expression.getText(f)) &&
        !best
      )
        best = {
          subject: e.arguments[0]?.getText(f) ?? '',
          matcher: not + n.expression.name.text,
          value: n.arguments
            .filter((a) => !/^(POLL|WAIT|SLOW|\{ ?timeout)/.test(a.getText(f)))
            .map((a) => a.getText(f))
            .join(', '),
        };
    }
    ts.forEachChild(n, v);
  };
  v(f);
  return best;
}
const text = (t) => t.map((x) => (x.sp ? ' ' : '') + x.s).join('');
export function behavior(changed) {
  const groups = new Map();
  let gone = 0,
    fresh = 0;
  for (const t of changed) {
    const G0 = t.gone.map(expected),
      F0 = t.fresh.map(expected);
    const side = (x) =>
      words(`${x.value}`).filter((w, i, a) => !(w.s === ',' && /^[\])}]$/.test(a[i + 1]?.s ?? '')));
    const same = new Set();
    /* only found another way: the same value under the same matcher */ const G = [],
      F = [];
    for (const f0 of F0) F.push(f0 ? Object.assign(side(f0), { x: f0 }) : []);
    for (const [i, g0] of G0.entries()) {
      if (!g0) continue;
      const j = F0.findIndex(
        (f0, j) =>
          f0 &&
          !same.has(j) &&
          f0.matcher === g0.matcher &&
          text(side(f0)).trim() === text(side(g0)).trim(),
      );
      if (j >= 0) {
        same.add(j);
        continue;
      }
      G.push(Object.assign(side(g0), { x: g0 }));
    }
    const used = new Set(same);
    for (const [gi, g] of G.entries()) {
      let best = null;
      for (const [fi, f] of F.entries()) {
        if (used.has(fi) || g.length > 900 || f.length > 900) continue;
        if (!f.x) continue;
        const d = diff(g, f);
        const alike =
          d.same +
          (f.x.subject === g.x.subject ? 0.5 : 0) +
          (f.x.matcher === g.x.matcher ? 0.05 : 0);
        if ((d.same >= 0.45 || f.x.subject === g.x.subject) && (!best || alike > best.alike))
          best = { fi, d, alike };
      }
      if (!best) {
        gone++;
        const key = `gone|${g.x.matcher} ${text(g).trim()}`;
        const e = groups.get(key) ?? {
          gone: true,
          parts: [{ k: '-', s: `${g.x.matcher} ${text(g).trim()}`.trim() }],
          tests: [],
        };
        e.tests.push(t);
        groups.set(key, e);
        continue;
      }
      used.add(best.fi);
      const parts = best.d.out.map((p) => ({ k: p.k, s: text(p.t), w: p.t }));
      const key = parts
        .filter((p) => p.k !== '=')
        .map(
          (p) =>
            p.k +
            p.s
              .replace(/[^\p{L}\p{N}]+/gu, ' ')
              .trim()
              .toLowerCase(),
        )
        .filter((x) => x.length > 1)
        .join('|');
      if (!key) continue;
      const e = groups.get(key) ?? { parts, tests: [] };
      e.tests.push(t);
      if (parts.reduce((a, p) => a + p.s.length, 0) < e.parts.reduce((a, p) => a + p.s.length, 0))
        e.parts = parts;
      groups.set(key, e);
    }
    fresh += F.length - used.size;
  }
  return {
    rows: [...groups.values()]
      .map((g) => ({
        ...(g.gone ? { gone: true } : {}),
        parts: cut(g.parts),
        tests: g.tests.map(({ name, path, line }) => ({ name, path, line })),
      }))
      .sort((a, b) => b.tests.length - a.tests.length),
    gone,
    fresh,
  };
}
/** Only the words near a difference. */
function cut(parts) {
  const N = 9;
  return parts.flatMap((p, i) => {
    if (p.k !== '=' || !p.w) return [{ k: p.k, s: p.s }];
    const w = p.w;
    if (i === 0) return [{ k: '=', s: (w.length > N ? '… ' : '') + text(w.slice(-N)).trimStart() }];
    if (i === parts.length - 1)
      return [{ k: '=', s: text(w.slice(0, N)) + (w.length > N ? ' …' : '') }];
    return w.length > 2 * N
      ? [{ k: '=', s: text(w.slice(0, N)) + ' … ' + text(w.slice(-N)).trimStart() }]
      : [{ k: '=', s: p.s }];
  });
}
if (process.argv[1].endsWith('behavior.mjs')) {
  const rows = [];
  for (let i = 0; i < 8; i++)
    rows.push(...JSON.parse(readFileSync(`${WORK}/scan-${i}.json`, 'utf8')));
  const res = rows.map((r) => ({
    m: r.m,
    s: r.s,
    n: r.tests.changed.filter((t) => t.gone.length).length,
    ...behavior(r.tests.changed.filter((t) => t.gone.length)),
  }));
  const some = res.filter((r) => r.rows.length);
  const c = some.map((r) => r.rows.length).sort((a, b) => a - b);
  console.log(
    'merges',
    rows.length,
    'with a changed expectation',
    some.length,
    'tests',
    res.reduce((a, r) => a + r.n, 0),
    'rows',
    c.reduce((a, b) => a + b, 0),
    'median',
    c[Math.floor(c.length / 2)],
    'most',
    c.at(-1),
    'all',
    c.join(' '),
  );
  const show = process.argv.slice(2);
  for (const r of res.filter((r) => show.includes(r.m))) {
    console.log('\n', r.m, r.s);
    for (const g of r.rows)
      console.log(
        '  ×' + g.tests.length,
        g.parts
          .map((p) =>
            p.k === '='
              ? p.s
              : p.k === '+'
                ? `\x1b[32m{+${p.s}+}\x1b[0m`
                : `\x1b[31m[-${p.s}-]\x1b[0m`,
          )
          .join(''),
      );
  }
  writeFileSync(`${WORK}/behavior.json`, JSON.stringify(res));
}
