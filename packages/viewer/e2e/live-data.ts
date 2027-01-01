// Live's six real moments (V112c, decision 1170), as the stream would send them: the `hive` part is
// V112a's (`test/fixtures/live/`, written by `packages/cli/test/live-wires-real.test.ts` from the
// real records); the `workspaces`, `merges` and `reviews` parts are written here from the same
// records (`packages/cli/test/fixtures/live/`, and this repository's own HV4 workspace), each field
// as the records were at that moment. A spec serves one with `serveMoment`: `/api/events` answers a
// `state` holding it, and the page's clock is pinned at the moment.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { detailAt, logAt, toolsAt, type LiveRun } from '../test/live-records.js';
import type {
  BranchReviewList,
  HiveLogLine,
  HiveRequest,
  IssueQueueAnswer,
  LiveHive,
  MergeEntry,
  MergeList,
  WorkspaceAgentState,
  WorkspaceDay,
  WorkspaceHive,
  WorkspaceList,
  WorkspaceSummary,
} from '@symbiote/core';

export interface LiveMoment {
  /** The fixture's name: `<run>-<hhmmss>`. */
  name: string;
  /** The moment, as the records' times say it (UTC). */
  at: string;
  /** The design's proof it matches (`spikes/hive-constellation/proofs/`). */
  proof: string;
  /** The groups the canvas draws, by key, as they stand: over the spine, then under it. */
  groups: string[];
  hive: LiveHive;
  workspaces: WorkspaceList;
  merges: MergeList;
  reviews: BranchReviewList;
}

const fixture = (name: string): LiveHive =>
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../test/fixtures/live/${name}.json`, import.meta.url)),
      'utf8',
    ),
  ) as LiveHive;

const sha = (start: string) => start.padEnd(40, '0');
const LOC = 'attomius321/symbiote-hv12-scratch';
const REVIEWS: BranchReviewList = {
  defaultBranch: 'main',
  reviewer: 'attomius321',
  place: 'repository',
  reviews: [],
};

function summary(
  branch: string,
  over: {
    title: string;
    created: string;
    agent: Partial<WorkspaceAgentState> & Pick<WorkspaceAgentState, 'state'>;
    hive: WorkspaceHive;
    issue?: number;
    issueTitle?: string;
    merged?: boolean;
    tip?: string;
  },
): WorkspaceSummary {
  return {
    branch,
    kind: branch.startsWith('fix/') ? 'fix' : 'feature',
    title: over.title,
    base: sha('58ec595'),
    from: 'main',
    created: over.created,
    planFirst: false,
    brief: over.title,
    worktree: { path: `/tmp/loc.worktrees/${branch.replace('/', '-')}`, exists: true, changed: 0 },
    tip: over.tip ?? sha('c0ffee'),
    ahead: 1,
    merged: over.merged ?? false,
    agent: { kind: 'claude', id: 's1', ...over.agent },
    hive: over.hive,
    ...(over.issue !== undefined
      ? {
          issue: {
            forge: 'github' as const,
            host: 'github.com',
            project: LOC,
            number: over.issue,
            url: `https://github.com/${LOC}/issues/${over.issue}`,
            title: over.issueTitle ?? over.title,
            hash: 'h',
            queue: true as const,
          },
        }
      : {}),
  };
}

const list = (workspaces: WorkspaceSummary[]): WorkspaceList => ({
  workspaces,
  place: 'repository',
});

const merge = (id: string, branch: string, state: MergeEntry['state'], queued: string) =>
  ({
    id,
    branch,
    head: sha('c0ffee'),
    into: 'main',
    title: `Merge ${branch}`,
    by: 'hive',
    state,
    queued,
    updated: queued,
  }) as unknown as MergeEntry;

/** HV13b's issue queue at 15:17:24 and 15:17:37 (`issues/13.jsonl`, `issues/14.jsonl`). */
function queue13b(state: 'take' | 'starting'): IssueQueueAnswer {
  return {
    watch: true,
    hive: true,
    label: 'symbiote',
    atOnce: 1,
    startBelowBar: false,
    meets: null,
    entries: [
      {
        number: 14,
        title: 'format() drops milliseconds',
        place: 1,
        labelledAt: '2026-11-15T15:16:23.000Z',
        by: 'attomius321',
        state,
        ...(state === 'take'
          ? {
              wait: {
                kind: 'at-once' as const,
                atOnce: 1,
                open: [{ branch: 'fix/13-clock-of-a-negative-span', number: 13 }],
              },
            }
          : {}),
        classifications: 1,
        cost: 0.027102,
      },
    ],
    today: { classifications: 2, cost: 0.073664 },
  };
}

/** HV13b's #13 (`hive/fix/13-clock-of-a-negative-span.jsonl`). */
const I13 = 'fix/13-clock-of-a-negative-span';
const I13_TITLE =
  'Make clock() throw a RangeError for negative or non-finite spans, as format() does';
const I13_PUSHED = {
  at: '2026-11-15T15:17:13.795Z',
  sha: '97ea058976bc1fd11592b4882151222ab0c013d6',
  ok: true,
};
const I13_CHECK = { round: 1, at: I13_PUSHED.sha, ok: true, ms: 156 };

/** HV12's requests (`hive/fix/1-…`, `hive/feature/2-…`: `request-opened`). */
const request = (number: number, opened: string): HiveRequest => ({
  forge: 'github',
  number,
  url: `https://github.com/${LOC}/pull/${number}`,
  into: 'main',
  at: sha('63a19bc'),
  opened,
  state: 'open',
  read: opened,
});

const HV4 = 'feature/hive-pull-requests';
const HV4_TITLE = 'HV4: Hive lands through a pull or merge request';

/**
 * This repository's Hive off of 2 November 2026, 19:49:22 (`packages/cli/test/fixtures/live/off/`):
 * three workspaces paused at their step, their writers and redesign's check stopped.
 */
const OFF = {
  hv6: 'spike/hv6-graph-measurement',
  fix: 'fix/hive-turn-end-flaky-tests-verdict',
  redesign: 'feature/redesign-of-the-app',
};

export const MOMENTS: LiveMoment[] = [
  {
    // V112e: Hive on, nothing in flight (proof 01), before HV13b's labels.
    name: 'hv13b-151520',
    at: '2026-11-15T15:15:20.000Z',
    proof: '01-idle',
    groups: [],
    // The watch read every 30 s; its reads before the let-in of 15:16:35.471 kept that rhythm.
    hive: {
      ...fixture('hv13b-151520'),
      watch: { on: true, every: 30, at: '2026-11-15T15:15:05.471Z' },
      queue: { ...queue13b('take'), entries: [], today: { classifications: 0, cost: 0 } },
    },
    workspaces: list([]),
    merges: { merges: [] },
    reviews: REVIEWS,
  },
  {
    name: 'hv13b-151724',
    at: '2026-11-15T15:17:24.000Z',
    proof: '04-issue',
    groups: [I13, '#14'],
    // The watch read every 30 s from its let-in at 15:16:35; its last read is the record's final one.
    hive: {
      ...fixture('hv13b-151724'),
      watch: { on: true, every: 30, at: '2026-11-15T15:17:05.471Z' },
      queue: queue13b('take'),
    },
    workspaces: list([
      summary(I13, {
        title: I13_TITLE,
        created: '2026-11-15T15:16:47.983Z',
        agent: { state: 'ready', model: 'haiku', effort: 'low' },
        issue: 13,
        issueTitle: 'clock() of a negative span prints -1:-1:-1',
        hive: {
          step: 'reviewing',
          round: 1,
          rounds: 3,
          check: I13_CHECK,
          pushed: I13_PUSHED,
          // Its review's log: the record's round 1 review (`log`, started 15:17:14.001).
          live: {
            kind: 'review',
            started: '2026-11-15T15:17:14.002Z',
            phase: 'review',
            log: '2026-11-15T15-17-14-001Z-6b405f',
          },
        },
      }),
    ]),
    merges: { merges: [] },
    reviews: REVIEWS,
  },
  {
    name: 'hv13b-151737',
    at: '2026-11-15T15:17:37.000Z',
    proof: '10-landing',
    groups: [I13, '#14'],
    hive: {
      ...fixture('hv13b-151737'),
      watch: { on: true, every: 30, at: '2026-11-15T15:17:35.471Z' },
      // #13 landed at 15:17:36.8; #14 started at 15:17:40.6.
      queue: queue13b('starting'),
    },
    workspaces: list([
      summary(I13, {
        title: I13_TITLE,
        created: '2026-11-15T15:16:47.983Z',
        agent: { state: 'ready', model: 'haiku', effort: 'low' },
        issue: 13,
        merged: true,
        hive: {
          step: 'landed',
          round: 1,
          rounds: 3,
          check: I13_CHECK,
          review: { round: 1, at: I13_PUSHED.sha, verdict: 'approved', kept: 0 },
          pushed: I13_PUSHED,
          landing: {
            round: 1,
            at: I13_PUSHED.sha,
            into: 'main',
            entry: 'd5974eae-6d26-453e-8e88-1a7d3f3fd614',
            queued: '2026-11-15T15:17:30.265Z',
            ended: '2026-11-15T15:17:35.379Z',
            outcome: 'landed',
          },
        },
      }),
    ]),
    merges: {
      merges: [
        merge('d5974eae-6d26-453e-8e88-1a7d3f3fd614', I13, 'landed', '2026-11-15T15:17:30.265Z'),
      ],
    },
    reviews: REVIEWS,
  },
  {
    name: 'hv12-130240',
    at: '2026-11-14T13:02:40.000Z',
    proof: '05-paused',
    groups: [
      'fix/8-dur-exits-0-when-an',
      'fix/1-parse-1h-30m-throws-a',
      'feature/2-support-days-d-in-parse',
    ],
    // The pause of 13:02:26 (`hive/fix/8-…`: `paused`, week 39 % over a 30 % threshold).
    hive: {
      ...fixture('hv12-130240'),
      limits: {
        pauseAt: 30,
        budget: null,
        rounds: 3,
        restarts: 1,
        read: true,
        pause: {
          reason: 'usage',
          minutes: 10_080,
          percent: 39,
          pauseAt: 30,
          until: '2026-11-15T21:59:59.876Z',
          since: '2026-11-14T13:02:26.800Z',
        },
        usage: {
          agent: 'claude',
          windows: [{ minutes: 10_080, usedPercent: 39 }],
          at: '2026-11-14T13:02:26.000Z',
          source: 'cached',
        },
      },
    },
    workspaces: list([
      summary('fix/1-parse-1h-30m-throws-a', {
        title: 'Make parse accept whitespace between units, e.g. "1h 30m"',
        created: '2026-11-14T12:54:16.109Z',
        agent: { state: 'ready', model: 'sonnet', effort: 'medium' },
        issue: 1,
        hive: {
          step: 'landing',
          round: 1,
          rounds: 3,
          check: { round: 1, at: sha('63a19bc'), ok: true, ms: 142 },
          review: { round: 1, at: sha('63a19bc'), verdict: 'approved', kept: 0 },
          pushed: { at: '2026-11-14T13:01:19.064Z', sha: sha('63a19bc'), ok: true },
          request: request(9, '2026-11-14T13:01:36.995Z'),
          landing: {
            round: 1,
            at: sha('63a19bc'),
            into: 'main',
            entry: '#9',
            via: 'request',
            queued: '2026-11-14T13:01:36.995Z',
          },
        },
      }),
      summary('feature/2-support-days-d-in-parse', {
        title: 'Support a days unit ("d", 24 hours) in parse and format',
        created: '2026-11-14T12:54:17.733Z',
        agent: { state: 'ready', model: 'sonnet', effort: 'medium' },
        issue: 2,
        hive: {
          step: 'landing',
          round: 1,
          rounds: 3,
          check: { round: 1, at: sha('600bd0f'), ok: true, ms: 140 },
          review: { round: 1, at: sha('600bd0f'), verdict: 'approved', kept: 0 },
          pushed: { at: '2026-11-14T13:01:23.187Z', sha: sha('600bd0f'), ok: true },
          request: { ...request(10, '2026-11-14T13:01:41.880Z'), at: sha('600bd0f') },
          landing: {
            round: 1,
            at: sha('600bd0f'),
            into: 'main',
            entry: '#10',
            via: 'request',
            queued: '2026-11-14T13:01:41.880Z',
          },
        },
      }),
      // Started at 13:02:26 and held at once: its writer started at 13:02:50.
      summary('fix/8-dur-exits-0-when-an', {
        title: 'dur CLI: exit with code 1 when any input cannot be parsed',
        created: '2026-11-14T13:02:26.800Z',
        agent: { state: 'stopped', model: 'sonnet', effort: 'medium' },
        issue: 8,
        hive: {
          step: 'writing',
          round: 1,
          rounds: 3,
          pause: {
            reason: 'usage',
            minutes: 10_080,
            percent: 39,
            pauseAt: 30,
            until: '2026-11-15T21:59:59.876Z',
            since: '2026-11-14T13:02:26.800Z',
          },
        },
      }),
    ]),
    merges: { merges: [] },
    reviews: REVIEWS,
  },
  {
    name: 'hv12-131145',
    at: '2026-11-14T13:11:45.000Z',
    proof: '11-conflict',
    groups: ['fix/1-parse-1h-30m-throws-a-2', 'feature/2-support-days-d-in-parse-2'],
    hive: fixture('hv12-131145'),
    workspaces: list([
      // Its queue landing conflicted at 13:11:43.5; Hive sent its writer `hive.land` (sent 13:11:45.3).
      summary('fix/1-parse-1h-30m-throws-a-2', {
        title: 'Make parse() accept spaces between units, e.g. "1h 30m"',
        created: '2026-11-14T13:10:52.114Z',
        agent: { state: 'working', model: 'sonnet', effort: 'medium' },
        issue: 1,
        hive: {
          step: 'writing',
          round: 1,
          rounds: 3,
          check: { round: 1, at: sha('1a34b71'), ok: true, ms: 213 },
          review: { round: 1, at: sha('1a34b71'), verdict: 'approved', kept: 0 },
          pushed: { at: '2026-11-14T13:11:17.376Z', sha: sha('1a34b71'), ok: true },
          landing: {
            round: 1,
            at: sha('1a34b71'),
            into: 'main',
            entry: '73275d42-2d03-422c-aef0-1c1c1128ff17',
            queued: '2026-11-14T13:11:41.443Z',
            ended: '2026-11-14T13:11:43.526Z',
            outcome: 'conflict',
            // The record's `landings[0].files`.
            files: ['src/index.js', 'test/durations.test.js'],
          },
        },
      }),
      summary('feature/2-support-days-d-in-parse-2', {
        title: 'Support a days unit ("d", 24 hours) in parse and format',
        created: '2026-11-14T13:10:54.187Z',
        agent: { state: 'ready', model: 'sonnet', effort: 'medium' },
        issue: 2,
        merged: true,
        hive: {
          step: 'landed',
          round: 1,
          rounds: 3,
          check: { round: 1, at: sha('db74fce'), ok: true, ms: 219 },
          review: { round: 1, at: sha('db74fce'), verdict: 'approved', kept: 0 },
          pushed: { at: '2026-11-14T13:11:15.303Z', sha: sha('db74fce'), ok: true },
          landing: {
            round: 1,
            at: sha('db74fce'),
            into: 'main',
            entry: '811dd4cc-37de-47ab-b24e-fa8f7ca1dc0f',
            queued: '2026-11-14T13:11:32.300Z',
            ended: '2026-11-14T13:11:34.467Z',
            outcome: 'landed',
          },
        },
      }),
    ]),
    merges: {
      merges: [
        merge(
          '811dd4cc-37de-47ab-b24e-fa8f7ca1dc0f',
          'feature/2-support-days-d-in-parse-2',
          'landed',
          '2026-11-14T13:11:32.300Z',
        ),
        merge(
          '73275d42-2d03-422c-aef0-1c1c1128ff17',
          'fix/1-parse-1h-30m-throws-a-2',
          'failed',
          '2026-11-14T13:11:41.443Z',
        ),
      ],
    },
    reviews: REVIEWS,
  },
  {
    name: 'hv4-082251',
    at: '2026-11-02T08:22:51.000Z',
    proof: '03-several',
    groups: [HV4],
    // Its first review proved 2 defects at 08:22:50.5; Hive sent them back for round 2.
    hive: fixture('hv4-082251'),
    workspaces: list([
      summary(HV4, {
        title: HV4_TITLE,
        created: '2026-11-02T07:35:57.386Z',
        agent: { state: 'working', model: 'opus', effort: 'high' },
        hive: {
          step: 'writing',
          round: 2,
          rounds: 3,
          check: { round: 1, at: sha('d86f48b'), ok: true, ms: 442_575 },
          review: { round: 1, at: sha('d86f48b'), verdict: 'changes', kept: 2 },
          pushed: { at: '2026-11-02T08:07:02.251Z', sha: sha('d86f48b'), ok: true },
        },
      }),
    ]),
    merges: { merges: [] },
    reviews: REVIEWS,
  },
  {
    name: 'hv4-084830',
    at: '2026-11-02T08:48:30.000Z',
    proof: '06-stopped',
    groups: [HV4],
    hive: fixture('hv4-084830'),
    workspaces: list([
      summary(HV4, {
        title: HV4_TITLE,
        created: '2026-11-02T07:35:57.386Z',
        agent: { state: 'ready', model: 'opus', effort: 'high' },
        hive: {
          step: 'stuck',
          round: 3,
          rounds: 3,
          note: 'the reviewer proved defects in 3 rounds',
          check: { round: 3, at: sha('a86c6e0'), ok: true, ms: 442_622 },
          review: { round: 3, at: sha('a86c6e0'), verdict: 'changes', kept: 1 },
          pushed: { at: '2026-11-02T08:37:09.952Z', sha: sha('a86c6e0'), ok: true },
        },
      }),
    ]),
    merges: { merges: [] },
    reviews: REVIEWS,
  },
  {
    // V112e: Hive off (proof 12), 8 s after it was turned off; each record's step and round.
    name: 'off-194930',
    at: '2026-11-02T19:49:30.000Z',
    proof: '12-hive-off',
    groups: [OFF.hv6, OFF.fix, OFF.redesign],
    hive: fixture('off-194930'),
    workspaces: list([
      summary(OFF.hv6, {
        title:
          'HV6: does a graph of workspaces beat one workspace on large real goals? Measured with real agents',
        created: '2026-11-02T14:17:58.767Z',
        agent: { state: 'ready', model: 'opus', effort: 'xhigh' },
        hive: { step: 'writing', round: 1, rounds: 3, off: true, paused: true },
      }),
      summary(OFF.fix, {
        title:
          "Fix: Hive misses a finished turn that reads interrupted; HV8's timing tests; the verdict lost on g; three UI slips",
        created: '2026-11-02T19:13:12.372Z',
        agent: { state: 'ready', model: 'opus', effort: 'xhigh' },
        hive: { step: 'writing', round: 1, rounds: 3, off: true, paused: true },
      }),
      summary(OFF.redesign, {
        title: 'redesign of the app',
        created: '2026-11-02T19:23:15.254Z',
        agent: { state: 'ready', effort: 'xhigh' },
        hive: {
          step: 'checking',
          round: 1,
          rounds: 3,
          off: true,
          paused: true,
          pushed: { at: '2026-11-02T19:46:55.347Z', sha: sha('de223c3'), ok: true },
        },
      }),
    ]),
    merges: { merges: [] },
    reviews: REVIEWS,
  },
];

/**
 * The day read at `m` (V112e: the head's figures): the moment's Hive workspaces as the Overview's
 * read gives them, each landing ended by then; no event, so no spend.
 */
export function dayOf(m: LiveMoment): WorkspaceDay {
  const midnight = `${m.at.slice(0, 10)}T00:00:00.000Z`;
  return {
    since: midnight,
    into: 'main',
    events: [],
    merges: [],
    started: Object.fromEntries(m.workspaces.workspaces.map((w) => [w.branch, w.created])),
    hive: m.workspaces.workspaces.flatMap((w) =>
      w.hive
        ? [
            {
              branch: w.branch,
              title: w.title,
              started: w.created,
              step: w.hive.step,
              round: w.hive.round,
              rounds: w.hive.rounds,
              ...(w.hive.landing ? { landings: [w.hive.landing] } : {}),
              ...(w.hive.pushed ? { pushed: w.hive.pushed } : {}),
              reviews: [],
              spend: { reviews: 0, reviewed: 0, total: 0 },
            },
          ]
        : [],
    ),
  };
}

export const moment = (name: string): LiveMoment => {
  const found = MOMENTS.find((m) => m.name === name);
  if (!found) throw new Error(`no moment ${name}`);
  return found;
};

/** The parts a `state` event carries for `m`: the stream's first answer. */
export const partsOf = (m: LiveMoment) => ({
  workspaces: m.workspaces,
  reviews: m.reviews,
  merges: m.merges,
  nucleus: null,
  scribe: null,
  asks: null,
  hive: m.hive,
});

/** The run whose records a moment is: `hv13b`, `hv12`, `hv4`. */
export const runOf = (m: LiveMoment) => m.name.split('-')[0] as LiveRun;

/**
 * Every review's log of the moment's Hive workspaces, cut at the moment, by `<branch>\n<log>`: what
 * `/api/workspaces/hive/log` streams to the details card (V112d).
 */
function logsOf(m: LiveMoment): Record<string, HiveLogLine[]> {
  const out: Record<string, HiveLogLine[]> = {};
  // V112e's moments of their own have no records for the card.
  if (!['hv13b', 'hv12', 'hv4'].includes(runOf(m))) return out;
  for (const w of m.workspaces.workspaces) {
    if (!w.hive) continue;
    const ids = new Set(
      detailAt(runOf(m), w.hive, w.branch, m.at).reviews.flatMap((r) => r.log ?? []),
    );
    if (w.hive.live?.kind === 'review' && w.hive.live.log) ids.add(w.hive.live.log);
    for (const id of ids) {
      const lines = logAt(runOf(m), w.branch, id, m.at);
      if (lines) out[`${w.branch}\n${id}`] = lines;
    }
  }
  return out;
}

/**
 * Answers the details card's reads at `m` from the real records (`test/live-records.ts`), cut at
 * the moment: a group's activity and Hive's detail of it; its review's logs come through the
 * stand-in stream (`serveMoment`). Read only.
 */
export async function serveRecords(page: Page, m: LiveMoment): Promise<void> {
  const of = (url: string) => new URL(url).searchParams.get('branch') ?? '';
  await page.route('**/api/workspaces/activity?*', (route) => {
    const tools = toolsAt(runOf(m), of(route.request().url()), m.at);
    return route.fulfill({ json: tools ? { tools } : {} });
  });
  await page.route(/\/api\/workspaces\/hive\?/, (route) => {
    const branch = of(route.request().url());
    const workspace = m.workspaces.workspaces.find((w) => w.branch === branch && w.hive);
    if (!workspace?.hive) return route.fulfill({ status: 404, body: 'Not a Hive workspace' });
    return route.fulfill({ json: detailAt(runOf(m), workspace.hive, branch, m.at) });
  });
}

/**
 * Serves `m` to the page, as `symbiote view`'s stream would: an `EventSource` of the page's own
 * stands in for `/api/events` (a routed answer would end, and the page would say the stream was
 * lost), opens with a `state` holding the moment's parts, stays open, and sends what `sendChange`
 * gives it. It stands in for a review's log too (`/api/workspaces/hive/log`), its lines at the
 * moment. The page's clock starts at the moment. Read only: nothing reaches `symbiote view`.
 */
export async function serveMoment(page: Page, m: LiveMoment): Promise<void> {
  await page.clock.install({ time: Date.parse(m.at) });
  // The head's figures (V112e): the day read as the moment's records give it.
  await page.route('**/api/workspaces/day?*', (route) => route.fulfill({ json: dayOf(m) }));
  await page.addInitScript(
    ({ parts, logs }) => {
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
          const send = (kind: string, data: unknown) =>
            this.dispatchEvent(new MessageEvent(kind, { data: JSON.stringify(data) }));
          if (url.includes('/api/workspaces/hive/log?')) {
            // A review's log: its lines at the moment, the stream left open as a running one's.
            const asked = new URL(url, 'http://page').searchParams;
            const lines = logs[`${asked.get('branch')}\n${asked.get('log')}`];
            void Promise.resolve().then(() => {
              this.readyState = 1;
              if (lines) send('lines', { lines, next: 1 });
              else send('gone', {});
            });
            return;
          }
          if (!url.endsWith('/api/events')) throw new Error(`no stand-in for ${url}`);
          // The latest parts, kept in the tab: a reload is told the state as it is now, as the
          // server's stream tells a page that connects.
          const KEY = 'live-e2e-parts';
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
            send('id', { id: 'live-e2e' });
            send('state', { parts: now });
          });
        }
        close() {
          this.readyState = 2;
        }
      }
      w.EventSource = StandIn;
    },
    { parts: partsOf(m), logs: logsOf(m) },
  );
}

/** Sends the page a change of its parts, as the stream does when a part's JSON changes. */
export async function sendChange(
  page: Page,
  changed: Partial<ReturnType<typeof partsOf>>,
): Promise<void> {
  await page.evaluate((parts) => {
    (window as unknown as { __liveChange: (parts: unknown) => void }).__liveChange(parts);
  }, changed);
}
