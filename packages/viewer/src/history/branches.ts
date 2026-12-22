import type { HistoryRefs, RefList } from '@symbiote/core';

type Tag = RefList['tags'][number];

/** One line of the branches pane (V10b), in the order drawn. */
export type PanelEntry =
  /** A group: the local branches, a remote's, the tags (V119); its name folds it. */
  | { kind: 'section'; key: string; label: string; count: number; open: boolean }
  /** A folder of branch names (`fix/`); `count`: its branches (or matches). */
  | { kind: 'folder'; key: string; label: string; count: number; depth: number; open: boolean }
  | {
      kind: 'branch';
      key: string;
      /** What is shown: the name's last part under a folder or a remote, else the name. */
      label: string;
      /** The ref's name, as badges show it (`wip`, `origin/fix/one`). */
      name: string;
      depth: number;
      /** Its tip's row; null when the listing does not hold it. */
      row: number | null;
      current: boolean;
      upstream?: string;
      ahead?: number;
      behind?: number;
      gone?: boolean;
      /** Hidden from the graph (decision 645): its menu shows it again. */
      hidden?: boolean;
    }
  | { kind: 'tag'; key: string; name: string; sha: string }
  /** The tags left out: how many there are, listed with a click (its key toggled). */
  | { kind: 'more'; key: string; count: number };

export interface TreeOptions {
  /** The branch checked out: listed first. */
  current: string | null;
  /** Keeps branches and tags whose name holds it, any case; what holds a match opens. */
  filter: string;
  /** Groups and folders flipped from how they start: groups open, folders closed. */
  toggled: ReadonlySet<string>;
  /** Local branches listed before the current one, in this order (V23: `featuresFirst`). */
  first?: readonly string[];
  /** The tags, in any order (V119); the listing's refs have none. */
  tags?: readonly Tag[];
}

interface Folder {
  folders: Map<string, Folder>;
  branches: { label: string; name: string; row: number | null; hidden?: boolean }[];
  count: number;
}

const newFolder = (): Folder => ({ folders: new Map(), branches: [], count: 0 });

const byName = (a: string, b: string) => a.localeCompare(b, 'en');

/** The tags drawn until all are asked for: a repository can have thousands. */
const FEW_TAGS = 10;

/** The key of the row that lists every tag. */
const ALL_TAGS = 'tags:all';

/** `v0.10.0` after `v0.9.1`: a name's numbers count as numbers. */
const byVersion = new Intl.Collator('en', { numeric: true });

/**
 * The pane's lines, a group each: Local (`first` in its order, then the current branch, then by
 * name), every remote, in folders by `/` (folders first, by name), and Tags, the newest version
 * first. Groups start open and folders closed, unless `toggled`; with a filter, only what matches
 * stays, and what holds it opens.
 */
export function branchTree(refs: HistoryRefs, options: TreeOptions): PanelEntry[] {
  const needle = options.filter.trim().toLowerCase();
  const matches = (name: string) => name.toLowerCase().includes(needle);
  const entries: PanelEntry[] = [];
  /** A group's line; whether what it holds is drawn. */
  const group = (key: string, label: string, count: number): boolean => {
    const open = needle !== '' || !options.toggled.has(key);
    if (count > 0) entries.push({ kind: 'section', key, label, count, open });
    return open;
  };

  const rank = new Map(options.first?.map((name, i) => [name, i] as const));
  const local = refs.branches
    .filter((b) => matches(b.name))
    .sort((a, b) => {
      const ra = rank.get(a.name);
      const rb = rank.get(b.name);
      if (ra !== undefined || rb !== undefined) return (ra ?? Infinity) - (rb ?? Infinity);
      return a.name === options.current
        ? -1
        : b.name === options.current
          ? 1
          : byName(a.name, b.name);
    });
  if (group('local', 'Local', local.length)) {
    for (const b of local) {
      entries.push({
        kind: 'branch',
        key: `local:${b.name}`,
        label: b.name,
        name: b.name,
        depth: 0,
        row: b.row,
        current: b.name === options.current,
        ...(b.upstream ? { upstream: b.upstream } : {}),
        ...(b.ahead === undefined ? {} : { ahead: b.ahead }),
        ...(b.behind === undefined ? {} : { behind: b.behind }),
        ...(b.gone ? { gone: true } : {}),
        ...(b.hidden ? { hidden: true } : {}),
      });
    }
  }

  const remotes = new Map<string, Folder>();
  for (const r of refs.remotes) {
    if (!matches(r.name)) continue;
    const parts = r.branch.split('/');
    const label = parts.pop() ?? r.name;
    let folder = remotes.get(r.remote) ?? newFolder();
    remotes.set(r.remote, folder);
    folder.count++;
    for (const part of parts) {
      const next = folder.folders.get(part) ?? newFolder();
      folder.folders.set(part, next);
      folder = next;
      folder.count++;
    }
    folder.branches.push({
      label,
      name: r.name,
      row: r.row,
      ...(r.hidden ? { hidden: true } : {}),
    });
  }
  const walk = (folder: Folder, path: string, depth: number) => {
    for (const [name, inner] of [...folder.folders].sort(([a], [b]) => byName(a, b))) {
      const key = `remote:${path}${name}`;
      const open = needle !== '' || options.toggled.has(key);
      entries.push({ kind: 'folder', key, label: name, count: inner.count, depth, open });
      if (open) walk(inner, `${path}${name}/`, depth + 1);
    }
    for (const b of [...folder.branches].sort((x, y) => byName(x.label, y.label))) {
      entries.push({
        kind: 'branch',
        key: `remote:${b.name}`,
        label: b.label,
        name: b.name,
        depth,
        row: b.row,
        current: false,
        ...(b.hidden ? { hidden: true } : {}),
      });
    }
  };
  for (const [name, remote] of [...remotes].sort(([a], [b]) => byName(a, b))) {
    if (group(`remote:${name}`, name, remote.count)) walk(remote, `${name}/`, 0);
  }

  const tags = (options.tags ?? [])
    .filter((t) => matches(t.name))
    .sort((a, b) => byVersion.compare(b.name, a.name));
  if (group('tags', 'Tags', tags.length)) {
    const drawn = options.toggled.has(ALL_TAGS) ? tags : tags.slice(0, FEW_TAGS);
    for (const { name, sha } of drawn) entries.push({ kind: 'tag', key: `tag:${name}`, name, sha });
    if (drawn.length < tags.length) {
      entries.push({ kind: 'more', key: ALL_TAGS, count: tags.length });
    }
  }
  return entries;
}
