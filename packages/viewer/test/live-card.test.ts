import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { IssueRecord, LiveShared, WorkspaceSummary } from '@symbiote/core';
import { moment, type LiveMoment } from '../e2e/live-data.js';
import { liveWiresAt } from '../src/live/live-age.js';
import { liveCard, liveCardReads, type LiveCard, type LiveSaid } from '../src/live/live-card.js';
import { liveGroups } from '../src/live/live-groups.js';
import { HIVE_PICK, type LivePick } from '../src/live/hive-live-spec.js';
import { groupWords, liveParticipants, type LiveGroupWords } from '../src/live/live-words.js';
import { detailAt, logAt, toolsAt, type LiveRun } from './live-records.js';

// Live's details card (V112d, decision 1174): what a picked group, station, participant or Hive
// said last, from the parts and, for a group, its records — the writer's calls from its activity,
// the reviewer's lines from its review's log, the rounds and the spend from Hive's detail — read
// at V112c's real moments (`e2e/live-data.ts`; the records in `fixtures/live/records/`).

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
const said = (card: LiveCard, label: string | RegExp): LiveSaid[] => {
  const found = section(card, label);
  if (found.kind !== 'said') throw new Error(`${found.label} is ${found.kind}`);
  return found.lines;
};

describe('a group', () => {
  it('reviewing: its head, its jumps, the reviewer’s lines from its log (HV13b, 15:17:24)', () => {
    const card = cardAt('hv13b-151724', { kind: 'group', key: I13 });
    expect(card.head).toEqual({ word: 'Reviewing', tone: 'run', more: 'round 1 of 3' });
    expect(card.title).toBe(
      'Make clock() throw a RangeError for negative or non-finite spans, as format() does',
    );
    expect(card.branch).toBe(I13);
    expect(card.facts).toEqual(['from main', 'started 15:16', 'Claude Code · Haiku · low']);
    expect(card.jumps).toEqual([
      {
        kind: 'terminal',
        label: 'Terminal',
        href: '/?branch=fix%2F13-clock-of-a-negative-span&terminal&from=live',
      },
      {
        kind: 'run',
        label: 'Run tab',
        href: '/?branch=fix%2F13-clock-of-a-negative-span&run&from=live',
      },
      { kind: 'issue', label: 'Issue #13', href: '/issues?number=13' },
      { kind: 'forge', label: 'Issue on GitHub', href: `${LOC}/issues/13`, external: true },
    ]);
    const now = section(card, 'Now · the reviewer');
    expect(now).toMatchObject({ kind: 'said', since: '2026-11-15T15:17:14.002Z' });
    expect(said(card, 'Now · the reviewer')).toEqual([
      {
        at: '15:17:16',
        tool: 'Bash',
        words:
          'cat src/index.js; ls; cat package.json; cat CLAUDE.md AGENTS.md 2>/dev/null | head -50; npm test 2>&1 | tail -15',
        end: { words: '90 lines', tone: 'idle' },
      },
      {
        at: '15:17:19',
        tool: 'Bash',
        words: 'cat bin/dur.js; ls symbiote test; git diff 58ec595..97ea058 --stat',
        end: { words: '24 lines', tone: 'idle' },
      },
      {
        at: '15:17:22',
        tool: 'Bash',
        words: "node -e '",
        end: { words: '13 lines', tone: 'idle' },
      },
    ]);
    // The loop: a row a station, the one shown marked.
    const loop = section(card, 'The loop');
    expect(loop.kind === 'loop' && loop.rows.map((r) => [r.station, r.state, r.shown])).toEqual([
      ['write', 'done', false],
      ['check', 'done', false],
      ['review', 'now', true],
      ['land', 'todo', false],
    ]);
    const rounds = section(card, 'Rounds');
    expect(rounds.kind === 'rows' && rounds.rows).toEqual([
      { tone: 'run', words: 'Round 1: reviewing' },
    ]);
  });

  it('its writer picked: the last five calls from its activity, its words or its command, how each ended', () => {
    const card = cardAt('hv13b-151724', { kind: 'group', key: I13, station: 'write' });
    expect(said(card, 'Last · the writer')).toEqual([
      {
        at: '15:16:55',
        tool: 'Edit',
        words: 'test/durations.test.js',
        end: { words: '+13', tone: 'idle' },
      },
      {
        at: '15:16:56',
        tool: 'Bash',
        words: 'Run tests to confirm new clock tests fail',
        end: { words: '397 ms', tone: 'idle' },
      },
      {
        at: '15:17:00',
        tool: 'Edit',
        words: 'src/index.js',
        end: { words: '+6 −1', tone: 'idle' },
      },
      { at: '15:17:00', tool: 'Edit', words: 'src/index.js', end: { words: '+1', tone: 'idle' } },
      {
        at: '15:17:03',
        tool: 'Bash',
        words: 'Run full tests, then commit the fix',
        end: { words: '14 passed', tone: 'ok' },
      },
    ]);
  });

  it('a command without words is its command, its first line; a failure says its exit (HV12, 13:11:45)', () => {
    const card = cardAt('hv12-131145', {
      kind: 'group',
      key: 'fix/1-parse-1h-30m-throws-a-2',
      station: 'write',
    });
    const lines = said(card, /· the writer$/);
    expect(lines.map((l) => [l.tool, l.words, l.end])).toEqual([
      [
        'Bash',
        'cat src/index.js; ls test; cat package.json; cat /tmp/hv12-real/loc/symbiote/AGENTS.md; ls CLAUDE.md AGENTS.md 2>&1',
        { words: 'exit 2', tone: 'fail' },
      ],
      [
        'Bash',
        'cat test/durations.test.js; grep -n parse bin/dur.js test/cli.test.js',
        { words: '217 ms', tone: 'idle' },
      ],
      ['Bash', "python3 - <<'E' …", { words: '10 passed', tone: 'ok' }],
    ]);
  });

  it('a long command is cut to a line’s room, 140 characters (HV4, 08:22:51)', () => {
    const card = cardAt('hv4-082251', { kind: 'group', key: HV4, station: 'write' });
    const lines = said(card, /· the writer$/);
    const long = lines.find((l) => l.words.startsWith('until grep -q'));
    expect(long?.words).toHaveLength(140);
    expect(long?.words.endsWith('…')).toBe(true);
    expect(lines.every((l) => l.words.length <= 140)).toBe(true);
  });

  it('a call not ended while its writer works is running', () => {
    const m = moment('hv13b-151724');
    // 0.1 s after its Bash started (15:16:56.911), before its end (397 ms later).
    const at = '2026-11-15T15:16:57.011Z';
    const tools = toolsAt('hv13b', I13, at)!;
    const card = liveCard({
      ...baseInput(m, Date.parse(at)),
      pick: { kind: 'group', key: I13, station: 'write' },
      workspaces: [
        { ...workspaceOf(m, I13), agent: { ...workspaceOf(m, I13).agent, state: 'working' } },
      ],
      tools,
    });
    expect(said(card, /· the writer$/).at(-1)).toEqual({
      at: '15:16:56',
      tool: 'Bash',
      words: 'Run tests to confirm new clock tests fail',
      end: { words: 'running', tone: 'run' },
    });
  });

  it('its check picked: each command, passed or failed, and its time', () => {
    const card = cardAt('hv13b-151724', { kind: 'group', key: I13, station: 'check' });
    const check = section(card, 'Last · the check');
    expect(check).toMatchObject({ kind: 'said', end: 'on 97ea058' });
    expect(said(card, 'Last · the check')).toEqual([
      // The command's own time (155 ms); the check's, 156, is the canvas's.
      { mark: 'passed', words: 'npm test', end: { words: '0.15 s', tone: 'ok' } },
    ]);
  });

  it('landed: the landing’s lines, its rounds and its spend (HV13b, 15:17:37)', () => {
    const card = cardAt('hv13b-151737', { kind: 'group', key: I13 });
    expect(card.head.tone).toBe('ok');
    expect(said(card, /· the landing$/)).toEqual([
      { at: '15:17:30', words: 'Queued to land in main' },
      { at: '15:17:35', words: 'Landed in main · pushed' },
    ]);
    const rounds = section(card, 'Rounds');
    expect(rounds.kind === 'rows' && rounds.rows).toEqual([
      { tone: 'ok', words: 'Round 1: Approved', end: '14 s · $0.16' },
    ]);
    const spend = section(card, 'Spend');
    expect(spend).toMatchObject({
      kind: 'facts',
      end: '$0.17',
      words: 'Spent $0.17: the writer $0.01, 1 review $0.16',
    });
  });

  it('a conflict sent back: the landing says what conflicts (HV12, 13:11:45)', () => {
    const card = cardAt('hv12-131145', {
      kind: 'group',
      key: 'fix/1-parse-1h-30m-throws-a-2',
      station: 'land',
    });
    expect(said(card, /· the landing$/)).toEqual([
      { at: '13:11:41', words: 'Queued to land in main' },
      {
        at: '13:11:43',
        words: 'Conflicts with main: src/index.js, test/durations.test.js',
        end: { words: 'conflict', tone: 'fail' },
      },
    ]);
  });

  it('waiting for your merge: the request acts, its lines and its jump (HV12, 13:02:40)', () => {
    const card = cardAt('hv12-130240', { kind: 'group', key: 'fix/1-parse-1h-30m-throws-a' });
    expect(card.head.tone).toBe('you');
    expect(said(card, 'Now · the request')).toEqual([
      { at: '13:01:36', words: 'Opened pull request #9' },
      {
        at: '13:01:36',
        words: 'Open: waiting for your merge',
        end: { words: 'read', tone: 'you' },
      },
      { words: 'Symbiote’s review: not posted yet' },
    ]);
    expect(card.jumps.at(-1)).toEqual({
      kind: 'request',
      label: 'Pull request #9',
      href: `${LOC}/pull/9`,
      external: true,
    });
  });

  it('stopped after three rounds: each round’s verdict, the reviewer’s last lines and its summary (HV4, 08:48:30)', () => {
    const card = cardAt('hv4-084830', { kind: 'group', key: HV4, station: 'review' });
    expect(card.head).toMatchObject({ tone: 'fail' });
    const rounds = section(card, 'Rounds');
    expect(rounds.kind === 'rows' && rounds.rows).toEqual([
      { tone: 'fail', words: 'Round 1: 2 defects proven', end: '8 min 25 s · $3.07' },
      { tone: 'fail', words: 'Round 2: 1 defect proven', end: '3 min 39 s · $1.35' },
      { tone: 'fail', words: 'Round 3: 1 defect proven', end: '3 min 46 s · $1.53' },
    ]);
    const review = section(card, 'Last · the reviewer');
    expect(review).toMatchObject({ kind: 'said', end: 'Round 3: 1 defect proven' });
    expect(review.kind === 'said' && review.lead).toMatch(/^The round-2 defect is fixed\./);
    expect(said(card, 'Last · the reviewer').map((l) => [l.at, l.tool, l.words, l.end])).toEqual([
      [
        '08:47:56',
        'Bash',
        'timeout 500 npx tsc -p tsconfig.json 2>&1 | tail -10; echo exit ${PIPESTATUS[0]}',
        { words: '1 line', tone: 'idle' },
      ],
      [
        '08:48:00',
        'Bash',
        'timeout 600 npx vitest run packages/cli/test/hive-request-checkout.test.ts 2>&1 | grep -E "FAIL|AssertionError|Tests "',
        { words: '5 lines', tone: 'idle' },
      ],
      ['08:48:14', undefined, 'Writing its answer', { words: '1 line', tone: 'idle' }],
      ['08:48:15', 'Install', 'pnpm install --frozen-lockfile', { words: '184 ms', tone: 'ok' }],
      [
        '08:48:15',
        'Rerun',
        // The test's name: the last part of its path through the suites.
        expect.stringMatching(/^merged on the forge, your uncommitted file in main's way/),
        { words: 'fails', tone: 'fail' },
      ],
    ]);
    const spend = section(card, 'Spend');
    expect(spend).toMatchObject({
      words: 'Spent $5.94: the writer’s cost not read, 3 reviews $5.94',
    });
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
    expect(said(card, /· the reviewer$/).at(-1)).toEqual({
      at: '08:14:52',
      words:
        "Reading the runner's landing code next, then I'll write tests against the fake forge.",
      quote: true,
    });
  });

  it('reads only what the card shows: the activity for the writer, the log for the reviewer', () => {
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
  it('its place in the issue queue, the classifier, its issue (HV13b’s #14, 15:17:24)', () => {
    const card = cardAt('hv13b-151724', { kind: 'group', key: '#14' });
    expect(card.head).toEqual({
      word: 'Waits for a place',
      tone: 'idle',
      more: '1st in the issue queue',
    });
    expect(card.title).toBe('#14 format() drops milliseconds');
    expect(card.facts).toEqual(['labelled 15:16 by attomius321']);
    expect(card.jumps).toEqual([{ kind: 'issue', label: 'Issue #14', href: '/issues?number=14' }]);
    const place = section(card, 'Its place');
    expect(place.kind === 'rows' && place.rows).toEqual([
      { tone: 'idle', words: 'waits: 1 at once, #13 is open' },
    ]);
    const classifier = section(card, 'The classifier');
    expect(classifier.kind === 'facts' && classifier.facts).toEqual([
      { name: 'Runs', value: '1' },
      { name: 'Cost', value: '$0.03' },
    ]);
    expect(said(card, 'What was said').some((l) => l.words.includes('#14'))).toBe(true);
  });
});

describe('a forming group, its classification read (V112e, decision 1184)', () => {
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

  it('the classifier’s decision, the writer it chose and its reasons; the brief it starts with', () => {
    const read = card(record);
    const classifier = section(read, 'The classifier');
    expect(classifier.end).toBe('8.1 s · $0.03');
    expect(classifier.kind === 'facts' && classifier.facts).toEqual([
      { name: 'Decision', value: 'Take: a fix' },
      { name: 'Writer', value: 'Sonnet · medium' },
    ]);
    expect(classifier.kind === 'facts' && classifier.words).toBe(record.answer!.reasons.join(' '));
    const brief = section(read, 'The brief it starts with');
    expect(brief.end).toBe('in place of the issue’s text');
    expect(brief.kind === 'text' && brief.text).toBe(record.brief);
    expect(read.jumps).toEqual([
      { kind: 'issue', label: 'Issue #14', href: '/issues?number=14' },
      { kind: 'forge', label: 'Issue on GitHub', href: record.url, external: true },
    ]);
  });

  it('until it is read, the classifier’s runs and cost from the queue', () => {
    const unread = card(null);
    const classifier = section(unread, 'The classifier');
    expect(classifier.kind === 'facts' && classifier.facts).toEqual([
      { name: 'Runs', value: '1' },
      { name: 'Cost', value: '$0.03' },
    ]);
    expect(unread.sections.some((s) => s.label === 'The brief it starts with')).toBe(false);
  });
});

describe('a participant', () => {
  it('Limits paused: the week’s usage against the threshold, what it said, its settings (HV12, 13:02:40)', () => {
    const card = cardAt('hv12-130240', { kind: 'participant', name: 'limits' });
    expect(card.head).toMatchObject({ word: 'Paused', tone: 'info' });
    expect(card.title).toBe('Limits');
    const usage = section(card, 'Usage');
    expect(usage.kind === 'meters' && usage.meters).toEqual([
      { name: 'The week', percent: 39, value: '39 %', tone: 'info', mark: 30 },
    ]);
    expect(card.jumps).toEqual([
      { kind: 'page', label: 'Hive mode settings', href: '/settings?prompt=hive-mode' },
    ]);
    const lines = said(card, 'What it said last');
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((l) => l.ends?.includes('Limits'))).toBe(true);
  });

  it('Limits paused: what it holds, each picking its group (V112e, decision 1184)', () => {
    const card = cardAt('hv12-130240', { kind: 'participant', name: 'limits' });
    const held = section(card, 'Held');
    expect(held.end).toBe('until usage allows');
    expect(held.kind === 'rows' && held.rows.map((r) => [r.tone, r.words, r.pick])).toEqual([
      [
        'info',
        'dur CLI: exit with code 1 when any input cannot be parsed · its writer’s start',
        { kind: 'group', key: 'fix/8-dur-exits-0-when-an' },
      ],
    ]);
    expect(
      cardAt('hv13b-151724', { kind: 'participant', name: 'limits' }).sections.some(
        (s) => s.label === 'Held',
      ),
    ).toBe(false);
  });

  it('the merge queue after a conflict: what it told Hive (HV12, 13:11:45)', () => {
    const card = cardAt('hv12-131145', { kind: 'participant', name: 'merge-queue' });
    const lines = said(card, 'What it said last');
    expect(lines.some((l) => /conflict/i.test(l.words) && l.ends === 'Merge queue → Hive')).toBe(
      true,
    );
  });

  it('every participant has a card; Alpha Ceph’s jump is its page, the issues’ the Issues page', () => {
    const names: LiveShared[] = [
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
      const card = cardAt('hv13b-151724', {
        kind: 'participant',
        name: name as Exclude<LiveShared, 'hive'>,
      });
      expect(card.title).not.toBe('');
    }
    // Its page by the name over it (fix/small-fixes): Alpha Ceph while Hive is on (decision 682).
    const alpha = cardAt('hv13b-151724', { kind: 'participant', name: 'alpha' });
    expect(alpha.title).toBe('Alpha Ceph');
    expect(alpha.jumps).toEqual([{ kind: 'page', label: 'Alpha Ceph', href: '/nucleus' }]);
    expect(cardAt('hv13b-151724', { kind: 'participant', name: 'watch' }).jumps).toEqual([
      { kind: 'page', label: 'Issues', href: '/issues' },
    ]);
  });
});

describe('Hive', () => {
  it('what waits for you, what is in flight, what Hive said (HV12, 13:02:40)', () => {
    const card = cardAt('hv12-130240', HIVE_PICK);
    expect(card.head).toEqual({ word: 'Hive', tone: 'hive', more: 'on' });
    expect(card.title).toBe('2 wait for you');
    const yours = section(card, 'Your turn');
    expect(yours.kind === 'rows' && yours.rows.map((r) => [r.words, r.pick])).toEqual([
      [
        'Make parse accept whitespace between units, e.g. "1h 30m"',
        { kind: 'group', key: 'fix/1-parse-1h-30m-throws-a' },
      ],
      [
        'Support a days unit ("d", 24 hours) in parse and format',
        { kind: 'group', key: 'feature/2-support-days-d-in-parse' },
      ],
    ]);
    const flight = section(card, 'In flight');
    expect(flight.kind === 'rows' && flight.rows.map((r) => [r.tone, r.words])).toEqual([
      ['info', 'dur CLI: exit with code 1 when any input cannot be parsed'],
    ]);
    expect(card.sections.some((s) => s.label === 'Stopped')).toBe(false);
  });

  it('in flight and forming apart, as the head counts them (HV13b, 15:17:24; V112e)', () => {
    const card = cardAt('hv13b-151724', HIVE_PICK);
    expect(card.title).toBe('1 in flight');
    const flight = section(card, 'In flight');
    expect(flight.kind === 'rows' && flight.rows.map((r) => r.pick)).toEqual([
      { kind: 'group', key: I13 },
    ]);
    const forming = section(card, 'Forming');
    expect(forming.kind === 'rows' && forming.rows.map((r) => [r.words, r.pick])).toEqual([
      ['#14 format() drops milliseconds', { kind: 'group', key: '#14' }],
    ]);
  });

  it('nothing in flight, said once (HV13b, 15:15:20; V112e)', () => {
    const card = cardAt('hv13b-151520', HIVE_PICK);
    expect(card.title).toBe('Nothing in flight');
    expect(card.facts).toEqual([]);
  });

  it('stopped groups, and nothing in flight (HV4, 08:48:30)', () => {
    const card = cardAt('hv4-084830', HIVE_PICK);
    expect(card.title).toBe('Nothing in flight');
    const stopped = section(card, 'Stopped');
    expect(stopped.kind === 'rows' && stopped.rows.map((r) => [r.tone, r.words])).toEqual([
      ['fail', 'HV4: Hive lands through a pull or merge request'],
    ]);
  });
});

describe('Hive off (V112e, decision 1182)', () => {
  it('Hive is off: each group paused at its step, what turning it on does', () => {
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
    expect(card.head).toEqual({ word: 'Hive', tone: 'idle', more: 'off' });
    expect(card.title).toBe('Hive is off');
    expect(card.facts).toEqual([
      'Each group keeps its step: Turn on Hive goes on from it. A landing already in the merge queue goes on.',
    ]);
    const paused = section(card, 'Paused by Hive off');
    expect(
      paused.kind === 'rows' && paused.rows.map((r) => [r.tone, r.words, r.end, r.pick]),
    ).toEqual([
      [
        'idle',
        'HV4: Hive lands through a pull or merge request',
        'writing',
        { kind: 'group', key: HV4 },
      ],
    ]);
    expect(card.sections.some((s) => s.label === 'In flight')).toBe(false);
  });

  it('Alpha Ceph is Nucleus again: its card and its page by that name', () => {
    const m = moment('hv13b-151724');
    const off = { ...m, hive: { ...m.hive, on: false, wires: [] } };
    const card = liveCard({
      ...baseInput(off, Date.parse(m.at)),
      pick: { kind: 'participant', name: 'alpha' },
    });
    expect(card.title).toBe('Nucleus');
    expect(card.jumps).toEqual([{ kind: 'page', label: 'Nucleus', href: '/nucleus' }]);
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
      groups,
      now,
    }),
    workspaces,
    hive: m.hive,
    merges: m.merges,
    wires: liveWiresAt(m.hive.wires, now),
    now,
  };
}
