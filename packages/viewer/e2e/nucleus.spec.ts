import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { E2E_NUCLEUS_KEY } from './page-key.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';
import { textAt } from './terminal.js';

// Nucleus (V35): an agent in the checkout, its terminal on its page since V50 — a fake Claude Code,
// never a real one.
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

/** Lists are read every 5 s while an agent works (V18b). */
const POLL = { timeout: 15_000 };
const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: symbiote.repo, encoding: 'utf8' }).trim();
const nucleusPage = (page: Page) => page.getByRole('region', { name: 'Nucleus' });
const screen = (page: Page) => nucleusPage(page).locator('.agent-terminal .xterm-rows');
const keys = (page: Page) => nucleusPage(page).locator('.xterm-helper-textarea');
const renew = (page: Page) =>
  nucleusPage(page).getByRole('button', { name: 'New Conversation', exact: true });
/** What stands in the toolbar's middle (V119): nothing while its terminal takes the next question. */
const capsule = (page: Page) => nucleusPage(page).locator('.agent-capsule');
const nucleusLink = (page: Page) =>
  page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: /Nucleus/ });
const historyLink = (page: Page) =>
  page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: /Git/ });
const record = () => join(symbiote.repo, 'symbiote', 'nucleus.json');
const config = () => join(symbiote.repo, 'symbiote', 'config.json');
/** The fake's starts and copies in the checkout, as Claude Code was asked for them. */
const nucleusCalls = () => symbiote.calls().filter((call) => call.args.includes('Nucleus'));
const flag = (args: readonly string[] = [], name: string) =>
  args.includes(name) ? args[args.indexOf(name) + 1] : undefined;

test("opens as Nucleus's terminal, from the sidenav and by its key: started in the checkout with no question", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  // The person's own session in the checkout, started before (V35: never taken for Nucleus's).
  symbiote.addSession({ cwd: symbiote.repo, kind: 'interactive', name: 'mine', status: 'idle' });
  await page.goto(`${symbiote.url}git`);
  await expect(nucleusLink(page)).toHaveAttribute('data-tip-keys', 'a');
  // Nothing is started before Nucleus is opened.
  expect(nucleusCalls()).toEqual([]);
  await nucleusLink(page).click();
  await expect(page).toHaveURL(`${symbiote.url}nucleus`);
  await expect(nucleusPage(page).getByRole('heading', { name: 'Nucleus' })).toBeVisible();
  await expect(nucleusLink(page)).toHaveAttribute('aria-current', 'page');
  await expect(page).toHaveTitle(/^Nucleus · /);

  // Its terminal, with no question asked first: no box, no form.
  await expect(screen(page)).toContainText('Fake Claude Code · fake1', POLL);
  await expect(nucleusPage(page).getByRole('textbox', { name: 'Ask Nucleus' })).toHaveCount(0);
  await expect(keys(page)).toBeFocused();
  await expect(capsule(page)).toHaveCount(0);
  expect(nucleusCalls()).toHaveLength(1);
  const [call] = nucleusCalls();
  expect(call?.cwd).toBe(symbiote.repo);
  const args = call?.args ?? [];
  // Read-only, Symbiote's MCP server and no other (MC1), then the gate's settings.
  expect(args.slice(0, 12)).toEqual([
    '--bg',
    '--name',
    'Nucleus',
    '--tools',
    'Read,Grep,Glob,Bash,WebSearch,WebFetch',
    '--permission-mode',
    'dontAsk',
    '--strict-mcp-config',
    '--mcp-config',
    expect.stringMatching(/\/mcp\/[0-9a-f]{16}\/nucleus-mcp\.json$/) as unknown as string,
    '--settings',
    join(symbiote.repo, 'symbiote', 'nucleus-settings.json'),
  ]);
  // Its MCP file in the cache, the user's alone, Nucleus's key in its bridge's environment (SC1).
  const mcpConfig = args[9] ?? '';
  expect(mcpConfig.startsWith(join(symbiote.cache, 'mcp'))).toBe(true);
  expect(statSync(mcpConfig).mode & 0o777).toBe(0o600);
  const server = (
    JSON.parse(readFileSync(mcpConfig, 'utf8')) as {
      mcpServers: { symbiote: { env: Record<string, string> } };
    }
  ).mcpServers.symbiote;
  expect(server.env.SYMBIOTE_NUCLEUS_KEY).toBe(E2E_NUCLEUS_KEY);
  expect(existsSync(join(symbiote.repo, 'symbiote', 'nucleus-mcp.json'))).toBe(false);
  // Its instructions are its system prompt, and nothing follows: no prompt (decision 383).
  expect(args.at(-2)).toBe('--append-system-prompt');
  expect(args.at(-1)).toContain('You are Nucleus');
  expect(JSON.parse(readFileSync(record(), 'utf8'))).toMatchObject({
    agent: 'claude',
    id: 'fake1',
  });

  // The first question is typed there; its answer comes there.
  await page.keyboard.type('Where is the merger’s prompt defined?');
  await page.keyboard.press('Enter');
  await expect(screen(page)).toContainText('got: Where is the merger’s prompt defined?');
  symbiote.setSession('fake1', {
    state: 'done',
    status: 'idle',
    answer: 'It is in packages/cli/src/prompts.ts (MERGER).',
  });
  await expect(screen(page)).toContainText('packages/cli/src/prompts.ts', POLL);
  // An image pasted there is attached too (V36), and kept out of the checkout.
  await keys(page).evaluate((element, data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File([bytes], 'image.png', { type: 'image/png' }));
    element.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
    );
  }, 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
  await expect(screen(page)).toContainText('[Image #1]');
  expect(symbiote.images().map((image) => image.id)).toEqual(['fake1']);

  // `a` from another page opens it again: the same conversation, its terminal focused.
  await historyLink(page).click();
  await expect(page).toHaveURL(`${symbiote.url}git`);
  await page.keyboard.press('a');
  await expect(page).toHaveURL(`${symbiote.url}nucleus`);
  await expect(screen(page)).toContainText('Fake Claude Code · fake1', POLL);
  await expect(keys(page)).toBeFocused();
  expect(nucleusCalls()).toHaveLength(1);
  expect(symbiote.attaches()).toEqual(['fake1', 'fake1']);
  // Read-only: the checkout is as it was.
  expect(git('status', '--porcelain')).toBe('');
});

test("a session of the person's in the checkout is not taken for Nucleus's", async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}nucleus`);
  await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
  symbiote.setSession('fake0', { state: 'done', status: 'idle' });
  // The person starts a session of their own there: newer, working, even named Nucleus.
  symbiote.addSession({
    cwd: symbiote.repo,
    kind: 'background',
    id: 'mine0',
    sessionId: 'session-mine',
    name: 'Nucleus',
    state: 'working',
    status: 'busy',
  });
  await page.reload();
  await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
  expect(symbiote.attaches()).toEqual(['fake0', 'fake0']);
  // Its own state, not the working session's: it answered, so nothing stands in the middle.
  await expect
    .poll(
      async () =>
        (
          (await (await page.request.get(`${symbiote.url}api/nucleus`)).json()) as {
            conversation?: { state: string };
          }
        ).conversation?.state,
      POLL,
    )
    .toBe('answered');
  await expect(capsule(page)).toHaveCount(0);
  const kept = JSON.parse(readFileSync(record(), 'utf8')) as { id: string };
  expect(kept.id).toBe('fake0');
  expect(nucleusCalls()).toHaveLength(1);
});

test('the sidenav says Nucleus works, then that it answered while you were away', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}nucleus`);
  await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
  // Ready is not an answer: no mark.
  await expect(nucleusLink(page)).not.toHaveAttribute('data-state', /.+/);
  await page.keyboard.type('Why does a reply stop the session first?');
  await page.keyboard.press('Enter');
  symbiote.setSession('fake0', { state: 'working', status: 'busy' });
  await historyLink(page).click();
  await expect(nucleusLink(page)).toHaveAttribute('data-state', 'working', POLL);
  symbiote.setSession('fake0', { state: 'done', status: 'idle', answer: 'Because…' });
  await expect(nucleusLink(page)).toHaveAttribute('data-state', 'answered', POLL);
  await expect(nucleusLink(page)).toHaveAttribute('data-tip', /Answered/);
  await nucleusLink(page).click();
  await expect(nucleusLink(page)).not.toHaveAttribute('data-state', /.+/);
});

// V59 (decisions 422, 423; V119): Nucleus waiting on the person is its whole row in the accent, with
// the word and the dot; on its page the toolbar's middle says so, and where it is answered.
test('Nucleus waiting for you: its row in the sidebar says "Waits", its page where to answer', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}nucleus`);
  await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
  await historyLink(page).click();
  const link = nucleusLink(page);
  const waits = link.locator('.sidenav-waits');
  const color = () => link.evaluate((a) => getComputedStyle(a).color);
  const flash = () => link.evaluate((a) => getComputedStyle(a).animationName);
  const accent = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = 'var(--accent)';
    const found = getComputedStyle(probe).color;
    probe.remove();
    return found;
  });
  const atRest = { box: await link.boundingBox(), color: await color() };
  expect(atRest.color).not.toBe(accent);

  symbiote.setSession('fake0', {
    state: 'waiting',
    status: 'idle',
    waitingFor: 'permission prompt',
  });
  await expect(link).toHaveAttribute('data-state', 'waiting', POLL);
  await expect(link).toHaveAccessibleName('Nucleus, waits for you');
  await expect(link).toHaveAttribute('data-tip', 'Nucleus\nWaits for you');
  await expect(waits).toHaveText('Waits');
  await expect(link.locator('.icon.sign.sign-wait')).toBeVisible();
  // One flash as it starts to wait, none without motion; the row stays where it was.
  expect(await flash()).toBe('wait-flash');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await flash()).toBe('none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await color()).toBe(accent);
  expect(await link.boundingBox()).toEqual(atRest.box);

  // Its page: the toolbar's middle, and what that opens.
  await link.click();
  await expect(link).toHaveAttribute('aria-current', 'page');
  await expect(waits).toBeVisible();
  await expect(capsule(page).locator('.capsule-says > b')).toHaveText('Nucleus waits for you');
  await expect(capsule(page).locator('.sign-wait')).toBeVisible();
  await capsule(page).getByRole('button').click();
  const about = page.getByRole('dialog', { name: 'Nucleus waits for you' });
  await expect(about).toContainText('Answer it in its terminal.');
  // Its terminal is what the page shows: nothing to go to, but from its activity.
  await expect(about.getByRole('button')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await nucleusPage(page).getByRole('tab', { name: 'Activity' }).click();
  await capsule(page).getByRole('button').click();
  await about.getByRole('button', { name: 'Show Its Terminal' }).click();
  await expect(nucleusPage(page).getByRole('tab', { name: 'Terminal' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // It answers: the row as it was, and nothing in the toolbar's middle.
  symbiote.setSession('fake0', { state: 'done', status: 'idle' });
  await expect(link).not.toHaveAttribute('data-state', /.+/, POLL);
  await expect(waits).toHaveCount(0);
  await expect(link).toHaveAccessibleName('Nucleus');
  await expect(capsule(page)).toHaveCount(0);
  expect(await color()).toBe(atRest.color);
});

test("a path Nucleus prints opens in VS Code, in the checkout's window (V38)", async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}nucleus`);
  await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
  symbiote.setSession('fake0', { state: 'done', status: 'idle', answer: 'In src/math.ts:1.' });
  await expect(screen(page)).toContainText('In src/math.ts:1.', POLL);
  const at = await textAt(screen(page), 'src/math.ts:1');
  await page.mouse.move(at.x, at.y);
  await expect(nucleusPage(page).getByRole('tooltip')).toHaveText(/^Open in VS Code/);
  await page.keyboard.down('ControlOrMeta');
  await page.mouse.click(at.x, at.y);
  await page.keyboard.up('ControlOrMeta');
  await expect
    .poll(() => symbiote.opened())
    .toEqual([[symbiote.repo, '--goto', `${join(symbiote.repo, 'src', 'math.ts')}:1:1`]]);
});

// V78 (decision 569): the agent, the model and the effort are Settings'; the page says which.
test('its page has no choices: the terminal, its line saying what it runs on, and its commands', async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ codex: true, appServer: true });
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(config(), '{ "nucleus": { "model": "sonnet", "effort": "high" } }\n');
  await page.goto(`${symbiote.url}nucleus`);
  await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
  // Two agents installed, and still no Agent, Model or Effort; no box either.
  await expect(nucleusPage(page).getByRole('combobox')).toHaveCount(0);
  await expect(nucleusPage(page).getByRole('slider')).toHaveCount(0);
  await expect(nucleusPage(page).getByRole('textbox', { name: 'Ask Nucleus' })).toHaveCount(0);
  await expect(nucleusPage(page).locator('.page-line')).toHaveText(
    /^In \S+, with Claude Code on Sonnet 5\.5 at high effort$/,
  );
  // Its only buttons: its help, what it does more rarely, and New Conversation.
  expect(
    await nucleusPage(page)
      .getByRole('button')
      .evaluateAll((all) => all.map((b) => b.getAttribute('aria-label') ?? b.textContent?.trim())),
  ).toEqual(['About Nucleus', 'More actions', 'New Conversation']);
  await expect(renew(page)).toHaveClass(/secondary/);
  const args = nucleusCalls()[0]?.args ?? [];
  expect(flag(args, '--model')).toBe('sonnet');
  expect(flag(args, '--effort')).toBe('high');
  // The Help says where they are set.
  await nucleusPage(page).getByRole('button', { name: 'About Nucleus' }).click();
  await expect(page.getByRole('tooltip')).toContainText('Settings sets the model and effort');
});

// V72 (decision 510); V119: one toolbar. The line under the name gives way last, what goes on stands in
// the middle between the title and the commands, and the terminal starts right under the bar.
test('the toolbar: its line whole while there is room, what goes on in its middle, the terminal under it', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(config(), '{ "nucleus": { "model": "sonnet", "effort": "high" } }\n');
  await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto(`${symbiote.url}nucleus`);
  await expect(screen(page)).toContainText('Fake Claude Code', POLL);
  symbiote.setSession('fake0', { state: 'waiting', status: 'idle', waitingFor: 'input' });
  await expect(capsule(page)).toBeVisible(POLL);
  await expect(nucleusPage(page).locator('.page-line')).toContainText('at high effort');
  const measured = () =>
    nucleusPage(page).evaluate((region) => {
      const box = (selector: string) => {
        const { left, right, top, bottom } = (
          region.querySelector(selector) as HTMLElement
        ).getBoundingClientRect();
        return { left, right, top, bottom, middle: (top + bottom) / 2 };
      };
      const line = region.querySelector('.page-line') as HTMLElement;
      const [bar, title, says, actions] = [
        '.page-head',
        '.page-title',
        '.capsule-box',
        '.page-actions',
      ].map(box);
      return {
        // Cut words are on the line's second row, which it hides.
        whole: line.scrollHeight <= line.clientHeight + 2,
        offCentre: Math.abs(
          (says?.left ?? 0) - (title?.right ?? 0) - ((actions?.left ?? 0) - (says?.right ?? 0)),
        ),
        rows: Math.abs((says?.middle ?? 0) - (actions?.middle ?? 0)),
        past: Math.max(0, (actions?.right ?? 0) - (bar?.right ?? 0)),
        terminal: Math.abs(box('.agent-terminal').top - (bar?.bottom ?? 0)),
      };
    });
  await expect.poll(async () => (await measured()).offCentre).toBeLessThanOrEqual(2);
  expect(await measured()).toMatchObject({ whole: true, rows: 0, past: 0, terminal: 0 });
  // Narrower: nothing runs past the bar's end, and what goes on is there, its sign alone at last.
  for (const width of [1200, 1000, 760, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(async () => (await measured()).past).toBe(0);
    await expect(capsule(page).locator('.sign-wait')).toBeVisible();
  }
  await expect(capsule(page).getByRole('button')).toHaveAccessibleName('Nucleus waits for you');
});

test("New Conversation: the old session stopped and removed, the next opened at once on Settings'", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(config(), '{ "nucleus": { "effort": "medium" } }\n');
  await page.goto(`${symbiote.url}nucleus`);
  await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
  // Opened on the project's level.
  expect(flag(nucleusCalls()[0]?.args, '--effort')).toBe('medium');
  await expect(nucleusPage(page).locator('.page-line')).toContainText('at medium effort');
  await expect(renew(page)).toHaveAttribute('data-tip', /starts another on Settings’/);

  // Settings changed while it runs: the running conversation keeps its own.
  writeFileSync(config(), '{ "nucleus": { "effort": "high" } }\n');
  await renew(page).click();
  await expect.poll(() => nucleusCalls().length, POLL).toBe(2);
  expect(flag(nucleusCalls()[1]?.args, '--effort')).toBe('high');
  expect(symbiote.stops()).toEqual(['fake0']);
  expect(symbiote.removed()).toEqual(['fake0']);
  // The fake numbers sessions by its list's length: fake0 again, a new session.
  await expect.poll(() => symbiote.attaches(), POLL).toEqual(['fake0', 'fake0']);
  await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
  await expect(nucleusPage(page).locator('.page-line')).toContainText('at high effort', POLL);
  await expect(nucleusPage(page).locator('.capsule')).toHaveCount(0);
  await expect(keys(page)).toBeFocused();
  // Nothing written by the page: the project's settings are Settings'.
  expect(JSON.parse(readFileSync(config(), 'utf8'))).toEqual({ nucleus: { effort: 'high' } });
});

// V119: what fails while its conversation runs is said once; the page stays its terminal.
test('a New Conversation that fails is a notification; an open that another page made first is no news', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  // Another page opens it between this page's look and its own open: refused with a 409.
  let raced = 0;
  await page.route('**/api/nucleus/open', async (route) => {
    raced++;
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
    await route.fulfill({ status: 409, json: { error: 'Nucleus has a conversation already' } });
  });
  await page.goto(`${symbiote.url}nucleus`);
  await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
  await expect(renew(page)).toBeEnabled(POLL);
  expect(raced).toBe(1);
  await expect(nucleusPage(page)).not.toContainText('did not start');
  await expect(page.locator('.notice')).toHaveCount(0);

  await page.route('**/api/nucleus/new', (route) =>
    route.fulfill({ status: 502, json: { error: 'claude stop fake0 failed: it is busy' } }),
  );
  await renew(page).click();
  await expect(page.locator('.notice')).toContainText('claude stop fake0 failed: it is busy');
  await expect(screen(page)).toContainText('Fake Claude Code · fake0');
  await expect(renew(page)).toBeEnabled();
  expect(nucleusCalls()).toHaveLength(1);
});

test('the ⋯ menu shows every recorded event, checked while it does, and closes on a pick', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}nucleus`);
  await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
  const more = nucleusPage(page).getByRole('button', { name: 'More actions' });
  await more.click();
  await page.getByRole('menuitemcheckbox', { name: 'Show Raw Events', checked: false }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page).toHaveURL(/\/nucleus\?activity$/);
  await more.click();
  await page.getByRole('menuitemcheckbox', { name: 'Show Raw Events', checked: true }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page).toHaveURL(/\/nucleus\?activity$/);
});

// V78 (decision 572): Nucleus runs in a terminal; without one, no box.
test('without terminals, no box: it says Nucleus runs in a terminal, and why none runs, starting nothing', async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ terminal: false });
  await page.goto(`${symbiote.url}nucleus`);
  const none = nucleusPage(page).locator('.nothing');
  await expect(none.getByRole('heading')).toHaveText('Nucleus runs in a terminal');
  await expect(none).toContainText(
    'None runs here: terminals are turned off (SYMBIOTE_TERMINAL=off).',
  );
  await expect(nucleusPage(page).getByRole('textbox')).toHaveCount(0);
  await expect(nucleusPage(page).getByRole('combobox')).toHaveCount(0);
  await expect(nucleusPage(page).getByRole('slider')).toHaveCount(0);
  await expect(renew(page)).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(nucleusCalls()).toEqual([]);
});

test('without Claude Code or Codex, Nucleus says what it needs', async ({ page }) => {
  symbiote = await serveWorkspaces({ agent: false });
  await page.goto(`${symbiote.url}nucleus`);
  await expect(nucleusPage(page)).toContainText('Nucleus needs Claude Code or Codex');
  await expect(nucleusPage(page).locator('.agent-terminal')).toHaveCount(0);
  await expect(renew(page)).toHaveCount(0);
});

// NU1 (decisions 589, 591): Scout's address and its last conversation, from before the rename.
test("Scout's address opens Nucleus; Scout's conversation is read until New Conversation ends it", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  // A Scout conversation as Symbiote recorded it before NU1, its session idle.
  symbiote.addSession({
    cwd: symbiote.repo,
    kind: 'background',
    id: 'scout0',
    sessionId: 'session-scout0',
    name: 'Scout',
    state: 'done',
    status: 'idle',
  });
  const folder = join(symbiote.repo, 'symbiote');
  mkdirSync(folder, { recursive: true });
  const scoutFiles = ['scout.json', 'scout-settings.json', 'scout-mcp.json'].map((f) =>
    join(folder, f),
  );
  writeFileSync(
    join(folder, 'scout.json'),
    `${JSON.stringify({
      about:
        "Scout's conversation in this checkout (V35): a read-only agent started in Symbiote. Not a workspace.",
      agent: 'claude',
      id: 'scout0',
      sessionId: 'session-scout0',
      started: '2026-10-29T19:50:40.704Z',
    })}\n`,
  );
  writeFileSync(join(folder, 'scout-settings.json'), '{ "hooks": {} }\n');
  writeFileSync(join(folder, 'scout-mcp.json'), '{ "mcpServers": {} }\n');
  await page.goto(`${symbiote.url}scout`);
  await expect(page).toHaveURL(`${symbiote.url}nucleus`);
  await expect(nucleusPage(page).getByRole('heading', { name: 'Nucleus' })).toBeVisible();
  // Its terminal attaches to Scout's session: nothing is started.
  await expect(screen(page)).toContainText('Fake Claude Code · scout0', POLL);
  await expect(capsule(page).locator('.capsule-says > b')).toHaveText('Started as Scout');
  await expect(capsule(page).locator('.capsule-detail')).toHaveText('without the web');
  await capsule(page).getByRole('button').click();
  const about = page.getByRole('dialog', { name: 'Started as Scout' });
  await expect(about).toContainText('A new conversation starts Nucleus.');
  expect(nucleusCalls()).toEqual([]);

  await about.getByRole('button', { name: 'New Conversation', exact: true }).click();
  await expect.poll(() => nucleusCalls().length, POLL).toBe(1);
  expect(symbiote.stops()).toEqual(['scout0']);
  expect(symbiote.removed()).toEqual(['scout0']);
  expect(flag(nucleusCalls()[0]?.args, '--tools')).toBe('Read,Grep,Glob,Bash,WebSearch,WebFetch');
  await expect(capsule(page)).toHaveCount(0, POLL);
  for (const file of scoutFiles) expect(existsSync(file)).toBe(false);
  // Written once the agent started, which the fake records first (fix-ci-green).
  await expect.poll(() => existsSync(record()), POLL).toBe(true);
  expect(JSON.parse(readFileSync(record(), 'utf8'))).toMatchObject({ agent: 'claude' });
  expect(git('status', '--porcelain')).toBe('');
});

test('a folder new to Claude Code: its own question first, then Nucleus starts by itself (NU11)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  symbiote.untrusted();
  await page.goto(`${symbiote.url}nucleus`);
  await expect(
    nucleusPage(page).getByRole('heading', { name: 'Claude Code Is New to This Folder' }),
  ).toBeVisible();
  await expect(nucleusPage(page).locator('.pane')).toContainText(symbiote.repo);
  // Nothing was started, so nothing failed.
  expect(nucleusCalls()).toEqual([]);
  await nucleusPage(page).getByRole('button', { name: 'Open Claude Code Here' }).click();
  await expect(screen(page)).toContainText('Do you trust the files in this folder?', POLL);
  // Left unanswered, it can be opened again.
  await keys(page).press('Escape');
  await nucleusPage(page).getByRole('button', { name: 'Open Again' }).click();
  await expect(screen(page)).toContainText('Do you trust the files in this folder?', POLL);
  expect(nucleusCalls()).toEqual([]);
  await keys(page).press('Enter');
  await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
  expect(nucleusCalls()).toHaveLength(1);
});
