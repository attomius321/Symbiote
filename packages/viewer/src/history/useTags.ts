// The repository's tags, for the branches pane (V119): the listing's own answer has branches only.
import { useEffect, useState } from 'react';
import type { HistoryRefs, RefList } from '@symbiote/core';
import { fetchJson } from './api.js';

/** The tags, read once `listed` is and again when it changes; none until then, or when they fail. */
export function useTags(listed: HistoryRefs | null): RefList['tags'] {
  const [tags, setTags] = useState<RefList['tags']>([]);
  const version = listed?.version;
  useEffect(() => {
    if (!version) return;
    let live = true;
    fetchJson<RefList>('api/refs')
      .then((refs) => live && setTags(refs.tags))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [version]);
  return tags;
}
