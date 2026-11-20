import type { Graph } from '@symbiote/core';
import type { ReviewDraft } from './comments.js';
import { reviewKey, type Marks } from './review.js';
import { saves, type Saves } from '../ui/saves.js';

/** What the viewer keeps between sessions. */
export type StateName = 'review' | 'drafts';

export interface Store {
  /**
   * Kept by `symbiote view` or `symbiote pr`, whose server also gives the change's files with
   * their blobs (`./api/files`): what a file's viewed mark is read against (V108).
   */
  server?: true;
  load(name: StateName): Promise<unknown>;
  /** Saves after `delay` ms; a newer value for the same name replaces a pending one. */
  save(name: StateName, value: unknown, delay?: number): void;
  /** Drops a save still pending for `name` (fix-ci-green: a summary's, once Finish is sent). */
  cancel(name: StateName): void;
}

/**
 * State kept by `symbiote view` / `symbiote pr` in the CLI's cache folder: it survives restarts on
 * another port, where browser storage (per origin) would start empty.
 */
export function serverStore(): Store {
  const pending = new Map<StateName, unknown>();
  const timers = new Map<StateName, number>();
  /**
   * Each name's load still on its way (fix/early-marks): a save made meanwhile waits for it, so
   * the saved value is read before it is written over. The page saves both together once they
   * arrive, which replaces the waiting one.
   */
  const loading = new Map<StateName, Promise<unknown>>();
  // One write at a time per name, so an older value never lands after a newer one; what is not
  // written when the page goes goes with it (`ui/saves.ts`).
  const writes = new Map<StateName, Saves>();
  const writesOf = (name: StateName) => {
    let found = writes.get(name);
    if (!found) {
      found = saves(`./api/state/${name}`, 'PUT');
      writes.set(name, found);
    }
    return found;
  };

  const flush = (name: StateName) => {
    if (!pending.has(name) || loading.has(name)) return;
    writesOf(name).save(JSON.stringify(pending.get(name)));
    pending.delete(name);
  };
  window.addEventListener('pagehide', () => {
    loading.clear();
    for (const name of [...pending.keys()]) flush(name);
    for (const timer of timers.values()) window.clearTimeout(timer);
    timers.clear();
    for (const name of writes.keys()) writesOf(name).leave();
  });

  const store: Store = {
    server: true,
    load(name) {
      const read = (async () => {
        try {
          const response = await fetch(`./api/state/${name}`);
          return response.ok ? ((await response.json()) as unknown) : null;
        } catch {
          return null;
        }
      })();
      loading.set(name, read);
      void read.then(() => {
        if (loading.get(name) !== read) return;
        loading.delete(name);
        // What waited goes after the page's own answer to the load, which may replace it.
        if (pending.has(name)) store.save(name, pending.get(name));
      });
      return read;
    },
    save(name, value, delay = 0) {
      pending.set(name, value);
      window.clearTimeout(timers.get(name));
      timers.set(
        name,
        window.setTimeout(() => flush(name), delay),
      );
    },
    cancel(name) {
      window.clearTimeout(timers.get(name));
      timers.delete(name);
      pending.delete(name);
    },
  };
  return store;
}

/** Browser storage, for a graph opened from a file: per revision pair (or change request). */
export function browserStore(graph: Graph): Store {
  return {
    load(name) {
      try {
        return Promise.resolve(
          JSON.parse(window.localStorage.getItem(reviewKey(graph, name)) ?? 'null'),
        );
      } catch {
        return Promise.resolve(null);
      }
    },
    save(name, value) {
      try {
        window.localStorage.setItem(reviewKey(graph, name), JSON.stringify(value));
      } catch {
        // Private windows and blocked storage: state lasts for this page only.
      }
    },
    // Saved at once: nothing waits.
    cancel() {},
  };
}

export function asMarks(value: unknown): Marks {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Marks) : {};
}

export function asReviewDraft(value: unknown): ReviewDraft {
  const draft = (value ?? {}) as Partial<ReviewDraft>;
  return {
    drafts: Array.isArray(draft.drafts) ? draft.drafts : [],
    body: typeof draft.body === 'string' ? draft.body : '',
  };
}
