// What each changed line is, by TypeScript's own parser on both sides: logic, type, import, comment,
// markup, bracket, blank or moved; tests, docs, styles and generated files by their path.
//
//   node kinds.mjs <base> <head>     one change
//   node kinds.mjs --merges 80       the last merges into main that touch product code
import { execFile, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ts = createRequire(import.meta.url)('typescript');
const REPO = fileURLToPath(new URL('../../..', import.meta.url));
const git = (args, input) =>
  execFileSync('git', ['-C', REPO, ...args], { input, encoding: 'utf8', maxBuffer: 1 << 29 });
const show = (sha, path) => {
  try {
    return execFileSync('git', ['-C', REPO, 'show', `${sha}:${path}`], {
      encoding: 'utf8',
      maxBuffer: 1 << 28,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return '';
  }
};

/** What a file is, by its path. */
export function area(path) {
  if (/^spikes\//.test(path)) return 'spike';
  if (/__snapshots__|\.snap$|pnpm-lock|\/fixtures\//.test(path)) return 'generated';
  if (/\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)(test|tests|e2e)\//.test(path)) return 'tests';
  if (/\.md$|(^|\/)docs\//.test(path)) return 'docs';
  if (/\.css$/.test(path)) return 'styles';
  return /\.[cm]?[jt]sx?$/.test(path) ? 'code' : 'other';
}

/** Each line's kind, by its number (1 is the first). */
export function lineKinds(text, path) {
  const file = ts.createSourceFile(
    path,
    text,
    ts.ScriptTarget.Latest,
    true,
    path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const lines = text.split('\n');
  const kinds = new Array(lines.length + 1).fill('comment');
  const each = (node, act) => {
    const line = (at) => file.getLineAndCharacterOfPosition(at).line + 1;
    for (let l = line(node.getStart(file)); l <= line(node.getEnd()); l++) act(l);
  };
  // A line with a token is logic; one without is a comment.
  const tokens = (node) => {
    if (node.getChildCount(file) === 0) {
      if (node.getWidth(file) > 0) each(node, (l) => (kinds[l] = 'logic'));
      return;
    }
    for (const child of node.getChildren(file)) {
      const doc =
        child.kind >= ts.SyntaxKind.FirstJSDocNode && child.kind <= ts.SyntaxKind.LastJSDocNode;
      if (!doc) tokens(child);
    }
  };
  file.statements.forEach(tokens);
  const wider = (node) => {
    const instead = (kind) => each(node, (l) => kinds[l] === 'logic' && (kinds[l] = kind));
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      each(node, (l) => (kinds[l] = 'import'));
    } else if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
      instead('type');
    } else {
      if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) {
        instead('markup');
      }
      ts.forEachChild(node, wider);
    }
  };
  ts.forEachChild(file, wider);
  lines.forEach((line, i) => {
    if (line.trim() === '') kinds[i + 1] = 'blank';
    else if (kinds[i + 1] === 'logic' && /^[\])}>;,\s]+$/.test(line)) kinds[i + 1] = 'bracket';
  });
  return kinds;
}

/** The change's files, each with its changed lines: side, number and kind. */
export function changedLines(base, head) {
  const files = [];
  let file, old, now;
  for (const line of git(['diff', '-M', '-U0', '--no-color', base, head]).split('\n')) {
    if (line.startsWith('diff --git')) {
      const path = / b\/(.*)$/.exec(line)[1];
      file = { path, area: area(path), lines: [] };
      files.push(file);
      continue;
    }
    if (line.startsWith('rename from ')) file.from = line.slice(12);
    if (
      /^(index|---|\+\+\+|new file|deleted|similarity|rename|old mode|new mode|Binary)/.test(line)
    )
      continue;
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
    if (hunk) [old, now] = [+hunk[1], +hunk[2]];
    else if (line[0] === '+') file.lines.push({ s: '+', l: now++, text: line.slice(1).trim() });
    else if (line[0] === '-') file.lines.push({ s: '-', l: old++, text: line.slice(1).trim() });
  }
  // A line of code taken out here and put back there, word for word, was moved.
  const gone = new Map();
  const code = files.filter((f) => f.area === 'code');
  for (const f of files) if (f.area !== 'code') f.lines.forEach((x) => (x.kind = f.area));
  for (const f of code) {
    const before = lineKinds(show(base, f.from ?? f.path), f.path);
    const after = lineKinds(show(head, f.path), f.path);
    for (const x of f.lines) {
      x.kind = (x.s === '+' ? after : before)[x.l] ?? 'logic';
      const counts = x.s === '-' && x.text.length >= 12 && !['blank', 'bracket'].includes(x.kind);
      if (counts) gone.set(x.text, [...(gone.get(x.text) ?? []), x]);
    }
  }
  for (const f of code) {
    for (const x of f.lines) {
      if (x.s !== '+' || x.text.length < 12 || !gone.get(x.text)?.length) continue;
      gone.get(x.text).shift().kind = 'moved';
      x.kind = 'moved';
    }
  }
  return files;
}

/** How many lines of each kind. */
export function count(files) {
  const sum = {};
  for (const f of files) for (const x of f.lines) sum[x.kind] = (sum[x.kind] ?? 0) + 1;
  return sum;
}

/** A merge's files, lines and kinds; nothing when it touches no product code, or is a spike's. */
function mergeRow(sha) {
  const files = changedLines(git(['merge-base', `${sha}^1`, `${sha}^2`]).trim(), `${sha}^2`);
  const has = (kind) => files.some((f) => f.area === kind && f.lines.length);
  if (!has('code') || has('spike')) return [];
  const kinds = count(files);
  const lines = Object.values(kinds).reduce((sum, n) => sum + n, 0);
  return [{ files: files.length, lines, kinds }];
}

/** The merges in four processes: parsing both sides of every file is what takes the time. */
async function mergeRows(shas) {
  const run = promisify(execFile);
  const self = fileURLToPath(import.meta.url);
  const parts = await Promise.all(
    [0, 1, 2, 3].map(async (part) => {
      const mine = shas.filter((_, i) => i % 4 === part);
      if (!mine.length) return [];
      const { stdout } = await run(process.execPath, [self, '--rows', ...mine]);
      return JSON.parse(stdout);
    }),
  );
  return parts.flat();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [a, b, ...more] = process.argv.slice(2);
  if (a === '--rows') {
    console.log(JSON.stringify([b, ...more].flatMap(mergeRow)));
  } else if (a === '--merges') {
    const list = git(['log', '--merges', '--first-parent', 'main', `-${b}`, '--format=%H']);
    const rows = await mergeRows(list.trim().split('\n'));
    const middle = (all) => all.sort((x, y) => x - y)[Math.floor((all.length - 1) / 2)];
    const logic = rows.map((r) => (r.kinds.logic ?? 0) / r.lines);
    console.log(
      `${rows.length} merges with product code: median ${middle(rows.map((r) => r.files))} files, ` +
        `${middle(rows.map((r) => r.lines))} lines, logic ${(100 * middle(logic)).toFixed(1)} %`,
    );
    const names = [...new Set(rows.flatMap((r) => Object.keys(r.kinds)))];
    const share = (k) => rows.reduce((sum, r) => sum + (r.kinds[k] ?? 0) / r.lines, 0) / rows.length;
    for (const k of names.sort((x, y) => share(y) - share(x))) {
      console.log(`  ${k.padEnd(10)} ${(100 * share(k)).toFixed(1)} % of a merge on average`);
    }
  } else {
    const files = changedLines(a, b);
    console.log(files.length, 'files', JSON.stringify(count(files)));
  }
}
