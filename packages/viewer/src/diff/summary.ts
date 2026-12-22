// The Graph page's summary card (V118, decision 1247): what the branch does, what it touches and
// what to check first, in words. Pure: `SummaryCard.tsx` draws it.
import type { Finding, Graph, GraphNode } from '@symbiote/core';
import { groupOf, isTestFile, kindWord, label } from '../graph/flow.js';
import { projectOf } from '../graph/projects.js';
import { plural } from '../ui/plural.js';
import type { FindingFold } from './review.js';

/** What the branch does, from where it is said. */
export type About =
  | { source: 'brief'; title: string; text: string; whole: string }
  | { source: 'pull request'; title: string; text: string; whole: string }
  | { source: 'commits'; title: string; subjects: string[] };

/** The most of a brief's or a description's first sentences shown before "Show the brief". */
const EXCERPT_CHARS = 320;
/** Subjects named before "and N more". */
const SUBJECTS = 3;

/**
 * A brief or a description as its title and first sentences: the first paragraph of its first
 * section, two sentences at most, cut at a word past `EXCERPT_CHARS`. `title` is the record's when
 * it has one, else the text's first heading without its kind ("Feature: ").
 */
export function excerptOf(markdown: string, title?: string): { title: string; text: string } {
  const lines = markdown.split('\n');
  const heading = lines.find((line) => /^#\s/.test(line));
  const named =
    title?.trim() ||
    (heading ?? '')
      .replace(/^#+\s*/, '')
      .replace(/^(feature|fix|chore|spike|docs)\s*:\s*/i, '')
      .trim();
  // The first paragraph after the title: under the first section's heading when there is one.
  const paragraph: string[] = [];
  let startsListed = false;
  for (const line of lines) {
    const text = line.trim();
    if (/^#/.test(text) || text === '') {
      if (paragraph.length > 0) break;
      continue;
    }
    const item = /^(?:[-*]|\d+\.)\s+/.test(text);
    // A list after the first sentences is the brief's detail, not its gist; a text that starts
    // with a list says its gist in it.
    if (item && paragraph.length > 0 && !startsListed) break;
    if (paragraph.length === 0) startsListed = item;
    paragraph.push(text.replace(/^(?:[-*]|\d+\.)\s+/, ''));
  }
  const whole = paragraph.join(' ');
  const sentences = (whole.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g) ?? [whole]).filter(
    // A list's number run into the line ("calls. 1. Thread tab") ends no sentence.
    (sentence) => !/^\s*\d+\.$/.test(sentence),
  );
  let text = sentences.slice(0, 2).join('').trim();
  if (text.length > EXCERPT_CHARS) {
    const cut = text.lastIndexOf(' ', EXCERPT_CHARS);
    text = `${text.slice(0, cut > 0 ? cut : EXCERPT_CHARS)}…`;
  }
  return { title: named, text };
}

/** A workspace's brief (decisions 846–847: the review page reads it). */
export function aboutBrief(brief: string, title?: string): About | null {
  if (!brief.trim()) return null;
  return { source: 'brief', ...excerptOf(brief, title), whole: brief };
}

/** A pull request's title and description (`symbiote pr`). */
export function aboutPullRequest(title: string, description: string): About {
  const { text } = excerptOf(description, title);
  return { source: 'pull request', title, text, whole: description };
}

/** The commits' subjects, newest first as git gives them: the first is the title. */
export function aboutCommits(subjects: readonly string[]): About | null {
  const [first] = subjects;
  if (first === undefined) return null;
  return { source: 'commits', title: first, subjects: [...subjects] };
}

/** What the lead is an excerpt of, to be shown on a click; null where it is all there is. */
export function wholeName(about: About): string | null {
  if (about.source === 'brief') return 'the brief';
  if (about.source === 'pull request') return about.whole.trim() ? 'the description' : null;
  return about.subjects.length > 1 ? `its ${plural(about.subjects.length, 'commit')}` : null;
}

/** The subjects after the title, `SUBJECTS` at most, and how many more there are. */
export function moreSubjects(subjects: readonly string[]): { shown: string[]; more: number } {
  const rest = subjects.slice(1);
  return { shown: rest.slice(0, SUBJECTS), more: Math.max(0, rest.length - SUBJECTS) };
}

/** Words for a kind of symbol, singular and plural, as a reviewer says them. */
const KIND_WORDS = new Map<string, readonly [string, string]>([
  ['function', ['function', 'functions']],
  ['method', ['function', 'functions']],
  ['constructor', ['function', 'functions']],
  ['accessor', ['function', 'functions']],
  ['class', ['class', 'classes']],
  ['interface', ['type', 'types']],
  ['type', ['type', 'types']],
  ['enum', ['type', 'types']],
  ['constant', ['constant', 'constants']],
  ['variable', ['variable', 'variables']],
  ['property', ['property', 'properties']],
  ['namespace', ['namespace', 'namespaces']],
  ['template', ['template', 'templates']],
  ['rule', ['CSS rule', 'CSS rules']],
  ['mixin', ['CSS rule', 'CSS rules']],
  ['keyframes', ['CSS rule', 'CSS rules']],
  ['module', ['file’s top-level code', 'files’ top-level code']],
]);

/** "a, b and c". */
export function listWords(items: readonly string[]): string {
  if (items.length < 2) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1) ?? ''}`;
}

/** How many unchanged places the summary names as where the change is entered from. */
const ENTRIES = 4;

/** What a change touches, counted from its graph (V118, decision 1247). */
export interface Touches {
  /** "11 functions, 6 types and 1 constant", the most common first. */
  what: string;
  /** Its projects' names when it spans two or more, else none. */
  projects: string[];
  /** How many files its code (not tests) is in. */
  files: number;
  /** Changed test symbols and their files. */
  tests: { symbols: number; files: number };
  /** Unchanged places of the repository's code (not tests) that call or use the change. */
  places: number;
  /** Those most linked to the change, by name, and how many more. */
  entries: { names: string[]; more: number };
}

/**
 * The change's own code by kind, where it is, its tests apart, and the unchanged code that calls
 * or uses it. Packages and untraced calls are no part of it (decision 1249).
 */
export function touches(graph: Graph): Touches {
  const own = (n: GraphNode) => n.kind !== 'external' && n.kind !== 'unknown';
  const fileOf = (n: GraphNode) => groupOf(n).file ?? '';
  const changed = graph.nodes.filter((n) => own(n) && n.status !== 'unchanged');
  const code = changed.filter((n) => !isTestFile(fileOf(n)));
  const tests = changed.filter((n) => isTestFile(fileOf(n)));

  const byWord = new Map<string, { count: number; words: readonly [string, string] }>();
  for (const node of code) {
    const words = KIND_WORDS.get(kindWord(node)) ?? (['symbol', 'symbols'] as const);
    const entry = byWord.get(words[1]) ?? { count: 0, words };
    entry.count += 1;
    byWord.set(words[1], entry);
  }
  const what = listWords(
    [...byWord.values()]
      .sort((a, b) => b.count - a.count)
      .map(({ count, words }) => `${count} ${count === 1 ? words[0] : words[1]}`),
  );

  const projects = graph.projects ?? [];
  const held = new Set<string>();
  for (const node of code) {
    const project = projectOf(fileOf(node), projects);
    if (project) held.add(project.name);
  }

  // Unchanged code, not tests, linked to a changed symbol that is not a test: who calls or uses it.
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const changedCode = new Set(code.map((n) => n.id));
  const reach = new Map<string, Set<string>>();
  for (const edge of graph.edges) {
    if (!changedCode.has(edge.to)) continue;
    const from = nodes.get(edge.from);
    if (!from || !own(from) || from.status !== 'unchanged' || isTestFile(fileOf(from))) continue;
    const linked = reach.get(from.id) ?? new Set<string>();
    linked.add(edge.to);
    reach.set(from.id, linked);
  }
  const ranked = [...reach]
    .map(([id, linked]) => ({ name: label(nodes.get(id) as GraphNode), links: linked.size }))
    .sort((a, b) => b.links - a.links || a.name.localeCompare(b.name));
  const names = [...new Set(ranked.map((r) => r.name))];

  return {
    what,
    projects: held.size >= 2 ? [...held].sort() : [],
    files: new Set(code.map(fileOf)).size,
    tests: { symbols: tests.length, files: new Set(tests.map(fileOf)).size },
    places: reach.size,
    entries: { names: names.slice(0, ENTRIES), more: Math.max(0, names.length - ENTRIES) },
  };
}

/**
 * `touches` as the band's two sentences (V119, short). Tests by their files: a changed symbol of a
 * test file is as often a helper as a test.
 */
export function touchesWords(t: Touches): string[] {
  const where =
    t.projects.length > 0 ? `in ${listWords(t.projects)}` : `in ${plural(t.files, 'file')}`;
  const tests = t.tests.symbols > 0 ? `tests in ${plural(t.tests.files, 'file')}` : '';
  const first = t.what
    ? `It changes ${t.what} ${where}${tests && `, and ${tests}`}.`
    : tests
      ? `It changes ${tests}, and no other code.`
      : 'It changes no code Symbiote reads.';
  if (t.places === 0) return [first, 'No unchanged code calls or uses it.'];
  return [
    first,
    t.places === 1
      ? '1 unchanged place calls or uses it.'
      : `${t.places} unchanged places call or use it.`,
  ];
}

/** Those unchanged places by name, the most linked first: the second sentence's tooltip. */
export function entriesWords({ entries }: Touches): string | undefined {
  if (entries.names.length === 0) return undefined;
  return listWords([...entries.names, ...(entries.more > 0 ? [`${entries.more} more`] : [])]);
}

/** What to check first: the worst finding the Findings tab lists, or the notes in one line. */
export type CheckFirst = { finding: Finding } | { words: string };

/**
 * The tab's first error, else its first warning (as `riskiest`, V109); without either, one line:
 * "No errors or warnings." with the notes listed and the settled changes folded (V100).
 */
export function checkFirst(shown: readonly Finding[], folds: readonly FindingFold[]): CheckFirst {
  const worst =
    shown.find((f) => f.severity === 'error') ?? shown.find((f) => f.severity === 'warning');
  if (worst) return { finding: worst };
  const notes = shown.filter((f) => f.severity === 'info').length;
  const settled = folds.reduce((n, fold) => n + fold.findings.length, 0);
  if (notes === 0 && settled === 0) return { words: 'No findings.' };
  const parts = [
    ...(notes > 0 ? [plural(notes, 'note')] : []),
    ...(settled > 0
      ? [
          settled === 1
            ? '1 signature change that needs nothing updated'
            : `${settled} signature changes that need nothing updated`,
        ]
      : []),
  ];
  return { words: `No errors or warnings. ${listWords(parts)}.` };
}
