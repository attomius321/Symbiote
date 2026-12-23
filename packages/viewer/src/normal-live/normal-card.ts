// Normal mode's Live: the details' words (V117c, decision 1245, option A of three drawn over the real
// page; V119): what the picked workspace, participant or You has to say, as `live/LivePicked.tsx`
// draws it. A workspace's steps, its plan or report (or, while its agent works, its turn's last
// calls), its hand-offs and its agent; You: what waits for you and who works; Nucleus, the merge
// queue, `main` and the merger have theirs. Pure: the page reads the thread and the calls while the
// details show, and passes them in.
import type {
  ActivityEntry,
  NormalShared,
  NormalStation,
  ThreadEntry,
  WorkspaceSummary,
} from '@symbiote/core';
import { handOffs } from '../live/live-hand-offs.js';
import { callLines } from '../live/live-last.js';
import { queueCard } from '../live/live-shared-words.js';
import type {
  LiveGroupWords,
  LiveJumpWords,
  LiveParticipantWords,
  LivePickedWords,
  LiveRow,
  LiveSection,
} from '../live/live-spec.js';
import { timeOfDay } from '../ui/clock-words.js';
import { plural } from '../ui/plural.js';
import { liveJumpHref } from '../workspaces/tab-address.js';
import { agentFacts } from '../workspaces/workspace-facts.js';
import { normalGroups, phaseOf, waitingForYou, type NormalLiveIn } from './normal-groups.js';
import type { NormalPick } from './normal-live-spec.js';
import { endNames, STATION_NAMES, type NormalWireIn } from './normal-live-words.js';

/** Where the details go, and the key that opens it from the canvas. */
export interface NormalJump extends LiveJumpWords {
  kind: 'terminal' | 'review' | 'thread' | 'page';
}
export type NormalCard = LivePickedWords<NormalPick, NormalJump>;
type Section = LiveSection<NormalPick>;

export interface NormalCardInput {
  pick: NormalPick;
  live: NormalLiveIn;
  groupWords: Readonly<Record<string, LiveGroupWords<NormalStation>>>;
  /** What the spine says: `main` by the branch's own name. */
  participants: Readonly<Record<NormalShared, LiveParticipantWords>>;
  /** The wires drawn, aged by the page's clock. */
  wires: readonly NormalWireIn[];
  /** The picked workspace's thread, while its details show; null until read. */
  thread: readonly ThreadEntry[] | null;
  /** The picked workspace's calls, while its agent works; null until read. */
  tools: readonly ActivityEntry[] | null;
}

/** A Markdown line as plain words: its marks, code ticks and links dropped. */
const plain = (text: string) =>
  text
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** "A", "A and B", "A, B and C". */
const listed = (parts: readonly string[]) =>
  parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)!}`;

/**
 * A plan or a report as the details say it: its first paragraph, and its sections' names (at most
 * three, then how many more).
 */
export function reportWords(text: string): { lead: string; sections?: string } {
  const paragraphs = text.split(/\n\s*\n/);
  const first = paragraphs.find((p) => p.trim() && !/^\s*#/.test(p)) ?? '';
  const heads = [...text.matchAll(/^#{1,3} (.+)$/gm)].map((m) => plain(m[1]!));
  const shown = heads.slice(0, 3);
  const more = heads.length - shown.length;
  return {
    lead: plain(first),
    ...(shown.length
      ? { sections: listed([...shown, ...(more > 0 ? [plural(more, 'more section')] : [])]) }
      : {}),
  };
}

/** The newest report in a thread; else the workspace's own newest. */
function lastReport(w: WorkspaceSummary, thread: readonly ThreadEntry[] | null) {
  const report = thread?.findLast((e) => e.kind === 'report');
  if (report && report.kind === 'report') return { at: report.at, text: report.text };
  return w.activity?.report;
}

/** Its terminal, its review once it has a commit, its thread; the one that answers it first. */
function groupJumps(w: WorkspaceSummary, words: LiveGroupWords<NormalStation>): NormalJump[] {
  const plan = words.acting === 'plan' && words.status.tone === 'you';
  const answered = words.acting === 'review' && words.status.tone === 'you' && w.ahead === 0;
  const terminal: NormalJump = {
    kind: 'terminal',
    label: 'Open Terminal',
    href: liveJumpHref(w.branch, 'terminal'),
    keys: '↵',
  };
  const thread: NormalJump = {
    kind: 'thread',
    label: plan ? 'Read Its Plan' : answered ? 'Read Its Report' : 'Thread',
    href: `/?branch=${encodeURIComponent(w.branch)}&thread&from=live`,
    keys: 'o',
  };
  const review: NormalJump[] =
    w.ahead > 0 && !w.merged
      ? [
          {
            kind: 'review',
            label: 'Review',
            href: `/review/${encodeURIComponent(w.branch)}/`,
            anew: true,
            keys: 'r',
          },
        ]
      : [];
  const all = [...review, terminal, thread];
  // What the person is to do next: its foot's words, as the filled button.
  const next =
    words.status.tone !== 'you'
      ? undefined
      : plan
        ? thread
        : words.acting === 'work'
          ? terminal
          : (review[0] ?? thread);
  return next ? [{ ...next, next: true as const }, ...all.filter((jump) => jump !== next)] : all;
}

function groupCard(input: NormalCardInput, key: string, station?: NormalStation): NormalCard {
  const { live, wires } = input;
  const w = live.workspaces.find((x) => x.branch === key);
  const words = input.groupWords[key];
  if (!w || !words)
    return { title: key, state: { word: 'Gone', tone: 'idle' }, jumps: [], sections: [] };
  const { phase } = phaseOf(live, w);
  const working = phase === 'working' || phase === 'writing';
  const report = lastReport(w, input.thread);
  const sections: Section[] = [
    {
      kind: 'steps',
      label: 'Progress',
      steps: (['plan', 'work', 'review', 'merge'] as const).map((s) => {
        const said = words.stations[s];
        return {
          name: STATION_NAMES[s],
          state: said?.state ?? 'todo',
          ...(said?.fact ? { end: said.fact } : {}),
          shown: (station ?? words.acting) === s,
          pick: { kind: 'group', key, station: s },
        };
      }),
    },
  ];
  if (working) {
    sections.push({
      kind: 'said',
      label: 'This turn',
      lines: input.tools
        ? callLines(input.tools, {
            worktree: w.worktree.path,
            ...(words.live?.since ? { since: words.live.since } : {}),
          })
        : [],
      none: input.tools === null ? 'Reading its calls' : 'No call yet',
    });
  } else if (report) {
    const said = reportWords(report.text);
    sections.push({
      kind: 'said',
      label: phase === 'plan' ? 'Its plan' : 'What it said last',
      end: timeOfDay(report.at),
      lead: said.lead,
      ...(said.sections ? { more: said.sections } : {}),
      lines: [],
    });
  }
  sections.push(
    handOffs(
      wires.filter((x) => x.group?.branch === key),
      endNames(input.participants),
      false,
    ),
    {
      kind: 'facts',
      label: 'Agent',
      facts: agentFacts(w, { nucleus: 'Nucleus' }).map(({ name, value }) => ({ name, value })),
    },
  );
  return {
    title: words.title,
    branch: w.branch,
    state: { ...words.status, ...(words.live?.since ? { since: words.live.since } : {}) },
    jumps: groupJumps(w, words),
    sections,
  };
}

/** A row for each group in `keep`, which picks it. */
const groupRows = (input: NormalCardInput, keep: (key: string) => boolean): LiveRow<NormalPick>[] =>
  normalGroups(input.live)
    .filter((g) => keep(g.key))
    .map((g) => {
      const words = input.groupWords[g.key];
      return {
        tone: words?.status.tone ?? 'idle',
        words: words?.title ?? g.key,
        ...(words?.live?.since ? { since: words.live.since } : {}),
        pick: { kind: 'group', key: g.key },
      };
    });

function youCard(input: NormalCardInput): NormalCard {
  const waits = new Set(waitingForYou(input.live));
  const confirm = input.wires.find((w) => w.kind === 'confirm');
  const yours: LiveRow<NormalPick>[] = [
    ...(confirm
      ? [
          {
            tone: 'you' as const,
            words: 'Nucleus asks you to confirm a start',
            since: confirm.at,
            pick: { kind: 'participant' as const, name: 'nucleus' as const },
          },
        ]
      : []),
    ...groupRows(input, (key) => waits.has(key)),
  ];
  const work = groupRows(
    input,
    (key) => !waits.has(key) && input.groupWords[key]?.status.tone === 'run',
  );
  return {
    title: 'You',
    ...(waits.size ? {} : { state: { word: 'Nothing waits for you', tone: 'ok' as const } }),
    jumps: [],
    sections: [
      ...(yours.length ? [{ kind: 'rows' as const, label: 'Waits for you', rows: yours }] : []),
      // Merges among them: the toolbar's "1 agent at work" counts agents only.
      ...(work.length ? [{ kind: 'rows' as const, label: 'In progress', rows: work }] : []),
      handOffs(
        input.wires.filter((w) => w.from === 'you' || w.to === 'you'),
        endNames(input.participants),
      ),
    ],
  };
}

function participantCard(input: NormalCardInput, name: Exclude<NormalShared, 'you'>): NormalCard {
  const { live } = input;
  const touching = handOffs(
    input.wires.filter((w) => w.from === name || w.to === name),
    endNames(input.participants),
  );
  switch (name) {
    case 'nucleus': {
      const asks = input.wires.some((w) => w.kind === 'confirm');
      const state = live.nucleus?.conversation?.state;
      return {
        title: 'Nucleus',
        state: asks
          ? { word: 'Asks you to confirm a start', tone: 'you' }
          : state === 'working'
            ? { word: 'Working', tone: 'run' }
            : { word: state ? 'Waits for your next message' : 'Not started', tone: 'idle' },
        jumps: [
          {
            kind: 'page',
            label: 'Open Nucleus',
            href: '/nucleus',
            ...(asks ? { next: true as const } : {}),
          },
        ],
        sections: [touching],
      };
    }
    case 'merge-queue': {
      const drawn = new Set(normalGroups(live).map((g) => g.key));
      return queueCard<NormalPick>({
        merges: live.merges,
        ...(live.normal?.merges.keptFrom ? {} : { empty: 'No merge on record' }),
        pick: (key) => (drawn.has(key) ? { kind: 'group', key } : undefined),
        said: touching,
      });
    }
    case 'main': {
      const today = live.merges.filter(
        (m) => m.state === 'landed' && m.landed && Date.parse(m.landed) >= live.today,
      );
      return {
        title: live.merges.at(-1)?.into ?? 'main',
        ...(today.length
          ? {}
          : {
              state: {
                word: live.normal?.merges.keptFrom ? 'Nothing merged today' : 'No merge on record',
                tone: 'idle' as const,
              },
            }),
        jumps: [{ kind: 'page', label: 'Open Git', href: '/git' }],
        sections: [
          ...(today.length
            ? [
                {
                  kind: 'rows' as const,
                  label: 'Merged today',
                  rows: [...today].reverse().map((m) => ({
                    tone: 'ok' as const,
                    words: m.branch,
                    end: timeOfDay(m.landed!),
                  })),
                },
              ]
            : []),
          touching,
        ],
      };
    }
    case 'merger': {
      const resolving = live.merges.find((m) => m.state === 'resolving');
      const last = live.merges.findLast((m) => m.resolution);
      return {
        title: 'Merger',
        state: resolving
          ? { word: 'Resolving a conflict', tone: 'run', since: resolving.updated }
          : {
              word: last ? 'Resolved its last conflict' : 'No conflict yet',
              tone: last ? 'ok' : 'idle',
            },
        jumps: [],
        sections: [
          ...(last
            ? [
                {
                  kind: 'facts' as const,
                  label: 'Its last conflict',
                  facts: [
                    { name: 'Branch', value: last.branch },
                    ...(last.conflicts?.length
                      ? [{ name: 'In', value: listed(last.conflicts) }]
                      : []),
                  ],
                },
              ]
            : []),
          touching,
        ],
      };
    }
  }
}

/** The details of what is picked. */
export function normalCard(input: NormalCardInput): NormalCard {
  const { pick } = input;
  if (pick.kind === 'group') return groupCard(input, pick.key, pick.station);
  if (pick.kind === 'participant') return participantCard(input, pick.name);
  return youCard(input);
}

/** Which records a workspace's details read while they show: its thread, its calls while it works. */
export function normalCardReads(
  input: Pick<NormalCardInput, 'pick' | 'live'>,
): { branch: string; tools: boolean } | null {
  if (input.pick.kind !== 'group') return null;
  const key = input.pick.key;
  const w = input.live.workspaces.find((x) => x.branch === key);
  if (!w) return null;
  const { phase } = phaseOf(input.live, w);
  return { branch: key, tools: phase === 'working' || phase === 'writing' };
}
