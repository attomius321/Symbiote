// The agent before the person (V120f, decisions 1308–1310): once a change's own check is done, what no
// test holds goes to the agent that wrote it, once for a place. Its answer is checked again, and what
// it leaves is the person's, with its reasons where it gave them.
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  ThreadEntry,
  ToCheckAnswer,
  ToCheckResult,
  Verdict,
  WorkspaceSummary,
} from '@symbiote/core';
import type { Logger } from '@symbiote/log';
import { writeFileWhole } from './file-write.js';
import { digestOf } from './thread.js';
import { askedBefore, askedPlaces, askText, reasonsIn, type AskedPlace } from './to-check-ask.js';
import { MAX_BRIEF } from './workspace-brief.js';
import type { Workspaces } from './workspace-context.js';

/** One message of Symbiote's: when, at which commit, and what it asked for. */
interface Ask {
  at: string;
  head: string;
  /** Its text's digest: the prompt that carries it is told by it. */
  digest: string;
  tests: AskedPlace[];
}

export interface AgentFirst {
  /** A check that began by itself is done: its list goes to the agent, unless it is its answer. */
  checked: (branch: string, result: ToCheckResult) => Promise<void>;
  /** A check's answer with what the agent said of its places. */
  told: (branch: string, answer: ToCheckAnswer) => Promise<ToCheckAnswer>;
  /** The workspace is cleaned up. */
  forget: (branch: string) => Promise<void>;
}

export interface AgentFirstOptions {
  /** Where the messages are kept, a file a branch. */
  folder: string;
  /** Whether the project wants it (`review.agentFirst`). */
  on: () => boolean;
  /** The message's text, with its placeholders (`check.tests`). */
  prompt: () => string;
  /** Made after the checks are: asked for when a message goes. */
  workspaces: () => Pick<Workspaces, 'summaryOf' | 'thread' | 'reply'>;
  /** The person's review of the branch. */
  review: (
    branch: string,
  ) => Promise<{ verdicts: readonly Verdict[]; marks: Readonly<Record<string, string>> } | null>;
  now?: () => Date;
  log?: Pick<Logger, 'info' | 'warn'>;
}

/** The states of an agent that is not done with what it was told. */
const AT_WORK = new Set<WorkspaceSummary['agent']['state']>(['working', 'needs-you']);

type Prompt = Extract<ThreadEntry, { kind: 'prompt' }>;

/** What somebody told the agent: not the end of its own background job, nor its subagent's word. */
const isTold = (entry: ThreadEntry): entry is Prompt =>
  entry.kind === 'prompt' && entry.from !== 'task' && entry.from !== 'subagent';

export function agentFirst({
  folder,
  on,
  prompt,
  workspaces,
  review,
  now = () => new Date(),
  log,
}: AgentFirstOptions): AgentFirst {
  const fileOf = (branch: string) => join(folder, `${encodeURIComponent(branch)}.json`);

  async function asksOf(branch: string): Promise<Ask[]> {
    try {
      return (JSON.parse(await readFile(fileOf(branch), 'utf8')) as { asks: Ask[] }).asks;
    } catch {
      // None yet.
      return [];
    }
  }

  /** What the agent is at with the lists it had of `head`; undefined when it is done, on that commit. */
  async function agentAt(
    branch: string,
    head: string,
    lists: readonly { said: readonly string[] }[],
  ): Promise<ToCheckAnswer['agent']> {
    const work = lists.length > 0 ? await workspaces().summaryOf(branch) : null;
    if (!work) return undefined;
    if (lists.some(({ said }) => said.length === 0) && AT_WORK.has(work.agent.state))
      return 'working';
    return work.tip !== null && work.tip !== head ? 'moved' : undefined;
  }

  return {
    async checked(branch, result) {
      // What a whole suite holds that did not run, nobody knows.
      if (!on() || result.facts.unit.why !== undefined) return;
      const { summaryOf, thread, reply } = workspaces();
      const work = await summaryOf(branch);
      // Its card is held by this very check.
      const ended = work?.agent.state === 'ready' || work?.agent.state === 'checking';
      if (!work || !ended || work.hive || work.merged || work.tip !== result.head) return;
      const { verdicts = [], marks = {} } = (await review(branch)) ?? {};
      if (verdicts.at(-1)?.head === result.head) return;
      const asks = await asksOf(branch);
      const last = (await thread(branch)).entries.findLast(isTold);
      // This is its answer to the last list: the person's turn, whatever is left.
      if (last && asks.at(-1)?.digest === digestOf(last.text)) return;
      const before = [...asks.flatMap((a) => a.tests), ...verdicts.flatMap((v) => v.tests ?? [])];
      const places = result.places.filter(
        (place) =>
          // A test that had no say here may hold it already.
          !place.unit &&
          !place.absent &&
          marks[`place:${place.id}`] !== `right:${place.hash}` &&
          !askedBefore(place, before),
      );
      const { tests, text } = fitting(askedPlaces(places), (some) =>
        askText(some, { branch, head: result.head, prompt: prompt() }),
      );
      if (tests.length === 0) return;
      const at = now().toISOString();
      try {
        await reply({ branch, text, by: 'check', key: 'check.tests' });
      } catch (error) {
        log?.warn({ branch, err: error }, 'the agent was not asked for tests');
        return;
      }
      const ask: Ask = { at, head: result.head, digest: digestOf(text), tests };
      await writeFileWhole(fileOf(branch), `${JSON.stringify({ asks: [...asks, ask] })}\n`);
      log?.info({ branch, places: tests.length }, 'the agent was asked for tests');
    },

    async told(branch, answer) {
      const { result } = answer;
      if (answer.state !== 'done' || !result) return answer;
      const [asks, theirs] = await Promise.all([asksOf(branch), review(branch)]);
      const sent = (theirs?.verdicts ?? []).filter((v) => v.tests !== undefined);
      if (asks.length + sent.length === 0) return answer;
      // A branch that no workspace holds has no agent to say anything.
      const entries: ThreadEntry[] = await workspaces()
        .thread(branch)
        .then(
          (thread) => thread.entries,
          () => [],
        );
      const prompts = entries.filter(isTold);
      /** Each list with the agent's words since it had it, the last first. */
      const rounds = [
        ...asks.map(({ at, head, digest, tests }) => ({
          at,
          head,
          tests,
          since: prompts.findLast((p) => digestOf(p.text) === digest)?.at ?? at,
        })),
        ...sent.map(({ at, tests = [] }) => ({
          at,
          head: undefined,
          tests,
          // The message that brought it the verdict; Codex's threads do not say who sent one.
          since: prompts.find((p) => p.at >= at && (p.from ?? 'verdict') === 'verdict')?.at,
        })),
      ]
        .sort((a, b) => b.at.localeCompare(a.at))
        .map((round) => ({
          ...round,
          said: entries.flatMap((entry) =>
            entry.kind === 'report' && round.since !== undefined && entry.at > round.since
              ? [entry.text]
              : [],
          ),
        }));
      const places = result.places.map((place) => {
        for (const { tests, said } of rounds) {
          const test = said.length > 0 && askedBefore(place, tests);
          if (!test) continue;
          const reason = said
            .map((text) => reasonsIn(text, tests).get(test.id))
            .findLast((why) => why !== undefined);
          return { ...place, asked: true as const, ...(reason === undefined ? {} : { reason }) };
        }
        return place;
      });
      const agent = await agentAt(
        branch,
        result.head,
        rounds.filter(({ head }) => head === result.head),
      );
      return { ...answer, ...(agent ? { agent } : {}), result: { ...result, places } };
    },

    forget: (branch) => rm(fileOf(branch), { force: true }),
  };
}

/** The first of `tests` whose message is no longer than one may be. */
function fitting(
  tests: AskedPlace[],
  textOf: (tests: readonly AskedPlace[]) => string,
): { tests: AskedPlace[]; text: string } {
  for (let some = tests; some.length > 0; some = some.slice(0, -1)) {
    const text = textOf(some);
    if (text.length <= MAX_BRIEF) return { tests: some, text };
  }
  return { tests: [], text: '' };
}
