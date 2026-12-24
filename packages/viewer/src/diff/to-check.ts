// To Check (V120): what of a change's check the person looks at, one item at a time, and their
// answers. An answer is a mark of the review, `place:<id>` (decision 1305): right while the code
// round the place is the same; a test asked for, or a comment sent, for this version only. Pure:
// `test/to-check.test.ts`.
import type { CheckPlace, ReviewFile, TestPlace, ToCheckResult } from '@symbiote/core';
import { plural } from '../ui/plural.js';
import type { Anchor, Draft } from './comments.js';
import type { DiffRow } from './detail.js';
import { foldRows, type Fold } from './file-diff.js';
import { PLACE_MARK, type Marks } from './review.js';

export type CheckAnswer =
  /** The person read it: it is right. */
  | 'right'
  /** The agent adds a test there. */
  | 'test'
  /** A comment of theirs is on it. */
  | 'said';

export type CheckItem =
  | { kind: 'place'; key: string; place: CheckPlace }
  /** What older tests expect now that they did not before. */
  | { kind: 'older'; key: 'older' }
  /** The change's new tests: to read, no answer asked. */
  | { kind: 'new'; key: 'new' };

/** The page behind the last item: nothing is left. */
export const CHECK_END = 'end';

/** More places than one reads in one go (decision 1306): the list names files. */
export const MANY_PLACES = 15;

export function checkItems({ places, expectations, tests }: ToCheckResult): CheckItem[] {
  return [
    ...places.map((place) => ({
      kind: 'place' as const,
      key: `${PLACE_MARK}${place.id}`,
      place,
    })),
    ...(expectations.length > 0 ? [{ kind: 'older' as const, key: 'older' as const }] : []),
    ...(tests.length > 0 ? [{ kind: 'new' as const, key: 'new' as const }] : []),
  ];
}

export const itemAt = (items: readonly CheckItem[], key: string): CheckItem | undefined =>
  items.find((item) => item.key === key);

type Answers = ReadonlyMap<string, CheckAnswer>;

/** The items that wait for the person's answer. */
export const waiting = (items: readonly CheckItem[], answers: Answers): CheckItem[] =>
  items.filter((item) => item.kind !== 'new' && !answers.has(item.key));

/** The next that waits: after the one just answered, else from the top; the end when none does. */
export function nextToCheck(
  items: readonly CheckItem[],
  answers: Answers,
  after: string | null,
): string {
  const left = waiting(items, answers);
  const at = items.findIndex((item) => item.key === after);
  return (left.find((item) => items.indexOf(item) > at) ?? left[0])?.key ?? CHECK_END;
}

/** The item `by` steps away, answered or not; null when there is none that way. */
export function stepItem(items: readonly CheckItem[], at: string, by: 1 | -1): string | null {
  if (at === CHECK_END) return by === -1 ? (items.at(-1)?.key ?? null) : null;
  return items[items.findIndex((item) => item.key === at) + by]?.key ?? null;
}

/* ---- the answers ---- */

/** What older tests expect has one answer: under a name that is no place's id. */
const markKey = (key: string) => (key === 'older' ? `${PLACE_MARK}older` : key);

/** The mark that says `answer` of an item, as it holds for this check; `asked`: a test asked for
 * in a review that was sent. */
function markOf(result: ToCheckResult, key: string, answer: CheckAnswer | 'asked'): string {
  if (answer !== 'right') return `${answer}:${result.head}`;
  const place = result.places.find(({ id }) => `${PLACE_MARK}${id}` === key);
  return `right:${place?.hash ?? result.expected}`;
}

/** What an item's mark says of it now: an older version's answers say nothing. */
function marked(result: ToCheckResult, marks: Marks, key: string): CheckAnswer | undefined {
  const mark = marks[markKey(key)];
  const answers = ['right', 'test', 'asked', 'said'] as const;
  const answer = answers.find((one) => markOf(result, key, one) === mark);
  return answer === 'asked' ? 'test' : answer;
}

/** Each item's answer: its mark's, else a comment's on it. */
export function answersOf(
  result: ToCheckResult,
  marks: Marks,
  drafts: readonly Draft[],
): Map<string, CheckAnswer> {
  const answers = new Map<string, CheckAnswer>();
  for (const item of checkItems(result)) {
    if (item.kind === 'new') continue;
    const said = commentsOn(item, result, drafts).length > 0 ? 'said' : undefined;
    const answer = marked(result, marks, item.key) ?? said;
    if (answer) answers.set(item.key, answer);
  }
  return answers;
}

/** The marks with `answer` to an item, or without it when it was that already. */
export function toggleAnswer(
  result: ToCheckResult,
  marks: Marks,
  key: string,
  answer: CheckAnswer,
): Marks {
  if (marked(result, marks, key) !== answer) return withAnswers(result, marks, [key], answer);
  const next: Record<string, string> = { ...marks };
  delete next[markKey(key)];
  return next;
}

/** The marks with one answer to each of the items. */
export const withAnswers = (
  result: ToCheckResult,
  marks: Marks,
  keys: readonly string[],
  answer: CheckAnswer | 'asked',
): Marks => ({
  ...marks,
  ...Object.fromEntries(keys.map((key) => [markKey(key), markOf(result, key, answer)])),
});

/** The places, by id, where the person asks for a test that no review sent yet. */
export const testsToAsk = (result: ToCheckResult, marks: Marks): string[] =>
  result.places
    .map(({ id }) => id)
    .filter((id) => {
      const key = `${PLACE_MARK}${id}`;
      return marks[key] === markOf(result, key, 'test');
    });

/** The marks once the review is sent: its comments are drafts no more, what they are on stays
 * answered; the tests it asked for, by their places, are not asked for again. */
export function sentMarks(
  result: ToCheckResult,
  marks: Marks,
  { drafts, tests }: { drafts: readonly Draft[]; tests: readonly string[] },
): Marks {
  const said = [...answersOf(result, marks, drafts)].filter(([, answer]) => answer === 'said');
  if (said.length + tests.length === 0) return marks;
  const spoken = withAnswers(
    result,
    marks,
    said.map(([key]) => key),
    'said',
  );
  const asked = tests.map((id) => `${PLACE_MARK}${id}`);
  return withAnswers(result, spoken, asked, 'asked');
}

/* ---- the comments ---- */

/** The person's comments on an item: on a place's lines, on a test that expects something else. */
export function commentsOn(
  item: CheckItem,
  { expectations }: ToCheckResult,
  drafts: readonly Draft[],
): Draft[] {
  if (item.kind === 'new') return [];
  const isOn = ({ path, line }: Anchor) =>
    item.kind === 'place'
      ? path === item.place.path && line >= item.place.from && line <= item.place.to
      : expectations.some((e) => e.tests.some((t) => t.path === path && t.line === line));
  return drafts.filter(({ anchor }) => anchor?.side === 'head' && isOn(anchor));
}

/** Where a comment on an item goes: the first line broken, the first test that expects otherwise. */
export function commentAnchor(
  item: CheckItem,
  { expectations }: ToCheckResult,
  files: readonly ReviewFile[],
): Anchor | null {
  const at: Pick<TestPlace, 'path' | 'line'> | undefined =
    item.kind === 'place'
      ? { path: item.place.path, line: firstBroken(item.place) }
      : item.kind === 'older'
        ? expectations[0]?.tests[0]
        : undefined;
  if (!at) return null;
  const before = files.find((file) => file.path === at.path)?.previousPath;
  return { side: 'head', path: at.path, otherPath: before ?? at.path, line: at.line };
}

/* ---- a place, in words and in code ---- */

export const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** Files by their names, and one that shares its name with another by its folder too. */
export function fileNames(paths: readonly string[]): string[] {
  const names = paths.map(fileName);
  const isShared = (name: string) => names.indexOf(name) !== names.lastIndexOf(name);
  return paths.map((path) =>
    isShared(fileName(path)) ? path.split('/').slice(-2).join('/') : fileName(path),
  );
}

/** The first line Symbiote broke there. */
export const firstBroken = ({ marks, from }: CheckPlace): number => marks[0]?.line ?? from;

/** Its lines, for a list: "15", "12–15". */
export const linesOf = ({ from, to }: CheckPlace): string =>
  from === to ? String(from) : `${from}–${to}`;

/** What it is, and where: code outside a function has its file's name. */
export function itemPlace(
  place: CheckPlace,
  places: readonly CheckPlace[],
): { name: string; where: string } {
  const { path, name, from, to, file, lines } = place;
  const inFile = byFile(places).find((f) => f.path === path)?.name ?? fileName(path);
  const at = file
    ? plural(lines, 'changed line')
    : from === to
      ? `line ${from}`
      : `lines ${from} to ${to}`;
  return name === undefined ? { name: inFile, where: at } : { name, where: `${inFile}, ${at}` };
}

/** Whether tests ran on what Symbiote broke at a place. */
const isTried = ({ tries }: CheckPlace) => tries.some((t) => t.tests > 0);

/** What Symbiote did at a place, and what came of it. */
export function heading(place: CheckPlace): string {
  if (isTried(place)) return 'Symbiote broke the marked code on purpose. No test failed.';
  const test = `${place.silent ? 'passing ' : ''}${place.unit ? 'unit test' : 'test'}`;
  const code = place.file ? 'this file' : place.function ? 'this function' : 'the marked code';
  return `No ${test} runs ${code}.`;
}

/** How many test files are named at a place: the terminal's `--json` has them all. */
const NAMED = 3;

/** The test files that use a place's file and had no say: one of those may well notice. */
export function absentWords(place: CheckPlace): string | undefined {
  const names = fileNames(place.absent ?? []);
  if (names.length === 0) return undefined;
  const more = names.length - NAMED;
  const some = `${names.slice(0, NAMED).join(', ')}${more > 0 ? `, and ${more} more` : ''}`;
  return `Tests that use this file did not pass in Symbiote’s copy: ${some}.`;
}

/** The places file by file, in their order. */
export function byFile(
  places: readonly CheckPlace[],
): { path: string; name: string; places: CheckPlace[] }[] {
  const paths = [...new Set(places.map((place) => place.path))];
  const names = fileNames(paths);
  return paths.map((path, i) => ({
    path,
    name: names[i] ?? path,
    places: places.filter((place) => place.path === path),
  }));
}

/** The changed lines at the places not answered yet. */
export const linesToCheck = ({ places }: ToCheckResult, answers: Answers): number =>
  places
    .filter(({ id }) => !answers.has(`${PLACE_MARK}${id}`))
    .reduce((sum, place) => sum + place.lines, 0);

/** The rows of a file's diff between two of its lines, with what was taken out there. */
export function rowsRound(
  rows: readonly DiffRow[],
  [from, to]: readonly [number, number],
): DiffRow[] {
  const inside = ({ head }: DiffRow) => head !== undefined && head >= from && head <= to;
  let start = rows.findIndex(inside);
  if (start < 0) return [];
  // Git has what a line replaced over it.
  if (rows[start]?.type === 'add') while (rows[start - 1]?.type === 'del') start--;
  return rows.slice(start, rows.findLastIndex(inside) + 1);
}

/** A place shows this many lines and no more, but where it is a whole function or file. */
const SHORT = 27;

/** A place's rows to draw: all of them; of a whole file and of a long function, its changes. */
export function placeRows({ around, file }: CheckPlace, rows: readonly DiffRow[]): Fold[] {
  const near = rowsRound(rows, around);
  const folded = file ?? around[1] - around[0] >= SHORT;
  return foldRows(near, new Set(), folded ? undefined : near.length);
}

/** The broken code of a file: by line, its columns from 0, each once. */
export function marksOn(
  places: readonly CheckPlace[],
  path: string,
): Map<number, [number, number][]> {
  const found = new Map<number, [number, number][]>();
  const marks = places.filter((place) => place.path === path).flatMap((place) => place.marks);
  for (const { line, from, to } of marks.sort((a, b) => a.from - b.from)) {
    const spans = found.get(line) ?? [];
    const last = spans.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else spans.push([from, to]);
    found.set(line, spans);
  }
  return found;
}
