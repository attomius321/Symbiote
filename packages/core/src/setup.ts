// A new project set up from the app (NU11), as `/api/setup` answers it: the first commit it would
// make, `origin`, a GitHub repository of the person's, and what was done.

/** Why a file or folder stays out of the first commit (decision 1342). */
export type SetupLeftOutWhy = 'dependencies' | 'cache' | 'secret' | 'large' | 'repository';

/** What one rule leaves out: the paths it names, a folder's ending in `/`. */
export interface SetupLeftOut {
  why: SetupLeftOutWhy;
  paths: string[];
}

/** The first commit as the page shows it, before anything is written. */
export interface SetupFirstCommit {
  /** Its files by path, the first 500. */
  files: string[];
  /** All of them. */
  count: number;
  bytes: number;
  leftOut: SetupLeftOut[];
  /** The lines written to `.gitignore`, which leave `leftOut` out. */
  ignore: string[];
}

/** `GET /api/setup`: what the repository `symbiote view` serves has, and what it still lacks. */
export interface RepositorySetup {
  /**
   * What the person says yes to: it changes with the branch, the first commit's files, the lines
   * and `origin`; `POST /api/setup` does nothing for another (decision 1344).
   */
  id: string;
  /** What a GitHub repository is called unless another is given: the folder's name, as GitHub takes it. */
  name: string;
  /** The branch checked out; null when HEAD is detached. */
  branch: string | null;
  /** The first commit to make; absent once there is a commit. */
  first?: SetupFirstCommit;
  /** Who git says commits; null when it knows no name or email. */
  author: { name: string; email: string } | null;
  /** `origin`'s address, without the credentials it may hold; absent without one. */
  origin?: string;
  /** The branch's upstream, once pushed: `origin/main`. */
  upstream?: string;
}

/** `GET /api/setup/github`: whose account a new repository would be in, or why none can be made. */
export type SetupAccount = { login: string } | { why: string };

export type SetupVisibility = 'private' | 'public';

/** `POST /api/setup`: what the person said yes to. */
export interface SetupRequest {
  /** `RepositorySetup.id`, as it was shown. */
  id: string;
  /** The first commit's message; "Initial commit" when absent. */
  message?: string;
  /** Makes a GitHub repository as `origin`; absent: none. */
  github?: { name: string; visibility: SetupVisibility };
  /** Pushes the branch to `origin`, a new repository's too. */
  push?: boolean;
}

/** What was done, in order; `failed`, the step that was not, in git's or GitHub's words. */
export interface SetupDone {
  commit?: { sha: string; files: number };
  repository?: { project: string; url: string; visibility: SetupVisibility };
  /** Where the branch was pushed: `origin/main`. */
  pushed?: string;
  failed?: { step: 'commit' | 'repository' | 'origin' | 'push'; why: string };
}
