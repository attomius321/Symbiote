import { useEffect, useState } from 'react';
import type { RepoStatus } from '@symbiote/core';
import { getJson } from '../ui/http.js';

/**
 * Whether the repository has no commit at all (NU11): the pages with nothing to show for it lead to
 * Set Up. Read as the page opens and when its window is back; false until read, or where it cannot be.
 */
export function useUnborn(): boolean {
  const [unborn, setUnborn] = useState(false);
  useEffect(() => {
    let live = true;
    const read = () =>
      void getJson<RepoStatus>('/api/status')
        .then((status) => live && setUnborn(status.empty === true))
        .catch(() => {});
    read();
    window.addEventListener('focus', read);
    return () => {
      live = false;
      window.removeEventListener('focus', read);
    };
  }, []);
  return unborn;
}
