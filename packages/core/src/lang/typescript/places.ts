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

interface Ranked {
  place: CheckPlace;
  /** Of the most that its breaks do. */
  rank: number;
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
  const found: { path: string; places: Ranked[] }[] = [];
  for (const file of files) {
    const source = parseCode(file.path, file.text);
    const lineOf = (at: number) => source.getLineAndCharacterOfPosition(at).line + 1;
    const codeAt = codeLines(source, lineOf);
    const left: Left[] = [];
    const held: (Lines & { b: CodeBreak; refused: boolean })[] = [];
    for (const b of file.breaks) {
      const end = ends.get(b.id);
      const from = lineOf(b.at[0]);
      const last = lineOf(b.at[1]);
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
            line >= from &&
            line <= to &&
            (line === from || (codeAt.get(line) ?? Infinity) < b.at[0]),
        ),
    ).length;
    lines.check += toCheck.size;
    lines.held += noticed;
    lines.quiet += file.lines.size - toCheck.size - noticed;
    const groups = grouped(left);
    if (groups.length > FEW && file.breaks.every((b) => ends.get(b.id)?.state === 'unrun')) {
      const passing = silent || absent.get(file.path)?.length ? 'passing ' : '';
      const nobody = `No ${passing}${partly ? 'unit test' : 'test'} runs this file`;
      const place = wholeFile(file, toCheck.size, nobody);
      found.push({ path: file.path, places: [{ place, rank: 0 }] });
      continue;
    }
    const owners = [...toCheck].map((line) => ownerOf(line, groups));
    const places = groups.map((group) => {
      const share = owners.filter((owner) => owner === group).length;
      const rank = Math.min(...group.map((b) => RANK[b.kind]));
      return { place: placeOf(file, source, group, share), rank };
    });
    found.push({ path: file.path, places });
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
    if (isNoCode(node)) return;
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node))
      element = node.getStart(source);
    let isLeaf = true;
    ts.forEachChild(node, (child) => {
      isLeaf = false;
      visit(child, element);
    });
    if (!isLeaf) return;
    const line = lineOf(node.getStart(source));
    lines.set(line, Math.min(lines.get(line) ?? Infinity, element));
  };
  source.statements.forEach((statement) => visit(statement, -1));
  return lines;
}
const isNoCode = (node: ts.Node) =>
  ts.isTypeNode(node) ||
  ts.isTypeAliasDeclaration(node) ||
  ts.isInterfaceDeclaration(node) ||
  // `=>`, `?`, `:`.
  (node.kind >= ts.SyntaxKind.FirstPunctuation && node.kind <= ts.SyntaxKind.LastPunctuation) ||
  (ts.isBlock(node) && node.statements.length === 0) ||
  ts.isJsxText(node) ||
  ts.isJsxClosingElement(node) ||
  ts.isJsxClosingFragment(node) ||
  // A comment in a page.
  (ts.isJsxExpression(node) && !node.expression);

/** The group that a line to check counts for: the smallest break's round it. */
function ownerOf(line: number, groups: readonly Left[][]): Left[] | undefined {
  let owner: { group: Left[]; height: number } | undefined;
  for (const group of groups)
    for (const { from, last } of group)
      if (line >= from && line <= last && (!owner || last - from < owner.height))
        owner = { group, height: last - from };
  return owner?.group;
}

/** The breaks left, without those inside a bigger one, in groups close to each other. */
function grouped(left: readonly Left[]): Left[][] {
  const inside = (b: Left, o: Left) =>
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
    id: hash(breaks.map((b) => b.key)),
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
  const [from = 1, to = from] = [changed[0], changed.at(-1)];
  return {
    id: hash([file.path]),
    path: file.path,
    from,
    to,
    around: [from, to],
    lines,
    gist,
    tries: [],
    marks: [],
    hash: hash(file.text.split('\n').filter((_, i) => file.lines.has(i + 1))),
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
  const marks: CheckMark[] = [];
  for (let line = b.from; line <= b.to; line++) {
    const start = source.getPositionOfLineAndCharacter(line - 1, 0);
    const text = source.text.slice(start, source.getLineEndOfPosition(start)).trimEnd();
    const from = Math.max(b.at[0] - start, text.search(/\S/));
    const to = b.kind === 'function' ? text.length : Math.min(b.at[1] - start, text.length);
    // Not on an empty line.
    if (from >= 0) marks.push({ line, from, to });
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
  const end = (node: ts.Node | undefined) => (node ? lineOf(node.end) : 0);
  let whole: [number, number] | undefined;
  let holder: readonly ts.Statement[] = source.statements;
  const visit = (node: ts.Node): void => {
    if (node.pos > at[0] || node.end < at[1]) return;
    if (ts.isFunctionLike(node) && isNamed(node)) whole = [start(node), end(node)];
    // The first break is in it: all of the place is, where it ends no later.
    if ((ts.isBlock(node) || ts.isCaseOrDefaultClause(node)) && end(node.statements.at(-1)) >= to)
      holder = node.statements;
    ts.forEachChild(node, visit);
  };
  visit(source);
  if (whole && whole[1] - whole[0] <= WHOLE && whole[1] >= to) return whole;
  const height = (s: ts.Statement) => end(s) - start(s) + 1;
  const first = holder.findIndex((s) => end(s) >= from);
  const last = holder.findLastIndex((s) => start(s) <= to);
  const [before, own, ownLast, after] = [first - 1, first, last, last + 1].map((i) => holder[i]);
  let a = own ? start(own) : from;
  let z = ownLast ? end(ownLast) : to;
  if (before && height(before) <= 4) a = start(before);
  if (after && height(after) <= 6) z = end(after);
  return z - a > MOST ? [Math.max(a, from - 7), Math.min(z, to + 7)] : [a, z];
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
function inOrder(files: readonly { path: string; places: readonly Ranked[] }[]): CheckPlace[] {
  const isLong = files.flatMap((file) => file.places).length > MANY;
  return files
    .map(({ path, places }) => ({
      path,
      places: places.toSorted((a, b) => a.rank - b.rank),
      rank: isLong ? 0 : Math.min(...places.map((p) => p.rank)),
    }))
    .sort(
      (a, b) => a.rank - b.rank || b.places.length - a.places.length || (a.path < b.path ? -1 : 1),
    )
    .flatMap(({ places }) => places.map(({ place }) => place));
}
