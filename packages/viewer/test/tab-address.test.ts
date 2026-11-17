// V92 (decision 860): a Hive workspace's Run tab in the address, `&review` kept for old links.
import { describe, expect, it } from 'vitest';
import {
  fromLive,
  liveJumpHref,
  runHref,
  tabHref,
  viewOfSearch,
} from '../src/workspaces/tab-address.js';

describe("a workspace's tab in its address", () => {
  it('opens Run by &run, and by &review as before the rename', () => {
    expect(viewOfSearch('?branch=feature%2Fx&run')).toBe('run');
    expect(viewOfSearch('?branch=feature%2Fx&review')).toBe('run');
  });

  it('reads the other tabs as before', () => {
    expect(viewOfSearch('?branch=x&thread')).toBe('thread');
    expect(viewOfSearch('?branch=x&terminal')).toBe('terminal');
    // The Activity tab's address opens Thread since V111 (decision 1132).
    expect(viewOfSearch('?branch=x&activity')).toBe('thread');
    expect(viewOfSearch('?branch=x&brief')).toBe('brief');
    expect(viewOfSearch('?branch=x&shell=2')).toBe('shell');
    expect(viewOfSearch('?branch=x')).toBeNull();
  });

  it("links to a workspace's Run tab (Read why, decision 857)", () => {
    expect(runHref('feature/a b')).toBe('/?branch=feature%2Fa%20b&run');
  });
});

// V112d (decision 1177): a workspace opened from Live keeps `from=live` in its address across its
// tabs, and its head shows "← Live" while it does.
describe('a workspace opened from Live', () => {
  it('opens its terminal or its Run tab with `from=live`', () => {
    expect(liveJumpHref('fix/13-clock', 'terminal')).toBe(
      '/?branch=fix%2F13-clock&terminal&from=live',
    );
    expect(liveJumpHref('fix/13-clock', 'run')).toBe('/?branch=fix%2F13-clock&run&from=live');
    expect(fromLive('?branch=fix%2F13-clock&run&from=live')).toBe(true);
    expect(fromLive('?branch=fix%2F13-clock&run')).toBe(false);
    expect(viewOfSearch('?branch=fix%2F13-clock&run&from=live')).toBe('run');
  });

  it('keeps it when a tab changes, and adds it to no address that had none', () => {
    const live = '?branch=fix%2F1&terminal&from=live';
    expect(tabHref('fix/1', 'run', live)).toBe('/?branch=fix%2F1&run&from=live');
    expect(tabHref('fix/1', null, live)).toBe('/?branch=fix%2F1&from=live');
    expect(tabHref('fix/1', 'split=2', live)).toBe('/?branch=fix%2F1&split=2&from=live');
    expect(tabHref('fix/1', 'run', '?branch=fix%2F1')).toBe('/?branch=fix%2F1&run');
    expect(tabHref('fix/1', null, '?branch=fix%2F1&thread')).toBe('/?branch=fix%2F1');
  });
});
