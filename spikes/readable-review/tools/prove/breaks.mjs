// Puts every break of a change into its code at once, each behind a switch, so one build serves them all.
// breaks(root, changed) rewrites the files under root and gives the list: {id, path, line, end, kind, was, fn}.
// Kinds, in words a person can check: a function that does nothing, a condition the other way round, half a condition
// gone, a limit off by one, a line left out, a value missing. Words, looks and log lines are left alone.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function breaks(root, changed, tsFrom) {
  const ts = createRequire(join(tsFrom ?? root, 'package.json'))('typescript');
  const K = ts.SyntaxKind;
  const list = [];
  let id = 0;
  for (const [path, lines] of changed) {
    const text = readFileSync(join(root, path), 'utf8');
    const f = ts.createSourceFile(
      path,
      text,
      ts.ScriptTarget.Latest,
      true,
      path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const lineOf = (pos) => f.getLineAndCharacterOfPosition(pos).line + 1;
    const touched = (n) => {
      for (let l = lineOf(n.getStart(f)); l <= lineOf(n.end); l++) if (lines.has(l)) return true;
      return false;
    };
    const starts = (n) => lines.has(lineOf(n.getStart(f)));
    const flat = (s) => s.replace(/\s+/g, ' ').trim();
    const edits = []; // {at, text, order}: inserted text; a break never deletes, so nested ones fit together
    const put = (from, to, before, after) => {
      edits.push(
        { at: from, text: before, open: true, size: to - from },
        { at: to, text: after, open: false, size: to - from },
      );
    };
    const names = [];
    const add = (kind, n, was, part = n, other) => {
      id++;
      list.push({
        id,
        path,
        line: lineOf(n.getStart(f)),
        end: lineOf(n.end),
        kind,
        was: flat(was ?? n.getText(f)).slice(0, 220),
        fn: names.at(-1) ?? '',
        at: [part.getStart(f), part.end],
        ...(other === undefined ? {} : { other }),
      });
      return id;
    };
    const on = (k) => `globalThis.__m?.(${k})`;
    /** The value is replaced while the switch is on; the original stands in the other branch. */
    const swap = (n, k, other) => put(n.getStart(f), n.end, `(${on(k)} ? (${other}) : (`, '))');
    const arid = (n) =>
      /^(await )?(console|log|logger|ctx\.log|options\.log)\b|\.(debug|log|warn|info)\(|^performance\./.test(
        n.getText(f),
      );
    const isBool = (n) =>
      (ts.isPrefixUnaryExpression(n) && n.operator === K.ExclamationToken) ||
      (ts.isBinaryExpression(n) &&
        /^(===|!==|==|!=|<|<=|>|>=|&&|\|\||instanceof|in)$/.test(n.operatorToken.getText(f)));
    const negate = (n) => {
      const c = ts.isParenthesizedExpression(n) ? n.expression : n;
      if (c.kind === K.TrueKeyword || c.kind === K.FalseKeyword) return;
      if (ts.isBinaryExpression(c) && /^(===|!==|==|!=|&&|\|\|)$/.test(c.operatorToken.getText(f)))
        return; // their own breaks say it better
      if (starts(c)) {
        const k = add('condition', c, undefined, c, `!(${c.getText(f)})`);
        put(c.getStart(f), c.end, `(${on(k)} !== !!(`, '))');
      }
    };
    const nameOf = (n) => {
      if (n.name && !ts.isComputedPropertyName(n.name)) return n.name.getText(f);
      const p = n.parent;
      if (p && ts.isVariableDeclaration(p)) return p.name.getText(f);
      if (p && ts.isPropertyAssignment(p)) return p.name.getText(f);
      if (p && ts.isCallExpression(p) && p.parent && ts.isVariableDeclaration(p.parent))
        return p.parent.name.getText(f);
      return '';
    };
    const inType = (n) =>
      ts.isTypeNode(n) ||
      ts.isInterfaceDeclaration(n) ||
      ts.isTypeAliasDeclaration(n) ||
      ts.isImportDeclaration(n) ||
      ts.isExportDeclaration(n) ||
      n.modifiers?.some((m) => m.kind === K.DeclareKeyword);
    const visit = (n) => {
      if (inType(n)) return;
      const isFn = ts.isFunctionLike(n) && n.body;
      const name = isFn ? nameOf(n) : '';
      if (name) names.push(name);
      if (touched(n)) {
        if (isFn && name && starts(n) && !ts.isConstructorDeclaration(n)) {
          if (ts.isBlock(n.body)) {
            if (n.body.statements.length) {
              const k = add(
                'function',
                n,
                n.getText(f).slice(0, n.body.getStart(f) - n.getStart(f)),
              );
              const at = n.body.statements[0].getStart(f);
              edits.push({ at, text: `if (${on(k)}) return; `, open: true, size: 1e9 });
            }
          } else {
            const k = add('function', n, n.getText(f).slice(0, n.body.getStart(f) - n.getStart(f)));
            swap(n.body, k, 'undefined');
          }
        }
        if (ts.isIfStatement(n) || ts.isWhileStatement(n)) negate(n.expression);
        else if (ts.isConditionalExpression(n)) negate(n.condition);
        else if (ts.isBinaryExpression(n) && starts(n.operatorToken)) {
          const op = n.operatorToken.getText(f);
          if (/^(===|!==)$/.test(op)) {
            const k = add(
              'condition',
              n,
              undefined,
              n,
              `(${n.left.getText(f)}) ${op === '===' ? '!==' : '==='} (${n.right.getText(f)})`,
            );
            put(n.getStart(f), n.end, `(${on(k)} !== !!(`, '))');
          } else if (/^(<|<=|>|>=)$/.test(op)) {
            const other = { '<': '<=', '<=': '<', '>': '>=', '>=': '>' }[op];
            const k = add(
              'limit',
              n,
              undefined,
              n,
              `(${n.left.getText(f)}) ${other} (${n.right.getText(f)})`,
            );
            swap(n, k, `(${n.left.getText(f)}) ${other} (${n.right.getText(f)})`);
          } else if (/^(&&|\|\|)$/.test(op)) {
            const jsx = /^\(?\s*</.test(n.right.getText(f));
            const a = add(
              'half',
              n,
              `without: ${flat(n.left.getText(f))}`,
              n.left,
              op === '&&' ? 'true' : 'false',
            );
            swap(n.left, a, op === '&&' ? 'true' : 'false');
            if (!jsx) {
              const b = add(
                'half',
                n,
                `without: ${flat(n.right.getText(f))}`,
                n.right,
                op === '&&' ? 'true' : 'false',
              );
              swap(n.right, b, op === '&&' ? 'true' : 'false');
            }
          } else if (op === '??') {
            const k = add('fallback', n, n.right.getText(f), n.right, 'undefined');
            swap(n.right, k, 'undefined');
          } else if (
            /^[-*/]$/.test(op) ||
            (op === '+' && (ts.isNumericLiteral(n.right) || ts.isNumericLiteral(n.left)))
          ) {
            const other = { '-': '+', '*': '/', '/': '*', '+': '-' }[op];
            const k = add('sum', n);
            swap(n, k, `(${n.left.getText(f)}) ${other} (${n.right.getText(f)})`);
          }
        }
        if (
          ts.isExpressionStatement(n) &&
          starts(n) &&
          !arid(n) &&
          !ts.isStringLiteral(n.expression) &&
          !(ts.isCallExpression(n.expression) && n.expression.expression.kind === K.SuperKeyword)
        ) {
          const k = add('line', n, undefined, n, '');
          put(n.getStart(f), n.end, `if (!${on(k)}) { `, ' }');
        }
        if (
          (ts.isThrowStatement(n) ||
            ts.isContinueStatement(n) ||
            (ts.isReturnStatement(n) && !n.expression)) &&
          starts(n)
        ) {
          const k = add('line', n, undefined, n, '');
          put(n.getStart(f), n.end, `if (!${on(k)}) { `, ' }');
        }
        if (ts.isReturnStatement(n) && n.expression && starts(n)) {
          const e = n.expression;
          if (e.kind === K.TrueKeyword || e.kind === K.FalseKeyword) {
            const k = add('value', n);
            swap(e, k, e.kind === K.TrueKeyword ? 'false' : 'true');
          } else if (
            e.kind !== K.NullKeyword &&
            e.getText(f) !== 'undefined' &&
            !ts.isFunctionLike(e) &&
            !(ts.isObjectLiteralExpression(e) && !e.properties.length) &&
            !(ts.isArrayLiteralExpression(e) && !e.elements.length)
          ) {
            const k = add('value', n);
            swap(e, k, 'undefined');
          }
        }
        if (
          ts.isVariableDeclaration(n) &&
          n.initializer &&
          starts(n) &&
          !ts.isFunctionLike(n.initializer) &&
          ts.isVariableDeclarationList(n.parent) &&
          !ts.isForOfStatement(n.parent.parent) &&
          !ts.isForInStatement(n.parent.parent) &&
          !ts.isForStatement(n.parent.parent)
        ) {
          const e = n.initializer;
          if (!(
            e.kind === K.NullKeyword ||
            e.getText(f) === 'undefined' ||
            ts.isStringLiteralLike(e) ||
            isBool(e) ||
            ts.isRegularExpressionLiteral(e)
          )) {
            const k = add('value', n);
            swap(e, k, 'undefined');
          }
        }
        if (
          ts.isPropertyAssignment(n) &&
          starts(n) &&
          !ts.isFunctionLike(n.initializer) &&
          !ts.isStringLiteralLike(n.initializer) &&
          !(n.initializer.kind === K.NullKeyword) &&
          !ts.isObjectLiteralExpression(n.initializer) &&
          !isBool(n.initializer)
        ) {
          const k = add('field', n);
          swap(n.initializer, k, 'undefined');
        }
        if (
          ts.isShorthandPropertyAssignment(n) &&
          starts(n) &&
          !n.objectAssignmentInitializer &&
          !assigned(n)
        ) {
          const k = add('field', n);
          edits.push({
            at: n.end,
            text: `: (${on(k)} ? undefined : ${n.name.text})`,
            open: false,
            size: 0,
          });
        }
        if (
          ts.isJsxAttribute(n) &&
          starts(n) &&
          n.initializer &&
          ts.isJsxExpression(n.initializer) &&
          n.initializer.expression &&
          !/^(className|style|key|title)$/.test(n.name.getText(f)) &&
          !isBool(n.initializer.expression) &&
          !ts.isConditionalExpression(n.initializer.expression)
        ) {
          const k = add('field', n);
          swap(n.initializer.expression, k, 'undefined');
        }
      }
      ts.forEachChild(n, visit);
      if (name) names.pop();
    };
    /** `({ a } = x)`: a name there is where a value goes, not a value. */
    const assigned = (n) => {
      let p = n.parent;
      while (
        p &&
        (ts.isObjectLiteralExpression(p) ||
          ts.isPropertyAssignment(p) ||
          ts.isParenthesizedExpression(p))
      )
        p = p.parent;
      return (
        !!p &&
        ts.isBinaryExpression(p) &&
        p.operatorToken.kind === K.EqualsToken &&
        p.left.pos <= n.pos &&
        n.end <= p.left.end
      );
    };
    visit(f);
    // At one place: what closes comes first (the smaller first), then what opens (the bigger first).
    edits.sort(
      (a, b) =>
        a.at - b.at ||
        Number(a.open) - Number(b.open) ||
        (a.open ? b.size - a.size : a.size - b.size),
    );
    let out = '',
      from = 0;
    for (const e of edits) {
      out += text.slice(from, e.at) + e.text;
      from = e.at;
    }
    writeFileSync(join(root, path), out + text.slice(from));
  }
  return list;
}
