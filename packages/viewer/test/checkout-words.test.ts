import { describe, expect, it } from 'vitest';
import type { LocalBranch, RepoStatus } from '@symbiote/core';
import { checkoutWords } from '../src/overview/checkout-words.js';

// The Overview's line under its title (V119; the status bar's left side until then, decision 879): the
// branch checked out, its commit and how it stands with the one it tracks.
const status = (over: Partial<RepoStatus> = {}): RepoStatus => ({
  branch: 'main',
  head: 'b0e738e1'.padEnd(40, '0'),
  version: '1',
  changed: 0,
  operation: null,
  ...over,
});
const branch = (over: Partial<LocalBranch> = {}): LocalBranch => ({
  name: 'main',
  sha: 'b0e738e1'.padEnd(40, '0'),
  upstream: 'origin/main',
  ...over,
});
const words = (over: Partial<LocalBranch>, state?: Partial<RepoStatus>) =>
  checkoutWords(status(state), [branch({ name: 'topic', ahead: 9 }), branch(over)]);

describe('checkoutWords (V119)', () => {
  it('says how the branch stands with the one it tracks', () => {
    expect(words({})).toBe('main b0e738e, up to date with origin/main');
    expect(words({ ahead: 1 })).toBe('main b0e738e, 1 commit ahead of origin/main');
    expect(words({ behind: 3 })).toBe('main b0e738e, 3 commits behind origin/main');
    expect(words({ ahead: 2, behind: 3 })).toBe('main b0e738e, 2 ahead and 3 behind origin/main');
  });

  it('says no more than git knows', () => {
    const alone = branch();
    delete alone.upstream;
    expect(checkoutWords(status(), [alone])).toBe('main b0e738e');
    expect(words({ gone: true })).toBe('main b0e738e, origin/main is gone');
    expect(checkoutWords(status(), null)).toBe('main b0e738e');
    expect(checkoutWords(status({ head: null }), [])).toBe('main, no commits yet');
    expect(checkoutWords(status({ branch: null }), [branch()])).toBe('Detached at b0e738e');
  });

  it('says what git is in the middle of', () => {
    expect(words({}, { operation: 'rebase' })).toBe('main b0e738e, in the middle of a rebase');
    expect(words({}, { operation: 'am' })).toBe('main b0e738e, in the middle of applying patches');
  });
});
