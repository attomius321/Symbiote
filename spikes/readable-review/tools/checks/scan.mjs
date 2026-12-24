// What a change does to the safety net round the code: tests taken out, switched off or changed; checks switched off; errors dropped;
// new deletes, writes, processes and network calls; tool settings; exports gone or changed. New ones only: base against head, moved code apart.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const WORK = process.env.WORK,
  R = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const ts = createRequire(import.meta.url)('typescript');
const K = ts.SyntaxKind;
export const git = (...a) =>
  execFileSync('git', ['-C', R, ...a], {
    encoding: 'utf8',
    maxBuffer: 1 << 29,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
const show = (sha, p) => {
  try {
    return git('show', `${sha}:${p}`);
  } catch {
    return '';
  }
};
const isTest = (p) => /\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)(test|tests|e2e)\//.test(p),
  isCode = (p) => /\.[cm]?[jt]sx?$/.test(p) && !/^spikes\/|\/fixtures\/|\.d\.ts$/.test(p);
const parse = (t, p) =>
  ts.createSourceFile(
    p,
    t,
    ts.ScriptTarget.Latest,
    true,
    p.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
const flat = (s) => s.replace(/\s+/g, ' ').trim();
const DISK = /^(rm|rmSync|unlink|unlinkSync|rmdir|rmdirSync|truncate)$/,
  WRITE =
    /^(writeFile|writeFileSync|appendFile|appendFileSync|rename|renameSync|cp|cpSync|copyFile|writeFileWhole|writeJson)$/,
  RUN = /^(spawn|spawnSync|exec|execFile|execFileSync|execSync|fork)$/,
  NET = /^(fetch|request|createServer|connect)$/;
/** What stands in a file's code that loosens a check or reaches out of the program. */
function signals(text, path) {
  const f = parse(text, path),
    out = [];
  const at = (n) => f.getLineAndCharacterOfPosition(n.getStart(f)).line + 1;
  const add = (kind, n, words) =>
    out.push({ kind, line: at(n), text: flat(words ?? n.getText(f)).slice(0, 160) });
  text.split('\n').forEach((l, i) => {
    const m = /(@ts-(?:ignore|expect-error|nocheck)|eslint-disable[a-z-]*)/.exec(l);
    if (m && /\/\/|\/\*/.test(l))
      out.push({ kind: 'check off', line: i + 1, text: flat(l).slice(0, 160) });
  });
  const uses = (block, name) => {
    let yes = false;
    const v = (n) => {
      if (ts.isIdentifier(n) && n.text === name) yes = true;
      ts.forEachChild(n, v);
    };
    ts.forEachChild(block, v);
    return yes;
  };
  const visit = (n) => {
    if (n.kind === K.AnyKeyword) add('any', n, n.parent.getText(f));
    if (ts.isAsExpression(n) && !/^const$/.test(n.type.getText(f)))
      add(
        ts.isAsExpression(n.expression) && n.expression.type.kind === K.UnknownKeyword
          ? 'forced cast'
          : 'cast',
        n,
      );
    if (ts.isNonNullExpression(n)) add('non-null !', n);
    if (ts.isCatchClause(n)) {
      const v = n.variableDeclaration?.name;
      const throws = /\bthrow\b/.test(n.block.getText(f));
      if (!throws && (!v || (ts.isIdentifier(v) && !uses(n.block, v.text))))
        add('error dropped', n, n.parent.getText(f).slice(0, 90) + ' … ' + n.getText(f));
    }
    if (ts.isCallExpression(n)) {
      const e = n.expression,
        name = ts.isPropertyAccessExpression(e) ? e.name.text : ts.isIdentifier(e) ? e.text : '';
      if (name === 'catch' && n.arguments[0]) {
        const a = n.arguments[0];
        const p =
          ts.isArrowFunction(a) || ts.isFunctionExpression(a) ? a.parameters[0]?.name : null;
        if (
          (ts.isArrowFunction(a) || ts.isFunctionExpression(a)) &&
          (!p || (ts.isIdentifier(p) && !uses(a.body, p.text))) &&
          !/\bthrow\b/.test(a.getText(f))
        )
          add('error dropped', n);
      }
      if (DISK.test(name)) add('deletes', n);
      else if (WRITE.test(name)) add('writes', n);
      else if (
        RUN.test(name) &&
        (ts.isIdentifier(e) || /^(cp|childProcess|child_process|proc)\./.test(e.getText(f)))
      )
        add('runs a program', n);
      else if (NET.test(name) && !/\.test$/.test(e.getText(f))) add('network', n);
      if (/^(kill|exit)$/.test(name) && /process/.test(e.getText(f))) add('ends a process', n);
    }
    ts.forEachChild(n, visit);
  };
  visit(f);
  return out;
}
/** A statement without its comments, on one line. */
function bare(code) {
  const sc = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, code);
  let out = '',
    gap = false,
    braces = [];
  for (let t = sc.scan(); t !== K.EndOfFileToken; t = sc.scan()) {
    if (
      t === K.WhitespaceTrivia ||
      t === K.NewLineTrivia ||
      t === K.SingleLineCommentTrivia ||
      t === K.MultiLineCommentTrivia
    ) {
      gap = true;
      continue;
    }
    if ((t === K.SlashToken || t === K.SlashEqualsToken) && /[(,=:[!&|?{};]\s*$/.test(out))
      t = sc.reScanSlashToken();
    if (t === K.TemplateHead) braces.push(0);
    else if (t === K.OpenBraceToken && braces.length) braces[braces.length - 1]++;
    else if (t === K.CloseBraceToken && braces.length) {
      if (braces.at(-1) === 0) {
        t = sc.reScanTemplateToken(false);
        if (t === K.TemplateTail) braces.pop();
      } else braces[braces.length - 1]--;
    }
    out += (gap && out ? ' ' : '') + sc.getTokenText();
    gap = false;
  }
  return out;
}
/** Every test by its title, with its body, its assertions, and whether it runs. */
function tests(text, path) {
  const f = parse(text, path),
    out = new Map();
  const visit = (n, where) => {
    if (ts.isCallExpression(n)) {
      let e = n.expression,
        mods = [];
      if (ts.isCallExpression(e)) e = e.expression;
      while (ts.isPropertyAccessExpression(e)) {
        mods.push(e.name.text);
        e = e.expression;
      }
      const root = ts.isIdentifier(e) ? e.text : '';
      const title = n.arguments[0];
      const fn = n.arguments.find((a) => ts.isArrowFunction(a) || ts.isFunctionExpression(a));
      if (
        /^(it|test|describe|suite)$/.test(root) &&
        title &&
        (ts.isStringLiteralLike(title) || ts.isTemplateExpression(title))
      ) {
        const name = (where ? `${where} › ` : '') + flat(title.getText(f).slice(1, -1));
        const off = mods.some((m) => /^(skip|fixme|todo|fails)$/.test(m)),
          only = mods.includes('only');
        if (/^(describe|suite)$/.test(root) || mods.includes('describe')) {
          ts.forEachChild(n, (c) => visit(c, name));
          return;
        }
        if (fn) {
          const asserts = [];
          const v = (x) => {
            if (ts.isExpressionStatement(x) && /\bexpect\b|assert/.test(x.getText(f).slice(0, 60)))
              asserts.push(bare(x.getText(f)));
            ts.forEachChild(x, v);
          };
          v(fn);
          out.set(name, {
            line: f.getLineAndCharacterOfPosition(n.getStart(f)).line + 1,
            body: flat(fn.getText(f)),
            asserts,
            off,
            only,
            slow: /setTimeout\(|slow\(/.test(fn.getText(f)),
          });
          return;
        }
        if (off) out.set(name, { line: 1, body: '', asserts: [], off, only });
      }
    }
    ts.forEachChild(n, (c) => visit(c, where));
  };
  visit(f, '');
  return out;
}
/** The exported names and what callers see of them. */
function exportsOf(text, path) {
  const f = parse(text, path),
    out = new Map();
  const sig = (n) => {
    if (ts.isFunctionDeclaration(n))
      return flat(text.slice(n.getStart(f), n.body ? n.body.getStart(f) : n.end));
    if (ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n) || ts.isEnumDeclaration(n))
      return flat(n.getText(f).replace(/\/\*\*[\s\S]*?\*\//g, ''));
    return '';
  };
  for (const n of f.statements) {
    if (!n.modifiers?.some((m) => m.kind === K.ExportKeyword)) continue;
    if (ts.isVariableStatement(n))
      for (const d of n.declarationList.declarations)
        out.set(d.name.getText(f), { sig: '', line: 0 });
    else if (n.name)
      out.set(n.name.text, {
        sig: sig(n),
        line: f.getLineAndCharacterOfPosition(n.getStart(f)).line + 1,
      });
  }
  return out;
}
export function scan(base, head) {
  const files = git('diff', '-M', '--name-status', base, head)
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [s, a, b] = l.split('\t');
      return { s: s[0], from: a, path: b ?? a };
    });
  const pool = new Map(),
    found = [];
  const code = files.filter((f) => isCode(f.path) || isCode(f.from));
  const key = (x) => `${x.kind}|${x.text}`;
  for (const f of code.filter((f) => !isTest(f.path))) {
    f.b = f.s === 'A' ? '' : show(base, f.from);
    f.h = f.s === 'D' ? '' : show(head, f.path);
    for (const x of signals(f.b, f.path)) pool.set(key(x), (pool.get(key(x)) ?? 0) + 1);
  }
  for (const f of code.filter((f) => !isTest(f.path)))
    for (const x of signals(f.h, f.path)) {
      const n = pool.get(key(x)) ?? 0;
      if (n > 0) {
        pool.set(key(x), n - 1);
        continue;
      }
      found.push({ ...x, path: f.path });
    }
  // The tests: gone, off, changed. A test that moved to another file is not gone.
  const was = new Map(),
    now = new Map();
  for (const f of code.filter((f) => isTest(f.path))) {
    if (f.s !== 'A')
      for (const [n, t] of tests(show(base, f.from), f.from)) was.set(n, { ...t, path: f.from });
    if (f.s !== 'D')
      for (const [n, t] of tests(show(head, f.path), f.path)) now.set(n, { ...t, path: f.path });
  }
  const t = { added: 0, removed: [], off: [], changed: [], weaker: [] };
  const bodies = new Set([...now.values()].map((x) => x.body));
  for (const [n, x] of now) {
    const b = was.get(n);
    if (!b) {
      t.added++;
      if (x.off || x.only) t.off.push({ name: n, path: x.path, line: x.line });
      continue;
    }
    if ((x.off && !b.off) || (x.only && !b.only))
      t.off.push({ name: n, path: x.path, line: x.line });
    if (x.body !== b.body) {
      const have = [...x.asserts],
        gone = b.asserts.filter((a) => {
          const i = have.indexOf(a);
          if (i >= 0) have.splice(i, 1);
          return i < 0;
        });
      t.changed.push({ name: n, path: x.path, line: x.line, gone, fresh: have });
      if (gone.length > have.length)
        t.weaker.push({ name: n, path: x.path, line: x.line, gone, fresh: have });
    }
  }
  for (const [n, x] of was)
    if (!now.has(n) && !bodies.has(x.body)) t.removed.push({ name: n, path: x.path });
  // Exports: gone or with another shape.
  const eb = new Map(),
    eh = new Map();
  for (const f of code.filter((f) => !isTest(f.path))) {
    for (const [n, x] of exportsOf(f.b, f.path)) eb.set(n, x);
    for (const [n, x] of exportsOf(f.h, f.path)) eh.set(n, { ...x, path: f.path });
  }
  const shape = [...eh]
      .filter(([n, x]) => eb.has(n) && eb.get(n).sig !== x.sig)
      .map(([n, x]) => ({ name: n, path: x.path, line: x.line })),
    gone = [...eb.keys()].filter((n) => !eh.has(n));
  const settings = files
    .map((f) => f.path)
    .filter((p) =>
      /(^|\/)package\.json$|pnpm-lock|pnpm-workspace|^\.github\/|^ci\/|^action|\.claude\/|vitest\.config|playwright\.config|tsconfig|eslint\.config|\.prettier|\.npmrc|^symbiote\/config\.json/.test(
        p,
      ),
    );
  return {
    files: files.length,
    found,
    tests: t,
    shape,
    gone,
    settings,
    fresh: [...eh.keys()].filter((n) => !eb.has(n)).length,
  };
}
if (process.argv[1].endsWith('scan.mjs')) {
  const [i, n] = process.argv.slice(2).map(Number);
  const merges = git('log', '--merges', '--first-parent', 'main', '-80', '--format=%H %s')
    .trim()
    .split('\n')
    .filter((_, k) => k % n === i);
  const rows = [];
  for (const m of merges) {
    const [h, ...s] = m.split(' ');
    const base = git('merge-base', `${h}^1`, `${h}^2`).trim();
    const names = git('diff', '-M', '--name-only', base, `${h}^2`).trim().split('\n');
    if (!names.some((p) => isCode(p) && !isTest(p)) || names.some((p) => /^spikes\//.test(p)))
      continue;
    rows.push({
      m: h.slice(0, 8),
      s: s
        .join(' ')
        .replace(/^Merge /, '')
        .slice(0, 60),
      ...scan(base, `${h}^2`),
    });
  }
  writeFileSync(`${WORK}/scan-${i}.json`, JSON.stringify(rows));
  console.log(i, rows.length);
}
