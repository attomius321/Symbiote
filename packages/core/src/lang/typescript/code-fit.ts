// How a change fits the code round it (V120, decision 1307): functions that are another one's copy,
// exports nothing uses, new rings of imports, new packages. Read from the text of the files.
import { posix } from 'node:path';
import { ts } from 'ts-morph';
import type { CheckFacts } from '../../to-check.js';
import { parseCode } from './breaks.js';
import { hasModifier } from './syntax.js';

export interface CodeTree {
  /** Every source file of the head, tests apart, by its path. */
  head: ReadonlyMap<string, string>;
  /** The changed ones as they were, by their path then; deleted ones too. */
  base: ReadonlyMap<string, string>;
  /** The head's changed files. */
  changed: ReadonlySet<string>;
  /** The workspace's packages: a name, and the file it stands for. */
  packages: ReadonlyMap<string, string>;
  /** Where a moved file was. */
  moved: ReadonlyMap<string, string>;
}

/** Shorter functions look alike without being copies. */
const LEAST = 45;
/** Words in a row that are compared. */
const RUN = 5;
/**
 * How much of the shorter one the two share. In 66 merges here the 22 pairs over it were copies;
 * under it came pairs that only look alike, two icons or `turnOn` and `turnOff`.
 */
const ALIKE = 0.8;

export function codeFit(tree: CodeTree): Pick<CheckFacts, 'copies' | 'unused' | 'cycles'> {
  return { copies: copies(tree), unused: unusedExports(tree), cycles: newCycles(tree) };
}

interface OwnFunction {
  path: string;
  name: string;
  line: number;
  /** Where it stands in its file. */
  at: { pos: number; end: number };
  words: number;
  runs: Set<string>;
  body: string;
}

function functionsOf(path: string, text: string): OwnFunction[] {
  const source = parseCode(path, text);
  const found: OwnFunction[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isFunctionLike(node) && 'body' in node && node.body) {
      const { parent } = node;
      const holder = ts.isVariableDeclaration(parent) ? parent.name : node.name;
      const name = holder?.getText(source);
      const words = name ? wordsOf(node.body, source) : [];
      if (name && words.length >= LEAST) {
        const starts = words.slice(RUN - 1);
        const runs = new Set(starts.map((_, i) => words.slice(i, i + RUN).join(' ')));
        const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
        const at = { pos: node.pos, end: node.end };
        found.push({ path, name, line, at, words: words.length, runs, body: words.join(' ') });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** A node's own tokens: comments and layout apart. */
function wordsOf(node: ts.Node, source: ts.SourceFile): string[] {
  const words: string[] = [];
  const visit = (n: ts.Node): void => {
    const children = n.getChildren(source);
    if (children.length === 0) {
      const text = n.getText(source);
      if (text) words.push(text);
    } else children.forEach(visit);
  };
  visit(node);
  return words;
}

/** New functions that share most of their code with one that stands elsewhere. */
function copies({ head, base, changed }: CodeTree): CheckFacts['copies'] {
  const known = new Set(
    [...base].flatMap(([path, text]) => functionsOf(path, text)).map((f) => f.body),
  );
  const fresh = [...changed]
    .flatMap((path) => functionsOf(path, head.get(path) ?? ''))
    .filter((f) => !known.has(f.body));
  if (fresh.length === 0) return [];
  const holding = new Map<string, number[]>();
  for (const [i, f] of fresh.entries())
    for (const run of f.runs) holding.set(run, [...(holding.get(run) ?? []), i]);
  const best: ({ share: number; of: OwnFunction } | undefined)[] = [];
  for (const [path, text] of head)
    for (const other of functionsOf(path, text)) {
      const shared = new Map<number, number>();
      for (const run of other.runs)
        for (const i of holding.get(run) ?? []) shared.set(i, (shared.get(i) ?? 0) + 1);
      for (const [i, n] of shared) {
        const f = fresh[i];
        if (!f || holds(f, other) || holds(other, f)) continue;
        if (other.words < f.words * 0.6 || other.words > f.words * 1.7) continue;
        const share = n / Math.min(f.runs.size, other.runs.size);
        if (share >= ALIKE && share > (best[i]?.share ?? 0)) best[i] = { share, of: other };
      }
    }
  const site = ({ path, line, name }: OwnFunction) => ({ path, line, code: name });
  const told = new Set<string>();
  return fresh.flatMap((f, i) => {
    const of = best[i]?.of;
    // Two new ones alike are one finding.
    if (!of || told.has(`${of.path}:${of.line}`)) return [];
    told.add(`${f.path}:${f.line}`);
    return [{ ...site(f), of: site(of) }];
  });
}

/** One stands inside the other, or is it. */
const holds = (a: OwnFunction, b: OwnFunction) =>
  a.path === b.path && a.at.pos <= b.at.pos && b.at.end <= a.at.end;

/** What imports a module, for something of it; and what takes it whole. */
const IMPORTS = /\b(?:from|import)\s*['"]([^'"]+)['"]/g;
const WHOLE = /(?:\b(?:import|require)\s*\(|\*\s*(?:as\s+[\w$]+\s*)?from)\s*['"]([^'"]+)['"]/g;

/**
 * New exports whose name stands nowhere else, where one can see who takes what: of a module that
 * others import. What a package gives away is for others, whoever has a module whole may take
 * anything of it, and one that nothing imports is loaded by its place: a framework's page, a script.
 */
function unusedExports({ head, base, changed, packages }: CodeTree): CheckFacts['unused'] {
  const before = new Set([...base].flatMap(([p, text]) => exportsOf(p, text).map((e) => e.name)));
  const filesOf = (specifiers: RegExp) =>
    new Set(
      [...head].flatMap(([path, text]) =>
        [...text.matchAll(specifiers)].map(([, to = '']) => resolveImport(head, path, to)),
      ),
    );
  const [imported, given] = [filesOf(IMPORTS), filesOf(WHOLE)];
  for (const entry of packages.values()) given.add(entry);
  const names = new Map<string, number>();
  const count = (text: string) => {
    for (const [word] of text.matchAll(/[\p{ID_Start}$_][\p{ID_Continue}$]*/gu))
      names.set(word, (names.get(word) ?? 0) + 1);
  };
  const fresh = [...changed].flatMap((path) =>
    !imported.has(path) || given.has(path) || isEntry(path)
      ? []
      : exportsOf(path, head.get(path) ?? '')
          .filter((e) => !before.has(e.name))
          .map((e) => ({ path, ...e })),
  );
  if (fresh.length === 0) return [];
  for (const text of head.values()) count(text);
  return fresh
    .filter((e) => (names.get(e.name) ?? 0) <= 1)
    .map(({ path, line, name }) => ({ path, line, code: name }));
}

/** A file others come in by: what it exports is for them. */
const isEntry = (path: string) => /(?:^|\/)(?:index|main|mod)\.[cm]?[jt]sx?$/.test(path);

function exportsOf(path: string, text: string): { name: string; line: number }[] {
  const source = parseCode(path, text);
  const found: { name: string; line: number }[] = [];
  const add = (name: ts.Node) => {
    if (!ts.isIdentifier(name)) return;
    const line = source.getLineAndCharacterOfPosition(name.getStart(source)).line + 1;
    found.push({ name: name.text, line });
  };
  for (const node of source.statements) {
    if (!hasModifier(node, ts.SyntaxKind.ExportKeyword)) continue;
    if (hasModifier(node, ts.SyntaxKind.DefaultKeyword)) continue;
    if (ts.isVariableStatement(node)) node.declarationList.declarations.forEach((d) => add(d.name));
    else if ('name' in node && node.name) add(node.name as ts.Node);
  }
  return found;
}

/** Files that import each other in a ring, where they did not before; types apart. */
function newCycles({ head, base, changed, packages, moved }: CodeTree): string[][] {
  const old = new Map([...head].filter(([path]) => !changed.has(path)).concat([...base]));
  const [was, is] = [linksOf(old, packages), linksOf(head, packages)];
  const pathThen = (path: string) => moved.get(path) ?? path;
  const found = new Map<string, string[]>();
  for (const path of changed) {
    const ring = ringOf(path, is);
    const before = new Set(ringOf(pathThen(path), was));
    // A part of a ring that was there is no new one.
    if (ring.length > 1 && !ring.every((p) => before.has(pathThen(p))))
      found.set(ring.join('\n'), ring);
  }
  return [...found.values()];
}

/** What each file imports, and what imports it. */
interface Links {
  to: ReadonlyMap<string, readonly string[]>;
  from: ReadonlyMap<string, readonly string[]>;
}

function linksOf(files: ReadonlyMap<string, string>, packages: ReadonlyMap<string, string>): Links {
  const to = new Map<string, string[]>();
  const from = new Map<string, string[]>();
  for (const [path, text] of files) {
    const imported = importsOf(text).flatMap(
      (name) => resolveImport(files, path, name) ?? packages.get(name) ?? [],
    );
    to.set(path, imported);
    for (const file of imported) from.set(file, [...(from.get(file) ?? []), path]);
  }
  return { to, from };
}

/** The files that a file reaches by its imports and that reach it by theirs, itself among them; none
 * where it is in no ring. */
function ringOf(path: string, { to, from }: Links): string[] {
  const back = reached(path, from);
  return [...reached(path, to)].filter((file) => back.has(file)).sort();
}

function reached(start: string, links: ReadonlyMap<string, readonly string[]>): Set<string> {
  const found = new Set<string>();
  const left = [start];
  for (let at = left.pop(); at !== undefined; at = left.pop())
    for (const next of links.get(at) ?? [])
      if (!found.has(next)) {
        found.add(next);
        left.push(next);
      }
  return found;
}

/** What a file imports when it runs: `import type`, and an import of types alone, are gone by then. */
function importsOf(text: string): string[] {
  const statement = /^\s*(?:import|export)\s+(?!type\b)((?:[^'";]*?)\bfrom\s*)?['"]([^'"]+)['"]/gm;
  return [...text.matchAll(statement)].flatMap(([, what = '', to = '']) => {
    const named = /^\s*\{([^}]*)\}\s*from\s*$/.exec(what)?.[1];
    const types =
      named !== undefined &&
      named.trim() !== '' &&
      named.split(',').every((n) => !n.trim() || /^\s*type\s/.test(n));
    return types ? [] : [to];
  });
}

const ENDINGS = ['', '.ts', '.tsx', '.js', '.jsx', '.mts', '.cts', '.mjs', '.cjs'];

/** The file a relative import stands for: `./a.js` is `./a.ts` too, `./a` may be `./a/index.ts`. */
function resolveImport(
  files: ReadonlyMap<string, string>,
  from: string,
  to: string,
): string | undefined {
  if (!to.startsWith('.')) return undefined;
  const stem = posix.join(posix.dirname(from), to).replace(/\.[cm]?jsx?$/, '');
  return [stem, posix.join(stem, 'index')]
    .flatMap((path) => ENDINGS.map((ending) => path + ending))
    .find((path) => files.has(path));
}

/** Packages some `package.json` of the head asks for and none did before, by name; not the project's
 * own. */
export function newPackages(base: readonly string[], head: readonly string[]): string[] {
  const [before, now] = [base.map(manifestOf), head.map(manifestOf)];
  const known = new Set([...before.flatMap(askedBy), ...now.map((manifest) => manifest.name)]);
  return [...new Set(now.flatMap(askedBy))].filter((name) => !known.has(name)).sort();
}

const ASKED = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const askedBy = (manifest: Record<string, unknown>) =>
  ASKED.flatMap((key) => Object.keys(manifest[key] ?? {}));

function manifestOf(text: string): Record<string, unknown> {
  try {
    return (JSON.parse(text) as Record<string, unknown> | null) ?? {};
  } catch {
    return {};
  }
}
