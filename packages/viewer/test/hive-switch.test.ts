import { describe, expect, it } from 'vitest';
import {
  hiveReadiness,
  nameOf,
  nucleusBusyWords,
  offHead,
  offWords,
  queueOffItems,
  REACHES,
  reachHelp,
} from '../src/settings/hive-switch.js';

describe("Hive's switch, in words (HV4, decisions 771, 772)", () => {
  it('says what Hive off does to each step in flight, and what on again does', () => {
    expect(offWords('writing')).toBe('its agent is stopped; on again, Hive tells it to continue');
    expect(offWords('checking')).toBe('its check is stopped; on again, the check runs again');
    expect(offWords('reviewing')).toBe('its review is stopped; on again, a new review');
    expect(offWords('landing')).toMatch(/^its landing goes on: the merge queue checks, lands/);
  });

  it('names a workspace by its title, else its branch', () => {
    expect(nameOf({ branch: 'feature/a', title: 'A' })).toBe('A');
    expect(nameOf({ branch: 'feature/a' })).toBe('feature/a');
  });
});

describe('what the running reviewer reaches (decision 1380)', () => {
  it('is one of two, and each says what it may touch besides its own', () => {
    expect(REACHES).toEqual([
      { value: 'confined', label: 'Confined' },
      { value: 'check', label: 'Like the Check' },
    ]);
    const confined = reachHelp('confined');
    expect(confined).toContain('no network, no server of this machine and no Docker');
    const wide = reachHelp('check');
    expect(wide).toMatch(/this machine’s network, its servers and Docker/);
    expect(wide).toMatch(/An issue’s work is always reviewed confined/);
    // Said before the person picks it, and after.
    for (const help of [confined, wide])
      expect(help).toMatch(/could also change containers it did not start/);
  });
});

describe('Hive off and the issue queue (HV13b, decision 1112)', () => {
  it('lists the issue being classified and those waiting, five at most', () => {
    expect(
      queueOffItems({
        classifying: { number: 7, title: 'It breaks' },
        waiting: [{ number: 9, title: 'Second' }, { number: 12 }],
      }),
    ).toEqual([
      { name: '#7 It breaks', words: 'its classification finishes and is recorded' },
      {
        name: '#9 Second',
        words: 'waits in the queue; on again, it goes on in the order of its label',
      },
      { name: '#12', words: 'waits in the queue; on again, it goes on in the order of its label' },
    ]);
    const many = Array.from({ length: 8 }, (_, i) => ({ number: i + 1 }));
    const items = queueOffItems({ waiting: many });
    expect(items).toHaveLength(6);
    expect(items[5]).toEqual({ name: '3 more issues', words: 'wait in the queue as the others' });
    expect(queueOffItems({})).toEqual([]);
  });

  it('says what is at work in its first line', () => {
    expect(offHead(1, {})).toBe('Hive is at work on a workspace. Turning it off:');
    expect(offHead(2, { waiting: [{ number: 9 }] })).toBe(
      'Hive is at work on 2 workspaces, and 1 issue is in its queue. Turning it off:',
    );
    expect(
      offHead(0, { waiting: [{ number: 9 }, { number: 3 }], classifying: { number: 7 } }),
    ).toBe('Hive’s queue holds 3 issues. Turning it off:');
  });
});

describe('Hive lands by (HV8)', () => {
  it('Hive off leaves a request open on the forge, and reads it again once on', () => {
    expect(offWords('landing', { forge: 'github', number: 12 })).toBe(
      'its pull request #12 stays open on GitHub: merge it there; Hive reads it again once on',
    );
    expect(offWords('landing', { forge: 'gitlab', number: 3 })).toBe(
      'its merge request !3 stays open on GitLab: merge it there; Hive reads it again once on',
    );
  });
});

describe("Hive's readiness, before it turns on (V92, decision 872)", () => {
  const pacing = { pauseAt: 90 as const, budget: 5, rounds: 5, read: true };
  const ready = hiveReadiness({
    state: {
      normal: [],
      check: { commands: ['npm test'], source: 'symbiote/config.json (merge.checks)' },
    },
    pacing,
  });

  it('passes with a check set and no normal-mode workspace open; full access is a warning', () => {
    expect(ready.ready).toBe(true);
    expect(ready.items).toEqual([
      { key: 'check', mark: 'ok', text: 'A check is set', detail: 'npm test, from merge.checks' },
      { key: 'normal', mark: 'ok', text: 'No workspace in normal mode is open', detail: '' },
      {
        key: 'limits',
        mark: 'ok',
        text: 'Limits',
        detail: 'pauses at 90 %, $5.00 a workspace, 5 rounds',
      },
      {
        key: 'access',
        mark: 'warn',
        text: 'Full access',
        detail: 'its agents can run anything on this machine',
      },
    ]);
  });

  it('warns of a folder Claude Code does not trust: Hive turns on, its writers wait (HV7a)', () => {
    const untrusted = hiveReadiness({
      state: {
        normal: [],
        check: { commands: ['npm test'], source: 'symbiote/config.json (merge.checks)' },
        untrusted: '/tmp/hv12/loc',
      },
      pacing,
    });
    expect(untrusted.ready).toBe(true);
    expect(untrusted.items.map((item) => item.key)).toEqual([
      'check',
      'normal',
      'trust',
      'limits',
      'access',
    ]);
    expect(untrusted.items[2]).toEqual({
      key: 'trust',
      mark: 'warn',
      text: 'Claude Code does not trust this folder',
      detail: '/tmp/hv12/loc: writers wait until you run claude there once and accept',
    });
  });

  it('blocks with no check set, and says so', () => {
    const none = hiveReadiness({ state: { normal: [] }, pacing });
    expect(none.ready).toBe(false);
    expect(none.items[0]).toEqual({
      key: 'check',
      mark: 'fail',
      text: 'No check is set',
      detail: 'set merge.checks in symbiote/config.json',
    });
  });

  it('blocks while workspaces are in normal mode, and names them', () => {
    const open = hiveReadiness({
      state: {
        normal: [{ branch: 'feature/cart', title: 'Save a cart for later' }, { branch: 'fix/x' }],
        check: { commands: ['npm test'], source: 'symbiote/config.json (merge.checks)' },
      },
      pacing,
    });
    expect(open.ready).toBe(false);
    expect(open.items[1]).toEqual({
      key: 'normal',
      mark: 'fail',
      text: '2 workspaces in normal mode are open',
      detail: 'finish or clean them up first',
      names: ['Save a cart for later', 'fix/x'],
    });
  });

  it('says the limits as they are: no pause, no budget; several commands joined', () => {
    const loose = hiveReadiness({
      state: {
        normal: [],
        check: {
          commands: ['npm install', 'npm run test'],
          source: 'package.json (scripts.test), after an install',
        },
      },
      pacing: { pauseAt: false, budget: null, rounds: 8, read: true },
    });
    expect(loose.items[0]?.detail).toBe(
      'npm install, npm run test, from package.json (scripts.test), after an install',
    );
    expect(loose.items[2]?.detail).toBe('no pause, no budget, 8 rounds');
    // Not read yet: nothing passes, nothing turns on.
    const reading = hiveReadiness({ state: null, pacing: null });
    expect(reading.ready).toBe(false);
    // The check is still read: its detail is drawn as a loading (fix/static-loadings).
    expect(reading.items[0]).toMatchObject({ detail: 'reading…', reading: true });
  });
});

describe('Nucleus busy keeps Hive from switching (decision 1152)', () => {
  it('says why, by its name, and what to do', () => {
    expect(nucleusBusyWords({ name: 'Nucleus', busy: 'answering' })).toEqual({
      text: 'Nucleus is answering',
      detail: 'wait for its turn to end, or stop it in its terminal',
    });
    expect(nucleusBusyWords({ name: 'Alpha Ceph', busy: 'dialog' })).toEqual({
      text: 'Alpha Ceph waits on a dialog in its terminal',
      detail: 'answer it first',
    });
    expect(nucleusBusyWords({ name: 'Nucleus', busy: 'confirm' })).toEqual({
      text: 'Nucleus waits for your Confirm',
      detail: 'answer it first',
    });
  });

  it('blocks Turn on while Nucleus is busy, after the workspaces; nothing said at rest', () => {
    const state = {
      normal: [],
      check: { commands: ['npm test'], source: 'symbiote/config.json (merge.checks)' },
    };
    const pacing = { pauseAt: 90 as const, budget: null, rounds: 5 };
    const busy = hiveReadiness({
      state: { ...state, nucleus: { name: 'Nucleus', busy: 'answering' } },
      pacing,
    });
    expect(busy.ready).toBe(false);
    expect(busy.items.map((item) => item.key)).toEqual([
      'check',
      'normal',
      'nucleus',
      'limits',
      'access',
    ]);
    expect(busy.items[2]).toEqual({
      key: 'nucleus',
      mark: 'fail',
      text: 'Nucleus is answering',
      detail: 'wait for its turn to end, or stop it in its terminal',
    });
    const rest = hiveReadiness({ state, pacing });
    expect(rest.ready).toBe(true);
    expect(rest.items.map((item) => item.key)).not.toContain('nucleus');
  });
});
