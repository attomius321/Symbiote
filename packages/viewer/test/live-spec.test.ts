// What Live's engine draws for a mode other than Hive (V117a, decisions 1226–1229), on a test spec:
// the switches Hive leaves at its own values (no tether, no round's arc, a participant drawn only
// while wired), regions of one and two participants, and the core's pick kept as the spec says.
// Hive's goldens (`live-golden.test.ts`) cannot prove these: Hive never takes them.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { liveNodes } from '../src/live/live-flow.js';
import { liveLayout } from '../src/live/live-layout.js';
import { readKept, writeKept } from '../src/live/live-view.js';
import { CORE_PICK, pickOfNode, readLiveView, writeLiveView } from '../src/live/live-pick.js';
import type { LiveGroupIn, LiveSpec, LiveWireIn } from '../src/live/live-spec.js';
import { HIVE_LIVE, HIVE_PICK, liveLayout as hiveLayout } from '../src/live/hive-live-spec.js';
import { jumpOfKey } from '../src/live/live-keys.js';

type P = 'left' | 'me' | 'queue' | 'target' | 'late';
type S = 'one' | 'two' | 'three' | 'four';

const none = () => null;
/** A mode with no tether, no arc, a participant drawn only while wired, and lone participants. */
const TEST: LiveSpec<P, S, 'me'> = {
  regions: [
    { name: 'Left', participants: ['left'] },
    { name: 'Middle', participants: ['me'] },
    { name: 'Right', participants: ['queue', 'target', 'late'] },
  ],
  stations: ['one', 'two', 'three', 'four'],
  core: 'me',
  storedCore: 'me',
  stored: { view: 'test-live-view', kept: 'test-live-kept' },
  tether: false,
  wired: ['late'],
  stationNames: { one: 'One', two: 'Two', three: 'Three', four: 'Four' },
  stationIcons: { one: none, two: none, three: none, four: none },
  participantIcon: () => none,
  jumpKeys: { Enter: ['terminal'], r: ['review'], o: [], O: [] },
  hints: [],
  everyKey: [],
};

const WIDTH = 1828;
const group = (key: string): LiveGroupIn => ({ key, branch: key, tether: true });
const wire = (id: string, from: P | S, to: P | S): LiveWireIn<P | S> => ({
  id,
  kind: 'test',
  from,
  to,
  tone: 'run',
  icon: 'review',
  words: id,
  at: '2026-11-20T10:00:00.000Z',
});
const words = { name: 'x', lines: [] };
const said = { left: words, me: words, queue: words, target: words, late: words };

describe('a tether, on or off', () => {
  it('a quiet group is tethered to the core only when the spec says so', () => {
    const quiet = { width: WIDTH, groups: [group('fix/a')], wires: [] };
    expect(liveLayout(TEST, quiet).routes).toEqual([]);
    const hive = hiveLayout(quiet).routes;
    expect(hive.map((r) => [r.kind, r.ends])).toEqual([['tether', ['group', 'hive']]]);
  });
});

describe("the round's arc, drawn or not", () => {
  it('no arc in the group box nor in its node without one in the spec', () => {
    const layout = liveLayout(TEST, { width: WIDTH, groups: [group('fix/a')], wires: [] });
    expect(layout.groups[0]).not.toHaveProperty('arc');
    const node = liveNodes(layout, {}, said, {}).find((n) => n.id === 'g:fix/a');
    expect(node?.data).not.toHaveProperty('arc');
    expect(layout.groups[0]!.stations.map((s) => s.name)).toEqual(['one', 'two', 'three', 'four']);
    const hive = hiveLayout({ width: WIDTH, groups: [group('fix/a')], wires: [] }).groups[0]!;
    expect(hive.arc.path).toMatch(/^M/);
  });
});

describe('a participant drawn only while wired', () => {
  const at = (wires: LiveWireIn<P | S>[]) => liveLayout(TEST, { width: WIDTH, groups: [], wires });
  const reaching = [wire('w1', 'queue', 'late')];

  it('is hidden, in its place, while no wire reaches it: nothing else moves when one does', () => {
    const quiet = at([]);
    expect(quiet.spine.participants.late.hidden).toBe(true);
    expect(quiet.spine.participants.queue.hidden).toBeUndefined();
    const wired = at(reaching);
    expect(wired.spine.participants.late.hidden).toBeUndefined();
    const place = { ...quiet.spine.participants.late };
    delete place.hidden;
    expect(wired.spine.participants.late).toEqual(place);
    expect(wired.spine.participants.queue).toEqual(quiet.spine.participants.queue);
    expect(wired.spine.bus).toEqual(quiet.spine.bus);
  });

  it('has no node while hidden; its node and its route come with a wire', () => {
    const ids = (wires: LiveWireIn<P | S>[]) =>
      liveNodes(at(wires), {}, said, {})
        .map((n) => n.id)
        .filter((id) => id.startsWith('p:'));
    expect(ids([])).toEqual(['p:left', 'p:me', 'p:queue', 'p:target']);
    expect(ids(reaching)).toEqual(['p:left', 'p:me', 'p:queue', 'p:target', 'p:late']);
    expect(at(reaching).routes.map((r) => r.key)).toEqual(['queue late']);
  });
});

describe('a region of one, two or three participants', () => {
  it('spreads them evenly under its column; the core is the larger disc', () => {
    const { spine } = liveLayout(TEST, { width: WIDTH, groups: [], wires: [] });
    const hive = hiveLayout({ width: WIDTH, groups: [], wires: [] }).spine;
    // The columns are Hive's: a lone participant at its column's middle, under Hive's.
    expect(spine.participants.left.x).toBe(hive.participants.issues.x);
    expect(spine.participants.me.x).toBe(hive.participants.hive.x);
    expect(spine.participants.queue.x).toBe(hive.participants['merge-queue'].x);
    expect(spine.participants.left.width).toBe(hive.participants.issues.width * 3 + 16);
    expect(spine.participants.me.disc.r).toBe(26);
    expect(spine.participants.left.disc.r).toBe(18);
    expect(spine.regions.map((r) => r.name)).toEqual(['Left', 'Middle', 'Right']);
  });
});

describe('the core', () => {
  afterEach(() => vi.unstubAllGlobals());
  const storage = () => {
    const held = new Map<string, string>();
    return {
      held,
      getItem: (key: string) => held.get(key) ?? null,
      setItem: (key: string, value: string) => void held.set(key, value),
    };
  };

  it('its node, the spine and the ground pick it', () => {
    expect(pickOfNode(TEST, 'p:me')).toEqual(CORE_PICK);
    expect(pickOfNode(TEST, 'p:late')).toEqual({ kind: 'participant', name: 'late' });
    expect(pickOfNode(TEST, 'spine')).toEqual(CORE_PICK);
  });

  it('is kept in the tab as the spec says, and read back', () => {
    const tab = storage();
    vi.stubGlobal('window', { sessionStorage: tab });
    writeLiveView(TEST, { pick: CORE_PICK });
    expect(tab.held.get('test-live-view')).toBe('{"pick":{"kind":"me"}}');
    expect(readLiveView(TEST)).toEqual({ pick: CORE_PICK });
  });

  it("each mode keeps its view and its layout's places under its own keys (V117c, 1239)", () => {
    const tab = storage();
    vi.stubGlobal('window', { sessionStorage: tab });
    writeLiveView(HIVE_LIVE, { pick: HIVE_PICK });
    writeKept(HIVE_LIVE, 'large', { slots: { 'fix/hive': 1 }, routes: {} });
    // Another mode reads none of Hive's, and writes beside it.
    expect(readLiveView(TEST)).toBeNull();
    expect(readKept(TEST, 'large')).toBeUndefined();
    writeLiveView(TEST, { pick: { kind: 'group', key: 'fix/a' } });
    writeKept(TEST, 'large', { slots: { 'fix/a': 2 }, routes: {} });
    expect([...tab.held.keys()].sort()).toEqual([
      'symbiote-live-kept',
      'symbiote-live-view',
      'test-live-kept',
      'test-live-view',
    ]);
    expect(readLiveView(HIVE_LIVE)).toEqual({ pick: HIVE_PICK });
    expect(readKept(HIVE_LIVE, 'large')).toEqual({ slots: { 'fix/hive': 1 }, routes: {} });
    expect(readKept(TEST, 'large')).toEqual({ slots: { 'fix/a': 2 }, routes: {} });
  });

  it("Hive's is kept as V112d kept it: a view kept before V117a reads back", () => {
    const tab = storage();
    vi.stubGlobal('window', { sessionStorage: tab });
    tab.setItem(
      'symbiote-live-view',
      '{"pick":{"kind":"hive"},"view":{"x":1,"y":2,"zoom":1,"width":3,"height":4}}',
    );
    expect(readLiveView(HIVE_LIVE)).toEqual({
      pick: HIVE_PICK,
      view: { x: 1, y: 2, zoom: 1, width: 3, height: 4 },
    });
    writeLiveView(HIVE_LIVE, { pick: HIVE_PICK });
    expect(tab.held.get('symbiote-live-view')).toBe('{"pick":{"kind":"hive"}}');
    // Another mode's core is not Hive's.
    expect(readLiveView(TEST)).toBeNull();
  });
});

describe("the card's jumps", () => {
  it('each key opens the kinds the spec says', () => {
    const jumps = [
      { kind: 'review', href: '/review' },
      { kind: 'terminal', href: '/terminal' },
    ];
    expect(jumpOfKey(TEST, 'r', jumps)).toBe(jumps[0]);
    expect(jumpOfKey(TEST, 'Enter', jumps)).toBe(jumps[1]);
    expect(jumpOfKey(TEST, 'o', jumps)).toBeNull();
  });
});
