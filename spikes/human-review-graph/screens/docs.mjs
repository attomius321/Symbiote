// A symbol's own words: the first sentence of the doc comment right above its declaration, read
// from git at the side's commit (head for what exists now, base for what was removed).
import { execFileSync } from 'node:child_process';
import { root } from './lib.mjs';

const files = new Map();
function source(sha, file) {
  const key = `${sha}:${file}`;
  if (!files.has(key)) {
    try {
      files.set(key, execFileSync('git', ['show', key], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n'));
    } catch {
      files.set(key, null);
    }
  }
  return files.get(key);
}

/** The first sentence of a JSDoc block or `//` lines ending on the line above `line` (1-based). */
export function leadingDoc(lines, line) {
  let i = line - 2;
  while (i >= 0 && /^\s*@\w/.test(lines[i])) i--; // decorators
  if (i < 0) return null;
  let text = null;
  if (/\*\/\s*$/.test(lines[i])) {
    let j = i;
    while (j >= 0 && !/\/\*\*/.test(lines[j])) j--;
    if (j < 0) return null;
    text = lines
      .slice(j, i + 1)
      .join(' ')
      .replace(/\/\*\*|\*\//g, ' ')
      .replace(/^\s*\*\s?/gm, ' ')
      .replace(/\s\*\s/g, ' ');
  } else if (/^\s*\/\/(?!\/)/.test(lines[i])) {
    let j = i;
    while (j > 0 && /^\s*\/\/(?!\/)/.test(lines[j - 1])) j--;
    text = lines.slice(j, i + 1).map((l) => l.replace(/^\s*\/\/\s?/, '')).join(' ');
  }
  if (!text) return null;
  text = text
    .replace(/\{@link\s+([^}|]+)(?:\|[^}]*)?\}/g, '$1')
    .replace(/@\w+[\s\S]*$/, '') // tags end the description
    .replace(/\s+/g, ' ')
    .trim();
  // The first sentence: up to a full stop followed by a space and a capital, or the end.
  const m = /^(.+?[.!?])(?=\s+[A-Z(`"]|$)/.exec(text);
  const first = (m ? m[1] : text).trim();
  return first.length > 3 ? first : null;
}

/** A node's doc sentence, at head if it exists there, else at base. */
export function docOf(graph, node) {
  const side = node.head ? 'head' : 'base';
  const at = node[side];
  if (!at || node.kind === 'module' || node.kind === 'external' || node.kind === 'unknown') return null;
  const sha = side === 'head' ? graph.revisions.head.sha : graph.revisions.from ?? graph.revisions.base.sha;
  const lines = source(sha, at.file);
  return lines ? leadingDoc(lines, at.range.start.line) : null;
}
