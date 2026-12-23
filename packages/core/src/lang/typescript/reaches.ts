// New code that reaches out of the program, and checks a change switches off (V120, decision 1307).
import { ts } from 'ts-morph';
import type { CheckFacts, CodeSite } from '../../to-check.js';
import { parseCode } from './breaks.js';

type Reach = CheckFacts['reaches'][number]['kind'];

/** What a module's functions do, by name; `*`: every one of them. */
const MODULES: Record<string, Partial<Record<Reach, RegExp | '*'>>> = {
  fs: { deletes: /^(?:rm|unlink|rmdir|truncate)(?:Sync)?$/ },
  'fs-extra': { deletes: /^(?:rm|unlink|rmdir|truncate|remove|emptyDir)(?:Sync)?$/ },
  rimraf: { deletes: '*' },
  del: { deletes: '*' },
  child_process: { runs: /^(?:spawn|exec|execFile)(?:Sync)?$|^fork$/ },
  execa: { runs: '*' },
  'cross-spawn': { runs: '*' },
  http: { network: /^(?:request|get|createServer)$/ },
  https: { network: /^(?:request|get|createServer)$/ },
  net: { network: /^(?:connect|createConnection|createServer)$/ },
  tls: { network: /^(?:connect|createServer)$/ },
  dgram: { network: /^createSocket$/ },
  axios: { network: '*' },
  got: { network: '*' },
  ky: { network: '*' },
  undici: { network: '*' },
  'node-fetch': { network: '*' },
};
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
  const visit = (node: ts.Node): void => {
    const kind = kindOf(node, names);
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
  if (ts.isNewExpression(node))
    return ts.isIdentifier(node.expression) &&
      CONNECTS.has(node.expression.text) &&
      !names.has(node.expression.text)
      ? 'network'
      : undefined;
  if (!ts.isCallExpression(node)) return undefined;
  const chain: string[] = [];
  let on: ts.Expression = node.expression;
  for (; ts.isPropertyAccessExpression(on); on = on.expression) chain.unshift(on.name.text);
  if (!ts.isIdentifier(on)) return undefined;
  const origin = names.get(on.text);
  if (origin === undefined) {
    const last = chain.at(-1) ?? '';
    if (on.text === 'process' && /^(?:kill|exit|abort)$/.test(last)) return 'ends';
    if (on.text === 'navigator' && last === 'sendBeacon') return 'network';
    if (on.text === 'fetch' && chain.length === 0) return 'network';
    return GLOBALS.has(on.text) && last === 'fetch' && chain.length === 1 ? 'network' : undefined;
  }
  if (origin === null) return undefined;
  const does = MODULES[origin.module];
  // A module's own name first: `import { spawn as start }`; else the last word of `fs.promises.rm`.
  const called = chain.at(-1) ?? origin.name ?? '';
  for (const [kind, which] of Object.entries(does ?? {}) as [Reach, RegExp | '*'][])
    if (which === '*' || which.test(called)) return kind;
  return undefined;
}

/** The names a file imports or declares, whatever the block: a shadowed one is never a global. */
function importedNames(source: ts.SourceFile): Names {
  const names = new Map<string, { module: string; name?: string } | null>();
  const module = (specifier: ts.Expression) =>
    ts.isStringLiteralLike(specifier)
      ? specifier.text.replace(/^node:/, '').replace(/^fs\/promises$/, 'fs')
      : '';
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      const from = module(node.moduleSpecifier);
      const { name, namedBindings } = node.importClause ?? {};
      if (name) names.set(name.text, { module: from });
      if (namedBindings && ts.isNamespaceImport(namedBindings))
        names.set(namedBindings.name.text, { module: from });
      else if (namedBindings)
        for (const e of namedBindings.elements)
          names.set(e.name.text, { module: from, name: (e.propertyName ?? e.name).text });
      return;
    }
    if (
      (ts.isVariableDeclaration(node) ||
        ts.isParameter(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isBindingElement(node)) &&
      node.name &&
      ts.isIdentifier(node.name)
    )
      names.set(node.name.text, requiredFrom(node, module));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return names;
}

/** `const fs = require('fs')`, `const { rm } = require('fs')`: as an import; else the file's own. */
function requiredFrom(
  node: ts.Node,
  module: (specifier: ts.Expression) => string,
): { module: string; name?: string } | null {
  const holder = ts.isBindingElement(node) ? node.parent.parent : node;
  const call = ts.isVariableDeclaration(holder) ? holder.initializer : undefined;
  if (!call || !ts.isCallExpression(call) || call.expression.getText() !== 'require') return null;
  const [specifier] = call.arguments;
  if (!specifier) return null;
  const name = ts.isBindingElement(node) ? (node.propertyName ?? node.name).getText() : undefined;
  return { module: module(specifier), ...(name ? { name } : {}) };
}

const SILENCED = /@ts-(?:ignore|expect-error|nocheck)\b|\beslint-disable\b|\bbiome-ignore\b/;

/** Lines whose comment switches a type or lint check off. */
function silencedOf({ path, text }: Source): CodeSite[] {
  if (!SILENCED.test(text)) return [];
  const source = parseCode(path, text);
  const lines = text.split('\n');
  const found = new Map<number, CodeSite>();
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, source.languageVariant, text);
  // Comments stand between the tokens of the tree: a scan alone would lose its way in a template.
  const seen = new Set<number>();
  const visit = (node: ts.Node): void => {
    if (node.pos < node.getStart(source) && !seen.has(node.pos)) {
      seen.add(node.pos);
      scanner.setTextPos(node.pos);
      while (scanner.getTextPos() < node.getStart(source)) {
        const kind = scanner.scan();
        const comment =
          kind === ts.SyntaxKind.SingleLineCommentTrivia ||
          kind === ts.SyntaxKind.MultiLineCommentTrivia;
        if (comment && SILENCED.test(scanner.getTokenText())) {
          const line = source.getLineAndCharacterOfPosition(scanner.getTokenStart()).line + 1;
          found.set(line, { path, line, code: cut(flat(lines[line - 1] ?? '')) });
        }
        if (kind === ts.SyntaxKind.EndOfFileToken) break;
      }
    }
    for (const child of node.getChildren(source)) visit(child);
  };
  visit(source);
  return [...found.values()].sort((a, b) => a.line - b.line);
}
