// The tests of a file as its code has them (V120, decision 1307): what each is called, whether it runs
// and what it expects; what they share; and what the snapshots of tests say.
import { ts } from 'ts-morph';
import type { TestPlace } from '../../to-check.js';
import { parseCode } from './breaks.js';
import { codeWords, listWords, textWords, type Word } from './code-words.js';

export interface TestCase extends TestPlace {
  /** Its last line. */
  end: number;
  /** It holds nothing: `skip`, `todo`, or `fails`; or not everywhere: `skipIf`, `runIf`. */
  off?: 'always' | 'sometimes';
  /** With `only`: the others do not run. */
  only: boolean;
  /** Its code as words; of a snapshot its lines. */
  words: readonly string[];
  expects: readonly Expectation[];
}

/** `expect(subject).not.toBe(value)`, as words. */
export interface Expectation {
  subject: readonly Word[];
  /** `TABLE` for the cases of an `it.each(…)`; empty for what stands in a file of snapshots. */
  matcher: string;
  value: readonly Word[];
}

/** The matcher of a table of cases: what a test expects stands in it as often as not. */
export const TABLE = 'each';

const OFF = new Set(['skip', 'todo', 'fixme', 'fail', 'fails']);
const SOMETIMES = new Set(['skipIf', 'runIf']);
const TABLES = new Set([TABLE, 'for']);
const TESTS = new Set(['it', 'test']);
const BLOCKS = new Set(['describe', 'suite']);

/** What the blocks round a test give it. */
interface Round {
  name: string;
  off?: TestCase['off'];
  expects: readonly Expectation[];
}

/** A constant, a helper, a hook or a mock that tests share. */
export interface SharedCase extends TestCase {
  /** It acts on them by itself, as a hook and a mock do; the others are used. */
  runs: boolean;
}

/** Every test of a file, in order, its title with the blocks round it; and what stands beside them, by
 * its name. A file of helpers has no tests. */
export function testsIn(path: string, text: string): { tests: TestCase[]; shared: SharedCase[] } {
  const source = parseCode(path, text);
  const tests: TestCase[] = [];
  const shared: SharedCase[] = [];
  const lineOf = (at: number) => source.getLineAndCharacterOfPosition(at).line + 1;
  const placed = (node: ts.Node, name: string) => ({
    name: name.replace(/\s+/g, ' ').trim(),
    path,
    line: lineOf(node.getStart(source)),
    end: lineOf(node.end),
  });
  const wordsOf = (node: ts.Node) => codeWords(node, source).map((w) => w.text);
  /** What holds tests: a loop round them, a function that makes some. */
  const holders = new Set<ts.Node>();

  const visit = (node: ts.Node, round: Round): void => {
    const call = ts.isCallExpression(node) ? testCall(node) : undefined;
    const table = call ? call.table : loopedOver(node);
    const expects = table
      ? [...round.expects, { subject: [], matcher: TABLE, value: codeWords(table, source) }]
      : round.expects;
    if (!call) return ts.forEachChild(node, (child) => visit(child, { ...round, expects }));
    for (let up = node.parent; !holders.has(up) && !ts.isSourceFile(up); up = up.parent)
      holders.add(up);
    const { title, words, block, body } = call;
    const name = inBlock(round.name, title);
    const own = offOf(words, body);
    // A test that runs in some places is off everywhere in a block that is.
    const off = round.off === 'always' ? round.off : (own ?? round.off);
    if (block)
      return ts.forEachChild(node, (child) =>
        visit(child, { name, expects, ...(off ? { off } : {}) }),
      );
    if (!body && off !== 'always') return;
    tests.push({
      ...placed(node, name),
      ...(off ? { off } : {}),
      only: words.includes('only'),
      words: body ? wordsOf(body) : [],
      expects: body ? [...expects, ...expectations(body, source)] : [],
    });
  };

  const own = ownLines(source);
  const beside = (node: ts.Node, block: string): void => {
    const call = ts.isCallExpression(node) ? testCall(node) : undefined;
    if (call)
      return call.block && call.body
        ? beside(call.body.body, inBlock(block, call.title))
        : undefined;
    if (holders.has(node) || isPlain(node))
      return ts.forEachChild(node, (child) => beside(child, block));
    const add = (name: string, runs = false) => {
      const at = placed(node, inBlock(block, name));
      // Beside the tests of the code itself stands that code.
      if (own.size > 0 && !own.has(at.line)) return;
      const expects = expectations(node, source);
      shared.push({ ...at, only: false, words: wordsOf(node), expects, runs });
    };
    if (ts.isVariableDeclaration(node)) return add(node.name.getText(source));
    if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node))
      return add(node.name?.text ?? 'default');
    if (ts.isExportAssignment(node)) return add('default');
    if (ts.isBinaryExpression(node)) return add(node.left.getText(source), true);
    if (!ts.isCallExpression(node)) return;
    const [first] = node.arguments;
    const of = first && ts.isStringLiteralLike(first) ? ` ${first.text}` : '';
    const [callee = ''] = node.expression.getText(source).split('(');
    add(callee + of, true);
  };

  visit(source, { name: '', expects: [] });
  beside(source, '');
  return { tests, shared };
}

const inBlock = (block: string, name: string) => (block ? `${block} › ${name}` : name);

/** Every test of a file. */
export const testCases = (path: string, text: string): TestCase[] => testsIn(path, text).tests;

/** What a loop round tests goes over, a table made by hand: `for (const [a, b] of […]) it(…)`. */
function loopedOver(node: ts.Node): ts.Expression | undefined {
  if (ts.isForOfStatement(node)) return node.expression;
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return;
  return node.expression.name.text === 'forEach' ? node.expression.expression : undefined;
}

/** What holds the code beside tests, and is none itself. */
const isPlain = (node: ts.Node) =>
  ts.isSourceFile(node) ||
  ts.isBlock(node) ||
  ts.isIfStatement(node) ||
  ts.isForOfStatement(node) ||
  ts.isVariableStatement(node) ||
  ts.isVariableDeclarationList(node) ||
  ts.isExpressionStatement(node) ||
  ts.isAwaitExpression(node);

const OWN_TESTS = 'import.meta.vitest';

/** The lines of the tests that stand in a file of the code itself: `if (import.meta.vitest) { … }`. */
export const ownTestLines = (path: string, text: string): Set<number> =>
  text.includes(OWN_TESTS) ? ownLines(parseCode(path, text)) : new Set();

function ownLines(source: ts.SourceFile): Set<number> {
  const found = new Set<number>();
  if (!source.text.includes(OWN_TESTS)) return found;
  const lineOf = (at: number) => source.getLineAndCharacterOfPosition(at).line + 1;
  for (const node of source.statements) {
    if (!ts.isIfStatement(node) || !node.expression.getText(source).includes(OWN_TESTS)) continue;
    const [first, last] = [lineOf(node.getStart(source)), lineOf(node.end)];
    for (let line = first; line <= last; line++) found.add(line);
  }
  return found;
}

type Body = ts.ArrowFunction | ts.FunctionExpression;

/** `describe.skip('a list', …)`, `it.each(…)('by %s', …)`: its title, its words, what it holds. */
function testCall(node: ts.CallExpression) {
  let callee: ts.Expression = node.expression;
  let given: ts.Node | undefined;
  if (ts.isCallExpression(callee)) [callee, given] = [callee.expression, callee.arguments[0]];
  else if (ts.isTaggedTemplateExpression(callee)) [callee, given] = [callee.tag, callee.template];
  const words: string[] = [];
  for (; ts.isPropertyAccessExpression(callee); callee = callee.expression)
    words.push(callee.name.text);
  const root = ts.isIdentifier(callee) ? callee.text : '';
  const block = BLOCKS.has(root) || (TESTS.has(root) && words.includes('describe'));
  if (!block && !TESTS.has(root)) return undefined;
  const title = titleOf(node.arguments[0], block);
  if (title === undefined) return undefined;
  return {
    title,
    words,
    block,
    body: node.arguments.find(
      (a): a is Body => ts.isArrowFunction(a) || ts.isFunctionExpression(a),
    ),
    ...(words.some((word) => TABLES.has(word)) ? { table: given } : {}),
  };
}

/** A block may have what it tests for a title: `describe(add, …)`. */
function titleOf(title: ts.Expression | undefined, block: boolean): string | undefined {
  if (!title) return undefined;
  if (ts.isStringLiteralLike(title) || ts.isTemplateExpression(title))
    return title.getText().slice(1, -1);
  return block && ts.isIdentifier(title) ? title.text : undefined;
}

/** Whether a test is switched off, by its name's words or by what it does itself. */
function offOf(words: readonly string[], body: Body | undefined): TestCase['off'] {
  const skips =
    body && ts.isBlock(body.body) ? body.body.statements.map((s) => skipIn(s, body)) : [];
  if (words.some((word) => OFF.has(word)) || skips.includes('always')) return 'always';
  if (words.some((word) => SOMETIMES.has(word)) || skips.includes('sometimes')) return 'sometimes';
  return undefined;
}

/** `test.fixme();`, or `context.skip();` with what the test is given; with a condition, sometimes. */
function skipIn(statement: ts.Statement, { parameters }: Body): TestCase['off'] {
  const call = ts.isExpressionStatement(statement) && statement.expression;
  // `test.skip('later', …)` in a block is a test.
  if (!call || !ts.isCallExpression(call) || testCall(call)) return undefined;
  const { expression: callee, arguments: given } = call;
  if (!ts.isPropertyAccessExpression(callee) || !OFF.has(callee.name.text)) return undefined;
  const on = callee.expression.getText();
  if (!TESTS.has(on) && !parameters.some((p) => p.name.getText() === on)) return undefined;
  return !given[0] || ts.isStringLiteralLike(given[0]) ? 'always' : 'sometimes';
}

/** Each `expect(…)` of a test, each `assert.equal(…)`, and each check of the project's own, such as
 * `expectRows(page, 3)`. */
function expectations(body: ts.Node, source: ts.SourceFile): Expectation[] {
  const found: Expectation[] = [];
  const visit = (node: ts.Node): void => {
    const own = matcherOf(node);
    if (!own) return ts.forEachChild(node, visit);
    const { subject, matcher, given } = own;
    found.push({
      subject: subject ? codeWords(subject, source) : [],
      matcher,
      value: listWords(given, source),
    });
  };
  visit(body);
  return found;
}

function matcherOf(node: ts.Node) {
  // `expect(open).to.be.true` is no call; `expectTypeOf(n).toEqualTypeOf<number>()` has no value.
  const given = ts.isCallExpression(node) ? [...(node.typeArguments ?? []), ...node.arguments] : [];
  let on = ts.isCallExpression(node) ? node.expression : node;
  const matchers: string[] = [];
  for (; ts.isPropertyAccessExpression(on); on = on.expression) matchers.unshift(on.name.text);
  const matcher = matchers.join(' ');
  if (ts.isCallExpression(node) && ts.isIdentifier(on)) {
    const [subject, ...rest] = given;
    if (on.text === 'assert')
      return matcher === ''
        ? { subject: undefined, matcher: 'assert', given }
        : { subject, matcher, given: rest };
    // One of the project's own.
    if (matcher === '' && /^(?:assert|expect)[A-Z]/.test(on.text))
      return { subject, matcher: on.text, given: rest };
    // How many of them a test makes.
    if (on.text === 'expect' && /^(?:hasA|a)ssertions$/.test(matcher))
      return { subject: undefined, matcher, given };
  }
  if (!ts.isCallExpression(on)) return undefined;
  // `expect(…)`, `expect.soft(…)`.
  const { expression: callee } = on;
  const root = ts.isPropertyAccessExpression(callee) ? callee.expression : callee;
  if (!ts.isIdentifier(root) || !/^expect(?:TypeOf)?$/.test(root.text)) return undefined;
  const [subject] = [...on.arguments, ...(on.typeArguments ?? [])];
  return { subject, matcher, given: given.filter(isValue) };
}

/** Not how long to wait for it: `{ timeout: 9_000 }`, or a constant after the value. */
const isValue = (node: ts.Node, i: number) =>
  ts.isObjectLiteralExpression(node)
    ? node.properties.length === 0 ||
      !node.properties.every((p) => /^(?:timeout|intervals|message)$/.test(p.name?.getText() ?? ''))
    : i === 0 || !ts.isIdentifier(node) || !/^[A-Z][A-Z_\d]*$/.test(node.text);

/** Files with what tests expect: Vitest's own, and those that a test names. */
export const isSnapshot = (path: string) =>
  /\.snap$|(^|\/)(__snapshots__|[^/]*-snapshots)\//.test(path);

/** What each test expects by a file of snapshots; or the whole of another such file, by its name. */
export function snapshotCases(path: string, text: string): TestCase[] {
  const one = (name: string, line: number, value: string): TestCase => {
    const words = value.split('\n');
    const expects = [{ subject: [], matcher: '', value: textWords(value) }];
    return { name, path, line, end: line + words.length - 1, only: false, words, expects };
  };
  if (!path.endsWith('.snap')) return [one(path.slice(path.lastIndexOf('/') + 1), 1, text)];
  let [line, seen] = [1, 0];
  return [...text.matchAll(ENTRY)].map(({ 1: key = '', 2: value = '', index }) => {
    line += text.slice(seen, index).split('\n').length - 1;
    seen = index;
    return one(key.replaceAll(' > ', ' › '), line, value);
  });
}
/** ``exports[`a test 1`] = `its value`;`` */
const ENTRY = /^exports\[`((?:[^`\\]|\\[^])*)`\] = `((?:[^`\\]|\\[^])*)`;$/gm;
