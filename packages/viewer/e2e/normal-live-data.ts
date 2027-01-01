// Normal mode's Live (V117c) at the design's five real moments (`spikes/normal-live-design/`,
// proofs a-1 to a-5), as the stream would send them: `test/fixtures/normal-live/<moment>.json`,
// made by its `make.mjs` (the `normal` part by V117b's own reader from V117b's records; the
// workspace list from the spike's replay of the same records). A spec serves one with
// `serveNormalMoment`: `/api/events` answers a `state` holding it through a stand-in `EventSource`
// (a routed answer would end, and the sidenav would say the stream was lost), the details card's
// reads (the thread, the calls) are answered from the moment, and the page's clock starts at it.
// Read only: nothing reaches `symbiote view`.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import type {
  ActivityEntry,
  BranchReviewSummary,
  LiveHive,
  MergeEntry,
  NormalLive,
  PageAgentState,
  WorkspaceDay,
  WorkspaceSummary,
  WorkspaceThread,
} from '@symbiote/core';

export type NormalMomentName = 'several' | 'day' | 'nucleus' | 'merge' | 'queue';

export interface NormalMoment {
  name: NormalMomentName;
  at: string;
  /** The design's proof it matches (`spikes/normal-live-design/proofs/`). */
  proof: string;
  normal: NormalLive;
  workspaces: WorkspaceSummary[];
  merges: MergeEntry[];
  reviews: BranchReviewSummary[];
  nucleus: { state: 'working' | 'answered' };
  tools: Record<string, { tool: string; subject?: string; at: string; ms?: number }[]>;
  texts: Record<string, { at: string; text: string }>;
}

const PROOFS: Record<NormalMomentName, string> = {
  several: 'a-1-several',
  day: 'a-2-day',
  nucleus: 'a-3-nucleus',
  merge: 'a-4-merge',
  queue: 'a-5-queue',
};

export const NORMAL_MOMENTS: readonly NormalMomentName[] = [
  'several',
  'day',
  'nucleus',
  'merge',
  'queue',
];

export function normalMoment(name: NormalMomentName): NormalMoment {
  const read = JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../test/fixtures/normal-live/${name}.json`, import.meta.url)),
      'utf8',
    ),
  ) as Omit<NormalMoment, 'proof'>;
  return { ...read, proof: PROOFS[name] };
}

/** Hive is off and nothing of Hive's is open: the route draws normal mode's page. */
const HIVE_OFF: LiveHive = {
  on: false,
  wires: [],
  watch: { on: false, every: 30 },
  queue: null,
  limits: { pauseAt: 90, budget: null, rounds: 3, restarts: 1, read: true },
};

const nucleusOf = (m: NormalMoment): PageAgentState => ({
  checkout: '/work/Symbiote',
  agents: [],
  conversation: {
    kind: 'claude',
    started: `${m.at.slice(0, 10)}T08:00:00.000Z`,
    state: m.nucleus.state,
  },
});

/**
 * The moment's workspaces as the server lists them since V119: with one at work, the last three
 * calls it finished this turn (`activity.recent`), from the moment's calls.
 */
const listed = (m: NormalMoment): WorkspaceSummary[] =>
  m.workspaces.map((w) => {
    const since = w.activity?.since ?? '';
    const recent = (w.agent.state === 'working' ? (m.tools[w.branch] ?? []) : [])
      .flatMap(({ tool, subject, at, ms }) =>
        ms !== undefined && at >= since
          ? [
              {
                tool,
                ...(subject ? { subject } : {}),
                at: new Date(Date.parse(at) + ms).toISOString(),
              },
            ]
          : [],
      )
      .sort((a, b) => a.at.localeCompare(b.at))
      .slice(-3);
    return recent.length ? { ...w, activity: { ...w.activity, recent } } : w;
  });

/** The parts a `state` event carries for `m`: the stream's first answer. */
export const normalPartsOf = (m: NormalMoment) => ({
  workspaces: { workspaces: listed(m), place: 'repository' as const },
  reviews: {
    defaultBranch: 'main',
    reviewer: 'person',
    place: 'repository' as const,
    reviews: m.reviews,
  },
  merges: { merges: m.merges },
  nucleus: nucleusOf(m),
  scribe: null,
  asks: null,
  hive: HIVE_OFF,
  normal: m.normal,
});

/** The day read at `m`: the head's figures do not read it; the sidenav's Done today does. */
function dayOf(m: NormalMoment): WorkspaceDay {
  return {
    since: `${m.at.slice(0, 10)}T00:00:00.000Z`,
    into: 'main',
    events: [],
    merges: [],
    started: Object.fromEntries(m.workspaces.map((w) => [w.branch, w.created])),
    hive: [],
  };
}

/** A workspace's calls at `m`, as `/api/workspaces/activity` answers them. */
function toolsOf(m: NormalMoment, branch: string): ActivityEntry[] {
  return (m.tools[branch] ?? []).flatMap((c, i) => [
    {
      tool: c.tool,
      ...(c.subject ? { subject: c.subject } : {}),
      at: c.at,
      session: 's',
      id: `c${i}`,
      phase: 'start' as const,
    },
    ...(c.ms !== undefined
      ? [
          {
            tool: c.tool,
            at: new Date(Date.parse(c.at) + c.ms).toISOString(),
            session: 's',
            id: `c${i}`,
            phase: 'end' as const,
          },
        ]
      : []),
  ]);
}

/** A workspace's thread at `m`: its newest report, as `/api/workspaces/thread` answers it. */
function threadOf(m: NormalMoment, branch: string): WorkspaceThread {
  const text = m.texts[branch];
  return {
    recorded: true,
    entries: text ? [{ at: text.at, session: 's', kind: 'report', text: text.text }] : [],
  };
}

/** Serves `m` to the page; see the file's head. */
export async function serveNormalMoment(page: Page, m: NormalMoment): Promise<void> {
  await page.clock.install({ time: Date.parse(m.at) });
  const of = (url: string) => new URL(url).searchParams.get('branch') ?? '';
  await page.route('**/api/workspaces/day?*', (route) => route.fulfill({ json: dayOf(m) }));
  await page.route('**/api/workspaces/activity?*', (route) =>
    route.fulfill({ json: { tools: toolsOf(m, of(route.request().url())) } }),
  );
  await page.route('**/api/workspaces/thread?*', (route) =>
    route.fulfill({ json: threadOf(m, of(route.request().url())) }),
  );
  await page.addInitScript(
    ({ parts }) => {
      const w = window as unknown as {
        EventSource: unknown;
        __liveChange?: (parts: unknown) => void;
      };
      class StandIn extends EventTarget {
        static readonly CONNECTING = 0;
        static readonly OPEN = 1;
        static readonly CLOSED = 2;
        readyState = 0;
        onerror: ((event: Event) => void) | null = null;
        constructor(readonly url: string) {
          super();
          if (!url.endsWith('/api/events')) throw new Error(`no stand-in for ${url}`);
          const send = (kind: string, data: unknown) =>
            this.dispatchEvent(new MessageEvent(kind, { data: JSON.stringify(data) }));
          // The latest parts, kept in the tab: a reload is told the state as it is now.
          const KEY = 'normal-live-e2e-parts';
          const kept = sessionStorage.getItem(KEY);
          let now = kept ? (JSON.parse(kept) as Record<string, unknown>) : parts;
          w.__liveChange = (changed) => {
            now = { ...now, ...(changed as Record<string, unknown>) };
            sessionStorage.setItem(KEY, JSON.stringify(now));
            send('change', { parts: changed });
          };
          // A microtask: the page's timers are the test's clock.
          void Promise.resolve().then(() => {
            this.readyState = 1;
            this.dispatchEvent(new Event('open'));
            send('id', { id: 'normal-live-e2e' });
            send('state', { parts: now });
          });
        }
        close() {
          this.readyState = 2;
        }
      }
      w.EventSource = StandIn;
    },
    { parts: normalPartsOf(m) },
  );
}

/** Sends the page a change of its parts, as the stream does when a part's JSON changes. */
export async function sendNormalChange(
  page: Page,
  changed: Partial<ReturnType<typeof normalPartsOf>>,
): Promise<void> {
  await page.evaluate((parts) => {
    (window as unknown as { __liveChange: (parts: unknown) => void }).__liveChange(parts);
  }, changed);
}
