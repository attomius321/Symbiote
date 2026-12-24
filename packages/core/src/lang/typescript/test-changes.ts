// What a change does to the tests that were there (V120, decision 1307): those taken out or switched
// off, and what older ones expect now that they did not before. Read from the code of both sides.
import type { ChangedExpectation, ChangedHelper, TestPlace } from '../../to-check.js';
import { isSame, joined, spaced, textWords, type Word } from './code-words.js';
import {
  isSnapshot,
  snapshotCases,
  stemOf,
  TABLE,
  testsIn,
  type Expectation,
  type TestCase,
} from './test-cases.js';

/** A test file, or a file of snapshots. */
export interface TestSource {
  path: string;
  text: string;
  /** Its path before, where it was renamed. */
  from?: string;
}

export interface TestChanges {
  /** With the test's last line: a runner may say another line of its first call. */
  fresh: (TestPlace & { end: number })[];
  removed: TestPlace[];
  off: TestPlace[];
  /** Tests and blocks that have `only` now: the others do not run. */
  only: TestPlace[];
  /** Older tests that do something else now, and expect the same. */
  steps: TestPlace[];
  /** What tests share that is another one now, and says nothing of what they expect. */
  helpers: ChangedHelper[];
  expectations: ChangedExpectation[];
  /** Older tests whose file has no test's name any more: a runner that goes by names has lost them. */
  renamed: TestPlace[];
}

/** What a change does to tests: `base` and `head` are its test files on each side; `moved`: where a
 * file of the head was, the code's own too. */
export function compareTests(
  base: readonly TestSource[],
  head: readonly TestSource[],
  moved: ReadonlyMap<string, string> = new Map(),
): TestChanges {
  const isData = ({ path }: TestSource) => isSnapshot(path);
  const stems = new Map([...moved].map(([to, from]) => [stemOf(to), stemOf(from)]));
  const [was, now] = [readAll(base), readAll(head, stems)];
  const tests = pairsOf(was.tests.map(alone), now.tests, [
    (old, test, from) => old.path === from && old.name === test.name,
    (old, test) => old.name === test.name,
    (old, test) => old.words.length > 0 && isAsBefore(old, test),
    (old, test, from) => old.path === from && alike(old.words, test.words) >= 0.6,
  ]);
  const shared = pairsOf(was.shared.map(alone), now.shared, [
    (old, part, from) => old.path === from && old.name === part.name && isAsBefore(old, part),
    (old, part, from) =>
      old.path === from && old.name === part.name && old.imported === part.imported,
    // A helper that went into a file of its own.
    (old, part) => !part.imported && old.name === part.name && alike(old.words, part.words) >= 0.6,
    (old, part, from) => old.path === from && old.name === part.name,
  ]);
  const snapshots = pairsOf(
    base.filter(isData).flatMap((f) => snapshotCases(f.path, f.text)),
    head.filter(isData).flatMap((f) => found(f, snapshotCases(f.path, f.text))),
    [(old, test, from) => old.path === from && old.name === test.name],
  );
  const expectations = changedExpectations([
    ...tests.older.map(({ old, test }) => ({ old, test, place: placeOf(test) })),
    ...shared.older.map(({ old, test }) => ({ old, test, place: placeOf(test) })),
    ...snapshots.older.map(({ old, test }) => ({ old, test, place: firstChange(old, test) })),
  ]);

  const said = new Set(expectations.flatMap((row) => row.tests).map(atOf));
  /** Another one now, and nothing said of it yet. */
  const isUnsaid = ({ old, test }: Older) => !isAsBefore(old, test) && !said.has(atOf(test));
  const isOff = ({ old, test }: Older) => HOW_OFF.indexOf(test.off) > HOW_OFF.indexOf(old.off);
  const [files, paths] = [new Set(base.map((f) => f.path)), new Set(head.map((f) => f.path))];
  const hasName = ({ path }: TestCase) => /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path);
  return {
    renamed: tests.older
      .filter(({ old, test }) => hasName(old) && !hasName(test))
      .map(({ test }) => placeOf(test)),
    fresh: tests.fresh.map(({ test }) => ({ ...placeOf(test), end: test.end })),
    removed: tests.removed.map(placeOf),
    off: tests.older.filter(isOff).map(({ test }) => placeOf(test)),
    only: now.only
      .filter(
        ({ test, from }) => !was.only.some((o) => o.from === from && o.test.name === test.name),
      )
      .map(alone),
    steps: tests.older.filter((o) => isUnsaid(o) && !isOff(o)).map(({ test }) => placeOf(test)),
    helpers: [
      ...shared.older.filter(isUnsaid).map(({ test }) => placeOf(test)),
      // A new hook acts on the tests that were there; a new helper is for new ones.
      ...shared.fresh
        .filter(({ test, from }) => test.runs && files.has(from))
        .map(({ test }) => placeOf(test)),
      ...shared.removed
        .filter((part) => part.runs && paths.has(part.path))
        .map((part) => ({ ...placeOf(part), gone: true as const })),
    ],
    expectations,
  };
}

/** What a file of the head has, with the path it had in the base. */
interface Found<T> {
  test: T;
  from: string;
}
const found = <T>({ path, from = path }: TestSource, tests: readonly T[]): Found<T>[] =>
  tests.map((test) => ({ test, from }));

const alone = <T>({ test }: Found<T>) => test;

/** The tests of one side, and what they share. */
function readAll(files: readonly TestSource[], moved?: ReadonlyMap<string, string>) {
  const read = files
    .filter(({ path }) => !isSnapshot(path))
    .map((file) => ({ file, of: testsIn(file.path, file.text, moved) }));
  return {
    tests: read.flatMap(({ file, of }) => found(file, of.tests)),
    shared: read.flatMap(({ file, of }) => found(file, of.shared)),
    only: read.flatMap(({ file, of }) => found(file, of.only)),
  };
}

const isAsBefore = (old: TestCase, test: TestCase) => old.words.join(' ') === test.words.join(' ');

/** From on to off. */
const HOW_OFF: TestCase['off'][] = [undefined, 'sometimes', 'always'];

const placeOf = ({ name, path, line }: TestCase): TestPlace => ({ name, path, line });
const atOf = ({ name, path, line }: TestPlace) => `${path}:${line} ${name}`;

/** Where a snapshot differs first. */
function firstChange(old: TestCase, test: TestCase): TestPlace {
  const at = test.words.findIndex((line, i) => line !== old.words[i]);
  return { ...placeOf(test), line: at < 0 ? test.end : test.line + at };
}

interface Older<T extends TestCase = TestCase> {
  old: T;
  test: T;
}

/** What both sides have: each of the head's with what it was, by the first rule that finds one, one
 * with one. */
function pairsOf<T extends TestCase>(
  base: readonly T[],
  head: readonly Found<T>[],
  rules: readonly ((old: T, test: T, from: string) => boolean)[],
): { older: Older<T>[]; fresh: Found<T>[]; removed: T[] } {
  const left = new Set(base);
  const before = new Map<T, T>();
  for (const rule of rules)
    for (const { test, from } of head) {
      const old = before.has(test) ? undefined : [...left].find((o) => rule(o, test, from));
      if (!old) continue;
      left.delete(old);
      before.set(test, old);
    }
  return {
    older: head.flatMap(({ test }) => {
      const old = before.get(test);
      return old ? [{ old, test }] : [];
    }),
    fresh: head.filter(({ test }) => !before.has(test)),
    removed: [...left],
  };
}

/** How many words two codes share, whatever their order. */
function shared(a: readonly string[], b: readonly string[]): number {
  const left = new Map<string, number>();
  for (const word of a) left.set(word, (left.get(word) ?? 0) + 1);
  return b.filter((word) => {
    const n = left.get(word) ?? 0;
    left.set(word, n - 1);
    return n > 0;
  }).length;
}

/** How much of two codes is the same, from 0 to 1. */
const alike = (a: readonly string[], b: readonly string[]) =>
  (2 * shared(a, b)) / Math.max(1, a.length + b.length);

interface Part {
  kind: 'same' | 'old' | 'new';
  words: Word[];
  /** Of what is the same, as it was laid out before. */
  was?: Word[];
}
/** One expectation that is another now, or is none. */
interface Change {
  gone?: true;
  parts: Part[];
  /** The same difference of many tests is said once. */
  key: string;
}

/** What each test expects now that it did not before, the same difference of many tests once. */
function changedExpectations(
  tests: readonly (Older & { place: TestPlace })[],
): ChangedExpectation[] {
  const rows = new Map<string, Change & { tests: TestPlace[] }>();
  const length = ({ parts }: Change) => parts.flatMap((p) => p.words).length;
  for (const { old, test, place } of tests)
    for (const change of changesOf(old.expects, test.expects)) {
      const row = rows.get(change.key);
      if (!row) rows.set(change.key, { ...change, tests: [place] });
      else {
        if (!row.tests.includes(place)) row.tests.push(place);
        // The shortest says it best.
        if (length(change) < length(row)) row.parts = change.parts;
      }
    }
  return [...rows.values()]
    .sort((a, b) => b.tests.length - a.tests.length)
    .map(({ gone, parts, tests: held }) => ({
      ...(gone ? { gone } : {}),
      parts: shortened(overSigns(atOnce(parts))),
      tests: held,
    }));
}

/** What one test expects now that it did not. */
function changesOf(old: readonly Expectation[], now: readonly Expectation[]): Change[] {
  const fresh = [...now];
  const left = old.filter((e) => {
    const at = fresh.findIndex(
      (f) => f.matcher === e.matcher && isSame(f.value, e.value) && isSame(f.subject, e.subject),
    );
    if (at >= 0) fresh.splice(at, 1);
    return at < 0;
  });
  // Each stands now where the likest one stands, the likest two of all first.
  const pairs = left
    .flatMap((e) => fresh.map((f) => ({ e, f, score: likeness(e, f) })))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);
  const stands = new Map<Expectation, Expectation>();
  const taken = new Set<Expectation>();
  for (const { e, f } of pairs) {
    if (stands.has(e) || taken.has(f)) continue;
    stands.set(e, f);
    taken.add(f);
  }
  return left.flatMap((e) => {
    const f = stands.get(e);
    if (f) return changeOf(e, f);
    const words = whole(e);
    return [{ gone: true, parts: [{ kind: 'old', words }], key: `gone ${joined(words)}` }];
  });
}

/** What the same subject and the same matcher add to how much of the value is the same. */
const [OWN, MATCHER] = [1.1, 0.05];
/** So much of a value is the same, or it is another one. */
const LIKE = 0.45;
/** The words of a short value. */
const FEW = 4;

/** How likely `f` stands where `e` stood: 0 for not at all. The same subject says most. */
function likeness(e: Expectation, f: Expectation): number {
  if ((e.matcher === TABLE) !== (f.matcher === TABLE)) return 0;
  const isOwn = isSame(e.subject, f.subject);
  const [a, b] = [side(e, f), side(f, e)];
  const same = isKept(e, f) ? 1 + 0.04 * sameness(e.subject, f.subject) : sameness(a, b);
  if (!isOwn && same < LIKE) return 0;
  return same + (isOwn ? OWN : 0) + (e.matcher === f.matcher ? MATCHER : 0);
}

/** It still expects the same value. */
const isKept = (e: Expectation, f: Expectation) =>
  e.value.length > 0 && e.matcher === f.matcher && isSame(e.value, f.value);

function sameness(a: readonly Word[], b: readonly Word[]): number {
  const most = Math.max(a.length, b.length, 1);
  const [x, y] = [a, b].map((words) => words.map((w) => w.text)) as [string[], string[]];
  if (shared(x, y) / most < LIKE) return 0;
  const parts = difference(a, b).filter((part) => part.kind === 'same');
  return parts.flatMap((part) => part.words).length / most;
}

/** What says something of an element of a page, however a test finds it. */
const OF_ELEMENT =
  /\bto(?:Have(?:Text\w*|Count|Values?|DisplayValue|Attribute|Class|CSS|Style|Id|JSProperty|Role|Accessible\w+|Screenshot|Title|URL)|Contain(?:Text|Class|Element|HTML)|MatchAriaSnapshot)$/;
/** What finds one. */
const FINDS = /^(?:locator|(?:get|query|find)(?:All)?By[A-Z]\w*|querySelector(?:All)?)$/;

/** The change of an expectation, in words; none where it says the same. */
function changeOf(e: Expectation, f: Expectation): Change[] {
  if (isKept(e, f)) {
    if (OF_ELEMENT.test(e.matcher)) return [];
    if ([...e.subject, ...f.subject].some((w) => FINDS.test(w.text))) return [];
    // The same is expected of something else: of what, is the news.
    const parts = difference(e.subject, f.subject);
    const rest: Part = { kind: 'same', words: says(f) };
    return [{ parts: together([...parts, rest]), key: `of ${keyOf(parts)}` }];
  }
  // A value of a few words says little without what it is of. A table's are cases of a test.
  const isShort = e.matcher !== TABLE && Math.max(e.value.length, f.value.length) <= FEW;
  const parts = isShort ? difference(whole(e), whole(f)) : difference(side(e, f), side(f, e));
  // More cases are no change of those that were there.
  if (e.matcher === TABLE && !parts.some((part) => part.kind === 'old')) return [];
  return [{ parts, key: keyOf(parts) }];
}

/** What is compared of an expectation: its value, with the matcher where the two differ in it. */
function side(e: Expectation, other: Expectation): Word[] {
  if (e.value.length === 0) return whole(e);
  return e.matcher === other.matcher ? [...e.value] : says(e);
}

const asWords = (e: Expectation) => textWords(e.matcher, true);
/** `toBe 3` */
const says = (e: Expectation) => [...asWords(e), ...spaced(e.value)];
/** `list.length toBe 3` */
const whole = (e: Expectation) => [...e.subject, ...says(e)];

/** A difference, but for white space and commas: a word more in a list has one before it or after. */
const keyOf = (parts: readonly Part[]) =>
  parts
    .filter((part) => part.kind !== 'same')
    .map(
      (part) =>
        `${part.kind} ${joined(part.words)
          .replace(/[\s,]+/g, ' ')
          .trim()}`,
    )
    .join('|');

/** What differs in the middle of longer texts than this is not compared word by word. */
const LONGEST = 900;

/** The longest words in common, and what is only in one of the two. */
function difference(a: readonly Word[], b: readonly Word[]): Part[] {
  const most = Math.min(a.length, b.length);
  let start = 0;
  while (start < most && a[start]?.text === b[start]?.text) start++;
  let end = 0;
  while (end < most - start && a.at(-1 - end)?.text === b.at(-1 - end)?.text) end++;
  const [x, y] = [a.slice(start, a.length - end), b.slice(start, b.length - end)];
  const middle: Part[] =
    x.length > LONGEST || y.length > LONGEST
      ? [
          { kind: 'old', words: x },
          { kind: 'new', words: y },
        ]
      : wordByWord(x, y);
  return together([
    { kind: 'same', words: b.slice(0, start), was: a.slice(0, start) },
    ...middle,
    { kind: 'same', words: b.slice(b.length - end), was: a.slice(a.length - end) },
  ]);
}

function wordByWord(a: readonly Word[], b: readonly Word[]): Part[] {
  const wide = b.length + 1;
  /** How many words the rest of both have in common, from `i` and `j` on. */
  const common = new Uint16Array((a.length + 1) * wide);
  const at = (i: number, j: number) => common[i * wide + j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      common[i * wide + j] =
        a[i]?.text === b[j]?.text ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  const parts: Part[] = [];
  let [i, j] = [0, 0];
  for (let x = a[0], y = b[0]; x || y; x = a[i], y = b[j])
    if (x && y && x.text === y.text) {
      parts.push({ kind: 'same', words: [y], was: [x] });
      i++;
      j++;
    } else if (x && (!y || at(i + 1, j) >= at(i, j + 1))) {
      parts.push({ kind: 'old', words: [x] });
      i++;
    } else if (y) {
      parts.push({ kind: 'new', words: [y] });
      j++;
    }
  return parts;
}

/** Parts of one kind as one; between two that are the same, what was, then what is. */
function together(parts: readonly Part[]): Part[] {
  const out: Part[] = [];
  let changed: Part[] = [];
  const flush = () => {
    for (const kind of ['old', 'new'] as const) {
      const words = changed.filter((part) => part.kind === kind).flatMap((part) => part.words);
      if (words.length > 0) out.push({ kind, words });
    }
    changed = [];
  };
  for (const part of parts) {
    if (part.kind !== 'same') changed.push(part);
    else if (part.words.length > 0) {
      flush();
      const last = out.at(-1);
      const was = part.was ?? part.words;
      if (last?.was) {
        last.words.push(...part.words);
        last.was.push(...was);
      } else out.push({ kind: 'same', words: [...part.words], was: [...was] });
    }
  }
  flush();
  return out;
}

/** Three differences or more in one text are hard to read: said as one, from the first to the last. */
function atOnce(parts: readonly Part[]): readonly Part[] {
  const first = parts.findIndex((part) => part.kind !== 'same');
  const last = parts.findLastIndex((part) => part.kind !== 'same');
  const between = parts.slice(first, last + 1);
  if (between.filter((part) => part.kind === 'same').length < 2) return parts;
  const old = between.filter((part) => part.kind !== 'new');
  const now = between.filter((part) => part.kind !== 'old');
  return [
    ...parts.slice(0, first),
    { kind: 'old', words: old.flatMap((part) => part.was ?? part.words) },
    { kind: 'new', words: now.flatMap((part) => part.words) },
    ...parts.slice(last + 1),
  ];
}

/** Two differences with signs alone between them are said as one: `[-a.b-]{+c.d+}`. */
const overSigns = (parts: readonly Part[]): Part[] =>
  together(
    parts.flatMap((part, i): Part[] => {
      const isEnd = i === 0 || i === parts.length - 1;
      const isWord = ({ text }: Word) => /[\p{L}\p{N}]/u.test(text);
      return part.kind !== 'same' || isEnd || part.words.some(isWord)
        ? [part]
        : [
            { kind: 'old', words: part.was ?? part.words },
            { kind: 'new', words: part.words },
          ];
    }),
  );

/** Words shown on each side of a difference, and at each end of a long one. */
const [ROUND, LONG] = [9, 20];

/** The parts as text: what is the same cut to the words near a difference, a long one in its middle. */
function shortened(parts: readonly Part[]): ChangedExpectation['parts'] {
  return withSpaces(parts).map(({ kind, words, after }, i) => {
    const most = kind === 'same' ? ROUND : LONG;
    const start = joined(words.slice(0, most));
    const end = joined(words.slice(-most)).replace(/^[\s,]+/, '') + after;
    if (kind === 'same' && i === 0) return { kind, text: words.length > most ? `… ${end}` : end };
    if (kind === 'same' && i === parts.length - 1)
      return { kind, text: words.length > most ? `${start} …` : start };
    return { kind, text: words.length > 2 * most ? `${start} … ${end}` : joined(words) + after };
  });
}

/** The white space before a difference, given to what stands before it: it did not change. */
function withSpaces(parts: readonly Part[]): (Part & { after: string })[] {
  const out = parts.map(({ kind, words }) => ({
    kind,
    words: words.map((w) => ({ ...w })),
    after: '',
  }));
  out.forEach((part, i) => {
    const before = out[i - 1];
    if (part.kind === 'same' || (before && before.kind !== 'same')) return;
    // What was, and what is in its place.
    const both = out.slice(i, i + 2).filter((p) => p.kind !== 'same');
    const firsts = both.flatMap((p) => p.words.slice(0, 1));
    if (!firsts.every((w) => w.space)) return;
    for (const w of firsts) w.space = false;
    if (before) before.after = ' ';
  });
  return out;
}
