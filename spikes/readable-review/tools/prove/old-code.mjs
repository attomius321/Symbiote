// old-code.mjs <folder> <base> <head>: do the change's new and changed unit tests fail on the code as it was? One that passes there proves nothing about the change.
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  readdirSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
const [dir, base, head] = process.argv.slice(2),
  REPO = process.env.REPO ?? process.cwd();
const git = (...a) =>
  execFileSync('git', ['-C', REPO, ...a], {
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    stdio: ['ignore', 'pipe', 'ignore'], // a test file that is new or gone: no words about it
  });
const root = join(dir, 'old');
rmSync(root, { recursive: true, force: true });
mkdirSync(root, { recursive: true });
execFileSync('sh', ['-c', `git -C ${REPO} archive ${base} | tar -x -C ${root}`]);
symlinkSync(join(dir, 'w', 'node_modules'), join(root, 'node_modules'));
for (const p of readdirSync(join(root, 'packages'))) {
  const nm = join(dir, 'w', 'packages', p, 'node_modules');
  if (existsSync(nm)) execFileSync('cp', ['-a', nm, join(root, 'packages', p, 'node_modules')]);
}
const names = git('diff', '--name-only', '--diff-filter=AMR', base, head, '--', 'packages')
  .trim()
  .split('\n')
  .filter((p) => /^packages\/[^/]+\/test\//.test(p));
for (const p of names) {
  mkdirSync(dirname(join(root, p)), { recursive: true });
  writeFileSync(
    join(root, p),
    execFileSync('git', ['-C', REPO, 'show', `${head}:${p}`], { maxBuffer: 1 << 28 }),
  );
}
const files = names.filter((p) => /\.test\.ts$/.test(p));
execFileSync('sh', [
  '-c',
  `cd ${root} && git init -q && git -c user.name=x -c user.email=x@example.com add -A && git -c user.name=x -c user.email=x@example.com commit -qm old`,
]);
const go = (cwd, out) => {
  spawnSync(
    'node',
    [
      'node_modules/vitest/vitest.mjs',
      'run',
      ...files,
      '--reporter=json',
      `--outputFile=${out}`,
      '--maxWorkers=6',
    ],
    { cwd, encoding: 'utf8', maxBuffer: 1 << 28 },
  );
  const r = new Map();
  for (const t of JSON.parse(readFileSync(out, 'utf8')).testResults) {
    const p = t.name.slice(cwd.length + 1);
    r.set(p, {
      status: t.status,
      tests: new Map(
        t.assertionResults.map((x) => [[...x.ancestorTitles, x.title].join(' > '), x.status]),
      ),
    });
  }
  return r;
};
const old = go(root, `${dir}/old.json`);
const now = JSON.parse(readFileSync(`${dir}/base.json`, 'utf8'));
const res = { fails: [], passes: [], files: files.length };
// Which tests are new or changed: by their code in the two versions, not by the text round them.
const ts = createRequire(join(dir, 'w', 'package.json'))('typescript');
const bodies = (sha, p) => {
  let t = '';
  try {
    t = git('show', `${sha}:${p}`);
  } catch {
    return new Map();
  }
  const f = ts.createSourceFile(p, t, 99, true),
    m = new Map();
  const visit = (n) => {
    if (ts.isCallExpression(n)) {
      let e = n.expression;
      if (ts.isCallExpression(e)) e = e.expression;
      while (ts.isPropertyAccessExpression(e)) e = e.expression;
      if (
        ts.isIdentifier(e) &&
        /^(it|test)$/.test(e.text) &&
        n.arguments[0] &&
        (ts.isStringLiteralLike(n.arguments[0]) || ts.isTemplateExpression(n.arguments[0]))
      ) {
        m.set(n.arguments[0].getText(f).slice(1, -1), n.getText(f).replace(/\s+/g, ' '));
        return;
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(f);
  return m;
};
for (const p of files) {
  const a = bodies(base, p),
    b = bodies(head, p);
  const o = old.get(p);
  for (const [title, body] of b) {
    if (a.has(title) && a.get(title).trim() === body.trim()) continue;
    const plain = title.replace(/\\(['"`])/g, '$1');
    const all = [...(o?.tests ?? new Map())].filter(
      ([k]) =>
        k.endsWith(plain) ||
        (/%s|\$\{|\$\w/.test(title) &&
          k.includes(plain.split(/%s|\$/)[0]) &&
          plain.split(/%s|\$/)[0].length > 8),
    );
    const failed =
      !o || (o.status !== 'passed' && !o.tests.size) || all.some(([, s]) => s === 'failed');
    (failed ? res.fails : res.passes).push({ file: p, title: plain, isNew: !a.has(title) });
  }
}
writeFileSync(`${dir}/old-code.json`, JSON.stringify(res));
console.log(
  dir.split('/').pop(),
  `${files.length} test files; new or changed tests: ${res.fails.length + res.passes.length}, fail on the old code: ${res.fails.length}, pass there too: ${res.passes.length}`,
);
rmSync(root, { recursive: true, force: true });
