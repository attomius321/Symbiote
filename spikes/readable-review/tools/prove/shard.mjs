// One warm test runner: takes a break and the tests that reach it, file by file; says which test failed first.
import { createRequire } from 'node:module';
import { Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';
const root = process.argv[2];
process.chdir(root);
const { createVitest } = await import(
  pathToFileURL(createRequire(`${root}/package.json`).resolve('vitest/node')).href
);
const nothing = () =>
  new Writable({
    write(_, __, done) {
      done();
    },
  });
const v = await createVitest(
  'test',
  {
    run: true,
    watch: false,
    config: `${root}/vitest.prove.config.ts`,
    reporters: [{ onInit() {} }],
    bail: 1,
    maxWorkers: 1,
    fileParallelism: false,
  },
  {},
  { stdout: nothing(), stderr: nothing() },
);
const specs = new Map();
const spec = async (f) => {
  if (!specs.has(f))
    specs.set(
      f,
      (await v.globTestSpecifications([f])).filter((s) => s.moduleId.endsWith(f)),
    );
  return specs.get(f);
};
process.on('message', async ({ id, files }) => {
  const t = Date.now();
  let by = null,
    n = 0,
    asked = 0;
  try {
    v.provide('break', id);
    for (const { file, tests } of files) {
      const some = await spec(file);
      if (!some.length) continue;
      const these = tests
        ? some.map((s) => s.project.createSpecification(s.moduleId, { testIds: tests }))
        : some;
      // The runner keeps every file it ever ran and hands them all back, old failures too: forget them first, or a break is "noticed" by the last one's test.
      v.state.filesMap.clear();
      v.state.idMap.clear();
      v.state.clearErrors();
      const r = await v.runTestSpecifications(these, false);
      asked += tests ? tests.length : 0;
      if (r.testModules.some((m) => !these.some((s) => s.moduleId === m.moduleId)))
        throw new Error('a result of another file');
      let ran = 0;
      for (const m of r.testModules)
        for (const c of m.children.allTests()) if (/passed|failed/.test(c.result().state)) ran++;
      n += ran;
      const bad = r.testModules.find((m) => !m.ok());
      if (bad || r.unhandledErrors.length) {
        let name = '';
        for (const c of bad?.children.allTests('failed') ?? []) {
          name = c.fullName;
          break;
        }
        by = `${file} › ${name || (r.unhandledErrors[0] ? String(r.unhandledErrors[0].message ?? r.unhandledErrors[0]).slice(0, 100) : 'the file does not load')}`;
        break;
      }
    }
  } catch (e) {
    by = `runner: ${String(e?.stack ?? e).slice(0, 300)}`;
  }
  process.send({ id, by, n, asked, ms: Date.now() - t });
});
process.send({ ready: true });
