// New code that reaches out of the program, and checks a change switches off (V120, decision 1307).
import { ts } from 'ts-morph';
import type { CheckFacts, CodeSite } from '../../to-check.js';
import { parseCode } from './breaks.js';

type Reach = CheckFacts['reaches'][number]['kind'];

/** The names of what serves or connects, in Node's own modules. */
const SOCKETS =
  /^(?:request|get|connect|createConnection|createServer|createSecureServer|createSocket)$/;
/** Every function and class of a module, but for its errors and what asks for one: `isAxiosError`. */
const ALL = /^(?!is[A-Z]|\w*Error$)/;

/** What the functions and classes of some modules do, by their names there. */
const DOES: [modules: string, kind: Reach, names: RegExp][] = [
  ['fs', 'deletes', /^(?:rm|unlink|rmdir|truncate)(?:Sync)?$/],
  ['fs-extra', 'deletes', /^(?:rm|unlink|rmdir|truncate|remove|emptyDir)(?:Sync)?$/],
  ['rimraf del', 'deletes', ALL],
  ['child_process', 'runs', /^(?:(?:spawn|exec|execFile)(?:Sync)?|fork)$/],
  ['zx', 'runs', /^(?:\$|spawn(?:Sync)?)$/],
  ['execa cross-spawn tinyexec nano-spawn', 'runs', ALL],
  ['http https http2 net tls dgram', 'network', SOCKETS],
  ['axios got ky undici node-fetch cross-fetch ofetch ws', 'network', ALL],
];
const MODULES = new Map(
  DOES.flatMap(([modules, ...does]) => modules.split(' ').map((name) => [name, does] as const)),
);
const CONNECTS = new Set(['WebSocket', 'EventSource', 'XMLHttpRequest']);
const GLOBALS = new Set(['globalThis', 'window', 'self']);

const flat = (text: string) => text.replace(/\s+/g, ' ').trim();
const cut = (text: string) => (text.length > 120 ? `${text.slice(0, 119).trimEnd()}…` : text);

interface Source {
  path: string;
  text: string;
}

/**
 * What stands in `head` and did not in `base`, by its code: moved code is not new. Both are the
 * change's own files, tests apart.
 */
export function newReaches(
  base: readonly Source[],
  head: readonly Source[],
): Pick<CheckFacts, 'reaches' | 'silenced'> {
  return {
    reaches: added(base.flatMap(reachesOf), head.flatMap(reachesOf), (r) => `${r.kind} ${r.code}`),
    silenced: added(base.flatMap(silencedOf), head.flatMap(silencedOf), (s) => s.code),
  };
}

/** Those of `now` that no one of `was` stands for, one for one. */
function added<T>(was: readonly T[], now: readonly T[], key: (item: T) => string): T[] {
  const left = new Map<string, number>();
  for (const item of was) left.set(key(item), (left.get(key(item)) ?? 0) + 1);
  return now.filter((item) => {
    const n = left.get(key(item)) ?? 0;
    left.set(key(item), n - 1);
    return n <= 0;
  });
}

function reachesOf({ path, text }: Source): CheckFacts['reaches'] {
  const source = parseCode(path, text);
  const names = importedNames(source);
  const found: CheckFacts['reaches'] = [];
  // A configuration of tests and builds asks that rightly.
  const isConfig = /\.config\.[cm]?[jt]s$/.test(path);
  const visit = (node: ts.Node): void => {
    const kind = kindOf(node, names) ?? (!isConfig && asksForTests(node) ? 'tests' : undefined);
    if (kind) {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      found.push({ path, line, code: cut(flat(node.getText(source))), kind });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Where a file's own names come from: a module's, `name` the one it has there; or its own code. */
type Names = ReadonlyMap<string, { module: string; name?: string } | null>;

function kindOf(node: ts.Node, names: Names): Reach | undefined {
  const isNew = ts.isNewExpression(node);
  if (!isNew && !ts.isCallExpression(node) && !ts.isTaggedTemplateExpression(node))
    return undefined;
  const chain: string[] = [];
  let on: ts.Expression = ts.isTaggedTemplateExpression(node) ? node.tag : node.expression;
  for (; ts.isPropertyAccessExpression(on); on = on.expression) chain.unshift(on.name.text);
  if (!ts.isIdentifier(on)) return undefined;
  const origin = names.get(on.text);
  if (origin === undefined) {
    if (isNew) return CONNECTS.has(on.text) ? 'network' : undefined;
    const [first = '', ...more] = GLOBALS.has(on.text) ? chain : [on.text, ...chain];
    const called = [first, ...more].join('.');
    if (/^process\.(?:kill|exit|abort)$/.test(called)) return 'ends';
    return /^(?:fetch|navigator\.sendBeacon)$/.test(called) ? 'network' : undefined;
  }
  const [kind, does] = MODULES.get(origin?.module ?? '') ?? [];
  // A module's own name first: `import { spawn as start }`; else the last word of `fs.promises.rm`.
  return does?.test(chain.at(-1) ?? origin?.name ?? '') ? kind : undefined;
}

/** What a program has only where tests run it. */
const OF_TESTS =
  /^(?:(?:process|import\.meta)\.env\.(?:VITEST(?:_(?:WORKER|POOL)_ID)?|JEST_WORKER_ID|TEST_WORKER_INDEX)|import\.meta\.vitest|(?:window\.)?navigator\.webdriver|typeof(?:jest|vi))$/;
/** What is `'test'` there. */
const IS_TEST = /^(?:(?:process|import\.meta)\.env\.)?(?:NODE_ENV|MODE)$/;

/** `process.env?.['VITEST']` as `process.env.VITEST`. */
const dotted = (node: ts.Node) =>
  node
    .getText()
    .replace(/\s|\?(?=\.)/g, '')
    .replace(/\.?\[(['"])(\w+)\1\]/g, '.$2');

/** Whether some code asks if a test runs it: it may do something else then. */
function asksForTests(node: ts.Node): boolean {
  if (ts.isBinaryExpression(node)) {
    const sides = [node.left, node.right];
    return (
      /^[!=]==?$/.test(node.operatorToken.getText()) &&
      sides.some((side) => ts.isStringLiteralLike(side) && side.text === 'test') &&
      sides.some((side) => IS_TEST.test(dotted(side)))
    );
  }
  const isName = ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node);
  return (isName || ts.isTypeOfExpression(node)) && OF_TESTS.test(dotted(node));
}

/** The names a file imports or declares, whatever the block: a shadowed one is never a global. */
function importedNames(source: ts.SourceFile): Names {
  const names = new Map<string, { module: string; name?: string } | null>();
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      const module = moduleOf(node.moduleSpecifier);
      const { name, namedBindings: bound } = node.importClause ?? {};
      if (name) names.set(name.text, { module });
      if (bound && ts.isNamespaceImport(bound)) names.set(bound.name.text, { module });
      else
        for (const e of bound?.elements ?? [])
          names.set(e.name.text, { module, name: (e.propertyName ?? e.name).text });
    } else if (isNamed(node)) names.set(node.name.text, requiredFrom(node));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return names;
}

/** What gives a name to something in a file, but for its imports. */
const isNamed = (node: ts.Node): node is ts.NamedDeclaration & { name: ts.Identifier } =>
  (ts.isVariableDeclaration(node) ||
    ts.isParameter(node) ||
    ts.isFunctionDeclaration(node) ||
    ts.isClassDeclaration(node) ||
    ts.isBindingElement(node)) &&
  node.name !== undefined &&
  ts.isIdentifier(node.name);

/** `node:fs/promises` is `fs`. */
const moduleOf = (specifier: ts.Expression) =>
  ts.isStringLiteralLike(specifier)
    ? specifier.text.replace(/^node:/, '').replace(/^fs\/promises$/, 'fs')
    : '';

/** `const fs = require('fs')`, `const { rm } = await import('fs')`: as an import; else the file's own. */
function requiredFrom(node: ts.Node): { module: string; name?: string } | null {
  const part = ts.isBindingElement(node) ? node : undefined;
  const holder = part ? part.parent.parent : node;
  let given = ts.isVariableDeclaration(holder) ? holder.initializer : undefined;
  if (given && ts.isAwaitExpression(given)) given = given.expression;
  if (!given || !ts.isCallExpression(given)) return null;
  const [specifier] = given.arguments;
  if (!specifier || !/^(?:require|import)$/.test(given.expression.getText())) return null;
  const name = part && (part.propertyName ?? part.name).getText();
  return { module: moduleOf(specifier), ...(name ? { name } : {}) };
}

/** A comment's line that switches a check off, not one that speaks of it. */
const SILENCED =
  /^[\s/*]*(?:@ts-(?:ignore|expect-error|nocheck)|(?:es|ox)lint-disable|biome-ignore|tslint:disable)\b/m;

/** Lines whose comment switches a type or lint check off. */
function silencedOf({ path, text }: Source): CodeSite[] {
  const source = parseCode(path, text);
  const lines = text.split('\n');
  const found = new Set<number>();
  const visit = (node: ts.Node): void => {
    const children = node.getChildren(source).filter((child) => !ts.isJSDoc(child));
    if (children.length > 0) return children.forEach(visit);
    // `//` in a page's text is a text.
    if (ts.isJsxText(node)) return;
    for (const { pos, end } of commentsBefore(node, text))
      if (SILENCED.test(text.slice(pos, end)))
        found.add(source.getLineAndCharacterOfPosition(pos).line);
  };
  visit(source);
  return [...found].map((at) => ({ path, line: at + 1, code: cut(flat(lines[at] ?? '')) }));
}

/** The comments between a word of the code and the one before it. */
const commentsBefore = ({ pos }: ts.Node, text: string) => [
  ...(ts.getTrailingCommentRanges(text, pos) ?? []),
  ...(ts.getLeadingCommentRanges(text, pos) ?? []),
];
