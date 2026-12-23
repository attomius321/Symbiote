import type { CodeFile, FileKind } from '@symbiote/monitor';

/**
 * The kinds of file, in the menu's order, with their names (RM1, decision 323) and, where they have
 * one, the words a sentence counts them by.
 */
export const KINDS: readonly { kind: FileKind; label: string; counted?: string }[] = [
  { kind: 'source', label: 'Source', counted: 'source' },
  { kind: 'test', label: 'Tests', counted: 'tests' },
  { kind: 'docs', label: 'Docs', counted: 'docs' },
  { kind: 'data', label: 'Data', counted: 'data' },
  { kind: 'other', label: 'Other' },
  { kind: 'aside', label: 'Set Aside' },
];

/**
 * Where a file's colour steps up: at 250 lines of code, at 500 and at 1,000 (RM2, decision 332), one
 * hue, stronger with each (V119, decision 1256: red is an error's). Fixed, so a file keeps its colour
 * in every folder: measured on Symbiote, Bitwarden and Qwik, 6–20 % of the files are 250 lines or
 * more, 0.4–1.7 % 1,000.
 */
export const HEAT = [250, 500, 1000] as const;

/** A file's step by its lines: 0 under `HEAT[0]`, then 1, 2 and 3. */
export const heatOf = (lines: number) => HEAT.filter((bound) => lines >= bound).length;

/** What a file's colour says (RM2, decision 333): its lines (`heatOf`), or only its kind (RM1). */
export type Colour = 'lines' | 'kind';

/** A folder or a file, with the lines of the kinds turned on. */
export interface CodeNode {
  /** A file's name, a folder's, or a chain of single folders' (`src/main/java`); '' the root. */
  name: string;
  /** Repo-relative; a chain's deepest folder; '' the root. */
  path: string;
  /** Lines of code (not blank, not only a comment), a folder's added up. */
  lines: number;
  /** Files counted: 1 for a file. */
  files: number;
  /** A folder's, largest first (then by path). */
  children?: CodeNode[];
  /** A file's. */
  file?: CodeFile;
}

/** A node's share of the folder's lines, and whether the running share reaches half there. */
export interface ListRow {
  node: CodeNode;
  share: number;
  /** The first row at which the rows above and it hold half of the lines: a line after it. */
  half: boolean;
}

/** How a folder's code is spread over its files (decision 325). */
export interface Concentration {
  lines: number;
  files: number;
  /** The fewest files, largest first, that hold half of the lines. */
  half: number;
  /** The largest tenth of the files: how many, and their share. */
  tenth: number;
  tenthShare: number;
  /** The child holding the most, when there are two or more. */
  leader?: { name: string; share: number };
}

interface Draft {
  name: string;
  path: string;
  folders: Map<string, Draft>;
  files: CodeNode[];
}

/**
 * The folder tree of the files of the kinds turned on; a file without lines of code is left out
 * (it has no area). A chain of folders each holding only the next is one node (decision 324).
 */
export function codeTree(files: readonly CodeFile[], kinds: ReadonlySet<FileKind>): CodeNode {
  const root: Draft = { name: '', path: '', folders: new Map(), files: [] };
  for (const file of files) {
    if (!kinds.has(file.kind) || file.code === 0) continue;
    const parts = file.path.split('/');
    let folder = root;
    for (const part of parts.slice(0, -1)) {
      let next = folder.folders.get(part);
      if (!next) {
        next = {
          name: part,
          path: folder.path ? `${folder.path}/${part}` : part,
          folders: new Map(),
          files: [],
        };
        folder.folders.set(part, next);
      }
      folder = next;
    }
    folder.files.push({ name: parts.at(-1)!, path: file.path, lines: file.code, files: 1, file });
  }
  return finish(root, true);
}

function finish(draft: Draft, isRoot = false): CodeNode {
  let folder = draft;
  let name = draft.name;
  // A chain: a folder whose only content is one folder takes that folder's place.
  while (!isRoot && folder.files.length === 0 && folder.folders.size === 1) {
    folder = [...folder.folders.values()][0]!;
    name = `${name}/${folder.name}`;
  }
  const children = [...[...folder.folders.values()].map((f) => finish(f)), ...folder.files].sort(
    largestFirst,
  );
  return {
    name,
    path: folder.path,
    lines: children.reduce((sum, c) => sum + c.lines, 0),
    files: children.reduce((sum, c) => sum + c.files, 0),
    children,
  };
}

const largestFirst = (a: CodeNode, b: CodeNode) =>
  b.lines - a.lines || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

/**
 * The folder at `path`: the chain that holds it when it is inside one, else the nearest folder
 * above it (a file's folder, or the root for a path the tree no longer has).
 */
export function nodeAt(root: CodeNode, path: string): CodeNode {
  return crumbs(root, path).at(-1)!;
}

/** The folders from the root to the one at `path` (see `nodeAt`). */
export function crumbs(root: CodeNode, path: string): CodeNode[] {
  const trail = [root];
  let node = root;
  for (;;) {
    if (node.path === path) return trail;
    const next = node.children?.find(
      (child) =>
        child.children &&
        (path === child.path ||
          path.startsWith(`${child.path}/`) ||
          child.path.startsWith(`${path}/`)),
    );
    if (!next) return trail;
    trail.push(next);
    // A path inside a chain is the chain.
    if (next.path.startsWith(`${path}/`)) return trail;
    node = next;
  }
}

/** Every file under a node, largest first. */
function filesUnder(node: CodeNode, into: CodeNode[] = []): CodeNode[] {
  if (!node.children) into.push(node);
  else for (const child of node.children) filesUnder(child, into);
  return into;
}

function sortedFiles(node: CodeNode): CodeNode[] {
  return filesUnder(node).sort(largestFirst);
}

export function concentration(node: CodeNode): Concentration {
  const files = sortedFiles(node);
  let half = 0;
  for (let held = 0; half < files.length && held * 2 < node.lines; half++) {
    held += files[half]!.lines;
  }
  const tenth = Math.ceil(files.length / 10);
  const tenthLines = files.slice(0, tenth).reduce((sum, f) => sum + f.lines, 0);
  const children = node.children ?? [];
  const first = children[0];
  return {
    lines: node.lines,
    files: files.length,
    half,
    tenth,
    tenthShare: node.lines ? tenthLines / node.lines : 0,
    ...(children.length >= 2 && first
      ? { leader: { name: first.name, share: first.lines / node.lines } }
      : {}),
  };
}

export const count = (value: number) => value.toLocaleString('en-US');
/**
 * A share as "96 %", with a no-break space: a narrow page never wraps the number from its sign. Of
 * what is there and rounds to none, "<1 %".
 */
export const percent = (share: number) =>
  `${share > 0 && share < 0.005 ? '<1' : Math.round(share * 100)}\u00a0%`;
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

/** The kinds that count, as the toolbar's pop-up says them (V119). */
export function kindsLabel(kinds: ReadonlySet<FileKind>): string {
  const on = KINDS.filter(({ kind }) => kinds.has(kind));
  if (on.length === 0) return 'No Kinds';
  if (on.length === KINDS.length) return 'All Kinds';
  return on.length > 2 ? `${on.length} Kinds` : on.map(({ label }) => label).join(' and ');
}

/** The kinds that count, in a sentence; nothing for three or more, and for what has no word. */
function kindsWords(kinds: ReadonlySet<FileKind>): string | null {
  const on = KINDS.filter(({ kind }) => kinds.has(kind));
  if (on.length === 0 || on.length > 2 || on.some((kind) => !kind.counted)) return null;
  return on.map((kind) => kind.counted).join(' and ');
}

/** How much of what counts there is: "4,282 lines of source in 12 files" (V119). */
export function counted(
  { lines, files }: Pick<CodeNode, 'lines' | 'files'>,
  kinds: ReadonlySet<FileKind>,
): string {
  if (kinds.size === 0) return 'No kind of file is on';
  const words = kindsWords(kinds);
  const of = words ? ` of ${words}` : '';
  if (files === 0) return `No lines${of}`;
  return `${plural(lines, 'line', 'lines')}${of} in ${plural(files, 'file', 'files')}`;
}

/** The share `lines` are: of the folder in view, and inside a folder of all the `total` too. */
export function shareWords(
  lines: number,
  folder: CodeNode,
  total: number,
  kinds: ReadonlySet<FileKind>,
): string {
  const words = kindsWords(kinds);
  const ofAll = `${percent(lines / Math.max(1, total))} of ${words ? `the ${words}` : 'all lines'}`;
  return folder.path
    ? `${percent(lines / Math.max(1, folder.lines))} of ${folder.name}, ${ofAll}`
    : ofAll;
}

/**
 * A folder's lines and files, and how its code is spread (decision 325): how few files hold half,
 * what the largest tenth holds, and the child holding the most. A name and a value each (V119).
 */
export function folderFacts(c: Concentration): [name: string, value: string][] {
  if (c.files === 0) return [];
  const facts: [string, string][] = [
    ['Lines', count(c.lines)],
    ['Files', count(c.files)],
  ];
  if (c.files === 1) return facts;
  const share = percent(c.half / c.files);
  facts.push(['Half of it', `in ${plural(c.half, 'file', 'files')}, ${share} of them`]);
  facts.push(
    c.tenth === 1
      ? ['Largest file', percent(c.tenthShare)]
      : ['Largest 10\u00a0%', `${percent(c.tenthShare)}, in ${count(c.tenth)} files`],
  );
  if (c.leader) facts.push(['Most in', `${c.leader.name}, ${percent(c.leader.share)}`]);
  return facts;
}

/** The folder of the file at `path`, from the `folder` in view: '' right inside it. */
export function folderWithin(path: string, folder: string): string {
  const own = path.slice(0, Math.max(0, path.lastIndexOf('/')));
  return folder ? own.slice(folder.length + 1) : own;
}

function rows(nodes: readonly CodeNode[], total: number): ListRow[] {
  let held = 0;
  let halved = false;
  return nodes.map((node) => {
    held += node.lines;
    const half = !halved && held * 2 >= total;
    halved ||= half;
    return { node, share: total ? node.lines / total : 0, half };
  });
}

/** The folder's children, largest first, with their share (the list's "In this folder"). */
export function childRows(node: CodeNode): ListRow[] {
  return rows(node.children ?? [], node.lines);
}

/** Every file under the folder, largest first, up to `limit` (the list's "Largest files"). */
export function largestFiles(node: CodeNode, limit = 50): ListRow[] {
  return rows(sortedFiles(node), node.lines).slice(0, limit);
}
