import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// A workspace's Thread tab (V18c; its Activity since V111, decisions 1131–1137): every message open
// as Markdown, whoever sent it; the work between two messages folded to a line that opens to its
// phases (V73), each opening to its events and each event to what was recorded of it; a background
// task's end in its phase, in words; the raw stream; what runs now. Driven through the fake Claude
// Code's hooks, which run Symbiote's own hook as the real one does.
let symbiote: RunningWorkspaces;
const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  symbiote.stop();
  expect(errors).toEqual([]);
});

const POLL = { timeout: 12_000 };
const BRANCH = 'feature/add-a-half-function';

const startHalf = async (page: Page) => {
  symbiote = await serveWorkspaces();
  await page.goto(symbiote.url);
  await page.getByRole('link', { name: 'Start a workspace' }).click();
  const start = page.getByRole('region', { name: 'Start a workspace' });
  await start.getByRole('textbox', { name: 'Title' }).fill('Add a half function');
  await start.getByRole('textbox', { name: 'Goal' }).fill('Add a half function');
  await start.getByRole('textbox', { name: 'Goal' }).press('Control+Enter');
  await expect(start).toBeHidden();
};

/** A tool's hook: its start (`PreToolUse`), its end (`PostToolUse`), or its failure. */
const tool = (
  event: 'PreToolUse' | 'PostToolUse' | 'PostToolUseFailure',
  id: string,
  name: string,
  input: Record<string, unknown>,
  rest: Record<string, unknown> = {},
) =>
  symbiote.hook(BRANCH, {
    hook_event_name: event,
    tool_name: name,
    tool_input: input,
    tool_use_id: id,
    ...rest,
  });

/** The Thread tab, by the Activity tab's old address: it opens Thread (decision 1132). */
const openThread = async (page: Page) => {
  await page.goto(`${symbiote.url}?branch=${encodeURIComponent(BRANCH)}&activity`);
  await expect(page.getByRole('tab', { name: 'Thread' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'Activity' })).toHaveCount(0);
  return page.getByRole('list', { name: 'Thread' });
};

/** The fold of work before a row, opened when asked: its phases on the rail under its line. */
const foldOf = (page: Page) => page.locator('.spine-fold').filter({ has: page.locator('button') });
const openFold = async (page: Page, n = 0) => {
  const fold = foldOf(page).nth(n);
  await fold.getByRole('button').click();
  await expect(fold.getByRole('button')).toHaveAttribute('aria-expanded', 'true');
  return fold;
};

/** A message on the spine, by its sender. */
const messageOf = (page: Page, sender: string) =>
  page.locator('.spine-message', {
    has: page.locator('.spine-sender').getByText(sender, { exact: true }),
  });

/** A group's line in the timeline, by its title. */
const groupOf = (page: Page, title: string | RegExp) =>
  page.locator('.activity-group', {
    has: page.locator('.activity-title').getByText(title, { exact: typeof title === 'string' }),
  });

test('phases from what the agent did; a phase opens to its events, an event to its whole command and output (V73)', async ({
  page,
}) => {
  await startHalf(page);
  const folder = symbiote.folder(BRANCH);
  const check = `cd ${folder} && pnpm test 2>&1 | tail -5`;
  tool('PreToolUse', 'r1', 'Read', { file_path: `${folder}/src/a.ts` });
  tool('PostToolUse', 'r1', 'Read', { file_path: `${folder}/src/a.ts` }, { tool_response: {} });
  tool('PreToolUse', 'w1', 'Write', { file_path: `${folder}/src/half.ts` });
  tool(
    'PostToolUse',
    'w1',
    'Write',
    { file_path: `${folder}/src/half.ts` },
    { tool_response: { type: 'create', content: 'a\nb\nc\n', structuredPatch: [] } },
  );
  tool('PreToolUse', 't1', 'Bash', { command: check, description: 'Run the tests' });
  tool(
    'PostToolUseFailure',
    't1',
    'Bash',
    { command: check },
    {
      error: 'Exit code 1\n FAIL  src/half.test.ts > halves\n      Tests  1 failed | 2 passed (3)',
      duration_ms: 2100,
    },
  );
  tool('PreToolUse', 'e1', 'Edit', { file_path: `${folder}/src/half.ts` });
  tool(
    'PostToolUse',
    'e1',
    'Edit',
    { file_path: `${folder}/src/half.ts` },
    {
      tool_response: {
        structuredPatch: [
          { oldStart: 1, oldLines: 1, newStart: 1, newLines: 1, lines: ['-a', '+b'] },
        ],
      },
    },
  );
  tool('PreToolUse', 't2', 'Bash', { command: check, description: 'Run the tests again' });
  tool(
    'PostToolUse',
    't2',
    'Bash',
    { command: check },
    { tool_response: { stdout: '      Tests  3 passed (3)\n', stderr: '' }, duration_ms: 1900 },
  );
  // Git keeps a commit's time in whole seconds: one after the tools, not in their second.
  await page.waitForTimeout(1_100);
  symbiote.commit(BRANCH, 'src/half.ts', 'export const half = (a: number) => a / 2;\n', 'Add half');

  const activity = await openThread(page);
  // The work after the brief, folded to one line of what it did.
  await expect(foldOf(page).locator('.spine-fold-words')).toHaveText(
    'Explored 1 file · edited 1 file · ran tests 2× (1 failed) · 1 commit',
    POLL,
  );
  await expect(foldOf(page).locator('.spine-fold-count')).toHaveText('3 phases');
  await expect(activity.locator('.activity-title')).toHaveText([
    /^Workspace made from main at [0-9a-f]{7}$/,
    'Claude Code started',
  ]);
  await openFold(page);
  await expect(activity.locator('.activity-title')).toHaveText([
    /^Workspace made from main at [0-9a-f]{7}$/,
    'Claude Code started',
    'Implementation',
    'Testing',
    'Debugging',
    'Add half',
  ]);
  // The worktree's folder is in no phase shown before a command is opened.
  for (const phase of await activity.locator('.activity-group.phase').all()) {
    await expect(phase).not.toContainText(folder);
  }
  const implementation = groupOf(page, 'Implementation');
  await expect(implementation.locator('.activity-summary')).toHaveText('1 file · +3 −0');
  const testing = groupOf(page, 'Testing');
  await expect(testing.locator('.activity-status')).toHaveText('Failed');
  await expect(testing.locator('.activity-summary')).toHaveText(
    'pnpm test · 1 failed · 2 passed (exit 1)',
  );
  const debugging = groupOf(page, 'Debugging');
  await expect(debugging.locator('.activity-status')).toHaveText('Passed');
  await expect(debugging.locator('.activity-summary')).toHaveText(
    'pnpm test passed after 1 run · 1 edit',
  );
  await expect(groupOf(page, 'Add half').locator('.activity-sha')).toHaveText(/^[0-9a-f]{7}$/);

  // The failed test opens to its run: the agent's words, the command short, its exit code.
  await testing.locator('summary').first().click();
  const events = testing.getByRole('list', { name: 'Events of Testing' });
  await expect(events.locator('.activity-event')).toHaveCount(1);
  const run = events.locator('.activity-event').first();
  await expect(run).toContainText('Run the tests');
  await expect(run.locator('code')).toHaveText('pnpm test 2>&1 | tail -5');
  await expect(run.locator('.activity-exit')).toHaveText('exit 1');
  // Opened: its whole command, as it ran, and its error.
  await run.locator('summary').click();
  const facts = run.locator('.activity-facts');
  await expect(facts.locator('pre').first()).toHaveText(check);
  await expect(facts).toContainText('FAIL  src/half.test.ts > halves');
  await expect(facts).toContainText('Exit code1');
  await expect(facts).toContainText('Took2.1 s');
  // Closed again: the group keeps its place and the others theirs.
  await testing.locator('summary').first().click();
  await expect(testing.locator('details.activity-body')).not.toHaveAttribute('open');
  // The fold closes to its line.
  await foldOf(page).getByRole('button').click();
  await expect(testing).toHaveCount(0);
});

test('the raw stream: every line recorded, in order, each opening to its JSON (V73)', async ({
  page,
}) => {
  await startHalf(page);
  tool('PreToolUse', 'b1', 'Bash', { command: 'ls -la', description: 'List files' });
  tool(
    'PostToolUse',
    'b1',
    'Bash',
    { command: 'ls -la' },
    { tool_response: { stdout: 'total 0\n', stderr: '' }, duration_ms: 12 },
  );
  await openThread(page);
  await expect(foldOf(page)).toBeVisible(POLL);
  await page.getByRole('button', { name: 'Raw events' }).click();
  const raw = page.getByRole('list', { name: 'Raw events' });
  await expect(raw.locator('.activity-raw-what')).toHaveText([
    'made',
    'start',
    'prompt',
    'Bash start',
    'Bash end',
  ]);
  await expect(page.locator('.activity-counts')).toHaveText('5 lines recorded');
  await raw.locator('.activity-raw-line').nth(4).locator('summary').click();
  const json = raw.locator('.activity-output');
  await expect(json).toContainText('"phase": "end"');
  await expect(json).toContainText('"output": "total 0"');
  await expect(json).toContainText('"ms": 12');
  // Back to the timeline.
  await page.getByRole('button', { name: 'Timeline' }).click();
  await expect(page.getByRole('list', { name: 'Thread' })).toBeVisible();
});

test('Export: the activity saved as Markdown or JSON Lines, or its Markdown copied (V84)', async ({
  page,
}) => {
  await startHalf(page);
  tool('PreToolUse', 'b1', 'Bash', { command: 'ls -la', description: 'List files' });
  tool(
    'PostToolUse',
    'b1',
    'Bash',
    { command: 'ls -la' },
    { tool_response: { stdout: 'total 0\n', stderr: '' }, duration_ms: 12 },
  );
  await openThread(page);
  await expect(foldOf(page)).toBeVisible(POLL);
  const exporting = page.locator('.activity-bar').getByRole('button', { name: 'Export' });
  const menu = page.getByRole('menu', { name: 'Export' });
  await exporting.click();
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Download Markdown',
    'Download JSON Lines',
    'Copy Markdown',
  ]);
  const [markdown] = await Promise.all([
    page.waitForEvent('download'),
    menu.getByRole('menuitem', { name: 'Download Markdown' }).click(),
  ]);
  expect(markdown.suggestedFilename()).toMatch(
    /^activity-.+-feature-add-a-half-function-\d{4}-\d{2}-\d{2}\.md$/,
  );
  const text = readFileSync(await markdown.path(), 'utf8');
  expect(text).toMatch(/^---\nsymbiote-activity: 1\nof: workspace\n/);
  expect(text).toContain('branch: "feature/add-a-half-function"');
  expect(text).toContain("Symbiote's prompt");
  expect(text).toContain('Bash · `ls -la` · 12 ms — List files');
  await expect(menu).toBeHidden();

  await exporting.click();
  const [lines] = await Promise.all([
    page.waitForEvent('download'),
    menu.getByRole('menuitem', { name: 'Download JSON Lines' }).click(),
  ]);
  expect(lines.suggestedFilename()).toMatch(/\.jsonl$/);
  const records = readFileSync(await lines.path(), 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => (JSON.parse(line) as { record: string }).record);
  expect(records).toEqual(['export', 'workspace', 'thread', 'thread', 'tool', 'tool']);

  // Copied, to paste into an agent's chat; the button says so for a moment.
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await exporting.click();
  await menu.getByRole('menuitem', { name: 'Copy Markdown' }).click();
  await expect(page.locator('.activity-bar').getByRole('button', { name: 'Copied' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^---\nsymbiote-activity: 1\nof: workspace\n/);
  expect(copied).toContain('Bash · `ls -la` · 12 ms — List files');
});

test('what runs now: a live strip and a running phase, then into the timeline as it ends (V73)', async ({
  page,
}) => {
  await startHalf(page);
  await openThread(page);
  const now = page.getByRole('region', { name: 'Now' });
  // Working, nothing running: thinking.
  await expect(now).toContainText('Thinking', POLL);
  const folder = symbiote.folder(BRANCH);
  tool('PreToolUse', 'c1', 'Bash', {
    command: `cd ${folder} && pnpm check`,
    description: 'Run the full check',
  });
  await expect(now).toContainText('Testing', POLL);
  await expect(now).toContainText('Run the full check');
  await expect(now.locator('.activity-live-command')).toHaveText('pnpm check');
  // The terminal's side card counts this turn's tool calls (V93, decision 893; proof 08).
  await page.getByRole('tab', { name: 'Claude Code' }).click();
  await expect(page.getByRole('region', { name: 'What its agent does' })).toContainText(
    '· 1 tool call',
    POLL,
  );
  await page.getByRole('tab', { name: 'Thread' }).click();
  await expect(now.locator('.activity-live-elapsed')).toHaveText(/^\d+:\d\d$/);
  await expect(now.locator('.state-dot')).toHaveClass(/tone-working/);
  // The work running now: its fold's line says so; opened, its phase runs.
  await expect(foldOf(page)).toHaveClass(/running/);
  await openFold(page);
  const testing = groupOf(page, 'Testing');
  await expect(testing.locator('.activity-status')).toHaveText('Running');
  const made = await page.locator('.activity-group').first().elementHandle();

  // It ends: the strip says it thinks, the phase passed; the groups before it were kept.
  tool(
    'PostToolUse',
    'c1',
    'Bash',
    { command: `cd ${folder} && pnpm check` },
    { tool_response: { stdout: '      Tests  42 passed (42)\n', stderr: '' }, duration_ms: 3000 },
  );
  await expect(testing.locator('.activity-status')).toHaveText('Passed', POLL);
  await expect(now).toContainText('Thinking');
  await expect(testing.locator('.activity-summary')).toHaveText('pnpm check · 42 passed');
  expect(await made?.evaluate((row) => row.isConnected)).toBe(true);

  // Its turn ends with its plan: waiting on the person, still.
  symbiote.report(BRANCH, '# Plan\n\n1. Add half.');
  await expect(now).toContainText('Plan ready: read it and answer', POLL);
  await expect(now.locator('.state-dot')).toHaveClass(/tone-waiting/);
  // The plan: the agent's report, open, typeset, tagged (decision 1137).
  const plan = page.locator('.spine-message.spine-plan');
  await expect(plan.locator('.spine-sender')).toHaveText('Claude Code', POLL);
  await expect(plan.locator('.spine-tag')).toHaveText('Plan · waits for your OK');
  await expect(plan.locator('h3')).toHaveText('Plan');
  await expect(plan.locator('ol li')).toHaveText('Add half.');
  await expect(foldOf(page)).not.toHaveClass(/running/);
});

test('what went wrong: a command stopped, a question waiting on you, a report as Markdown (V73)', async ({
  page,
}) => {
  await startHalf(page);
  tool('PreToolUse', 's1', 'Bash', { command: 'pnpm test:e2e', description: 'Run the e2e' });
  tool(
    'PostToolUseFailure',
    's1',
    'Bash',
    { command: 'pnpm test:e2e' },
    { error: 'Interrupted by user', is_interrupt: true },
  );
  symbiote.hook(BRANCH, {
    hook_event_name: 'PreToolUse',
    tool_name: 'AskUserQuestion',
    tool_input: {
      questions: [
        { question: 'Which store?', options: [{ label: 'Redis' }, { label: 'Postgres' }] },
      ],
    },
    tool_use_id: 'q1',
  });
  symbiote.session(BRANCH, { state: 'blocked', waitingFor: 'input' });
  const activity = await openThread(page);
  await expect(foldOf(page)).toBeVisible(POLL);
  await openFold(page);
  const stopped = groupOf(page, 'Testing');
  await expect(stopped.locator('.activity-status')).toHaveText('Stopped', POLL);
  await expect(stopped.locator('.activity-summary')).toHaveText('pnpm test:e2e · stopped');
  // Its question: the agent's message, open, in the person's violet while it waits.
  const asked = page.locator('.spine-message.kind-asks');
  await expect(asked.locator('.spine-status')).toHaveText('Waiting for you', POLL);
  await expect(asked.locator('.spine-questions')).toContainText('Which store?');
  await expect(asked.locator('.chip')).toHaveText(['Redis', 'Postgres']);
  await expect(page.getByRole('region', { name: 'Now' })).toContainText('Asks: Which store?');

  // Its report, open, as Markdown.
  symbiote.report(BRANCH, 'Added **half**, and its test.');
  const reported = messageOf(page, 'Claude Code').filter({ hasText: 'Added' });
  await expect(reported.locator('.spine-text.markdown strong')).toHaveText('half', POLL);
  await expect(activity.locator('.spine-message.waiting')).toHaveCount(0);
});

/** A token's colour as the page computes it (`rgb(…)`), for comparing with an element's. */
const colourOf = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, token);

test('each phase in its colour, on a tile on the rail; your words in a bubble (V74)', async ({
  page,
}) => {
  await startHalf(page);
  const folder = symbiote.folder(BRANCH);
  const check = `cd ${folder} && pnpm test`;
  tool('PreToolUse', 'r1', 'Read', { file_path: `${folder}/src/a.ts` });
  tool('PostToolUse', 'r1', 'Read', { file_path: `${folder}/src/a.ts` }, { tool_response: {} });
  tool('PreToolUse', 't1', 'Bash', { command: check, description: 'Run the tests' });
  tool(
    'PostToolUseFailure',
    't1',
    'Bash',
    { command: check },
    { error: 'Exit code 1\n      Tests  1 failed | 2 passed (3)', duration_ms: 2100 },
  );
  tool('PreToolUse', 'e1', 'Edit', { file_path: `${folder}/src/half.ts` });
  tool('PostToolUse', 'e1', 'Edit', { file_path: `${folder}/src/half.ts` }, { tool_response: {} });
  tool('PreToolUse', 't2', 'Bash', { command: check, description: 'Run the tests again' });
  tool(
    'PostToolUse',
    't2',
    'Bash',
    { command: check },
    { tool_response: { stdout: '      Tests  3 passed (3)\n', stderr: '' }, duration_ms: 1900 },
  );
  symbiote.hook(BRANCH, { hook_event_name: 'UserPromptSubmit', prompt: 'Round it down too' });

  const activity = await openThread(page);
  await expect(messageOf(page, 'You')).toContainText('Round it down too', POLL);
  // The fold's kinds of work as dots, each in its kind's colour.
  const dots = foldOf(page).locator('.spine-fold-kinds > span');
  await expect(dots).toHaveCount(3);
  for (const [i, token] of ['--phase-explore', '--phase-test', '--phase-debug'].entries()) {
    await expect(dots.nth(i)).toHaveCSS('background-color', await colourOf(page, token));
  }
  await openFold(page);
  await expect(activity.locator('.activity-title')).toHaveText([
    /^Workspace made from main at [0-9a-f]{7}$/,
    'Claude Code started',
    'Exploration',
    'Testing',
    'Debugging',
  ]);
  // Each phase's tile, on the rail, in its kind's colour; a milestone's has none of a phase.
  const tile = (title: string) => groupOf(page, title).locator('.activity-rail .activity-tile');
  for (const [title, token] of [
    ['Exploration', '--phase-explore'],
    ['Testing', '--phase-test'],
    ['Debugging', '--phase-debug'],
  ] as const) {
    await expect(tile(title)).toHaveCSS('color', await colourOf(page, token));
  }
  // The kind's icon left the group's line for the rail; the chevron stays.
  await expect(
    groupOf(page, 'Exploration').locator('.activity-head .icon:not(.chevron)'),
  ).toHaveCount(0);
  // The status on the tile's ring and in the badge, with its icon.
  const error = await colourOf(page, '--error');
  expect(await tile('Testing').evaluate((el) => getComputedStyle(el).boxShadow)).toContain(error);
  await expect(groupOf(page, 'Testing').locator('.activity-status .icon')).toHaveCount(1);
  // Your words: a bubble, apart from the phases.
  const bubble = messageOf(page, 'You').locator('.spine-bubble');
  await expect(bubble).toHaveCSS('border-radius', '10px');
  await expect(bubble).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  // Opened, each event's icon in its own call's colour: the edit an implementation's.
  const debugging = groupOf(page, 'Debugging');
  await debugging.locator('summary').first().click();
  const events = debugging.getByRole('list', { name: 'Events of Debugging' });
  await expect(events.locator('.activity-event-icon')).toHaveCount(2);
  await expect(events.locator('.activity-event-icon').first()).toHaveCSS(
    'color',
    await colourOf(page, '--phase-implement'),
  );
  // The raw stream: a tool's chip in its call's colour.
  await page.getByRole('button', { name: 'Raw events' }).click();
  const read = page
    .getByRole('list', { name: 'Raw events' })
    .locator('.activity-raw-line', { hasText: 'Read start' });
  await expect(read.locator('.chip')).toHaveCSS('color', await colourOf(page, '--phase-explore'));
});

test('every message open as Markdown, the brief folded to its heading (V111, decision 1133)', async ({
  page,
}) => {
  await startHalf(page);
  symbiote.hook(BRANCH, {
    hook_event_name: 'UserPromptSubmit',
    prompt: 'Make it **round** down:\n- floor\n- not `ceil`',
  });
  symbiote.report(BRANCH, '## Done\n\nRounded with **floor**.');
  await openThread(page);
  // Your message, its stars and bullets drawn, not typed.
  const yours = messageOf(page, 'You');
  await expect(yours.locator('strong')).toHaveText('round', POLL);
  await expect(yours.locator('li')).toHaveText(['floor', 'not ceil']);
  await expect(yours).not.toContainText('**');
  const report = messageOf(page, 'Claude Code').filter({ hasText: 'Rounded' });
  await expect(report.locator('h4')).toHaveText('Done', POLL);
  await expect(report.locator('strong')).toHaveText('floor');
  // The brief: Symbiote's prompt on one line, its heading; opened, Markdown.
  const brief = messageOf(page, "Symbiote's prompt");
  await expect(brief.locator('.spine-heading')).toContainText('Add a half function');
  await expect(brief.locator('.spine-text')).toHaveCount(0);
  await brief.locator('summary').click();
  await expect(brief.locator('.spine-text.markdown')).toBeVisible();
  await expect(brief.locator('.spine-text.markdown')).not.toContainText('## ');
  await expect(
    brief.locator('.spine-text.markdown h3, .spine-text.markdown h4').first(),
  ).toBeVisible();
});

test("a background task's end: a row in its phase, in its call's words; the command decoded when opened (V111, decision 1135)", async ({
  page,
}) => {
  await startHalf(page);
  const folder = symbiote.folder(BRANCH);
  const e2e = `cd ${folder} && pnpm test:e2e > e2e.log 2>&1`;
  tool('PreToolUse', 'b1', 'Bash', {
    command: e2e,
    description: 'Run the e2e suite',
    run_in_background: true,
  });
  tool(
    'PostToolUse',
    'b1',
    'Bash',
    { command: e2e },
    { tool_response: { backgroundTaskId: 't1' } },
  );
  // Claude Code's word that it ended: its summary with the command's entities, as it writes them.
  const escaped = e2e.replaceAll('&', '&amp;').replaceAll('>', '&gt;');
  symbiote.hook(BRANCH, {
    hook_event_name: 'UserPromptSubmit',
    prompt: [
      '<task-notification>',
      '<task-id>t1</task-id>',
      '<tool-use-id>b1</tool-use-id>',
      '<status>completed</status>',
      `<summary>Background command "${escaped}" completed (exit code 0)</summary>`,
      '</task-notification>',
    ].join('\n'),
  });
  tool('PreToolUse', 'r1', 'Read', { file_path: `${folder}/e2e.log` });
  tool('PostToolUse', 'r1', 'Read', { file_path: `${folder}/e2e.log` }, { tool_response: {} });

  const thread = await openThread(page);
  await expect(foldOf(page)).toBeVisible(POLL);
  // Not a message of the conversation, and no raw summary anywhere.
  await expect(thread).not.toContainText('&amp;');
  await expect(thread).not.toContainText('A background task ended');
  await expect(page.locator('.spine-message')).toHaveCount(1);
  await openFold(page);
  const phase = page.locator('.activity-group', { hasText: 'a background task ended' });
  await expect(phase).toHaveCount(1);
  await phase.locator('summary').first().click();
  const ended = phase.locator('.task-end');
  await expect(ended.locator('.activity-event-text')).toHaveText('Run the e2e suite');
  await expect(ended.locator('.task-what')).toHaveText('background task ended');
  await expect(ended).toHaveClass(/task-ok/);
  await ended.locator('summary').click();
  const facts = ended.locator('.activity-facts');
  await expect(facts.locator('pre')).toHaveText(e2e);
  await expect(facts).toContainText('Statuscompleted');
  await expect(facts).toContainText('Exit code0');
});
