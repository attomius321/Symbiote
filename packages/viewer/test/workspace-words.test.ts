// A workspace's page in words: moved out of Workspace.tsx (refactor/viewer-pages) with what they
// gave there.
import { describe, expect, it } from 'vitest';
import type { MergeEntry } from '@symbiote/core';
import { briefFirst, mergeOf } from '../src/workspaces/workspace-words.js';

describe('mergeOf', () => {
  it("takes the workspace's newest entry in the queue, none without one", () => {
    const entry = (id: string, branch: string) => ({ id, branch }) as MergeEntry;
    const queue = [entry('1', 'feature/a'), entry('2', 'feature/b'), entry('3', 'feature/a')];
    expect(mergeOf(queue, 'feature/a')).toEqual({ merge: queue[2] });
    expect(mergeOf(queue, 'feature/c')).toEqual({});
  });
});

describe('briefFirst', () => {
  it("joins the brief's lines without its headings and Markdown marks", () => {
    expect(briefFirst('# Fix\n\n**Goal**: the `x` key\nworks again.\n')).toBe(
      'Goal: the x key works again.',
    );
  });

  it('cuts at 240 characters, and gives nothing for a brief of headings', () => {
    const long = 'word '.repeat(60);
    expect(briefFirst(long)).toBe(`${long.slice(0, 240).trimEnd()}…`);
    expect(briefFirst('# Title\n## Part\n')).toBeUndefined();
  });
});
