// A Hive workspace from an issue (HV10b, decisions 1011–1014, 1061, 1062): one function behind the
// Issues page's Start in Hive and Nucleus's `start_from_issue`. It starts only an issue the
// classifier took on the issue's current text, with Hive on, while the issue is open (decision
// 1116), and one workspace an issue at a time.
import {
  listRefs,
  type GitRepo,
  type IssueForge,
  type IssueRecord,
  type WorkKind,
  type WorkspaceIssue,
  type WorkspaceRequest,
  type WorkspaceStart,
  type WorkspaceSummary,
} from '@symbiote/core';
import type { AnswerStep } from './issue-answer.js';
import { IssueRefused, type IssueClassifier } from './issue-classifier.js';
import { appendIssueEvent } from './issue-record.js';
import { inQueue } from './issue-queue.js';
import { readWatchConfig } from './issue-watch.js';
import type { IssuesService } from './issues.js';
import { briefOf, MAX_BRIEF, partsFor } from './workspace-brief.js';
import type { Workspaces } from './workspace-context.js';

/**
 * Who asks for the start: the page's click is the person's; Nucleus and `symbiote mcp` are not, nor
 * the queue (HV13b), which starts a take with no click.
 */
export type IssueStartBy = 'page' | 'nucleus' | 'mcp' | 'hive';

/** What a start from an issue needs: Hive, the classifier, the issue now, the workspaces. */
export interface IssueStartContext {
  hive(): Promise<boolean>;
  classifier: Pick<IssueClassifier, 'record' | 'classify'>;
  /**
   * The issue as the classifier would read it now (decision 1057): its snapshot's hash, its forge
   * and its state on the forge (decision 1116), or why it cannot be read.
   */
  now(
    number: number,
  ): Promise<{ hash: string; forge: IssueForge; state?: 'open' | 'closed' } | { why: string }>;
  /** The `symbiote/` folder that holds the issues' records (HV9b). */
  folder(): Promise<string>;
  /**
   * The label of the watch whose queue holds issue `number` (HV13b), null when it is in none: the
   * watch off, or the issue not let in or out since (decision 1153).
   */
  queued?(number: number): Promise<{ label: string } | null>;
  /** The open workspaces (not cleaned up), as the page lists them. */
  workspaces(): Promise<WorkspaceSummary[]>;
  /** Whether a branch of this name exists, here or on a remote. */
  taken(branch: string): Promise<boolean>;
  start(request: WorkspaceRequest): Promise<WorkspaceStart>;
  /** Adds a step to answer on the issue (HV11): its workspace taken. */
  due?(number: number, step: AnswerStep, forge: IssueForge, at: string): Promise<unknown>;
}

/** Longest slug after `<kind>/<number>-`. */
const MAX_SLUG = 40;

/** The slug of an issue's title: its first five words, lowercase, ASCII, at most 40 characters. */
export function issueSlug(title: string): string {
  const words = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w !== '')
    .slice(0, 5);
  let slug = '';
  for (const word of words) {
    const next = slug ? `${slug}-${word}` : word;
    if (next.length > MAX_SLUG) break;
    slug = next;
  }
  return slug || words[0]?.slice(0, MAX_SLUG) || 'issue';
}

/**
 * The branch of issue `number`'s workspace (decisions 1013, 1062): `<kind>/<number>-<slug>`; when a
 * branch of that name is left from an earlier workspace, `-2`, `-3`… after it.
 */
export async function issueBranch(
  kind: WorkKind,
  number: number,
  title: string,
  taken: (branch: string) => Promise<boolean>,
): Promise<string> {
  const base = `${kind}/${number}-${issueSlug(title)}`;
  if (!(await taken(base))) return base;
  for (let n = 2; ; n++) if (!(await taken(`${base}-${n}`))) return `${base}-${n}`;
}

const sameForge = (a: IssueForge, b: Pick<WorkspaceIssue, 'forge' | 'host' | 'project'>) =>
  a.kind === b.forge && a.host === b.host && a.project === b.project;

/**
 * The workspace of issue `number` not yet landed, merged or cleaned up (decision 1014); undefined
 * when it has none.
 */
export function openWorkspaceOf(
  workspaces: readonly WorkspaceSummary[],
  number: number,
  forge: IssueForge,
): WorkspaceSummary | undefined {
  return workspaces.find(
    (w) =>
      w.issue?.number === number &&
      sameForge(forge, w.issue) &&
      !w.finished &&
      !w.merged &&
      w.hive?.step !== 'landed',
  );
}

const DECISION_WORDS: Record<Exclude<IssueRecord['decision'], 'take'>, string> = {
  ask: 'asked its author a question',
  refuse: 'refused it',
  failed: 'did not answer',
};

/** The words of a hold (decision 1034) for a refusal. */
const HOLD_WORDS: Record<NonNullable<IssueRecord['held']>[number], string> = {
  'new-dependency': 'it adds or replaces a dependency',
  'weakens-checks': 'it weakens a check',
  'hidden-text': 'it holds hidden text',
  cut: 'it was cut at 20,000 characters',
  personal: "its brief names the person's email or a folder of this machine",
};

/** A start's asker, its base, and what keeps the issue from it that it goes past (`kept`). */
interface IssueStartHow {
  by: IssueStartBy;
  from?: string;
  /** Alpha Ceph's without limits (NU12, decision 1400): what it was told of, and nothing else. */
  past?: readonly string[];
}

/** `startFromIssue`: refusals in words the page shows, else the started workspace. */
export function issueStarter(ctx: IssueStartContext) {
  /** One start at a time an issue: two clicks start one workspace. */
  const starting = new Set<number>();

  /** That issue `number` is in the label watch's queue, in words; null when it is in none. */
  async function inTheQueue(number: number): Promise<string | null> {
    const queued = await ctx.queued?.(number);
    return queued
      ? `Issue #${number} is in Hive's issue queue (labelled ${queued.label}): the queue classifies and starts it, one at a time, within hive.issues.atOnce and Hive's usage gate`
      : null;
  }

  /** That `record` is held for the person, in words; null when nothing holds it. */
  const isHeld = (number: number, record: IssueRecord): string | null =>
    record.held?.length
      ? `Issue #${number} is held for the person: ${record.held.map((h) => HOLD_WORDS[h]).join('; ')}`
      : null;

  async function start(
    number: number,
    { by, from, past = [] }: IssueStartHow,
  ): Promise<WorkspaceStart> {
    if (!(await ctx.hive())) {
      throw new IssueRefused(
        'Hive mode is off: work starts from an issue only while it is on',
        409,
      );
    }
    // The queue's issue is the queue's to start (decision 1153): an agent's start would pass its
    // order, `hive.issues.atOnce` and the usage gate, and race its start from another process.
    if (by === 'nucleus' || by === 'mcp') {
      const queued = await inTheQueue(number);
      if (queued && !past.includes(queued)) {
        throw new IssueRefused(
          `${queued}. Do not start it yourself; the person can, with Start in Hive on the Issues page`,
          409,
        );
      }
    }
    let record = await ctx.classifier.record(number);
    if (!record) {
      throw new IssueRefused(`Issue #${number} is not classified: classify it first`, 409);
    }
    const now = await ctx.now(number);
    if ('why' in now) throw new IssueRefused(now.why, 409);
    // Closed, though landed by a workspace: finished work (decision 1116). Reopened, it starts.
    if (now.state === 'closed') {
      throw new IssueRefused(`Issue #${number} is closed: reopen it to start work on it`, 409);
    }
    // Changed since its snapshot: classified again first, and the new decision holds (1011).
    if (record.snapshot?.hash !== now.hash) record = await ctx.classifier.classify(number);
    if (record.decision !== 'take') {
      throw new IssueRefused(
        `Issue #${number} is not taken: the classifier ${DECISION_WORDS[record.decision]}`,
        409,
      );
    }
    const answer = record.answer;
    if (!answer) throw new IssueRefused(`Issue #${number}'s record holds no answer`, 409);
    // A hold waits for the person's click on the Issues page (decisions 1034, 1061).
    const held = isHeld(number, record);
    if (held && by !== 'page' && !past.includes(held)) {
      throw new IssueRefused(`${held}. They start it with Start in Hive on the Issues page`, 409);
    }
    const open = openWorkspaceOf(await ctx.workspaces(), number, record.forge);
    if (open) {
      throw new IssueRefused(
        `Issue #${number} has a workspace already: ${open.branch}${open.hive ? `, ${open.hive.step}` : ''}`,
        409,
      );
    }
    const issue: WorkspaceIssue = {
      forge: record.forge.kind,
      host: record.forge.host,
      project: record.forge.project,
      number,
      url: record.url,
      title: record.title,
      hash: record.snapshot.hash,
      // A start by the queue, told from the person's click (decision 1155).
      ...(by === 'hive' ? { queue: true as const } : {}),
    };
    // A part its kind has no place for goes to Notes, under its heading (fix HV12, decision 1080).
    const parts = partsFor(answer.kind, answer.parts);
    const length = briefOf(answer.kind, answer.title, parts).length;
    if (length > MAX_BRIEF) {
      throw new IssueRefused(
        `Issue #${number}'s brief is ${length.toLocaleString('en-US')} characters with the parts a ${answer.kind} has no place for kept in its Notes: a brief is at most ${MAX_BRIEF.toLocaleString('en-US')}. Classify it again`,
        409,
      );
    }
    const branch = await issueBranch(answer.kind, number, record.title, (b) => ctx.taken(b));
    const started = await ctx.start({
      kind: answer.kind,
      title: answer.title,
      parts,
      branch,
      planFirst: false,
      agent: 'claude',
      model: answer.model,
      effort: answer.effort,
      ...(from ? { from } : {}),
      ...(by === 'nucleus' || by === 'mcp' ? { via: by } : {}),
      issue,
    });
    await appendIssueEvent(await ctx.folder(), number, {
      event: 'started',
      at: started.workspace.created,
      branch,
      ...(record.classifier?.identity ? { identity: record.classifier.identity } : {}),
    });
    // Its author hears it was taken (HV11): written by Hive's runner, never holding the start.
    await ctx
      .due?.(number, { step: 'taken', branch }, record.forge, started.workspace.created)
      .catch(() => undefined);
    return started;
  }

  return {
    /**
     * What keeps issue `number` from an agent's start, in words: the queue it is in, its hold for
     * the person. A start that names them as `past` goes past them (NU12, decision 1400).
     */
    async kept(number: number): Promise<string[]> {
      const record = await ctx.classifier.record(number);
      return [await inTheQueue(number), record ? isHeld(number, record) : null].filter(
        (words) => words !== null,
      );
    },
    async start(number: number, how: IssueStartHow) {
      if (starting.has(number)) throw new IssueRefused(`Issue #${number} is being started`, 409);
      starting.add(number);
      try {
        return await start(number, how);
      } finally {
        starting.delete(number);
      }
    },
  };
}

export type IssueStarter = ReturnType<typeof issueStarter>;

/** The start from an issue of `symbiote view` on `repo`: the Issues page's reads, its workspaces. */
export function viewIssueStarter(
  repo: GitRepo,
  {
    hive,
    classifier,
    issues,
    workspaces,
    folder,
    forge,
    due,
  }: {
    hive: () => Promise<boolean>;
    classifier: Pick<IssueClassifier, 'record' | 'classify'>;
    issues: Pick<IssuesService, 'one'>;
    workspaces: Pick<Workspaces, 'list' | 'start'>;
    folder: () => Promise<string>;
    /** Origin's forge as the queue finds it, null when none: where the queue's issues are. */
    forge?: () => Promise<IssueForge | null>;
    due?: IssueStartContext['due'];
  },
): IssueStarter {
  return issueStarter({
    hive,
    classifier,
    // The label watch's queue (decision 1153): only while the watch is on, as the queue runs.
    async queued(number) {
      const watch = readWatchConfig(repo.root);
      if (!watch.on || !forge) return null;
      const found = await forge();
      if (!found) return null;
      return (await inQueue(await folder(), found, watch.label, number))
        ? { label: watch.label }
        : null;
    },
    async now(number) {
      const read = await issues.one(number);
      if (read.problem) return { why: read.problem.message };
      if (!read.forge || !read.snapshot || !read.issue) {
        return { why: `Issue #${number} could not be read` };
      }
      return { hash: read.snapshot, forge: read.forge, state: read.issue.state };
    },
    folder,
    workspaces: async () => (await workspaces.list()).workspaces,
    async taken(branch) {
      const { branches, remotes } = await listRefs(repo);
      return branches.some((b) => b.name === branch) || remotes.some((r) => r.branch === branch);
    },
    start: (request) => workspaces.start(request),
    ...(due ? { due } : {}),
  });
}
