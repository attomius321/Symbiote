// A workspace's page in words: its newest merge, its brief's first words.
import type { MergeEntry } from '@symbiote/core';

/** The workspace's newest entry in the merge queue, if any. */
export function mergeOf(entries: readonly MergeEntry[], branch: string): { merge?: MergeEntry } {
  const merge = entries.filter((entry) => entry.branch === branch).at(-1);
  return merge ? { merge } : {};
}

/**
 * A brief's first words (V93), without its headings and Markdown marks: each paragraph and each point
 * of a list a sentence, as they read in one line.
 */
export function briefFirst(brief: string): string | undefined {
  let text = '';
  let apart = false;
  for (const line of brief.split('\n').map((it) => it.trim())) {
    const words = line.replace(/^([-*+]|\d+[.)]) +(\[[ xX]\] +)?/, '').replace(/\*\*|__|`/g, '');
    const heading = line.startsWith('#');
    apart ||= heading || line === '' || /^([-*+]|\d+[.)]) /.test(line);
    if (heading || words === '') continue;
    const stop = apart && /[\p{L}\p{N})]$/u.test(text) ? '.' : '';
    text = text === '' ? words : `${text}${stop} ${words}`;
    apart = false;
  }
  return text === '' ? undefined : text.length > 240 ? `${text.slice(0, 240).trimEnd()}…` : text;
}
