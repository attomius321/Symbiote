// The Set Up page (NU11): what its button does with what is on the form, said before it is done, and
// its words. Pure: `test/setup.test.ts`.
import type {
  RepositorySetup,
  SetupAccount,
  SetupDone,
  SetupLeftOutWhy,
  SetupRequest,
  SetupVisibility,
} from '@symbiote/core';
import { plural } from '../ui/plural.js';

/** What the page asks the person. */
export interface SetupForm {
  message: string;
  /** Make a GitHub repository with the first commit. */
  github: boolean;
  name: string;
  visibility: SetupVisibility;
  /** Push to an `origin` that is there. */
  push: boolean;
}

/** The page's button: its words, what will happen, and what is asked of the server. */
export interface SetupStep {
  label: string;
  next: string;
  request: SetupRequest;
  /** Why it cannot be pressed yet. */
  waits?: string;
}

/** Why each stays out of the first commit. */
export const LEFT_OUT: Record<SetupLeftOutWhy, string> = {
  dependencies: 'Installed packages',
  cache: 'Made again by a build or a tool',
  secret: 'May hold a secret',
  large: 'Over 100 MB, more than GitHub takes',
  repository: 'A repository of its own',
};

/** What failed, by its step. */
export const FAILED_STEP: Record<NonNullable<SetupDone['failed']>['step'], string> = {
  commit: 'The commit was not made',
  repository: 'The GitHub repository was not made',
  origin: 'Origin was not added',
  push: 'The push failed',
};

/** Why GitHub would not take `name` for a repository; null when it would. */
export function nameProblem(name: string): string | null {
  if (name === '') return 'The repository needs a name';
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(name) || /^\.{1,2}$|\.git$/i.test(name))
    return 'A name has letters, digits, “-”, “_” and “.” alone, 100 at most';
  return null;
}

/** What the button does now; null when nothing is left to set up. */
export function setupStep(
  setup: RepositorySetup,
  form: SetupForm,
  /** Whose GitHub account; null until read. */
  account: SetupAccount | null,
): SetupStep | null {
  const { first, origin, upstream } = setup;
  const branch = setup.branch ?? 'HEAD';
  // With a commit and no origin, a repository is all there is to make.
  const makes = !origin && (form.github || !first);
  const pushes = origin ? (first ? form.push : !upstream) : makes;
  if (!first && !makes && !pushes) return null;

  const committed = !first
    ? undefined
    : first.count === 0
      ? `an empty commit on ${branch}`
      : `${plural(first.count, 'file')} on ${branch}`;
  const does = [
    ...(committed ? [`${first?.count === 0 ? 'makes' : 'commits'} ${committed}`] : []),
    ...(makes
      ? [
          `makes the ${form.visibility} repository ${
            account && 'login' in account ? `${account.login}/` : ''
          }${form.name} on GitHub${form.visibility === 'public' ? ', which anyone can read,' : ''} as origin`,
        ]
      : []),
    ...(pushes ? [`pushes ${branch} to ${makes ? 'it' : 'origin'}`] : []),
  ];
  const last = does.pop() ?? '';
  const words = does.length > 0 ? `${does.join(', ')}, and ${last}` : last;
  const next = `${words.charAt(0).toUpperCase()}${words.slice(1)}.${
    makes || pushes ? '' : ' Nothing leaves this computer.'
  }`;

  const waits =
    first && !setup.author
      ? 'Git does not know who commits'
      : first && form.message.trim() === ''
        ? 'A commit needs a message'
        : !makes
          ? undefined
          : account === null
            ? 'Reading whose GitHub account this is'
            : 'why' in account
              ? account.why
              : (nameProblem(form.name) ?? undefined);

  return {
    label: first
      ? makes
        ? 'Set Up Project'
        : pushes
          ? 'Commit and Push'
          : 'Make First Commit'
      : makes
        ? 'Make Repository'
        : 'Push',
    next,
    request: {
      id: setup.id,
      ...(first ? { message: form.message.trim() } : {}),
      ...(makes ? { github: { name: form.name, visibility: form.visibility } } : {}),
      ...(pushes ? { push: true } : {}),
    },
    ...(waits ? { waits } : {}),
  };
}
