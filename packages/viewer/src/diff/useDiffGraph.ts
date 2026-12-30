// A diff's page's graph (V9): `?graph=<url>`, else `symbiote view`'s `./api/graph`; while it is
// analyzed, how that goes, read again every 500 ms; opened anew, analyzed again. Also what the
// server offers, read first.
import { useCallback, useEffect, useState } from 'react';
import type { BranchReviewInfo, Graph, ToCheckState } from '@symbiote/core';
import { fetchGraph, startDiff } from '../history/api.js';
import type { Loaded, Pair } from '../history/commits.js';
import { browserStore, serverStore, type Store } from './store.js';
import { seePhase, type Seen } from './analysis-steps.js';

export type State =
  | { status: 'loading' }
  | { status: 'empty'; error?: string }
  /**
   * `symbiote view` with no diff here: the shell (V29a) — the sidenav with the pages and the
   * workspaces, and History, Settings, a workspace or a merge beside it.
   */
  | { status: 'shell'; repo?: string }
  /** A diff's page while it is analyzed, or once it failed or was stopped; a review's, named
   * (V71). */
  | {
      status: 'analyzing';
      loaded: Exclude<Loaded, { kind: 'graph' }>;
      branchReview?: BranchReviewInfo;
      /** When the page first saw each phase (V90, decision 846): its steps' times. */
      seen: Seen;
      /** The server gives the pair's files meanwhile (`./api/files`, `./api/file`; V90). */
      files: boolean;
      /** A branch review's answers, kept before its graph is there (V120). */
      store?: Store;
      toCheck?: ToCheckState;
    }
  /**
   * `sources`: opened through `symbiote view`, so `/api/source` exists. `forge`: opened through
   * `symbiote pr`, which posts reviews there. `own`: the request is the reviewer's own, and the
   * forge takes only comments (decision 1338). `commits`: a diff of `symbiote view`, which lists
   * commits.
   * `open`: the server opens files in VS Code (`/api/open`). `files`: it gives the change's files
   * with their lines and each file's diff (`/api/files`, `/api/file`; V60).
   */
  | {
      status: 'ready';
      graph: Graph;
      sources: boolean;
      forge: Forge | null;
      own?: true;
      store: Store;
      commits: boolean;
      open: boolean;
      files: boolean;
      /** A branch's review (V15): what it covers, and what came since the last one. */
      branchReview?: BranchReviewInfo;
      /** Where its check was as the page opened (V120); absent: it has none. */
      toCheck?: ToCheckState;
    };

/** Where a review goes: a forge (`symbiote pr`), or the repository itself (a branch review, V16).
 * */
type Forge = 'github' | 'gitlab' | 'local';

interface Capabilities {
  sources: boolean;
  review: { forge: Forge; own?: true } | null;
  /** `/api/state` keeps reviewed marks and drafts in the CLI's cache. */
  state?: boolean;
  /** `symbiote view`: History, and diffs analyzed when picked. */
  commits?: boolean;
  /** `symbiote view`, `symbiote pr`: `/api/open` opens a file of the change in VS Code. */
  open?: boolean;
  /** `symbiote view`, `symbiote pr`: the Files page's `/api/files` and `/api/file` (V60). */
  files?: boolean;
  /** `symbiote view`: this page is a branch's review (V15). */
  branchReview?: BranchReviewInfo;
  /** `symbiote view`: where that review's check is (V120); absent: there is none here. */
  toCheck?: ToCheckState;
  /** `symbiote view`: the repository's folder name (V29a). */
  repo?: string;
}

/** How often a diff's page asks how its analysis is going. */
const POLL_MS = 500;

/** `symbiote view`'s addresses of a diff: two commits, a branch's review. */
const DIFF_PATH = /^\/(diff|review)\//;

/** Where the graph comes from: `?graph=<url>`, else `symbiote view`'s API. */
function graphUrl(): string {
  return new URLSearchParams(window.location.search).get('graph') ?? './api/graph';
}

/** What the server offers; `symbiote view` builds before this endpoint existed answer nothing. */
async function fetchCapabilities(): Promise<Capabilities | null> {
  try {
    const response = await fetch('./api/capabilities');
    return response.ok ? ((await response.json()) as Capabilities) : null;
  } catch {
    return null;
  }
}

/**
 * The page's graph or what it is meanwhile (`state`; `setState` for a graph dropped on it),
 * whether it is a diff of `symbiote view` (`inView`, with the repository's name), and `retry`,
 * which analyzes a stopped or failed pair again and reads the page anew.
 */
export function useDiffGraph() {
  const [state, setState] = useState<State>({ status: 'loading' });
  /**
   * A diff of `symbiote view`: in the shell's window (V29a), with the repository's name; null where
   * the page stands alone (`symbiote pr`, a graph from a file), undefined until that is known.
   */
  const [inView, setInView] = useState<{ repo?: string } | null | undefined>(undefined);
  /** Bumped to load the page again: after "Analyze again". */
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const url = graphUrl();
    const served = url === './api/graph';
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      const capabilities = served ? await fetchCapabilities() : null;
      const view = capabilities?.commits
        ? capabilities.repo
          ? { repo: capabilities.repo }
          : {}
        : null;
      // The shell's own addresses have no diff: which page they show is known once the graph is
      // asked for, and nothing is drawn until then.
      if (live && (!view || DIFF_PATH.test(window.location.pathname))) setInView(view);
      let opened = attempt === 0;
      const { branchReview, toCheck } = capabilities ?? {};
      const review = {
        ...(branchReview ? { branchReview } : {}),
        ...(branchReview && toCheck ? { toCheck } : {}),
      };
      // One for the page: what is saved while the graph is built and after goes in turn.
      const kept = capabilities?.state ? serverStore() : undefined;
      const early = branchReview && kept ? { store: kept } : {};
      let seen: Seen = {};
      const analyzing = (loaded: Exclude<Loaded, { kind: 'graph' }>) => {
        if (loaded.kind === 'progress') {
          seen = seePhase(seen, loaded.phase, performance.now(), loaded.queued);
        }
        const files = !!capabilities?.files;
        setState({ status: 'analyzing', loaded, ...review, ...early, seen, files });
      };
      const poll = async (): Promise<void> => {
        const loaded = await fetchGraph(url);
        if (!live) return;
        if (loaded.kind !== 'missing') setInView(view);
        if (loaded.kind === 'graph') {
          const { graph } = loaded;
          setState({
            status: 'ready',
            graph,
            sources: served,
            forge: capabilities?.review?.forge ?? null,
            ...(capabilities?.review?.own ? { own: true } : {}),
            store: kept ?? browserStore(graph),
            commits: !!capabilities?.commits,
            open: !!capabilities?.open,
            files: !!capabilities?.files,
            ...review,
          });
        } else if (loaded.kind === 'progress' || loaded.kind === 'failed') {
          analyzing(loaded);
          if (loaded.kind === 'progress') timer = setTimeout(() => void poll(), POLL_MS);
        } else if (loaded.pair && capabilities?.commits) {
          // A diff's page opened anew (a bookmark, a restarted server): analyze it.
          if (!opened) return analyzing(loaded);
          opened = false;
          await startDiff(loaded.pair).catch(() => undefined);
          if (live) await poll();
        } else if (!capabilities?.commits) setState({ status: 'empty' });
        else
          setState({ status: 'shell', ...(capabilities.repo ? { repo: capabilities.repo } : {}) });
      };
      await poll();
    })();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [attempt]);
  const retry = useCallback((pair: Pair) => {
    void startDiff(pair)
      .catch(() => undefined)
      .then(() => setAttempt((n) => n + 1));
  }, []);
  return { state, setState, inView, retry };
}
