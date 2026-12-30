import { readFileSync } from 'node:fs';
import type { Finding, Graph, GraphNode } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { foldFindings } from '../src/diff/review.js';
import {
  aboutBrief,
  aboutCommits,
  aboutPullRequest,
  checkFirst,
  entriesWords,
  excerptOf,
  moreSubjects,
  touches,
  touchesWords,
  wholeName,
} from '../src/diff/summary.js';

/** The human-review-graph spike's three merges (their graphs, kept with the spike). */
const merge = (sha: string) =>
  JSON.parse(
    readFileSync(
      new URL(`../../../spikes/human-review-graph/data/${sha}.json`, import.meta.url),
      'utf8',
    ),
  ) as Graph;

describe('what the branch does (V118, decision 1247)', () => {
  const brief = [
    '# Feature: A Hive workspace’s total cost in History',
    '',
    '## Goal',
    'In History (`/workspace-history`), a finished workspace that Hive drove shows its total cost',
    'in dollars: the writer plus the reviewer’s rounds. Show it on its row and in its card’s',
    'facts. A normal-mode workspace shows nothing new.',
    '',
    '## Where to look',
    'packages/viewer/src/history.',
  ].join('\n');

  it("takes a brief's title and its first section's first two sentences", () => {
    expect(excerptOf(brief)).toEqual({
      title: 'A Hive workspace’s total cost in History',
      text: 'In History (`/workspace-history`), a finished workspace that Hive drove shows its total cost in dollars: the writer plus the reviewer’s rounds. Show it on its row and in its card’s facts.',
    });
    // The record's own title wins over the heading.
    expect(aboutBrief(brief, 'Hive cost')).toMatchObject({ source: 'brief', title: 'Hive cost' });
    expect(aboutBrief('  ')).toBeNull();
  });

  it('names what it is an excerpt of; nothing where it is all there is', () => {
    expect(wholeName(aboutBrief(brief) as never)).toBe('the brief');
    expect(wholeName(aboutPullRequest('A title', 'What it does.'))).toBe('the description');
    expect(wholeName(aboutPullRequest('A title', ' '))).toBeNull();
    expect(wholeName(aboutCommits(['One', 'Two', 'Three']) as never)).toBe('its 3 commits');
    expect(wholeName(aboutCommits(['One']) as never)).toBeNull();
  });

  it('stops at a list that follows the first sentences, and drops a bare list number', () => {
    expect(
      excerptOf(
        '## Goal\nShow the reviewer’s work: what it says and its calls.\n1. Thread tab: in time order.\n2. Run tab.',
        'T',
      ).text,
    ).toBe('Show the reviewer’s work: what it says and its calls.');
    // A list flattened into one line (a record written so): its numbers are no sentences.
    expect(excerptOf('## Goal\nShow its calls. 1. Thread tab: in time order.', 'T').text).toBe(
      'Show its calls. Thread tab: in time order.',
    );
  });

  it('cuts a long first paragraph at a word', () => {
    const long = `## Goal\n${'word '.repeat(120)}end.`;
    const { text } = excerptOf(long, 'T');
    expect(text.length).toBeLessThanOrEqual(321);
    expect(text.endsWith('word…')).toBe(true);
  });

  it("reads a pull request's description, its list items as sentences", () => {
    expect(aboutPullRequest('Fix the cache', '- Drops the stale entry.\n- Adds a test.')).toEqual({
      source: 'pull request',
      title: 'Fix the cache',
      text: 'Drops the stale entry. Adds a test.',
      whole: '- Drops the stale entry.\n- Adds a test.',
    });
  });

  it('falls back to the commits, the newest the title, three more named', () => {
    const subjects = ['V9: e', 'V9: d', 'V9: c', 'V9: b', 'V9: a'];
    expect(aboutCommits(subjects)).toEqual({ source: 'commits', title: 'V9: e', subjects });
    expect(moreSubjects(subjects)).toEqual({ shown: ['V9: d', 'V9: c', 'V9: b'], more: 1 });
    expect(aboutCommits([])).toBeNull();
  });
});

describe('what it touches (V118, decision 1247)', () => {
  it('counts the feature by kind, in its projects, its tests apart, and names its entries', () => {
    const feature = merge('84dbc159');
    const t = touches(feature);
    expect(t.tests).toBe(4);
    expect(t.projects).toEqual(['@symbiote/cli', '@symbiote/core', '@symbiote/viewer']);
    expect(t.entries.names.length).toBeLessThanOrEqual(4);
    const [first, second] = touchesWords(t);
    // Files are counted, never "4 tests"; two of the four have no changed symbol (decision 1339).
    expect(first).toMatch(
      /^It changes \d+ functions?, .* in @symbiote\/cli, @symbiote\/core and @symbiote\/viewer, and tests in 4 files\.$/,
    );
    // Short words on the card (V119); who calls it is their tooltip.
    expect(second).toMatch(/^\d+ unchanged places call or use it\.$/);
    expect(entriesWords(t)).toMatch(/^\S+, \S+, \S+, \S+ and \d+ more$/);
  });

  it('leaves packages and untraced calls out, and names tests-only changes', () => {
    const node = (id: string, kind: GraphNode['kind'], status: GraphNode['status']): GraphNode => ({
      id,
      kind,
      name: id,
      container: null,
      language: 'typescript',
      exported: false,
      status,
      previousId: null,
      base: null,
      head: null,
    });
    const graph = {
      ...merge('4dd6caef'),
      files: [{ status: 'modified', path: 'e2e/a.spec.ts' }],
      nodes: [
        node('e2e/a.spec.ts#one', 'function', 'added'),
        node('e2e/a.spec.ts#two', 'function', 'added'),
        node('react#useState', 'external', 'unchanged'),
        node('unknown:page.goto', 'unknown', 'unchanged'),
      ],
      edges: [],
      projects: [],
    } as Graph;
    expect(touchesWords(touches(graph))).toEqual([
      'It changes tests in 1 file, and no other code.',
      'No unchanged code calls or uses it.',
    ]);
    expect(entriesWords(touches(graph))).toBeUndefined();
    const withCode = {
      ...graph,
      nodes: [...graph.nodes, node('src/a.ts#three', 'function', 'added')],
    };
    expect(touchesWords(touches(withCode))[0]).toBe(
      'It changes 1 function in 1 file, and tests in 1 file.',
    );
  });

  // The first real pull request (2026-12-30): what a test expects changed, inside `test(…)`, which is
  // no symbol's code, and the band said "no code Symbiote reads".
  it('counts a test file by its change, not by the symbols changed in it (decision 1339)', () => {
    const changed = (...paths: string[]) =>
      touchesWords(
        touches({
          ...merge('4dd6caef'),
          files: paths.map((path) => ({ status: 'modified', path })),
          nodes: [],
          edges: [],
        }),
      )[0];
    expect(changed('test/totals.test.ts')).toBe('It changes tests in 1 file, and no other code.');
    // What a test reads is no test: a snapshot, a picture.
    expect(changed('test/__snapshots__/a.json', 'test/a.png', 'README.md')).toBe(
      'It changes no code Symbiote reads.',
    );
  });
});

describe('what to check first (V118, decision 1247)', () => {
  const finding = (id: string, severity: Finding['severity'], data = {}): Finding => ({
    id,
    rule: 'signature-changed',
    severity,
    symbol: `src/a.ts#${id}`,
    related: [],
    message: `${id} message`,
    data,
  });

  it('is the worst finding the tab lists: an error before a warning', () => {
    const { shown, folds } = foldFindings([
      finding('w', 'warning'),
      finding('e', 'error'),
      finding('i', 'info'),
    ]);
    expect(checkFirst(shown, folds)).toEqual({ finding: shown[0] });
    expect(checkFirst(shown, folds)).toMatchObject({ finding: { id: 'e' } });
  });

  it('says the notes in one line without an error or a warning', () => {
    const settled = finding('s', 'info', { compatibility: 'compatible' });
    const { shown, folds } = foldFindings([finding('i', 'info'), settled]);
    expect(checkFirst(shown, folds)).toEqual({
      words: 'No errors or warnings. 1 note and 1 signature change that needs nothing updated.',
    });
    // The small fix: its one finding is settled.
    const small = merge('4dd6caef');
    const f = foldFindings(small.findings, small.projects);
    expect(checkFirst(f.shown, f.folds)).toEqual({
      words: 'No errors or warnings. 1 signature change that needs nothing updated.',
    });
    expect(checkFirst([], [])).toEqual({ words: 'No findings.' });
  });

  it('opens the large change on its first warning', () => {
    const large = merge('c7b4b553');
    const f = foldFindings(large.findings, large.projects);
    const first = checkFirst(f.shown, f.folds);
    expect('finding' in first && first.finding.severity).toBe('warning');
  });
});
