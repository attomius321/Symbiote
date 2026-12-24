// What `symbiote to-check` reads of a change before it runs anything (V120): the code to break, what
// its tests expect now, and the facts that stand in the code itself. From git alone.
import { posix } from 'node:path';
import {
  codeFit,
  compareTests,
  git,
  GitError,
  gitInput,
  ignoreMatcher,
  isSnapshot,
  isTestFile,
  listChangedLines,
  loadIgnores,
  newPackages,
  newReaches,
  ownTestLines,
  workspaceEntries,
  type ChangedExpectation,
  type CheckFacts,
  type GitRepo,
  type TestPlace,
  type TestSource,
} from '@symbiote/core';
import { CONFIG_FILES } from './plugins.js';
import { manifestOf } from './to-check-scripts.js';
import { readReviewConfig } from './to-check-setting.js';
import { vitestsIn, whyNoVitest } from './to-check-suites.js';

/** The facts that are read, not run. */
export type ReadFacts = Omit<CheckFacts, 'unit' | 'browser' | 'types'>;

export interface ChangeRead {
  /** The changed code, with its changed lines (1-based). */
  broken: { path: string; text: string; lines: Set<number> }[];
  /** The test files it adds or changes. */
  tests: Set<string>;
  /** The tests it adds, to their last line. */
  fresh: (TestPlace & { end: number })[];
  expectations: ChangedExpectation[];
  /** Older tests whose file has no test's name any more: off, unless some suite runs it. */
  renamed: TestPlace[];
  facts: ReadFacts;
  /** The head's files, and the text of a manifest or a code file of it. */
  files: string[];
  read: (path: string) => string | undefined;
}

/** Types alone are no code, and `card.css.ts` is a sheet of styles. */
const CODE = /(?<!\.d|\.css)\.[cm]?[jt]sx?$/;
const CONFIG = /(^|\/)(\.[^/]*|[^/]*\.config)\.[cm]?[jt]s$/;
/** Words, and what programs write: nothing for a person to check here. */
const NOT_CODE =
  /\.(mdx?|txt|rst|lock|snap|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|pdf|map)$|(^|\/)(pnpm-lock\.yaml|package-lock\.json|npm-shrinkwrap\.json|bun\.lockb?|LICENSE|CODEOWNERS|\.[^/]*ignore)$|\.d\.[cm]?ts$/;
const MANIFEST = /(^|\/)package\.json$/;
/** What says which tests run and how, what types must be, and what lint looks at. */
const SETTINGS =
  /(^|\/)((vitest|playwright)[\w.-]*\.(config|workspace)[\w.-]*\.([cm]?[jt]s|json)|tsconfig[\w.-]*\.json|eslint\.config\.[cm]?[jt]s|\.eslintrc(\.\w+)?|biome\.jsonc?|\.?oxlint(rc)?\.json|tslint\.json|\.symbioteignore)$/;
/** The same for tests where it has them, and for builds. */
const VITE = /(^|\/)vite\.config\.[cm]?[jt]s$/;
/** Symbiote's own: what a review leaves out, and what runs before a merge. */
const isOwn = (path: string) => CONFIG_FILES.some((file) => file === path);
/** A bundle someone committed: read, it would only take time. */
const LARGE = 1_000_000;

/** What a change's check leaves out: what the review does, and the project's `review.skip`. That alone
 * for what tests read: a review has no look at snapshots and fixtures. */
function leftOut(root: string) {
  const [ignored, skipped] = [loadIgnores(root), ignoreMatcher(readReviewConfig(root).skip)];
  return { ignored: (path: string) => ignored(path) || skipped(path), skipped };
}

/** Tests of other programs, and what shows a component: no test runs them, and nothing ships them. */
const LIKE_TESTS = /\.(cy|e2e|bench|stories)\.[cm]?[jt]sx?$|(^|\/)cypress\//;
/** Of these, what expects nothing. */
const NO_TESTS = /\.(bench|stories)\.[cm]?[jt]sx?$/;
/** What stands beside the code for tests, by its name: `src/test-utils.tsx`, `src/mocks/api.ts` and
 * `src/cartMock.ts`, not `test-d/`, which tests types. It is broken as other code is, and named where
 * it changed. */
const FOR_TESTS = (() => {
  const word = '([tT]est(s|ing|er)?|([mM]ock|[fF]ake|[sS]tub|[fF]ixture)s?)';
  const [begins, ends] = [`(^|/)(?!test-d/)${word}(?=[A-Z/._-])`, `([._-]|[a-z](?=[A-Z]))${word}`];
  return new RegExp(`${begins}|${ends}\\.[cm]?[jt]sx?$`);
})();
const FIXTURES = /(^|\/)(fixtures|__fixtures__)\//;
const PICTURE = /\.(png|jpe?g|gif|webp|avif)$/;
/** Words on the tests: `README.md`. */
const ABOUT = /(^|\/)[A-Z_-]+\.mdx?$/;

/** What `head` changes of `base`, both whole commits. `run`: files that the project ran as tests,
 * whatever their names. */
export async function readChange(
  repo: GitRepo,
  base: string,
  head: string,
  run: ReadonlySet<string> = new Set(),
): Promise<ChangeRead> {
  const [before, after, names, lines] = await Promise.all([
    blobs(repo, base),
    blobs(repo, head),
    git(repo.root, ['diff', '--name-status', '-M', '-z', base, head, '--']),
    listChangedLines(repo, base, head),
  ]);
  const { changed, gone, from } = parseNames(names);
  const { ignored, skipped } = leftOut(repo.root);
  const wanted = (path: string) =>
    (CODE.test(path) || MANIFEST.test(path) || isOwn(path)) && !ignored(path);
  const now = await texts(repo, after, [...after.keys()].filter(wanted));
  // Every manifest, for a package is new only where none asked for it before.
  const manifestsBefore = [...before.keys()].filter((path) => MANIFEST.test(path));
  const changedBefore = [...gone, ...[...changed].map((path) => from.get(path) ?? path)];
  const was = await texts(
    repo,
    before,
    [...new Set([...changedBefore, ...manifestsBefore])].filter(wanted),
  );

  const setups = setupsIn(now);
  // Code with tests of its own is code: Vitest ran it as a test file.
  const isTest = (path: string) =>
    isTestFile(path) ||
    LIKE_TESTS.test(path) ||
    setups.has(stemOf(path)) ||
    (run.has(path) && ownTestLines(path, now.get(path) ?? '').size === 0);
  const isProduct = (path: string) => CODE.test(path) && !isTest(path);
  const product = (of: Map<string, string>, only?: Set<string>) =>
    new Map(
      [...of]
        .filter(([path]) => isProduct(path) && (!only || only.has(path)))
        .map(([path, text]) => [path, withoutTests(path, text)] as const),
    );
  const sources = (of: Iterable<[string, string]>): TestSource[] =>
    [...of].map(([path, text]) => {
      const old = from.get(path);
      return { path, text, ...(old ? { from: old } : {}) };
    });
  const tests = (of: Map<string, string>, only?: Set<string>) =>
    sources(
      [...of]
        .filter(([path]) => CODE.test(path) && !NO_TESTS.test(path) && !SETTINGS.test(path))
        .filter(([path]) => !only || only.has(path))
        .filter(
          ([path, text]) =>
            isTest(path) || FOR_TESTS.test(path) || ownTestLines(path, text).size > 0,
        ),
    );
  /** The snapshots among some files, as text. */
  const snapshots = async (of: ReadonlyMap<string, string>, paths: Iterable<string>) => {
    const isRead = (path: string) => isSnapshot(path) && !PICTURE.test(path) && !skipped(path);
    const read = await texts(repo, of, [...paths].filter(isRead));
    return sources([...read].filter(([, text]) => !text.includes('\0')));
  };
  const manifests = (of: Map<string, string>) =>
    [...of].filter(([path]) => MANIFEST.test(path)).map(([, text]) => text);
  const list = (of: Map<string, string>) => [...of].map(([path, text]) => ({ path, text }));

  const older = [...tests(was), ...(await snapshots(before, changedBefore))];
  const newer = [...tests(now, changed), ...(await snapshots(after, changed))];
  const compared = compareTests(older, newer, from);
  const isCompared = new Set(newer.map(({ path }) => path));
  /** Of a file that tests read or compare with, and that was there before. */
  const isOtherData = (path: string) => {
    const blob = before.get(from.get(path) ?? path);
    const isOfTests = isTestFile(path) || isSnapshot(path) || FIXTURES.test(path);
    return isOfTests && blob !== undefined && blob !== after.get(path) && !isCompared.has(path);
  };
  const fit = codeFit({
    head: product(now),
    base: product(was),
    changed: new Set([...changed].filter(isProduct)),
    packages: workspaceEntries(
      [...now].filter(([path]) => MANIFEST.test(path)),
      after,
    ),
    moved: from,
  });
  const settings = [...changed, ...gone]
    .filter((path) => {
      const old = from.get(path) ?? path;
      const [is, then] = [now.get(path) ?? '', was.get(old) ?? ''];
      if (ignored(path)) return false;
      if (isOwn(path)) return reviewedBy(then) !== reviewedBy(is);
      if (MANIFEST.test(path)) return isCheckedOtherwise(then, is);
      if (!SETTINGS.test(path) && !(VITE.test(path) && /\btest\s*:/.test(is + then))) return false;
      // A new package's own change nothing that was there.
      const folder = posix.dirname(path);
      return folder === '.' || [...before.keys()].some((p) => p.startsWith(`${folder}/`));
    })
    .sort()
    .map((path) => ({ path, ...(changed.has(path) ? {} : { gone: true as const }) }));
  const isSetting = new Set(settings.map(({ path }) => path));
  const breakable = (path: string) =>
    isProduct(path) && !CONFIG.test(path) && !ignored(path) && now.has(path);
  const byPath = [...lines.head].sort(([a], [b]) => (a < b ? -1 : 1));
  return {
    broken: byPath
      .filter(([path]) => breakable(path))
      .map(([path, at]) => {
        const text = now.get(path) ?? '';
        const own = ownTestLines(path, text);
        return { path, text, lines: new Set([...at].filter((line) => !own.has(line))) };
      }),
    tests: new Set([...changed].filter((path) => CODE.test(path) && isTest(path))),
    fresh: compared.fresh,
    expectations: compared.expectations,
    renamed: compared.renamed,
    facts: {
      removed: compared.removed,
      off: compared.off,
      only: compared.only,
      settings,
      steps: compared.steps,
      helpers: compared.helpers,
      data: [...changed].filter((p) => isOtherData(p) && !ABOUT.test(p) && !skipped(p)).sort(),
      ...fit,
      unused: await usedNowhere(repo, head, fit.unused, (p) => isTest(p) && !NO_TESTS.test(p)),
      packages: newPackages(manifests(was), manifests(now)),
      ...newReaches(list(product(was)), list(product(now, changed))),
      unread: byPath
        .filter(
          ([path, at]) =>
            at.length > 0 &&
            !breakable(path) &&
            !isTest(path) &&
            !isSetting.has(path) &&
            !NOT_CODE.test(path) &&
            !ignored(path),
        )
        .map(([path, at]) => ({ path, lines: at.length })),
    },
    files: [...after.keys()],
    read: (path) => now.get(path),
  };
}

/** Those of some exports whose name stands in no other file, whatever its language, or in tests alone.
 * Words about one are no use of it. */
async function usedNowhere(
  { root }: GitRepo,
  head: string,
  exports: CheckFacts['unused'],
  isTest: (path: string) => boolean,
): Promise<CheckFacts['unused']> {
  if (exports.length === 0) return [];
  const names = exports.flatMap(({ code }) => ['-e', code]);
  const find = ['grep', '-IowFz', ...names, head, '--', ':!*.md'];
  const out = await git(root, find).catch((error: unknown) => {
    // Nothing found: git takes even the file it stands in for no text.
    if (error instanceof GitError && error.exitCode === 1) return '';
    throw error;
  });
  const users = out.split('\n').map((line) => line.slice(head.length + 1).split('\0'));
  return exports.flatMap((site) => {
    const others = users.filter(([path, name]) => name === site.code && path !== site.path);
    if (!others.every(([path = '']) => isTest(path))) return [];
    return [{ ...site, ...(others.length > 0 ? { tests: true as const } : {}) }];
  });
}

const stemOf = (path: string) => path.replace(/\.[cm]?[jt]sx?$/, '');

/** The files that a configuration has run before the tests: `setupFiles: ['./vitest.setup.ts']`. The
 * app's own among them, such as `./src/polyfills.ts`, are known by their names. */
function setupsIn(texts: ReadonlyMap<string, string>): Set<string> {
  const found = new Set<string>();
  for (const [path, text] of texts) {
    if (!SETTINGS.test(path) && !VITE.test(path)) continue;
    const said = text.matchAll(
      /\b(?:setupFiles|global(?:Setup|Teardown))\s*:\s*(\[[^\]]*\]|[^,\n]*)/g,
    );
    for (const [, value = ''] of said)
      for (const [, , file = ''] of value.matchAll(/(['"`])([^'"`\n]+)\1/g))
        if (/setup|teardown|test|mock/i.test(file))
          found.add(stemOf(posix.join(posix.dirname(path), file)));
  }
  return found;
}

/** What Symbiote's settings say of reviews and of the check before a merge. */
function reviewedBy(text: string): string {
  const { review, merge } = manifestOf(text) as { review?: unknown; merge?: { checks?: unknown } };
  return JSON.stringify([review, merge?.checks]);
}

/** Whether a script that checks the project is another one now, or is gone, by a package's manifest. */
function isCheckedOtherwise(before: string, now: string): boolean {
  const [was, is] = [manifestOf(before).scripts ?? {}, manifestOf(now).scripts ?? {}];
  const isCheck = (name: string, run: unknown) =>
    /test|type|lint|check/i.test(name) ||
    /\b(?:vitest|playwright|tsc|eslint|biome|oxlint)\b/.test(String(run));
  return Object.entries(was).some(([name, run]) => isCheck(name, run) && is[name] !== run);
}

/** A file's code alone, each line where it was: tests of its own say nothing of the product. */
function withoutTests(path: string, text: string): string {
  const own = ownTestLines(path, text);
  if (own.size === 0) return text;
  const lines = text.split('\n').map((line, i) => (own.has(i + 1) ? '' : line));
  return lines.join('\n');
}

/** Why a change has no check, before anything runs: nothing in it to break or to run, or no tests
 * that Symbiote can; null when it has one. */
export async function whyNotChecked(
  repo: GitRepo,
  base: string,
  head: string,
): Promise<string | null> {
  const names = parseNames(
    await git(repo.root, ['diff', '--name-status', '-M', '-z', base, head, '--']),
  );
  const { ignored } = leftOut(repo.root);
  const isCode = (path: string) => CODE.test(path) && !ignored(path);
  if (![...names.changed, ...names.gone].some(isCode)) return 'No code changed.';
  const files = await blobs(repo, head);
  const manifests = await texts(
    repo,
    files,
    [...files.keys()].filter((path) => MANIFEST.test(path)),
  );
  const read = (path: string) => manifests.get(path);
  return vitestsIn(files.keys(), read).length > 0 ? null : whyNoVitest(files.keys(), read);
}

/** Every file of a commit and its blob. */
export async function blobs(repo: GitRepo, sha: string): Promise<Map<string, string>> {
  const out = await git(repo.root, ['ls-tree', '-r', '-z', '--full-tree', sha]);
  return new Map(
    out.split('\0').flatMap((line) => {
      const [, blob, path] = /^\d+ blob ([0-9a-f]+)\t(.*)$/s.exec(line) ?? [];
      return blob && path ? [[path, blob] as const] : [];
    }),
  );
}

/** The text of some of a commit's files, read in one go; a very large one is left out. */
export async function texts(
  repo: GitRepo,
  of: ReadonlyMap<string, string>,
  paths: readonly string[],
): Promise<Map<string, string>> {
  const asked = paths.filter((path) => of.has(path));
  if (asked.length === 0) return new Map();
  const input = asked.map((path) => `${of.get(path) ?? ''}\n`).join('');
  const out = await gitInput(repo.root, ['cat-file', '--batch'], input);
  const found = new Map<string, string>();
  let at = 0;
  for (const path of asked) {
    const end = out.indexOf(10, at);
    const size = Number(out.toString('utf8', at, end).split(' ')[2] ?? 0);
    if (size <= LARGE) found.set(path, out.toString('utf8', end + 1, end + 1 + size));
    at = end + 1 + size + 1;
  }
  return found;
}

/** `git diff --name-status -z`: the head's changed paths, the base's gone ones, and where a moved
 * file was. */
function parseNames(out: string): {
  changed: Set<string>;
  gone: string[];
  from: Map<string, string>;
} {
  const changed = new Set<string>();
  const gone: string[] = [];
  const from = new Map<string, string>();
  const words = out.split('\0');
  for (let i = 0; i + 1 < words.length;) {
    const status = words[i++] ?? '';
    const path = words[i++] ?? '';
    if (/^[RC]/.test(status)) {
      const to = words[i++] ?? '';
      changed.add(to);
      if (status.startsWith('R')) from.set(to, path);
    } else if (status === 'D') gone.push(path);
    else changed.add(path);
  }
  return { changed, gone, from };
}
