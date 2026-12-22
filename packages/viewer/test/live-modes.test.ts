// Live's engine and Hive's Live, kept apart (V117a, decision 1226): no engine file imports a Hive
// module, types included, nor holds one of Hive's names as a string literal, so a change for
// another mode cannot reach Hive's values. Every file of `src/live/` is the engine's or Hive's,
// listed here by name: a new file joins one list. V117c: normal mode's page (`src/normal-live/`)
// imports from `src/live/` only the engine's files, and nothing of `src/live/` imports it but the
// route that picks the page by mode (`LiveRoute.tsx`).
import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { LIVE_SHARED, LIVE_STATIONS, type WorkspaceSummary } from '@symbiote/core';
import { liveMode } from '../src/live/LiveRoute.js';

const LIVE = fileURLToPath(new URL('../src/live/', import.meta.url));
const NORMAL = fileURLToPath(new URL('../src/normal-live/', import.meta.url));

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
  'live-last.ts',
  'live-hand-offs.ts',
  'live-shared-words.ts',
  'useLiveKeys.ts',
  'usePhaseNow.ts',
  'useSecond.ts',
  'LiveCanvas.tsx',
  'LiveFrame.tsx',
  'LiveNodes.tsx',
  'LiveWire.tsx',
  'LiveHover.tsx',
  'LiveSaid.tsx',
  'LivePicked.tsx',
  'LiveTools.tsx',
  // The canvas's stylesheet: listed, not read (its `data-participant` rules are Hive's look).
  'Live.css',
];

/** Hive's Live: its spec, its words, its groups, its cards, its stream part, its page. */
const HIVE = [
  'hive-live-spec.ts',
  'live-card.ts',
  'live-words.ts',
  'live-groups.ts',
  'live-hover.ts',
  'live-figures.ts',
  'LiveDetails.tsx',
  'LivePage.tsx',
  'useLive.ts',
];

/** The route that picks Hive's page or normal mode's (V117c): the one file that imports both. */
const ROUTE = ['LiveRoute.tsx'];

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
    const listed = new Set([...ENGINE, ...HIVE, ...ROUTE]);
    expect(files.filter((f) => !listed.has(f))).toEqual([]);
    expect([...listed].filter((f) => !files.includes(f))).toEqual([]);
    expect(ENGINE.filter((f) => HIVE.includes(f) || ROUTE.includes(f))).toEqual([]);
    expect(HIVE.filter((f) => ROUTE.includes(f))).toEqual([]);
  });
});

/** Each import or re-export of a module (`import type` and `import()` too), with its line. */
function importsOf(file: string, source: string): { specifier: string; line: number }[] {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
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
    if (specifier && ts.isStringLiteral(specifier)) {
      const line = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      out.push({ specifier: specifier.text, line });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** The `src/` file a relative import names, from the file at `at` (a path under `src/`). */
const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const target = (at: string, specifier: string): string | null =>
  specifier.startsWith('.')
    ? relative(SRC, resolve(dirname(join(SRC, at)), specifier)).replace(/\.js$/, '')
    : null;

/** What a file of normal mode's page must not import: Hive's, or a file of `src/live/` not the engine's. */
function normalProblems(at: string, source: string): string[] {
  const engine = new Set(ENGINE.map((f) => `live/${f.replace(/\.tsx?$/, '')}`));
  return importsOf(at, source).flatMap(({ specifier, line }) => {
    const name = basename(specifier).replace(/\.js$/, '');
    const to = target(at, specifier);
    const bad =
      specifier === '@symbiote/core/hive-words' ||
      /^hive/i.test(name) ||
      (to !== null && to.startsWith('live/') && !engine.has(to));
    return bad ? [`${at}:${line} imports ${specifier}`] : [];
  });
}

/** What a file of `src/live/` must not import: anything of normal mode's page. */
function liveProblems(at: string, source: string): string[] {
  return importsOf(at, source).flatMap(({ specifier, line }) =>
    target(at, specifier)?.startsWith('normal-live/') ? [`${at}:${line} imports ${specifier}`] : [],
  );
}

/** Every `.ts` and `.tsx` file under `dir`, as a path under `src/`. */
function sources(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => relative(SRC, join(dir, f)))
    .sort();
}

describe("normal mode's page and Hive's Live import each other only through the route (V117c)", () => {
  it('src/normal-live/ imports from src/live/ only the engine, and nothing of Hive', () => {
    const files = sources(NORMAL);
    expect(files.length).toBeGreaterThan(0);
    expect(files.flatMap((f) => normalProblems(f, readFileSync(join(SRC, f), 'utf8')))).toEqual([]);
  });

  it('nothing of src/live/ imports src/normal-live/ but the route', () => {
    const files = sources(LIVE).filter((f) => !ROUTE.includes(basename(f)));
    expect(files.flatMap((f) => liveProblems(f, readFileSync(join(SRC, f), 'utf8')))).toEqual([]);
  });

  it('the checks find what they look for', () => {
    const normal = normalProblems(
      'normal-live/example.ts',
      [
        "import type { LiveSpec } from '../live/live-spec.js';",
        "import { LiveCanvas } from '../live/LiveCanvas.js';",
        "import { groupWords } from '../live/live-words.js';",
        "import { HIVE_LIVE } from '../live/hive-live-spec.js';",
        "import { LivePage } from '../live/LivePage.js';",
        "import { LiveRoute } from '../live/LiveRoute.js';",
        "import { clockWords } from '../workspaces/hive-live.js';",
        "import { HIVE_WORDS } from '@symbiote/core/hive-words';",
        "import { useThread } from '../workspaces/ThreadTab.js';",
        "const later = () => import('../live/live-card.js');",
        "import { words } from './normal-live-words.js';",
      ].join('\n'),
    );
    expect(normal).toEqual([
      'normal-live/example.ts:3 imports ../live/live-words.js',
      'normal-live/example.ts:4 imports ../live/hive-live-spec.js',
      'normal-live/example.ts:5 imports ../live/LivePage.js',
      'normal-live/example.ts:6 imports ../live/LiveRoute.js',
      'normal-live/example.ts:7 imports ../workspaces/hive-live.js',
      'normal-live/example.ts:8 imports @symbiote/core/hive-words',
      'normal-live/example.ts:10 imports ../live/live-card.js',
    ]);
    const live = liveProblems(
      'live/example.ts',
      [
        "import { NormalLivePage } from '../normal-live/NormalLivePage.js';",
        "import type { NormalPick } from '../normal-live/normal-live-spec.js';",
        "import { liveLayout } from './live-layout.js';",
      ].join('\n'),
    );
    expect(live).toEqual([
      'live/example.ts:1 imports ../normal-live/NormalLivePage.js',
      'live/example.ts:2 imports ../normal-live/normal-live-spec.js',
    ]);
  });
});

describe('the route picks the page by mode (V117c, decision 1238)', () => {
  const hiveWorkspace = { hive: { step: 'writing' } } as unknown as WorkspaceSummary;
  const normalWorkspace = {} as WorkspaceSummary;
  const at = (over: Partial<Parameters<typeof liveMode>[0]>) =>
    liveMode({ hiveMode: false, hive: { on: false }, streamless: false, workspaces: [], ...over });

  it("Hive's page in Hive mode, the page's or the part's, or while a Hive workspace is open", () => {
    expect(at({ hiveMode: true, hive: null, workspaces: null })).toBe('hive');
    expect(at({ hive: { on: true } })).toBe('hive');
    expect(at({ workspaces: [hiveWorkspace] })).toBe('hive');
  });

  it("normal mode's page otherwise; neither until the list and the part are read", () => {
    expect(at({ workspaces: [normalWorkspace] })).toBe('normal');
    expect(at({ workspaces: null })).toBeNull();
    expect(at({ hive: null })).toBeNull();
    expect(at({ hive: null, streamless: true })).toBe('normal');
  });
});
