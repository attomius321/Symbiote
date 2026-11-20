// Live's engine and Hive's Live, kept apart (V117a, decision 1226): no engine file imports a Hive
// module, types included, nor holds one of Hive's names as a string literal, so a change for
// another mode cannot reach Hive's values. Every file of `src/live/` is the engine's or Hive's,
// listed here by name: a new file joins one list. V117c's normal-mode page adds its own checks.
import { readdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { LIVE_SHARED, LIVE_STATIONS } from '@symbiote/core';

const LIVE = fileURLToPath(new URL('../src/live/', import.meta.url));

/** Live's engine: it draws whatever participants and stations a mode's `LiveSpec` passes. */
const ENGINE = [
  'live-spec.ts',
  'live-layout.ts',
  'live-flow.ts',
  'live-age.ts',
  'live-chips.ts',
  'live-view.ts',
  'live-pick.ts',
  'live-keys.ts',
  'useLiveKeys.ts',
  'useSecond.ts',
  'LiveCanvas.tsx',
  'LiveNodes.tsx',
  'LiveWire.tsx',
  'LiveHover.tsx',
  'LiveSaid.tsx',
  // The canvas's stylesheet: listed, not read (its `data-participant` rules are Hive's look).
  'Live.css',
];

/** Hive's Live: its spec, its words, its groups, its cards, its stream part, its page. */
const HIVE = [
  'hive-live-spec.tsx',
  'live-card.ts',
  'live-words.ts',
  'live-groups.ts',
  'live-hover.ts',
  'live-figures.ts',
  'LiveDetails.tsx',
  'LivePage.tsx',
  'useLive.ts',
];

/** Hive's names: its participants and its stations, as core lists them. */
const HIVE_NAMES: ReadonlySet<string> = new Set([...LIVE_SHARED, ...LIVE_STATIONS]);

/** A module of Hive's: one of Hive's files here, or any module named `hive…` anywhere. */
function isHiveModule(specifier: string): boolean {
  if (specifier === '@symbiote/core/hive-words') return true;
  const name = basename(specifier).replace(/\.js$/, '');
  if (/^hive/i.test(name)) return true;
  if (!specifier.startsWith('./')) return false;
  return HIVE.some((file) => file.replace(/\.tsx?$/, '') === name);
}

/** What an engine file must not hold: each Hive import, and each of Hive's names as a literal. */
function problemsOf(file: string, source: string): string[] {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
  const out: string[] = [];
  const specifiers = new Set<ts.Node>();
  const at = (node: ts.Node) =>
    `${file}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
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
    if (specifier && ts.isStringLiteral(specifier)) {
      specifiers.add(specifier);
      if (isHiveModule(specifier.text)) out.push(`${at(node)} imports ${specifier.text}`);
    }
    if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      !specifiers.has(node) &&
      HIVE_NAMES.has(node.text)
    ) {
      out.push(`${at(node)} holds '${node.text}'`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

describe("Live's engine holds nothing of Hive's", () => {
  it.each(ENGINE.filter((f) => /\.tsx?$/.test(f)))('%s', (file) => {
    expect(problemsOf(file, readFileSync(`${LIVE}${file}`, 'utf8'))).toEqual([]);
  });

  it('the check finds what it looks for', () => {
    const found = problemsOf(
      'example.ts',
      [
        "import type { LiveTone } from './live-words.js';",
        "import { clockWords } from '../workspaces/hive-live.js';",
        "export { HIVE_LIVE } from './hive-live-spec.js';",
        "import { useLiveHive } from './useLive.js';",
        "import { SaidLine } from './LiveDetails.js';",
        "import { HIVE_WORDS } from '@symbiote/core/hive-words';",
        "const later = () => import('./live-card.js');",
        "type Core = 'hive';",
        'const end = `request`;',
        "if (name === 'merge-queue') go();",
        "import { useLiveKeys } from './useLiveKeys.js';",
        "const fine = ['core', 'group', 'p:hive'];",
      ].join('\n'),
    );
    expect(found).toEqual([
      'example.ts:1 imports ./live-words.js',
      'example.ts:2 imports ../workspaces/hive-live.js',
      'example.ts:3 imports ./hive-live-spec.js',
      'example.ts:4 imports ./useLive.js',
      'example.ts:5 imports ./LiveDetails.js',
      'example.ts:6 imports @symbiote/core/hive-words',
      'example.ts:7 imports ./live-card.js',
      "example.ts:8 holds 'hive'",
      "example.ts:9 holds 'request'",
      "example.ts:10 holds 'merge-queue'",
    ]);
  });
});

describe('every file of src/live/ is listed', () => {
  it("as the engine's or Hive's, never both", () => {
    const files = readdirSync(LIVE).sort();
    const listed = new Set([...ENGINE, ...HIVE]);
    expect(files.filter((f) => !listed.has(f))).toEqual([]);
    expect([...listed].filter((f) => !files.includes(f))).toEqual([]);
    expect(ENGINE.filter((f) => HIVE.includes(f))).toEqual([]);
  });
});
