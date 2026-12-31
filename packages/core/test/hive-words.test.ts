// Hive's words (V112a, decision 1147): one set, which the viewer's bundle imports at runtime, so
// the module imports nothing. The feed's words are tested with the feed
// (`packages/viewer/test/overview-feed.test.ts`), the wires' with the wires (`live-wires.test.ts`).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  hiveMessageWords,
  hiveWords,
  issueWords,
  ordinal,
  stopDetail,
  wireWords,
} from '../src/hive-words.js';

describe("Hive's words", () => {
  it('imports nothing: a browser bundle takes it alone', () => {
    const source = readFileSync(new URL('../src/hive-words.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/^\s*import\b/m);
    expect(source).not.toMatch(/\bfrom\s+['"]/);
    expect(source).not.toMatch(/\brequire\(|\bimport\(/);
  });

  it('says what each of Hive’s messages asks of the writer', () => {
    expect(
      [
        'hive.check',
        'hive.review',
        'hive.commit',
        'hive.resume',
        'hive.land',
        'hive.plan',
        'hive.decide',
      ].map((key) => hiveMessageWords(key, 'main')),
    ).toEqual([
      "Sent the check's failure",
      "Sent the review's defects",
      'Asked to commit',
      'Asked to go on',
      'Asked to merge main in',
      'Approved its plan',
      'Told to decide: no one answers',
    ]);
  });

  it('says what a review came to: proven, not proven and why, or no defect', () => {
    const said = (data: Record<string, unknown>) => hiveWords('review', data);
    expect(said({ verdict: 'changes', kept: 1 })).toEqual({
      ...{ icon: 'bug', tone: 'fail', what: '1 defect proven by a failing test' },
    });
    expect(said({ verdict: 'changes', kept: 2, unproven: 1 })).toEqual({
      ...{ icon: 'bug', tone: 'fail', what: '2 defects proven by failing tests' },
      detail: '1 more not proven',
    });
    expect(said({ verdict: 'changes', kept: 0, unproven: 1 })).toEqual({
      ...{ icon: 'bug', tone: 'idle', what: '1 defect not proven: its test gave no answer' },
    });
    expect(said({ verdict: 'changes', kept: 0, unproven: 3 })?.what).toBe(
      '3 defects not proven: tests gave no answer',
    );
    expect(said({ verdict: 'approved', kept: 0 })?.what).toBe('Review passed: no defect proven');
    // Named, and not sent to the writer (decision 1393).
    expect(said({ verdict: 'approved', kept: 0, minor: 2 })).toEqual({
      ...{ icon: 'review', tone: 'ok', what: 'Review passed: no defect proven' },
      detail: '2 small ones left',
    });
    expect(said({ verdict: 'failed', kept: 0 })?.what).toBe('Review failed');
  });

  it('says why Hive stopped by the kind, never the note', () => {
    const note = 'Claude Code: deny network-outbound registry.npmjs.org:443';
    expect(stopDetail({ stop: 'budget', spent: 25.02, budget: 25, note })).toBe('$25.02 of $25.00');
    expect(stopDetail({ stop: 'rounds', note }, 3)).toBe('3 of 3 rounds');
    expect(stopDetail({ stop: 'sandbox', note })).toBe('a host refused');
    expect(stopDetail({ note })).toBeUndefined();
    expect(wireWords(hiveWords('stuck', { stop: 'sandbox', note }) ?? { what: '' })).toBe(
      'Stopped · a host refused',
    );
  });

  it('says a check held on a commit it failed on before, and the round its pass gives back', () => {
    expect(hiveWords('paused', { reason: 'check' })).toEqual({
      ...{ icon: 'pause', tone: 'info', what: 'Paused: its check fails with nothing changed' },
    });
    expect(hiveWords('check', { ok: true, back: 1 })).toEqual({
      ...{ icon: 'check', tone: 'ok', what: 'Check passed' },
      detail: 'nothing had changed, its round is given back',
    });
    expect(hiveWords('check', { ok: true })).toEqual({
      ...{ icon: 'check', tone: 'ok', what: 'Check passed' },
    });
  });

  it('leaves out what Hive writes for its own bookkeeping', () => {
    for (const kind of [
      'reviewing',
      'landing',
      'checking',
      'taken',
      'sent',
      'off',
      'on',
      'stopped',
      'orphan-killed',
      'processes-stopped',
    ]) {
      expect(hiveWords(kind, {}), kind).toBeNull();
    }
    for (const event of ['due', 'answered', 'labelled', 'closed', 'judged', 'started', 'marked']) {
      expect(issueWords(event, {}, [13]), event).toBeNull();
    }
  });

  it('counts places as people say them', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '101st',
    ]);
  });
});
