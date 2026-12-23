// One file's diff from the server (`./api/file`; V60), read once per page: Files shows it whole, To
// Check a place of it (V120).
import { useEffect, useState } from 'react';
import { whyNot } from '../ui/http.js';
import { parseFileDiff, type FileDiff } from './file-diff.js';

export type DiffState =
  | { status: 'loading' }
  | { status: 'ready'; diff: FileDiff }
  | { status: 'failed'; error: string }
  /** No server to read it from: a graph opened from a file. */
  | { status: 'none' };

/** Each file's diff, read once per page: by the head reviewed and the path. */
const diffs = new Map<string, Promise<FileDiff>>();

function fetchFileDiff(head: string, path: string): Promise<FileDiff> {
  const key = `${head}:${path}`;
  let diff = diffs.get(key);
  if (!diff) {
    diff = fetch(`./api/file?path=${encodeURIComponent(path)}`).then(async (response) => {
      if (response.status === 413) throw new Error('Too large to draw here: a diff over 5 MB.');
      if (!response.ok) throw new Error(await whyNot(response));
      return parseFileDiff(await response.text());
    });
    // A failed read is tried again the next time the file is opened.
    diff.catch(() => diffs.delete(key));
    diffs.set(key, diff);
  }
  return diff;
}

/** `head`: the commit reviewed, which keys the diffs read. */
export function useFileDiff(head: string, path: string, served: boolean): DiffState {
  const [state, setState] = useState<DiffState>({ status: served ? 'loading' : 'none' });
  useEffect(() => {
    if (!served) return setState({ status: 'none' });
    let live = true;
    setState({ status: 'loading' });
    fetchFileDiff(head, path).then(
      (diff) => live && setState({ status: 'ready', diff }),
      (error: unknown) => live && setState({ status: 'failed', error: (error as Error).message }),
    );
    return () => {
      live = false;
    };
  }, [head, path, served]);
  return state;
}
