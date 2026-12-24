// e2e.mjs <folder> build|base|run [workers]: the same breaks under the browser tests, for those no unit test noticed.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
  copyFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { breaks } from './breaks.mjs';
const [dir, step, workers = '5'] = process.argv.slice(2),
  HERE = dirname(fileURLToPath(import.meta.url)),
  REPO = process.env.REPO ?? process.cwd(),
  root = join(dir, 'e'),
  viewer = join(root, 'packages/viewer'),
  tmp = join(dir, 't');
const t0 = Date.now(),
  say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4), ...a);
const PW = join(root, 'node_modules/@playwright/test/cli.js');
const unit = JSON.parse(readFileSync(`${dir}/breaks.json`, 'utf8'));
const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36';
const env = (more) => {
  const { WAYLAND_DISPLAY, DISPLAY, NODE_OPTIONS, ...e } = process.env;
  return {
    ...e,
    HOME: join(dir, 'home'),
    TMPDIR: tmp,
    SYMBIOTE_CACHE_DIR: undefined,
    PLAYWRIGHT_BROWSERS_PATH:
      process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(homedir(), '.cache/ms-playwright'),
    NODE_OPTIONS: `--import=file://${HERE}/switch-e2e.mjs`,
    ...more,
  };
};
if (step === 'build') {
  rmSync(root, { recursive: true, force: true });
  mkdirSync(root, { recursive: true });
  execFileSync('sh', ['-c', `git -C ${REPO} archive ${unit.head} | tar -x -C ${root}`]);
  execFileSync(
    'pnpm',
    [
      'install',
      '--frozen-lockfile',
      '--offline',
      '--ignore-scripts',
      '--config.confirmModulesPurge=false',
    ],
    {
      cwd: root,
      env: { ...process.env, npm_config_manage_package_manager_versions: 'false' },
      stdio: 'ignore',
    },
  );
  const list = breaks(root, new Map(Object.entries(unit.changed).map(([p, l]) => [p, new Set(l)])));
  if (list.length !== unit.breaks.length || list.some((b, i) => b.was !== unit.breaks[i].was))
    throw new Error('not the same breaks');
  copyFileSync(`${HERE}/prelude.ts`, join(viewer, 'src/break-prelude.ts'));
  const main = join(viewer, 'src/main.tsx');
  writeFileSync(main, `import './break-prelude.js';\n${readFileSync(main, 'utf8')}`);
  writeFileSync(
    join(viewer, 'playwright.break.config.ts'),
    `import base from './playwright.config.js';\nexport default { ...base, retries: 0, outputDir: process.env.BREAK_OUT, reporter: [['json', { outputFile: process.env.BREAK_JSON }]], use: { ...base.use, userAgent: '${UA} Break/' + (process.env.BREAK ?? '0'), trace: 'off', screenshot: 'off', video: 'off' } };\n`,
  );
  const t = spawnSync('node_modules/.bin/tsc', ['-b', 'tsconfig.build.json'], {
    cwd: root,
    encoding: 'utf8',
  });
  say(
    'tsc',
    t.stdout.split('\n').filter(Boolean).length,
    'type errors (the breaks have none of the types)',
    existsSync(join(root, 'packages/cli/dist/bin.js')) ? 'cli built' : 'NO CLI',
  );
  const v = spawnSync('pnpm', ['--filter', './packages/viewer', 'run', 'build'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, npm_config_manage_package_manager_versions: 'false' },
  });
  say(
    'viewer',
    v.status,
    v.status ? (v.stdout + v.stderr).slice(-600) : readdirSync(join(viewer, 'dist')).join(' '),
  );
  process.exit(v.status);
}
for (const d of [tmp, join(dir, 'home')]) mkdirSync(d, { recursive: true });
if (step === 'base') {
  const hits = join(dir, 'ehits');
  rmSync(hits, { recursive: true, force: true });
  mkdirSync(hits);
  const only = process.argv.slice(5);
  const r = spawnSync(
    'node',
    [PW, 'test', '-c', 'playwright.break.config.ts', `--workers=${workers}`, ...only],
    {
      cwd: viewer,
      env: env({
        BREAK_HITS: hits,
        BREAK_JSON: join(dir, 'ebase.json'),
        BREAK_OUT: join(dir, 'eout'),
      }),
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    },
  );
  if (!existsSync(join(dir, 'ebase.json'))) {
    console.log(r.stdout.slice(-2000), r.stderr.slice(-2000));
    process.exit(1);
  }
}
const J = JSON.parse(readFileSync(join(dir, 'ebase.json'), 'utf8'));
const tests = [];
const walk = (s, f, names) => {
  for (const x of s.specs ?? [])
    for (const t of x.tests)
      for (const r of t.results.slice(-1))
        tests.push({
          key: `${f}:${x.line}`,
          title: [...names, x.title].join(' › '),
          who: r.parallelIndex,
          from: Date.parse(r.startTime),
          ms: r.duration,
          ok: r.status === 'passed' || r.status === 'expected',
          status: r.status,
        });
  for (const c of s.suites ?? [])
    walk(c, f, c.title && c.title !== f ? [...names, c.title] : names);
};
for (const s of J.suites) walk(s, s.file, []);
const by = new Map();
for (const h of readdirSync(join(dir, 'ehits'))) {
  const who = /hits-(\S+)\.txt/.exec(h)[1];
  const mine = tests.filter((t) => String(t.who) === who).sort((a, b) => a.from - b.from);
  for (const l of readFileSync(join(dir, 'ehits', h), 'utf8')
    .split('\n')
    .filter(Boolean)) {
    const [t, ids] = l.split('\t');
    const at = Number(t);
    const x = mine.findLast?.((m) => m.from <= at + 5);
    if (!x || at > x.from + x.ms + 1500) continue;
    for (const i of ids.split(',').map(Number)) {
      const m = by.get(i) ?? new Set();
      m.add(x);
      by.set(i, m);
    }
  }
}
say(
  `${tests.length} browser tests, ${tests.filter((t) => !t.ok).length} not passing: ${tests
    .filter((t) => !t.ok)
    .slice(0, 8)
    .map((t) => `${t.key} ${t.status}`)
    .join(', ')}; ${by.size} of ${unit.breaks.length} breaks reached`,
);
if (step === 'base') process.exit(0);
const out =
  existsSync(join(dir, 'e2e.json')) && process.env.MORE
    ? JSON.parse(readFileSync(join(dir, 'e2e.json'), 'utf8'))
    : {};
const CAP = Number(process.env.CAP ?? 40);
const todo = unit.breaks.filter(
  (b) =>
    b.state !== 'noticed' &&
    !(out[b.id]?.state === 'noticed') &&
    (!process.env.ONLY || process.env.ONLY.split(',').includes(String(b.id))),
);
const own = new Set(
  execFileSync('git', ['-C', REPO, 'diff', '--name-only', unit.base, unit.head], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter((p) => /e2e\/.*\.spec\.ts$/.test(p))
    .map((p) => p.split('/').pop()),
);
const jobs = [];
for (const b of todo) {
  const reach = [...(by.get(b.id) ?? [])].filter((t) => t.ok);
  if (!reach.length) {
    out[b.id] = { state: 'not run', reach: 0 };
    continue;
  }
  const rank = (t) => (own.has(t.key.split(':')[0]) ? 0 : 4000) + t.ms;
  reach.sort((x, y) => rank(x) - rank(y));
  jobs.push({
    id: b.id,
    reach: reach.length,
    waves: [reach.slice(0, 3), reach.slice(3, 12), reach.slice(12, CAP)].filter((w) => w.length),
  });
}
say(`${jobs.length} breaks to try, ${todo.length - jobs.length} not run by a browser test either`);
const save = () => writeFileSync(join(dir, 'e2e.json'), JSON.stringify(out));
let n = 0;
const one = (job, i) =>
  new Promise((done) => {
    const wave = (k, ran) => {
      const w = job.waves[k];
      if (!w) {
        out[job.id] = { state: 'open', reach: job.reach, ran };
        return done();
      }
      const json = join(dir, `run-${i}.json`);
      rmSync(json, { force: true });
      const c = spawn(
        'node',
        [
          PW,
          'test',
          '-c',
          'playwright.break.config.ts',
          '--workers=1',
          '-x',
          ...new Set(w.map((t) => t.key)),
        ],
        {
          cwd: viewer,
          detached: true,
          stdio: 'ignore',
          env: env({
            BREAK: String(job.id),
            BREAK_DOOR: '1',
            BREAK_JSON: json,
            BREAK_OUT: join(dir, `eout-${i}`),
          }),
        },
      );
      const limit = setTimeout(
        () => {
          try {
            process.kill(-c.pid, 'SIGKILL');
          } catch {}
        },
        60_000 + 3 * w.reduce((s, t) => s + t.ms, 0),
      );
      c.on('exit', () => {
        clearTimeout(limit);
        let bad = null,
          count = 0;
        if (existsSync(json)) {
          const r = JSON.parse(readFileSync(json, 'utf8'));
          const go = (s, f) => {
            for (const x of s.specs ?? [])
              for (const t of x.tests)
                for (const q of t.results) {
                  if (q.status === 'skipped') continue;
                  count++;
                  if (q.status !== 'passed') bad ??= `${f} › ${x.title}`;
                }
            for (const c2 of s.suites ?? []) go(c2, f);
          };
          for (const s of r.suites) go(s, s.file);
          if (!count)
            bad = r.errors?.length ? `error: ${String(r.errors[0].message).slice(0, 120)}` : null;
        } else bad = 'it hangs';
        if (bad) {
          out[job.id] = { state: 'noticed', by: bad, reach: job.reach };
          return done();
        }
        wave(k + 1, ran + count);
      });
    };
    wave(0, 0);
  });
const queue = [...jobs];
await Promise.all(
  Array.from({ length: Math.min(Number(workers), jobs.length || 1) }, async (_, i) => {
    for (let j; (j = queue.shift());) {
      await one(j, i);
      n++;
      if (n % 10 === 0) {
        save();
        say(`${n} of ${jobs.length}`);
      }
    }
  }),
);
save();
const c = {};
for (const b of todo) c[out[b.id].state] = (c[out[b.id].state] ?? 0) + 1;
say(JSON.stringify(c));
process.exit(0);
