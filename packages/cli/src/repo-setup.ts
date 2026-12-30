// A new project set up (NU11): what the repository `symbiote view` serves lacks, and its first
// commit, a GitHub repository as `origin` and the push, for the Set Up page and Nucleus's tool
// alike (decision 1340). Nothing is written for another state of the folder than the one shown.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import {
  addOrigin,
  authorIdentity,
  firstCommitPlan,
  git,
  GitRefused,
  historyState,
  makeFirstCommit,
  push,
  syncState,
  type FirstCommitPlan,
  type GitRepo,
  type RepositorySetup,
  type SetupAccount,
  type SetupDone,
  type SetupRequest,
} from '@symbiote/core';
import { GitHubForge, type Env } from '@symbiote/forge';

/** Said of a set-up asked while one runs, from the page or Nucleus: one at a time. */
export const SETTING_UP = 'the project is being set up';

/** Where a new repository is made: GitHub alone, for now. */
const HOST = 'github.com';
/** The most files the page is told of; it is told how many there are. */
const SHOWN = 500;
/** The most a commit's message may hold. */
const MAX_MESSAGE = 20_000;
/** What GitHub takes as a name; it would make any other sign a "-" itself. */
const NAME = /^[A-Za-z0-9._-]{1,100}$/;

/** A folder's name as GitHub takes one, as it would make it itself: each other sign a "-". */
export const repositoryName = (folder: string) =>
  folder
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+|-+$|\.git$/g, '')
    .slice(0, 100) || 'project';

/** A set-up refused before anything is written: its status and why. */
export class SetupRefused extends Error {
  override name = 'SetupRefused';
  constructor(
    message: string,
    readonly status: 400 | 409,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

export interface RepoSetup {
  /** What is missing, read fast: a commit on any branch, `origin`. */
  missing(): Promise<{ commit: boolean; origin: boolean }>;
  /** What the repository has, and what its first commit would hold. */
  read(): Promise<RepositorySetup>;
  /** Whose account a GitHub repository would be made in, or why none can be: a network call. */
  account(): Promise<SetupAccount>;
  /**
   * Does what `request` asks, in order: the commit, the repository, `origin`, the push. A step done
   * stays done; the first that fails ends it, said in `failed` (decision 1347). Rejects with
   * `SetupRefused` when nothing was done.
   */
  run(request: SetupRequest): Promise<SetupDone>;
}

export interface RepoSetupOptions {
  env?: Env;
  /** GitHub, as the setup asks it; tests give their own. */
  forge?: () => Pick<GitHubForge, 'token' | 'tokenAccount' | 'createRepository'>;
  /** How git reaches GitHub on this machine: `gh`'s setting. */
  protocol?: () => Promise<'ssh' | 'https'>;
}

/** The protocol `gh` is set to for GitHub; https, git's own way in, when it says none. */
function ghProtocol(): Promise<'ssh' | 'https'> {
  return new Promise((resolve) => {
    execFile(
      'gh',
      ['config', 'get', 'git_protocol', '--host', HOST],
      { encoding: 'utf8', timeout: 5000 },
      (error, stdout) => resolve(!error && stdout.trim() === 'ssh' ? 'ssh' : 'https'),
    );
  });
}

/** A remote's address without the user and password an https one may hold. */
function withoutCredentials(url: string): string {
  if (!/^https?:\/\//i.test(url)) return url;
  try {
    const parsed = new URL(url);
    parsed.username = '';
    parsed.password = '';
    return parsed.toString();
  } catch {
    return url.replace(/\/\/[^/@]*@/, '//');
  }
}

/** The set-up of the repository at `repo`. */
export function repoSetup(
  repo: GitRepo,
  {
    env = process.env,
    forge = () => new GitHubForge(HOST, '', env),
    protocol = ghProtocol,
  }: RepoSetupOptions = {},
): RepoSetup {
  const originOf = async () =>
    (await git(repo.root, ['config', '--get', 'remote.origin.url']).catch(() => '')).trim();

  /** The setup, with its first commit's plan whole. */
  async function state(): Promise<{ setup: RepositorySetup; plan?: FirstCommitPlan }> {
    const [{ empty, branch }, origin, author, { upstream }] = await Promise.all([
      historyState(repo),
      originOf(),
      authorIdentity(repo),
      syncState(repo),
    ]);
    const plan = empty ? await firstCommitPlan(repo) : undefined;
    const id = createHash('sha256')
      .update(JSON.stringify([branch, origin, plan?.files ?? null, plan?.ignore ?? null]))
      .digest('hex')
      .slice(0, 16);
    return {
      setup: {
        id,
        name: repositoryName(basename(repo.root)),
        branch,
        ...(plan
          ? {
              first: {
                files: plan.files.slice(0, SHOWN),
                count: plan.files.length,
                bytes: plan.bytes,
                leftOut: plan.leftOut,
                ignore: plan.ignore,
              },
            }
          : {}),
        author,
        ...(origin ? { origin: withoutCredentials(origin) } : {}),
        ...(upstream ? { upstream } : {}),
      },
      ...(plan ? { plan } : {}),
    };
  }

  /** All that can be known before the first write: why `request` cannot be done. */
  async function check(request: SetupRequest, setup: RepositorySetup): Promise<void> {
    const { message, github } = request;
    if (message !== undefined && message.trim() === '')
      throw new SetupRefused('a commit needs a message', 400);
    if (message !== undefined && message.length > MAX_MESSAGE)
      throw new SetupRefused(`a message of at most ${MAX_MESSAGE} characters`, 400);
    if (github && (!NAME.test(github.name) || /^\.{1,2}$|\.git$/i.test(github.name))) {
      throw new SetupRefused(
        'a repository’s name has letters, digits, "-", "_" and "." alone, 100 at most',
        400,
      );
    }
    if (request.id !== setup.id)
      throw new SetupRefused('the folder changed since it was shown: look at it again', 409);
    if (!setup.first && !github && !request.push)
      throw new SetupRefused('nothing to do: there is a commit already', 409);
    if (github && setup.origin) throw new SetupRefused(`origin is already ${setup.origin}`, 409);
    if (request.push && !github && !setup.origin)
      throw new SetupRefused('there is no origin to push to', 409);
    if (setup.first && !setup.author) {
      throw new SetupRefused(
        'git does not know who commits: run git config --global user.name "Your Name" and git config --global user.email you@example.com',
        409,
      );
    }
    if (github) {
      const account = await accountOf();
      if ('why' in account) throw new SetupRefused(account.why, 409);
    }
  }

  async function accountOf(): Promise<SetupAccount> {
    const github = forge();
    if (!github.token)
      return { why: 'no GitHub login here: run gh auth login, or set GITHUB_TOKEN' };
    try {
      const { login, write } = await github.tokenAccount();
      return write === 'no'
        ? {
            why: `the GitHub token of ${login} may not make a repository: it needs the repo scope`,
          }
        : { login };
    } catch (error) {
      return { why: (error as Error).message };
    }
  }

  return {
    async missing() {
      const [{ empty }, origin] = await Promise.all([historyState(repo), originOf()]);
      return { commit: empty === true, origin: origin === '' };
    },

    read: async () => (await state()).setup,

    account: accountOf,

    async run(request) {
      const { setup, plan } = await state();
      await check(request, setup);
      const done: SetupDone = {};
      const why = (error: unknown) => (error as Error).message;
      if (plan) {
        try {
          const { sha } = await makeFirstCommit(repo, plan, request.message ?? 'Initial commit');
          done.commit = { sha, files: plan.files.length };
        } catch (error) {
          if (!(error instanceof GitRefused)) throw error;
          return { ...done, failed: { step: 'commit', why: why(error) } };
        }
      }
      if (request.github) {
        const { name, visibility } = request.github;
        let address: string;
        try {
          const made = await forge().createRepository({ name, visibility });
          done.repository = {
            project: made.project,
            url: made.url,
            visibility: made.visibility,
          };
          address = (await protocol()) === 'ssh' ? made.ssh : made.https;
        } catch (error) {
          return { ...done, failed: { step: 'repository', why: why(error) } };
        }
        try {
          await addOrigin(repo, address);
        } catch (error) {
          return { ...done, failed: { step: 'origin', why: why(error) } };
        }
      }
      if (request.push) {
        try {
          done.pushed = (await push(repo)).upstream;
        } catch (error) {
          return { ...done, failed: { step: 'push', why: why(error) } };
        }
      }
      return done;
    },
  };
}
