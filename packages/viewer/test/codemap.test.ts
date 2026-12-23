import { describe, expect, it } from 'vitest';
import type { CodeFile, FileKind } from '@symbiote/monitor';
import {
  childRows,
  codeTree,
  concentration,
  counted,
  crumbs,
  folderFacts,
  folderWithin,
  HEAT,
  heatOf,
  kindsLabel,
  largestFiles,
  nodeAt,
  percent,
  shareWords,
} from '../src/monitor/codemap.js';

const file = (path: string, code: number, kind: FileKind = 'source'): CodeFile => ({
  path,
  kind,
  language: 'TypeScript',
  lines: code,
  code,
  comments: 0,
  blank: 0,
});

const FILES = [
  file('src/a.ts', 600),
  file('src/b.ts', 300),
  file('src/deep/only/c.ts', 50),
  file('lib/d.ts', 40),
  file('lib/e.ts', 10),
  file('README.md', 200, 'docs'),
  file('src/a.test.ts', 400, 'test'),
  file('src/empty.ts', 0),
];
const SOURCE = new Set<FileKind>(['source']);

describe('codeTree', () => {
  it('adds up the lines of the kinds on, by folder, largest first; a file with none is left out', () => {
    const root = codeTree(FILES, SOURCE);
    expect(root).toMatchObject({ path: '', lines: 1000, files: 5 });
    expect(root.children?.map((c) => [c.name, c.path, c.lines, c.files])).toEqual([
      ['src', 'src', 950, 3],
      ['lib', 'lib', 50, 2],
    ]);
    const src = root.children![0]!;
    expect(src.children?.map((c) => [c.name, c.lines])).toEqual([
      ['a.ts', 600],
      ['b.ts', 300],
      ['deep/only', 50],
    ]);
    expect(src.children![0]!.file?.path).toBe('src/a.ts');
  });

  it('shows a chain of single folders as one name, with the deepest path', () => {
    const src = codeTree(FILES, SOURCE).children![0]!;
    const chain = src.children![2]!;
    expect(chain).toMatchObject({ name: 'deep/only', path: 'src/deep/only', lines: 50 });
    expect(chain.children?.map((c) => c.path)).toEqual(['src/deep/only/c.ts']);
  });

  it('counts the kinds turned on, and only those', () => {
    expect(codeTree(FILES, new Set(['source', 'test'])).lines).toBe(1400);
    const docs = codeTree(FILES, new Set(['docs']));
    expect(docs.children?.map((c) => c.path)).toEqual(['README.md']);
    expect(codeTree(FILES, new Set()).children).toEqual([]);
  });

  it('orders equal sizes by path, so a reload draws the same picture', () => {
    const root = codeTree([file('b.ts', 5), file('a.ts', 5)], SOURCE);
    expect(root.children?.map((c) => c.path)).toEqual(['a.ts', 'b.ts']);
  });
});

describe('nodeAt and crumbs', () => {
  const root = codeTree(FILES, SOURCE);
  it('finds a folder, the chain holding a folder, else the nearest folder above', () => {
    expect(nodeAt(root, 'src').path).toBe('src');
    expect(nodeAt(root, 'src/deep').path).toBe('src/deep/only');
    expect(nodeAt(root, 'src/deep/only').path).toBe('src/deep/only');
    expect(nodeAt(root, 'src/a.ts').path).toBe('src');
    expect(nodeAt(root, 'gone/away').path).toBe('');
    expect(nodeAt(root, '').path).toBe('');
  });

  it('lists the folders from the root to the one in view', () => {
    expect(crumbs(root, 'src/deep/only').map((n) => n.name)).toEqual(['', 'src', 'deep/only']);
    expect(crumbs(root, '').map((n) => n.path)).toEqual(['']);
  });
});

describe('concentration', () => {
  const root = codeTree(FILES, SOURCE);
  it('finds how few files hold half, the largest tenth, and the leading folder', () => {
    expect(concentration(root)).toEqual({
      lines: 1000,
      files: 5,
      half: 1,
      tenth: 1,
      tenthShare: 0.6,
      leader: { name: 'src', share: 0.95 },
    });
    expect(concentration(nodeAt(root, 'lib'))).toMatchObject({ half: 1, leader: { name: 'd.ts' } });
  });

  // V119: the inspector says it as facts, a name and a value each; the lines and the files first.
  it('says it as facts', () => {
    expect(folderFacts(concentration(root))).toEqual([
      ['Lines', '1,000'],
      ['Files', '5'],
      ['Half of it', 'in 1 file, 20\u00a0% of them'],
      ['Largest file', '60\u00a0%'],
      ['Most in', 'src, 95\u00a0%'],
    ]);
    const many = codeTree(
      Array.from({ length: 20 }, (_, i) => file(`f${String(i).padStart(2, '0')}.ts`, i + 1)),
      SOURCE,
    );
    expect(folderFacts(concentration(many))).toEqual([
      ['Lines', '210'],
      ['Files', '20'],
      ['Half of it', 'in 6 files, 30\u00a0% of them'],
      ['Largest 10\u00a0%', '19\u00a0%, in 2 files'],
      ['Most in', 'f19.ts, 10\u00a0%'],
    ]);
    // One file says nothing about how code is spread; nothing counted has no facts.
    const one = codeTree([file('a.ts', 1)], SOURCE);
    expect(folderFacts(concentration(one))).toEqual([
      ['Lines', '1'],
      ['Files', '1'],
    ]);
    expect(folderFacts(concentration(codeTree([], SOURCE)))).toEqual([]);
  });
});

// V119: what counts is a pop-up in the toolbar, and the line under the title says how much of it there is.
describe('the kinds that count', () => {
  const on = (...kinds: FileKind[]) => new Set(kinds);
  it('has a label for the pop-up', () => {
    expect(kindsLabel(on('source'))).toBe('Source');
    expect(kindsLabel(on('test', 'source'))).toBe('Source and Tests');
    expect(kindsLabel(on('source', 'test', 'docs'))).toBe('3 Kinds');
    expect(kindsLabel(on('source', 'test', 'docs', 'data', 'other', 'aside'))).toBe('All Kinds');
    expect(kindsLabel(on())).toBe('No Kinds');
  });

  it("counts them in the toolbar's line", () => {
    const all = codeTree(FILES, SOURCE);
    expect(counted(all, SOURCE)).toBe('1,000 lines of source in 5 files');
    expect(counted({ lines: 1, files: 1 }, on('test'))).toBe('1 line of tests in 1 file');
    expect(counted({ lines: 1400, files: 6 }, on('source', 'test'))).toBe(
      '1,400 lines of source and tests in 6 files',
    );
    // Three kinds or more, and files that have no name of their own: only how many.
    expect(counted({ lines: 9, files: 2 }, on('source', 'test', 'docs'))).toBe(
      '9 lines in 2 files',
    );
    expect(counted({ lines: 9, files: 2 }, on('other'))).toBe('9 lines in 2 files');
    expect(counted({ lines: 0, files: 0 }, on('docs'))).toBe('No lines of docs');
    expect(counted({ lines: 0, files: 0 }, on('aside'))).toBe('No lines');
    expect(counted({ lines: 0, files: 0 }, on())).toBe('No kind of file is on');
  });

  it('says a share: of the folder in view, and inside a folder of everything too', () => {
    const root = codeTree(FILES, SOURCE);
    expect(shareWords(600, root, root.lines, SOURCE)).toBe('60\u00a0% of the source');
    expect(shareWords(40, nodeAt(root, 'lib'), root.lines, SOURCE)).toBe(
      '80\u00a0% of lib, 4\u00a0% of the source',
    );
    expect(shareWords(10, root, 1000, on('source', 'test'))).toBe(
      '1\u00a0% of the source and tests',
    );
    expect(shareWords(10, root, 1000, on('source', 'other'))).toBe('1\u00a0% of all lines');
  });
});

describe('the list', () => {
  const root = codeTree(FILES, SOURCE);
  it("ranks the folder's children with their share, and marks where half is reached", () => {
    expect(childRows(root).map((r) => [r.node.name, r.share, r.half])).toEqual([
      ['src', 0.95, true],
      ['lib', 0.05, false],
    ]);
  });

  it('ranks every file under the folder, up to a limit', () => {
    expect(largestFiles(root, 3).map((r) => [r.node.path, r.share, r.half])).toEqual([
      ['src/a.ts', 0.6, true],
      ['src/b.ts', 0.3, false],
      ['src/deep/only/c.ts', 0.05, false],
    ]);
  });
});

describe('percent', () => {
  it('rounds a share, and never to nothing what is there', () => {
    expect([1, 0.746, 0.005, 0.0049, 0.0001, 0].map(percent)).toEqual([
      '100\u00a0%',
      '75\u00a0%',
      '1\u00a0%',
      '<1\u00a0%',
      '<1\u00a0%',
      '0\u00a0%',
    ]);
  });
});

// V119: beside a file's name in the list, muted: the folder it is in, from the one in view.
describe('folderWithin', () => {
  it("says a file's folder from the folder in view, nothing right inside it", () => {
    expect(folderWithin('src/pricing/rules.ts', '')).toBe('src/pricing');
    expect(folderWithin('src/pricing/rules.ts', 'src')).toBe('pricing');
    expect(folderWithin('src/pricing/rules.ts', 'src/pricing')).toBe('');
    expect(folderWithin('README.md', '')).toBe('');
  });
});

describe('heatOf', () => {
  // RM2 (decision 332): a file's colour by its own lines of code, the same steps at every folder.
  it('gives a file its step by its lines: under 250, 250, 500, 1,000 and more', () => {
    expect(HEAT).toEqual([250, 500, 1000]);
    expect([0, 1, 249, 250, 499, 500, 999, 1000, 7968].map(heatOf)).toEqual([
      0, 0, 0, 1, 1, 2, 2, 3, 3,
    ]);
  });
});
