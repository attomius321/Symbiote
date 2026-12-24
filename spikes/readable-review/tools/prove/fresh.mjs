// fresh.mjs <folder> <how many> [at once] [ids]: the unit half checked the slow way. Each sampled break gets a new process of the test runner; does it say the same as breaks.json?
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [dir, many, at = '4', only] = process.argv.slice(2),
  root = join(dir, 'w');
const j = JSON.parse(readFileSync(join(dir, 'breaks.json'), 'utf8')),
  b = JSON.parse(readFileSync(join(dir, 'base.json'), 'utf8'));
const failed = new Set(
  b.testResults.flatMap((t) =>
    t.assertionResults
      .filter((x) => x.status === 'failed')
      .map((x) => `${t.name.slice(root.length + 1)}\t${x.fullName}`),
  ),
);
const by = new Map();
for (const h of readdirSync(join(dir, 'hits')))
  for (const l of readFileSync(join(dir, 'hits', h), 'utf8')
    .split('\n')
    .filter(Boolean)) {
    const i = Number(l.split('\t')[0]);
    (by.get(i) ?? by.set(i, new Set()).get(i)).add(h.slice(0, -4).replaceAll('~', '/'));
  }
writeFileSync(
  join(root, 'vitest.fresh.config.ts'),
  `import { mergeConfig } from 'vitest/config'; import base from './vitest.prove.config.js'; export default mergeConfig(base, { test: { provide: { break: Number(process.env.BREAK_ID) } } });\n`,
);
const seed = (n) => {
  let x = (n * 2654435761) % 4294967296;
  return x;
};
const some = j.breaks
  .filter((x) => by.has(x.id) && (!only || only.split(',').includes(String(x.id))))
  .sort((x, y) => seed(x.id) - seed(y.id))
  .slice(0, Number(many));
let same = 0;
const queue = [...some];
await Promise.all(
  Array.from({ length: Number(at) }, async (_, k) => {
    for (let x; (x = queue.shift());) {
      const json = join(dir, `fresh-${k}.json`);
      rmSync(json, { force: true });
      await new Promise((end) => {
        const c = spawn(
          'node',
          [
            'node_modules/vitest/vitest.mjs',
            'run',
            ...by.get(x.id),
            '--config',
            'vitest.fresh.config.ts',
            '--maxWorkers=2',
            '--reporter=json',
            `--outputFile=${json}`,
            '--testTimeout=20000',
          ],
          {
            cwd: root,
            env: { ...process.env, BREAK_ID: String(x.id) },
            stdio: 'ignore',
            detached: true,
          },
        );
        const t = setTimeout(() => {
          try {
            process.kill(-c.pid, 'SIGKILL');
          } catch {}
        }, 150_000);
        c.on('exit', () => {
          clearTimeout(t);
          end();
        });
      });
      const r = existsSync(json) ? JSON.parse(readFileSync(json, 'utf8')) : null;
      const bad = r
        ? r.testResults.flatMap((f) =>
            f.assertionResults.length
              ? f.assertionResults
                  .filter(
                    (a) =>
                      a.status === 'failed' &&
                      !failed.has(`${f.name.slice(root.length + 1)}\t${a.fullName}`),
                  )
                  .map((a) => a.fullName)
              : f.status === 'failed'
                ? ['a file does not load']
                : [],
          )
        : ['it hangs'];
      const now = bad.length ? 'noticed' : 'open';
      if (now === x.state) {
        same++;
        console.log(`ok ${same} #${x.id} ${now}`);
      } else
        console.log(
          `#${x.id} line ${x.line} ${x.kind} ${x.was.slice(0, 50)}: breaks.json says ${x.state}${x.by ? ` (${x.by.slice(0, 90)})` : ''}, a fresh process ${now} ${bad.slice(0, 2).join(' ; ').slice(0, 200)}`,
        );
    }
  }),
);
console.log(`${same} of ${some.length} the same`);
