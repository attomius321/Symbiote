// What a change does to the tests that were there (V120, decision 1307): those taken out or switched
// off, and what older ones expect now that they did not before. Read from the code of both sides.
import { ts } from 'ts-morph';
import type { ChangedExpectation, TestPlace } from '../../to-check.js';
import { parseCode } from './breaks.js';

const K = ts.SyntaxKind;

export interface TestCase extends TestPlace {
  /** Its last line. */
  end: number;
  /** It does not run: `skip`, `todo`, `fixme`. */
  off: boolean;
  /** With `only`: the others do not run. */
  only: boolean;
  /** Its code as words, comments and white space apart. */
  words: readonly string[];
  expects: readonly Expectation[];
}

/** `expect(subject).not.toBe(value)`. */
interface Expectation {
  subject: string;
  matcher: string;
  value: string;
}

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
  expectations: ChangedExpectation[];
}

const OFF = new Set(['skip', 'todo', 'fixme']);
const TESTS = new Set(['it', 'test']);
const BLOCKS = new Set(['describe', 'suite']);

/** Every test of a file, in order, its title with the blocks round it. */
export function testCases(path: string, text: string): TestCase[] {
  const source = parseCode(path, text);
  const found: TestCase[] = [];
  const lineOf = (at: number) => source.getLineAndCharacterOfPosition(at).line + 1;
  const visit = (node: ts.Node, where: string, off: boolean): void => {
    const call = ts.isCallExpression(node) ? testCall(node) : undefined;
    if (!call) return ts.forEachChild(node, (child) => visit(child, where, off));
    const name = `${where ? `${where} › ` : ''}${call.title}`;
    const skipped = off || call.words.some((word) => OFF.has(word));
    if (call.block) return ts.forEachChild(call.node, (child) => visit(child, name, skipped));
    const { body } = call;
    if (!body && !skipped) return;
    found.push({
      name,
      path,
      line: lineOf(node.getStart(source)),
      end: lineOf(node.end),
      off: skipped || (body !== undefined && skipsItself(body)),
      only: call.words.includes('only'),
      words: body ? codeWords(body.getText(source)).map((w) => w.text) : [],
      expects: body ? expectations(body, source) : [],
    });
  };
  visit(source, '', false);
  return found;
}

const OWN_TESTS = 'import.meta.vitest';

/** The lines of the tests that stand in a file of the code itself: `if (import.meta.vitest) { … }`. */
export function ownTestLines(path: string, text: string): Set<number> {
  const found = new Set<number>();
  if (!text.includes(OWN_TESTS)) return found;
  const source = parseCode(path, text);
  const lineOf = (at: number) => source.getLineAndCharacterOfPosition(at).line + 1;
  for (const node of source.statements) {
    if (!ts.isIfStatement(node) || !node.expression.getText(source).includes(OWN_TESTS)) continue;
    const [first, last] = [lineOf(node.getStart(source)), lineOf(node.end)];
    for (let line = first; line <= last; line++) found.add(line);
  }
  return found;
}

/** `describe.skip('a list', …)`, `it.each(…)('by %s', …)`: its title, its words, what it holds. */
function testCall(node: ts.CallExpression) {
  let callee: ts.Expression = node.expression;
  if (ts.isCallExpression(callee) || ts.isTaggedTemplateExpression(callee))
    callee = ts.isCallExpression(callee) ? callee.expression : callee.tag;
  const words: string[] = [];
  for (; ts.isPropertyAccessExpression(callee); callee = callee.expression)
    words.push(callee.name.text);
  const root = ts.isIdentifier(callee) ? callee.text : '';
  const [title] = node.arguments;
  if (!title || !(TESTS.has(root) || BLOCKS.has(root))) return undefined;
  const block = BLOCKS.has(root) || words.includes('describe');
  const named =
    ts.isStringLiteralLike(title) || ts.isTemplateExpression(title)
      ? title.getText().slice(1, -1)
      : block && ts.isIdentifier(title)
        ? title.text
        : undefined;
  if (named === undefined) return undefined;
  const body = node.arguments.find(
    (a): a is ts.ArrowFunction | ts.FunctionExpression =>
      ts.isArrowFunction(a) || ts.isFunctionExpression(a),
  );
  return { node, title: named.replace(/\s+/g, ' ').trim(), words, block, body };
}

/** `test.fixme();` in a test, with no condition. */
function skipsItself(body: ts.ArrowFunction | ts.FunctionExpression): boolean {
  if (!ts.isBlock(body.body)) return false;
  return body.body.statements.some((s) => {
    if (!ts.isExpressionStatement(s) || !ts.isCallExpression(s.expression)) return false;
    const { expression, arguments: given } = s.expression;
    return (
      ts.isPropertyAccessExpression(expression) &&
      OFF.has(expression.name.text) &&
      given.length === 0
    );
  });
}

/** Each `expect(…)` of a test, and each `assert.equal(…)`. */
function expectations(body: ts.Node, source: ts.SourceFile): Expectation[] {
  const found: Expectation[] = [];
  const text = (node: ts.Node | undefined) =>
    node ? joined(codeWords(node.getText(source))).trim() : '';
  const visit = (node: ts.Node): void => {
    const own = ts.isCallExpression(node) ? matcherOf(node) : undefined;
    if (own) {
      const { subject, matcher, given } = own;
      found.push({ subject: text(subject), matcher, value: given.map(text).join(', ') });
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(body);
  return found;
}

function matcherOf(node: ts.CallExpression) {
  const matcher: string[] = [];
  let on: ts.Expression = node.expression;
  for (; ts.isPropertyAccessExpression(on); on = on.expression) matcher.unshift(on.name.text);
  if (matcher.length === 0) return undefined;
  if (ts.isIdentifier(on) && on.text === 'assert') {
    const [subject, ...given] = node.arguments;
    return { subject, matcher: matcher.join(' '), given };
  }
  if (!ts.isCallExpression(on)) return undefined;
  const callee = ts.isPropertyAccessExpression(on.expression)
    ? on.expression.expression
    : on.expression;
  if (!ts.isIdentifier(callee) || callee.text !== 'expect') return undefined;
  const given = node.arguments.filter((a, i) => !isPatience(a, i));
  return { subject: on.arguments[0], matcher: matcher.join(' '), given };
}

/** How long to wait for it: `{ timeout: 9_000 }`, or a constant after the value. */
const isPatience = (node: ts.Expression, i: number) =>
  ts.isObjectLiteralExpression(node)
    ? node.properties.length > 0 &&
      node.properties.every((p) => /^(?:timeout|intervals|message)$/.test(p.name?.getText() ?? ''))
    : i > 0 && ts.isIdentifier(node) && /^[A-Z][A-Z_\d]*$/.test(node.text);

/** What a change does to tests: `base` and `head` are its test files on each side. */
export function compareTests(
  base: readonly TestSource[],
  head: readonly TestSource[],
): TestChanges {
  const was = new Set(base.flatMap((f) => testCases(f.path, f.text)));
  const now = head.flatMap((f) =>
    testCases(f.path, f.text).map((test) => ({ test, from: f.from ?? f.path })),
  );
  const before = new Map<TestCase, TestCase>();
  /** Pairs what is left by a rule, one with one. */
  const pair = (same: (old: TestCase, test: TestCase, from: string) => boolean) => {
    for (const { test, from } of now) {
      if (before.has(test)) continue;
      const old = [...was].find((o) => same(o, test, from));
      if (!old) continue;
      was.delete(old);
      before.set(test, old);
    }
  };
  pair((o, t, from) => o.path === from && o.name === t.name);
  pair((o, t) => o.name === t.name);
  pair((o, t) => o.words.length > 0 && o.words.join(' ') === t.words.join(' '));
  pair((o, t, from) => o.path === from && alike(o.words, t.words) >= 0.6);

  const place = ({ name, path, line }: TestCase): TestPlace => ({ name, path, line });
  const tests = now.map(({ test }) => test);
  return {
    fresh: tests.filter((t) => !before.has(t)).map((t) => ({ ...place(t), end: t.end })),
    removed: [...was].map(place),
    off: tests
      .filter((t) => {
        const old = before.get(t);
        return (t.off && !old?.off) || (t.only && !old?.only);
      })
      .map(place),
    expectations: changedExpectations(
      tests.flatMap((t) => {
        const old = before.get(t);
        return old ? [{ test: place(t), old: old.expects, now: t.expects }] : [];
      }),
    ),
  };
}

/** How much of two codes is the same, from 0 to 1: their words, whatever the order. */
function alike(a: readonly string[], b: readonly string[]): number {
  const left = new Map<string, number>();
  for (const word of a) left.set(word, (left.get(word) ?? 0) + 1);
  let same = 0;
  for (const word of b) {
    const n = left.get(word) ?? 0;
    if (n > 0) same++;
    left.set(word, n - 1);
  }
  return (2 * same) / Math.max(1, a.length + b.length);
}

interface Word {
  text: string;
  /** White space stood before it. */
  space: boolean;
}

/** Code as words: comments gone, a string in its own words, a comma before a closing bracket gone. */
function codeWords(code: string): Word[] {
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    false,
    ts.LanguageVariant.Standard,
    code,
  );
  const words: Word[] = [];
  /** The braces open inside each template's `${`. */
  const templates: number[] = [];
  let space = false;
  const add = (text: string) => {
    words.push({ text, space });
    space = false;
  };
  for (let kind = scanner.scan(); kind !== K.EndOfFileToken; kind = scanner.scan()) {
    if (kind >= K.FirstTriviaToken && kind <= K.LastTriviaToken) {
      space = true;
      continue;
    }
    if (kind === K.SlashToken || kind === K.SlashEqualsToken) {
      const last = words.at(-1)?.text ?? '(';
      if (/[([{,;:=!&|?+\-*%<>~]$/.test(last)) kind = scanner.reScanSlashToken();
    } else if (kind === K.TemplateHead) templates.push(0);
    else if (kind === K.OpenBraceToken && templates.length > 0)
      templates.push((templates.pop() ?? 0) + 1);
    else if (kind === K.CloseBraceToken && templates.length > 0) {
      const open = templates.pop() ?? 0;
      if (open > 0) templates.push(open - 1);
      else {
        kind = scanner.reScanTemplateToken(false);
        if (kind === K.TemplateMiddle) templates.push(0);
      }
    }
    const text = scanner.getTokenText();
    if (!isText(kind)) add(text);
    else
      for (const part of text.split(/(\s+|(?<=[^\w\s])|(?=[^\w\s]))/)) {
        if (/^\s+$/.test(part)) space = true;
        else if (part) add(part);
      }
  }
  return words.filter((w, i) => !(w.text === ',' && /^[\])}]$/.test(words[i + 1]?.text ?? '')));
}

const isText = (kind: ts.SyntaxKind) =>
  kind === K.StringLiteral ||
  kind === K.NoSubstitutionTemplateLiteral ||
  kind === K.TemplateHead ||
  kind === K.TemplateMiddle ||
  kind === K.TemplateTail ||
  kind === K.RegularExpressionLiteral;

/** Code as it reads, however it is laid out. */
const reads = (code: string) =>
  codeWords(code)
    .map((w) => w.text)
    .join(' ');

const joined = (words: readonly Word[]) => words.map((w) => (w.space ? ' ' : '') + w.text).join('');

type Part = { kind: 'same' | 'old' | 'new'; words: Word[] };
/** A longer value is not compared word by word. */
const LONGEST = 900;
/** Words shown on each side of a difference. */
const ROUND = 9;

/** What each test expects now that it did not before, the same difference of many tests once. */
function changedExpectations(
  tests: readonly { test: TestPlace; old: readonly Expectation[]; now: readonly Expectation[] }[],
): ChangedExpectation[] {
  const rows = new Map<string, ChangedExpectation & { length: number }>();
  const add = (key: string, row: Omit<ChangedExpectation, 'tests'>, test: TestPlace) => {
    const length = row.parts.reduce((n, p) => n + p.text.length, 0);
    const own = rows.get(key);
    if (!own) rows.set(key, { ...row, tests: [test], length });
    else {
      if (!own.tests.includes(test)) own.tests.push(test);
      // The shortest says it best.
      if (length < own.length) Object.assign(own, { parts: row.parts, length });
    }
  };
  for (const { test, old, now } of tests) {
    const fresh = [...now];
    const take = (at: number) => fresh.splice(at, 1);
    // Found another way, or not changed: the same value under the same matcher.
    const left = old.filter((e) => {
      const at = fresh.findIndex(
        (f) =>
          f.matcher === e.matcher &&
          reads(f.value) === reads(e.value) &&
          (e.value !== '' || reads(f.subject) === reads(e.subject)),
      );
      if (at >= 0) take(at);
      return at < 0;
    });
    for (const e of left) {
      const best = closest(e, fresh);
      if (!best) {
        const text = e.value ? `${e.matcher} ${e.value}` : `${e.subject} ${e.matcher}`;
        add(`gone ${text}`, { gone: true, parts: [{ kind: 'old', text }] }, test);
        continue;
      }
      take(best.at);
      const key = best.parts
        .filter((p) => p.kind !== 'same')
        .map(
          (p) =>
            `${p.kind} ${joined(p.words)
              .replace(/[^\p{L}\p{N}]+/gu, ' ')
              .trim()}`,
        )
        .join('|')
        .toLowerCase();
      add(key, { parts: shortened(best.parts) }, test);
    }
  }
  return [...rows.values()]
    .sort((a, b) => b.tests.length - a.tests.length)
    .map(({ gone, parts, tests: held }) => ({ ...(gone ? { gone } : {}), parts, tests: held }));
}

/** The expectation that stands now where `e` stood, and what differs; none is like it. */
function closest(e: Expectation, fresh: readonly Expectation[]) {
  let best: { at: number; parts: Part[]; score: number } | undefined;
  for (const [at, f] of fresh.entries()) {
    const [a, b] = [side(e, f), side(f, e)];
    if (a.length > LONGEST || b.length > LONGEST) continue;
    const { parts, same } = difference(a, b);
    const own = reads(f.subject) === reads(e.subject);
    const score = same + (own ? 0.5 : 0) + (f.matcher === e.matcher ? 0.05 : 0);
    if ((same >= 0.45 || own) && (!best || score > best.score)) best = { at, parts, score };
  }
  return best;
}

/** What is compared of an expectation: its value, with the matcher where the two differ in it. */
function side(e: Expectation, other: Expectation): Word[] {
  if (e.value && e.matcher === other.matcher) return codeWords(e.value);
  return codeWords(e.value ? `${e.matcher} ${e.value}` : `${e.subject} ${e.matcher}`);
}

/** The longest words in common, and what is only in one of the two. */
function difference(a: readonly Word[], b: readonly Word[]): { parts: Part[]; same: number } {
  const common = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  const at = (i: number, j: number) => common[i]?.[j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) {
      const row = common[i];
      if (row)
        row[j] =
          a[i]?.text === b[j]?.text ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  const parts: Part[] = [];
  const push = (kind: Part['kind'], word: Word) => {
    const last = parts.at(-1);
    if (last?.kind === kind) last.words.push(word);
    else parts.push({ kind, words: [word] });
  };
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    const [x, y] = [a[i], b[j]];
    if (x && y && x.text === y.text) {
      push('same', y);
      i++;
      j++;
    } else if (x && (!y || at(i + 1, j) >= at(i, j + 1))) {
      push('old', x);
      i++;
    } else if (y) {
      push('new', y);
      j++;
    }
  }
  return { parts, same: at(0, 0) / Math.max(a.length, b.length, 1) };
}

/** The parts as text, what is the same cut to the words near a difference. */
function shortened(parts: readonly Part[]): ChangedExpectation['parts'] {
  return withSpaces(parts).map(({ kind, words }, i) => {
    if (kind !== 'same') return { kind, text: joined(words) };
    const start = joined(words.slice(0, ROUND));
    const end = joined(words.slice(-ROUND)).trimStart();
    if (i === 0) return { kind, text: words.length > ROUND ? `… ${end}` : end };
    if (i === parts.length - 1) return { kind, text: words.length > ROUND ? `${start} …` : start };
    return { kind, text: words.length > 2 * ROUND ? `${start} … ${end}` : joined(words) };
  });
}

/** The white space before a difference, given to what stands before it: it did not change. */
function withSpaces(parts: readonly Part[]): Part[] {
  const out = parts.map(({ kind, words }) => ({ kind, words: words.map((w) => ({ ...w })) }));
  for (const [i, part] of out.entries()) {
    if (part.kind !== 'same') continue;
    const next = out
      .slice(i + 1, i + 3)
      .filter((p, k, all) => all[0]?.kind !== 'same' && p.kind !== 'same');
    const firsts = next.flatMap((p) => p.words.slice(0, 1));
    if (firsts.length === 0 || !firsts.every((w) => w.space)) continue;
    for (const w of firsts) w.space = false;
    part.words.push({ text: '', space: true });
  }
  return out;
}
