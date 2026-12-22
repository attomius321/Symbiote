// HV13b (decisions 1106–1115): the queue on the Issues page in words, pure — each issue's state
// and why it waits, when it was labelled and by whom, what the classifier spent on it and today,
// the tab's note, and the card's line.
import type { IssueQueueAnswer, IssueQueueEntry } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import {
  QUEUE_ADDRESS,
  emptyQueueWords,
  labelledWords,
  markAddress,
  markHelp,
  queueAddress,
  queueChip,
  queueLine,
  queueNote,
  spentWords,
  todayWords,
  waitWords,
} from '../src/issues/queue.js';

const NOW = Date.parse('2026-11-15T12:00:00Z');
const ENTRY: IssueQueueEntry = {
  number: 7,
  title: 'It breaks',
  place: 1,
  labelledAt: '2026-11-15T10:00:00Z',
  by: 'ada',
  state: 'take',
  classifications: 1,
  cost: 0.031,
};
const ANSWER: IssueQueueAnswer = {
  watch: true,
  hive: true,
  label: 'symbiote',
  atOnce: 1,
  startBelowBar: false,
  meets: true,
  entries: [ENTRY],
  today: { classifications: 3, cost: 0.12 },
};

describe('addresses', () => {
  it('reads the queue since the local midnight, and marks an issue', () => {
    expect(QUEUE_ADDRESS).toBe('/api/issues/queue');
    expect(queueAddress('2026-11-15T00:00:00.000Z')).toBe(
      '/api/issues/queue?since=2026-11-15T00%3A00%3A00.000Z',
    );
    expect(markAddress(12)).toBe('/api/issues/12/mark');
  });
});

describe('an issue’s state (decision 1106)', () => {
  it('is an icon and a word in its tone: the agent’s turn amber, the person’s violet', () => {
    const chip = (state: IssueQueueEntry['state']) => queueChip({ ...ENTRY, state });
    expect(chip('classify')).toMatchObject({ word: 'Waits', tone: 'idle' });
    expect(chip('classifying')).toMatchObject({ word: 'Classifying', tone: 'run' });
    expect(chip('take')).toMatchObject({ word: 'Taken', tone: 'ok' });
    expect(chip('starting')).toMatchObject({ word: 'Starting', tone: 'run' });
    expect(chip('held')).toMatchObject({ word: 'Held', tone: 'you' });
    expect(chip('ask')).toMatchObject({ word: 'Asked', tone: 'idle' });
    expect(chip('failed')).toMatchObject({ word: 'Failed', tone: 'error' });
    expect(chip('spent')).toMatchObject({ word: 'Your turn', tone: 'you' });
  });

  it('a pause is cyan, whatever waits on it', () => {
    const pause = {
      reason: 'usage' as const,
      minutes: 300,
      percent: 93,
      pauseAt: 90,
      until: '2026-11-15T15:00:00Z',
      since: '2026-11-15T11:00:00Z',
    };
    expect(queueChip({ ...ENTRY, wait: { kind: 'pause', pause } })).toMatchObject({
      word: 'Paused',
      tone: 'info',
    });
  });
});

describe('why it waits (decision 1115)', () => {
  it('says each reason in words', () => {
    const at = (wait: IssueQueueEntry['wait'], state: IssueQueueEntry['state'] = 'take') =>
      waitWords({ ...ENTRY, state, ...(wait ? { wait } : {}) }, NOW);
    expect(
      at({ kind: 'at-once', atOnce: 1, open: [{ branch: 'fix/4-the-cache', number: 4 }] }),
    ).toBe(
      'Waits for a place: 1 workspace from an issue at once, and #4’s is open (fix/4-the-cache).',
    );
    expect(
      at({
        kind: 'at-once',
        atOnce: 2,
        open: [
          { branch: 'fix/4-a', number: 4 },
          { branch: 'fix/5-b', number: 5 },
        ],
      }),
    ).toBe('Waits for a place: 2 workspaces from issues at once, and #4’s and #5’s are open.');
    expect(at({ kind: 'bar', judged: 3, needed: 17 })).toBe(
      'Waits for your Start in Hive: the precision bar is not met (3 of 20 takes judged, 17 more right needed).',
    );
    expect(
      at({
        kind: 'pause',
        pause: {
          reason: 'usage',
          minutes: 300,
          percent: 93,
          pauseAt: 90,
          until: '2026-11-15T15:00:00Z',
          since: '2026-11-15T11:00:00Z',
        },
      }),
    ).toMatch(/^Paused: usage 93 % of the 5-hour window, goes on at \d\d:00$/);
    expect(at({ kind: 'turn', number: 4 }, 'classify')).toBe('Waits for #4 first: one at a time.');
    expect(at({ kind: 'hive-off' })).toBe('Waits for Hive mode: it is off.');
    expect(at({ kind: 'cannot', why: 'Claude Code is not found' })).toBe(
      'Waits: Claude Code is not found.',
    );
  });

  it('says what each state waits for when nothing else holds it', () => {
    const at = (state: IssueQueueEntry['state']) => waitWords({ ...ENTRY, state }, NOW);
    expect(at('classify')).toBe('Waits to be classified.');
    expect(at('classifying')).toBe('Being classified: 10 to 20 seconds.');
    expect(at('take')).toBe('Starts next.');
    expect(at('starting')).toBe('Its workspace is being started.');
    expect(at('held')).toBe('Held for your click: Start in Hive, on the issue.');
    expect(at('ask')).toBe(
      'Waits for its author’s answer: an answer by them or a member classifies it again.',
    );
    expect(at('failed')).toBe('The classifier failed: Classify Again, on the issue.');
    expect(at('spent')).toBe(
      'Classified 5 times since it was labelled: Classify Again, on the issue, to go on.',
    );
  });
});

describe('when, by whom, at what cost', () => {
  it('says when it was labelled and by whom, and what the classifier spent on it', () => {
    expect(labelledWords(ENTRY, NOW)).toBe('labelled 2 hours ago by ada');
    expect(spentWords(ENTRY)).toBe('$0.031');
    expect(spentWords({ ...ENTRY, classifications: 3, cost: 0.09 })).toBe(
      '$0.090 over 3 classifications',
    );
    expect(spentWords({ ...ENTRY, classifications: 0, cost: 0 })).toBeNull();
  });

  it('counts today’s classifications and their cost', () => {
    expect(todayWords(ANSWER.today)).toBe('Classified today: 3, $0.12');
    expect(todayWords({ classifications: 1, cost: 0.031 })).toBe('Classified today: 1, $0.031');
    expect(todayWords({ classifications: 0, cost: 0 })).toBe('Nothing classified today');
  });
});

describe('the tab’s note (decisions 1107, 1112, 1115)', () => {
  it('says what holds the whole queue, or how it starts work', () => {
    expect(queueNote(ANSWER)).toBe(
      'Hive starts a take with no click: 1 workspace from an issue at once.',
    );
    expect(queueNote({ ...ANSWER, meets: false })).toBe(
      'Below the precision bar, Hive classifies each issue and you start the work: Start in Hive, on the issue.',
    );
    expect(queueNote({ ...ANSWER, meets: false, startBelowBar: true, atOnce: 2 })).toBe(
      'Hive starts a take with no click, below the precision bar (Settings, Start below the bar): 2 workspaces from issues at once.',
    );
    expect(queueNote({ ...ANSWER, hive: false })).toBe(
      'Hive mode is off: nothing is classified or started until it is on again.',
    );
    expect(queueNote({ ...ANSWER, watch: false, entries: [] })).toBe(
      'The label watch is off: turn it on in Settings, Hive mode, for labelled issues to come in.',
    );
  });
});

describe('the card’s line', () => {
  it('says the issue’s place and why it waits, or nothing out of the queue', () => {
    expect(queueLine(ANSWER, 7, NOW)).toBe('1st in the queue. Starts next.');
    const second = { ...ENTRY, number: 9, place: 2, state: 'classify' as const };
    expect(queueLine({ ...ANSWER, entries: [ENTRY, second] }, 9, NOW)).toBe(
      '2nd in the queue. Waits to be classified.',
    );
    expect(queueLine(ANSWER, 8, NOW)).toBeNull();
  });
});

describe('an empty queue, and the marks (decision 1113)', () => {
  it('says what comes into an empty queue', () => {
    expect(emptyQueueWords(ANSWER)).toBe(
      'No issue waits. An open issue that someone with write access labels symbiote comes in here.',
    );
  });

  it('says what a mark counts toward', () => {
    expect(markHelp('take')).toBe('Your marks of takes count toward the precision bar.');
    expect(markHelp('ask')).toBe('Shown in Settings; only takes count toward the bar.');
    expect(markHelp('refuse')).toBe('Shown in Settings; only takes count toward the bar.');
  });
});
