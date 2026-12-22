// The hand-offs in words (V112d, decision 1176; both modes' since V119), as the details list them
// and the hover card says them over a wire: when, what was said, who to whom and about which group.
// The ends' names are the mode's. Pure.
import type { LiveHoverCard, LiveSaid, LiveSection, LiveWireIn } from './live-spec.js';

/** What each end is called in a sentence: "Plan", "the merge queue". */
export type EndNames<E extends string> = Readonly<Record<E, string>>;

/** Who hands it over: "Plan to You", "The merge queue to main". */
const endsOf = <E extends string>(wire: LiveWireIn<E>, names: EndNames<E>) => {
  const ends = `${names[wire.from]} to ${names[wire.to]}`;
  return names[wire.from].startsWith('the ') ? `T${ends.slice(1)}` : ends;
};

/** What it is about: a branch, or an issue with none yet. */
const aboutOf = ({ group }: Pick<LiveWireIn, 'group'>) =>
  group?.branch ?? (group?.issue !== undefined ? `#${group.issue}` : undefined);

/** A hand-off as a line: its time, its icon and its words; under them its ends, and its group. */
export function wireLine<E extends string>(
  wire: LiveWireIn<E>,
  names: EndNames<E>,
  group = true,
): LiveSaid {
  const of = group ? aboutOf(wire) : undefined;
  const ends = endsOf(wire, names);
  return {
    at: wire.at,
    icon: wire.icon,
    words: wire.words,
    about: of ? `${ends}, ${of}` : ends,
  };
}

const newestFirst = <W extends { at: string }>(wires: readonly W[]) =>
  wires
    .map((wire, i) => ({ wire, i }))
    .sort((a, b) => b.wire.at.localeCompare(a.wire.at) || b.i - a.i)
    .map(({ wire }) => wire);

/** The details' hand-offs, the newest first; `group`: they are of more than one. */
export const handOffs = <E extends string>(
  wires: readonly LiveWireIn<E>[],
  names: EndNames<E>,
  group = true,
): LiveSection<never> => ({
  kind: 'said',
  label: 'Hand-offs',
  lines: newestFirst(wires).map((wire) => wireLine(wire, names, group)),
  none: 'None in the last minute',
});

/** The hover card over a route: what it carries, the newest first; null when nothing. */
export function routeHover<E extends string>(
  ids: readonly string[],
  wires: readonly LiveWireIn<E>[],
  names: EndNames<E>,
): LiveHoverCard | null {
  const carried = newestFirst(wires.filter((w) => ids.includes(w.id)));
  const newest = carried[0];
  if (!newest) return null;
  const head = endsOf(newest, names);
  const about = aboutOf(newest);
  return {
    head,
    ...(newest.holds ? { since: newest.at } : {}),
    ...(about ? { sub: about } : {}),
    // Its ends where they are not the head's: a route carries both ways.
    lines: carried.map((wire) => {
      const { about: ends, ...line } = wireLine(wire, names, false);
      return ends && ends !== head ? { ...line, about: ends } : line;
    }),
  };
}
