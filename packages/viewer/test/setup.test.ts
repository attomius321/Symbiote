// The Set Up page's words and what its button does (NU11).
import type { RepositorySetup } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { LEFT_OUT, nameProblem, setupStep } from '../src/setup/setup.js';

const NEW: RepositorySetup = {
  id: 'one',
  name: 'atlas',
  branch: 'main',
  first: { files: ['a.txt'], count: 1, bytes: 2, leftOut: [], ignore: [] },
  author: { name: 'Ada', email: 'ada@example.com' },
};
const BORN: RepositorySetup = { id: 'one', name: 'atlas', branch: 'main', author: NEW.author };
const origin = 'git@github.com:ada/atlas.git';
const form = {
  message: 'Initial commit',
  github: false,
  name: 'atlas',
  visibility: 'private' as const,
  push: true,
};
const account = { login: 'ada' };

describe('what the button does (NU11)', () => {
  it('makes the first commit alone unless more is asked', () => {
    expect(setupStep(NEW, form, account)).toEqual({
      label: 'Make First Commit',
      next: 'Commits 1 file on main. Nothing leaves this computer.',
      request: { id: 'one', message: 'Initial commit' },
    });
  });

  it('makes a repository and pushes to it when asked', () => {
    expect(setupStep(NEW, { ...form, github: true }, account)).toEqual({
      label: 'Set Up Project',
      next: 'Commits 1 file on main, makes the private repository ada/atlas on GitHub as origin, and pushes main to it.',
      request: {
        id: 'one',
        message: 'Initial commit',
        github: { name: 'atlas', visibility: 'private' },
        push: true,
      },
    });
    const open = setupStep(NEW, { ...form, github: true, visibility: 'public' }, account);
    expect(open?.next).toContain(
      'the public repository ada/atlas on GitHub, which anyone can read,',
    );
  });

  it('pushes to an origin there is, or not', () => {
    expect(setupStep({ ...NEW, origin }, form, account)).toMatchObject({
      label: 'Commit and Push',
      next: 'Commits 1 file on main, and pushes main to origin.',
      request: { push: true },
    });
    const kept = setupStep({ ...NEW, origin }, { ...form, push: false }, account);
    expect(kept?.label).toBe('Make First Commit');
    expect(kept?.request).not.toHaveProperty('push');
  });

  it('does the rest once there is a commit', () => {
    expect(setupStep(BORN, form, account)).toEqual({
      label: 'Make Repository',
      next: 'Makes the private repository ada/atlas on GitHub as origin, and pushes main to it.',
      request: { id: 'one', github: { name: 'atlas', visibility: 'private' }, push: true },
    });
    expect(setupStep({ ...BORN, origin }, form, account)).toEqual({
      label: 'Push',
      next: 'Pushes main to origin.',
      request: { id: 'one', push: true },
    });
    expect(setupStep({ ...BORN, origin, upstream: 'origin/main' }, form, account)).toBeNull();
  });

  it('says what it waits for', () => {
    const waits = (
      setup: RepositorySetup,
      over: object,
      who: typeof account | { why: string } | null,
    ) => setupStep(setup, { ...form, ...over }, who)?.waits;
    expect(waits(NEW, { message: ' ' }, account)).toBe('A commit needs a message');
    expect(waits({ ...NEW, author: null }, {}, account)).toBe('Git does not know who commits');
    expect(waits(NEW, { github: true }, null)).toBe('Reading whose GitHub account this is');
    expect(waits(NEW, { github: true }, { why: 'no GitHub login here' })).toBe(
      'no GitHub login here',
    );
    expect(waits(NEW, { github: true, name: 'a b' }, account)).toMatch(/letters, digits/);
    // Without a GitHub repository, its account and name hold nothing up.
    expect(waits(NEW, { name: 'a b' }, null)).toBeUndefined();
  });

  it('says an empty commit as one', () => {
    const empty = { ...NEW, first: { files: [], count: 0, bytes: 0, leftOut: [], ignore: [] } };
    expect(setupStep(empty, form, account)?.next).toBe(
      'Makes an empty commit on main. Nothing leaves this computer.',
    );
  });
});

describe('its words', () => {
  it('names a repository as GitHub takes one', () => {
    for (const name of ['atlas', 'a.b_c-1']) expect(nameProblem(name)).toBeNull();
    for (const name of ['', 'a b', 'é', '..', 'x.git', 'a'.repeat(101)])
      expect(nameProblem(name)).not.toBeNull();
  });

  it('has words for each reason to leave a file out', () => {
    expect(Object.keys(LEFT_OUT)).toHaveLength(5);
  });
});
