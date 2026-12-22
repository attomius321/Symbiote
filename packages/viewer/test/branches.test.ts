import type { HistoryRefs } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { branchTree, type PanelEntry } from '../src/history/branches.js';

const sha = (c: string) => c.repeat(40);
const remote = (name: string, row: number | null = 1) => {
  const [origin = '', ...rest] = name.split('/');
  return { name, remote: origin, branch: rest.join('/'), sha: sha('r'), row };
};
const REFS: HistoryRefs = {
  version: 'v1',
  branches: [
    { name: 'wip', sha: sha('w'), upstream: 'origin/wip', ahead: 2, behind: 1, row: 3 },
    { name: 'main', sha: sha('m'), upstream: 'origin/main', ahead: 0, behind: 0, row: 0 },
    { name: 'old', sha: sha('o'), upstream: 'origin/old', gone: true, row: 9 },
    { name: 'alpha', sha: sha('a'), row: 5 },
  ],
  remotes: [
    remote('origin/wip'),
    remote('origin/main', 0),
    remote('origin/topic'),
    remote('origin/fix/two'),
    remote('origin/fix/one'),
    remote('origin/feature/deep/x', 40),
    remote('upstream/main', null),
  ],
};
const tree = (filter = '', toggled: string[] = []) =>
  branchTree(REFS, { current: 'main', filter, toggled: new Set(toggled) });
/** Entries as short strings: the shape is easier to read than objects. */
const show = (entries: PanelEntry[]) =>
  entries.map((e) => {
    const pad = 'depth' in e ? '  '.repeat(e.depth) : '';
    if (e.kind === 'section') return `${e.open ? '#' : '#▸'} ${e.label} ${e.count}`;
    if (e.kind === 'folder') return `${pad}${e.open ? '▾' : '▸'} ${e.label}/ ${e.count}`;
    if (e.kind === 'tag') return `◇ ${e.name}`;
    if (e.kind === 'more') return `… all ${e.count}`;
    return `${pad}${e.current ? '● ' : ''}${e.label}`;
  });

describe('branchTree', () => {
  it('lists local branches (the current first), then each remote a group, folders closed', () => {
    expect(show(tree())).toEqual([
      '# Local 4',
      '● main',
      'alpha',
      'old',
      'wip',
      '# origin 6',
      '▸ feature/ 1',
      '▸ fix/ 2',
      'main',
      'topic',
      'wip',
      '# upstream 1',
      'main',
    ]);
  });

  it("carries each branch's full name, tip row, and how far it is from its upstream", () => {
    const entries = tree();
    expect(entries.find((e) => e.kind === 'branch' && e.name === 'wip')).toMatchObject({
      row: 3,
      upstream: 'origin/wip',
      ahead: 2,
      behind: 1,
    });
    expect(entries.find((e) => e.kind === 'branch' && e.name === 'old')).toMatchObject({
      gone: true,
    });
    expect(entries.find((e) => e.kind === 'branch' && e.name === 'upstream/main')).toMatchObject({
      label: 'main',
      row: null,
      depth: 0,
    });
  });

  it('opens a folder toggled, nested folders one level at a time, and closes a group', () => {
    expect(show(tree('', ['remote:origin/fix', 'remote:origin/feature']))).toEqual([
      '# Local 4',
      '● main',
      'alpha',
      'old',
      'wip',
      '# origin 6',
      '▾ feature/ 1',
      '  ▸ deep/ 1',
      '▾ fix/ 2',
      '  one',
      '  two',
      'main',
      'topic',
      'wip',
      '# upstream 1',
      'main',
    ]);
    expect(show(tree('', ['remote:origin', 'local']))).toEqual([
      '#▸ Local 4',
      '#▸ origin 6',
      '# upstream 1',
      'main',
    ]);
  });

  it('filters on the whole name, any case: folders with matches open, counts are matches', () => {
    expect(show(tree('DEEP', ['remote:origin']))).toEqual([
      '# origin 1',
      '▾ feature/ 1',
      '  ▾ deep/ 1',
      '    x',
    ]);
    expect(show(tree('wip', ['local']))).toEqual(['# Local 1', 'wip', '# origin 1', 'wip']);
    expect(show(tree('fix/t'))).toEqual(['# origin 1', '▾ fix/ 1', '  two']);
    expect(tree('zzz')).toEqual([]);
  });

  it('lists the local branches given first in that order, then the current one, then by name (V23)', () => {
    const firstly = (first: string[], filter = '') =>
      branchTree(REFS, { current: 'main', filter, toggled: new Set(), first });
    // Workspaces first: the one that needs the person and acted last on top. Remotes as they were.
    expect(show(firstly(['wip', 'old']))).toEqual([
      '# Local 4',
      'wip',
      'old',
      '● main',
      'alpha',
      ...show(tree()).slice(5),
    ]);
    // A name that is no local branch (gone, or only a remote's) changes nothing.
    expect(show(firstly(['gone', 'origin/topic']))).toEqual(show(tree()));
    expect(show(firstly([]))).toEqual(show(tree()));
    // The filter keeps the order.
    const local = (entries: PanelEntry[]) =>
      show(entries.filter((e) => e.kind === 'branch' && e.key.startsWith('local:')));
    expect(local(firstly(['old', 'alpha'], 'L'))).toEqual(['old', 'alpha']);
    expect(local(firstly(['alpha', 'old'], 'L'))).toEqual(['alpha', 'old']);
  });
});

// V119: the drawing's third group, read from `api/refs` as the listing's branches have none.
describe('branchTree: tags', () => {
  const tags = (...names: string[]) => names.map((name) => ({ name, sha: sha('t') }));
  const withTags = (names: string[], filter = '', toggled: string[] = []) =>
    branchTree(
      { version: 'v1', branches: [], remotes: [] },
      { current: 'main', filter, toggled: new Set(toggled), tags: tags(...names) },
    );
  const MANY = Array.from({ length: 14 }, (_, i) => `v0.${i}.0`);

  it('lists the newest version first, whatever order git gave', () => {
    expect(show(withTags(['v0.10.0', 'v0.2.0', 'v0.9.1', 'nightly']))).toEqual([
      '# Tags 4',
      '◇ v0.10.0',
      '◇ v0.9.1',
      '◇ v0.2.0',
      '◇ nightly',
    ]);
    expect(show(withTags([]))).toEqual([]);
  });

  it('draws the first ten of many, then a row that lists them all', () => {
    const some = show(withTags(MANY));
    expect(some.slice(0, 3)).toEqual(['# Tags 14', '◇ v0.13.0', '◇ v0.12.0']);
    expect(some.slice(-2)).toEqual(['◇ v0.4.0', '… all 14']);
    expect(show(withTags(MANY, '', ['tags:all']))).toHaveLength(15);
    expect(show(withTags(MANY, '', ['tags:all'])).at(-1)).toBe('◇ v0.0.0');
  });

  it('filters and folds them as the branches', () => {
    expect(show(withTags(MANY, 'V0.1'))).toEqual([
      '# Tags 5',
      '◇ v0.13.0',
      '◇ v0.12.0',
      '◇ v0.11.0',
      '◇ v0.10.0',
      '◇ v0.1.0',
    ]);
    expect(show(withTags(MANY, '', ['tags']))).toEqual(['#▸ Tags 14']);
  });
});

describe('branchTree: hidden branches (decision 645)', () => {
  it('carries which branches are hidden from the graph, local and remote', () => {
    const refs: HistoryRefs = {
      ...REFS,
      branches: REFS.branches.map((b) =>
        b.name === 'wip' ? { ...b, row: null, hidden: true } : b,
      ),
      remotes: REFS.remotes.map((r) =>
        r.name === 'origin/topic' ? { ...r, row: null, hidden: true } : r,
      ),
    };
    const entries = branchTree(refs, { current: 'main', filter: '', toggled: new Set() });
    const hidden = entries.flatMap((e) => (e.kind === 'branch' && e.hidden ? [e.name] : []));
    expect(hidden).toEqual(['wip', 'origin/topic']);
  });
});
