import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Alpha Ceph (decisions 682–687): while Hive mode is on, Nucleus is called Alpha Ceph; with it off,
// everything as before. A fake Claude Code, never a real one.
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

const POLL = { timeout: 15_000 };
const pages = (page: Page) => page.getByRole('navigation', { name: 'Pages' });
const link = (page: Page, name: string) => pages(page).getByRole('link', { name, exact: true });
const region = (page: Page, name: string) => page.getByRole('region', { name });
const record = () => join(symbiote.repo, 'symbiote', 'nucleus.json');
/** Nucleus's record, or null while it is not written. */
const recorded = (): Record<string, unknown> | null => {
  try {
    return JSON.parse(readFileSync(record(), 'utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
};
/** The fake's starts of Nucleus's session: its session's name stays Nucleus (decision 682). */
const starts = () => symbiote.calls().filter((call) => call.args.includes('Nucleus'));
const instructions = (at: number) => starts()[at]?.args.at(-1) ?? '';
/** Hive mode turned on or off as Settings writes it (its custom header), without its arrival. */
const keep = (page: Page, on: boolean) =>
  page.request.post(`${symbiote.url}api/hive`, {
    data: { on },
    headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
  });
/**
 * Hive mode switched as another `symbiote view` of the repository writes it (its record), with no
 * request to this one: the only way a conversation's name can differ since decision 1152.
 */
const switchElsewhere = async (page: Page, on: boolean) => {
  writeFileSync(
    join(symbiote.repo, 'symbiote', 'hive.json'),
    `${JSON.stringify(on ? { on, since: new Date().toISOString() } : { on }, null, 2)}\n`,
  );
  await page.reload();
  if (on) await expect(page.locator('html')).toHaveAttribute('data-hive', 'on');
  else await expect(page.locator('html')).not.toHaveAttribute('data-hive');
};
/** Turns Hive mode on or off; the page read again. */
const hive = async (page: Page, on: boolean) => {
  expect((await keep(page, on)).ok()).toBe(true);
  await page.reload();
  if (on) await expect(page.locator('html')).toHaveAttribute('data-hive', 'on');
  else await expect(page.locator('html')).not.toHaveAttribute('data-hive');
};

test('Hive on: Alpha Ceph in the sidebar, its page, the title and Settings', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await expect(link(page, 'Nucleus')).toBeVisible();
  const icon = await link(page, 'Nucleus').locator('.icon').first().innerHTML();

  await hive(page, true);
  const alpha = link(page, 'Alpha Ceph');
  await expect(alpha).toBeVisible();
  await expect(link(page, 'Nucleus')).toHaveCount(0);
  await expect(alpha.locator('.sidenav-label')).toHaveText('Alpha Ceph');
  await expect(alpha).toHaveAttribute('data-tip', /^Alpha Ceph\n/);
  // The same icon under either name (V119, decision 1266): the word Hive says the mode.
  expect(await alpha.locator('.icon').first().innerHTML()).toBe(icon);

  // Its page: its name, its views, the window's title; its agent told its name.
  await alpha.click();
  await expect(page).toHaveURL(`${symbiote.url}nucleus`);
  const own = region(page, 'Alpha Ceph');
  await expect(own.getByRole('heading', { name: 'Alpha Ceph' })).toBeVisible();
  await expect(own.getByRole('tablist', { name: 'Views' })).toBeVisible();
  await expect(page).toHaveTitle(/^Alpha Ceph · /);
  await expect.poll(() => starts().length, POLL).toBe(1);
  expect(instructions(0)).toMatch(/^You are Alpha Ceph, /);
  expect(instructions(0)).not.toContain('Nucleus');
  // Written once the session is found, a moment after the start.
  await expect.poll(recorded, POLL).toMatchObject({ name: 'Alpha Ceph' });

  // Settings: the agent, its page and its prompt's group.
  await page.goto(`${symbiote.url}settings`);
  const agents = page
    .getByRole('navigation', { name: 'Settings' })
    .getByRole('region', { name: 'Agents' });
  // The workspaces' agents (V110), then the person's own agent (fix/settings-page); Hive's
  // reviewer and the advisor after.
  await expect(agents.getByRole('button')).toHaveText([
    'Workspace Agents',
    'Alpha Ceph',
    'Merger',
    'Scribe',
    'Reviewer',
    'Suggest Settings',
  ]);
  await agents.getByRole('button', { name: 'Alpha Ceph' }).click();
  await expect(page.locator('.settings-editor').getByRole('heading').first()).toHaveText(
    'Alpha Ceph',
  );
  await expect(page.getByText('Alpha Ceph’s system prompt')).toBeVisible();
  await expect(page.getByText('Nucleus’s system prompt')).toHaveCount(0);
  // Without limits (NU12), nothing it does waits.
  await expect(page.locator('.settings-start-confirm')).toContainText(
    'nothing Alpha Ceph does waits for your Confirm',
  );
});

test('a conversation Alpha Ceph started with limits says so once they are taken off; New Conversation has every tool', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  const limits = async (on: boolean) => {
    const answer = await page.request.post(`${symbiote.url}api/hive/orchestrator`, {
      data: { limits: on },
      headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
    });
    expect(answer.ok()).toBe(true);
  };
  await limits(true);
  await hive(page, true);
  await link(page, 'Alpha Ceph').click();
  await expect.poll(() => starts().length, POLL).toBe(1);
  await expect.poll(recorded, POLL).toMatchObject({ name: 'Alpha Ceph' });
  expect(starts()[0]?.args).toEqual(expect.arrayContaining(['--permission-mode', 'dontAsk']));
  expect(instructions(0)).toContain('You never edit');
  const own = region(page, 'Alpha Ceph');
  const says = own.locator('.agent-capsule .capsule-says > b');
  await expect(own.locator('.agent-terminal .xterm-rows')).toContainText('Fake Claude Code', POLL);
  await expect(own.locator('.agent-capsule')).toHaveCount(0);

  await limits(false);
  await page.reload();
  await expect(says).toHaveText('Started with limits', POLL);
  await own.getByRole('button', { name: 'New Conversation' }).click();
  await expect.poll(() => starts().length, POLL).toBe(2);
  await expect.poll(recorded, POLL).toMatchObject({ name: 'Alpha Ceph', free: true });
  await expect(own.locator('.agent-capsule')).toHaveCount(0, POLL);
  expect(starts()[1]?.args).toEqual(expect.arrayContaining(['--permission-mode', 'auto']));
  expect(instructions(1)).not.toContain('You never edit');
  await own.getByRole('button', { name: 'About Alpha Ceph' }).click();
  await expect(page.getByText('Alpha Ceph stands in for you while Hive mode is on')).toBeVisible();
});

test('Alpha Ceph answering keeps Hive on, the dialog says why; a switch made elsewhere leaves the note; its activity still opens', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}git`);
  await hive(page, true);
  await link(page, 'Alpha Ceph').click();
  await expect.poll(() => starts().length, POLL).toBe(1);
  await expect.poll(recorded, POLL).toMatchObject({ name: 'Alpha Ceph' });
  await expect(region(page, 'Alpha Ceph').locator('.agent-terminal .xterm-rows')).toContainText(
    'Fake Claude Code',
    POLL,
  );
  // Answering: Hive does not turn off (decision 1152, amends 750), and says why.
  symbiote.setSession('fake0', { state: 'working', status: 'busy' });
  await expect(link(page, 'Alpha Ceph')).toHaveAttribute('data-state', 'working', POLL);
  const refused = await keep(page, false);
  expect(refused.status()).toBe(409);
  expect(((await refused.json()) as { error: string }).error).toBe(
    'Hive cannot turn off while Alpha Ceph is answering: wait for its turn to end, or stop it in its terminal',
  );
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  await page
    .getByRole('region', { name: 'Hive mode' })
    .getByRole('button', { name: 'Turn Off Hive…', exact: true })
    .click();
  const off = page.getByRole('alertdialog', { name: 'Turn off Hive mode?' });
  await expect(off).toContainText(
    'Alpha Ceph is answering: wait for its turn to end, or stop it in its terminal. Hive cannot turn off until then.',
  );
  await expect(off.getByRole('button', { name: 'Turn off Hive mode' })).toBeDisabled();
  await off.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-hive', 'on');
  expect(starts()).toHaveLength(1);
  expect(symbiote.removed()).toEqual([]);

  // Turned off in another view: the page says Nucleus, and that this conversation is Alpha Ceph's.
  await page.goto(`${symbiote.url}nucleus`);
  await switchElsewhere(page, false);
  const nucleus = region(page, 'Nucleus');
  await expect(nucleus.getByRole('heading', { name: 'Nucleus' })).toBeVisible();
  // What it does now comes first; at rest, what it was started as.
  const former = nucleus.locator('.agent-capsule');
  await expect(former.locator('.capsule-says > b')).toHaveText('Nucleus is answering', POLL);
  symbiote.setSession('fake0', { state: 'done', status: 'idle' });
  await expect(former.locator('.capsule-says > b')).toHaveText('Started as Alpha Ceph');
  await expect(page).toHaveTitle(/^Nucleus · /);
  // Its activity opens as before.
  await nucleus.getByRole('tab', { name: 'Activity' }).click();
  await expect(nucleus.getByRole('tab', { name: 'Activity' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(nucleus.locator('.workspace-activity')).toBeVisible();
  await nucleus.getByRole('tab', { name: 'Terminal' }).click();

  // Hive on again: the names agree, nothing to say.
  await switchElsewhere(page, true);
  await expect(region(page, 'Alpha Ceph').getByRole('heading', { level: 1 })).toBeVisible();
  await expect(region(page, 'Alpha Ceph').locator('.agent-capsule')).toHaveCount(0);
  await switchElsewhere(page, false);

  // New Conversation, Hive off: Nucleus, as before Alpha Ceph.
  await region(page, 'Nucleus').getByRole('button', { name: 'New Conversation' }).click();
  await expect.poll(() => starts().length, POLL).toBe(2);
  await expect(former).toHaveCount(0, POLL);
  expect(instructions(1)).toMatch(/^You are Nucleus, /);
  // The new conversation's record, once written: no name, as before Alpha Ceph (the old one
  // had one).
  const kind = () => {
    const now = recorded();
    return now ? ('name' in now ? 'named' : 'plain') : 'none';
  };
  await expect.poll(kind, POLL).toBe('plain');
});

/** A Symbiote whose repository has a check: Hive turns on only with one (V92, decision 872). */
async function serveWithCheck(): Promise<RunningWorkspaces> {
  const running = await serveWorkspaces();
  mkdirSync(join(running.repo, 'symbiote'), { recursive: true });
  writeFileSync(join(running.repo, 'symbiote', 'config.json'), '{"merge":{"checks":["true"]}}');
  return running;
}

// V86 (decisions 750–752): Nucleus's conversation follows Hive, told what Hive does as Alpha Ceph;
// the question says so.
const hiveText = "Hive mode is on. Every workspace you start now is Hive's";

test('turning Hive on, a conversation at rest ends and Alpha Ceph starts, told what Hive does; off, Nucleus again; the question says so', async ({
  page,
}) => {
  symbiote = await serveWithCheck();
  await page.goto(`${symbiote.url}nucleus`);
  await expect.poll(() => starts().length, POLL).toBe(1);
  expect(instructions(0)).toMatch(/^You are Nucleus, /);
  expect(instructions(0)).not.toContain('Hive mode is on');

  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  await page
    .getByRole('region', { name: 'Hive mode' })
    .getByRole('button', { name: 'Turn on Hive mode' })
    .click();
  const question = page.getByRole('alertdialog', { name: 'Turn on Hive mode' });
  await expect(question).toContainText(
    'Nucleus becomes Alpha Ceph, in a new conversation. Alpha Ceph can do on this machine what you can, with no Confirm, unless you keep limits on it in Settings → Hive Mode. Hive waits to turn on while Nucleus is answering or waiting on you.',
  );
  await question.getByRole('button', { name: 'Turn On Hive', exact: true }).click();
  await expect.poll(() => starts().length, POLL).toBe(2);
  expect(symbiote.removed()).toEqual(['fake0']);
  expect(instructions(1)).toMatch(/^You are Alpha Ceph, /);
  expect(instructions(1)).toContain(hiveText);
  expect(instructions(1)).toContain('for up to 5 rounds');
  await expect.poll(recorded, POLL).toMatchObject({ name: 'Alpha Ceph' });
  // Settings' list stands where the pages do (V119): back to them, then its link.
  await page.keyboard.press('g');
  await link(page, 'Alpha Ceph').click();
  await expect(
    region(page, 'Alpha Ceph').getByRole('heading', { name: 'Alpha Ceph' }),
  ).toBeVisible();
  await expect(region(page, 'Alpha Ceph').locator('.agent-capsule')).toHaveCount(0);

  // Off: Nucleus again, without Hive's text.
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  await page
    .getByRole('region', { name: 'Hive mode' })
    .getByRole('button', { name: 'Turn Off Hive…', exact: true })
    .click();
  await expect.poll(() => starts().length, POLL).toBe(3);
  expect(instructions(2)).toMatch(/^You are Nucleus, /);
  expect(instructions(2)).not.toContain('Hive mode is on');
  await expect.poll(recorded, POLL).not.toHaveProperty('name');
});

test('turning Hive on while Nucleus answers: the question says so and Turn on is off; at rest, Alpha Ceph starts', async ({
  page,
}) => {
  symbiote = await serveWithCheck();
  await page.goto(`${symbiote.url}nucleus`);
  await expect.poll(() => starts().length, POLL).toBe(1);
  await expect(region(page, 'Nucleus').locator('.agent-terminal .xterm-rows')).toContainText(
    'Fake Claude Code',
    POLL,
  );
  symbiote.setSession('fake0', { state: 'working', status: 'busy' });
  await expect(link(page, 'Nucleus')).toHaveAttribute('data-state', 'working', POLL);
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  const ask = () =>
    page
      .getByRole('region', { name: 'Hive mode' })
      .getByRole('button', { name: 'Turn on Hive mode' })
      .click();
  await ask();
  const question = page.getByRole('alertdialog', { name: 'Turn on Hive mode' });
  // Decision 1152 (amends 750): no conversation at work is cut off; the switch waits for it.
  const item = question.locator('.hq-r', { hasText: 'Nucleus is answering' });
  await expect(item).toHaveClass(/is-fail/);
  await expect(item).toContainText('wait for its turn to end, or stop it in its terminal');
  await expect(question.getByRole('button', { name: 'Turn On Hive', exact: true })).toBeDisabled();
  await question.getByRole('button', { name: 'Cancel' }).click();
  expect(starts()).toHaveLength(1);
  expect(symbiote.removed()).toEqual([]);

  // Its turn ended: Turn on ends it and starts Alpha Ceph. The question reads its state as it opens.
  symbiote.setSession('fake0', { state: 'done', status: 'idle' });
  await expect
    .poll(
      async () =>
        (await (await page.request.get(`${symbiote.url}api/hive/state`)).json()) as object,
      POLL,
    )
    .not.toHaveProperty('nucleus');
  await ask();
  await expect(question.getByRole('button', { name: 'Turn On Hive', exact: true })).toBeEnabled(
    POLL,
  );
  await expect(question.locator('.hq-r', { hasText: 'Nucleus is' })).toHaveCount(0);
  await question.getByRole('button', { name: 'Turn On Hive', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-hive', 'on');
  await expect.poll(() => starts().length, POLL).toBe(2);
  expect(symbiote.removed()).toEqual(['fake0']);
  expect(instructions(1)).toMatch(/^You are Alpha Ceph, /);
});

// V119: Settings, where Hive is turned on, has its own list in the sidebar's place, so nothing plays
// there (V86's change of the icon and the letters, decisions 730–734): the pages' next look has Alpha
// Ceph, in this window as in any other.

test('turning Hive on, the sidebar has Alpha Ceph as soon as it is shown again, still; so has a new tab', async ({
  page,
}) => {
  symbiote = await serveWithCheck();
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  await page
    .getByRole('region', { name: 'Hive mode' })
    .getByRole('button', { name: 'Turn on Hive mode' })
    .click();
  await page
    .getByRole('alertdialog', { name: 'Turn on Hive mode' })
    .getByRole('button', { name: 'Turn On Hive', exact: true })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-hive', 'on', POLL);
  // Settings' own list names it at once.
  await expect(
    page.getByRole('navigation', { name: 'Settings' }).getByRole('button', { name: 'Alpha Ceph' }),
  ).toBeVisible();
  // Its arrival over, the keys are the page's again.
  await expect(page.locator('html')).not.toHaveAttribute('data-hive-arrival', POLL);
  await page.keyboard.press('g');
  await expect(page).toHaveURL(`${symbiote.url}git`);
  const other = await page.context().newPage();
  await other.goto(`${symbiote.url}git`);
  for (const shown of [page, other]) {
    await expect(link(shown, 'Alpha Ceph').locator('.sidenav-label')).toHaveText('Alpha Ceph');
    await expect(link(shown, 'Nucleus')).toHaveCount(0);
    const moving = await shown.evaluate(
      () =>
        document
          .getAnimations()
          .filter(
            (animation) =>
              animation.playState === 'running' &&
              !!(animation.effect as KeyframeEffect | null)?.target?.closest('.sidenav-pages'),
          ).length,
    );
    expect(moving).toBe(0);
  }
  await other.close();
});
