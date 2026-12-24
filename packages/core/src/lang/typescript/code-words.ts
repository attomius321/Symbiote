// Code and texts as words (V120, decision 1307): two versions of what a test expects are compared by
// them, so that another layout is no difference.
import { ts } from 'ts-morph';

export interface Word {
  text: string;
  /** White space stood before it. */
  space: boolean;
}

/** A word in any language, or one sign. */
const WORD = /(\s*)([\p{L}\p{M}\p{N}_]+|\S)/gu;

/** A text as words; `space`: some stood before it. */
export const textWords = (text: string, space = false): Word[] =>
  [...text.matchAll(WORD)].map(([, before, word = ''], i) => ({
    text: word,
    space: before !== '' || (i === 0 && space),
  }));

/** Code as words: comments and a list's last comma gone, a string in its own words. */
export function codeWords(node: ts.Node, source: ts.SourceFile): Word[] {
  const words: Word[] = [];
  let end = node.getStart(source);
  const visit = (at: ts.Node): void => {
    const children = at.getChildren(source).filter((child) => !ts.isJSDoc(child));
    if (children.at(-1)?.kind === ts.SyntaxKind.CommaToken) children.pop();
    if (children.length > 0) return children.forEach(visit);
    const from = at.getStart(source);
    const text = source.text.slice(from, at.end);
    // An empty list.
    if (text === '') return;
    // `[` and its list on lines of their own read as on one.
    const isAtBracket = /^[\])]$/.test(text) || /^[[(]$/.test(words.at(-1)?.text ?? '');
    const space = from > end && !isAtBracket;
    words.push(...(isText(at) ? textWords(text, space) : [{ text, space }]));
    end = at.end;
  };
  visit(node);
  return words;
}

const isText = (node: ts.Node) =>
  ts.isStringLiteralLike(node) ||
  ts.isTemplateHead(node) ||
  ts.isTemplateMiddleOrTemplateTail(node) ||
  ts.isRegularExpressionLiteral(node) ||
  ts.isJsxText(node);

/** The code of some nodes as a list: `a, b`. */
export const listWords = (nodes: readonly ts.Node[], source: ts.SourceFile): Word[] =>
  nodes.flatMap((node, i) =>
    i === 0
      ? codeWords(node, source)
      : [{ text: ',', space: false }, ...spaced(codeWords(node, source))],
  );

/** With white space before them. */
export const spaced = ([first, ...rest]: readonly Word[]): Word[] =>
  first ? [{ ...first, space: true }, ...rest] : [];

export const joined = (words: readonly Word[]) =>
  words.map((w) => (w.space ? ' ' : '') + w.text).join('');

/** Whether two codes read the same, however they are laid out. */
export const isSame = (a: readonly Word[], b: readonly Word[]) =>
  a.length === b.length && a.every((w, i) => w.text === b[i]?.text);
