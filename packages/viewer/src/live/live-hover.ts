// Live's hover card over a step, in Hive mode (V112d, decision 1176; V119): its sign and its name,
// what goes on or how it ended, and the commands of a check that runs, from what the parts carry: a
// hover reads nothing. Over a wire: `live-hand-offs.ts`. Pure.
import type { LiveStation, WorkspaceSummary } from '@symbiote/core';
import { landingOutcome, reviewWords } from '../workspaces/hive-rounds.js';
import { checkLines } from './live-card.js';
import type { LiveHoverCard, LiveSaid } from './live-spec.js';
import { modelWords, STATION_NAMES, type LiveGroupWords } from './live-words.js';

/** A step's hover card, from its group's workspace and words (none while it forms). */
export function stationHover(input: {
  workspace?: WorkspaceSummary;
  words?: LiveGroupWords;
  station: LiveStation;
  now: number;
}): LiveHoverCard {
  const { workspace, words, station, now } = input;
  const said = words?.stations[station];
  const state = said?.state ?? 'todo';
  const hive = workspace?.hive;
  const live = words?.acting === station ? words.live : undefined;
  const landing = station === 'land' ? hive?.landing : undefined;
  // How a landing did not end well says more than its step's word.
  const fact =
    landing?.outcome && landing.outcome !== 'landed'
      ? landingOutcome(landing, hive?.request)
      : said?.fact;
  const lines: LiveSaid[] = [];
  const report = workspace?.activity?.report;
  if (station === 'write' && !workspace?.activity?.doing && report)
    lines.push({ at: report.at, words: report.text, quote: true });
  if (station === 'check' && hive?.live?.kind === 'check')
    lines.push(...checkLines(hive, null, now).lines);
  if (station === 'request' && hive?.request) lines.push({ words: reviewWords(hive.request) });
  // A running check's lines say what runs; another step its card's foot, after what it is.
  const about =
    station === 'write' && live && workspace
      ? modelWords(workspace)
      : station === 'request'
        ? undefined
        : fact;
  const sub = live
    ? [about, lines.some((line) => line.mark) ? undefined : live.words].filter(Boolean).join('. ')
    : (fact ?? (state === 'done' ? 'Done' : 'To come'));
  return {
    head: STATION_NAMES[station],
    state,
    ...(live?.since && state === 'now' ? { since: live.since } : {}),
    sub,
    lines,
  };
}
