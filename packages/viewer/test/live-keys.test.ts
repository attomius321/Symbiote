// V112e (decision 1179): what Live's keys pick or open. `j` `k` the groups in slot order; `→` `←`
// the picked group's stations, then the spine; `y` what waits for the person, round again; `↵`
// `r` `o` `⇧O` the card's jumps.
import type { LiveStation } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import type { LiveJump } from '../src/live/live-card.js';
import { nextWaiting, stepGroup } from '../src/live/live-keys.js';
import {
  HIVE_PICK,
  jumpOfKey,
  keyOfJump,
  stepAlong,
  type LivePick,
} from '../src/live/hive-live-spec.js';
import { LIVE_SHARED } from '../src/live/live-words.js';

const ORDER = ['fix/13', '#14', 'feature/x'];
const group = (key: string, station?: LiveStation): LivePick =>
  station ? { kind: 'group', key, station } : { kind: 'group', key };
const STATIONS = ['write', 'check', 'review', 'land'] as const;

describe('j and k: the groups in slot order', () => {
  it('from Hive or a participant, j picks the first and k the last', () => {
    expect(stepGroup(ORDER, HIVE_PICK, 1)).toEqual(group('fix/13'));
    expect(stepGroup(ORDER, HIVE_PICK, -1)).toEqual(group('feature/x'));
    expect(stepGroup(ORDER, { kind: 'participant', name: 'limits' }, 1)).toEqual(group('fix/13'));
  });

  it('from a group or one of its stations, the next or previous group; at an end, nothing', () => {
    expect(stepGroup(ORDER, group('fix/13'), 1)).toEqual(group('#14'));
    expect(stepGroup(ORDER, group('#14', 'check'), -1)).toEqual(group('fix/13'));
    expect(stepGroup(ORDER, group('feature/x'), 1)).toBeNull();
    expect(stepGroup(ORDER, group('fix/13'), -1)).toBeNull();
  });

  it('with no group, nothing', () => {
    expect(stepGroup([], HIVE_PICK, 1)).toBeNull();
  });
});

describe('→ and ←: the picked group’s stations, then the spine', () => {
  it('from a group, its first station; along its stations; past its last, the spine’s first', () => {
    expect(stepAlong(group('fix/13'), STATIONS, LIVE_SHARED, 1)).toEqual(group('fix/13', 'write'));
    expect(stepAlong(group('fix/13', 'write'), STATIONS, LIVE_SHARED, 1)).toEqual(
      group('fix/13', 'check'),
    );
    expect(stepAlong(group('fix/13', 'land'), STATIONS, LIVE_SHARED, 1)).toEqual({
      kind: 'participant',
      name: 'watch',
    });
  });

  it('back: from its first station to the group; from the group, nothing', () => {
    expect(stepAlong(group('fix/13', 'write'), STATIONS, LIVE_SHARED, -1)).toEqual(group('fix/13'));
    expect(stepAlong(group('fix/13'), STATIONS, LIVE_SHARED, -1)).toBeNull();
  });

  it('along the spine, Hive among them; at its ends, nothing', () => {
    expect(stepAlong({ kind: 'participant', name: 'alpha' }, [], LIVE_SHARED, 1)).toEqual(
      HIVE_PICK,
    );
    expect(stepAlong(HIVE_PICK, [], LIVE_SHARED, 1)).toEqual({
      kind: 'participant',
      name: 'limits',
    });
    expect(stepAlong(HIVE_PICK, [], LIVE_SHARED, -1)).toEqual({
      kind: 'participant',
      name: 'alpha',
    });
    expect(stepAlong({ kind: 'participant', name: 'forge' }, [], LIVE_SHARED, 1)).toBeNull();
    expect(stepAlong({ kind: 'participant', name: 'watch' }, [], LIVE_SHARED, -1)).toBeNull();
  });

  it('back from the spine’s first, to the station the walk left the group from', () => {
    const from = group('fix/13', 'land');
    expect(stepAlong({ kind: 'participant', name: 'watch' }, [], LIVE_SHARED, -1, from)).toEqual(
      from,
    );
    expect(stepAlong({ kind: 'participant', name: 'issues' }, [], LIVE_SHARED, -1, from)).toEqual({
      kind: 'participant',
      name: 'watch',
    });
  });

  it('a group with a request walks its fifth station too', () => {
    expect(stepAlong(group('fix/9', 'land'), [...STATIONS, 'request'], LIVE_SHARED, 1)).toEqual(
      group('fix/9', 'request'),
    );
  });
});

describe('y: what waits for you', () => {
  const waiting: LivePick[] = [group('fix/1'), group('#3'), { kind: 'participant', name: 'forge' }];

  it('the first, from anything not in the list; then each in turn, round again', () => {
    expect(nextWaiting(waiting, HIVE_PICK)).toEqual(group('fix/1'));
    expect(nextWaiting(waiting, group('fix/1', 'land'))).toEqual(group('#3'));
    expect(nextWaiting(waiting, group('#3'))).toEqual({ kind: 'participant', name: 'forge' });
    expect(nextWaiting(waiting, { kind: 'participant', name: 'forge' })).toEqual(group('fix/1'));
  });

  it('nothing waits: nothing', () => {
    expect(nextWaiting([], HIVE_PICK)).toBeNull();
  });
});

describe('↵, r, o and ⇧O: the card’s jumps', () => {
  const jumps: LiveJump[] = [
    { kind: 'terminal', label: 'Terminal', href: '/?branch=fix%2F13&terminal&from=live' },
    { kind: 'run', label: 'Run tab', href: '/?branch=fix%2F13&run&from=live' },
    { kind: 'issue', label: 'Issue #13', href: '/issues?number=13' },
    {
      kind: 'forge',
      label: 'Issue on GitHub',
      href: 'https://github.com/o/r/issues/13',
      external: true,
    },
  ];

  it('each key its jump', () => {
    expect(jumpOfKey('Enter', jumps)?.kind).toBe('terminal');
    expect(jumpOfKey('r', jumps)?.kind).toBe('run');
    expect(jumpOfKey('o', jumps)?.kind).toBe('issue');
    expect(jumpOfKey('O', jumps)?.kind).toBe('forge');
  });

  it('⇧O opens the request before the issue on the forge', () => {
    const request: LiveJump = {
      kind: 'request',
      label: 'Pull request #9',
      href: 'https://github.com/o/r/pull/9',
      external: true,
    };
    expect(jumpOfKey('O', [...jumps, request])).toEqual(request);
  });

  it('each jump’s hint is the key that opens it: ⇧O on the request, not on the issue’s page', () => {
    const request: LiveJump = {
      kind: 'request',
      label: 'Pull request #9',
      href: 'https://github.com/o/r/pull/9',
      external: true,
    };
    const all = [...jumps, request];
    expect(all.map((j) => keyOfJump(j, all))).toEqual(['↵', 'r', 'o', undefined, '⇧O']);
    expect(keyOfJump(jumps[3]!, jumps)).toBe('⇧O');
  });

  it('a jump the card does not have: nothing; another key: nothing', () => {
    expect(jumpOfKey('Enter', [jumps[2]!])).toBeNull();
    expect(jumpOfKey('x', jumps)).toBeNull();
  });
});
