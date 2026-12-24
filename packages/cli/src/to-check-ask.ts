// The tests a change's agent is asked for (V120, decisions 1304 and 1309): the places where Symbiote
// broke its code and no test failed, as a verdict holds them and as the agent reads them; and the
// reasons it gives, read back from its words (1310).
import type { AskedTest, CheckPlace } from '@symbiote/core';
import { fillPrompt } from './prompt-text.js';

/** A place as the agent was asked about it, with all that was broken there, run by a test or not. */
export interface AskedPlace extends AskedTest {
  tried: string[];
}

const triesOf = ({ tries }: CheckPlace) => tries.map((t) => `\`${t.code}\` ${t.said}`);

/** The code of a place that no test runs, where that is a part of its lines: so few breaks are not
 * the lines themselves. */
export const partsOf = ({ function: whole, file, tries }: CheckPlace) =>
  whole || file || tries.length > 3 || tries.some((t) => t.tests > 0)
    ? []
    : tries.map((t) => t.code);

export const askedTests = (places: readonly CheckPlace[]): AskedTest[] =>
  places.map((place) => ({
    id: place.id,
    path: place.path,
    line: place.from,
    ...(place.name === undefined ? {} : { name: place.name }),
    // Where no test runs any of it, that is what there is to say.
    breaks: place.tries.some((t) => t.tests > 0) ? triesOf(place) : [],
    ...(partsOf(place).length > 0 ? { code: partsOf(place) } : {}),
    ...(place.unit ? { unit: true as const } : {}),
    ...(place.silent ? { silent: true as const } : {}),
    ...(place.absent ? { absent: place.absent } : {}),
  }));

export const askedPlaces = (places: readonly CheckPlace[]): AskedPlace[] =>
  askedTests(places).map((test, index) => {
    const place = places[index];
    return { ...test, tried: place ? triesOf(place) : [] };
  });

/** Which of `asked` was about this place, or about a bigger one that a test holds in part since. */
export function askedBefore<T extends AskedTest & { tried?: string[] }>(
  place: CheckPlace,
  asked: readonly T[],
): T | undefined {
  const left = triesOf(place);
  return (
    asked.find((test) => test.id === place.id) ??
    asked.find(
      ({ path, name, breaks, tried = breaks }) =>
        path === place.path &&
        name === place.name &&
        left.length > 0 &&
        left.every((what) => tried.includes(what)),
    )
  );
}

/** A list's or a quote's mark, then what makes a name bold, code or a link. */
const LIST = /^\s*(?:(?:[-*+>•]|\d+[.)])\s+)*/;
const DRESSED = /^[`*_[]+/;
/** Behind the line's number: the rest of a span of lines, of a link or of bold; then the reason. */
const REASON = /^(?:[-–]\d+)?(?:[`*_]*\]\([^)]*\))?[`*_]*\s*[:—–-][`*_]*\s+(\S.*)$/;
/** A reason is a sentence, not a page. */
const LONGEST = 400;

/** The reasons in the agent's words, by place: each a line that starts with its path and line. */
export function reasonsIn(text: string, asked: readonly AskedTest[]): Map<string, string> {
  const reasons = new Map<string, string>();
  for (const raw of text.split('\n')) {
    const line = raw.replace(LIST, '').trimEnd();
    // A path may begin with a bracket or an underline of its own.
    for (const said of [line, line.replace(DRESSED, '')]) {
      const test = asked.find((t) => said.startsWith(`${t.path}:${t.line}`));
      const why = test && REASON.exec(said.slice(`${test.path}:${test.line}`.length))?.[1];
      if (!why) continue;
      // The whole line was code: its last mark stands alone.
      const whole = why.split('`').length % 2 === 0 ? why.replace(/`$/, '') : why;
      reasons.set(test.id, whole.length > LONGEST ? `${whole.slice(0, LONGEST)}…` : whole);
      break;
    }
  }
  return reasons;
}

/** The places file by file, a line each. */
export function askedList(tests: readonly AskedTest[]): string {
  return [...new Set(tests.map((test) => test.path))]
    .map((path) => {
      const here = tests.filter((test) => test.path === path);
      return [path, ...here.map(lineOf)].join('\n');
    })
    .join('\n\n');
}

/** How many of a kind are named, where there may be a great many. */
const NAMED = 3;
export const firstOf = (names: readonly string[]) =>
  names.length > NAMED
    ? `${names.slice(0, NAMED).join(', ')}, and ${names.length - NAMED} more`
    : names.join(', ');

/** How it is said that no test runs a place, or what of it. */
export function noTest({ unit, silent, code = [] }: Pick<AskedTest, 'unit' | 'silent' | 'code'>) {
  const what = code.map((c) => `\`${c}\``).join(', ') || 'it';
  return `no ${silent ? 'passing ' : ''}${unit ? 'unit test' : 'test'} runs ${what}`;
}

/** How it is said that its tests had no say, where some had none. */
export const notHeard = ({ absent }: Pick<AskedTest, 'absent'>) =>
  absent ? [`tests that use this file did not pass in Symbiote’s copy (${firstOf(absent)})`] : [];

function lineOf({ line, name, breaks, ...test }: AskedTest): string {
  const last = breaks.at(-1);
  const what =
    last === undefined
      ? noTest(test)
      : breaks.length === 1
        ? last
        : `${breaks.slice(0, -1).join(', ')}, and ${last}`;
  const said = [what, ...notHeard(test)].join('; ');
  return `- line ${line}${name === undefined ? '' : `, ${name}`}: ${said}`;
}

/** What the agent is told: `prompt` (`check.tests`) with the places in it. */
export const askText = (
  tests: readonly AskedTest[],
  { branch, head, prompt }: { branch: string; head: string; prompt: string },
): string => fillPrompt(prompt, { branch, at: head.slice(0, 7), places: askedList(tests) });
