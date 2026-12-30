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

  it('ends each point of a list, and each paragraph, as a sentence', () => {
    const brief =
      '## Goal\nReturn a / 2.\n- Whole numbers\n- `half(1)` is 0.5\n\n1. Its docs\n\nSoon\n';
    expect(briefFirst(brief)).toBe('Return a / 2. Whole numbers. half(1) is 0.5. Its docs. Soon');
    expect(briefFirst('It has:\n* a name,\n* [ ] a price\n')).toBe('It has: a name, a price');
  });

  it('cuts at 240 characters, and gives nothing for a brief of headings', () => {
    const long = 'word '.repeat(60);
    expect(briefFirst(long)).toBe(`${long.slice(0, 240).trimEnd()}…`);
    expect(briefFirst('# Title\n## Part\n')).toBeUndefined();
  });
});
