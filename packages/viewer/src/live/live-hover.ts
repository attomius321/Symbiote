// Live's hover card (V112d, decision 1176). Over a station: its last output from what the parts
// carry, so a hover reads nothing — the check's commands and their times, what the reviewer runs,
// what the writer runs or last reported, the landing's and the request's state. Over a chip or a
// wire: every wire its route carries, newest first, with their ends — the words a chip folded to
// its icon, or moved along its row away from its wire, cannot say. Pure.
import type { HiveIcon, LiveStation, LiveWire, WorkspaceSummary } from '@symbiote/core';
import { activityText } from '../workspaces/workspace-next.js';
import { requestName, requestState, reviewWords } from '../workspaces/hive-rounds.js';
import { plural } from '../ui/plural.js';
import { AGENT_NAMES } from '../workspaces/workspaces.js';
import { liveWords } from '../workspaces/hive-live.js';
import {
  checkLines,
  endName,
  landLines,
  timeOfDay,
  wireLine,
  WIRE_TONES,
  type LiveSaid,
} from './live-card.js';
import type { LiveRoute } from './live-layout.js';
import {
  modelWords,
  type LiveGroupWords,
  type LiveStationState,
  type LiveTone,
} from './live-words.js';

/** What the pointer is over: a group's station, or a route (its chip or its wire). */
export type LiveHover =
  { kind: 'station'; key: string; station: LiveStation } | { kind: 'route'; key: string };

export interface LiveHoverCard {
  head: string;
  /** A station's icon; a route's newest wire's. */
  station?: LiveStation;
  icon?: HiveIcon;
  tone: LiveTone;
  /** What runs counts its clock from here. */
  since?: string;
  sub?: string;
  lines: LiveSaid[];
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
const RUNNING = { words: 'running', tone: 'run' } as const;
const short = (sha: string) => sha.slice(0, 7);

/** How a review ended, from the part's verdict and its kept findings. */
function reviewEnded(verdict: string, kept: number): string {
  if (verdict === 'approved') return 'Passed: no defect proven';
  if (verdict === 'changes') return `${plural(kept, 'defect')} proven`;
  return verdict === 'failed' ? 'No answer' : 'Not run';
}

/** A station's hover card, from its group's workspace and words (none while it forms). */
export function stationHover(input: {
  workspace?: WorkspaceSummary;
  words?: LiveGroupWords;
  station: LiveStation;
  now: number;
}): LiveHoverCard {
  const { workspace, words, station, now } = input;
  const said = words?.stations[station];
  const tone = STATE_TONES[said?.state ?? 'todo'];
  const hive = workspace?.hive;
  if (!workspace || !hive) {
    // A forming group: the issue queue says why it waits.
    return {
      head: station.charAt(0).toUpperCase() + station.slice(1),
      station,
      tone,
      lines: words?.live ? [{ words: words.live.words }] : [],
    };
  }
  switch (station) {
    case 'write': {
      const activity = workspace.activity;
      const doing = activity?.doing;
      const lines: LiveSaid[] = doing
        ? [{ words: 'thinking' in doing ? 'Thinking' : activityText(doing), end: RUNNING }]
        : activity?.asks
          ? [{ words: `Asks: ${activity.asks.tool}`, end: { words: 'waiting', tone: 'you' } }]
          : activity?.report
            ? [{ at: timeOfDay(activity.report.at), words: activity.report.text, quote: true }]
            : [];
      const model = modelWords(workspace);
      return {
        head: `Writer · ${workspace.agent.kind ? AGENT_NAMES[workspace.agent.kind] : 'its agent'}`,
        station,
        tone,
        ...(model ? { sub: model } : {}),
        ...(doing && activity?.since ? { since: activity.since } : {}),
        lines,
      };
    }
    case 'check': {
      const { lines, end } = checkLines(hive, null, now);
      return {
        head: `Check${end ? ` · ${end}` : ''}`,
        station,
        tone,
        ...(hive.live?.kind === 'check' ? { since: hive.live.started } : {}),
        lines,
      };
    }
    case 'review': {
      const running = hive.live?.kind === 'review' ? liveWords(hive, now) : null;
      const review = hive.review;
      const lines: LiveSaid[] = running
        ? [{ words: running.detail ?? 'The reviewer reads the change', end: RUNNING }]
        : review
          ? [{ words: reviewEnded(review.verdict, review.kept) }]
          : [];
      return {
        head: `Reviewer · round ${hive.round}`,
        station,
        tone,
        ...(hive.live?.kind === 'review' ? { since: hive.live.started } : {}),
        ...(review && !running ? { sub: `on ${short(review.at)}` } : {}),
        lines,
      };
    }
    case 'land':
      return {
        head: `Land · ${hive.landing?.into ?? workspace.from ?? 'main'}`,
        station,
        tone,
        lines: landLines(hive, null).slice(-1),
      };
    case 'request': {
      const request = hive.request;
      return {
        head: request ? requestName(request) : 'Request',
        station,
        tone,
        lines: request
          ? [{ words: requestState(request).text }, { words: reviewWords(request) }]
          : [],
      };
    }
  }
}

/** A route's hover card: its two ends, its group, its wires newest first. */
export function routeHover(
  route: Pick<LiveRoute, 'kind' | 'group' | 'station' | 'ends' | 'wires'>,
  wires: readonly LiveWire[],
): LiveHoverCard {
  const ids = new Set(route.wires);
  const its = wires.filter((w) => ids.has(w.id)).sort((a, b) => b.at.localeCompare(a.at));
  const newest = its[0];
  const [a, b] = route.ends;
  const name = (end: (typeof route.ends)[number]) => (end === 'group' ? 'its group' : endName(end));
  return {
    head: `${name(a)} — ${name(b)}`,
    ...(route.group !== undefined ? { sub: route.group } : {}),
    ...(newest ? { icon: newest.icon } : {}),
    tone: newest ? WIRE_TONES[newest.tone] : 'idle',
    lines: its.map((w) => wireLine(w, false)),
  };
}
