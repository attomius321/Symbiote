// Normal mode's Live: the details card's words (V117c, decision 1245, option A of three drawn over
// the real page): Hive's card in normal mode's words. A group's loop as rows, its plan or report (or,
// while its agent works, its turn's last calls), and its wires; You's card says what waits for you
// and who works; Nucleus, the merge queue, `main` and the merger's agent have theirs. Pure: the page
// reads the thread and the calls while the card shows, and passes them in.
import type {
  ActivityEntry,
  NormalShared,
  NormalStation,
  ThreadEntry,
  WorkspaceSummary,
} from '@symbiote/core';
import type { LiveGroupWords, LiveSaid, LiveStationState, LiveTone } from '../live/live-spec.js';
import { liveJumpHref } from '../workspaces/tab-address.js';
import { normalGroups, phaseOf, waitingForYou, type NormalLiveIn } from './normal-groups.js';
import type { NormalPick } from './normal-live-spec.js';
import { timeOfDay, wireLine, type NormalWireIn } from './normal-live-words.js';

/** A jump of the card: what it opens, and the key that opens it from the canvas. */
export interface NormalJump {
  kind: 'terminal' | 'review' | 'thread' | 'page';
  label: string;
  href: string;
  /** The key's hint on the button: `↵`, `r`, `o`. */
  key?: string;
}

export interface NormalCardRow {
  tone: LiveTone;
  words: string;
  /** A clock from here, at the row's end. */
  since?: string;
  end?: string;
  pick?: NormalPick;
}

export type NormalCardSection =
  | {
      kind: 'loop';
      label: string;
      rows: {
        station: NormalStation;
        name: string;
        state: LiveStationState;
        fact: string;
        since?: string;
        shown: boolean;
      }[];
    }
  | {
      kind: 'said';
      label: string;
      end?: string;
      lead?: string;
      words?: string;
      lines: LiveSaid[];
      none?: string;
    }
  | { kind: 'rows'; label: string; rows: NormalCardRow[]; none: string }
  | { kind: 'words'; label: string; words: string };

export interface NormalCard {
  head: { word: string; tone: LiveTone; more?: string; since?: string };
  title: string;
  /** Under the title; a branch first, in mono. */
  branch?: string;
  facts: string[];
  jumps: NormalJump[];
  sections: NormalCardSection[];
}

export interface NormalCardInput {
  pick: NormalPick;
  live: NormalLiveIn;
  groupWords: Readonly<Record<string, LiveGroupWords<NormalStation>>>;
  /** The wires drawn, aged by the page's clock. */
  wires: readonly NormalWireIn[];
  /** The picked group's thread, while its card shows; null until read. */
  thread: readonly ThreadEntry[] | null;
  /** The picked group's calls, while its agent works; null until read. */
  tools: readonly ActivityEntry[] | null;
}

const NAMES: Record<NormalStation, string> = {
  plan: 'Plan',
  work: 'Work',
  review: 'Review',
  merge: 'Merge',
};

/** How many of a turn's calls the card lists. */
export const CALLS = 7;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A Markdown line as plain words: its marks, code ticks and links dropped. */
const plain = (text: string) =>
  text
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * A plan or a report as the card says it: its first paragraph, and its sections' names (at most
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
      ? { sections: `${shown.join(' · ')}${more > 0 ? ` · ${plural(more, 'more section')}` : ''}` }
      : {}),
  };
}

/** A call's time as a duration: "9.1 s", "1:12". */
function duration(ms: number): string {
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The turn's last calls, the newest first: each its time, tool, subject and how long it took. */
export function turnCalls(tools: readonly ActivityEntry[], since?: string): LiveSaid[] {
  const ends = new Map(tools.filter((t) => t.phase === 'end').map((t) => [t.id, t]));
  return tools
    .filter((t) => t.phase === 'start' && (!since || t.at >= since))
    .slice(-CALLS)
    .reverse()
    .map((t) => {
      const end = ends.get(t.id);
      const ms = end ? Date.parse(end.at) - Date.parse(t.at) : null;
      return {
        at: timeOfDay(t.at),
        tool: t.tool,
        words: t.subject ?? '',
        end:
          ms === null
            ? { words: 'running', tone: 'run' as const }
            : { words: duration(ms), tone: end?.failed ? ('fail' as const) : ('idle' as const) },
      };
    });
}

/** The newest report in a thread; else the workspace's own newest. */
function lastReport(w: WorkspaceSummary, thread: readonly ThreadEntry[] | null) {
  const report = thread?.findLast((e) => e.kind === 'report');
  if (report && report.kind === 'report') return { at: report.at, text: report.text };
  return w.activity?.report;
}

function groupCard(input: NormalCardInput, key: string, station?: NormalStation): NormalCard {
  const { live, wires } = input;
  const w = live.workspaces.find((x) => x.branch === key);
  const words = input.groupWords[key];
  if (!w || !words) {
    return { head: { word: 'Gone', tone: 'idle' }, title: key, facts: [], jumps: [], sections: [] };
  }
  const { phase } = phaseOf(live, w);
  const report = lastReport(w, input.thread);
  const plan = phase === 'plan';
  const jumps: NormalJump[] = [
    { kind: 'terminal', label: 'Terminal', href: liveJumpHref(w.branch, 'terminal'), key: '↵' },
    ...(w.ahead > 0 && !w.merged
      ? [
          {
            kind: 'review' as const,
            label: 'Review',
            href: `/review/${encodeURIComponent(w.branch)}/`,
            key: 'r',
          },
        ]
      : []),
    {
      kind: 'thread',
      label: plan ? 'Its plan' : 'Thread',
      href: `/?branch=${encodeURIComponent(w.branch)}&thread&from=live`,
      key: 'o',
    },
  ];
  const loop: NormalCardSection = {
    kind: 'loop',
    label: 'Its loop',
    rows: (['plan', 'work', 'review', 'merge'] as const).map((s) => {
      const st = words.stations[s];
      return {
        station: s,
        name: NAMES[s],
        state: st?.state ?? 'todo',
        fact: st?.state === 'off' ? 'none: it did not plan first' : (st?.fact ?? ''),
        ...(st?.since ? { since: st.since } : {}),
        shown: (station ?? words.acting) === s,
      };
    }),
  };
  const sections: NormalCardSection[] = [loop];
  const working = phase === 'working' || phase === 'writing';
  if (working) {
    const calls = input.tools ? turnCalls(input.tools, words.live?.since) : [];
    sections.push({
      kind: 'said',
      label: 'Its turn',
      ...(w.activity?.tools ? { end: plural(w.activity.tools, 'call') } : {}),
      lines: calls,
      none: input.tools === null ? 'Reading its calls' : 'No call yet this turn',
    });
  } else if (report) {
    const said = reportWords(report.text);
    sections.push({
      kind: 'said',
      label: plan ? 'Its plan' : 'What it said last',
      end: timeOfDay(report.at),
      lead: said.lead,
      ...(said.sections
        ? { words: `${said.sections}. All of it: ${plan ? 'Its plan' : 'Thread'}, o.` }
        : {}),
      lines: [],
    });
  }
  const own = wires.filter((x) => x.group?.branch === key).reverse();
  sections.push({
    kind: 'said',
    label: 'On the wires',
    lines: own.map((x) => wireLine(x, false)),
    none: 'None now: no hand-off in the last two minutes',
  });
  const facts = words.sub.split(' · ');
  return {
    head: {
      word: words.status.word,
      tone: words.status.tone,
      ...(words.live?.since
        ? {
            more: words.status.tone === 'you' ? 'waits' : working ? 'its turn' : 'since',
            since: words.live.since,
          }
        : {}),
    },
    title: words.title,
    branch: w.branch,
    facts: [...facts, ...(w.planFirst ? ['plan first'] : [])],
    jumps,
    sections,
  };
}

/** Rows of the groups in `phases`, each picking its group. */
function groupRows(input: NormalCardInput, keep: (key: string) => boolean): NormalCardRow[] {
  return normalGroups(input.live)
    .filter((g) => keep(g.key))
    .map((g) => {
      const words = input.groupWords[g.key];
      return {
        tone: words?.status.tone ?? 'idle',
        words: `${words?.status.word ?? ''}: ${words?.title ?? g.key}`,
        ...(words?.live?.since ? { since: words.live.since } : {}),
        pick: { kind: 'group', key: g.key },
      };
    });
}

function youCard(input: NormalCardInput): NormalCard {
  const waits = new Set(waitingForYou(input.live));
  const working = (key: string) => {
    const tone = input.groupWords[key]?.status.tone;
    return !waits.has(key) && tone === 'run';
  };
  const confirm = input.wires.find((w) => w.kind === 'confirm');
  const waitRows = groupRows(input, (k) => waits.has(k));
  if (confirm) {
    waitRows.unshift({
      tone: 'you',
      words: 'Nucleus asks you to confirm a start',
      since: confirm.at,
      pick: { kind: 'participant', name: 'nucleus' },
    });
  }
  const mine = input.wires.filter((w) => w.from === 'you' || w.to === 'you').reverse();
  return {
    head: {
      word: waits.size ? 'Your turn' : 'Nothing waits',
      tone: waits.size ? 'you' : 'idle',
      more: waits.size
        ? `${waits.size} ${waits.size === 1 ? 'waits' : 'wait'} for you`
        : 'nothing waits for you',
    },
    title: 'You',
    facts: ['you start, answer and approve; the merge queue lands'],
    jumps: [],
    sections: [
      { kind: 'rows', label: 'Waits for you', rows: waitRows, none: 'Nothing' },
      { kind: 'rows', label: 'At work', rows: groupRows(input, working), none: 'No agent at work' },
      {
        kind: 'said',
        label: 'On the wires',
        lines: mine.map((w) => wireLine(w)),
        none: 'None now: no hand-off with you in the last two minutes',
      },
    ],
  };
}

function participantCard(input: NormalCardInput, name: Exclude<NormalShared, 'you'>): NormalCard {
  const { live } = input;
  const touching = input.wires.filter((w) => w.from === name || w.to === name).reverse();
  const wiresSection: NormalCardSection = {
    kind: 'said',
    label: 'On the wires',
    lines: touching.map((w) => wireLine(w)),
    none: 'None now',
  };
  const active = live.merges.filter((m) => !['landed', 'failed'].includes(m.state));
  const today = live.merges.filter(
    (m) => m.state === 'landed' && m.landed && Date.parse(m.landed) >= live.today,
  );
  const landedRows = (): NormalCardRow[] =>
    [...today].reverse().map((m) => ({
      tone: 'ok',
      words: m.branch,
      end: timeOfDay(m.landed!).slice(0, 5),
    }));
  switch (name) {
    case 'nucleus': {
      const state = live.nucleus?.conversation?.state;
      return {
        head: {
          word: state === 'working' ? 'In a turn' : state ? 'Waits' : 'Not started',
          tone: state === 'working' ? 'run' : 'idle',
        },
        title: 'Nucleus',
        facts: ['starts workspaces when you confirm'],
        jumps: [{ kind: 'page', label: 'Nucleus', href: '/nucleus' }],
        sections: [wiresSection],
      };
    }
    case 'merge-queue': {
      const kept = live.normal?.merges.keptFrom;
      const merging = active.find((m) => m.state !== 'queued');
      return {
        head: {
          word: active.length ? `${active.length} merging` : kept ? 'Empty' : 'Not kept',
          tone: active.length ? 'run' : 'idle',
        },
        title: 'Merge queue',
        facts: kept ? [`kept from ${timeOfDay(kept).slice(0, 5)}`] : ['not kept for this day'],
        jumps: merging
          ? [
              {
                kind: 'page',
                label: 'The merge',
                href: `/?merge=${encodeURIComponent(merging.branch)}`,
              },
            ]
          : [],
        sections: [
          {
            kind: 'rows',
            label: 'In the queue',
            rows: active.map((m) => {
              const drawn = normalGroups(live).some((g) => g.key === m.branch);
              return {
                tone: m.state === 'needs-you' || m.state === 'ready' ? 'you' : 'run',
                words: `${m.branch}: ${m.state}`,
                since: m.queued,
                ...(drawn ? { pick: { kind: 'group' as const, key: m.branch } } : {}),
              };
            }),
            none: 'Nothing queued',
          },
          wiresSection,
        ],
      };
    }
    case 'main':
      return {
        head: { word: `${today.length} landed today`, tone: today.length ? 'ok' : 'idle' },
        title: live.merges.at(-1)?.into ?? 'main',
        facts: ['the merge queue lands here'],
        jumps: [{ kind: 'page', label: 'Git', href: '/git' }],
        sections: [
          { kind: 'rows', label: 'Landed today', rows: landedRows(), none: 'None kept for today' },
          wiresSection,
        ],
      };
    case 'merger': {
      const resolved = [...live.merges].reverse().find((m) => m.resolution);
      return {
        head: { word: resolved ? 'Resolved' : 'Waits', tone: resolved ? 'ok' : 'idle' },
        title: "Merger's agent",
        facts: ['resolves a merge’s conflicts'],
        jumps: [],
        sections: [
          {
            kind: 'words',
            label: 'Last',
            words: resolved
              ? `${resolved.branch}: ${resolved.conflicts?.join(', ') ?? 'its conflicts'}`
              : 'No conflict kept',
          },
          wiresSection,
        ],
      };
    }
  }
}

/** The card for what is picked. */
export function normalCard(input: NormalCardInput): NormalCard {
  const { pick } = input;
  if (pick.kind === 'group') return groupCard(input, pick.key, pick.station);
  if (pick.kind === 'participant') return participantCard(input, pick.name);
  return youCard(input);
}

/** Which records a group's card reads while it shows: its thread, and its calls while it works. */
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
