import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// V119: a Mac app's words have the typographic apostrophe (Don’t Save). Until then the viewer's had
// 202 straight ones and 51 typographic, both in one sentence at places.
const SRC = new URL('../src/', import.meta.url);
/** The brief's own words, which the agent is given as the person's: not the page's. */
const GIVEN = ['workspaces/brief.ts: "the project\'s checks pass"'];

/** A straight apostrophe inside a word, or after a plural's s. */
const STRAIGHT =
  /(?<=[\p{L}\p{N}])'(?=\p{Ll})|^'(?=(?:s|re|ll|ve|d|t)\b)|(?<=s)'(?=[\s.,;:!?)”]|$)/u;

/** The words of a source with one: its strings, its templates' parts and its JSX text. */
function straight(file: string): string[] {
  const text = readFileSync(new URL(file, SRC), 'utf8');
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) {
      const words = node.text.replaceAll('&apos;', "'");
      if (STRAIGHT.test(words)) found.push(`${file}: ${words.trim()}`);
    } else if (
      (ts.isStringLiteralLike(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddleOrTemplateTail(node)) &&
      STRAIGHT.test(node.text)
    ) {
      found.push(`${file}: "${node.text}"`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe('apostrophes (V119)', () => {
  it('are typographic in every word the viewer says', () => {
    const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .map((file) => file.replaceAll('\\', '/'))
      .filter((file) => /\.tsx?$/.test(file));
    expect(files.length).toBeGreaterThan(200);
    expect(files.flatMap(straight)).toEqual(GIVEN);
  });
});
