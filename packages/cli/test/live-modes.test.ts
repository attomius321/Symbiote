// Normal mode's Live wires and Hive's, kept apart (V117b, decision 1230; the viewer's half is
// `packages/viewer/test/live-modes.test.ts`, V117a): a change to one part's wires cannot reach the
// other's. Every `normal-live-*` file is found by its name: a new one is checked too.
import { readdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const CLI = fileURLToPath(new URL('../src/', import.meta.url));
const CORE = fileURLToPath(new URL('../../core/src/', import.meta.url));

/** Every module a file imports or re-exports, types and dynamic imports included, with its line. */
function importsOf(file: string, source: string): { specifier: string; line: number }[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const out: { specifier: string; line: number }[] = [];
  const visit = (node: ts.Node) => {
    let specifier: ts.Expression | undefined;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      specifier = node.moduleSpecifier;
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0]
    ) {
      specifier = node.arguments[0];
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      specifier = node.argument.literal;
    }
    if (specifier && ts.isStringLiteralLike(specifier)) {
      const line = sf.getLineAndCharacterOfPosition(specifier.getStart()).line + 1;
      out.push({ specifier: specifier.text, line });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** A module's own name: `./hive-record.js` → `hive-record`. */
const nameOf = (specifier: string) => basename(specifier).replace(/\.(js|ts)$/, '');

/** Each import of `file` (in `dir`) that `refused` names, as `file:line specifier`. */
function refusedImports(dir: string, file: string, refused: (name: string) => boolean): string[] {
  return importsOf(file, readFileSync(`${dir}${file}`, 'utf8'))
    .filter(({ specifier }) => refused(nameOf(specifier)))
    .map(({ specifier, line }) => `${file}:${line} ${specifier}`);
}

/** Hive's wires and their read, and any module of Hive's (`hive-*`). */
const isHiveWires = (name: string) =>
  name === 'live-wires' || name === 'live-read' || /^hive-/.test(name);

const NORMAL = readdirSync(CLI).filter((file) => /^normal-live-.*\.ts$/.test(file));

describe("normal mode's Live wires and Hive's, apart (V117b)", () => {
  it('finds the normal part’s files', () => {
    expect(NORMAL).toEqual(['normal-live-read.ts', 'normal-live-wires.ts']);
  });

  it("no normal-live-* file imports Hive's wires, their read or any hive-* module", () => {
    expect(NORMAL.flatMap((file) => refusedImports(CLI, file, isHiveWires))).toEqual([]);
  });

  it('neither of Hive’s live-wires.ts and live-read.ts imports a normal-live-* module', () => {
    const normal = (name: string) => /^normal-live/.test(name);
    expect(
      ['live-wires.ts', 'live-read.ts'].flatMap((file) => refusedImports(CLI, file, normal)),
    ).toEqual([]);
  });

  it("core's normal-live.ts imports neither Hive's live.ts nor any hive* module", () => {
    const hive = (name: string) => name === 'live' || /^hive/.test(name);
    expect(refusedImports(CORE, 'normal-live.ts', hive)).toEqual([]);
  });

  it('sees every kind of import, so a type or a dynamic one cannot slip by', () => {
    const source = [
      "import { a } from './live-wires.js';",
      "import type { B } from './hive-record.js';",
      "export { c } from './live-read.js';",
      "type D = import('./hive-live.js').D;",
      "const e = await import('./live-wires.js');",
      "import { f } from './live-words.js';",
    ].join('\n');
    expect(
      importsOf('x.ts', source)
        .filter(({ specifier }) => isHiveWires(nameOf(specifier)))
        .map(({ line }) => line),
    ).toEqual([1, 2, 3, 4, 5]);
  });
});
