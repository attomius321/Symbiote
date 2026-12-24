// A change broken on purpose (V120, decisions 1296–1297): each small slip its author could have made
// on the changed lines, behind a switch of its own. A break only inserts text, so nested ones fit
// together, and one build of the rewritten files serves them all. Pure: text in, text out.
import { ts } from 'ts-morph';
import { hash } from '../hash.js';
import { unwrap } from './syntax.js';

const K = ts.SyntaxKind;

/** The function on `globalThis` that says whether a break is on: `(id: number, once?: 1) => boolean`,
 * `once` for what runs as its file is loaded, and never again. */
export const BREAK_SWITCH = '__symbioteBreak';

/** The slips. */
export type BreakKind =
  /** A function does nothing. */
  | 'function'
  /** A condition turned round. */
  | 'condition'
  /** One side of an `&&` or an `||` left out. */
  | 'half'
  /** `<` for `<=`. */
  | 'limit'
  /** `+` for `-`. */
  | 'sum'
  /** A statement left out. */
  | 'line'
  /** What a function gives, or a variable, left empty. */
  | 'value'
  /** An object's field or a component's prop left out. */
  | 'field'
  /** What stands after a `??`, or what a parameter is by itself, left out. */
  | 'fallback'
  /** An item of a list, or a list of a page, left out. */
  | 'item'
  /** A pattern that matches nothing. */
  | 'pattern';

export interface CodeBreak {
  /** Its number: what the switch is asked. */
  id: number;
  path: string;
  kind: BreakKind;
  /** The innermost named function holding it, a method with its class; absent at the top level. */
  name?: string;
  /** The code it breaks: its start and end in the file. */
  at: [number, number];
  /** What stands there while it is on, as code, where a person could write it by a slip: what the
   * compiler is asked about. */
  other?: string;
  /** The code in a few words, and what was done to it: `!atOnce &&`, "left out". */
  code: string;
  said: string;
  /** The same break in another version of the file has the same key, wherever its lines went. */
  key: string;
}

export interface BreakOptions {
  /** The first break's number: a change's files are numbered on. */
  first?: number;
  /** Code put before the file's first statement of its own, once a break is in it. */
  prelude?: string;
}

/** Every break of the changed `lines` (1-based) of a file, and the file with all of them in it. */
export function breakFile(
  path: string,
  text: string,
  lines: ReadonlySet<number>,
  { first = 1, prelude }: BreakOptions = {},
): { breaks: CodeBreak[]; text: string } {
  const sf = parseCode(path, text);
  const breaks: CodeBreak[] = [];
  const inserts: Insert[] = [];
  const names: string[] = [];
  const seen = new Map<string, number>();
  const flags = mountedFlags(sf);
  const isReadUnrun = readUnrun(sf);
  /** How many functions stand round the code: none runs as the file is loaded. */
  let within = 0;

  const lineOf = (pos: number) => sf.getLineAndCharacterOfPosition(pos).line + 1;
  const source = (node: ts.Node) => node.getText(sf);
  const starts = (node: ts.Node) => lines.has(lineOf(node.getStart(sf)));
  /** A holder is broken on its own line, and where what it holds alone is new, on that. */
  const startsOr = (holder: ts.Node, value: ts.Expression) =>
    starts(holder) || (starts(unwrap(value)) && !isJsx(value));
  const touched = (node: ts.Node) => {
    for (let l = lineOf(node.getStart(sf)); l <= lineOf(node.end); l++)
      if (lines.has(l)) return true;
    return false;
  };

  /** Notes a break of `part`; the switch's question, as code. */
  const add = (
    kind: BreakKind,
    part: ts.Node,
    [code, said]: readonly [string, string],
    { other, was = flat(source(part)) }: { other?: string; was?: string } = {},
  ): string => {
    const name = names.at(-1);
    const id = first + breaks.length;
    const same = [path, kind, name ?? '', was, said].join('\u0000');
    const nth = seen.get(same) ?? 0;
    seen.set(same, nth + 1);
    breaks.push({
      id,
      path,
      kind,
      ...(name ? { name } : {}),
      at: [part.getStart(sf), part.end],
      ...(other === undefined ? {} : { other }),
      code,
      said,
      key: hash([same, String(nth)]),
    });
    return `globalThis.${BREAK_SWITCH}?.(${id}${within === 0 ? ', 1' : ''})`;
  };
  /** Between a parenthesis and the code at `at`: Vite's parser (oxc) takes `(/<!--` for the start of
   * an HTML comment, and the whole file for no code. */
  const apart = (at: number) => (text.startsWith('/<!--', at) ? '0, ' : '');
  const held = (node: ts.Node) => `(${apart(node.getStart(sf))}${source(node)})`;
  let depth = 0;
  const wrap = (from: number, to: number, before: string, after: string) => {
    const opening = before.endsWith('(') ? before + apart(from) : before;
    inserts.push(
      { at: from, text: opening, opens: true, from, to, depth },
      { at: to, text: after, opens: false, from, to, depth },
    );
  };
  /** The value is `other` while the switch is on; the code itself stands in the other branch. */
  const swap = (node: ts.Node, on: string, other: string) =>
    wrap(node.getStart(sf), node.end, `(${on} ? (${other}) : (`, '))');
  /** Left out while the switch is on. In a block: an `else` after it stays with its own `if`. */
  const drop = (node: ts.Statement, on: string) =>
    wrap(node.getStart(sf), node.end, `{ if (!${on}) { `, ' } }');
  const turned = (node: ts.Expression, other: string) => {
    const on = add('condition', node, [shortened(node, 60), 'turned round'], { other });
    wrap(node.getStart(sf), node.end, `(!!${on} !== !!(`, '))');
  };
  const isFlag = (node: ts.Node) =>
    flags.some(
      (f) => f.name === source(node).replace(/^!/, '') && f.from < node.pos && node.end < f.to,
    );
  /** Many new rows with no function among them are a table: data, broken as a whole. */
  const isTable = (node: ts.Node) =>
    partsOf(node).filter(starts).length > TABLE && !partsOf(node).some(holdsFunction);

  /** A code's words: on one line, a call too long for `room` without what it is given. */
  function shortened(node: ts.Node, room: number): string {
    const own = flat(source(node)).replace(/;$/, '');
    if (own.length <= room) return own;
    let call: ts.Node = ts.isExpressionStatement(node) ? node.expression : node;
    let before = '';
    if (ts.isAwaitExpression(call)) {
      before = 'await ';
      call = call.expression;
    } else if (ts.isVoidExpression(call)) call = call.expression;
    if (ts.isNewExpression(call)) before += 'new ';
    if (ts.isCallExpression(call) || ts.isNewExpression(call)) {
      const callee = flat(source(call.expression));
      if (callee.length <= room) return `${before}${callee}(…)`;
    }
    return cut(own, room);
  }

  /** The condition of an `if`, a loop or a `?:`, turned round, unless it has breaks of its own. */
  function turnCondition(node: ts.Expression): void {
    const own = ts.isParenthesizedExpression(node) ? node.expression : node;
    if (own.kind === K.TrueKeyword || own.kind === K.FalseKeyword) return;
    if (ts.isBinaryExpression(own) && (COMPARED[operator(own)] || LOGIC[operator(own)])) return;
    if (starts(own) && !isFlag(own)) turned(own, `!(${source(own)})`);
  }

  function breakFunction(node: ts.FunctionLikeDeclaration, name: string): void {
    const { body } = node;
    if (!body || !starts(node) || ts.isConstructorDeclaration(node)) return;
    const said = [`${name.slice(name.lastIndexOf('.') + 1)}()`, 'does nothing'] as const;
    const was = flat(text.slice(node.getStart(sf), body.getStart(sf)));
    if (!ts.isBlock(body)) {
      swap(body, add('function', node, said, { was }), 'undefined');
      return;
    }
    // After a directive: `'use server'` counts only as the first statement.
    const begin = body.statements.find((s) => !isDirective(s));
    if (!begin) return;
    const at = begin.getStart(sf);
    const on = add('function', node, said, { was });
    inserts.push({ at, text: `if (${on}) return; `, opens: true, from: at, to: body.end, depth });
  }

  /** `.finally(() => reading.delete(key))`: a call that is all a callback does is a line of its own.
   * What another short function gives has a break where it has a line. */
  function breakShort({ body }: ts.ArrowFunction, name: string): void {
    if (ts.isBlock(body) || !starts(body)) return;
    let call: ts.Expression = body;
    while (ts.isAwaitExpression(call) || ts.isVoidExpression(call)) call = call.expression;
    if (name || !ts.isCallExpression(call)) return breakPart(body);
    if (!isLogLine(call))
      swap(body, add('line', body, [shortened(body, 46), 'left out']), 'undefined');
  }

  function breakBinary(node: ts.BinaryExpression): void {
    const { left, right, operatorToken } = node;
    const op = operator(node);
    const here = starts(operatorToken);
    const flipped = COMPARED[op];
    const limit = LIMITS[op];
    if (flipped && here) {
      const same = op === 'instanceof' || op === 'in';
      turned(node, same ? `!(${source(node)})` : `(${source(left)}) ${flipped} (${source(right)})`);
    } else if (limit && here) {
      const other = `(${source(left)}) ${limit} (${source(right)})`;
      const words = [shortened(node, 56), `with ${limit} for ${op}`] as const;
      swap(node, add('limit', node, words, { other }), `${held(left)} ${limit} ${held(right)}`);
    } else if (LOGIC[op]) {
      // A half that was there before is not the change's, though the operator beside it may be.
      const none = op === '&&' ? 'true' : 'false';
      if (starts(left) && !isFlag(left)) {
        const words = [`${shortened(left, 52)} ${op}`, 'left out'] as const;
        swap(left, add('half', left, words, { other: none }), none);
      }
      // What `&&` shows, and what an `||` says or gives when that is nothing, is not a condition.
      const shown = op === '&&' ? isJsx(right) : isEmpty(right) || isWords(right);
      if (starts(right) && !shown && !isFlag(right)) {
        const words = [`${op} ${shortened(right, 52)}`, 'left out'] as const;
        swap(right, add('half', right, words, { other: none }), none);
      }
    } else if (op === '??') {
      if (starts(right) && !isEmpty(right) && !isWords(right)) {
        const words = [`?? ${shortened(right, 50)}`, 'left out'] as const;
        swap(right, add('fallback', right, words), 'undefined');
      }
    } else if (here && SUMS[op] && (op !== '+' || [left, right].some(ts.isNumericLiteral))) {
      const words = [shortened(node, 56), `with ${SUMS[op]} for ${op}`] as const;
      swap(node, add('sum', node, words), `${held(left)} ${SUMS[op]} ${held(right)}`);
    } else if (op === '=' && !starts(node)) breakPart(right);
  }

  /** What `return` gives, left empty, or a plain true or false made the other. */
  function breakReturn(node: ts.ReturnStatement): void {
    const given = node.expression;
    if (!given || !startsOr(node, given)) return;
    const part = starts(node) ? node : unwrap(given);
    const plain = { [K.TrueKeyword]: 'false', [K.FalseKeyword]: 'true' }[given.kind as number];
    if (plain) {
      const words = [flat(source(node)).replace(/;$/, ''), `made ${plain}`] as const;
      swap(given, add('value', part, words), plain);
    } else if (
      !isEmpty(given) &&
      !holdsNothing(given) &&
      !ts.isFunctionLike(given) &&
      !isWords(given)
    ) {
      const words = [cut(flat(source(node)).replace(/;$/, ''), 56), 'gives nothing'] as const;
      swap(given, add('value', part, words), 'undefined');
    }
  }

  /** A variable, or a class's field: what it holds. */
  function breakVariable(node: ts.VariableDeclaration | ts.PropertyDeclaration): void {
    const value = node.initializer;
    if (!value || !startsOr(node, value) || isFlag(node.name)) return;
    if (ts.isVariableDeclaration(node)) {
      if (!ts.isVariableDeclarationList(node.parent)) return;
      const { parent } = node.parent;
      if (ts.isForStatement(parent) || ts.isForInStatement(parent) || ts.isForOfStatement(parent))
        return;
    }
    if (isNot(value)) return turnCondition(value);
    const part = starts(node) ? node : value;
    const name = cut(flat(source(node.name)), 56);
    if (isFalse(value)) return makeTrue('value', part, value, name);
    // The name of a function or a class comes from the variable: wrapped, it would have none.
    if (isPlain(value) || functionOrClass(value) || isDeclared(node, value)) return;
    swap(value, add('value', part, [name, 'left empty']), 'undefined');
  }

  /** An object's field, or a component's prop: `value` what it is given. */
  function breakField(node: ts.PropertyAssignment | ts.JsxAttribute, value: ts.Expression): void {
    if (!startsOr(node, value)) return;
    if (isNot(value)) return turnCondition(value);
    const part = starts(node) ? node : value;
    const name = flat(source(node.name));
    if (isFalse(value)) return makeTrue('field', part, value, name);
    if (isPlain(value) || isFlag(value)) return;
    if (ts.isPropertyAssignment(node)) {
      if (functionOrClass(value) || ts.isObjectLiteralExpression(value)) return;
    } else if (LOOKS.test(name) || ts.isConditionalExpression(value)) return;
    swap(value, add('field', part, [name, 'left out']), 'undefined');
  }

  /** `...base` in an object. `...(on ? { on } : {})` has its condition. */
  function breakSpread(node: ts.SpreadAssignment): void {
    const value = unwrap(node.expression);
    if (!starts(node) || ts.isConditionalExpression(value) || hasOwnBreaks(value)) return;
    swap(node.expression, add('field', node, [shortened(node, 56), 'left out']), '{}');
  }

  /** What a parameter or a name is by itself: the `3` of `depth = 3`, as that of `depth ?? 3`. */
  function breakDefault(node: ts.ParameterDeclaration | ts.BindingElement): void {
    const value = node.initializer;
    if (!value || !starts(value)) return;
    const code = shortened(node, 56);
    if (isFalse(value)) return makeTrue('fallback', value, value, code);
    if (isPlain(value) || holdsNothing(value) || functionOrClass(value)) return;
    swap(value, add('fallback', value, [code, 'without its default']), 'undefined');
  }

  /** A part of something longer, on a line of its own: an argument, a side of a `?:`, what a short
   * function gives, or what an older statement now puts somewhere. */
  function breakPart(part: ts.Expression): void {
    if (!starts(part) || isReadUnrun(part)) return;
    const at = part.getStart(sf);
    if (!/^\s*(?:[?:]\s*)?$/.test(text.slice(text.lastIndexOf('\n', at - 1) + 1, at))) return;
    if (isNot(part)) return turnCondition(part);
    if (isFalse(part)) return makeTrue('value', part, part, 'false');
    const value = unwrap(part);
    if (
      isPlain(part) ||
      isFlag(part) ||
      functionOrClass(part) ||
      isJsx(part) ||
      ts.isObjectLiteralExpression(value) ||
      ts.isArrayLiteralExpression(value) ||
      ts.isConditionalExpression(value) ||
      ts.isSpreadElement(part) ||
      STYLES.test(source(part))
    )
      return;
    swap(part, add('value', part, [shortened(part, 56), 'left empty']), 'undefined');
  }

  /** A plain `false` made true. Where a type says which it is, the compiler refuses it. */
  function makeTrue(kind: BreakKind, part: ts.Node, value: ts.Node, code: string): void {
    const other = `${text.slice(part.getStart(sf), value.getStart(sf))}true${text.slice(value.end, part.end)}`;
    swap(value, add(kind, part, [code, 'made true'], { other }), 'true');
  }

  function breakShorthand(node: ts.ShorthandPropertyAssignment): void {
    if (!starts(node) || node.objectAssignmentInitializer || isFlag(node.name)) return;
    const on = add('field', node, [node.name.text, 'left out']);
    const text = `: (${on} ? undefined : ${node.name.text})`;
    inserts.push({ at: node.end, text, opens: false, from: node.end, to: node.end, depth });
  }

  function breakItems(node: ts.ArrayLiteralExpression): void {
    for (const item of node.elements) {
      if (!starts(item) || ts.isOmittedExpression(item) || isEmpty(item) || isWords(item)) continue;
      if (ts.isRegularExpressionLiteral(item)) continue;
      const on = add('item', item, [shortened(item, 56), 'left out'], { other: '...[]' });
      wrap(item.getStart(sf), item.end, `...(${on} ? [] : [`, '])');
    }
  }

  /** `{items.map((i) => <li>…</li>)}` in a page: the list is logic, words are not. */
  function breakList({ expression }: ts.JsxExpression): void {
    const list = expression && unwrap(expression);
    if (!list || !starts(list) || !ts.isCallExpression(list)) return;
    if (!list.arguments.some(functionOrClass)) return;
    const { expression: callee } = list;
    swap(list, add('item', list, [`${cut(flat(source(callee)), 46)}(…)`, 'left out']), 'null');
  }

  function breakPattern(node: ts.RegularExpressionLiteral): void {
    if (!starts(node)) return;
    const words = [shortened(node, 52), 'matches nothing'] as const;
    const how = node.text.slice(node.text.lastIndexOf('/') + 1);
    swap(node, add('pattern', node, words), `/(?!)/${how}`);
  }

  /** A statement left out; whether it was. */
  function breakLine(node: ts.Statement): boolean {
    if (!starts(node)) return false;
    if (ts.isExpressionStatement(node)) {
      const own = node.expression;
      if (ts.isStringLiteral(own)) return false;
      if (ts.isCallExpression(own) && own.expression.kind === K.SuperKeyword) return false;
      if (
        ts.isBinaryExpression(own) &&
        operator(own) === '=' &&
        own.right.kind === K.FalseKeyword &&
        isFlag(own.left)
      )
        return false;
    } else if (ts.isReturnStatement(node) ? node.expression : !isJump(node)) return false;
    drop(node, add('line', node, [shortened(node, 46), 'left out'], { other: '{}' }));
    return true;
  }

  function breakNode(node: ts.Node): void {
    if (ts.isIfStatement(node) || ts.isWhileStatement(node) || ts.isDoStatement(node))
      turnCondition(node.expression);
    else if (ts.isConditionalExpression(node)) {
      turnCondition(node.condition);
      breakPart(node.whenTrue);
      breakPart(node.whenFalse);
    } else if (ts.isCallExpression(node) || ts.isNewExpression(node))
      node.arguments?.forEach(breakPart);
    else if (ts.isBinaryExpression(node)) breakBinary(node);
    else if (ts.isReturnStatement(node)) breakReturn(node);
    else if (ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node)) breakVariable(node);
    else if (ts.isParameter(node) || ts.isBindingElement(node)) breakDefault(node);
    else if (ts.isPropertyAssignment(node)) breakField(node, node.initializer);
    else if (ts.isSpreadAssignment(node)) breakSpread(node);
    else if (ts.isShorthandPropertyAssignment(node)) breakShorthand(node);
    else if (ts.isArrayLiteralExpression(node)) breakItems(node);
    else if (ts.isRegularExpressionLiteral(node)) breakPattern(node);
    else if (ts.isJsxAttribute(node) && node.initializer && ts.isJsxExpression(node.initializer)) {
      if (node.initializer.expression) breakField(node, node.initializer.expression);
    } else if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) breakList(node);
  }

  const visit = (node: ts.Node): void => {
    if (isLeftAlone(node) || isReadUnrun(node) || isTable(node)) return;
    const name = isFunction(node) ? functionName(node, sf) : '';
    if (name) names.push(name);
    const runsLater =
      ts.isFunctionLike(node) || (ts.isPropertyDeclaration(node) && !isStatic(node));
    if (runsLater) within++;
    depth++;
    if (touched(node)) {
      if (name) breakFunction(node as ts.FunctionLikeDeclaration, name);
      if (ts.isArrowFunction(node)) breakShort(node, name);
      const dropped = isStatement(node) && breakLine(node);
      breakNode(node);
      for (const child of read(node)) visit(child);
      const at = node.getStart(sf);
      // What a statement now starts with, `(`, would belong to a line above it without a semicolon.
      if (
        !dropped &&
        ts.isExpressionStatement(node) &&
        inserts.some((i) => i.at === at && i.opens && i.depth > depth)
      )
        wrap(at, node.end, '{ ', ' }');
    }
    depth--;
    if (runsLater) within--;
    if (name) names.pop();
  };
  visit(sf);

  if (breaks.length === 0) return { breaks, text };
  if (prelude !== undefined) {
    const own = sf.statements.find((s) => !isDirective(s) && !ts.isImportDeclaration(s));
    const at = own?.getStart(sf) ?? text.length;
    inserts.push({ at, text: prelude, opens: true, from: at, to: Infinity, depth: -1 });
  }
  return { breaks, text: inserted(text, inserts) };
}

/** Text put into the file at `at`, for a break of the code between `from` and `to`. */
interface Insert {
  at: number;
  text: string;
  opens: boolean;
  from: number;
  to: number;
  depth: number;
}

/** The text with its inserts. At one place what closes comes first, the inner first; then what
 * opens, the outer first. */
function inserted(text: string, inserts: readonly Insert[]): string {
  const order = [...inserts].sort((a, b) => {
    if (a.at !== b.at) return a.at - b.at;
    if (a.opens !== b.opens) return a.opens ? 1 : -1;
    return a.opens
      ? sign(b.to, a.to) || a.depth - b.depth
      : sign(b.from, a.from) || b.depth - a.depth;
  });
  let out = '';
  let from = 0;
  for (const insert of order) {
    out += text.slice(from, insert.at) + insert.text;
    from = insert.at;
  }
  return out + text.slice(from);
}
const sign = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);

/** An operator turned round, moved by one, or made the other; `instanceof` and `in` with a `!`. */
const COMPARED: Record<string, string> = {
  '===': '!==',
  '!==': '===',
  '==': '!=',
  '!=': '==',
  instanceof: '!',
  in: '!',
};
const LIMITS: Record<string, string> = { '<': '<=', '<=': '<', '>': '>=', '>=': '>' };
const SUMS: Record<string, string> = { '-': '+', '+': '-', '*': '/', '/': '*' };
const LOGIC: Record<string, true> = { '&&': true, '||': true };

const operator = (node: ts.BinaryExpression) => ts.tokenToString(node.operatorToken.kind) ?? '';

/** A prop of words, or of React's own. */
const LOOKS = /^(?:key|title)$/;
/** A prop of looks, with all that is in it: `className={on ? 'on' : ''}`. */
const STYLES = /^(?:className|class|style|sx|css|tw)$/;
/** What makes a style or a class name: a function, and what has some (`styled.div({…})`). */
const STYLED =
  /^(?:css|keyframes|styled|cva|tv|tw|cx|cn|clsx|classNames|classnames|twMerge|makeStyles|createStyles|createGlobalStyle|globalStyle)$/;
const STYLED_BY = /^(?:styled|tw|StyleSheet|stylex)$/;

const flat = (text: string) => text.replace(/\s+/g, ' ').trim();
const cut = (text: string, room: number) =>
  text.length > room ? `${text.slice(0, room - 1).trimEnd()}…` : text;

/** A file's syntax, by its name. */
export function parseCode(path: string, text: string): ts.SourceFile {
  return ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, scriptKind(path));
}

function scriptKind(path: string): ts.ScriptKind {
  if (/x$/.test(path)) return path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.JSX;
  return /\.[cm]?ts$/.test(path) ? ts.ScriptKind.TS : ts.ScriptKind.JSX;
}

/** Types, imports, enums and decorators: no logic there, or read before anything runs; styles; log
 * lines; and what a hook only watches. */
function isLeftAlone(node: ts.Node): boolean {
  return (
    ts.isTypeNode(node) ||
    ts.isInterfaceDeclaration(node) ||
    ts.isTypeAliasDeclaration(node) ||
    ts.isImportDeclaration(node) ||
    ts.isImportEqualsDeclaration(node) ||
    ts.isExportDeclaration(node) ||
    ts.isEnumDeclaration(node) ||
    ts.isDecorator(node) ||
    isWatched(node) ||
    isStyles(node) ||
    (ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && STYLES.test(node.name.text)) ||
    (ts.canHaveModifiers(node) &&
      (ts.getModifiers(node) ?? []).some((m) => m.kind === K.DeclareKeyword)) ||
    (ts.isExpressionStatement(node) && isLogLine(node.expression))
  );
}

/** Settings that Next and Astro read in the file of a page, where they know plain values only. */
const SETTINGS =
  /^(?:dynamic|dynamicParams|revalidate|fetchCache|runtime|preferredRegion|maxDuration|experimental_ppr|prerender)$/;
const CONFIG =
  /[{,\s](?:matcher|bodyParser|externalResolver|responseLimit|regions|runtime|maxDuration)\s*:/;

/**
 * What is read in the file and never run, or the project would not build: what a bundler is given
 * (`import.meta.glob(…)`, `new Worker(new URL('./job.ts', import.meta.url), …)`), the settings and
 * the fonts of Next, and what Angular's decorators name.
 */
function readUnrun(sf: ts.SourceFile): (node: ts.Node) => boolean {
  const imported = (from: RegExp) =>
    sf.statements.filter(
      (s): s is ts.ImportDeclaration =>
        ts.isImportDeclaration(s) &&
        ts.isStringLiteral(s.moduleSpecifier) &&
        from.test(s.moduleSpecifier.text),
    );
  const fonts = new Set(imported(/^@?next\/font\//).flatMap(namesOf));
  const angular = imported(/^@angular\//).length > 0;
  const named = angular ? namedByDecorators(sf) : new Set<string>();

  /** One of the file's own `const`s, not a function's. */
  const isRead = ({ name, initializer, parent }: ts.VariableDeclaration): boolean => {
    const { parent: statement } = parent;
    if (!initializer || !ts.isVariableStatement(statement) || statement.parent !== sf) return false;
    const value = unwrap(initializer);
    const own = name.getText(sf);
    if (named.has(own) || (ts.isCallExpression(value) && fonts.has(textOf(value.expression))))
      return true;
    // A list of what components import.
    if (angular && ts.isArrayLiteralExpression(value) && value.elements.length > 0)
      if (value.elements.every(ts.isIdentifier)) return true;
    return (
      (statement.modifiers ?? []).some((m) => m.kind === K.ExportKeyword) &&
      (SETTINGS.test(own) || (own === 'config' && CONFIG.test(value.getText(sf)))) &&
      isLiteral(value)
    );
  };
  return (node) => {
    if (ts.isVariableDeclaration(node)) return isRead(node);
    const call = node.parent as ts.Node | undefined;
    if (!call || !(ts.isCallExpression(call) || ts.isNewExpression(call))) return false;
    if (call.expression === node) return false;
    return (
      isFileBeside(call) ||
      (ts.isNewExpression(call) && isFileBeside(call.arguments?.[0])) ||
      /^(?:import$|import\.meta\.|require\b)/.test(call.expression.getText(sf))
    );
  };
}
/** `new URL('./job.ts', import.meta.url)`. */
const isFileBeside = (node: ts.Node | undefined) =>
  node !== undefined &&
  ts.isNewExpression(node) &&
  textOf(node.expression) === 'URL' &&
  node.arguments?.at(-1)?.getText() === 'import.meta.url';
const namesOf = ({ importClause }: ts.ImportDeclaration): string[] => {
  const { name, namedBindings } = importClause ?? {};
  const others = namedBindings && ts.isNamedImports(namedBindings) ? namedBindings.elements : [];
  return [...(name ? [name.text] : []), ...others.map((o) => o.name.text)];
};
function namedByDecorators(sf: ts.SourceFile): Set<string> {
  const names = new Set<string>();
  const visit = (node: ts.Node, inside: boolean): void => {
    if (inside && ts.isIdentifier(node)) names.add(node.text);
    ts.forEachChild(node, (child) => visit(child, inside || ts.isDecorator(node)));
  };
  visit(sf, false);
  return names;
}
/** A value written out whole: numbers, strings, and lists and objects of them. */
const isLiteral = (node: ts.Expression): boolean => {
  const value = unwrap(node);
  if (ts.isArrayLiteralExpression(value)) return value.elements.every(isLiteral);
  if (ts.isObjectLiteralExpression(value))
    return value.properties.every((p) => ts.isPropertyAssignment(p) && isLiteral(p.initializer));
  return (
    ts.isStringLiteralLike(value) ||
    ts.isNumericLiteral(value) ||
    value.kind === K.TrueKeyword ||
    value.kind === K.FalseKeyword ||
    value.kind === K.NullKeyword
  );
};

/** `useEffect(…, [a, b])`: one of these left out is the linter's to say. */
function isWatched(node: ts.Node): boolean {
  const call = node.parent as ts.Node | undefined;
  if (!call || !ts.isArrayLiteralExpression(node) || !ts.isCallExpression(call)) return false;
  const given = call.arguments;
  if (given.at(-1) !== node || !given.slice(0, -1).some(functionOrClass)) return false;
  const { expression: callee } = call;
  return /^use[A-Z]/.test(
    ts.isPropertyAccessExpression(callee) ? callee.name.text : textOf(callee),
  );
}
const textOf = (node: ts.Expression) => (ts.isIdentifier(node) ? node.text : '');

/** How many new parts a list or an object may have before it is a table. */
const TABLE = 40;
const partsOf = (node: ts.Node): readonly ts.Node[] =>
  ts.isArrayLiteralExpression(node)
    ? node.elements
    : ts.isObjectLiteralExpression(node)
      ? node.properties
      : [];
const holdsFunction = (node: ts.Node): boolean =>
  ts.isFunctionLike(node) || (ts.forEachChild(node, (child) => holdsFunction(child)) ?? false);

/** What of a node is read as values: never where an assignment puts its value. */
function read(node: ts.Node): ts.Node[] {
  const children: ts.Node[] = [];
  ts.forEachChild(node, (child) => void children.push(child));
  if (ts.isBinaryExpression(node) && operator(node) === '=') {
    const target = unwrap(node.left);
    if (ts.isObjectLiteralExpression(target) || ts.isArrayLiteralExpression(target))
      return [node.right];
  }
  if (ts.isForOfStatement(node) || ts.isForInStatement(node))
    return children.filter((child) => child !== node.initializer);
  return children;
}

const LOG_METHODS = new Set(['log', 'debug', 'info', 'warn', 'trace']);
const LOGGERS = /^(?:console|log|logger|performance)$/i;
/** What only a logger says: `log.end()` ends one, and is no line in it. */
const LOG_WORDS =
  /^(?:error|fatal|critical|notice|success|verbose|silly|http|table|dir|assert|(?:group|time|count|mark|measure|clearM)\w*)$/;
const NO_LOGGER = /toast|notif|message|snack|alert|dialog|modal|^Math$/i;

/** `console.log(…)`, `ctx.log?.warn(…)`, `performance.mark(…)`: said to nobody who could check it.
 * `toast.info(…)` is said to the person. */
function isLogLine(node: ts.Expression): boolean {
  let call = node;
  while (ts.isAwaitExpression(call) || ts.isVoidExpression(call)) call = call.expression;
  if (!ts.isCallExpression(call) || !ts.isPropertyAccessExpression(call.expression)) return false;
  const { expression, name } = call.expression;
  const on = ts.isPropertyAccessExpression(expression)
    ? expression.name.text
    : ts.isIdentifier(expression)
      ? expression.text
      : '';
  return LOG_METHODS.has(name.text)
    ? !NO_LOGGER.test(on)
    : LOGGERS.test(on) && LOG_WORDS.test(name.text);
}

const isStatic = (node: ts.PropertyDeclaration) =>
  (ts.getModifiers(node) ?? []).some((m) => m.kind === K.StaticKeyword);
const isStatement = (node: ts.Node): node is ts.Statement =>
  ts.isExpressionStatement(node) || isJump(node) || ts.isReturnStatement(node);
const isJump = (node: ts.Node) => ts.isThrowStatement(node) || ts.isContinueStatement(node);
const isDirective = (node: ts.Statement) =>
  ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression);
const isFunction = (node: ts.Node): node is ts.FunctionLikeDeclaration =>
  ts.isFunctionLike(node) && 'body' in node && node.body !== undefined;
const functionOrClass = (node: ts.Expression) => {
  const value = unwrap(node);
  return ts.isFunctionLike(value) || ts.isClassExpression(value);
};
const isJsx = (node: ts.Expression) => {
  const value = unwrap(node);
  return ts.isJsxElement(value) || ts.isJsxSelfClosingElement(value) || ts.isJsxFragment(value);
};
const isNot = (node: ts.Expression) =>
  ts.isPrefixUnaryExpression(node) && node.operator === K.ExclamationToken;
/** A comparison or a pair of conditions: broken where it stands. */
const hasOwnBreaks = (node: ts.Expression) =>
  ts.isBinaryExpression(node) &&
  Boolean(COMPARED[operator(node)] ?? LIMITS[operator(node)] ?? LOGIC[operator(node)]);

/** Empty, a plain string, words or a style, or broken where it stands. */
const isPlain = (node: ts.Expression) =>
  isEmpty(node) ||
  ts.isStringLiteralLike(node) ||
  ts.isRegularExpressionLiteral(node) ||
  hasOwnBreaks(node) ||
  isWords(node) ||
  isStyles(node);
const isFalse = (node: ts.Expression) => unwrap(node).kind === K.FalseKeyword;
/** `` css`…` ``, `styled(Box)({…})`. A package called `css` has functions that read styles: logic. */
function isStyles(node: ts.Node): boolean {
  if (!ts.isCallExpression(node) && !ts.isTaggedTemplateExpression(node)) return false;
  let root: ts.Expression = node;
  let isMember = false;
  for (;;) {
    if (ts.isTaggedTemplateExpression(root)) root = root.tag;
    else if (ts.isCallExpression(root)) root = root.expression;
    else if (ts.isPropertyAccessExpression(root)) {
      root = root.expression;
      isMember = true;
    } else return (isMember ? STYLED_BY : STYLED).test(textOf(root));
  }
}

/** Angular reads `input(12)` or `viewChild(List)` where it stands in a class: wrapped, it is none. */
const DECLARES =
  /^(?:input|model|output|outputFromObservable|viewChild|viewChildren|contentChild|contentChildren)$/;
const isDeclared = (node: ts.Node, value: ts.Expression) => {
  if (!ts.isPropertyDeclaration(node) || !ts.isCallExpression(value)) return false;
  const { expression: callee } = value;
  return DECLARES.test(textOf(ts.isPropertyAccessExpression(callee) ? callee.expression : callee));
};

/** An empty list or object: given back empty, it is nothing to those who read it. */
const holdsNothing = (node: ts.Expression) => {
  const value = unwrap(node);
  return (
    (ts.isArrayLiteralExpression(value) && value.elements.length === 0) ||
    (ts.isObjectLiteralExpression(value) && value.properties.length === 0)
  );
};

/** Nothing already: `undefined`, `null`, `false`. */
function isEmpty(node: ts.Expression): boolean {
  const value = unwrap(node);
  return (
    value.kind === K.NullKeyword ||
    value.kind === K.FalseKeyword ||
    (ts.isIdentifier(value) && value.text === 'undefined') ||
    (ts.isVoidExpression(value) && ts.isNumericLiteral(value.expression))
  );
}

/** Text for people: words with spaces between them. `day:${day}` and `/api/${id}` are not. */
function isWords(node: ts.Expression): boolean {
  const value = unwrap(node);
  if (ts.isStringLiteralLike(value)) return /\s/.test(value.text);
  if (ts.isTemplateExpression(value)) {
    const parts = [value.head.text, ...value.templateSpans.map((s) => s.literal.text)];
    return parts.some((part) => /\s/.test(part));
  }
  if (ts.isBinaryExpression(value) && operator(value) === '+')
    return isWords(value.left) || isWords(value.right);
  if (ts.isConditionalExpression(value)) return isWords(value.whenTrue) && isWords(value.whenFalse);
  return false;
}

/** Calls whose function is given to each item or to a promise: no name for it. */
const GIVEN = new Set([
  'map',
  'flatMap',
  'filter',
  'find',
  'findIndex',
  'findLast',
  'findLastIndex',
  'some',
  'every',
  'reduce',
  'reduceRight',
  'forEach',
  'sort',
  'toSorted',
  'then',
  'catch',
  'finally',
  'from',
]);

/** What a function is called: its own name, or what holds it; a method with its class. */
function functionName(node: ts.FunctionLikeDeclaration, sf: ts.SourceFile): string {
  const inClass = (member: ts.Node, name: string) => {
    const { parent } = member;
    return ts.isClassLike(parent) && parent.name ? `${parent.name.text}.${name}` : name;
  };
  if (ts.isConstructorDeclaration(node)) return inClass(node, 'constructor');
  if (node.name && !ts.isComputedPropertyName(node.name))
    return inClass(node, node.name.getText(sf));
  let holder: ts.Node = node.parent;
  let from: ts.Node = node;
  for (; ; from = holder, holder = holder.parent) {
    if (ts.isCallExpression(holder)) {
      const { expression: callee } = holder;
      const called = ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
      if (from === callee || GIVEN.has(called)) return '';
    } else if (
      !ts.isParenthesizedExpression(holder) &&
      !ts.isAsExpression(holder) &&
      !ts.isSatisfiesExpression(holder) &&
      !ts.isNonNullExpression(holder)
    )
      break;
  }
  if (ts.isVariableDeclaration(holder) && ts.isIdentifier(holder.name)) return holder.name.text;
  if (ts.isPropertyAssignment(holder) && !ts.isComputedPropertyName(holder.name))
    return holder.name.getText(sf);
  if (ts.isPropertyDeclaration(holder) && !ts.isComputedPropertyName(holder.name))
    return inClass(holder, holder.name.getText(sf));
  if (ts.isBinaryExpression(holder) && operator(holder) === '=') {
    const { left } = holder;
    if (ts.isIdentifier(left)) return left.text;
    if (ts.isPropertyAccessExpression(left)) return left.name.text;
  }
  return '';
}

/**
 * The flags that only say whether a component still stands: `let current = true`, made false by the
 * function its block gives back. No test sees one left out: what it stops, nothing shows. Each with
 * its block: another variable of the file may have the same name.
 */
function mountedFlags(sf: ts.SourceFile): { name: string; from: number; to: number }[] {
  const flags: { name: string; from: number; to: number }[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isBlock(node)) {
      const back = node.statements.find(ts.isReturnStatement)?.expression;
      if (back && ts.isFunctionLike(back)) {
        for (const statement of node.statements.filter(ts.isVariableStatement))
          for (const { name, initializer } of statement.declarationList.declarations)
            if (
              ts.isIdentifier(name) &&
              initializer?.kind === K.TrueKeyword &&
              new RegExp(`\\b${name.text.replace(/\$/g, '\\$')} = false\\b`).test(back.getText(sf))
            )
              flags.push({ name: name.text, from: node.pos, to: node.end });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return flags;
}
