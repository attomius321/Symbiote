// prove.mjs <folder> <base> <head> [shards]: which breaks of a change does no unit test notice?
import { execFileSync, fork, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { breaks } from './breaks.mjs';
const [dir, base, head, shards = '8'] = process.argv.slice(2),
  HERE = dirname(fileURLToPath(import.meta.url)),
  REPO = process.env.REPO ?? process.cwd();
const root = join(dir, 'w');
const t0 = Date.now();
const say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), ...a);
const git = (...a) =>
  execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 });
const changed = new Map();
let path = '';
for (const l of git('diff', '-U0', '-M', base, head, '--', 'packages').split('\n')) {
  if (l.startsWith('+++ ')) path = l.slice(6);
  const m = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(l);
  if (m && /^packages\/[^/]+\/src\/.*\.tsx?$/.test(path) && !/\.d\.ts$/.test(path)) {
    const s = changed.get(path) ?? new Set();
    for (let i = 0; i < Number(m[2] ?? 1); i++) s.add(Number(m[1]) + i);
    if (s.size) changed.set(path, s);
  }
}
// Only these lines, when they are given (bugs.mjs).
if (process.env.LINES) {
  changed.clear();
  for (const { path, line } of JSON.parse(process.env.LINES))
    changed.set(path, (changed.get(path) ?? new Set()).add(line));
}
let list = breaks(root, changed);
const ts = createRequire(join(root, 'package.json'))('typescript');
for (const p of changed.keys()) {
  const r = ts.transpileModule(readFileSync(join(root, p), 'utf8'), {
    reportDiagnostics: true,
    fileName: p,
    compilerOptions: { target: 99, module: 99, jsx: 4 },
  });
  if (r.diagnostics.length) {
    console.log(
      'does not parse',
      p,
      ts.flattenDiagnosticMessageText(r.diagnostics[0].messageText, ' '),
      readFileSync(join(root, p), 'utf8').slice(
        Math.max(0, r.diagnostics[0].start - 200),
        r.diagnostics[0].start + 80,
      ),
    );
    process.exit(1);
  }
}
writeFileSync(
  join(root, 'vitest.prove.config.ts'),
  `import { mergeConfig } from 'vitest/config'; import base from './vitest.config.js'; export default mergeConfig(base, { test: { setupFiles: ['${HERE}/setup.mjs'] } });\n`,
);
const hits = join(dir, 'hits');
say(`${list.length} breaks in ${changed.size} files`);
const before =
  process.env.REUSE && existsSync(`${dir}/breaks.json`) && existsSync(`${dir}/base.json`)
    ? JSON.parse(readFileSync(`${dir}/breaks.json`, 'utf8'))
    : null;
const reuse = Boolean(
  before &&
  before.head === head &&
  before.breaks.length === list.length &&
  list.every(
    (m, i) =>
      m.id === before.breaks[i].id &&
      m.was === before.breaks[i].was &&
      m.line === before.breaks[i].line,
  ),
);
if (process.env.REUSE && !reuse) say('not the same breaks: the first run again');
if (!reuse) {
  rmSync(hits, { recursive: true, force: true });
  mkdirSync(hits);
}
const run = reuse
  ? { stdout: '', stderr: '' }
  : spawnSync(
      'node',
      [
        'node_modules/vitest/vitest.mjs',
        'related',
        ...changed.keys(),
        '--run',
        '--config',
        'vitest.prove.config.ts',
        '--reporter=json',
        `--outputFile=${dir}/base.json`,
        '--maxWorkers=10',
      ],
      {
        cwd: root,
        env: { ...process.env, BREAK_HITS: hits },
        encoding: 'utf8',
        maxBuffer: 1 << 28,
      },
    );
if (!existsSync(`${dir}/base.json`)) {
  console.log(run.stdout.slice(-2000), run.stderr.slice(-3000));
  process.exit(1);
}
const b = JSON.parse(readFileSync(`${dir}/base.json`, 'utf8'));
const cost = {},
  load = {},
  bad = new Set(),
  failed = new Set();
for (const t of b.testResults) {
  const p = t.name.slice(root.length + 1);
  cost[p] = {};
  let sum = 0;
  for (const x of t.assertionResults) {
    const name = [...x.ancestorTitles, x.title].join(' > ');
    cost[p][name] = x.duration ?? 1;
    sum += x.duration ?? 0;
    if (x.status === 'failed') failed.add(`${p}\t${name}`);
  }
  load[p] = Math.max(300, t.endTime - t.startTime - sum) + 700;
  if (t.status !== 'passed' && !t.assertionResults.length) bad.add(p);
}
say(
  `${b.testResults.length} test files reach it, ${b.numPassedTests} tests pass, ${b.numFailedTests} fail; failing: ${[...failed, ...bad].slice(0, 6).join(' ; ') || 'none'}`,
);
// break → file → the tests that reach it. A break reached while a file loads belongs to all of that file's tests.
const ids = {};
const by = new Map();
for (const h of readdirSync(hits)) {
  const p = h.slice(0, -4).replaceAll('~', '/');
  if (bad.has(p) || !cost[p]) continue;
  for (const l of new Set(readFileSync(join(hits, h), 'utf8').split('\n').filter(Boolean))) {
    const [i, tid, name] = l.split('\t');
    if (tid) ids[`${p}\t${name}`] = tid;
    if (failed.has(`${p}\t${name}`)) continue;
    const files = by.get(Number(i)) ?? new Map();
    by.set(Number(i), files);
    const tests = files.get(p) ?? new Set();
    files.set(p, tests);
    if (name && cost[p][name] === undefined) tests.add('');
    else tests.add(name ?? '');
  }
}
const own = new Set(git('diff', '--name-only', base, head).split('\n'));
const out = new Map(
  list.map((m) => [
    m.id,
    {
      ...m,
      tests: [...(by.get(m.id)?.values() ?? [])].reduce(
        (n, t) => n + [...t].filter(Boolean).length,
        0,
      ),
      state: by.has(m.id) ? 'open' : 'not run',
    },
  ]),
);
const queue = [];
for (const m of list) {
  const files = by.get(m.id);
  if (!files) continue;
  const jobs = [];
  let all = 0;
  for (const [file, set] of files) {
    const whole = set.has('') && set.size === 1;
    const known = [...set].filter(Boolean).filter((t) => !failed.has(`${file}\t${t}`));
    const time = (ts) => ts.reduce((n, t) => n + (cost[file][t] ?? 50), 0);
    if (whole) {
      const t = Object.values(cost[file]).reduce((a, c) => a + c, 0);
      jobs.push({ file, tests: null, ms: load[file] + t, first: own.has(file) });
      all += load[file] + t;
      continue;
    }
    // The quickest few of a slow file first: most breaks are noticed there.
    known.sort((a, c) => cost[file][a] - cost[file][c]);
    const quick = known.slice(0, 4),
      rest = known.slice(4);
    const tid = (t) => ids[`${file}\t${t}`];
    jobs.push({ file, tests: quick.map(tid), ms: load[file] + time(quick), first: own.has(file) });
    if (rest.length)
      jobs.push({ file, tests: rest.map(tid), ms: load[file] + time(rest) + 1500, first: false });
    all += 2 * load[file] + time(known);
  }
  jobs.sort((a, c) => a.ms - c.ms || Number(c.first) - Number(a.first));
  queue.push({ id: m.id, files: jobs, all });
}
queue.sort((a, c) => c.all - a.all);
say(
  `${queue.length} breaks are reached, ${list.length - queue.length} are not run by any unit test`,
);
let left = queue.length,
  done = 0;
const save = () =>
  writeFileSync(
    `${dir}/breaks.json`,
    JSON.stringify({
      base,
      head,
      seconds: Math.round((Date.now() - t0) / 1000),
      changed: Object.fromEntries([...changed].map(([p, s]) => [p, [...s]])),
      breaks: [...out.values()],
    }),
  );
await new Promise((end) => {
  if (!left) return end();
  const start = () => {
    const c = fork(`${HERE}/shard.mjs`, [root], { detached: true, silent: true, cwd: root });
    let job = null,
      timer = null;
    const kill = () => {
      try {
        process.kill(-c.pid, 'SIGKILL');
      } catch {}
    };
    const next = () => {
      clearTimeout(timer);
      job = queue.shift() ?? null;
      if (!job) {
        kill();
        return;
      }
      const limit = 25_000 + 4 * job.all;
      timer = setTimeout(() => {
        const j = job;
        job = null;
        kill();
        finish(j.id, 'it hangs');
        if (queue.length) start();
      }, limit);
      c.send(job);
    };
    c.on('message', (m) => {
      if (m.ready) return next();
      const j = job;
      job = null;
      if (j) finish(m.id, m.by, m.ms, m.n, m.asked);
      next();
    });
    c.on('exit', () => {
      clearTimeout(timer);
      if (job) {
        const j = job;
        job = null;
        finish(j.id, 'the runner ended');
        if (queue.length) start();
      }
    });
  };
  const finish = (id, by, t, n, asked) => {
    const m = out.get(id);
    m.ran = n;
    if (!by && asked > n) {
      m.short = asked - n;
      say('fewer tests ran than asked', id, n, asked);
    }
    if (by) {
      m.state = 'noticed';
      m.by = by;
    }
    m.ms = t;
    done++;
    if (done % 50 === 0) {
      say(`${done} of ${left}`);
      save();
    }
    if (done === left) end();
  };
  for (let i = 0; i < Math.min(Number(shards), left); i++) start();
});
save();
const c = {};
for (const m of out.values()) c[m.state] = (c[m.state] ?? 0) + 1;
say(JSON.stringify(c));
process.exit(0);
