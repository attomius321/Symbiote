import { afterEach, describe, expect, it, vi } from 'vitest';
import { keptViewport, pickBox, pickDrawn, pickSide } from '../src/live/live-pick.js';
import {
  HIVE_PICK,
  decorateLive,
  liveLayout,
  pickOfNode,
  pickOfRoute,
  readLiveView,
  writeLiveView,
  type LivePick,
} from '../src/live/hive-live-spec.js';

// What a click on Live's canvas picks, the side its details open at, the marks a pick and a hover put
// on React Flow's nodes and edges, and the pick and the view the tab keeps (V112d, decisions 1173 and
// 1175; V119).

describe('what a click picks', () => {
  it('a group, one of its stations, a participant; Hive and the rest pick Hive', () => {
    expect(pickOfNode('g:fix/13-clock-of-a-negative-span')).toEqual({
      kind: 'group',
      key: 'fix/13-clock-of-a-negative-span',
    });
    expect(pickOfNode('g:#14')).toEqual({ kind: 'group', key: '#14' });
    expect(pickOfNode('s:feature/hive-pull-requests:review')).toEqual({
      kind: 'group',
      key: 'feature/hive-pull-requests',
      station: 'review',
    });
    expect(pickOfNode('p:limits')).toEqual({ kind: 'participant', name: 'limits' });
    expect(pickOfNode('p:merge-queue')).toEqual({ kind: 'participant', name: 'merge-queue' });
    expect(pickOfNode('p:hive')).toEqual(HIVE_PICK);
    expect(pickOfNode('spine')).toEqual(HIVE_PICK);
  });

  it('a line picks its group’s station; on the spine, the participant it starts from', () => {
    expect(
      pickOfRoute({ kind: 'group', group: 'fix/1', station: 'land', ends: ['group', 'hive'] }),
    ).toEqual({ kind: 'group', key: 'fix/1', station: 'land' });
    // A quiet group's line to Hive has no wire, so no station.
    expect(pickOfRoute({ kind: 'group', group: 'fix/1', ends: ['group', 'hive'] })).toEqual({
      kind: 'group',
      key: 'fix/1',
    });
    expect(pickOfRoute({ kind: 'spine', ends: ['merge-queue', 'main'] })).toEqual({
      kind: 'participant',
      name: 'merge-queue',
    });
    expect(pickOfRoute({ kind: 'spine', ends: ['hive', 'limits'] })).toEqual(HIVE_PICK);
  });

  it('a pick no longer drawn falls back to Hive; a station gone, to its group', () => {
    const groups = [
      { key: 'fix/1', stations: [{ name: 'write' }, { name: 'land' }, { name: 'request' }] },
      { key: '#14', stations: [{ name: 'write' }] },
    ] as const;
    const kept: LivePick = { kind: 'group', key: 'fix/1', station: 'request' };
    expect(pickDrawn(kept, groups)).toBe(kept);
    expect(pickDrawn({ kind: 'group', key: 'fix/2' }, groups)).toEqual(HIVE_PICK);
    expect(pickDrawn({ kind: 'group', key: '#14', station: 'review' }, groups)).toEqual({
      kind: 'group',
      key: '#14',
    });
    const limits: LivePick = { kind: 'participant', name: 'limits' };
    expect(pickDrawn(limits, groups)).toBe(limits);
  });
});

describe('where what is picked stands (V119)', () => {
  const layout = liveLayout({
    width: 1040,
    height: 848,
    groups: ['fix/1', 'fix/2', 'fix/3'].map((key) => ({ key, branch: key })),
    wires: [],
  });
  const main: LivePick = { kind: 'participant', name: 'main' };

  it('a card, a participant’s disc and words; none for Hive, or what is not drawn', () => {
    const card = layout.groups.find((g) => g.key === 'fix/2')!;
    expect(pickBox(layout, { kind: 'group', key: 'fix/2' })).toMatchObject({
      x: card.x,
      y: card.y,
      width: card.width,
      height: card.height,
    });
    const { x, words, top, bottom } = layout.spine.participants.main;
    expect(pickBox(layout, main)).toEqual({
      x: x - words / 2,
      y: top,
      width: words,
      height: bottom - top,
    });
    expect(pickBox(layout, HIVE_PICK)).toBeNull();
    expect(pickBox(layout, { kind: 'group', key: 'fix/9' })).toBeNull();
  });

  it('its details open at the other side; in the middle, at the right', () => {
    const side = (pick: LivePick) => pickSide(layout, pick);
    expect(side({ kind: 'group', key: 'fix/1' })).toBe('right');
    expect(side({ kind: 'group', key: 'fix/2' })).toBe('right');
    expect(side({ kind: 'group', key: 'fix/3' })).toBe('left');
    expect(side({ kind: 'participant', name: 'watch' })).toBe('right');
    expect(side(main)).toBe('left');
    expect(side(HIVE_PICK)).toBe('right');
  });
});

describe('the marks', () => {
  const nodes: { id: string; className?: string }[] = [
    { id: 'spine' },
    { id: 'p:hive' },
    { id: 'p:limits' },
    { id: 'g:fix/1' },
    { id: 's:fix/1:write' },
    { id: 's:fix/1:land' },
    { id: 'g:fix/2' },
  ];
  const edges: { id: string; className?: string }[] = [
    { id: 'r:fix/1 land merge-queue' },
    { id: 'r:merge-queue main' },
  ];

  it('only the picked nodes and the lit edge change; every other is the same object', () => {
    const out = decorateLive(
      nodes,
      edges,
      { kind: 'group', key: 'fix/1', station: 'land' },
      'merge-queue main',
    );
    const changed = out.nodes.filter((n, i) => n !== nodes[i]).map((n) => n.id);
    expect(changed).toEqual(['g:fix/1', 's:fix/1:land']);
    expect(out.nodes.find((n) => n.id === 'g:fix/1')?.className).toBe('live-picked');
    expect(out.nodes.find((n) => n.id === 's:fix/1:land')?.className).toBe('live-picked');
    expect(out.edges[0]).toBe(edges[0]);
    expect(out.edges[1]).toEqual({ id: 'r:merge-queue main', className: 'live-lit' });
  });

  it('a participant, Hive, or nothing marked', () => {
    const limits = decorateLive(nodes, edges, { kind: 'participant', name: 'limits' }, null);
    expect(limits.nodes.filter((n) => n.className).map((n) => n.id)).toEqual(['p:limits']);
    const hive = decorateLive(nodes, edges, HIVE_PICK, null);
    expect(hive.nodes.filter((n) => n.className).map((n) => n.id)).toEqual(['p:hive']);
    const none = decorateLive(nodes, edges, null, null);
    expect(none.nodes.every((n, i) => n === nodes[i])).toBe(true);
    expect(none.edges.every((e, i) => e === edges[i])).toBe(true);
  });
});

describe('what the tab keeps', () => {
  afterEach(() => vi.unstubAllGlobals());

  const storage = () => {
    const held = new Map<string, string>();
    return {
      getItem: (key: string) => held.get(key) ?? null,
      setItem: (key: string, value: string) => void held.set(key, value),
    };
  };

  it('the pick and the view, read back; the view only at the same size', () => {
    vi.stubGlobal('window', { sessionStorage: storage() });
    expect(readLiveView()).toBeNull();
    const view = { x: -120, y: 40, zoom: 1.25, width: 1796, height: 1180 };
    writeLiveView({ pick: { kind: 'group', key: 'fix/1', station: 'review' }, view });
    const kept = readLiveView();
    expect(kept).toEqual({ pick: { kind: 'group', key: 'fix/1', station: 'review' }, view });
    expect(keptViewport(kept, 1796, 1180)).toEqual({ x: -120, y: 40, zoom: 1.25 });
    expect(keptViewport(kept, 1156, 754)).toBeNull();
    expect(keptViewport(null, 1796, 1180)).toBeNull();
  });

  it('blocked or unreadable storage keeps nothing and throws nothing', () => {
    vi.stubGlobal('window', {
      get sessionStorage(): Storage {
        throw new Error('blocked');
      },
    });
    expect(readLiveView()).toBeNull();
    expect(() => writeLiveView({ pick: HIVE_PICK })).not.toThrow();
    const odd = storage();
    odd.setItem('symbiote-live-view', '{"pick":{"kind":"nonsense"}}');
    vi.stubGlobal('window', { sessionStorage: odd });
    expect(readLiveView()).toBeNull();
  });
});
