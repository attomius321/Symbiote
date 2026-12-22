import type { Finding, Graph, GraphNode, ReviewFile, Severity } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import type { Draft } from '../src/diff/comments.js';
import type { DiffRow } from '../src/diff/detail.js';
import {
  aboutIt,
  draftsByFile,
  fileHolding,
  findingParts,
  findingsByFile,
  findingsByRow,
  onItsLine,
} from '../src/diff/review-list.js';

// A review's one list (V119): under each file its findings and its comments, and each finding on its
// line of the diff.

const RULES = 'src/pricing/rules.ts';
const RECEIPT = 'src/checkout/receipt.ts';

const at = (file: string, start: number, end: number) => ({
  file,
  range: { start: { line: start, col: 1 }, end: { line: end, col: 1 } },
  signature: '(): void',
  hashes: { signature: 's', body: 'b' },
});

function node(
  id: string,
  sides: { base?: [string, number, number]; head?: [string, number, number] },
): GraphNode {
  return {
    id,
    kind: 'function',
    name: id.slice(id.indexOf('#') + 1),
    container: null,
    language: 'typescript',
    exported: true,
    status: !sides.head ? 'removed' : !sides.base ? 'added' : 'modified',
    previousId: null,
    base: sides.base ? at(...sides.base) : null,
    head: sides.head ? at(...sides.head) : null,
  };
}

const finding = (
  id: string,
  symbol: string,
  message: string,
  related: string[] = [],
  severity: Severity = 'warning',
): Finding => ({ id, rule: 'orphan-added', severity, symbol, related, message, data: {} });

const removed = finding(
  'f1',
  `${RULES}#applyPercent`,
  'applyPercent was removed but is still used by 1 symbol: receiptLines',
  [`${RECEIPT}#receiptLines`],
  'error',
);
const added = finding(
  'f2',
  `${RULES}#findDiscount`,
  'findDiscount is new and nothing references it',
);
const moved = finding('f3', 'src/old.ts#gone', 'gone was removed from the public API');

const graph = {
  files: [],
  edges: [],
  findings: [removed, added, moved],
  nodes: [
    node(`${RULES}#applyPercent`, { base: [RULES, 2, 4] }),
    node(`${RULES}#findDiscount`, { head: [RULES, 2, 3] }),
    node('src/old.ts#gone', { base: ['src/old.ts', 1, 1] }),
    node(`${RECEIPT}#receiptLines`, { base: [RECEIPT, 1, 2], head: [RECEIPT, 1, 2] }),
  ],
} as unknown as Graph;

const files: ReviewFile[] = [
  { path: RULES, status: 'modified' },
  { path: 'src/new.ts', previousPath: 'src/old.ts', status: 'renamed' },
  { path: 'docs/notes.md', status: 'added' },
];

describe('findingsByFile', () => {
  it('puts each finding under the file its symbol is in, in the order given', () => {
    const under = findingsByFile(files, graph, [removed, added, moved]);
    expect(under.get(RULES)).toEqual([removed, added]);
  });

  it('finds a renamed file by its old path, and leaves out a file that is not listed', () => {
    const under = findingsByFile(files, graph, [
      moved,
      finding('f4', `${RECEIPT}#receiptLines`, 'receiptLines changed'),
    ]);
    expect(under.get('src/new.ts')).toEqual([moved]);
    expect([...under.keys()]).toEqual(['src/new.ts']);
  });
});

describe('fileHolding', () => {
  it('is the listed file a symbol is in, a removed one of a renamed file too', () => {
    expect(fileHolding(files, graph, `${RULES}#findDiscount`)).toBe(RULES);
    expect(fileHolding(files, graph, 'src/old.ts#gone')).toBe('src/new.ts');
  });

  it('is none for a symbol of a file that did not change', () => {
    expect(fileHolding(files, graph, `${RECEIPT}#receiptLines`)).toBeNull();
  });
});

describe('draftsByFile', () => {
  const draft = (id: string, over: Partial<Draft>): Draft => ({
    id,
    anchor: null,
    body: id,
    print: '',
    start: null,
    ...over,
  });
  const anchor = (path: string, line: number, side: 'base' | 'head' = 'head') => ({
    side,
    path,
    otherPath: path,
    line,
  });

  it('puts a comment under the file of its line, a removed line of a renamed file too', () => {
    const line = draft('line', { anchor: anchor('docs/notes.md', 4) });
    const old = draft('old', { anchor: anchor('src/old.ts', 1, 'base') });
    const { under, rest } = draftsByFile(files, graph, [line, old]);
    expect(under.get('docs/notes.md')).toEqual([line]);
    expect(under.get('src/new.ts')).toEqual([old]);
    expect(rest).toEqual([]);
  });

  it('puts one without a line under its symbol’s file, or where its line was', () => {
    const symbol = draft('symbol', { symbol: `${RULES}#applyPercent`, outdated: true });
    const was = draft('was', { outdated: true, was: anchor('docs/notes.md', 2) });
    const { under } = draftsByFile(files, graph, [symbol, was]);
    expect(under.get(RULES)).toEqual([symbol]);
    expect(under.get('docs/notes.md')).toEqual([was]);
  });

  it('keeps the others apart: a symbol of a file that did not change', () => {
    const away = draft('away', { symbol: `${RECEIPT}#receiptLines` });
    expect(draftsByFile(files, graph, [away])).toEqual({ under: new Map(), rest: [away] });
  });
});

describe('findingParts', () => {
  it('sets the names it is about as code, its own words as words', () => {
    expect(findingParts(removed)).toEqual([
      { text: 'applyPercent', code: true },
      { text: ' was removed but is still used by 1 symbol: ', code: false },
      { text: 'receiptLines', code: true },
    ]);
  });

  it('takes a name whole: a member by its class, never a part of a longer word', () => {
    const parts = findingParts(
      finding('f', 'a.ts#Cart.#total', 'Cart.#total changed; 1 of 2 users not updated: add', [
        'b.ts#add',
        'b.ts#use',
      ]),
    );
    expect(parts.filter((part) => part.code).map((part) => part.text)).toEqual([
      'Cart.#total',
      'add',
    ]);
    expect(parts.map((part) => part.text).join('')).toBe(
      'Cart.#total changed; 1 of 2 users not updated: add',
    );
  });
});

describe('aboutIt', () => {
  it('says what a finding says of the symbol it stands beside, without its name', () => {
    expect(aboutIt(removed)).toBe('It was removed but is still used by 1 symbol: receiptLines');
    expect(aboutIt(added)).toBe('It is new and nothing references it');
  });

  it('keeps a message that does not start with its name', () => {
    const renamed = finding(
      'f',
      'a.ts#next',
      'prev was renamed to next, but 1 symbol still uses it',
    );
    expect(aboutIt(renamed)).toBe('prev was renamed to next, but 1 symbol still uses it');
  });
});

describe('onItsLine', () => {
  const said = (message: string) => onItsLine(finding('f', 'a.ts#total', message));

  it('says a finding on the line of its symbol in a few words', () => {
    expect(onItsLine(removed)).toBe('Removed but still used by 1 symbol: receiptLines');
    expect(onItsLine(added)).toBe('New and nothing references it');
    expect(said('total changed its signature; 1 of 2 users not updated: add')).toBe(
      'Changed its signature; 1 of 2 users not updated: add',
    );
    expect(said('total is no longer exported from the package entry')).toBe(
      'No longer exported from the package entry',
    );
    expect(said("total was removed from the package's public API")).toBe(
      "Removed from the package's public API",
    );
  });

  it('keeps a message that does not start with its name', () => {
    expect(said('sum was renamed to total, but 1 symbol still uses the old name: add')).toBe(
      'sum was renamed to total, but 1 symbol still uses the old name: add',
    );
  });
});

describe('findingsByRow', () => {
  const rows: DiffRow[] = [
    { type: 'same', text: '', base: 1, head: 1 },
    { type: 'del', text: 'function applyPercent() {', base: 2 },
    { type: 'del', text: '}', base: 3 },
    { type: 'add', text: 'function findDiscount() {', head: 2 },
    { type: 'add', text: '}', head: 3 },
  ];

  it('puts each finding on the first changed line of its symbol', () => {
    const byRow = findingsByRow(rows, files[0]!, graph, [removed, added]);
    expect([...byRow]).toEqual([
      ['base:2', [removed]],
      ['head:2', [added]],
    ]);
  });

  it('leaves out one whose lines are not in the diff', () => {
    expect(findingsByRow(rows, files[2]!, graph, [removed])).toEqual(new Map());
  });
});
