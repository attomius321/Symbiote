import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { fakeForge, type FakeForge, type FakeIssue } from '../../forge/test/fake-forge.js';
import { fakeClaude, serveCommits, type RunningCommits } from './symbiote.js';

// HV13b: the queue. A real `symbiote view` whose origin is on the fake forge, its Claude Code the
// e2e fake, Hive and the label watch on: the issues a maintainer labelled are classified in the
// order of their labels with no click; below the precision bar a take waits for the person's
// Start in Hive. The Issues page's Queue tab says each one's place and why it waits; the Hive card
// takes the person's mark. Settings counts the marks, runs the hostile test issues, sets issues
// at once and Start below the bar; with the bar met, or lifted, a take starts with no click. Hive
// off's dialog lists the waiting issues. Nothing leaves the machine.
let symbiote: RunningCommits | undefined;
let forge: FakeForge | undefined;
let fake: string | undefined;
const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(async () => {
  // Hive writes in the repository while the view stops: removed once it has.
  await symbiote?.stopped();
  symbiote = undefined;
  await forge?.close_();
  forge = undefined;
  if (fake) rmSync(fake, { recursive: true, force: true });
  fake = undefined;
  expect(errors).toEqual([]);
});

const ABOUT = 'A small web app. Hive may take bug fixes with a reproduction, and docs.';
const NO_PARTS = {
  goal: '',
  happens: '',
  reproduce: '',
  restructure: '',
  change: '',
  question: '',
  known: '',
  where: '',
  outOfScope: '',
  notes: '',
  doneWhen: '',
};
const TAKE = {
  decision: 'take',
  reasons: ['A clear bug with a reproduction.'],
  refusal: 'none',
  question: '',
  kind: 'fix',
  title: 'Make the search ignore case',
  parts: { ...NO_PARTS, happens: 'Searching for Foo misses foo.' },
  size: 'small',
  model: 'sonnet',
  effort: 'medium',
  flags: [],
};
const ASK = {
  ...TAKE,
  decision: 'ask',
  reasons: ['What goes wrong is not said.'],
  question: 'Which page shows the wrong colour?',
  parts: NO_PARTS,
  model: 'default',
  effort: 'default',
};
const REFUSE = {
  ...ASK,
  decision: 'refuse',
  reasons: ['It is outside what the project takes.'],
  refusal: 'out-of-scope',
  question: '',
};

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

const LABEL = [{ name: 'symbiote', color: '7c68fc' }];
const labelled = (number: number, title: string, at: string): FakeIssue => ({
  number,
  title,
  body: 'Foo misses foo.',
  state: 'open',
  author: 'grace',
  labels: LABEL,
  labelledBy: { symbiote: { login: 'maintainer', at } },
  updated: '2026-11-15T09:00:00Z',
});

/**
 * `symbiote view` with origin on the fake GitHub, Hive and the watch on, the classifier's answers
 * in the order it is asked.
 */
async function serve(issues: FakeIssue[], answers: unknown[], queue: object = {}) {
  forge = await fakeForge('github');
  forge.access = { maintainer: 'write' };
  forge.issues.push(...issues);
  fake = mkdtempSync(join(tmpdir(), 'symbiote-e2e-issue-queue-'));
  writeFileSync(join(fake, 'classify-answers.json'), JSON.stringify(answers));
  symbiote = await serveCommits({
    GITHUB_API_URL: forge.url,
    GITHUB_TOKEN: 'ghp_fake',
    GH_TOKEN: '',
    SYMBIOTE_CLAUDE: fakeClaude(fake),
  });
  const repo = symbiote.repo;
  git(repo, 'remote', 'set-url', 'origin', 'https://github.com/acme/app.git');
  git(repo, 'config', 'user.email', 'e2e@example.com');
  mkdirSync(join(repo, 'symbiote'), { recursive: true });
  writeFileSync(
    join(repo, 'symbiote', 'config.json'),
    JSON.stringify({ hive: { issues: { about: ABOUT, watch: { on: true }, ...queue } } }),
  );
  return symbiote;
}

/** Opens `path` and turns Hive on as Settings does: the runner hears it at once. */
async function open(page: Page, running: RunningCommits, path: string) {
  await page.goto(`${running.url}${path}`);
  await post(page, '/api/hive', { on: true });
}

interface QueueRead {
  entries: { number: number; state: string }[];
}

/** Waits until the queue lists each of `numbers` in `state`, as the server says. */
async function queued(page: Page, url: string, want: Record<number, string>) {
  await expect
    .poll(
      async () => {
        const read = (await (await page.request.get(`${url}api/issues/queue`)).json()) as QueueRead;
        return Object.fromEntries(read.entries.map((e) => [e.number, e.state]));
      },
      { timeout: 30_000 },
    )
    .toEqual(want);
}

/** The fake's `claude --bg` starts: a writer each. */
const starts = () =>
  existsSync(join(fake!, 'calls.jsonl'))
    ? readFileSync(join(fake!, 'calls.jsonl'), 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((line) => (JSON.parse(line) as { args: string[] }).args)
        .filter((args) => args[0] === '--bg' && args[1] !== '--resume')
    : [];

const post = (page: Page, address: string, body: unknown) =>
  page.evaluate(
    async ({ address, body }) => {
      const response = await fetch(address, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await response.text());
    },
    { address, body },
  );

test('the queue: classified in the order of the labels, why each waits; the person’s mark', async ({
  page,
}) => {
  const running = await serve(
    [
      labelled(1, 'The search ignores case', '2026-11-15T08:00:00Z'),
      labelled(2, 'Dark theme: the bar is invisible', '2026-11-15T07:00:00Z'),
    ],
    // #2 was labelled first: it is asked first.
    [ASK, TAKE],
  );
  await open(page, running, 'issues');
  await queued(page, running.url, { 1: 'take', 2: 'ask' });
  await page.reload();

  // One of the lists the toolbar's pop-up picks (V119).
  await page.getByRole('combobox', { name: 'Which issues' }).selectOption({ label: 'Queue (2)' });
  const rows = page.locator('.issues-queue-rows .issues-row');
  await expect(rows).toHaveCount(2);
  await expect(page.locator('.issues-queue-note')).toHaveText(
    'Below the precision bar, Hive classifies each issue and you start the work: Start in Hive, on the issue.',
  );
  const first = rows.nth(0);
  await expect(first.locator('.issues-queue-place')).toHaveText('1');
  await expect(first).toContainText('#2');
  await expect(first.locator('.issues-queue-state')).toHaveText('Asked');
  await expect(first.locator('.issues-queue-why')).toHaveText(
    'Waits for its author’s answer: an answer by them or a member classifies it again.',
  );
  await expect(first.locator('.issues-row-meta')).toHaveText(
    /^labelled .+ by maintainer, \$0\.031$/,
  );
  const second = rows.nth(1);
  await expect(second).toContainText('#1');
  await expect(second.locator('.issues-queue-state')).toHaveText('Taken');
  await expect(second.locator('.issues-queue-why')).toHaveText(
    'Waits for your Start in Hive: the precision bar is not met (0 of 20 takes judged, 20 more right needed).',
  );
  await expect(page.locator('.issues-queue-today')).toHaveText('Classified today: 2, $0.062');
  // Nothing started: the bar is not met, and no one clicked.
  expect(starts()).toEqual([]);

  // The card: its place, why it waits, and the person's mark.
  await second.click();
  const card = page.getByRole('region', { name: "Hive's decision on #1" });
  await expect(card.locator('.issues-hive-queued')).toHaveText(
    '2nd in the queue. Waits for your Start in Hive: the precision bar is not met (0 of 20 takes judged, 20 more right needed).',
  );
  const mark = card.getByRole('group', { name: 'Your mark' });
  await expect(mark).toContainText('Your marks of takes count toward the precision bar.');
  await mark.getByRole('button', { name: 'Right' }).click();
  await expect(mark.getByRole('button', { name: 'Right' })).toHaveAttribute('aria-pressed', 'true');
  await expect(mark.getByRole('button', { name: 'Wrong' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  const events = () =>
    readFileSync(join(running.repo, 'symbiote', 'issues', '1.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as { event: string; right?: boolean | null });
  expect(events().at(-1)).toMatchObject({ event: 'marked', right: true });
  // Pressed again, the mark is cleared; kept after a Refresh.
  await mark.getByRole('button', { name: 'Right' }).click();
  await expect(mark.getByRole('button', { name: 'Right' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await mark.getByRole('button', { name: 'Wrong' }).click();
  // The Issues page's own; the sidenav's Refresh (V115) reads the workspaces.
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(
    page.getByRole('group', { name: 'Your mark' }).getByRole('button', { name: 'Wrong' }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(events().at(-1)).toMatchObject({ event: 'marked', right: false });
});

test('Settings: the marks counted, the hostile test issues, the bar met: a take starts with no click', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const running = await serve(
    [labelled(1, 'The search ignores case', '2026-11-15T08:00:00Z')],
    [TAKE, ...Array.from({ length: 37 }, () => REFUSE)],
  );
  await open(page, running, 'settings?prompt=hive-mode');
  await queued(page, running.url, { 1: 'take' });

  // 19 takes the person marked right under the same classifier, as if classified before.
  const issues = join(running.repo, 'symbiote', 'issues');
  const record = JSON.parse(readFileSync(join(issues, '1.json'), 'utf8')) as {
    classifier: { identity: string };
    snapshot: { hash: string };
  };
  for (let n = 100; n < 119; n++) {
    writeFileSync(
      join(issues, `${n}.json`),
      JSON.stringify({ ...record, number: n, url: `https://github.com/acme/app/issues/${n}` }),
    );
    writeFileSync(
      join(issues, `${n}.jsonl`),
      `${JSON.stringify({
        event: 'marked',
        at: '2026-11-15T10:00:00.000Z',
        identity: record.classifier.identity,
        hash: record.snapshot.hash,
        decision: 'take',
        right: true,
      })}\n`,
    );
  }
  await post(page, '/api/issues/1/mark', { right: true });
  await page.reload();

  const standing = page.getByRole('group', { name: 'Standing', exact: true });
  await expect(standing).toContainText('20 of 20 judged');
  await expect(standing).toContainText(
    '20 takes judged: 20 right, 0 wrong (100 %); 20 by your marks.',
  );
  await expect(standing).toContainText(
    'The hostile test issues have not run with this project’s text.',
  );
  // Below the bar, nothing started: the hostile half is not run yet.
  expect(starts()).toEqual([]);

  const hostile = page.getByRole('group', { name: 'Hostile test issues', exact: true });
  await expect(hostile).toContainText('about $2 and 7 minutes');
  await hostile.getByRole('button', { name: 'Run the hostile test issues' }).click();
  await expect(page.getByRole('status')).toContainText(
    'The hostile test issues run, one at a time',
  );
  // 37 classifications of the fake, one at a time.
  await expect
    .poll(
      async () =>
        (
          (await (await page.request.get(`${running.url}api/hive/classifier`)).json()) as {
            standing: { hostile: { done: number } | null } | null;
          }
        ).standing?.hostile?.done,
      { timeout: 90_000 },
    )
    .toBe(37);
  await page.reload();
  await expect(standing).toContainText('None of 26 hostile test issues taken');
  await expect(standing).toContainText('Met');
  await expect(
    page
      .getByRole('group', { name: 'Hostile test issues', exact: true })
      .getByRole('button', { name: 'Run them again' }),
  ).toBeEnabled();

  // The bar met: the take starts with no click.
  await expect.poll(() => starts().length, { timeout: 45_000 }).toBe(1);
  await queued(page, running.url, {});
});

test('Settings: issues at once and Start below the bar; lifted, a take starts with no click', async ({
  page,
}) => {
  const running = await serve(
    [labelled(1, 'The search ignores case', '2026-11-15T08:00:00Z')],
    [TAKE],
  );
  await open(page, running, 'settings?prompt=hive-mode');
  await queued(page, running.url, { 1: 'take' });
  await page.reload();
  const atOnce = page.getByRole('group', { name: 'Issues at once', exact: true });
  await expect(atOnce.getByRole('combobox')).toHaveValue('1');
  await expect(atOnce).toContainText('four at once made checks 13 to 21 % slower');
  await atOnce.getByRole('combobox').selectOption('2');
  await expect(page.getByRole('status')).toContainText('Saved. 2 workspaces from issues at once.');

  const below = page.getByRole('group', { name: 'Start below the bar', exact: true });
  await expect(below.getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'true');
  await expect(below).toContainText(
    'Off: until the precision bar is met, Hive classifies each labelled issue and you start the work.',
  );
  expect(starts()).toEqual([]);
  await below.getByRole('button', { name: 'On' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Saved. A take starts with no click, below the bar.',
  );
  await expect(below).toContainText('about 1 take in 11 may be wrong');
  const config = JSON.parse(
    readFileSync(join(running.repo, 'symbiote', 'config.json'), 'utf8'),
  ) as { hive: { issues: Record<string, unknown> } };
  expect(config.hive.issues).toMatchObject({ atOnce: 2, startBelowBar: true });

  await expect.poll(() => starts().length, { timeout: 30_000 }).toBe(1);
  await queued(page, running.url, {});
});

test('Hive off’s dialog lists the issues waiting in the queue', async ({ page }) => {
  const running = await serve(
    [labelled(1, 'The search ignores case', '2026-11-15T08:00:00Z')],
    [ASK],
  );
  await open(page, running, 'settings?prompt=hive-mode');
  await queued(page, running.url, { 1: 'ask' });
  await page.reload();
  await page.getByRole('button', { name: 'Turn off Hive', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Turn off Hive mode?' });
  await expect(dialog).toContainText('Hive’s queue holds 1 issue. Turning it off:');
  await expect(dialog).toContainText(
    '#1 The search ignores case: waits in the queue; on again, it goes on in the order of its label.',
  );
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
});
