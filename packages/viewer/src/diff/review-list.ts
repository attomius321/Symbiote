// A review's one list (V119, decision 1254): under each of the change's files its findings and its
// comments, and each finding on its line of the file's diff. Pure: `Sidebar.tsx` and `FilesPage.tsx`
// draw it.
import type { Finding, Graph, GraphNode, ReviewFile } from '@symbiote/core';
import type { Draft } from './comments.js';
import type { DiffRow } from './detail.js';
import { anchorKey, firstChangedRow, symbolFocus } from './file-diff.js';
import { findingMessage } from './finding-message.js';

/** The rows of `files` by path, a renamed file's by its old path too; a row's own path wins. */
function rowsByPath(files: readonly ReviewFile[]): Map<string, string> {
  const rows = new Map<string, string>();
  for (const file of files) if (file.previousPath) rows.set(file.previousPath, file.path);
  for (const file of files) rows.set(file.path, file.path);
  return rows;
}

/** The file a symbol is in: the head's, or the base's for a removed one; else its id's. */
const fileOfSymbol = (id: string, node: GraphNode | undefined): string =>
  (node?.head ?? node?.base)?.file ?? id.slice(0, id.indexOf('#'));

function push<T>(map: Map<string, T[]>, key: string, value: T): void {
  const held = map.get(key);
  if (held) held.push(value);
  else map.set(key, [value]);
}

/**
 * The findings under each file, by its path, in the order given (`foldFindings`: worst first). A file
 * that is not listed has none: a finding's symbol is a changed one, in a changed file.
 */
export function findingsByFile(
  files: readonly ReviewFile[],
  graph: Graph,
  findings: readonly Finding[],
): Map<string, Finding[]> {
  const under = new Map<string, Finding[]>();
  if (findings.length === 0) return under;
  const rows = rowsByPath(files);
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  for (const finding of findings) {
    const row = rows.get(fileOfSymbol(finding.symbol, nodes.get(finding.symbol)));
    if (row !== undefined) push(under, row, finding);
  }
  return under;
}

/** The listed file that holds the symbol `id`, by its path: the row to show it on. */
export function fileHolding(files: readonly ReviewFile[], graph: Graph, id: string): string | null {
  const node = graph.nodes.find((n) => n.id === id);
  return rowsByPath(files).get(fileOfSymbol(id, node)) ?? null;
}

/**
 * The comments under each file, by its path: where their line is, else where their symbol is, else
 * where their line was; `rest`, those in no file listed (a symbol of a file that did not change).
 */
export function draftsByFile(
  files: readonly ReviewFile[],
  graph: Graph,
  drafts: readonly Draft[],
): { under: Map<string, Draft[]>; rest: Draft[] } {
  const under = new Map<string, Draft[]>();
  const rest: Draft[] = [];
  if (drafts.length === 0) return { under, rest };
  const rows = rowsByPath(files);
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  for (const draft of drafts) {
    const { anchor, symbol, was } = draft;
    const row = anchor
      ? files.find((file) => anchorKey(file, anchor) !== null)?.path
      : symbol !== undefined
        ? rows.get(fileOfSymbol(symbol, nodes.get(symbol)))
        : was && rows.get(was.path);
    if (row === undefined) rest.push(draft);
    else push(under, row, draft);
  }
  return { under, rest };
}

/** A finding's message in parts: the names it is about are code, the rest words. */
export interface FindingPart {
  text: string;
  code: boolean;
}

/** A name in code: an identifier, a member after its class's, a private one's `#` too. */
const NAME = /([A-Za-z_$][\w$]*(?:\.#?[\w$]+)*)/;

/** A finding's message as a page says it (or `message`, said of it) cut at the names of its symbols. */
export function findingParts(
  finding: Pick<Finding, 'symbol' | 'related' | 'message'>,
  message = finding.message,
): FindingPart[] {
  const names = new Set([finding.symbol, ...finding.related].map(nameIn));
  const parts: FindingPart[] = [];
  findingMessage(message)
    .split(NAME)
    .forEach((text, i) => {
      if (text === '') return;
      // Every other piece is what NAME caught.
      const code = i % 2 === 1 && names.has(text);
      const last = parts.at(-1);
      if (!code && last && !last.code) last.text += text;
      else parts.push({ text, code });
    });
  return parts;
}

/** A symbol's name in core's messages: its id after the file. */
const nameIn = (id: string): string => id.slice(id.indexOf('#') + 1);

/**
 * A finding beside the symbol it is on, on its line or under its name: "It was removed …". One that
 * starts with another name (a rename's old one) is said whole.
 */
export function aboutIt(finding: Pick<Finding, 'symbol' | 'message'>): string {
  const name = `${nameIn(finding.symbol)} `;
  return finding.message.startsWith(name)
    ? `It ${finding.message.slice(name.length)}`
    : finding.message;
}

/**
 * A finding on the line of its symbol in the diff, where room is short: "Removed but still used by …".
 * One said whole (`aboutIt`) stays whole.
 */
export function onItsLine(finding: Pick<Finding, 'symbol' | 'message'>): string {
  const about = findingMessage(aboutIt(finding));
  if (about === findingMessage(finding.message)) return about;
  const words = about.replace(/^It (?:is |was )?/, '').replace(' but is still ', ' but still ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The findings of a file by the row they stand on: the first changed line of their symbol, as `g`
 * from the graph goes to it (V104). One whose symbol has no line in the diff has no row.
 */
export function findingsByRow(
  rows: readonly DiffRow[],
  file: ReviewFile,
  graph: Graph,
  findings: readonly Finding[],
): Map<string, Finding[]> {
  const byRow = new Map<string, Finding[]>();
  if (findings.length === 0 || rows.length === 0) return byRow;
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  for (const finding of findings) {
    const node = nodes.get(finding.symbol);
    const focus = node && symbolFocus(node, [file]);
    const key = focus && 'symbol' in focus ? firstChangedRow(rows, focus.symbol) : null;
    if (key !== null) push(byRow, key, finding);
  }
  return byRow;
}
