import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { IssueRecord, LiveShared, WorkspaceSummary } from '@symbiote/core';
import { moment, type LiveMoment } from '../e2e/live-data.js';
import { liveWiresAt } from '../src/live/live-age.js';
import { checkLines, liveCard, liveCardReads, type LiveCard } from '../src/live/live-card.js';
import { liveGroups } from '../src/live/live-groups.js';
import { HIVE_PICK, type LivePick } from '../src/live/hive-live-spec.js';
import type { LiveSaid } from '../src/live/live-spec.js';
import {
  groupWords,
  liveParticipants,
  wireSaid,
  type LiveGroupWords,
} from '../src/live/live-words.js';
import { hiveFigures } from '../src/overview/hive-overview.js';
import { detailAt, logAt, toolsAt, type LiveRun } from './live-records.js';

// Live's details in Hive mode (V112d, decision 1174; V119): what a picked group, step, participant
// or Hive has to say, from the parts and, for a group, its records — the writer's calls from its
// activity, the reviewer's lines from its review's log, the rounds and the spend from Hive's detail —
// read at V112c's real moments (`e2e/live-data.ts`; the records in `fixtures/live/records/`). Its
// lists have the newest first.

const zone = process.env.TZ;
beforeAll(() => {
  // The records' times are UTC, as the proofs show them.
  process.env.TZ = 'UTC';
});
afterAll(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

const I13 = 'fix/13-clock-of-a-negative-span';
const HV4 = 'feature/hive-pull-requests';
const LOC = 'https://github.com/attomius321/symbiote-hv12-scratch';

const runOf = (m: LiveMoment) => m.name.split('-')[0] as LiveRun;
const workspaceOf = (m: LiveMoment, branch: string): WorkspaceSummary => {
  const found = m.workspaces.workspaces.find((w) => w.branch === branch);
  if (!found) throw new Error(`no ${branch} at ${m.name}`);
  return found;
};

/** The card at moment `name` for `pick`, with the group's records read as the card asks. */
function cardAt(name: string, pick: LivePick, reads = true): LiveCard {
  const m = moment(name);
  const input = { ...baseInput(m, Date.parse(m.at)), pick };
  const workspaces = m.workspaces.workspaces;
  if (!reads || pick.kind !== 'group') return liveCard(input);
  const workspace = workspaces.find((w) => w.branch === pick.key);
  if (!workspace?.hive) return liveCard(input);
  const detail = detailAt(runOf(m), workspace.hive, pick.key, m.at);
  const asks = liveCardReads(input, detail);
  return liveCard({
    ...input,
    detail,
    ...(asks?.tools ? { tools: toolsAt(runOf(m), pick.key, m.at) } : {}),
    ...(asks?.log ? { review: logAt(runOf(m), pick.key, asks.log, m.at) } : {}),
  });
}

const section = (card: LiveCard, label: string | RegExp) => {
  const found = card.sections.find((s) =>
    typeof label === 'string' ? s.label === label : label.test(s.label),
  );
  if (!found)
    throw new Error(`no section ${String(label)}: ${card.sections.map((s) => s.label).join(', ')}`);
  return found;
};
const said = (card: LiveCard, label: string | RegExp): readonly LiveSaid[] => {
  const found = section(card, label);
  if (found.kind !== 'said') throw new Error(`${found.label} is ${found.kind}`);
  return found.lines;
};

/** A section of rows, or of facts. */
const rows = (card: LiveCard, label: string) => {
  const found = section(card, label);
  if (found.kind !== 'rows') throw new Error(`${label} is ${found.kind}`);
  return found.rows;
};
const facts = (card: LiveCard, label: string) => {
  const found = section(card, label);
  if (found.kind !== 'facts') throw new Error(`${label} is ${found.kind}`);
  return found.facts.map((fact) => [fact.name, fact.value]);
};
const labels = (card: LiveCard) => card.sections.map((s) => s.label);
const minutes = (card: LiveCard, label: string | RegExp) =>
  said(card, label).map((line) => [line.at?.slice(11, 19), line.words, line.end?.words]);

describe('a group', () => {
  it('reviewing: its state, where it goes, its steps, the reviewer’s lines (HV13b, 15:17:24)', () => {
    const card = cardAt('hv13b-151724', { kind: 'group', key: I13 });
    expect(card.state).toEqual({
      word: 'Reviewing',
      tone: 'run',
      since: '2026-11-15T15:17:14.002Z',
    });
    expect(card.title).toBe(
      'Make clock() throw a RangeError for negative or non-finite spans, as format() does',
    );
    expect(card.branch).toBe(I13);
    expect(card.jumps).toEqual([
      {
        kind: 'terminal',
        label: 'Open Terminal',
        href: '/?branch=fix%2F13-clock-of-a-negative-span&terminal&from=live',
        keys: '↵',
      },
      {
        kind: 'run',
        label: 'Run',
        href: '/?branch=fix%2F13-clock-of-a-negative-span&run&from=live',
        keys: 'r',
      },
      { kind: 'issue', label: 'Issue #13', href: '/issues?number=13', keys: 'o' },
      {
        kind: 'forge',
        label: 'Issue on GitHub',
        href: `${LOC}/issues/13`,
        external: true,
        keys: '⇧O',
      },
    ]);
    // Its steps, the one shown marked; a click on one picks it.
    const steps = section(card, 'Progress');
    expect(steps.end).toBe('Round 1 of 3');
    expect(
      steps.kind === 'steps' && steps.steps.map((s) => [s.name, s.state, s.end, s.shown]),
    ).toEqual([
      ['Write', 'done', 'Pushed 97ea058', false],
      ['Check', 'done', 'Passed in 0.16 s', false],
      ['Review', 'now', undefined, true],
      ['Land', 'todo', undefined, false],
    ]);
    expect(steps.kind === 'steps' && steps.steps[0]!.pick).toEqual({
      kind: 'group',
      key: I13,
      station: 'write',
    });
    expect(minutes(card, 'Review')).toEqual([
      ['15:17:22', "Ran node -e '", '13 lines'],
      [
        '15:17:19',
        'Ran cat bin/dur.js; ls symbiote test; git diff 58ec595..97ea058 --stat',
        '24 lines',
      ],
      [
        '15:17:16',
        'Ran cat src/index.js; ls; cat package.json; cat CLAUDE.md AGENTS.md 2>/dev/null | head -50; npm test 2>&1 | tail -15',
        '90 lines',
      ],
    ]);
    // No round ended yet.
    expect(labels(card)).toEqual(['Progress', 'Review', 'Hand-offs', 'Spend', 'Agent']);
    expect(facts(card, 'Agent')).toEqual([
      ['Agent', 'Claude Code'],
      ['Model', 'Haiku'],
      ['Effort', 'Low'],
      // The day it was started, or the time today.
      ['Started', expect.any(String)],
      ['Lands by', 'The merge queue'],
      ['Pushed', '97ea058, 15:17'],
    ]);
  });

  it('its writer picked: its last calls, in its own words, and how each ended', () => {
    const card = cardAt('hv13b-151724', { kind: 'group', key: I13, station: 'write' });
    expect(minutes(card, 'The writer’s last calls').slice(0, 5)).toEqual([
      ['15:17:03', 'Run full tests, then commit the fix', '14 passed'],
      ['15:17:00', 'Edited src/index.js', '+1'],
      ['15:17:00', 'Edited src/index.js', '+6 −1'],
      ['15:16:56', 'Run tests to confirm new clock tests fail', '397 ms'],
      ['15:16:55', 'Edited test/durations.test.js', '+13'],
    ]);
  });

  it('a command without words is its command, its first line; a failure says its exit (HV12, 13:11:45)', () => {
    const card = cardAt('hv12-131145', {
      kind: 'group',
      key: 'fix/1-parse-1h-30m-throws-a-2',
      station: 'write',
    });
    expect(said(card, 'This turn').map((l) => [l.words, l.end])).toEqual([
      ["Ran python3 - <<'E' …", { words: '10 passed', tone: 'ok' }],
      [
        'Ran cat test/durations.test.js; grep -n parse bin/dur.js test/cli.test.js',
        { words: '217 ms', tone: 'idle' },
      ],
      [
        'Ran cat src/index.js; ls test; cat package.json; cat /tmp/hv12-real/loc/symbiote/AGENTS.md; ls CLAUDE.md AGENTS.md 2>&1',
        { words: 'exit 2', tone: 'fail' },
      ],
    ]);
  });

  it('its check picked: each command, passed or failed, and its time', () => {
    const card = cardAt('hv13b-151724', { kind: 'group', key: I13, station: 'check' });
    expect(section(card, 'Check')).toMatchObject({ kind: 'said', end: 'On 97ea058' });
    expect(said(card, 'Check')).toEqual([
      // The command's own time (155 ms); the check's, 156, is the canvas's.
      { mark: 'passed', words: 'npm test', end: { words: '0.15 s', tone: 'idle' } },
    ]);
  });

  it('landed: the landing’s lines, its rounds and its spend (HV13b, 15:17:37)', () => {
    const card = cardAt('hv13b-151737', { kind: 'group', key: I13 });
    expect(card.state).toEqual({ word: 'Landed', tone: 'ok' });
    expect(minutes(card, 'Landing')).toEqual([
      ['15:17:35', 'Landed in main, pushed', undefined],
      ['15:17:30', 'Joined the merge queue', undefined],
    ]);
    expect(rows(card, 'Rounds')).toEqual([
      { tone: 'ok', words: 'Round 1: approved', end: '14 s, $0.16' },
    ]);
    expect(facts(card, 'Spend')).toEqual([
      ['Spent', '$0.17'],
      ['Writer', '$0.01'],
      ['Reviews', '$0.16, one review'],
    ]);
  });

  it('a conflict sent back: the landing says what conflicts (HV12, 13:11:45)', () => {
    const card = cardAt('hv12-131145', {
      kind: 'group',
      key: 'fix/1-parse-1h-30m-throws-a-2',
      station: 'land',
    });
    expect(said(card, 'Landing')).toEqual([
      {
        at: '2026-11-14T13:11:43.519Z',
        icon: 'stopped',
        words: 'Conflicts with main: src/index.js, test/durations.test.js',
      },
      { at: '2026-11-14T13:11:41.441Z', icon: 'queued', words: 'Joined the merge queue' },
    ]);
  });

  it('waiting for your merge: the request is the next thing to do, and its state (HV12, 13:02:40)', () => {
    const card = cardAt('hv12-130240', { kind: 'group', key: 'fix/1-parse-1h-30m-throws-a' });
    expect(card.state?.tone).toBe('you');
    // What to do next is first, and filled.
    expect(card.jumps[0]).toEqual({
      kind: 'request',
      label: 'Pull Request #9',
      href: `${LOC}/pull/9`,
      external: true,
      keys: '⇧O',
      next: true,
    });
    expect(facts(card, 'Pull request')).toEqual([
      ['State', 'Open: waiting for your merge'],
      ['Opened', '13:01'],
      ['Last read', '13:01'],
      ['Review', 'Not posted yet'],
    ]);
  });

  it('stopped after three rounds: each round’s verdict, the reviewer’s last lines and its summary (HV4, 08:48:30)', () => {
    const card = cardAt('hv4-084830', { kind: 'group', key: HV4, station: 'review' });
    expect(card.state).toMatchObject({ tone: 'fail', stopped: true });
    expect(rows(card, 'Rounds')).toEqual([
      { tone: 'fail', words: 'Round 3: 1 defect proven', end: '3 min 46 s, $1.53' },
      { tone: 'fail', words: 'Round 2: 1 defect proven', end: '3 min 39 s, $1.35' },
      { tone: 'fail', words: 'Round 1: 2 defects proven', end: '8 min 25 s, $3.07' },
    ]);
    const review = section(card, 'Review');
    expect(review).toMatchObject({ kind: 'said', end: 'Round 3' });
    expect(review.kind === 'said' && review.lead).toMatch(/^The round-2 defect is fixed\./);
    const lines = said(card, 'Review');
    expect(lines).toHaveLength(7);
    expect(lines.slice(0, 5).map((l) => [l.at?.slice(11, 19), l.words, l.end])).toEqual([
      [
        '08:48:15',
        // The test's name: the last part of its path through the suites.
        expect.stringMatching(/^Reran merged on the forge, your uncommitted file in main's way/),
        { words: 'failed', tone: 'fail' },
      ],
      ['08:48:15', 'Ran pnpm install --frozen-lockfile', { words: '184 ms', tone: 'idle' }],
      ['08:48:14', 'Writing its answer', { words: '1 line', tone: 'idle' }],
      [
        '08:48:00',
        'Ran timeout 600 npx vitest run packages/cli/test/hive-request-checkout.test.ts 2>&1 | grep -E "FAIL|AssertionError|Tests "',
        { words: '5 lines', tone: 'idle' },
      ],
      [
        '08:47:56',
        'Ran timeout 500 npx tsc -p tsconfig.json 2>&1 | tail -10; echo exit ${PIPESTATUS[0]}',
        { words: '1 line', tone: 'idle' },
      ],
    ]);
    expect(facts(card, 'Spend')).toEqual([
      ['Spent', '$5.94'],
      ['Writer', 'Not read'],
      ['Reviews', '$5.94, 3 reviews'],
    ]);
  });

  it('the reviewer’s words are quoted, its pieces of one stream joined (HV4, 08:14:53)', () => {
    // 1 s after the reviewer said what it reads next (`say`, 08:14:52.4), in round 1's review.
    const m = moment('hv4-082251');
    const at = '2026-11-02T08:14:53.429Z';
    const workspace = workspaceOf(m, HV4);
    const card = liveCard({
      ...baseInput(m, Date.parse(at)),
      pick: { kind: 'group', key: HV4, station: 'review' },
      workspaces: [
        {
          ...workspace,
          hive: {
            ...workspace.hive!,
            step: 'reviewing',
            live: { kind: 'review', started: '2026-11-02T08:14:25.087Z' },
          },
        },
      ],
      review: logAt('hv4', HV4, '2026-11-02T08-14-25-087Z-f89be1', at),
    });
    expect(said(card, 'Review')[0]).toMatchObject({
      words:
        "Reading the runner's landing code next, then I'll write tests against the fake forge.",
      quote: true,
    });
  });

  it('its hand-offs, without its own name on each', () => {
    const card = cardAt('hv13b-151724', { kind: 'group', key: I13 });
    const lines = said(card, 'Hand-offs');
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((line) => !line.about?.includes(I13))).toBe(true);
    expect(lines.map((line) => line.at)).toEqual(
      lines
        .map((line) => line.at)
        .sort()
        .reverse(),
    );
  });

  it('reads only what the details show: the activity for the writer, the log for the reviewer', () => {
    const m = moment('hv13b-151724');
    const input = baseInput(m, Date.parse(m.at));
    const group = { ...input, pick: { kind: 'group', key: I13 } as LivePick };
    expect(liveCardReads(group, null)).toEqual({
      branch: I13,
      tools: false,
      log: '2026-11-15T15-17-14-001Z-6b405f',
    });
    expect(
      liveCardReads({ ...group, pick: { kind: 'group', key: I13, station: 'write' } }, null),
    ).toEqual({ branch: I13, tools: true });
    expect(liveCardReads({ ...input, pick: { kind: 'group', key: '#14' } }, null)).toBeNull();
    expect(liveCardReads({ ...input, pick: HIVE_PICK }, null)).toBeNull();
    // A review ended: the last one's log, from Hive's detail.
    const after = moment('hv4-084830');
    const hv4 = {
      ...baseInput(after, Date.parse(after.at)),
      pick: { kind: 'group', key: HV4, station: 'review' } as LivePick,
    };
    const detail = detailAt('hv4', workspaceOf(after, HV4).hive!, HV4, after.at);
    expect(liveCardReads(hv4, detail)).toEqual({
      branch: HV4,
      tools: false,
      log: '2026-11-02T08-44-32-666Z-48c782',
    });
  });
});

describe('a forming group', () => {
  // HV13b's real record of #14's classification, as `/api/issues/14/classification` answers it.
  const record = JSON.parse(
    readFileSync(new URL('./fixtures/live/records/hv13b/issues/14.json', import.meta.url), 'utf8'),
  ) as IssueRecord;
  const card = (classification: IssueRecord | null) => {
    const m = moment('hv13b-151724');
    return liveCard({
      ...baseInput(m, Date.parse(m.at)),
      pick: { kind: 'group', key: '#14' },
      classification,
    });
  };

  it('its place in the issue queue and why it waits; the classifier’s count until it is read', () => {
    const unread = card(null);
    expect(unread.title).toBe('#14 format() drops milliseconds');
    expect(unread.state).toEqual({ word: 'Waits for a place', tone: 'idle' });
    expect(unread.jumps).toEqual([
      { kind: 'issue', label: 'Issue #14', href: '/issues?number=14', keys: 'o' },
    ]);
    const queue = section(unread, 'In the issue queue');
    expect(queue.end).toBe('1st');
    expect(facts(unread, 'In the issue queue')).toEqual([['Labelled', '15:16, by attomius321']]);
    expect(queue.kind === 'facts' && queue.words).toBe('Waits for #13: 1 at once');
    expect(facts(unread, 'Classifier')).toEqual([
      ['Runs', '1'],
      ['Cost', '$0.03'],
    ]);
    expect(said(unread, 'Hand-offs').some((l) => l.words.includes('#14'))).toBe(true);
    expect(labels(unread)).not.toContain('The brief it starts with');
  });

  it('read (V112e, decision 1184): its decision, the writer and why; the brief it starts with', () => {
    const read = card(record);
    expect(facts(read, 'Classifier')).toEqual([
      ['Decision', 'Take: a fix'],
      ['Writer', 'Sonnet, medium'],
      ['Took', '8.1 s, $0.03'],
    ]);
    const classifier = section(read, 'Classifier');
    expect(classifier.kind === 'facts' && classifier.words).toBe(record.answer!.reasons.join(' '));
    const brief = section(read, 'The brief it starts with');
    expect(brief.kind === 'text' && brief.text).toBe(record.brief);
    expect(read.jumps).toEqual([
      { kind: 'issue', label: 'Issue #14', href: '/issues?number=14', keys: 'o' },
      { kind: 'forge', label: 'Issue on GitHub', href: record.url, external: true, keys: '⇧O' },
    ]);
  });
});

describe('a check that fails with nothing changed (decision 1365)', () => {
  const held: NonNullable<WorkspaceSummary['hive']>['pause'] = {
    ...{ reason: 'check', why: 'npm test', pauseAt: 0 },
    since: '2026-11-14T13:00:00.000Z',
  };

  it('is not held by the limits', () => {
    const m = moment('hv12-130240');
    const workspaces = m.workspaces.workspaces.map((w) =>
      w.hive?.pause ? { ...w, hive: { ...w.hive, pause: held } } : w,
    );
    const at = { ...m, workspaces: { ...m.workspaces, workspaces } };
    const input = baseInput(at, Date.parse(m.at));
    const card = liveCard({ ...input, pick: { kind: 'participant', name: 'limits' } });
    expect(labels(card)).not.toContain('Held until usage allows');
  });

  it('says which command ran a second time', () => {
    const m = moment('hv13b-151724');
    const { hive } = workspaceOf(m, I13);
    if (!hive) throw new Error('no Hive');
    const still = { ...hive };
    delete still.live;
    const steps = [{ command: 'npm test', ok: true, ms: 160, first: 170 }];
    const check = { round: 1, at: 'a'.repeat(40), ok: true, ms: 330, steps };
    expect(checkLines({ ...still, check }, null, 0).lines).toEqual([
      { words: 'npm test', mark: 'passed', end: { words: 'Second try, 0.16 s', tone: 'idle' } },
    ]);
  });
});

describe('a participant', () => {
  it('Limits paused: usage against the threshold, what it holds, its settings (HV12, 13:02:40)', () => {
    const card = cardAt('hv12-130240', { kind: 'participant', name: 'limits' });
    expect(card.title).toBe('Limits');
    expect(card.state).toMatchObject({ word: 'Paused', tone: 'info' });
    // Which window, and how much of it, is its meter's (V119).
    expect(card.about).toMatch(/^Goes on .*\d\d:59$/);
    const usage = section(card, 'Usage');
    expect(usage.kind === 'meters' && usage.meters).toEqual([
      { name: 'The week', percent: 39, value: '39 %', high: true, mark: 30 },
    ]);
    // Each group it holds, which its row picks (V112e, decision 1184).
    expect(rows(card, 'Held until usage allows').map((r) => [r.tone, r.words, r.pick])).toEqual([
      [
        'info',
        'dur CLI: exit with code 1 when any input cannot be parsed',
        { kind: 'group', key: 'fix/8-dur-exits-0-when-an' },
      ],
    ]);
    expect(facts(card, 'Set to')).toEqual([
      ['Pauses at', '30 % of a window'],
      ['Budget', 'None'],
    ]);
    expect(card.jumps).toEqual([
      { kind: 'page', label: 'Hive Settings', href: '/settings?prompt=hive-mode' },
    ]);
    const lines = said(card, 'Hand-offs');
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((l) => l.about?.toLowerCase().includes('the limits'))).toBe(true);
    expect(labels(cardAt('hv13b-151724', { kind: 'participant', name: 'limits' }))).not.toContain(
      'Held until usage allows',
    );
  });

  it('the merge queue after a conflict: what it told Hive (HV12, 13:11:45)', () => {
    const card = cardAt('hv12-131145', { kind: 'participant', name: 'merge-queue' });
    expect(card.state).toEqual({ word: 'Empty', tone: 'idle' });
    expect(labels(card)).toEqual(['Hand-offs']);
    expect(
      said(card, 'Hand-offs').some(
        (l) => /conflict/i.test(l.words) && l.about?.startsWith('The merge queue to Hive'),
      ),
    ).toBe(true);
  });

  it('the issue queue: each issue, its state in words, which its row picks', () => {
    const card = cardAt('hv13b-151724', { kind: 'participant', name: 'issues' });
    expect(rows(card, 'In the queue')).toEqual([
      {
        tone: 'idle',
        words: '#14 format() drops milliseconds',
        end: 'Taken',
        pick: { kind: 'group', key: '#14' },
      },
    ]);
  });

  it('every participant has its details; Alpha Ceph’s page, the issues’ the Issues page', () => {
    const names: Exclude<LiveShared, 'hive'>[] = [
      'watch',
      'issues',
      'classifier',
      'alpha',
      'limits',
      'merge-queue',
      'main',
      'forge',
    ];
    for (const name of names) {
      const card = cardAt('hv13b-151724', { kind: 'participant', name });
      expect(card.title, name).not.toBe('');
      expect(card.state?.word, name).not.toBe('');
      expect(labels(card).at(-1), name).toBe('Hand-offs');
    }
    // Its page by the name over it (fix/small-fixes): Alpha Ceph while Hive is on (decision 682).
    const alpha = cardAt('hv13b-151724', { kind: 'participant', name: 'alpha' });
    expect(alpha.title).toBe('Alpha Ceph');
    expect(alpha.jumps).toEqual([{ kind: 'page', label: 'Open Alpha Ceph', href: '/nucleus' }]);
    expect(cardAt('hv13b-151724', { kind: 'participant', name: 'watch' }).jumps).toEqual([
      { kind: 'page', label: 'Open Issues', href: '/issues' },
    ]);
  });
});

describe('a state, said once (V119)', () => {
  /** A participant's state, and what its sections are of but its hand-offs. */
  const head = (name: string, participant: Exclude<LiveShared, 'hive'>) => {
    const card = cardAt(name, { kind: 'participant', name: participant });
    return [card.state?.word, ...labels(card).slice(0, -1)];
  };

  it('over its sections only when none of them says it', () => {
    // One in the queue: its row says so. None: the state alone.
    expect(head('hv13b-151724', 'issues')).toEqual([undefined, 'In the queue']);
    expect(head('hv13b-151520', 'issues')).toEqual(['Empty']);
    // Two requests on GitHub, a row each.
    expect(head('hv12-130240', 'forge')).toEqual([undefined, 'Open requests']);
    expect(head('hv13b-151724', 'forge')).toEqual(['No requests']);
    // Limits: how it is set says the budget, the meters the usage; a pause is a state.
    expect(head('hv13b-151724', 'limits')).toEqual([undefined, 'Set to']);
    expect(head('hv12-130240', 'limits').slice(0, 2)).toEqual(['Paused', 'Usage']);
  });
});

describe('Hive', () => {
  it('what waits for you, what is in flight (HV12, 13:02:40)', () => {
    const card = cardAt('hv12-130240', HIVE_PICK);
    expect(card.title).toBe('Hive');
    // Its sections say it, not its head too (V119).
    expect(card.state).toBeUndefined();
    expect(rows(card, 'Waits for you').map((r) => [r.words, r.pick])).toEqual([
      [
        'Make parse accept whitespace between units, e.g. "1h 30m"',
        { kind: 'group', key: 'fix/1-parse-1h-30m-throws-a' },
      ],
      [
        'Support a days unit ("d", 24 hours) in parse and format',
        { kind: 'group', key: 'feature/2-support-days-d-in-parse' },
      ],
    ]);
    // Their section says that they wait; each says since when (V119).
    expect(rows(card, 'Waits for you').map((r) => [r.end, r.since])).toEqual([
      [undefined, '2026-11-14T13:01:36.995Z'],
      [undefined, '2026-11-14T13:01:41.880Z'],
    ]);
    expect(rows(card, 'In progress').map((r) => [r.tone, r.words, r.end])).toEqual([
      ['info', 'dur CLI: exit with code 1 when any input cannot be parsed', 'Paused'],
    ]);
    expect(labels(card)).not.toContain('Stopped');
  });

  it('in progress and forming apart, as the toolbar counts them (HV13b, 15:17:24; V112e)', () => {
    const card = cardAt('hv13b-151724', HIVE_PICK);
    expect(card.state).toBeUndefined();
    expect(rows(card, 'In progress').map((r) => r.pick)).toEqual([{ kind: 'group', key: I13 }]);
    expect(rows(card, 'Forming').map((r) => [r.words, r.pick])).toEqual([
      ['#14 format() drops milliseconds', { kind: 'group', key: '#14' }],
    ]);
  });

  it('nothing in flight, said once (HV13b, 15:15:20; V112e); how it is set', () => {
    const m = moment('hv13b-151520');
    const card = liveCard({
      ...baseInput(m, Date.parse(m.at)),
      set: { on: true, into: 'main', by: 'queue', budget: 10 },
    });
    expect(card.state).toEqual({ word: 'Nothing in flight', tone: 'idle' });
    expect(card.about).toBeUndefined();
    expect(labels(card)).toEqual(['Set to', 'Hand-offs']);
    expect(facts(card, 'Set to')).toEqual([
      ['Lands in', 'main, by the merge queue'],
      ['Budget', '$10 a workspace'],
    ]);
  });

  it('stopped groups wait for you too (HV4, 08:48:30)', () => {
    const card = cardAt('hv4-084830', HIVE_PICK);
    expect(card.state).toEqual({ word: 'Nothing in flight', tone: 'idle' });
    expect(rows(card, 'Stopped').map((r) => [r.tone, r.words, r.end])).toEqual([
      ['fail', 'HV4: Hive lands through a pull or merge request', undefined],
    ]);
  });
});

describe('Hive off (V112e, decision 1182)', () => {
  it('each group paused at its step, what turning it on does', () => {
    // HV4 at 08:22:51, writing, as Hive off leaves it.
    const m = moment('hv4-082251');
    const workspaces = m.workspaces.workspaces.map((w) =>
      w.hive ? { ...w, hive: { ...w.hive, off: true as const } } : w,
    );
    const off = {
      ...m,
      hive: { ...m.hive, on: false, wires: [] },
      workspaces: { ...m.workspaces, workspaces },
    };
    const card = liveCard(baseInput(off, Date.parse(m.at)));
    expect(card.title).toBe('Hive');
    expect(card.state).toEqual({ word: 'Off', tone: 'idle' });
    expect(card.about).toBe(
      'Each workspace keeps its step, and goes on from it once Hive is on again. ' +
        'A landing already in the merge queue goes on now.',
    );
    expect(rows(card, 'Paused').map((r) => [r.tone, r.words, r.end, r.pick])).toEqual([
      [
        'idle',
        'HV4: Hive lands through a pull or merge request',
        'Writing',
        { kind: 'group', key: HV4 },
      ],
    ]);
    expect(labels(card)).not.toContain('In progress');
  });

  it('Alpha Ceph is Nucleus again: its details and its page by that name', () => {
    const m = moment('hv13b-151724');
    const off = { ...m, hive: { ...m.hive, on: false, wires: [] } };
    const card = liveCard({
      ...baseInput(off, Date.parse(m.at)),
      pick: { kind: 'participant', name: 'alpha' },
    });
    expect(card.title).toBe('Nucleus');
    expect(card.jumps).toEqual([{ kind: 'page', label: 'Open Nucleus', href: '/nucleus' }]);
  });
});

/** The card's input at `now` with nothing picked yet and nothing read. */
function baseInput(m: LiveMoment, now: number) {
  const workspaces = m.workspaces.workspaces;
  const groups = liveGroups(workspaces, m.reviews, m.hive, now);
  const words: Record<string, LiveGroupWords> = {};
  for (const g of groups) {
    const workspace = workspaces.find((w) => w.branch === g.branch);
    const entry = m.hive.queue?.entries.find((e) => e.number === g.issue);
    words[g.key] = groupWords({
      group: g,
      ...(workspace ? { workspace } : {}),
      ...(entry ? { entry } : {}),
      merges: m.merges,
      now,
    });
  }
  return {
    pick: HIVE_PICK,
    groups,
    groupWords: words,
    participants: liveParticipants({
      workspaces,
      hive: m.hive,
      merges: m.merges,
      nucleus: null,
      inFlight: hiveFigures(workspaces, null, now).inFlight.count,
      now,
    }),
    workspaces,
    hive: m.hive,
    merges: m.merges,
    wires: liveWiresAt(m.hive.wires.map(wireSaid), now),
    now,
  };
}
