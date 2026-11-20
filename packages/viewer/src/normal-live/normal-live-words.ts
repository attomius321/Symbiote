// Normal mode's Live (V117c): each wire's words, tone and icon — the part carries none (decision
// 1230) — and the hover card's words over a station or a wire (Hive's 1176 for this mode). Violet is
// the person's turn, amber the agent's or the queue's, green done. Pure.
import type { MergeEntry, NormalEnd, NormalStation, NormalWire } from '@symbiote/core';
import type {
  LiveGroupWords,
  LiveHoverCard,
  LiveSaid,
  LiveStationState,
  LiveTone,
  LiveWireIn,
} from '../live/live-spec.js';
import { startedAt } from './normal-groups.js';

/** A wire as the engine draws it. */
export type NormalWireIn = LiveWireIn<NormalEnd>;

type Icon = LiveWireIn['icon'];

/** Each kind's tone, icon and words; a kind whose words depend on the merge takes it. */
const KINDS: Record<
  NormalWire['kind'],
  { tone: LiveTone; icon: Icon; words: (wire: NormalWire, merge?: MergeEntry) => string }
> = {
  started: { tone: 'run', icon: 'start', words: () => 'started it' },
  said: { tone: 'you', icon: 'send', words: () => 'you said' },
  ok: { tone: 'you', icon: 'answered', words: () => 'your OK' },
  approve: { tone: 'ok', icon: 'review', words: () => 'approved' },
  'request-changes': { tone: 'you', icon: 'review', words: () => 'changes asked' },
  comment: { tone: 'you', icon: 'review', words: () => 'a comment' },
  resolved: { tone: 'ok', icon: 'merge', words: () => 'conflict resolved' },
  landed: { tone: 'ok', icon: 'merge', words: (_, m) => `landed in ${m?.into ?? 'main'}` },
  confirm: { tone: 'you', icon: 'question', words: () => 'confirm a start' },
  plan: { tone: 'you', icon: 'plan', words: () => 'plan ready' },
  question: { tone: 'you', icon: 'question', words: () => 'a question' },
  permission: { tone: 'you', icon: 'permission', words: () => 'a permission' },
  report: { tone: 'you', icon: 'review', words: () => 'to review' },
  queued: {
    tone: 'run',
    icon: 'queued',
    words: (w) => (w.place === 2 ? 'queued 2nd' : w.place ? `queued ${w.place}th` : 'queued'),
  },
  merging: { tone: 'run', icon: 'merge', words: () => 'merging' },
  resolving: { tone: 'run', icon: 'merge', words: () => 'resolving' },
  checking: {
    tone: 'run',
    icon: 'check',
    words: (_, m) => m?.check?.commands[m.check.steps?.length ?? 0] ?? 'checking',
  },
  landing: { tone: 'run', icon: 'merge', words: () => 'merging' },
  conflict: { tone: 'info', icon: 'held', words: () => 'a conflict' },
  'needs-you': { tone: 'you', icon: 'held', words: () => 'needs you' },
  ready: { tone: 'you', icon: 'merge', words: () => 'ready to land' },
};

/** A wire with its words, as the engine draws it. */
export function wireIn(wire: NormalWire, merges: readonly MergeEntry[]): NormalWireIn {
  const kind = KINDS[wire.kind];
  const merge = wire.group ? merges.findLast((m) => m.branch === wire.group) : undefined;
  return {
    id: wire.id,
    kind: wire.kind,
    ...(wire.group ? { group: { branch: wire.group } } : {}),
    from: wire.from,
    to: wire.to,
    tone: kind.tone,
    icon: kind.icon,
    words: kind.words(wire, merge),
    at: wire.at,
    ...(wire.holds ? { holds: true as const } : {}),
  };
}

const END_NAMES: Record<NormalEnd, string> = {
  plan: 'Plan',
  work: 'Work',
  review: 'Review',
  merge: 'Merge',
  nucleus: 'Nucleus',
  you: 'You',
  'merge-queue': 'Merge queue',
  merger: "Merger's agent",
  main: 'main',
};

/** A time of day with its seconds, the browser's own clock: "09:40:33". */
export function timeOfDay(at: string): string {
  const d = new Date(at);
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

/** A wire as a said line: its time, icon, words and ends ("Plan → You"). */
export function wireLine(wire: NormalWireIn, group = true): LiveSaid {
  return {
    at: timeOfDay(wire.at),
    icon: wire.icon,
    tone: wire.tone,
    words: wire.words,
    ends: `${END_NAMES[wire.from]} → ${END_NAMES[wire.to]}`,
    ...(group && wire.group?.branch ? { group: wire.group.branch } : {}),
  };
}

const STATE_TONES: Record<LiveStationState, LiveTone> = {
  todo: 'idle',
  done: 'ok',
  now: 'run',
  you: 'you',
  bad: 'fail',
  info: 'info',
  off: 'idle',
};

const STATION_HEADS: Record<NormalStation, string> = {
  plan: 'Plan',
  work: 'Work',
  review: 'Review',
  merge: 'Merge',
};

/** A station's hover card: its state's fact, and the group's line when the station acts. */
export function stationHover(input: {
  words?: LiveGroupWords<NormalStation>;
  station: NormalStation;
  created?: string;
}): LiveHoverCard<NormalStation> {
  const { words, station } = input;
  const said = words?.stations[station];
  const acting = words?.acting === station && words.live;
  const lines: LiveSaid[] = [];
  if (acting) lines.push({ words: `${words.live!.who}: ${words.live!.words}` });
  else if (said?.state === 'off') lines.push({ words: 'It did not plan first.' });
  else if (said?.fact) lines.push({ words: said.fact });
  return {
    head: `${STATION_HEADS[station]}${said?.fact && acting ? ` · ${said.fact}` : ''}`,
    station,
    tone: STATE_TONES[said?.state ?? 'todo'],
    ...(acting && words.live?.since ? { since: words.live.since } : {}),
    ...(station === 'plan' && input.created ? { sub: `started ${startedAt(input.created)}` } : {}),
    lines,
  };
}

/** A route's hover card: every wire it carries, the newest first. */
export function routeHover(
  wireIds: readonly string[],
  wires: readonly NormalWireIn[],
): LiveHoverCard<NormalStation> | null {
  const carried = wires.filter((w) => wireIds.includes(w.id)).reverse();
  const newest = carried[0];
  if (!newest) return null;
  return {
    head: `${END_NAMES[newest.from]} → ${END_NAMES[newest.to]}`,
    icon: newest.icon,
    tone: newest.tone,
    ...(newest.holds ? { since: newest.at } : {}),
    ...(newest.group?.branch ? { sub: newest.group.branch } : {}),
    lines: carried.map((w) => wireLine(w, false)),
  };
}
