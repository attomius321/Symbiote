import { useEffect, useState } from 'react';
import type { Graph } from '@symbiote/core';

/** What `./api/about` answers (V118): the commits' subjects, and a pull request's own words. */
export interface AboutAnswer {
  /** At most 20, newest first, merges left out. */
  commits: string[];
  pullRequest?: { title: string; description: string };
}

/** The change's `./api/about`, read once a graph; none where it is not served (a graph file). */
export function useAbout(graph: Graph | undefined): AboutAnswer | null {
  const [answer, setAnswer] = useState<AboutAnswer | null>(null);
  useEffect(() => {
    setAnswer(null);
    if (!graph) return;
    let live = true;
    fetch('./api/about')
      .then((response) => (response.ok ? (response.json() as Promise<AboutAnswer>) : null))
      .then((value) => live && setAnswer(value))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [graph]);
  return answer;
}
