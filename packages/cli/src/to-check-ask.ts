// The tests a change's agent is asked for (V120, decisions 1304 and 1309): the places where Symbiote
// broke its code and no test failed, as a verdict holds them and as the agent reads them; and the
// reasons it gives, read back from its words (1310).
import type { AskedTest, CheckPlace, TestRun } from '@symbiote/core';
import { fillPrompt } from './prompt-text.js';

/** A place as the agent was asked about it, with all that was broken there, run by a test or not. */
export interface AskedPlace extends AskedTest {
  tried: string[];
}

const triesOf = ({ tries }: CheckPlace) => tries.map((t) => `\`${t.code}\` ${t.said}`);

export const askedTests = (places: readonly CheckPlace[]): AskedTest[] =>
  places.map((place) => ({
    id: place.id,
    path: place.path,
    line: place.from,
    ...(place.name === undefined ? {} : { name: place.name }),
    // Where no test runs any of it, that is what there is to say.
    breaks: place.tries.some((t) => t.tests > 0) ? triesOf(place) : [],
    ...(place.unit ? { unit: true as const } : {}),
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

/** How it is said that no test runs a place. */
export const noTest = (unit?: true) => `no ${unit ? 'unit test' : 'test'} runs it`;

function lineOf({ line, name, breaks, unit }: AskedTest): string {
  const last = breaks.at(-1);
  const what =
    last === undefined
      ? noTest(unit)
      : breaks.length === 1
        ? last
        : `${breaks.slice(0, -1).join(', ')}, and ${last}`;
  return `- line ${line}${name === undefined ? '' : `, ${name}`}: ${what}`;
}

/** The tests that did not run, as the agent reads them: one of those may hold a place already. */
function notRun({ unloaded = [], why }: TestRun): string[] {
  const lines = unloaded.map((file) => `${file.path}: ${file.why.split('\n')[0] ?? ''}`);
  if (why !== undefined) lines.push(why.split('\n').slice(0, 2).join(' '));
  if (lines.length === 0) return [];
  const some = 'Not all unit tests ran, and one of these may hold some of it:';
  return [[some, ...lines.map((line) => `- ${line}`)].join('\n')];
}

/** What the agent is told: `prompt` (`check.tests`) with the places in it, and what tests did not
 * run. */
export const askText = (
  tests: readonly AskedTest[],
  { branch, head, prompt, unit }: { branch: string; head: string; prompt: string; unit?: TestRun },
): string =>
  fillPrompt(prompt, {
    branch,
    at: head.slice(0, 7),
    places: [askedList(tests), ...(unit ? notRun(unit) : [])].join('\n\n'),
  });
