// A project's own Vitest, run for `symbiote to-check` (V120): every test once with nothing broken,
// noting which test reaches which break; then a break at a time under the tests that reach it, in one
// warm process. A process of its own in the project's copy, inside the sandbox (to-check-unit.ts
// starts it): it imports nothing of Symbiote.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, sep } from 'node:path';
import { Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import type {
  AskedFile,
  FromVitest,
  ToVitest,
  UnitBase,
  UnitEnd,
  UnitFailure,
  UnitFile,
  UnitReach,
  UnitTest,
  UnitUsers,
} from './to-check-unit.js';

// What is used of Vitest's Node API, the same from 3.0 to 5.1 but where a comment says so.
interface Failed {
  message?: string;
}
/** A file or a `describe`: `errors` are its hooks'. */
interface Block {
  type: 'module' | 'suite';
  errors(): readonly Failed[];
  children: { allTests(state?: string): Iterable<Test> };
}
interface Suite extends Block {
  type: 'suite';
  name: string;
  parent: Suite | Module;
}
interface Test {
  id: string;
  name: string;
  parent: Suite | Module;
  location?: { line: number };
  result(): { state: string; errors?: readonly Failed[] };
  diagnostic(): { duration: number; flaky: boolean } | undefined;
}
interface Module extends Block {
  type: 'module';
  id: string;
  moduleId: string;
  project: { name: string };
  ok(): boolean;
  diagnostic(): { duration: number } & Record<string, number>;
  children: Block['children'] & { allSuites(): Iterable<Suite> };
}
interface Spec {
  moduleId: string;
  project: Project;
  pool: string;
}
interface Project {
  name: string;
  /** Its Vite, of version 5 to 8. */
  vite: {
    transformRequest(
      file: string,
      options: { ssr: true },
    ): Promise<{ deps?: string[]; dynamicDeps?: string[] } | null>;
    pluginContainer: {
      resolveId(
        name: string,
        importer: string,
        options: { ssr: true },
      ): Promise<{ id: string } | null>;
    };
  };
  config: {
    root: string;
    setupFiles: string[];
    includeTaskLocation?: boolean;
    retry?: unknown;
    bail?: number;
    browser?: { enabled?: boolean };
  };
  createSpecification(moduleId: string, only?: number[] | { testIds: string[] }): Spec;
}
interface Vitest {
  version: string;
  config: Project['config'];
  projects: Project[];
  provide(key: string, value: unknown): void;
  globTestSpecifications(filters?: string[]): Promise<Spec[]>;
  runTestSpecifications(
    specs: Spec[],
    all: boolean,
  ): Promise<{ testModules: Module[]; unhandledErrors: unknown[] }>;
  state: {
    filesMap: Map<string, unknown>;
    idMap: Map<string, unknown>;
    clearErrors(): void;
    collectPaths(files: string[]): void;
  };
}

const [root = '', copy = '', setup = '', workers = '1', config = '', ...args] =
  process.argv.slice(2);
process.chdir(root);
// As Vitest's own command sets them: a project's configuration may read them.
process.env.TEST = 'true';
process.env.VITEST = 'true';
process.env.NODE_ENV ??= 'test';
// What a test file's own program may keep in its heap, unless the project says it itself.
const { SYMBIOTE_BREAK_HEAP: heap, NODE_OPTIONS: options = '' } = process.env;
if (heap && !/max[-_]old[-_]space/.test(options))
  process.env.NODE_OPTIONS = `${options} --max-old-space-size=${heap}`.trim();

// Ended by force, Symbiote ends nothing that it started: a sandbox goes with it, and without one this
// went on for hours. What a test started stands in the same group.
process.on('disconnect', () => process.kill(0, 'SIGKILL'));

const send = (message: FromVitest) => void process.send?.(message);
const pathOf = (file: string) => relative(copy, file).split(sep).join('/');
const nothing = () =>
  new Writable({
    write: (_chunk, _encoding, done) => done(),
  });

/** Told as a test file begins, and as it ends. */
let onModule: ((module: Module, ends: boolean) => void) | undefined;

/** The project's Vitest as its script has it run, and which files that asks for. */
async function open(): Promise<{ vitest: Vitest; filter: string[] }> {
  const require = createRequire(join(root, 'package.json'));
  const node = (await import(pathToFileURL(require.resolve('vitest/node')).href)) as {
    createVitest(...args: unknown[]): Promise<Vitest>;
    parseCLI?(argv: string[]): { filter: string[]; options: Record<string, unknown> };
  };
  // Where the project's `package.json` does not say which one it takes (`catalog:`).
  const { version } = require('vitest/package.json') as { version: string };
  if (Number.parseInt(version) < 3)
    throw new Error(`Symbiote needs version 3 or later, and this is ${version}.`);
  const one = workers === '1';
  const asked = args.length > 0 ? node.parseCLI?.(['vitest', ...args]) : undefined;
  const vitest = await node.createVitest(
    'test',
    {
      ...asked?.options,
      root,
      ...(config ? { config } : {}),
      run: true,
      watch: false,
      silent: true,
      isolate: true,
      reporters: [
        {
          onTestModuleQueued: (module: Module) => onModule?.(module, false),
          onTestModuleEnd: (module: Module) => onModule?.(module, true),
        },
      ],
      coverage: { enabled: false },
      typecheck: { enabled: false },
      includeTaskLocation: true,
      minWorkers: 1,
      maxWorkers: Number(workers),
      ...(one ? { fileParallelism: false } : {}),
    },
    {},
    { stdout: nothing(), stderr: nothing() },
  );
  for (const { config } of vitest.projects) {
    config.setupFiles = [setup, ...config.setupFiles];
    config.includeTaskLocation = true;
    if (one) config.retry = 0;
  }
  return { vitest, filter: asked?.filter ?? [] };
}

/** Runs `specs` alone: the runner keeps every file it ever ran and hands them all back. */
async function run(vitest: Vitest, specs: Spec[], all: boolean) {
  vitest.state.filesMap.clear();
  vitest.state.idMap.clear();
  vitest.state.clearErrors();
  return vitest.runTestSpecifications(specs, all);
}

/** An error with its stack; of several at once each one. */
function whole(error: unknown): string {
  const { stack, errors = [] } = error as Error & { errors?: unknown[] };
  return errors.length > 0 ? errors.map(whole).join('\n') : (stack ?? String(error));
}

const messageOf = (error: unknown) =>
  String((error as Failed | null)?.message ?? error).slice(0, 300);

/** A test's title, with the blocks round it. */
function titleOf({ name, parent }: Test): string {
  const names = [name];
  for (let at: Suite | Module = parent; at.type === 'suite'; at = at.parent) names.unshift(at.name);
  return names.join(' › ');
}

/** The tests that a failing hook kept from running, and what it said: Vitest calls them skipped, as
 * it does then those that would have been. */
function kept(module: Module): Map<string, string> {
  const by = new Map<string, string>();
  for (const block of [module, ...module.children.allSuites()]) {
    const [error] = block.errors();
    const tests = [...block.children.allTests()];
    if (!error || tests.some((t) => /passed|failed/.test(t.result().state))) continue;
    for (const { id } of tests) by.set(id, messageOf(error));
  }
  return by;
}

/** Every test once with nothing broken; which break each reaches is read from what it noted. */
async function base(vitest: Vitest, specs: Spec[], notes: string): Promise<UnitBase> {
  vitest.provide('symbioteBreak', { on: 0, notes });
  let done = 0;
  const running = new Map<string, string>();
  onModule = ({ id, moduleId }, ends) => {
    if (ends) running.delete(id);
    else running.set(id, pathOf(moduleId));
    if (ends) done += 1;
    send({ done, of: specs.length, at: [...running.values()] });
  };
  const { testModules, unhandledErrors } = await run(vitest, specs, true);
  onModule = undefined;
  const said = notesIn(notes);
  const files: UnitFile[] = [];
  const at = new Map<string, number>();
  let apart = 0;
  for (const module of testModules) {
    // It ran outside Node: what it reaches, nothing says.
    if ([...module.children.allTests('passed')].length > 0 && !said.has(module.id)) {
      away.add(module.moduleId);
      apart += 1;
      continue;
    }
    const idle = kept(module);
    const tests = [...module.children.allTests()].map((test): UnitTest => {
      const { state, errors = [] } = test.result();
      const time = test.diagnostic();
      const said = idle.get(test.id) ?? (state === 'failed' ? messageOf(errors[0]) : undefined);
      return {
        id: test.id,
        name: titleOf(test),
        ...(test.location ? { line: test.location.line } : {}),
        ms: Math.round(time?.duration ?? 0),
        state: said !== undefined ? 'failed' : state === 'passed' ? state : 'skipped',
        ...(said === undefined ? {} : { said }),
        ...(time?.flaky ? { shaky: true } : {}),
      };
    });
    const { duration, ...rest } = module.diagnostic();
    const load = Object.entries(rest).reduce(
      (sum, [k, ms]) => sum + (/Duration$/.test(k) ? ms : 0),
      0,
    );
    const [error] = module.errors();
    at.set(module.id, files.length);
    files.push({
      project: module.project.name,
      path: pathOf(module.moduleId),
      ms: Math.round(load || duration),
      took: Math.round(load + duration),
      tests,
      ...(error ? { error: messageOf(error) } : {}),
    });
  }
  const errors = unhandledErrors.map(messageOf);
  return { files, reach: reached(said, files, at), errors, apart };
}

/** The test files that ran outside Node, once that is known. */
const away = new Set<string>();

/** The lines that a run noted, by the test file. */
function notesIn(folder: string): Map<string, string[]> {
  const by = new Map<string, string[]>();
  for (const name of readdirSync(folder)) {
    const lines = readFileSync(join(folder, name), 'utf8').split('\n');
    const file = lines.find((l) => l.startsWith('F\t'))?.slice(2) ?? '';
    by.set(file, [...(by.get(file) ?? []), ...lines]);
  }
  return by;
}

/** The notes of a run, as which tests of which file reach each break; no tests: the whole file. */
function reached(
  notes: ReadonlyMap<string, readonly string[]>,
  files: UnitFile[],
  at: ReadonlyMap<string, number>,
): UnitReach[] {
  const by = new Map<number, Map<number, Set<string> | null>>();
  for (const [id, lines] of notes) {
    const file = at.get(id);
    if (file === undefined) continue;
    const of = files[file];
    const known = new Set(of?.tests.map((t) => t.id));
    const whole = lines.includes('*');
    if (of && whole) of.together = true;
    for (const line of lines) {
      const [id = '', test = ''] = line.split('\t');
      if (!/^\d+$/.test(id)) continue;
      const reach = by.get(Number(id)) ?? new Map<number, Set<string> | null>();
      by.set(Number(id), reach);
      const tests = reach.get(file);
      if (tests === null) continue;
      if (whole || !known.has(test)) reach.set(file, null);
      else reach.set(file, (tests ?? new Set()).add(test));
    }
  }
  return [...by].map(([id, of]) => ({
    id,
    files: [...of].map(([file, tests]) => ({ file, ...(tests ? { tests: [...tests] } : {}) })),
  }));
}

/** What a file's text imports, its types left out. */
const IMPORTS =
  /(?:\b(?:import|export)\s+(?!type\b)(?:[\w*{][^'"`;]*?\sfrom\s*)?|\b(?:import|require)\(\s*)['"]([^'"\n]+)['"]/g;

/** The files that a module imports, as its project's Vite finds them. */
async function importsOf({ vite, config }: Project, file: string): Promise<string[]> {
  const ssr = { ssr: true } as const;
  try {
    const { deps = [], dynamicDeps = [] } = (await vite.transformRequest(file, ssr)) ?? {};
    return [...deps, ...dynamicDeps].map((url) =>
      url.startsWith('/@fs/') ? url.slice('/@fs'.length) : join(config.root, url),
    );
  } catch {
    // It does not load: its text says what it names.
    const named = [...readFileSync(file, 'utf8').matchAll(IMPORTS)].map(([, name = '']) => name);
    const found = named.map((name) =>
      vite.pluginContainer.resolveId(name, file, ssr).then(
        (at) => at?.id ?? '',
        () => '',
      ),
    );
    return Promise.all(found);
  }
}

/** Which of the test files `specs` use each of the `broken` files, themselves or through others: the
 * nearest first. */
async function usersOf(specs: Spec[], broken: readonly string[]): Promise<UnitUsers[]> {
  const known = new Map<string, Promise<string[]>>();
  const by = new Map(broken.map((path) => [path, [] as { test: string; far: number }[]]));
  const isOwn = (file: string) =>
    file.startsWith(copy + sep) && !file.includes('/node_modules/') && existsSync(file);
  for (const { project, moduleId } of specs) {
    const seen = new Set([moduleId]);
    for (let far = 0, files = [moduleId]; files.length > 0; far++) {
      for (const file of files) by.get(pathOf(file))?.push({ test: pathOf(moduleId), far });
      const imported = await Promise.all(
        files.map((file) => {
          const key = `${project.name}\t${file}`;
          const found = known.get(key) ?? importsOf(project, file);
          known.set(key, found);
          return found;
        }),
      );
      files = [...new Set(imported.flat().map((file) => file.replace(/[?#].*$/, '')))].filter(
        (file) => !seen.has(file) && isOwn(file),
      );
      for (const file of files) seen.add(file);
    }
  }
  return [...by].flatMap(([path, users]) =>
    users.length === 0
      ? []
      : [{ path, tests: users.sort((a, b) => a.far - b.far).map(({ test }) => test) }],
  );
}

/** One break under the files asked, in their order, up to the first test that fails. */
async function broken(
  vitest: Vitest,
  specs: Spec[],
  id: number,
  asked: readonly AskedFile[],
): Promise<UnitEnd> {
  vitest.provide('symbioteBreak', { on: id });
  let ran = 0;
  for (const [at, file] of asked.entries()) {
    const { count, by } = await brokenFile(vitest, specs, file);
    if (by) return { ran, at, by };
    ran += count;
    send({ done: at + 1, of: asked.length });
  }
  return { ran };
}

async function brokenFile(
  vitest: Vitest,
  specs: Spec[],
  { project, path, tests, of, together }: AskedFile,
): Promise<{ count: number; by?: UnitFailure | undefined }> {
  const spec = specs.find((s) => s.project.name === project && pathOf(s.moduleId) === path);
  if (!spec) return { count: 0 };
  const go = async (only: AskedFile['tests'], bail: number) => {
    vitest.config.bail = bail;
    for (const { config } of vitest.projects) config.bail = bail;
    const result = await run(vitest, [chosen(vitest, spec, only)], false);
    return { count: counted(result.testModules), by: failure(result, project, path) };
  };
  // Stopped at the first failure, tests that run at the same time lose it (Vitest 4 and 5).
  const end = await go(tests, together ? 0 : 1);
  // Fewer than asked ran and none failed: all of them then, or that none fails would not be known.
  return !end.by && end.count < (tests?.length ?? of) ? go(undefined, 0) : end;
}

/** A file's run, of the tests asked: before 4.1 a run takes lines, the cases of one `it.each` together. */
function chosen({ version }: Vitest, { project, moduleId }: Spec, tests: AskedFile['tests']): Spec {
  if (!tests) return project.createSpecification(moduleId);
  if (takesIds(version))
    return project.createSpecification(moduleId, { testIds: tests.map((t) => t.id) });
  return project.createSpecification(moduleId, [
    ...new Set(tests.flatMap((t) => (t.line === undefined ? [] : [t.line]))),
  ]);
}

const takesIds = (version: string) => {
  const [major = 0, minor = 0] = version.split('.').map(Number);
  return major > 4 || (major === 4 && minor >= 1);
};

const counted = (modules: Module[]) =>
  modules.reduce(
    (sum, m) =>
      sum + [...m.children.allTests()].filter((t) => /passed|failed/.test(t.result().state)).length,
    0,
  );

function failure(
  { testModules, unhandledErrors }: { testModules: Module[]; unhandledErrors: unknown[] },
  project: string,
  path: string,
): UnitFailure | undefined {
  const bad = testModules.find((m) => !m.ok());
  if (!bad && unhandledErrors.length === 0) return undefined;
  const [test] = bad?.children.allTests('failed') ?? [];
  const said = messageOf(
    test?.result().errors?.[0] ?? bad?.errors()[0] ?? unhandledErrors[0] ?? '',
  );
  return {
    project,
    path,
    said,
    ...(test
      ? {
          test: {
            id: test.id,
            name: titleOf(test),
            ...(test.location ? { line: test.location.line } : {}),
          },
        }
      : {}),
    ...(/timed out/i.test(said) ? { slow: true as const } : {}),
  };
}

try {
  const { vitest, filter } = await open();
  const all = (await vitest.globTestSpecifications(filter)).filter((s) => s.pool !== 'typescript');
  const isApart = (s: Spec) => s.project.config.browser?.enabled === true || away.has(s.moduleId);
  const specs = all.filter((s) => !isApart(s));
  const inBrowser = all.length - specs.length;
  // A global setup runs once, before the first file, and may prepare for the files it finds here.
  vitest.state.collectPaths(specs.map((s) => s.moduleId));
  process.on('message', (message: ToVitest) => {
    void (async () => {
      try {
        if ('notes' in message) {
          const { notes, only, without = [] } = message;
          const isAsked = (path: string) =>
            (only?.includes(path) ?? true) && !without.includes(path);
          const some = specs.filter((s) => isAsked(pathOf(s.moduleId)));
          const said = await base(vitest, some, notes);
          return send({ base: { ...said, apart: said.apart + inBrowser } });
        }
        if ('idle' in message) {
          const { idle, broken } = message;
          const unheard = all.filter((s) => isApart(s) || idle.includes(pathOf(s.moduleId)));
          return send({ users: await usersOf(unheard, broken) });
        }
        const started = Date.now();
        const end = await broken(vitest, specs, message.id, message.files);
        send({ id: message.id, ms: Date.now() - started, ...end });
      } catch (error) {
        send({ failed: whole(error) });
      }
    })();
  });
  send({ ready: vitest.version });
} catch (error) {
  send({ failed: whole(error) });
}
