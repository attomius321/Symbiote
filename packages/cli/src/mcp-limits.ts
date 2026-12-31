// What Alpha Ceph may do at once as orchestrator (NU10, decisions 1123, 1124): only on a workspace
// Hive drives, and within each tool's limit, so that a proven call does at most what Hive itself
// would. Each limit is the words the person's Confirm shows when the call asks instead. Without
// limits (NU12, decision 1400) it is what the call went past, in its answer and its record.
import type { HivePause } from '@symbiote/core';
import type { HiveStopKind } from './hive-record.js';
import type { HiveFacts, Orchestrator } from './orchestrator.js';
import type { McpServices } from './mcp-context.js';
import { localTime } from './mcp-times.js';
import { plural, RESTARTS_SETTING, type Args } from './mcp-tools.js';

/** What lets an asked call go at once (decision 1124): why it asks anyway, or what it does instead. */
export interface AtOnce {
  /** Why it asks although its group is on: not a Hive workspace's, or past its tool's limit. */
  limit?: string;
  /**
   * What it does when it goes at once, in place of the yes's act: an approval queued as Hive's; a
   * start past what keeps its issue, with `limit` (NU12).
   */
  act?: () => Promise<unknown>;
  /**
   * A batch's, when only some of its items may go at once (decision 1376): the arguments that name
   * those, the arguments that name the rest, which alone wait for the person, and why.
   */
  split?: { goes: Args; asks: Args; because: string };
}

/** Hive's stops, in the words of a limit. */
export const STOP_WORDS: Record<HiveStopKind, string> = {
  rounds: 'its rounds ran out',
  budget: 'its budget ran out',
  asked: "its answers in the person's place ran out",
  failed: 'its agent failed',
  'request-closed': 'its request was closed',
  landing: 'its landing failed',
  unseen: 'a turn it could not see',
  sandbox: 'a host its sandbox refused',
  check: 'its check failing with nothing changed',
};

/** Stops only the person resolves (decision 1124): Alpha Ceph never acts past them. */
export const PERSON_STOPS: ReadonlySet<HiveStopKind> = new Set([
  'budget',
  'sandbox',
  'landing',
  'request-closed',
]);

/** Whose turn a limit says it is, at its end or before the next of several. */
const DECIDES =
  /: (?:the person decides|starting it again(?: once more)? is the person's choice)(?=;|$)/g;

/** A limit a call went past (NU12, decision 1400): what holds, not whose turn it would be. */
export const pastWords = (limit: string): string => limit.replace(DECIDES, '');

const short = (sha: string) => sha.slice(0, 7);

/**
 * A Hive workspace's facts, or why Alpha Ceph cannot act on `branch` at once (decision 1123): a
 * workspace started in normal mode, or a branch that is no workspace's, is the person's.
 */
export async function hiveOf(
  orchestrator: Pick<Orchestrator, 'hive'> | undefined,
  branch: string,
): Promise<HiveFacts | string> {
  const facts = await orchestrator?.hive(branch).catch(() => null);
  return (
    facts ??
    `${branch} is not a workspace Hive drives (started in normal mode, or no workspace's): the person decides`
  );
}

/**
 * `restart_agent`'s limit: only a workspace Hive stopped, as many times for each kind of stop as
 * the person's setting says (`restarts`, decision 1370; a restart resets the round and answer caps,
 * 1124); never past a stop only the person resolves.
 */
export function restartLimit(
  branch: string,
  facts: HiveFacts,
  restarts: number,
): string | undefined {
  if (facts.step !== 'stuck') {
    return `Hive is driving ${branch} (${facts.step}): it starts its agent itself`;
  }
  const stop = facts.stops.at(-1);
  if (!stop) return `Hive stopped ${branch} without saying why: the person decides`;
  if (PERSON_STOPS.has(stop)) {
    return `Hive stopped ${branch} for ${STOP_WORDS[stop]}: the person decides`;
  }
  if (restarts === 0) {
    return `Hive stopped ${branch} for ${STOP_WORDS[stop]}, and no restart goes without a Confirm (${RESTARTS_SETTING}): starting it again is the person's choice`;
  }
  const times = facts.stops.filter((s) => s === stop).length;
  if (times > restarts) {
    return `Hive stopped ${branch} a ${ordinal(times)} time for ${STOP_WORDS[stop]}, past the ${plural(restarts, 'restart')} each kind of stop gets without a Confirm (${RESTARTS_SETTING}): starting it again once more is the person's choice`;
  }
  return undefined;
}

/**
 * An approval's or a queueing's limit (decisions 1124, 1125): a workspace Hive stopped, at the
 * commit its check passed on, which its running reviewer did not ask to change; Hive landing
 * through a request lands it there.
 */
export function landLimit(
  branch: string,
  facts: HiveFacts,
  tip: string | null | undefined,
  lands: 'queue' | 'request',
): string | undefined {
  if (lands === 'request') {
    return `Hive lands ${branch} through a pull or merge request: it is merged there`;
  }
  if (facts.step !== 'stuck') {
    return `Hive is driving ${branch} (${facts.step}): it approves and lands it itself`;
  }
  const stop = facts.stops.at(-1);
  if (stop && PERSON_STOPS.has(stop)) {
    return `Hive stopped ${branch} for ${STOP_WORDS[stop]}: the person decides`;
  }
  if (!tip || facts.checked !== tip) {
    return `Hive's check has not passed at ${branch}'s tip${tip ? ` ${short(tip)}` : ''}${
      facts.checked ? ` (it passed at ${short(facts.checked)})` : ''
    }: the person decides`;
  }
  if (facts.review?.at === tip && facts.review.verdict === 'changes') {
    return `Hive's running reviewer asked for changes at ${short(tip)}: the person decides`;
  }
  return undefined;
}

/**
 * An approval's or a queueing's limit at `head` on `branch` (decisions 1124, 1125), from what
 * Hive's records and settings say: its facts, whether it came from an issue, how Hive lands it.
 */
export async function landingLimit(
  services: Pick<McpServices, 'orchestrator' | 'workspaces'>,
  branch: string,
  head: string | null | undefined,
  queued = true,
): Promise<string | undefined> {
  const facts = await hiveOf(services.orchestrator, branch);
  if (typeof facts === 'string') return facts;
  const { workspaces } = (await services.workspaces?.list()) ?? { workspaces: [] };
  const issue = workspaces.find((w) => w.branch === branch)?.issue !== undefined;
  const lands = queued ? (services.orchestrator?.lands(issue) ?? 'queue') : 'queue';
  return landLimit(branch, facts, head, lands);
}

/** Hive's usage pause as the refusal says it (HV5). */
export function pauseWords(pause: HivePause): string {
  const until = pause.until ? ` until ${localTime(pause.until)}` : '';
  if (pause.reason === 'trust') {
    return `Hive holds every start: Claude Code does not trust ${pause.folder ?? 'the folder'}`;
  }
  if (pause.reason === 'unknown') {
    return `Hive's usage pause holds: usage is not known${pause.why ? ` (${pause.why})` : ''}; start it again once it is`;
  }
  return `Hive's usage pause holds${until}: a window is at ${pause.percent ?? pause.pauseAt} % (pause at ${pause.pauseAt} %); start it again after`;
}

const ordinal = (n: number) => (n === 2 ? 'second' : n === 3 ? 'third' : `${n}th`);
