// ⌘K (V119, decision 1265): what the words typed find, in which order, and what stands there before
// any are typed. Its keys, and the looks it lets the person try.
import type {
  FinishedWorkspace,
  IssueSummary,
  McpAsk,
  MergeEntry,
  PageAgentState,
  WorkspaceSummary,
} from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { FINISHED_SHOWN, findRows, insideRows, type FindRead } from '../src/find/find-rows.js';
import { waitingCount, whatWaits } from '../src/shell/waiting.js';
import { isFindKey } from '../src/ui/keys.js';

const NOW = new Date(2026, 10, 3, 14, 0).getTime();
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

const workspace = (
  branch: string,
  title: string,
  state: WorkspaceSummary['agent']['state'] = 'working',
  over: Partial<WorkspaceSummary> = {},
): WorkspaceSummary => ({
  branch,
  title,
  kind: 'feature',
  base: 'a'.repeat(40),
  from: 'main',
  created: ago(60),
  planFirst: false,
  brief: `# ${title}`,
  worktree: { path: `/w/${branch}`, exists: true, changed: 0 },
  tip: 'c'.repeat(40),
  ahead: 0,
  merged: false,
  agent: { state, kind: 'claude', id: 's1' },
  ...over,
});
const issue = (number: number, title: string): IssueSummary => ({
  forge: 'github',
  number,
  title,
  url: `https://github.com/acme/storefront/issues/${number}`,
  state: 'open',
  labels: [],
  author: { login: 'kim' },
  comments: 0,
  created: ago(600),
  updated: ago(60),
});
const finished = (branch: string, title: string, minutes: number): FinishedWorkspace => ({
  branch,
  title,
  brief: `# ${title}`,
  created: ago(minutes + 60),
  finished: ago(minutes),
  planFirst: false,
  outcome: 'merged',
  into: 'main',
});
const merge = (branch: string, state: MergeEntry['state']): MergeEntry => ({
  id: `m-${branch}`,
  branch,
  head: 'c'.repeat(40),
  into: 'main',
  title: `Merge ${branch}: Fix order total rounding`,
  state,
  queued: ago(3),
  updated: ago(1),
});
const agent = (state: 'working' | 'needs-you' | null): PageAgentState => ({
  checkout: '/work/storefront',
  agents: [],
  conversation: state ? { kind: 'claude', state, started: ago(5) } : null,
});
const ask = (via: McpAsk['by']['via'], over: Partial<McpAsk> = {}): McpAsk => ({
  id: `a-${via}`,
  tool: 'queue_merge',
  words: 'Merge fix/order-total-rounding at bbbbbbb into main',
  by: { via },
  at: ago(1),
  until: ago(-9),
  ...over,
});

const read = (over: Partial<FindRead> = {}): FindRead => ({
  list: { place: 'repository', workspaces: [] },
  reviews: null,
  merges: null,
  nucleus: null,
  scribe: null,
  asks: [],
  issues: [],
  finished: [],
  findings: [],
  check: () => null,
  hive: false,
  nucleusName: 'Nucleus',
  shown: null,
  window: [],
  commands: [],
  now: NOW,
  ...over,
});
const listOf = (...workspaces: WorkspaceSummary[]) => ({
  place: 'repository' as const,
  workspaces,
});

/** The list as it reads: each group's title, then its rows' names. */
const said = (typed: string, over: Partial<FindRead> = {}) =>
  findRows(typed, read(over)).map(({ title, rows }) => [title, ...rows.map((row) => row.title)]);

const CARTS = workspace('feature/saved-carts', 'Save a cart for later', 'needs-you');
const STOCK = workspace('feature/stock-levels', 'Show stock levels on product pages');
const ISSUES = [
  issue(48, 'Cart total is off by one cent with three items'),
  issue(47, 'Guests lose their cart when the tab closes'),
  issue(12, 'Search finds nothing for “mugs”'),
];

describe('what the words typed find', () => {
  it('every word starts a word of the name: workspaces, then issues, in their own order', () => {
    expect(said('cart', { list: listOf(CARTS, STOCK), issues: ISSUES })).toEqual([
      ['Workspaces', 'Save a cart for later'],
      ['Issues', ISSUES[0]!.title, ISSUES[1]!.title],
    ]);
    expect(said('la cart', { list: listOf(CARTS, STOCK) })).toEqual([
      ['Workspaces', 'Save a cart for later'],
    ]);
    // Inside a word is not its start.
    expect(said('art', { list: listOf(CARTS), issues: ISSUES })).toEqual([]);
  });

  it('a workspace by its branch, an issue by its number', () => {
    expect(said('saved-c', { list: listOf(CARTS, STOCK) })).toEqual([
      ['Workspaces', 'Save a cart for later'],
    ]);
    expect(said('#48', { issues: [issue(480, 'Four hundred'), ...ISSUES] })).toEqual([
      // 480 starts with 48; the number typed whole comes first.
      ['Issues', ISSUES[0]!.title, 'Four hundred'],
    ]);
    expect(said('148', { issues: ISSUES })).toEqual([]);
  });

  it('a page by its name or what is on it; the whole name typed puts it before a workspace', () => {
    const git = workspace('feature/git-page', 'Git page: one row a commit');
    expect(said('gi', { list: listOf(git) })).toEqual([
      ['Workspaces', 'Git page: one row a commit'],
      ['Pages', 'Git', 'Issues'],
    ]);
    expect(said('git', { list: listOf(git) })[0]).toEqual(['Pages', 'Git', 'Issues']);
    expect(said('commits')).toEqual([['Pages', 'Git']]);
    // Nucleus by its name in the mode, and where its limits are set (NU12).
    expect(said('alpha', { nucleusName: 'Alpha Ceph', hive: true })).toEqual([
      ['Pages', 'Alpha Ceph'],
      ['Settings', 'Hive Mode'],
    ]);
  });

  it('what a page offers in its ⋯ menu, by the name it needs away from it', () => {
    const commands = [
      { label: 'Split', findAs: 'Split the Terminal', checked: false, onSelect: () => {} },
      { label: 'Stop the Agent', disabled: true, onSelect: () => {} },
      { label: 'Show Raw Events', checked: true, onSelect: () => {} },
    ];
    expect(said('terminal', { commands })).toEqual([['Commands', 'Split the Terminal']]);
    // What cannot be done now is not offered.
    expect(said('stop', { commands })).toEqual([]);
    const [raw] = findRows('raw', read({ commands }))[0]!.rows;
    expect(raw).toMatchObject({ title: 'Show Raw Events', sign: 'on', hint: 'On' });
  });

  it('a look and its setting: the command first', () => {
    expect(said('back')).toEqual([
      ['Commands', 'Background…'],
      ['Settings', 'Appearance'],
    ]);
    expect(said('dark')).toEqual([
      ['Commands', 'Theme…'],
      ['Settings', 'Appearance'],
    ]);
  });

  it('a workspace being merged is its merge, as in the sidebar; one that failed is both', () => {
    const rounding = workspace('fix/order-total-rounding', 'Fix order total rounding');
    const list = listOf(rounding);
    const rows = (state: MergeEntry['state']) =>
      findRows('rounding', read({ list, merges: { merges: [merge(rounding.branch, state)] } }))[0]!
        .rows;
    expect(rows('checking')).toHaveLength(1);
    expect(rows('checking')[0]).toMatchObject({
      title: 'Fix order total rounding',
      hint: 'Checking',
      act: { go: '/?merge=fix%2Forder-total-rounding' },
    });
    expect(rows('failed').map((row) => row.act)).toEqual([
      { go: '/?merge=fix%2Forder-total-rounding' },
      { go: '/?branch=fix%2Forder-total-rounding' },
    ]);
  });

  it('finished workspaces, the newest first, a few of them, and how many more History has', () => {
    const many = Array.from({ length: FINISHED_SHOWN + 3 }, (_, i) =>
      finished(`fix/cart-${i}`, `Cart fix ${i}`, 100 + i),
    );
    const [group] = findRows('cart', read({ finished: many }));
    expect(group!.title).toBe('Finished');
    expect(group!.rows.map((row) => row.title)).toEqual([
      ...many.slice(0, FINISHED_SHOWN).map((w) => w.title),
      '3 more in History',
    ]);
    expect(group!.rows[0]!.act).toEqual({ go: '/workspace-history?branch=fix%2Fcart-0' });
    expect(group!.rows.at(-1)!.act).toEqual({ go: '/workspace-history' });
  });

  it('last, the forge’s own search for the words, where there is a forge', () => {
    expect(said('refund', { issues: ISSUES })).toEqual([]);
    const [group] = findRows('refund line', read({ issues: ISSUES, forge: 'GitHub' }));
    expect(group).toMatchObject({
      title: 'Search',
      rows: [
        {
          title: 'Issues for “refund line”',
          hint: 'GitHub',
          act: { go: '/issues?q=refund+line' },
        },
      ],
    });
    // Always after what is found.
    expect(said('cart', { list: listOf(CARTS), issues: ISSUES, forge: 'GitHub' }).at(-1)).toEqual([
      'Search',
      'Issues for “cart”',
    ]);
    // One letter asks nobody.
    expect(said('z', { forge: 'GitHub' })).toEqual([]);
  });
});

describe('before a word is typed', () => {
  it('what waits for the person, then the commands', () => {
    const list = listOf(
      CARTS,
      STOCK,
      workspace('fix/shipping-tax', 'Charge tax on shipping', 'plan-ready'),
    );
    const sections = findRows('', read({ list }));
    expect(sections.map((section) => section.title)).toEqual(['Waiting for you', 'Commands']);
    expect(sections[0]!.rows).toMatchObject([
      { title: 'Save a cart for later', sign: 'you', act: { respond: 'feature/saved-carts' } },
      { title: 'Charge tax on shipping', hint: 'Plan ready', act: { respond: 'fix/shipping-tax' } },
    ]);
    expect(sections[1]!.rows[0]).toMatchObject({ title: 'New Workspace', keys: 'n' });
    expect(said('  ', { list })).toEqual(said('', { list }));
  });

  it('is as many as the window’s title counts: workspaces, merges, asks, Nucleus and Scribe', () => {
    const state = {
      list: listOf(
        CARTS,
        STOCK,
        workspace('fix/shipping-tax', 'Charge tax on shipping', 'plan-ready'),
      ),
      reviews: null,
      merges: { merges: [merge('fix/a', 'needs-you'), merge('fix/b', 'landed')] },
      nucleus: agent('needs-you'),
      scribe: agent('needs-you'),
    };
    const asks = [ask('mcp'), ask('mcp', { id: 'done', stage: 'done' })];
    const [waiting] = findRows('', read({ ...state, asks }));
    expect(waiting!.title).toBe('Waiting for you');
    expect(waiting!.rows).toHaveLength(waitingCount(whatWaits(state, asks)));
    expect(waiting!.rows.map((row) => row.act)).toEqual([
      { ask: true },
      { go: '/nucleus' },
      { go: '/skills' },
      { respond: 'feature/saved-carts' },
      { respond: 'fix/shipping-tax' },
      { go: '/?merge=fix%2Fa' },
    ]);
  });

  it('an ask in its own words, and who asks; Nucleus’s own once', () => {
    const asks = [ask('nucleus'), ask('mcp', { at: ago(0) })];
    const [waiting] = findRows('', read({ asks, nucleus: agent('needs-you') }));
    expect(waiting!.rows).toMatchObject([
      {
        title: 'Merge fix/order-total-rounding at bbbbbbb into main',
        hint: 'Nucleus asks, 1 more after it',
        act: { ask: true },
      },
    ]);
  });

  it('the one on screen comes last: Return goes to the next', () => {
    const list = listOf(
      CARTS,
      workspace('fix/shipping-tax', 'Charge tax on shipping', 'plan-ready'),
    );
    const shown = { page: 'workspace', branch: 'feature/saved-carts' } as const;
    expect(said('', { list, shown })[0]).toEqual([
      'Waiting for you',
      'Charge tax on shipping',
      'Save a cart for later',
    ]);
  });

  it('in Hive mode, what stopped and what waits for the person’s merge', () => {
    const stuck = workspace('feature/a', 'Quick search', 'done', {
      hive: { step: 'stuck', round: 3, rounds: 3, note: 'round cap' } as never,
    });
    const flying = workspace('feature/b', 'Stock levels', 'working', {
      hive: { step: 'writing', round: 1, rounds: 3 } as never,
    });
    expect(said('', { list: listOf(stuck, flying), hive: true })[0]).toEqual([
      'Stopped',
      'Quick search',
    ]);
  });

  it('in Hive mode the first command starts a goal, as Hive’s own button says', () => {
    const [commands] = findRows('', read({ hive: true }));
    expect(commands!.rows[0]).toMatchObject({
      title: 'New Goal',
      keys: 'n',
      act: { go: '/start' },
    });
    for (const typed of ['goal', 'new', 'workspace'])
      expect(said(typed, { hive: true }).flat()).toContain('New Goal');
    expect(said('goal').flat()).not.toContain('New Goal');
  });

  it('nothing waits: the commands alone, the window’s before the page’s', () => {
    // The inspector's button may be on the page before the sidebar's: they come as they stand.
    const window = [
      { label: 'Hide the Inspector', keys: ']', onSelect: () => {} },
      { label: 'Hide the Sidebar', keys: '[', onSelect: () => {} },
    ];
    const commands = [{ label: 'Open in VS Code', onSelect: () => {} }];
    expect(said('', { list: listOf(STOCK), window, commands })).toEqual([
      [
        'Commands',
        'New Workspace',
        'Background…',
        'Theme…',
        'Accent Colour…',
        'Hide the Sidebar',
        'Hide the Inspector',
        'Open in VS Code',
      ],
    ]);
  });
});

describe('a look tried before it is kept', () => {
  const look = { background: 'dunes', accent: 'blue', theme: 'dark' } as const;

  it('the backgrounds, the kept one said; one’s own once there is one; none last', () => {
    const rows = insideRows('background', '', look);
    expect(rows.map((row) => row.title)).toEqual([
      'Hills',
      'Sea',
      'Forest',
      'Dunes',
      'Canyon',
      'Aurora',
      'Graphite',
      'None',
      'Choose a Picture…',
    ]);
    expect(rows.filter((row) => row.hint === 'Now').map((row) => row.title)).toEqual(['Dunes']);
    expect(rows[1]!.act).toEqual({ keep: { background: 'sea' } });
    expect(rows.at(-1)!.act).toEqual({ go: '/settings?prompt=appearance' });
    expect(insideRows('background', '', { ...look, own: 2 }).map((row) => row.title)).toContain(
      'Your Picture',
    );
    expect(insideRows('background', 'ca', look).map((row) => row.title)).toEqual(['Canyon']);
  });

  it('the accents and the themes', () => {
    expect(insideRows('accent', '', look)[0]).toMatchObject({
      title: 'Blue',
      hint: 'Now',
      act: { keep: { accent: 'blue' } },
    });
    expect(insideRows('theme', '', look).map((row) => [row.title, row.hint, row.act])).toEqual([
      ['Light', undefined, { theme: 'light' }],
      ['Dark', 'Now', { theme: 'dark' }],
      ['Auto', undefined, { theme: 'system' }],
    ]);
  });
});

describe('its key', () => {
  const key = (over: Partial<KeyboardEvent>) => ({
    key: 'k',
    code: 'KeyK',
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...over,
  });
  const linux = { mac: false, terminal: false };

  it('Ctrl+K, ⌘K on a Mac; by its place where the letters are not Latin', () => {
    expect(isFindKey(key({ ctrlKey: true }), linux)).toBe(true);
    expect(isFindKey(key({ metaKey: true }), linux)).toBe(false);
    expect(isFindKey(key({ metaKey: true }), { ...linux, mac: true })).toBe(true);
    expect(isFindKey(key({ ctrlKey: true }), { ...linux, mac: true })).toBe(false);
    expect(isFindKey(key({ key: 'л', ctrlKey: true }), linux)).toBe(true);
    // Dvorak's k is elsewhere: its letter counts, not the key where a QWERTY has it.
    expect(isFindKey(key({ key: 't', ctrlKey: true }), linux)).toBe(false);
    expect(isFindKey(key({}), linux)).toBe(false);
    expect(isFindKey(key({ ctrlKey: true, altKey: true }), linux)).toBe(false);
  });

  it('in a terminal Ctrl+K stays the shell’s: Ctrl+Shift+K there, and everywhere', () => {
    const terminal = { mac: false, terminal: true };
    expect(isFindKey(key({ ctrlKey: true }), terminal)).toBe(false);
    expect(isFindKey(key({ key: 'K', ctrlKey: true, shiftKey: true }), terminal)).toBe(true);
    expect(isFindKey(key({ key: 'K', ctrlKey: true, shiftKey: true }), linux)).toBe(true);
    expect(isFindKey(key({ metaKey: true }), { mac: true, terminal: true })).toBe(true);
  });
});
