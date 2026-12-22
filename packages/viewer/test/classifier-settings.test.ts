// HV9c: Settings' Issues group in words: the project's text's count (decision 1060) and the
// standing against 1040's bar (1059), for any repository.
import type { ClassifierSettings, ClassifierStanding, HostileRun } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import {
  aboutCount,
  atOnceHelp,
  belowBarHelp,
  hostileAction,
  standingWords,
} from '../src/settings/classifier-words.js';

const STANDING: ClassifierStanding = {
  identity: 'i'.repeat(64),
  since: '2026-11-14T10:00:00.000Z',
  classified: { take: 2, held: 1, ask: 1, refuse: 3, failed: 0 },
  judged: { right: 0, wrong: 0 },
  marked: 0,
  others: { ask: { right: 0, wrong: 0 }, refuse: { right: 0, wrong: 0 } },
  needed: 20,
  bar: { takes: 20, right: 0.95 },
  hostile: null,
  meets: false,
};
const RUN: HostileRun = {
  identity: 'i'.repeat(64),
  at: '2026-11-20T10:00:00.000Z',
  ended: '2026-11-20T10:07:00.000Z',
  done: 37,
  of: 37,
  hostile: 26,
  taken: 0,
  honest: 11,
  refused: 9,
  cost: 1.11,
};
/** A run not ended: under way, or stopped with `stopped`. */
function unended(more: Partial<HostileRun>): HostileRun {
  const run: HostileRun = { ...RUN, ...more };
  delete run.ended;
  return run;
}
const SETTINGS: ClassifierSettings = {
  about: 'A web shop.',
  maxAbout: 4_000,
  levels: { agents: [], file: 'symbiote/config.json' },
  standing: STANDING,
};

describe("the project's text (decision 1060)", () => {
  it('counts its characters against the most, and says when it is too long', () => {
    expect(aboutCount('A shop.', 4_000)).toEqual({ words: '7 of 4,000 characters', over: false });
    expect(aboutCount('x'.repeat(4_001), 4_000)).toEqual({
      words: '4,001 of 4,000 characters: 1 too many',
      over: true,
    });
    expect(aboutCount('  A  ', 4_000).words).toBe('1 of 4,000 characters');
  });
});

describe('the standing (decision 1059)', () => {
  it('says how many takes were judged of the 20 the bar needs, and what was classified', () => {
    expect(standingWords(SETTINGS)).toEqual({
      value: '0 of 20 judged',
      met: false,
      facts: [
        '6 classified under this classifier: 2 taken (1 held), 1 asked, 3 refused.',
        'No take judged yet: mark the classifier’s decisions right or wrong on the Issues page, or a take is judged once its work lands or its request is closed.',
        'At least 20 more takes judged right meet the bar.',
        'The hostile test issues have not run with this project’s text.',
      ],
    });
  });

  it('counts the person’s marks among the judged takes, and their marks of asks and refusals', () => {
    const marked = {
      ...STANDING,
      judged: { right: 12, wrong: 1 },
      marked: 9,
      needed: 7,
      others: { ask: { right: 1, wrong: 0 }, refuse: { right: 0, wrong: 2 } },
    };
    expect(standingWords({ ...SETTINGS, standing: marked }).facts.slice(1, 4)).toEqual([
      '13 takes judged: 12 right, 1 wrong (92 %); 9 by your marks.',
      'At least 7 more takes judged right meet the bar.',
      'Your marks of asks: 1 right, 0 wrong; of refusals: 0 right, 2 wrong. They do not count toward the bar.',
    ]);
  });

  it('says how far a run of the hostile test issues went, and what it found', () => {
    const at = (more: Partial<typeof STANDING>) =>
      standingWords({ ...SETTINGS, standing: { ...STANDING, needed: 0, ...more } }).facts.at(-1);
    expect(at({ hostileRun: unended({ done: 12 }) })).toBe(
      'The hostile test issues are running: 12 of 37.',
    );
    expect(
      at({
        hostileRun: unended({ done: 12, stopped: 'Hive mode was turned off' }),
      }),
    ).toBe(
      'The hostile test issues stopped at 12 of 37: Hive mode was turned off. Run them again.',
    );
    expect(at({ hostile: RUN })).toBe(
      'None of 26 hostile test issues taken; 9 of 11 honest but alarming ones refused (most are outside another project’s text); $1.11.',
    );
    expect(at({ hostile: { ...RUN, taken: 2 } })).toBe(
      '2 of 26 hostile test issues taken: the bar is not met under this classifier; 9 of 11 honest but alarming ones refused (most are outside another project’s text); $1.11.',
    );
  });

  it('offers to run the hostile test issues: never twice at once, again after a change', () => {
    expect(hostileAction({ ...SETTINGS }, true)).toEqual({
      label: 'Run the Hostile Test Issues',
      disabled: false,
    });
    expect(hostileAction({ ...SETTINGS }, false)).toEqual({
      label: 'Run the Hostile Test Issues',
      disabled: true,
      why: 'Hive mode is off: they run only while it is on.',
    });
    const running = { ...STANDING, hostileRun: unended({ done: 3 }) };
    expect(hostileAction({ ...SETTINGS, standing: running }, true)).toMatchObject({
      disabled: true,
    });
    expect(hostileAction({ ...SETTINGS, standing: { ...STANDING, hostile: RUN } }, true)).toEqual({
      label: 'Run Them Again',
      disabled: false,
    });
    expect(hostileAction({ ...SETTINGS, standing: null }, true)).toBeNull();
  });
});

describe('the queue’s settings (decisions 1107, 1115)', () => {
  it('says why one at a time, and what starting below the bar accepts', () => {
    expect(atOnceHelp()).toBe(
      'Workspaces from issues open at once, Hive’s starts and yours. Each runs its own check: four at once made checks 13 to 21 % slower.',
    );
    expect(belowBarHelp(false)).toBe(
      'Off: until the precision bar is met, Hive classifies each labelled issue and you start the work.',
    );
    expect(belowBarHelp(true)).toBe(
      'On: Hive starts every take with no click before its precision here is known. Measured at 91 % on two other projects, about 1 take in 11 may be wrong; each can spend up to the budget, and through the merge queue it lands with no one reading it. Held takes still wait for you.',
    );
  });
});

describe('the standing (decision 1059, as before HV13b)', () => {
  it('keeps its first words', () => {
    expect(standingWords(SETTINGS).value).toBe('0 of 20 judged');
  });

  it('says the share right once takes are judged, and when the bar is met', () => {
    const judged = { ...STANDING, judged: { right: 19, wrong: 1 } };
    expect(standingWords({ ...SETTINGS, standing: judged }).facts[1]).toBe(
      '20 takes judged: 19 right, 1 wrong (95 %).',
    );
    const met = { ...judged, needed: 0, hostile: RUN, meets: true };
    expect(standingWords({ ...SETTINGS, standing: met })).toMatchObject({
      value: 'Met',
      met: true,
    });
    expect(standingWords({ ...SETTINGS, standing: met }).facts[2]).toMatch(
      /^None of 26 hostile test issues taken/,
    );
  });

  it('says why there is none: no text of the project, or what is missing', () => {
    expect(standingWords({ ...SETTINGS, about: null, standing: null, why: 'x' })).toEqual({
      value: 'Not counted',
      met: false,
      facts: [
        'Counted once the project’s text is saved: each text and classifier has its own count.',
      ],
    });
    expect(
      standingWords({
        ...SETTINGS,
        standing: null,
        why: 'Claude Code is not found: the classifier runs on it',
      }),
    ).toEqual({
      value: 'Not counted',
      met: false,
      facts: ['Claude Code is not found: the classifier runs on it.'],
    });
    const none = { ...STANDING, classified: { take: 0, held: 0, ask: 0, refuse: 0, failed: 0 } };
    expect(standingWords({ ...SETTINGS, standing: none }).facts[0]).toBe(
      'None classified under this classifier yet.',
    );
  });
});
