// Hive's running reviewer in the Thread and the Run tab (V114): the proofs' workspaces of
// hive-pages-data.ts, their reviews given real logs — HV4's three reviews of
// `feature/hive-pull-requests` (`test/fixtures/live/records/hv4/`), moved to the proofs' times —
// and a writer's thread around them; answered by `page.route`, the ended logs' reads counted.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import type {
  HiveLogLine,
  HiveReview,
  ThreadEntry,
  WorkspaceHiveDetail,
  WorkspaceThread,
} from '@symbiote/core';
import { LANDED, LIVE, STOPPED, hivePages, mockHivePages } from './hive-pages-data.js';

const MINUTE = 60_000;
const iso = (t: number) => new Date(t).toISOString();

/** HV4's review logs, in the order they ran. */
export const LOGS = [
  '2026-11-02T08-14-25-087Z-f89be1',
  '2026-11-02T08-31-58-294Z-9df261',
  '2026-11-02T08-44-32-666Z-48c782',
] as const;

const realLog = (id: string): HiveLogLine[] =>
  readFileSync(
    fileURLToPath(
      new URL(
        `../test/fixtures/live/records/hv4/hive/feature/hive-pull-requests/logs/${id}.jsonl`,
        import.meta.url,
      ),
    ),
    'utf8',
  )
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as HiveLogLine);

/** A log moved to start at `start`, its lines as recorded otherwise. */
const movedTo = (lines: HiveLogLine[], start: number): HiveLogLine[] => {
  const by = start - (lines[0]?.at ?? start);
  return lines.map((line) => ({ ...line, at: line.at + by }));
};

/** The running review's log: HV4's third review, cut after its second message. */
export const LIVE_LOG = 'live-review';

/** The proofs' pages, their reviews given real logs, and each writer's thread around them. */
export function reviewerPages(now = Date.now()) {
  const ago = (minutes: number) => now - minutes * MINUTE;
  const pages = hivePages(now);
  const logs: Record<string, HiveLogLine[]> = {};
  const withLog = (
    review: HiveReview,
    log: string,
    start: number,
    over: Partial<HiveReview> = {},
  ) => {
    const lines = movedTo(realLog(log), start);
    logs[log] = lines;
    return { ...review, ...over, log, ms: (lines.at(-1)?.at ?? start) - start };
  };

  // Landed in two rounds: round 1's review proved a defect, round 2's approved.
  const landed = pages.details[LANDED] as WorkspaceHiveDetail;
  const [first, second] = landed.reviews as [HiveReview, HiveReview];
  landed.reviews = [
    withLog(first, LOGS[0], ago(37)),
    withLog(second, LOGS[1], ago(23.5), { verdict: 'approved' }),
  ];

  // Stopped: its review of round 2 gave no answer.
  const stopped = pages.details[STOPPED] as WorkspaceHiveDetail;
  const [stoppedReview] = stopped.reviews as [HiveReview];
  stopped.reviews = [
    withLog(stoppedReview, LOGS[2], ago(39), {
      verdict: 'failed',
      findings: [],
      error: 'Claude Code gave no answer',
    }),
  ];

  // Reviewing round 2 now: HV4's third review, as far as its second message.
  const live = pages.details[LIVE] as WorkspaceHiveDetail;
  const running = movedTo(realLog(LOGS[2]), ago(3));
  const cutAt = running.findIndex(
    (line) => 'agent' in line && 'say' in line.agent && line.agent.say.startsWith('Both forges'),
  );
  const liveLines = running.slice(0, cutAt + 2);
  const check = live.live?.kind === 'check' ? live.live : undefined;
  live.step = 'reviewing';
  live.checks = [
    ...live.checks,
    {
      round: 2,
      at: live.checked ?? '',
      ok: true,
      ms: 400_000,
      started: check?.started ?? iso(ago(10)),
      commands: check?.commands ?? [],
      log: 'check-2',
    },
  ];
  live.live = {
    kind: 'review',
    started: iso(ago(3)),
    log: LIVE_LOG,
    phase: 'review',
    title: 'The reviewer',
    since: iso(ago(3)),
    doing: 'Bash: cp packages/cli/test/hive-request-checkout.test.ts $TMPDIR/keep.ts',
  };

  const threads: Record<string, WorkspaceThread> = {
    [LANDED]: thread([
      prompt(ago(45), 'Add discount codes to the cart.'),
      report(ago(38), 'Discount codes apply to the order total. `pnpm check` passes.'),
      prompt(ago(28), 'Hive: the running review proved a defect. Fix it.', 'hive'),
      report(ago(24), 'Codes are trimmed before they are matched.'),
    ]),
    [LIVE]: thread([
      prompt(ago(18), 'Retry a failed payment webhook.'),
      report(ago(15.5), 'Webhooks are retried with backoff.'),
      prompt(ago(10.5), 'Hive: the running review proved a defect. Fix it.', 'hive'),
      report(ago(8.2), 'A 410 Gone is not retried.'),
    ]),
    [STOPPED]: thread([
      prompt(ago(60), 'Import products from a CSV feed.'),
      report(ago(41), 'The feed imports. `pnpm check` passes.'),
    ]),
  };
  return { pages, logs, liveLines, threads };
}

const entry = (at: number, rest: Record<string, unknown>) =>
  ({ at: iso(at), session: 's1', ...rest }) as ThreadEntry;
const prompt = (at: number, text: string, from?: string) =>
  entry(at, { kind: 'prompt', text, ...(from ? { from } : {}) });
const report = (at: number, text: string) => entry(at, { kind: 'report', text });
const thread = (entries: ThreadEntry[]): WorkspaceThread => ({ entries, recorded: true });

/**
 * The pages and the reviewer's reads answered: each ended log once through `/said` (its reads
 * counted in `said`), the running one streamed, each writer's thread and no calls of its own.
 */
export async function mockReviewerPages(
  page: Page,
  data = reviewerPages(),
): Promise<{ said: string[] }> {
  const said: string[] = [];
  const params = (url: string) => new URL(url).searchParams;
  await mockHivePages(page, data.pages);
  await page.route('**/api/workspaces/hive/said?*', (route) => {
    const log = params(route.request().url()).get('log') ?? '';
    said.push(log);
    const lines = data.logs[log];
    return lines
      ? route.fulfill({ json: { lines: lines.filter((line) => !('out' in line)) } })
      : route.fulfill({ status: 404, body: `no log ${log}` });
  });
  await page.route('**/api/workspaces/hive/log?*', (route) => {
    const log = params(route.request().url()).get('log');
    const lines = log === LIVE_LOG ? data.liveLines : data.pages.log;
    return route.fulfill({
      headers: { 'content-type': 'text/event-stream' },
      body: `event: lines\ndata: ${JSON.stringify({ lines, next: 1 })}\n\n`,
    });
  });
  await page.route('**/api/workspaces/thread?*', (route) => {
    const found = data.threads[params(route.request().url()).get('branch') ?? ''];
    return found ? route.fulfill({ json: found }) : route.fallback();
  });
  await page.route('**/api/workspaces/activity?*', (route) => {
    const branch = params(route.request().url()).get('branch') ?? '';
    return data.threads[branch] ? route.fulfill({ json: { tools: [] } }) : route.fallback();
  });
  return { said };
}
