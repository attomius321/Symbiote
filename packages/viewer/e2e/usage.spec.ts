import { expect, test, type Locator, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Each subscription's windows (V29c), at the sidebar's foot since V119: Claude Code's from a fake of
// the endpoint its /usage reads, with fake credentials; Codex's from its fake app server. Never yours.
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
const in3h = () => new Date(Date.now() + 3 * 3_600_000 + 60_000).toISOString();
const usage = (page: Page) => page.locator('.sidenav-foot').getByRole('list', { name: 'Usage' });

/** Whether a window's number is in a token's colour, resolved as the page resolves it. */
const colouredAs = (window: Locator, token: string) =>
  window.locator('b').evaluate((number, token) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${token})`;
    number.after(probe);
    const want = getComputedStyle(probe).color;
    probe.remove();
    return getComputedStyle(number).color === want;
  }, token);

test("the sidebar's foot shows each subscription's windows, what a hover says, and never the token", async ({
  page,
}) => {
  symbiote = await serveWorkspaces({
    codex: true,
    appServer: true,
    usage: {
      claude: {
        limits: [
          { kind: 'session', group: 'session', percent: 59, resets_at: in3h(), scope: null },
          { kind: 'weekly_all', group: 'weekly', percent: 84, resets_at: in3h(), scope: null },
        ],
      },
    },
  });
  const said: string[] = [];
  page.on('response', (response) => {
    if (!response.url().includes('/api/')) return;
    // A page left before its answer was read: nothing to read.
    response.text().then(
      (text) => said.push(text),
      () => undefined,
    );
  });
  await page.goto(`${symbiote.url}git`);
  const items = usage(page).getByRole('listitem');
  await expect(items).toHaveCount(2, POLL);
  const [claude, codex] = [items.nth(0), items.nth(1)];
  await expect(claude).toHaveText('Claude5 h 59 %Week 84 %');
  await expect(codex).toHaveText('Codex30 d 0 %');
  // 84 % is a warning, in its colour; 59 % is not, in the text's.
  const [low, high] = [claude.locator('.tone-ok'), claude.locator('.tone-high')];
  await expect(high).toHaveText('Week 84 %');
  await expect(low).toHaveText('5 h 59 %');
  expect(await colouredAs(low, '--text')).toBe(true);
  expect(await colouredAs(high, '--warning')).toBe(true);
  await expect(claude).toHaveAttribute(
    'data-tip',
    /^Claude Pro\n5h: 59 % used, resets in 3 h \d+ min\n/,
  );
  await expect(claude).toHaveAttribute('data-tip', /\nRead just now$/);

  // The token went to the usage endpoint only, and never to the page.
  expect(symbiote.usageRequests()).toEqual(['Bearer e2e-access-token']);
  await page.reload();
  await expect(items).toHaveCount(2, POLL);
  // From Symbiote's copy: read once in the minute.
  expect(symbiote.usageRequests()).toHaveLength(1);
  expect(said.join('\n')).not.toContain('e2e-access-token');
  expect(said.join('\n')).not.toContain('e2e-refresh-token');

  // On every page with the sidebar.
  await page.goto(`${symbiote.url}monitor`);
  await expect(usage(page).getByRole('listitem')).toHaveCount(2, POLL);
});

test('a window at its limit has its number in red', async ({ page }) => {
  symbiote = await serveWorkspaces({
    codex: true,
    appServer: true,
    usage: {
      claude: {
        limits: [
          { kind: 'session', group: 'session', percent: 100, resets_at: in3h(), scope: null },
          { kind: 'weekly_all', group: 'weekly', percent: 30, resets_at: in3h(), scope: null },
        ],
      },
    },
  });
  await page.goto(`${symbiote.url}git`);
  const claude = usage(page).getByRole('listitem').first();
  await expect(claude).toHaveText('Claude5 h 100 %Week 30 %', POLL);
  const full = claude.locator('.usage-window.tone-full');
  await expect(full).toHaveText('5 h 100 %');
  expect(await colouredAs(full, '--error')).toBe(true);
  expect(await colouredAs(claude.locator('.usage-window.tone-ok'), '--text')).toBe(true);
});

test('the plan named is the one there is now, not the one the token kept from login', async ({
  page,
}) => {
  // Upgraded to Max: Claude Code's profile says so; `auth status` still says Pro, its token's.
  symbiote = await serveWorkspaces({
    plan: 'claude_max',
    usage: {
      claude: {
        limits: [
          { kind: 'session', group: 'session', percent: 12, resets_at: in3h(), scope: null },
        ],
      },
    },
  });
  await page.goto(`${symbiote.url}git`);
  // One subscription: its windows alone, its name and its plan in the tip.
  const claude = usage(page).getByRole('listitem');
  await expect(claude).toHaveText('5 h 12 %', POLL);
  await expect(claude).toHaveAttribute('data-tip', /^Claude Max\n/);
});

test("Claude's endpoint failing before Symbiote read it: Claude left out, the rest as it is", async ({
  page,
}) => {
  symbiote = await serveWorkspaces({
    codex: true,
    appServer: true,
    usage: { claude: { error: 'overloaded' }, status: 529 },
  });
  await page.goto(`${symbiote.url}git`);
  // No read of Symbiote's yet: Claude is left out, Codex is shown.
  await expect(usage(page).getByRole('listitem')).toHaveText(['30 d 0 %'], POLL);
});

test("started while Claude's endpoint refuses: the last read Symbiote kept, its age, and why", async ({
  page,
}) => {
  const at = new Date(Date.now() - 12 * 60_000).toISOString();
  symbiote = await serveWorkspaces({
    codex: true,
    appServer: true,
    usage: {
      claude: { error: { type: 'rate_limit_error' } },
      status: 429,
      // An earlier run's, for the fake's account (it has no id).
      last: {
        account: null,
        subscription: {
          agent: 'claude',
          plan: 'Pro',
          windows: [
            { minutes: 300, usedPercent: 40, resetsAt: in3h() },
            { minutes: 10_080, usedPercent: 19, resetsAt: in3h() },
          ],
          at,
          source: 'live',
        },
      },
    },
  });
  await page.goto(`${symbiote.url}git`);
  const claude = usage(page).getByRole('listitem').first();
  await expect(claude).toHaveText('Claude5 h 40 %Week 19 %12 minutes ago', POLL);
  await expect(claude).toHaveAttribute(
    'data-tip',
    /\nRead 12 minutes ago, not since: Claude’s usage asked to wait \(429\)$/,
  );
  expect(symbiote.usageRequests()).toHaveLength(1);
});
