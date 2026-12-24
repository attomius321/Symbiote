// The places of a change to look at (V120, decision 1295): the breaks that no test noticed, those of
// one function close to each other together, each with the code worth showing round it.
import { ts } from 'ts-morph';
import type { CheckLines, CheckMark, CheckPlace } from '../../to-check.js';
import { hash } from '../hash.js';
import { parseCode, type BreakKind, type CodeBreak } from './breaks.js';

/** How a break ended. */
export interface BreakEnd {
  /** A test or the compiler noticed it; its tests ran and none failed; or no test runs it. */
  state: 'held' | 'open' | 'unrun';
  /** The tests that ran on it. */
  tests: number;
  /** The compiler noticed it: no test did. */
  refused?: true;
}

export interface BrokenFile {
  path: string;
  /** The file before it was broken. */
  text: string;
  /** Its changed lines, 1-based. */
  lines: ReadonlySet<number>;
  breaks: readonly CodeBreak[];
}

/** Breaks this many lines apart in one function are one place. */
const NEAR = 6;
/** A function this long is shown whole. */
const WHOLE = 20;
/** More lines than this are cut round the place. */
const MOST = 26;
/** A file that no test runs, with more places than this, is one place. */
const FEW = 3;
/** Over this many places the page is read file by file, the fullest file first. */
const MANY = 15;

/** Those that hold what is inside them: a smaller break there says nothing new. */
const HOLDS = new Set<BreakKind>(['line', 'function', 'value', 'field', 'half', 'item']);
/** What does something, then what decides, then what holds a value. */
const RANK: Record<BreakKind, number> = {
  function: 0,
  line: 0,
  condition: 1,
  half: 1,
  limit: 1,
  sum: 1,
  pattern: 1,
  value: 2,
  field: 2,
  fallback: 2,
  item: 2,
};

interface Left extends CodeBreak {
  open: boolean;
  tests: number;
  from: number;
  /** Where its code ends; of a function its first line, which alone is marked. */
  to: number;
  /** Where all of it ends. */
  last: number;
}

interface Unheard {
  /** Some browser tests had no say. */
  partly?: boolean;
  /** Some of the tests that ran, or were to, had none. */
  silent?: boolean;
  /** By a broken file's path, the test files that use it and had none. */
  absent?: ReadonlyMap<string, readonly string[]>;
}

/** The places left in a change's broken files, and what became of its changed lines. */
export function checkPlaces(
  files: readonly BrokenFile[],
  ends: ReadonlyMap<number, BreakEnd>,
  { partly = false, silent = false, absent = new Map() }: Unheard = {},
): { places: CheckPlace[]; lines: CheckLines } {
  const lines: CheckLines = { check: 0, held: 0, quiet: 0 };
  const found: { place: CheckPlace; rank: number }[] = [];
  for (const file of files) {
    const source = parseCode(file.path, file.text);
    const lineOf = (at: number) => source.getLineAndCharacterOfPosition(at).line + 1;
    const codeAt = codeLines(source, lineOf);
    const left: Left[] = [];
    const held: (Lines & { b: CodeBreak; refused: boolean })[] = [];
    for (const b of file.breaks) {
      const end = ends.get(b.id);
      const from = lineOf(b.at[0]);
      const last = Math.max(from, lineOf(b.at[1]));
      const to = b.kind === 'function' ? from : last;
      if (end && end.state !== 'held')
        left.push({ ...b, open: end.state === 'open', tests: end.tests, from, to, last });
      // A function that does nothing is noticed for all it does: it says nothing of each line, but
      // where it has one.
      else if (end && (b.kind !== 'function' || from === last))
        held.push({ b, from, to, refused: end.refused === true });
    }
    // Nobody notices when such a function does nothing: what the compiler refuses in it is as open.
    const unnoticed = left.filter((b) => b.kind === 'function');
    const loose = held.filter((h) => h.refused && unnoticed.some((f) => holds(f, h.b)));
    const toCheck = linesOf(file.lines, [...left, ...loose]);
    // Held by a break on it, or round it. Of a page's tags, words and what is shown between them, a
    // test that sees an empty page says nothing: there only a break of its own does.
    const noticed = [...file.lines].filter(
      (line) =>
        !toCheck.has(line) &&
        held.some(
          ({ b, from, to }) =>
            line === from ||
            (line > from && line <= to && (codeAt.get(line) ?? Infinity) < b.at[0]),
        ),
    ).length;
    lines.check += toCheck.size;
    lines.held += noticed;
    lines.quiet += file.lines.size - toCheck.size - noticed;
    const groups = grouped(left);
    if (groups.length > FEW && ends.size > 0 && file.breaks.every((b) => unrun(ends.get(b.id)))) {
      const passing = silent || absent.get(file.path)?.length ? 'passing ' : '';
      const nobody = `No ${passing}${partly ? 'unit test' : 'test'} runs this file`;
      found.push({ place: wholeFile(file, toCheck.size, nobody), rank: 0 });
      continue;
    }
    const shares = sharesOf(toCheck, groups);
    groups.forEach((group, i) =>
      found.push({
        place: placeOf(file, source, group, shares[i] ?? 0),
        rank: Math.min(...group.map((b) => RANK[b.kind])),
      }),
    );
  }
  const places = inOrder(found).map((place) => {
    const tests = absent.get(place.path) ?? [];
    return {
      ...place,
      ...(partly ? { unit: true as const } : {}),
      ...(silent || tests.length > 0 ? { silent: true as const } : {}),
      ...(tests.length > 0 ? { absent: [...tests] } : {}),
    };
  });
  return { places, lines };
}

const unrun = (end: BreakEnd | undefined) => end?.state === 'unrun';

/** Whether one break's code is inside another's. */
const holds = (outer: CodeBreak, inner: CodeBreak) =>
  outer.at[0] <= inner.at[0] && outer.at[1] >= inner.at[1];

interface Lines {
  from: number;
  to: number;
}

/** Those of the changed lines that some of the spans stand on. */
const linesOf = (changed: ReadonlySet<number>, spans: readonly Lines[]): Set<number> =>
  new Set([...changed].filter((line) => spans.some((s) => line >= s.from && line <= s.to)));

/** The lines on which code starts, not a bracket, a tag, words or a type alone: each with where the
 * page's element round that code starts, or -1. */
function codeLines(source: ts.SourceFile, lineOf: (at: number) => number): Map<number, number> {
  const lines = new Map<number, number>();
  const visit = (node: ts.Node, element: number): void => {
    if (ts.isTypeNode(node) || ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node))
      return;
    if (ts.isJsxText(node) || ts.isJsxClosingElement(node)) return;
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node))
      element = node.getStart(source);
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      visit(node.attributes, element);
      return;
    }
    let leaf = true;
    ts.forEachChild(node, (child) => {
      leaf = false;
      visit(child, element);
    });
    if (!leaf || EMPTY.has(node.kind) || isPunctuation(node)) return;
    const line = lineOf(node.getStart(source));
    lines.set(line, Math.min(lines.get(line) ?? Infinity, element));
  };
  visit(source, -1);
  return lines;
}
/** `=>`, `?`, `:`. */
const isPunctuation = ({ kind }: ts.Node) =>
  kind >= ts.SyntaxKind.FirstPunctuation && kind <= ts.SyntaxKind.LastPunctuation;
/** What has nothing in it, and is no code. */
const EMPTY = new Set([
  ts.SyntaxKind.Block,
  ts.SyntaxKind.EmptyStatement,
  ts.SyntaxKind.EndOfFileToken,
  ts.SyntaxKind.JsxAttributes,
  ts.SyntaxKind.JsxExpression,
  ts.SyntaxKind.JsxOpeningFragment,
  ts.SyntaxKind.JsxClosingFragment,
]);

/** How many of the lines to check each group stands for: a line is the smallest one's round it. */
function sharesOf(toCheck: ReadonlySet<number>, groups: readonly Left[][]): number[] {
  const shares = groups.map(() => 0);
  const spans = groups
    .flatMap((group, i) => group.map(({ from, last }) => ({ i, from, last })))
    .sort((a, b) => a.last - a.from - (b.last - b.from));
  for (const line of toCheck) {
    const mine = spans.find((s) => line >= s.from && line <= s.last);
    if (mine) shares[mine.i] = (shares[mine.i] ?? 0) + 1;
  }
  return shares;
}

/** The breaks left, without those inside a bigger one, in groups close to each other. */
function grouped(left: readonly Left[]): Left[][] {
  const inside = (b: Left, o: Left) =>
    o !== b &&
    HOLDS.has(o.kind) &&
    holds(o, b) &&
    o.at[1] - o.at[0] > b.at[1] - b.at[0] &&
    // Tests run the bigger one, and none this: that is news.
    (!o.open || b.open || o.kind === 'line');
  const groups: Left[][] = [];
  for (const b of left
    .filter((x) => !left.some((o) => inside(x, o)))
    .sort((x, y) => x.at[0] - y.at[0])) {
    const last = groups.at(-1);
    const to = last && Math.max(...last.map((x) => x.to));
    if (last && to !== undefined && last[0]?.name === b.name && b.from - to <= NEAR) last.push(b);
    else groups.push([b]);
  }
  return groups;
}

function placeOf(
  file: BrokenFile,
  source: ts.SourceFile,
  breaks: readonly Left[],
  lines: number,
): CheckPlace {
  const [first] = breaks as readonly [Left];
  const from = Math.min(...breaks.map((b) => b.from));
  const to = Math.max(...breaks.map((b) => b.last));
  const around = shownRound(source, first.at, from, to);
  return {
    id: hash([file.path, first.name ?? '', ...breaks.map((b) => b.key)]),
    path: file.path,
    ...(first.name ? { name: first.name } : {}),
    from,
    to,
    around,
    lines,
    gist: [...new Set(breaks.map((b) => gistOf(b.code)))].join(', '),
    tries: breaks.map(({ code, said, tests }) => ({ code, said, tests })),
    marks: breaks.flatMap((b) => marksOf(source, b)),
    hash: textHash(source, around),
    ...(breaks.some((b) => b.kind === 'function') ? { function: true as const } : {}),
  };
}

/** A file that no test runs at all, as one place; `gist` says so. */
function wholeFile(file: BrokenFile, lines: number, gist: string): CheckPlace {
  const changed = [...file.lines].sort((a, b) => a - b);
  const all = file.text.split('\n');
  const [from = 1, to = from] = [changed[0], changed.at(-1)];
  return {
    id: hash([file.path, 'file']),
    path: file.path,
    from,
    to,
    around: [from, to],
    lines,
    gist,
    tries: [],
    marks: [],
    hash: hash(changed.map((line) => all[line - 1] ?? '')),
    file: true,
  };
}

/** A break's code without the operator that says which half it was. */
const gistOf = (code: string) =>
  code
    .replace(/^(?:&&|\|\||\?\?|return|await) | (?:&&|\|\|)$/g, '')
    .replace(/^!(?=[\w(])/, '')
    .replace(/^\((.*)\)$/, '$1');

/** The broken code's columns on each of its lines; of a function its first line only. */
function marksOf(source: ts.SourceFile, b: Left): CheckMark[] {
  const lines = source.getLineStarts();
  const marks: CheckMark[] = [];
  for (let line = b.from; line <= b.to; line++) {
    const start = lines[line - 1] ?? 0;
    const text = source.text.slice(start, lines[line] ?? source.text.length).trimEnd();
    const from = Math.max(b.at[0] - start, text.search(/\S/));
    const to = b.kind === 'function' ? text.length : Math.min(b.at[1] - start, text.length);
    if (from >= 0 && to > from) marks.push({ line, from, to });
  }
  return marks;
}

function textHash(source: ts.SourceFile, [from, to]: readonly [number, number]): string {
  return hash([
    source.text
      .split('\n')
      .slice(from - 1, to)
      .join('\n'),
  ]);
}

/**
 * The lines worth showing round a place: a short function whole, else the statements that hold it
 * and the short ones beside them.
 */
function shownRound(
  source: ts.SourceFile,
  at: readonly [number, number],
  from: number,
  to: number,
): [number, number] {
  const lineOf = (pos: number) => source.getLineAndCharacterOfPosition(pos).line + 1;
  const start = (node: ts.Node) => lineOf(node.getStart(source));
  const last = source.getLineAndCharacterOfPosition(source.end).line + 1;
  let whole: [number, number] | undefined;
  let holder: readonly ts.Statement[] | undefined;
  const visit = (node: ts.Node): void => {
    if (node.pos > at[0] || node.end < at[1]) return;
    if (ts.isFunctionLike(node) && 'body' in node && node.body && isNamed(node))
      whole = [start(node), lineOf(node.end)];
    if (ts.isBlock(node) || ts.isSourceFile(node) || ts.isCaseOrDefaultClause(node)) {
      const [one] = node.statements;
      const end = node.statements.at(-1);
      if (one && end && start(one) <= from && lineOf(end.end) >= to) holder = node.statements;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (whole && whole[1] - whole[0] <= WHOLE && whole[0] <= from && whole[1] >= to) return whole;
  const cut = (a: number, z: number): [number, number] => [Math.max(1, a), Math.min(last, z)];
  if (!holder) return cut(from - 8, to + 8);
  const first = holder.findIndex((s) => lineOf(s.end) >= from);
  const end = holder.findLastIndex((s) => start(s) <= to);
  const height = (s: ts.Statement) => lineOf(s.end) - start(s) + 1;
  const [before, own, ownEnd, after] = [first - 1, first, end, end + 1].map((i) => holder?.[i]);
  let a = own ? start(own) : from;
  let z = ownEnd ? lineOf(ownEnd.end) : to;
  if (before && height(before) <= 4) a = start(before);
  if (after && height(after) <= 6) z = lineOf(after.end);
  return z - a > MOST ? cut(Math.max(a, from - 7), Math.min(z, to + 7)) : cut(a, z);
}

/** A function with a name, or that something with a name holds. */
function isNamed(node: ts.Node): boolean {
  const { parent } = node;
  return (
    (node as ts.FunctionLikeDeclaration).name !== undefined ||
    ts.isConstructorDeclaration(node) ||
    ts.isVariableDeclaration(parent) ||
    ts.isPropertyAssignment(parent) ||
    ts.isPropertyDeclaration(parent)
  );
}

/** File by file: the one whose place does the most first, with many places the fullest one. */
function inOrder(found: readonly { place: CheckPlace; rank: number }[]): CheckPlace[] {
  const best = new Map<string, number>();
  const many = new Map<string, number>();
  for (const { place, rank } of found) {
    best.set(place.path, Math.min(best.get(place.path) ?? rank, rank));
    many.set(place.path, (many.get(place.path) ?? 0) + 1);
  }
  const of = (map: Map<string, number>, path: string) => map.get(path) ?? 0;
  const byFile = (a: string, b: string) =>
    (found.length > MANY ? 0 : of(best, a) - of(best, b)) ||
    of(many, b) - of(many, a) ||
    (a < b ? -1 : a > b ? 1 : 0);
  return [...found]
    .sort(
      (a, b) =>
        byFile(a.place.path, b.place.path) || a.rank - b.rank || a.place.from - b.place.from,
    )
    .map(({ place }) => place);
}
