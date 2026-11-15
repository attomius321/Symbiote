// The label watch in words (HV13a, decisions 1101, 1105): Settings' rows and the Issues page's chip
// and line, from what the server says. Pure.
import type { IssueWatchSetting, IssueWatchVerdict } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { everyWords, watchState } from '../src/settings/watch-words.js';
import { verdictChip, verdictLine } from '../src/issues/watch.js';

const setting = (more: Partial<IssueWatchSetting> = {}): IssueWatchSetting => ({
  on: true,
  label: 'symbiote',
  every: 60,
  everyChoices: [30, 60, 120, 300, 900, 3600],
  hive: true,
  forge: { kind: 'github', host: 'github.com', project: 'acme/app' },
  ...more,
});

describe("Settings' watch rows", () => {
  it('says each interval as a person would', () => {
    expect([30, 60, 90, 120, 300, 900, 3600, 5400].map(everyWords)).toEqual([
      '30 s',
      '1 min',
      '90 s',
      '2 min',
      '5 min',
      '15 min',
      '1 h',
      '90 min',
    ]);
  });

  it('on, with Hive on: reading, and its last read', () => {
    expect(
      watchState(
        setting({
          read: { at: '2026-11-15T10:00:00Z', label: 'symbiote', issues: 3, letIn: 1, leftOut: 1 },
        }),
      ),
    ).toEqual({
      value: 'Reading',
      tone: 'ok',
      help: 'Every 1 min: the open issues labelled symbiote. An issue comes in when someone who may write to acme/app set the label; anyone else’s is left out. Last read: 3 labelled, 1 let in, 1 left out.',
    });
  });

  it('on, with Hive off: paused', () => {
    expect(watchState(setting({ hive: false }))).toMatchObject({
      value: 'Paused',
      tone: 'info',
      help: 'Paused while Hive is off: nothing is read until it is on.',
    });
  });

  it('blocked: why, as a failure, whether on or off (GitLab without a token)', () => {
    const why =
      'GitLab says who set a label only with a token: set GITLAB_TOKEN. The watch stays off until one is set.';
    for (const on of [true, false]) {
      expect(watchState(setting({ on, blocked: { kind: 'no-token', why } }))).toEqual({
        value: 'Cannot read',
        tone: 'error',
        help: why,
      });
    }
  });

  it('off: how issues come in without it; a read’s problem is said', () => {
    expect(watchState(setting({ on: false }))).toMatchObject({
      value: 'Off',
      tone: 'idle',
      help: 'Off: an issue comes in only through Start in Hive or Nucleus.',
    });
    expect(
      watchState(
        setting({
          read: {
            at: '2026-11-15T10:00:00Z',
            label: 'symbiote',
            issues: 0,
            letIn: 0,
            leftOut: 0,
            problem: 'api.github.com answered 500',
          },
        }),
      ).help,
    ).toContain('Last read failed: api.github.com answered 500');
  });
});

describe("The Issues page's verdicts", () => {
  const verdict = (more: Partial<IssueWatchVerdict> = {}): IssueWatchVerdict => ({
    number: 7,
    verdict: 'let-in',
    label: 'symbiote',
    by: 'ada',
    access: 'admin',
    labelledAt: '2026-11-15T08:00:00Z',
    at: '2026-11-15T10:00:00Z',
    ...more,
  });

  it('a chip: Let in or Left out, with why', () => {
    expect(verdictChip(verdict())).toEqual({
      word: 'Let in',
      tone: 'ok',
      tip: 'Labelled symbiote by ada (admin)',
    });
    expect(
      verdictChip(verdict({ verdict: 'left-out', by: 'kurath', access: 'none', why: 'no-write' })),
    ).toEqual({
      word: 'Left out',
      tone: 'idle',
      tip: 'Labelled by kurath, who has no write access',
    });
    expect(
      verdictChip(verdict({ verdict: 'left-out', by: 'labeler[bot]', access: 'bot', why: 'bot' })),
    ).toMatchObject({ tip: 'Labelled by a bot, labeler[bot]: who asked it is not known' });
  });

  it('the card’s line', () => {
    expect(verdictLine(verdict())).toBe(
      'Let in by the label watch: ada (admin) labelled it symbiote.',
    );
    expect(
      verdictLine(verdict({ verdict: 'left-out', by: 'kurath', access: 'read', why: 'no-write' })),
    ).toBe(
      'Left out by the label watch: kurath (read) labelled it symbiote, without write access.',
    );
  });
});
