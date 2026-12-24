import { openRepo } from '@symbiote/core';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { readChange, whyNotChecked } from '../src/to-check-read.js';

let repo: TestRepo;
afterEach(() => repo.cleanup());

const CORE = { name: '@x/core', main: './src/index.ts', dependencies: { 'is-odd': '^3.0.0' } };
const BEFORE = {
  'package.json': JSON.stringify({ name: 'root', workspaces: ['packages/*'] }),
  'packages/core/package.json': JSON.stringify(CORE),
  'packages/core/src/index.ts': `export const size = (list: string[]) => list.length;\n`,
  'src/old.ts': `export const a = (n: number) => n + 1;\n`,
  'src/moved.ts': `import { a } from './old';\nexport const b = (n: number) => a(n) * 2;\nexport const c = 'x';\n`,
  'src/look.css': `.a { color: red; }\n`,
  'test/moved.test.ts': `import { expect, it } from 'vitest';
import { b } from '../src/moved';
it('doubles', () => { expect(b(1)).toBe(4); });
it('holds nothing', () => { expect(b(0)).toBe(2); });
`,
  'test/gone.test.ts': `import { it } from 'vitest';\nit('was here', () => {});\n`,
  'README.md': 'one\n',
  'pnpm-lock.yaml': 'a: 1\n',
};

async function read(after: Record<string, string>, removed: string[] = []) {
  repo = createRepo();
  repo.write(BEFORE);
  const base = repo.commit('base');
  repo.write(after);
  for (const path of removed) repo.git('rm', '--quiet', path);
  return readChange(await openRepo(repo.root), base, repo.commit('head'));
}

describe('readChange (V120)', () => {
  it('sorts a change into what is broken, its tests, and what is not read', async () => {
    const change = await read(
      {
        'src/new.ts': `import { rmSync } from 'node:fs';
import { size } from '@x/core';
import left from 'left-pad';
export function clean(path: string) {
  if (size([path]) > 1) return left(path);
  rmSync(path, { recursive: true });
}
`,
        'src/away.ts': BEFORE['src/moved.ts'].replace('* 2', '* 3'),
        'src/look.css': `.a { color: blue; }\n.b { color: red; }\n`,
        'src/look.css.ts': 'export const card = style({ margin: 4 });\n',
        'src/card.stories.tsx': 'export const Card = () => <p />;\n',
        'src/data.json': '{\n}\n',
        'src/types.d.ts': 'declare const x: number;\n',
        'vite.config.ts': `import './src/new';\n`,
        'fixtures/x.ts': 'export const x = 1;\n',
        'test/moved.test.ts': BEFORE['test/moved.test.ts']
          .replace("'../src/moved'", "'../src/away'")
          .replace('toBe(4)', 'toBe(6)')
          .concat(`it('is new', () => { expect(b(2)).toBe(9); });\n`),
        'package.json': JSON.stringify({
          name: 'root',
          workspaces: ['packages/*'],
          // The project had one of the two, in a manifest this change leaves alone.
          dependencies: { 'left-pad': '^1.0.0', 'is-odd': '^3.0.0' },
        }),
        'README.md': 'two\n',
        'pnpm-lock.yaml': 'a: 2\n',
      },
      ['src/moved.ts', 'test/gone.test.ts'],
    );
    expect(change.broken.map((f) => [f.path, [...f.lines]])).toEqual([
      ['src/away.ts', [2]],
      ['src/new.ts', [1, 2, 3, 4, 5, 6, 7]],
    ]);
    expect([...change.tests]).toEqual(['src/card.stories.tsx', 'test/moved.test.ts']);
    expect(change.fresh).toEqual([{ name: 'is new', path: 'test/moved.test.ts', line: 5, end: 5 }]);
    expect(change.expectations.map((e) => e.parts.map((p) => `${p.kind} ${p.text}`))).toEqual([
      ['same b(1) toBe ', 'old 4', 'new 6'],
    ]);
    expect(change.facts).toEqual({
      removed: [{ name: 'was here', path: 'test/gone.test.ts', line: 2 }],
      off: [],
      only: [],
      settings: [],
      steps: [],
      helpers: [],
      data: [],
      copies: [],
      unused: [{ path: 'src/new.ts', line: 4, code: 'clean' }],
      cycles: [],
      packages: ['left-pad'],
      reaches: [
        { kind: 'deletes', path: 'src/new.ts', line: 6, code: 'rmSync(path, { recursive: true })' },
      ],
      silenced: [],
      unread: [
        { path: 'package.json', lines: 1 },
        { path: 'src/data.json', lines: 2 },
        { path: 'src/look.css', lines: 2 },
        { path: 'src/look.css.ts', lines: 1 },
        { path: 'vite.config.ts', lines: 1 },
      ],
    });
    expect(change.files).toContain('packages/core/package.json');
    expect(change.read('package.json')).toContain('left-pad');
  });

  it('breaks a file that has tests of its own, and none of these tests', async () => {
    const own = (tests: string) => `export const add = (a: number, b: number) => a + b;
if (import.meta.vitest) {
  const { expect, it } = import.meta.vitest;
${tests}}
`;
    repo = createRepo();
    repo.write({
      ...BEFORE,
      'src/add.ts': own(`  it('adds', () => { expect(add(1, 2)).toBe(3); });\n`),
      'src/odd.ts': `export {};\n`,
    });
    const base = repo.commit('base');
    repo.write({
      'src/add.ts': own(`  it('adds', () => { expect(add(1, 2)).toBe(4); });
  it('adds none', () => { expect(add(0, 0)).toBe(0); });
`).replace('a + b', 'a - -b'),
      'src/odd.ts': `import { it } from 'vitest';\nit('is odd', () => {});\n`,
    });
    // Vitest ran both as test files.
    const ran = new Set(['src/add.ts', 'src/odd.ts']);
    const change = await readChange(await openRepo(repo.root), base, repo.commit('head'), ran);
    expect(change.broken.map(({ path, lines }) => [path, [...lines]])).toEqual([
      ['src/add.ts', [1]],
    ]);
    expect([...change.tests]).toEqual(['src/odd.ts']);
    expect(change.fresh.map((t) => t.name)).toEqual(['adds none', 'is odd']);
    expect(change.expectations.flatMap((e) => e.tests.map((t) => t.name))).toEqual(['adds']);
    expect(change.facts.unread).toEqual([]);
  });

  it('says which new exports nothing uses, and which only tests do', async () => {
    const names = ['nobody', 'tested', 'paged', 'generated', 'shown', 'told', 'a$b'];
    const { facts } = await read({
      'src/names.ts': names.map((name) => `export const ${name} = 1;\n`).join(''),
      'src/use.ts': `import './names.js';\n`,
      'test/names.test.ts': `import { a$b, tested } from '../src/names';\nit('is', () => { a$b(tested); });\n`,
      'src/App.vue': `<script setup>import { paged } from './names';</script>\n`,
      'src/generated/routes.ts': `import { generated } from '../names';\n`,
      'src/row.stories.tsx': `import { shown } from './names';\n`,
      // Words about it are no use of it.
      'docs/names.md': 'Take `told`.\n',
    });
    expect(facts.unused).toEqual([
      { path: 'src/names.ts', line: 1, code: 'nobody' },
      { path: 'src/names.ts', line: 2, code: 'tested', tests: true },
      { path: 'src/names.ts', line: 6, code: 'told' },
      { path: 'src/names.ts', line: 7, code: 'a$b', tests: true },
    ]);
  });

  it('goes on where git takes the code for no text, and finds its name nowhere', async () => {
    const { facts } = await read({
      '.gitattributes': 'src/names.ts binary\n',
      'src/names.ts': 'export const nobody = 1;\n',
      'src/use.ts': `import './names.js';\n`,
    });
    expect(facts.unused.map((u) => u.code)).toEqual(['nobody']);
  });

  it('reads what tests share and compare with, and names what it does not read', async () => {
    const snap = (value: string) => `exports[\`is a row 1\`] = \`"${value}"\`;\n`;
    const picture = (byte: number) =>
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, byte]).toString('latin1');
    repo = createRepo();
    repo.write({
      ...BEFORE,
      'src/__snapshots__/row.test.ts.snap': snap('one'),
      'src/__snapshots__/same.test.ts.snap': snap('one'),
      'e2e/look.spec.ts-snapshots/cart.txt': 'One row.\n',
      'e2e/look.spec.ts-snapshots/cart.png': picture(1),
      'test/helpers.ts': 'export const open = () => 1;\nexport const wait = () => 9;\n',
      'test/fixtures/cart.json': '{ "rows": 1 }\n',
      'test/rows.json': '[1]\n',
      'test/README.md': 'one\n',
      'src/card.stories.tsx': 'export const Card = () => <p />;\n',
    });
    const base = repo.commit('base');
    repo.write({
      'src/__snapshots__/row.test.ts.snap': snap('two'),
      'e2e/look.spec.ts-snapshots/cart.txt': 'Two rows.\n',
      'e2e/look.spec.ts-snapshots/cart.png': picture(2),
      'e2e/look.spec.ts-snapshots/new.png': picture(3),
      'test/helpers.ts': 'export const open = () => 2;\nexport const wait = () => 9;\n',
      'test/fixtures/cart.json': '{ "rows": 2 }\n',
      'test/fixtures/new.json': '{}\n',
      'test/rows.json': '[2]\n',
      'test/README.md': 'two\n',
      'src/card.stories.tsx': 'export const Card = () => <b />;\n',
    });
    repo.git('mv', 'src/__snapshots__/same.test.ts.snap', 'src/__snapshots__/moved.test.ts.snap');
    const { expectations, facts } = await readChange(
      await openRepo(repo.root),
      base,
      repo.commit('head'),
    );
    expect(
      expectations.map((e) => [e.tests[0]?.name, e.parts.map((p) => p.text).join('|')]),
    ).toEqual([
      ['cart.txt', 'One row|Two rows|.'],
      ['is a row 1', '"|one|two|"'],
    ]);
    expect(facts.helpers).toEqual([{ name: 'open', path: 'test/helpers.ts', line: 1 }]);
    expect(facts.data).toEqual([
      'e2e/look.spec.ts-snapshots/cart.png',
      'test/fixtures/cart.json',
      'test/rows.json',
    ]);
    expect(facts.unread).toEqual([]);
  });

  it('names the settings of tests, types and lint that changed, for code that was there', async () => {
    const scripts = (own: Record<string, string>) => JSON.stringify({ name: 'root', scripts: own });
    const own = { test: 'vitest run', lint: 'eslint .', build: 'vite build', all: 'tsc -b' };
    const before = {
      'package.json': scripts(own),
      'vitest.config.ts': `export default { test: { include: ['test/**'] } };\n`,
      'tsconfig.json': '{ "strict": true }\n',
      'eslint.config.js': 'export default [1];\n',
      'packages/a/package.json': scripts({ ...own, test: 'vitest run a' }),
      'packages/a/vite.config.ts': `export default { test: { retry: 0 } };\n`,
      'packages/a/src/a.ts': 'export const a = 1;\n',
      'packages/b/package.json': scripts(own),
      'packages/b/vite.config.ts': 'export default {};\n',
      'playwright.config.ts': 'export default {};\n',
      'vitest.config.e2e.ts': 'const retry = 0;\nexport default { test: { retry } };\n',
    };
    const changed = async (after: Record<string, string>, removed: string[] = []) => {
      repo = createRepo();
      repo.write(before);
      const base = repo.commit('base');
      repo.write(after);
      for (const path of removed) repo.git('rm', '--quiet', path);
      const { facts } = await readChange(await openRepo(repo.root), base, repo.commit('head'));
      repo.cleanup();
      const { settings, helpers } = facts;
      return { settings, helpers, unread: facts.unread.map(({ path }) => path) };
    };
    const { settings, helpers, unread } = await changed(
      {
        'vitest.config.ts': `export default { test: { include: ['test/a.test.ts'] } };\n`,
        'tsconfig.json': '{ "strict": false }\n',
        'eslint.config.js': 'export default [];\n',
        'package.json': scripts({ ...own, test: 'vitest run --exclude test/a.test.ts' }),
        // Its tests run otherwise now, though its script is the same.
        'packages/a/vite.config.ts': `export default { test: { retry: 5 } };\n`,
        // One of no tests, and a script more: no test that was there runs otherwise.
        'packages/b/vite.config.ts': 'export default { build: {} };\n',
        'packages/b/package.json': scripts({
          ...own,
          build: 'tsup',
          'test:e2e': 'playwright test',
        }),
        // A package's first settings change none; those of code that was there do.
        'packages/c/tsconfig.json': '{}\n',
        'packages/a/tsconfig.json': '{ "strict": false }\n',
        'vitest.config.e2e.ts': 'const retry = 5;\nexport default { test: { retry } };\n',
      },
      ['playwright.config.ts'],
    );
    expect(settings).toEqual([
      { path: 'eslint.config.js' },
      { path: 'package.json' },
      { path: 'packages/a/tsconfig.json' },
      { path: 'packages/a/vite.config.ts' },
      { path: 'playwright.config.ts', gone: true },
      { path: 'tsconfig.json' },
      { path: 'vitest.config.e2e.ts' },
      { path: 'vitest.config.ts' },
    ]);
    // Once is enough: they are no helpers of tests.
    expect(helpers).toEqual([]);
    // Named there, they are not said to be unread as well.
    expect(unread).toEqual([
      'packages/b/package.json',
      'packages/b/vite.config.ts',
      'packages/c/tsconfig.json',
    ]);
    const of = async (script: Record<string, string>) =>
      (await changed({ 'package.json': scripts(script) })).settings.length;
    expect(await of({ lint: own.lint, build: own.build, all: own.all })).toBe(1);
    expect(await of({ ...own, all: 'tsc -b || true' })).toBe(1);
    expect(await of({ ...own, lint: 'eslint src' })).toBe(1);
    expect(await of({ ...own, build: 'tsup' })).toBe(0);
    // What a review and a merge leave out, by Symbiote's own settings: also where it is said first.
    const symbiote = async (is: object) =>
      (await changed({ 'symbiote/config.json': JSON.stringify(is) })).settings;
    expect(await symbiote({ review: { skip: ['src/'] } })).toEqual([
      { path: 'symbiote/config.json' },
    ]);
    expect(await symbiote({ merge: { checks: ['true'] } })).toHaveLength(1);
    expect(await symbiote({ merge: { push: true }, scout: {} })).toEqual([]);
    expect((await changed({ '.symbioteignore': 'src/\n' })).settings).toHaveLength(1);
  });

  it('takes a file that a configuration runs before the tests for one of theirs', async () => {
    const setup = `import { vi } from 'vitest';\nvi.useFakeTimers();\n`;
    repo = createRepo();
    repo.write({
      'vitest.config.ts': `export default {\n  test: { setupFiles: ['./vitest.setup.ts', 'src/polyfill.ts'] },\n};\n`,
      'vitest.setup.ts': setup,
      'src/polyfill.ts': 'export const all = 1;\n',
      'src/setup.ts': 'export const setup = 1;\n',
      'web/playwright.config.ts': `export default {\n  globalSetup: require.resolve('./start/global-setup'),\n};\n`,
      'web/start/global-setup.ts': 'export default () => serve(1);\n',
    });
    const base = repo.commit('base');
    repo.write({
      'vitest.setup.ts': `${setup}vi.mock('./src/cart', () => ({ total: () => 1 + 2 }));\n`,
      'web/start/global-setup.ts': 'export default () => serve(1 + 2);\n',
      // The app's own, one that tests load as well, and one of that name.
      'src/polyfill.ts': 'export const all = 1 + 2;\n',
      'src/setup.ts': 'export const setup = 1 + 2;\n',
    });
    const change = await readChange(await openRepo(repo.root), base, repo.commit('head'));
    repo.cleanup();
    expect(change.broken.map((f) => f.path)).toEqual(['src/polyfill.ts', 'src/setup.ts']);
    expect(change.facts.helpers.map(({ name, path }) => [name, path])).toEqual([
      ['default', 'web/start/global-setup.ts'],
      ['vi.mock ./src/cart', 'vitest.setup.ts'],
    ]);
  });

  it('names what is there for tests by its name, and breaks it as other code', async () => {
    const paths = [
      'packages/test-utils/src/wait.ts',
      'src/apiMocks.ts',
      'src/cart.mock.ts',
      'src/fakeCart.ts',
      'src/mocks/api.ts',
      'src/test-utils.ts',
      'src/ui/testHelpers.ts',
    ];
    // Benchmarks, tests of types, and words that only begin like it.
    const others = [
      'perf-testing/run.ts',
      'src/Testimonials.ts',
      'src/latest.ts',
      'src/mockup.ts',
      'test-d/cart.ts',
    ];
    const all = [...paths, ...others];
    repo = createRepo();
    repo.write(Object.fromEntries(all.map((path) => [path, 'export const total = () => 1;\n'])));
    const base = repo.commit('base');
    repo.write(
      Object.fromEntries(all.map((path) => [path, 'export const total = () => 1 + 2;\n'])),
    );
    const change = await readChange(await openRepo(repo.root), base, repo.commit('head'));
    repo.cleanup();
    expect(change.facts.helpers.map(({ path }) => path).sort()).toEqual([...paths].sort());
    expect(change.broken.map((f) => f.path)).toEqual([...all].sort());
  });

  it('leaves out what the project says is not checked, and a file that only lost lines', async () => {
    const change = await read({
      'symbiote/config.json': JSON.stringify({ review: { skip: ['spikes/', 'src/tr*.ts'] } }),
      'spikes/draw.ts': `import { rmSync } from 'node:fs';\nexport const x = () => rmSync('x');\n`,
      'spikes/draw.css': '.a { color: red; }\n',
      'src/try.ts': 'export const y = 1 + 1;\n',
      'src/old.ts': `export const a = (n: number) => n + 2;\n`,
      'src/look.css': '',
    });
    expect(change.broken.map((f) => f.path)).toEqual(['src/old.ts']);
    expect(change.facts.reaches).toEqual([]);
    expect(change.facts.unread).toEqual([]);
  });

  it('finds nothing to break where only words changed, and no new package', async () => {
    const change = await read({ 'README.md': 'two\n' });
    expect(change.broken).toEqual([]);
    expect(change.facts.unread).toEqual([]);
    expect(change.facts.packages).toEqual([]);
  });
});

describe('whyNotChecked (V120d)', () => {
  const why = async (files: Record<string, string>, after: Record<string, string>) => {
    repo = createRepo();
    repo.write(files);
    const base = repo.commit('base');
    repo.write(after);
    return whyNotChecked(await openRepo(repo.root), base, repo.commit('head'));
  };
  const tested = {
    'package.json': JSON.stringify({ scripts: { test: 'vitest run' } }),
    'src/a.ts': 'export const a = 1;\n',
    'README.md': 'one\n',
  };

  it('is nothing for a change of code under a Vitest', async () => {
    expect(await why(tested, { 'src/a.ts': 'export const a = 2;\n' })).toBeNull();
  });

  it('says that no code changed, or that there is no Vitest', async () => {
    expect(await why(tested, { 'README.md': 'two\n' })).toBe('No code changed.');
    repo.cleanup();
    const plain = { ...tested, 'package.json': '{}' };
    expect(await why(plain, { 'src/a.ts': 'export const a = 2;\n' })).toBe(
      'The project has no Vitest of version 3 or later.',
    );
    repo.cleanup();
    const skips = { 'symbiote/config.json': '{ "review": { "skip": ["spikes/**"] } }' };
    expect(await why({ ...tested, ...skips }, { 'spikes/a.ts': 'export const a = 2;\n' })).toBe(
      'No code changed.',
    );
  });
});
