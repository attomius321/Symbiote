// A new repository's first commit (NU11): every file but dependencies, caches, secrets, the
// repositories inside it and files GitHub refuses, left out by `.gitignore` lines written only for
// what is there (decision 1342); an empty commit of an empty folder (1343).
import { lstat, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SetupLeftOut, SetupLeftOutWhy } from '../setup.js';
import { git, GitError, gitInput } from './exec.js';
import { historyState } from './log.js';
import { GitRefused } from './refused.js';
import type { GitRepo } from './repo.js';
import { commitStaged } from './working-changes.js';

/** What a first commit would hold (`firstCommitPlan`). */
export interface FirstCommitPlan {
  /** Its files by path, the `.gitignore` it writes with them. */
  files: string[];
  /** What the files on disk weigh, the lines to write not counted. */
  bytes: number;
  leftOut: SetupLeftOut[];
  /** The lines to add to `.gitignore`: what leaves `leftOut` out. */
  ignore: string[];
}

/** GitHub refuses a push with a file over 100 MiB. */
const LARGE = 100 * 1024 * 1024;

/** What is left out by name: the `.gitignore` lines of each, `folder/`, `name`, `*.end`, `name.*`. */
const RULES: readonly { why: SetupLeftOutWhy; lines: readonly string[] }[] = [
  ...['node_modules/', '.venv/', 'venv/'].map((line) => ({
    why: 'dependencies' as const,
    lines: [line],
  })),
  ...['__pycache__/', '.next/', '.nuxt/', '.turbo/', '.gradle/', '.DS_Store', 'Thumbs.db'].map(
    (line) => ({ why: 'cache' as const, lines: [line] }),
  ),
  { why: 'secret', lines: ['.env', '.env.*', '!.env.example', '!.env.sample', '!.env.template'] },
  ...['*.pem', '*.key', '*.p12', '*.pfx', 'id_rsa', 'id_ed25519', 'id_ecdsa', '.netrc'].map(
    (line) => ({ why: 'secret' as const, lines: [line] }),
  ),
];

/** Whether a listed path (a folder ends in `/`) is what `line` names: by its last part. */
function names(line: string, path: string): boolean {
  const folder = path.endsWith('/');
  const name = (folder ? path.slice(0, -1) : path).split('/').at(-1) ?? '';
  if (line.startsWith('!')) return false;
  if (line.endsWith('/')) return folder && name === line.slice(0, -1);
  if (line.startsWith('*')) return name.endsWith(line.slice(1));
  if (line.endsWith('*')) return name.startsWith(line.slice(0, -1));
  return name === line;
}

/** One path as a `.gitignore` line, read literally; a line break, which none can hold, as any one. */
const lineOf = (path: string) =>
  `/${path
    .replace(/[\\*?[\]]/g, '\\$&')
    .replace(/[\r\n]/g, '?')
    .replace(/ (?=\/?$)/, '\\ ')}`;

const paths = (output: string) => output.split('\0').filter((path) => path !== '');

const byPath = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Those of `listed` that no `.gitignore` leaves out already. */
async function notIgnored(repo: GitRepo, listed: string[]): Promise<string[]> {
  if (listed.length === 0) return [];
  let ignored: string[] = [];
  try {
    const out = await gitInput(repo.root, ['check-ignore', '-z', '--stdin'], listed.join('\0'));
    ignored = paths(out.toString('utf8'));
  } catch (error) {
    // Exit 1: none is.
    if (!(error instanceof GitError) || error.exitCode !== 1) throw error;
  }
  const out = new Set(ignored);
  return listed.filter((path) => !out.has(path));
}

/** What each file weighs on disk; one that went away meanwhile, null. */
async function weights(repo: GitRepo, files: readonly string[]): Promise<(number | null)[]> {
  const found: (number | null)[] = [];
  for (let at = 0; at < files.length; at += 500) {
    found.push(
      ...(await Promise.all(
        files.slice(at, at + 500).map((path) =>
          lstat(join(repo.root, path)).then(
            (s) => s.size,
            () => null,
          ),
        ),
      )),
    );
  }
  return found;
}

/** Refused once the repository has a commit, on any branch. */
async function noCommit(repo: GitRepo): Promise<void> {
  if (!(await historyState(repo)).empty) throw new GitRefused('there is a commit already');
}

/**
 * What the first commit of a repository without one would hold: the files staged already and every
 * other on disk, but those left out. Nothing is written. Refused once there is a commit.
 */
export async function firstCommitPlan(repo: GitRepo): Promise<FirstCommitPlan> {
  await noCommit(repo);
  const lines = RULES.flatMap((rule) => rule.lines);
  const without = lines.flatMap((line) => ['-x', line]);
  const list = (args: string[]) => git(repo.root, ['ls-files', '-z', ...args]).then(paths);
  const [staged, others, named] = await Promise.all([
    list(['--cached']),
    // Never read into what is left out: a `node_modules` of 40,000 files costs nothing.
    list(['--others', '--exclude-standard', ...without]),
    list(['--others', '--ignored', '--directory', ...without]),
  ]);
  const leftOut: SetupLeftOut[] = [];
  const ignore: string[] = [];
  const kept = await notIgnored(repo, named);
  for (const rule of RULES) {
    // A folder that holds only what is left out is listed too: not one of the names.
    const found = kept.filter((path) => rule.lines.some((line) => names(line, path)));
    if (found.length === 0) continue;
    leftOut.push({ why: rule.why, paths: found.sort(byPath) });
    ignore.push(...rule.lines);
  }
  // A repository inside this one is listed as a folder.
  const inner = others.filter((path) => path.endsWith('/')).sort(byPath);
  const loose = others.filter((path) => !path.endsWith('/'));
  const sizes = await weights(repo, loose);
  const large = loose.filter((_, i) => (sizes[i] ?? 0) > LARGE).sort(byPath);
  for (const [why, found] of [
    ['large', large],
    ['repository', inner],
  ] as const) {
    for (const path of found) {
      leftOut.push({ why, paths: [path] });
      ignore.push(lineOf(path));
    }
  }
  const stagedSizes = await weights(repo, staged);
  const files = new Set([
    ...staged.filter((_, i) => stagedSizes[i] !== null),
    ...loose.filter((path) => !large.includes(path)),
    ...(ignore.length > 0 ? ['.gitignore'] : []),
  ]);
  const weigh = (list: readonly string[], of: readonly (number | null)[]) =>
    list.reduce((sum, path, i) => sum + (large.includes(path) ? 0 : (of[i] ?? 0)), 0);
  return {
    files: [...files].sort(byPath),
    bytes: weigh(loose, sizes) + weigh(staged, stagedSizes),
    leftOut,
    ignore,
  };
}

/** Adds `lines` at the end of the repository's `.gitignore`, made if there is none. */
async function leaveOut(repo: GitRepo, lines: readonly string[]): Promise<void> {
  const file = join(repo.root, '.gitignore');
  const there = await lstat(file).catch(() => null);
  if (there && !there.isFile()) throw new GitRefused('.gitignore is not a file');
  const before = there ? await readFile(file, 'utf8') : '';
  const gap = before === '' || before.endsWith('\n') ? '' : '\n';
  await writeFile(file, `${before}${gap}${lines.join('\n')}\n`);
}

/**
 * Makes the first commit of `plan`: its `.gitignore` lines written, its files staged (those alone,
 * by path), committed with git's hooks run. Refused once there is a commit, with no message, and
 * in git's words when git or a hook refuses.
 */
export async function makeFirstCommit(
  repo: GitRepo,
  plan: FirstCommitPlan,
  message: string,
): Promise<{ sha: string }> {
  await noCommit(repo);
  if (message.trim() === '') throw new GitRefused('a commit needs a message');
  if (plan.ignore.length > 0) await leaveOut(repo, plan.ignore);
  // What was staged and is gone from the disk goes from the index too.
  const staged = paths(await git(repo.root, ['ls-files', '-z', '--cached']));
  const all = [...new Set([...plan.files, ...staged])];
  if (all.length > 0) {
    try {
      await gitInput(
        repo.root,
        ['update-index', '--add', '--remove', '-z', '--stdin'],
        all.join('\0'),
      );
    } catch (error) {
      if (error instanceof GitError) throw new GitRefused(error.stderr.trim(), { cause: error });
      throw error;
    }
  }
  return commitStaged(repo, { message, allowEmpty: true });
}

/** The author git would write in a commit (`git var`, git's own rule); null when it knows none. */
export async function authorIdentity(
  repo: GitRepo,
): Promise<{ name: string; email: string } | null> {
  try {
    const ident = await git(repo.root, ['var', 'GIT_AUTHOR_IDENT']);
    const [, name = '', email = ''] = /^(.*) <(.*)> \d+ [+-]\d+$/.exec(ident.trim()) ?? [];
    return name && email ? { name, email } : null;
  } catch (error) {
    if (error instanceof GitError) return null;
    throw error;
  }
}

/** Adds the remote `origin`; refused in git's words when there is one. */
export async function addOrigin(repo: GitRepo, url: string): Promise<void> {
  try {
    await git(repo.root, ['remote', 'add', '--', 'origin', url]);
  } catch (error) {
    if (error instanceof GitError)
      throw new GitRefused(error.stderr.trim().replace(/^(fatal|error): /gm, ''), {
        cause: error,
      });
    throw error;
  }
}
