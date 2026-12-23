// The skills as `symbiote view` reads them from the checkout and the library, and every change to
// them (`/api/skills`, V41a).
import { useCallback, useEffect, useState } from 'react';
import type { SkillChange, SkillsState } from '@symbiote/core';
import { getJson, postJson } from '../ui/http.js';

const API = '/api/skills';
/** While Scribe works, how often the skills are read again: what it writes shows. */
const SCRIBE_POLL_MS = 5_000;

export interface Skills {
  state: SkillsState | null;
  /** Why they were not read, or not read again. */
  error: string | null;
  /** A change is being made. */
  busy: boolean;
  load: () => Promise<SkillsState | null>;
  /** Makes a change: the skills after it, or why it was refused. */
  change: (request: SkillChange) => Promise<SkillsState | { problem: string }>;
}

/**
 * Read when the page opens, and again when it is back in view (a skill written elsewhere shows);
 * while Scribe works (`writing`), every 5 s and once more when it stops.
 */
export function useSkills(writing: boolean): Skills {
  const [state, setState] = useState<SkillsState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const read = await getJson<SkillsState>(API);
      setState(read);
      setError(null);
      return read;
    } catch (failed) {
      setError((failed as Error).message);
      return null;
    }
  }, []);
  useEffect(() => {
    void load();
    const onFocus = () => void load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [load]);
  useEffect(() => {
    if (!writing) return;
    const timer = setInterval(() => void load(), SCRIBE_POLL_MS);
    return () => {
      clearInterval(timer);
      void load();
    };
  }, [writing, load]);

  const change = useCallback(async (request: SkillChange) => {
    setBusy(true);
    try {
      const next = await postJson<SkillsState>(API, request);
      setState(next);
      return next;
    } catch (failed) {
      return { problem: (failed as Error).message };
    } finally {
      setBusy(false);
    }
  }, []);

  return { state, error, busy, load, change };
}

/** A skill in VS Code (V64): its window, at `line`. */
export const openInCode = (path: string, line: number) => postJson(`${API}/open`, { path, line });
