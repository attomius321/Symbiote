// settle.mjs <folder>: every break's end: noticed by a test, a browser test or the compiler; or not. Then the places left, and each changed line's state.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { breaks } from './breaks.mjs';
const dir = process.argv[2],
  REPO = process.env.REPO ?? process.cwd(),
  W = join(dir, 'w');
const git = (...a) =>
  execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 });
const unit = JSON.parse(readFileSync(join(dir, 'breaks.json'), 'utf8'));
const e2e = existsSync(join(dir, 'e2e.json'))
  ? JSON.parse(readFileSync(join(dir, 'e2e.json'), 'utf8'))
  : null;
const ts = createRequire(join(W, 'package.json'))('typescript');
// The same breaks with their exact places, from a clean copy of the changed files.
const clean = join(dir, 'clean');
rmSync(clean, { recursive: true, force: true });
const text = {};
for (const p of Object.keys(unit.changed)) {
  text[p] = git('show', `${unit.head}:${p}`);
  mkdirSync(dirname(join(clean, p)), { recursive: true });
  writeFileSync(join(clean, p), text[p]);
}
const list = breaks(
  clean,
  new Map(Object.entries(unit.changed).map(([p, l]) => [p, new Set(l)])),
  W,
);
if (list.length !== unit.breaks.length || list.some((b, i) => b.was !== unit.breaks[i].was))
  throw new Error('not the same breaks');
for (const b of list) {
  const u = unit.breaks[b.id - 1];
  Object.assign(b, {
    state: u.state,
    ran: u.ran ?? 0,
    by: u.by,
    how: u.state === 'noticed' ? 'test' : undefined,
  });
  const e = e2e?.[b.id];
  if (e && b.state !== 'noticed') {
    if (e.state === 'noticed') {
      b.state = 'noticed';
      b.how = 'browser';
      b.by = e.by;
    } else {
      b.e2e = e;
      if (e.state === 'open') {
        b.state = 'open';
      }
    }
  }
}
// Words are not logic: a value that is only text.
const wordy = (s) => /^(?:\w+: ?)?(?:(["'`])(?:(?!\1).)*\1(?: ?\+ ?)?)+$/.test(s.trim());
for (const b of list)
  if (b.state !== 'noticed' && /field|value/.test(b.kind)) {
    const s = text[b.path].slice(...b.at).replace(/\s+/g, ' ');
    if (wordy(s)) {
      b.state = 'words';
    }
  }
// A break that changes nothing says nothing: a value of `undefined` made undefined, a fallback of `false` or `null` left out (nothing is as false), and a flag that
// only says whether the component still stands (`let current = true`, false in the effect's clean-up).
const flagsOf = Object.fromEntries(
  Object.entries(text).map(([p, t]) => [
    p,
    new Set(
      [...t.matchAll(/let (\w+) = true;[\s\S]{0,900}?return \(\) => \{[^}]*?\b\1 = false;/g)].map(
        (x) => x[1],
      ),
    ),
  ]),
);
for (const b of list) {
  const own = text[b.path].slice(...b.at).trim(),
    f = flagsOf[b.path];
  if (
    (/field|value/.test(b.kind) && /^(?:[\w$'"-]+: ?)?(?:undefined|null|false)$/.test(own)) ||
    (b.kind === 'fallback' && /^(?:undefined|null|false)$/.test(own)) ||
    f.has(own) ||
    [...f].some((x) => own === `${x} = false;` || own === `!${x}`)
  )
    b.state = 'same';
}
// Would the compiler refuse it? Asked for what a person could write by a slip. Not for a value or a fallback made empty: a wrong one of the same type would pass.
const left = list.filter(
  (b) =>
    (b.state === 'open' || b.state === 'not run') && b.other !== undefined && b.kind !== 'fallback',
);
if (left.length) {
  const groups = new Map();
  for (const b of left) {
    const c = `packages/${b.path.split('/')[1]}/tsconfig.json`;
    groups.set(c, [...(groups.get(c) ?? []), b]);
  }
  for (const [conf, bs] of groups) {
    const cfg = ts.getParsedCommandLineOfConfigFile(
      join(W, conf),
      { noEmit: true },
      { ...ts.sys, onUnRecoverableConfigFileDiagnostic() {} },
    );
    const at = (x) => [join(W, 'packages', x)];
    Object.assign(cfg.options, {
      noEmit: true,
      composite: false,
      incremental: false,
      declaration: false,
      rootDir: undefined,
      outDir: undefined,
      paths: {
        '@symbiote/core/hive-words': at('core/src/hive-words.ts'),
        '@symbiote/core': at('core/src/index.ts'),
        '@symbiote/forge': at('forge/src/index.ts'),
        '@symbiote/monitor': at('monitor/src/index.ts'),
        '@symbiote/log': at('log/src/index.ts'),
        '@symbiote/nexus/appearance': at('nexus/src/appearance.ts'),
        '@symbiote/nexus/registry': at('nexus/src/registry.ts'),
      },
    });
    const over = new Map(Object.entries(text).map(([p, t]) => [join(W, p), { t, v: 1 }]));
    const seen = new Map();
    const host = {
      getScriptFileNames: () => [...new Set(cfg.fileNames)],
      getScriptVersion: (f) => String(over.get(f)?.v ?? 0),
      getScriptSnapshot: (f) => {
        const o = over.get(f);
        if (o) return ts.ScriptSnapshot.fromString(o.t);
        if (!seen.has(f)) seen.set(f, ts.sys.readFile(f));
        const t = seen.get(f);
        return t === undefined ? undefined : ts.ScriptSnapshot.fromString(t);
      },
      getCurrentDirectory: () => dirname(join(W, conf)),
      getCompilationSettings: () => cfg.options,
      getDefaultLibFileName: (o) => ts.getDefaultLibFilePath(o),
      fileExists: ts.sys.fileExists,
      readFile: ts.sys.readFile,
      readDirectory: ts.sys.readDirectory,
      directoryExists: ts.sys.directoryExists,
      getDirectories: ts.sys.getDirectories,
      realpath: ts.sys.realpath,
    };
    const ls = ts.createLanguageService(host);
    const errs = (f) =>
      ls.getSemanticDiagnostics(f).filter((d) => ![6133, 6192, 6196, 6198].includes(d.code)).length;
    const base = new Map();
    for (const b of bs) {
      const f = join(W, b.path),
        o = over.get(f);
      if (!base.has(f)) {
        base.set(f, errs(f));
        if (base.get(f))
          console.log(
            '  type errors before any break in',
            b.path,
            base.get(f),
            ts
              .flattenDiagnosticMessageText(ls.getSemanticDiagnostics(f)[0].messageText, ' ')
              .slice(0, 140),
          );
      }
      const t = text[b.path];
      o.t = t.slice(0, b.at[0]) + (b.kind === 'line' ? '{}' : b.other) + t.slice(b.at[1]);
      o.v++;
      const syn = ls.getSyntacticDiagnostics(f).length;
      if (!syn && errs(f) > base.get(f)) {
        b.state = 'noticed';
        b.how = 'compiler';
        if (process.env.SAY)
          console.log(
            '  the compiler on',
            b.id,
            ls
              .getSemanticDiagnostics(f)
              .map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' ').slice(0, 160))
              .join(' ; '),
          );
      }
      o.t = t;
      o.v++;
    }
  }
}
// The places: breaks left in one function, a few lines apart.
const lineAt = (p, i) => text[p].slice(0, i).split('\n').length;
const places = [];
const still = list.filter((b) => b.state === 'open' || b.state === 'not run'),
  whole = new Set(['line', 'function', 'value', 'field', 'half']);
// One inside a bigger one that went unnoticed says nothing new.
const kept = still
  .filter(
    (b) =>
      !still.some(
        (o) =>
          o !== b &&
          o.path === b.path &&
          whole.has(o.kind) &&
          o.at[0] <= b.at[0] &&
          o.at[1] >= b.at[1] &&
          o.at[1] - o.at[0] > b.at[1] - b.at[0] &&
          !(o.state === 'open' && b.state === 'not run' && o.kind !== 'line'),
      ),
  )
  .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.at[0] - b.at[0]));
for (const b of kept) {
  b.from = lineAt(b.path, b.at[0]);
  b.to = Math.max(b.from, lineAt(b.path, b.at[1]));
  const q = places.at(-1);
  if (q && q.path === b.path && q.fn === b.fn && b.from - q.to <= 6) {
    q.to = Math.max(q.to, b.to);
    q.breaks.push(b.id);
  } else
    places.push({
      path: b.path,
      fn: b.fn,
      from: b.from,
      to: b.kind === 'function' ? b.from : b.to,
      breaks: [b.id],
    });
}
// Each changed line: held (a break in it was noticed, none left), left (a break in it went unnoticed), or nothing to break (words, types, brackets).
const lines = {};
for (const [p, ls] of Object.entries(unit.changed)) {
  const st = {};
  for (const l of ls) st[l] = 'quiet';
  for (const b of list.filter((b) => b.path === p && b.kind !== 'function')) {
    const a = lineAt(p, b.at[0]),
      z = lineAt(p, b.at[1]);
    if (b.state === 'noticed') {
      for (let l = a; l <= z; l++) if (st[l] === 'quiet') st[l] = 'held';
    }
  }
  for (const b of list.filter(
    (b) => b.path === p && (b.state === 'open' || b.state === 'not run'),
  )) {
    const a = lineAt(p, b.at[0]),
      z = b.kind === 'function' ? a : lineAt(p, b.at[1]);
    for (let l = a; l <= z; l++) if (st[l]) st[l] = 'left';
  }
  lines[p] = st;
}
const count = (k, f) => list.filter((b) => b[k] === f).length;
const L = Object.values(lines).flatMap((s) => Object.values(s));
const sum = {
  breaks: list.length,
  test: count('how', 'test'),
  browser: count('how', 'browser'),
  compiler: count('how', 'compiler'),
  open: count('state', 'open'),
  notRun: count('state', 'not run'),
  words: count('state', 'words'),
  same: count('state', 'same'),
  places: places.length,
  lines: L.length,
  held: L.filter((x) => x === 'held').length,
  left: L.filter((x) => x === 'left').length,
};
writeFileSync(
  join(dir, 'settled.json'),
  JSON.stringify({ base: unit.base, head: unit.head, sum, breaks: list, places, lines }),
);
console.log(dir.split('/').pop(), JSON.stringify(sum));
