import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { dragTo, stops } from './stepper.js';
import { keepPageKey } from './page-key.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Settings (V28b): every agent's prompts, Symbiote's until changed, saved in the project's
// symbiote/config.json and told to the next agent — a fake Claude Code, never a real one.
let symbiote: RunningWorkspaces;
const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  // A save the page sends as it goes (the Start page's draft) has the key, as Symbiote's pages do.
  await keepPageKey(page);
});

test.afterEach(() => {
  symbiote.stop();
  expect(errors).toEqual([]);
});

const list = (page: Page) => page.getByRole('navigation', { name: 'Settings' });
const entry = (page: Page, name: string | RegExp) => list(page).getByRole('button', { name });
const agents = (page: Page) => list(page).getByRole('region', { name: 'Agents' });
/** A group of prompts under Prompts (fix/settings-page), opened when it is folded. */
const group = async (page: Page, name: string) => {
  const fold = list(page).getByRole('region', { name, exact: true });
  const head = fold.locator('.settings-fold-head');
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
  return fold;
};
/** The section open: its toolbar and its groups (V119). */
const editor = (page: Page) => page.locator('.settings-editor');
/** The section's name, the toolbar's title (V119). */
const title = (page: Page) => editor(page).getByRole('heading', { level: 1 });
/** Under it, a prompt's: whose it is, and whose words they are. */
const line = (page: Page) => editor(page).locator('.page-line');
/** A part of an agent's page: its Model, Effort or Instructions. */
const part = (page: Page, name: string) => editor(page).getByRole('region', { name });
/** The row with the file it is kept in, and what git has of it. */
const keptIn = (page: Page) => editor(page).getByRole('group', { name: 'Kept in' });
const text = (page: Page, title: string) =>
  editor(page).getByRole('textbox', { name: `${title} prompt` });
const save = (page: Page) => editor(page).getByRole('button', { name: 'Save', exact: true });
const revert = (page: Page) => editor(page).getByRole('button', { name: 'Revert', exact: true });
/** "Reset…" on the toolbar, then Reset in the question it asks. */
const reset = async (page: Page, question: string) => {
  await editor(page).getByRole('button', { name: 'Reset…', exact: true }).click();
  const asking = page.getByRole('alertdialog', { name: question });
  await asking.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(asking).toBeHidden();
};
/** Where an element's words start: its box may start before them. */
const wordsAt = (words: Locator) =>
  words.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect().x;
  });
const config = () => join(symbiote.repo, 'symbiote', 'config.json');
const prompts = () =>
  (JSON.parse(readFileSync(config(), 'utf8')) as { prompts?: Record<string, unknown> }).prompts;

const FIX = 'Fix it on {branch}.\n\n{brief}\n\nRun the tests before you say it is ready.\n\n';

test("changes the Fix prompt; the next Fix workspace's agent is told it; Reset gives Symbiote's back", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(symbiote.url);
  await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible();
  await page.keyboard.press('s');
  await expect(page).toHaveURL(`${symbiote.url}settings`);
  // Its list stands in the sidebar's place (V119): the pages come back with the page before it.
  await expect(list(page)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Pages' })).toHaveCount(0);
  // By what is set (fix/settings-page): this repository's check and Hive mode, the agents (each
  // one page of its settings; the workspaces' agents first, V110), the prompts in two folded
  // groups, the Skill library (SK1) and Appearance (V51): 11 rows, where 20 were all open before.
  await expect(list(page).getByRole('button')).toHaveCount(11);
  await expect(list(page).getByRole('heading')).toHaveText([
    'This repository',
    'Agents',
    'Prompts',
    'This machine',
  ]);
  await expect(agents(page).getByRole('button')).toHaveText([
    'Workspace Agents',
    'Nucleus',
    'Merger',
    'Scribe',
    'Suggest Settings',
  ]);
  // The first is open: the check.
  await expect(entry(page, /^Checks/)).toHaveAttribute('aria-current', 'true');
  await expect(list(page).locator('.settings-fold-head')).toHaveText(['Workspaces8', 'Reviews6']);
  // An entry's name under its group's, as the sidebar's rows stand.
  const heading = await wordsAt(list(page).getByRole('heading', { name: 'This repository' }));
  const first = await wordsAt(entry(page, /^Checks/).locator('.list-name'));
  expect(Math.abs(first - heading)).toBeLessThanOrEqual(1);

  await group(page, 'Workspaces');
  await expect(entry(page, 'Documents')).toBeVisible();
  await entry(page, 'Fix').click();
  await expect(page).toHaveURL(`${symbiote.url}settings?prompt=start.fix`);
  await expect(title(page)).toHaveText('Fix');
  await expect(line(page)).toHaveText('A workspace’s prompt, as Symbiote wrote it');
  await expect(text(page, 'Fix')).toHaveValue(/Reproduce it first, with a failing test/);
  // What git has of the file, on the file's own row (V119).
  await expect(keptIn(page)).toContainText('symbiote/config.json');
  await expect(keptIn(page)).toContainText('Written by a save; commit it to share the prompts');

  await text(page, 'Fix').fill(FIX);
  await expect(entry(page, 'Fix')).toContainText('Not saved');
  // A placeholder goes in at the cursor.
  await text(page, 'Fix').press('Control+Home');
  await editor(page).getByRole('button', { name: '{plan}' }).click();
  await expect(text(page, 'Fix')).toHaveValue(`{plan}${FIX}`);
  // The cursor after it, placed on the next frame: typing goes on from there. (Filled before that
  // frame, the text went in after `{plan}` instead of replacing it: 4 runs in 48 at 8 workers.)
  await expect
    .poll(() => text(page, 'Fix').evaluate((field: HTMLTextAreaElement) => field.selectionStart))
    .toBe('{plan}'.length);
  // Without the brief it cannot be saved.
  await text(page, 'Fix').fill('Fix it on {branch}.');
  await expect(editor(page).locator('.settings-notice')).toHaveText(
    '{brief} is missing: the agent would not be given the person’s brief, as the New Workspace page made it.',
  );
  await expect(save(page)).toBeDisabled();
  await text(page, 'Fix').fill(FIX);
  await save(page).click();
  await expect(editor(page).getByRole('status')).toHaveText(
    'Saved. Saved in symbiote/config.json, not committed: commit it to share the prompts with ' +
      'everyone who uses this repository.',
  );
  await expect(entry(page, 'Fix')).toContainText('Changed');
  await expect(line(page)).toHaveText('A workspace’s prompt, changed in this project');
  // Kept as lines, without the blank end.
  expect(prompts()).toEqual({
    start: {
      fix: ['Fix it on {branch}.', '', '{brief}', '', 'Run the tests before you say it is ready.'],
    },
  });

  // The next Fix workspace's agent is told the project's prompt.
  await page.goto(symbiote.url);
  await page.getByRole('link', { name: 'New Workspace' }).click();
  const form = page.getByRole('region', { name: 'New Workspace' });
  await form.getByRole('radio', { name: 'Fix' }).click();
  await form.getByRole('textbox', { name: 'Title' }).fill('Dates sort as text');
  await form.getByRole('textbox', { name: 'What happens' }).fill('They sort 1, 10, 2.');
  await form.getByRole('button', { name: 'Start Workspace' }).click();
  await expect(page.getByRole('status')).toContainText('Started fix/dates-sort-as-text');
  const told = symbiote.calls().at(-1)?.args.at(-1) ?? '';
  expect(told).toMatch(/^Fix it on fix\/dates-sort-as-text\.\n\n# Fix: Dates sort as text\n/);
  expect(told).toMatch(/\n\nRun the tests before you say it is ready\.\n$/);
  expect(told).not.toContain('Reproduce it first');

  // Reset: Symbiote's text again, and nothing left in the file.
  await page.goto(`${symbiote.url}settings?prompt=start.fix`);
  await reset(page, 'Reset “Fix”?');
  await expect(editor(page).getByRole('status')).toContainText('Symbiote’s text again.');
  await expect(text(page, 'Fix')).toHaveValue(/Reproduce it first/);
  expect(prompts()).toBeUndefined();
});

test('keeps drafts across prompts, asks before leaving with one, and refuses a stale save', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings?prompt=start.spike`);
  await text(page, 'Spike').fill('Spike {branch}.\n\n{brief}\n\nCommit it under spikes/.');
  await entry(page, 'Chore').click();
  await expect(text(page, 'Chore')).toHaveValue(/Keep to what is asked/);
  await entry(page, 'Spike').click();
  await expect(text(page, 'Spike')).toHaveValue(/Commit it under spikes\/\.$/);
  await expect(entry(page, 'Spike')).toContainText('Not saved');

  // Leaving with it asks first; staying keeps it. In the shell (V29a) the page is not unloaded:
  // the shell asks, in a dialog of Symbiote's own (N1c), not the browser's. By Back, which is the
  // way out since V119, and by a page's key.
  const asking = page.getByRole('alertdialog', { name: 'Leave Settings?' });
  for (const leave of [
    () => page.getByRole('button', { name: /^Back to / }).click(),
    () => page.keyboard.press('g'),
  ]) {
    await leave();
    await expect(asking).toContainText('A change is not saved.');
    await asking.getByRole('button', { name: 'Stay' }).click();
    await expect(asking).toBeHidden();
  }
  await expect(page).toHaveURL(`${symbiote.url}settings?prompt=start.spike`);
  await expect(text(page, 'Spike')).toHaveValue(/Commit it under spikes\/\.$/);

  // Changed elsewhere since the page read it: refused, read again, the draft kept, saved.
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(config(), '{\n  "prompts": { "plan": { "direct": "Just do it." } }\n}\n');
  await save(page).click();
  await expect(editor(page).getByRole('status')).toContainText(
    'symbiote/config.json changed since you opened it',
  );
  await editor(page).getByRole('button', { name: 'Read it again' }).click();
  await expect(entry(page, 'Plan Without')).toContainText('Changed');
  await expect(text(page, 'Spike')).toHaveValue(/Commit it under spikes\/\.$/);
  await save(page).click();
  await expect(editor(page).getByRole('status')).toContainText('Saved.');
  expect(prompts()).toMatchObject({
    plan: { direct: 'Just do it.' },
    start: { spike: expect.arrayContaining(['Commit it under spikes/.']) as unknown },
  });

  // Revert: the text in use again, nothing marked as not saved.
  await text(page, 'Spike').fill('Something else: {brief}');
  await revert(page).click();
  await expect(text(page, 'Spike')).toHaveValue(/Commit it under spikes\/\.$/);
  await expect(entry(page, 'Spike')).toContainText('Changed');
});

// A prebuilt agent (fix/scout-merger-scribe-settings): one entry by its name under Prebuilt
// agents, and one page for its settings: its Model, its Effort when Settings sets one, then its
// Instructions.
test('the merger’s page: its Model, Effort and Instructions; its answer format, which a project cannot change, and no placeholders', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings?prompt=merger`);
  await expect(agents(page).getByRole('button', { name: 'Merger' })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(editor(page).getByRole('heading')).toHaveText([
    'Merger',
    'How it runs',
    'This file',
    'InstructionsAs Symbiote wrote it',
    'Added after it',
    'Placeholders',
    // AR2 (decision 742): what Send to the agent types when a merge's check failed, and its
    // placeholders; the instructions have none.
    'Check failedAs Symbiote wrote it',
    'Placeholders',
  ]);
  await expect(part(page, 'Model')).toBeVisible();
  await expect(part(page, 'Effort')).toBeVisible();
  await expect(text(page, 'Instructions')).toHaveValue(
    /^You resolve merge conflicts for Symbiote\./,
  );
  await expect(text(page, 'Check failed')).toHaveValue(/^Symbiote merged \{at\} into \{into\}/);
  await expect(part(page, 'Instructions').locator('.settings-fixed pre')).toContainText(
    'Answer with one JSON object and nothing else:',
  );
  await expect(part(page, 'Instructions').getByRole('group', { name: 'None' })).toContainText(
    'The agent is given the text as it is written.',
  );
});

// V119: in a narrow window the list waits behind the toolbar's first button, as the sidebar does.
test('on a phone, the list opens over the section; a prompt or an agent picked closes it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings`);
  await expect(title(page)).toHaveText('Checks');
  const open = page.getByRole('button', { name: 'Show the sidebar' });
  await expect(list(page)).not.toBeInViewport();
  await open.click();
  await expect(list(page)).toBeInViewport();
  await group(page, 'Reviews');
  await entry(page, 'symbiote/AGENTS.md').click();
  await expect(list(page)).not.toBeInViewport();
  await expect(text(page, 'symbiote/AGENTS.md')).toHaveValue(/^# Symbiote reviews/);
  // An agent's page, its parts one under another.
  await open.click();
  await entry(page, 'Nucleus').click();
  await expect(list(page)).not.toBeInViewport();
  await expect(part(page, 'Effort').getByRole('slider', { name: 'Effort' })).toBeVisible();
  // Its system prompt since V50: the person asks in its terminal. Its name a placeholder since
  // Alpha Ceph (decision 685): Nucleus, or Alpha Ceph while Hive mode is on.
  await expect(text(page, 'Instructions')).toHaveValue(/^You are \{name\}/);
  // Nothing wider than the screen.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

// V119 (decisions 1254, 1255): one window. The list in the sidebar's place to the window's bottom,
// the section's toolbar over its groups; what is set at the left, what belongs to it at the right.
test("the window: the list in the sidebar's place, a prompt beside what is filled into it", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const near = (actual: number, expected: number) =>
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);
  const box = async (of: Locator) => {
    const found = await of.boundingBox();
    if (!found) throw new Error('no box');
    return found;
  };
  const prompt = editor(page).locator('.settings-column').first();
  const filled = editor(page).locator('.settings-column').nth(1);
  // The person's window, a laptop's, and one with room for a column only.
  for (const [width, height, columns] of [
    [2560, 1360, 2],
    [1440, 900, 2],
    [1100, 800, 1],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`${symbiote.url}settings?prompt=start.feature`);
    await expect(text(page, 'Feature')).toBeVisible();
    const sidebar = await box(page.locator('.page-sidebar'));
    const pane = await box(editor(page).locator('.pane'));
    near(sidebar.x, 0);
    near(sidebar.height, height);
    near(pane.x, sidebar.width);
    near(pane.x + pane.width, width);
    near(pane.y + pane.height, height);
    // The groups 28 px from the pane's sides, whatever its width: nothing is centred. At the right
    // the scrollbar's 10 px are part of them; the browser of these tests draws none.
    const bar = await editor(page)
      .locator('.settings-form')
      .evaluate((form: HTMLElement) => form.offsetWidth - form.clientWidth);
    const [left, right] = [await box(prompt), await box(filled)];
    const end = pane.x + pane.width - 18 - bar;
    near(left.x, pane.x + 28);
    if (columns === 2) {
      near(left.y, right.y);
      near(right.x, left.x + left.width + 36);
      near(right.x + right.width, end);
    } else {
      near(left.x + left.width, end);
      near(right.x, left.x);
      expect(right.y).toBeGreaterThan(left.y + left.height);
    }
  }
  // The list scrolls on its own when it is taller than the window: the entry open is scrolled to.
  await page.setViewportSize({ width: 1440, height: 500 });
  await page.goto(`${symbiote.url}settings?prompt=appearance`);
  await expect(entry(page, 'Appearance')).toHaveAttribute('aria-current', 'true');
  await expect(entry(page, 'Appearance')).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${symbiote.url}settings?prompt=start.feature`);
  await expect(text(page, 'Feature')).toBeVisible();
  // The open entry on a wash, the others on none.
  await expect(entry(page, 'Fix')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(entry(page, 'Feature')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

  // The section's groups, each with a line of what it is.
  await expect(title(page)).toHaveText('Feature');
  await expect(editor(page).getByRole('heading', { level: 2 })).toHaveText([
    'Prompt',
    'Placeholders',
    'This file',
  ]);
  await expect(
    editor(page).getByText('What a Feature workspace’s agent is told when it starts'),
  ).toBeVisible();
  await expect(editor(page).getByText('A click puts one at the cursor')).toBeVisible();

  // Revert and Save under the text's end, its count at their left.
  await text(page, 'Feature').fill('A feature on {branch}.\n\n{brief}');
  const area = await box(text(page, 'Feature'));
  const count = await box(editor(page).locator('.settings-size'));
  const [undo, saving] = [await box(revert(page)), await box(save(page))];
  expect(saving.y).toBeGreaterThan(area.y + area.height);
  near(saving.x + saving.width, area.x + area.width);
  near(undo.y, saving.y);
  expect(undo.x + undo.width).toBeLessThan(saving.x);
  expect(count.x + count.width).toBeLessThan(undo.x);
  await revert(page).click();

  // An agent's page: Model and Effort rows, each control at its row's end; then its Instructions.
  await agents(page).getByRole('button', { name: 'Nucleus' }).click();
  await expect(title(page)).toHaveText('Nucleus');
  // The control first: until its agent's models are read the row is its name alone.
  const field = await box(modelSelect(page));
  const name = await box(part(page, 'Model').locator('.group-name'));
  const row = await box(part(page, 'Model'));
  expect(field.x).toBeGreaterThan(name.x + name.width);
  // As far in from the row's end as the name is from its start.
  near(row.x + row.width - (field.x + field.width), name.x - row.x);
  expect(Math.abs(field.y + field.height / 2 - (row.y + row.height / 2))).toBeLessThanOrEqual(2);
  await expect(part(page, 'Instructions').getByText('Nucleus’s system prompt')).toBeVisible();
});

// V119: the entries are the sidebar's rows, without V81's icons, as drawn: a name, and what there is
// to say of it at the row's end.
test('every entry a row of one height; its mark at its end, its name whole for screen readers', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings?prompt=start.feature`);
  await expect(text(page, 'Feature')).toBeVisible();
  await group(page, 'Reviews');
  const rows = list(page).getByRole('button');
  // 9 settings, the two groups' heads, 8 prompts of workspaces and 6 of reviews.
  await expect(rows).toHaveCount(25);
  const heights = await rows.evaluateAll((all) =>
    all.map((row) => Math.round(row.getBoundingClientRect().height)),
  );
  expect(new Set(heights)).toEqual(new Set([32]));

  await entry(page, 'Changes or Comments').click();
  await text(page, 'Changes or comments').fill('Address the review.');
  const row = list(page).getByRole('button', { name: /^Changes or Comments/ });
  const mark = row.locator('.settings-mark');
  await expect(mark).toHaveText('Not saved');
  await expect(row).toHaveAccessibleName(/^Changes or Comments/);
  const [name, end, whole] = await Promise.all(
    [row.locator('.list-name'), mark, row].map((at) => at.boundingBox()),
  );
  if (!name || !end || !whole) throw new Error('no box');
  expect(end.x).toBeGreaterThanOrEqual(name.x + name.width);
  expect(whole.x + whole.width - (end.x + end.width)).toBeLessThanOrEqual(12);
});

// V51 (decision 388): the theme under an entry of its own. No intro since decision 1157.
// fix/look-pass: Skill Library's three-part control ran 6 px past the rows' edge beside a list.
test('no control runs past its row, at any width and text size', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings`);
  for (const name of ['Checks', 'Workspace Agents', 'Nucleus', 'Skill Library', 'Appearance']) {
    await entry(page, name).click();
    await expect(title(page)).toHaveText(name);
    await expect(editor(page).locator('.group-row').first()).toBeVisible();
    for (const width of [1440, 1100, 900])
      for (const size of ['default', 'large']) {
        await page.setViewportSize({ width, height: 900 });
        const past = await page.evaluate((to) => {
          document.documentElement.dataset.textSize = to;
          return [...document.querySelectorAll('.settings-form .group-row')].flatMap((row) => {
            const end =
              row.getBoundingClientRect().right - parseFloat(getComputedStyle(row).paddingRight);
            return [...row.querySelectorAll('.group-words, .group-end, .group-end *')]
              .filter(
                (part) => part.checkVisibility() && part.getBoundingClientRect().right > end + 0.5,
              )
              .map(
                (part) =>
                  `${part.className || part.tagName}: ${part.getBoundingClientRect().right - end} px`,
              );
          });
        }, size);
        expect(past, `${name}, ${width} px, ${size} text`).toEqual([]);
      }
  }
});

test('Appearance is an entry of its own: the theme, no intro; listed when the prompts cannot be read', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings`);
  await expect(title(page)).toHaveText('Checks');
  await list(page)
    .getByRole('region', { name: 'This machine' })
    .getByRole('button', { name: 'Appearance' })
    .click();
  await expect(page).toHaveURL(`${symbiote.url}settings?prompt=appearance`);
  await expect(title(page)).toHaveText('Appearance');
  const theme = editor(page).getByRole('group', { name: 'Theme' });
  await expect(theme.getByRole('button')).toHaveText(['Light', 'Dark', 'Auto']);
  await expect(theme.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
  await theme.getByRole('button', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(editor(page).getByRole('button', { name: 'Play the intro' })).toHaveCount(0);

  // Without the prompts, the settings that are not prompts are still listed (the check first,
  // open), and Appearance opens.
  await page.route('**/api/settings/prompts', (route) =>
    route.fulfill({ status: 500, body: 'broken' }),
  );
  await page.goto(`${symbiote.url}settings`);
  await expect(page.getByRole('alert')).toContainText('The prompts could not be read');
  await expect(list(page).getByRole('heading')).toHaveText([
    'This repository',
    // The agents' permission mode is no prompt (V110).
    'Agents',
    'This machine',
  ]);
  await expect(title(page)).toHaveText('Checks');
  await entry(page, 'Appearance').click();
  await expect(theme.getByRole('button', { name: 'Light' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

// V119 (decisions 1258, 1259): the accent and the side of the window's buttons are this machine's,
// kept by the server for its other windows; shown at once, and taken back when they cannot be kept.
test('Appearance: the accent and the window buttons, kept for this machine; refused, the look before', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings?prompt=appearance`);
  const accents = editor(page).getByRole('group', { name: 'Accent colour' });
  await expect(accents.getByRole('button')).toHaveCount(7);
  const accent = (name: string) => accents.getByRole('button', { name, exact: true });
  await expect(accent('Blue')).toHaveAttribute('aria-pressed', 'true');
  const primary = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--primary'));
  const blue = await primary();
  await accent('Green').click();
  await expect(accent('Green')).toHaveAttribute('aria-pressed', 'true');
  await expect(accent('Blue')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'green');
  expect(await primary()).not.toBe(blue);
  const buttons = editor(page).getByRole('group', { name: 'Window buttons' });
  await buttons.getByRole('button', { name: 'Right' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-buttons', 'right');

  // The server has them: another visit opens with them, before a line of the page has run.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'green');
  await expect(accent('Green')).toHaveAttribute('aria-pressed', 'true');
  await expect(buttons.getByRole('button', { name: 'Right' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.route('**/api/appearance', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 500, json: { error: 'the disk is full' } })
      : route.fallback(),
  );
  await accent('Purple').click();
  await expect(page.getByRole('alert')).toHaveText('It could not be kept: the disk is full');
  await expect(accent('Green')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'green');
});

// Nucleus's effort (fix/scout-effort-level): `scout.effort` in the project's config, the level each
// conversation starts at, set on a stepper of Nucleus's agent's levels and saved when let go.
test('Nucleus’s page: its Model, Effort and Instructions; the effort a stepper of Claude Code’s levels, saved in symbiote/config.json when let go', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  // Null while the server writes it: it truncates the file, then writes it.
  const nucleus = () => {
    try {
      return (JSON.parse(readFileSync(config(), 'utf8')) as { nucleus?: Record<string, unknown> })
        .nucleus;
    } catch {
      return null;
    }
  };
  await page.goto(`${symbiote.url}settings`);
  await agents(page).getByRole('button', { name: 'Nucleus' }).click();
  await expect(page).toHaveURL(`${symbiote.url}settings?prompt=nucleus`);
  await expect(editor(page).getByRole('heading')).toHaveText([
    'Nucleus',
    'How it runs',
    'This file',
    'InstructionsAs Symbiote wrote it',
    // {name} since Alpha Ceph (decision 685).
    'Placeholders',
  ]);
  await expect(part(page, 'Model')).toBeVisible();
  const effort = part(page, 'Effort').getByRole('slider', { name: 'Effort' });
  await expect(effort).toHaveAttribute('aria-valuetext', 'Claude Code’s default');
  await expect(stops(effort)).toHaveText(['Default', 'Low', 'Medium', 'High', 'xHigh', 'Max']);
  await dragTo(page, effort, 3);
  await expect(effort).toHaveAttribute('aria-valuetext', 'high');
  await expect(part(page, 'Effort').getByRole('status')).toContainText('Saved.');
  await expect.poll(nucleus).toEqual({ effort: 'high' });
  // A key steps one level, and saves it; the page reads the prompts' version again after.
  const reread = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/settings/prompts') && response.request().method() === 'GET',
  );
  await effort.press('ArrowLeft');
  await expect.poll(nucleus).toEqual({ effort: 'medium' });
  await reread;
  // So the Instructions saved after, on the same page, are not refused as changed since.
  await text(page, 'Instructions').fill('Answer briefly.');
  await save(page).click();
  await expect(part(page, 'Instructions').getByRole('status')).toContainText('Saved.');
  expect(prompts()).toEqual({ nucleus: 'Answer briefly.' });
  await expect(agents(page).getByRole('button', { name: 'Nucleus' })).toContainText('Changed');
  // Its address opens it, as saved.
  await page.reload();
  await expect(effort).toHaveAttribute('aria-valuetext', 'medium');
  await expect(text(page, 'Instructions')).toHaveValue('Answer briefly.');
  // The agent's own default: the key goes, the rest stays.
  await effort.press('Home');
  await expect.poll(nucleus).toBeUndefined();
  expect(prompts()).toEqual({ nucleus: 'Answer briefly.' });
});

// The merger's effort (V46d): `merge.effort`, the level each merger agent's run is asked at, on
// the same stepper as Nucleus's, on the merger's page.
test('the merger’s effort: a stepper of its agent’s levels, saved as merge.effort when let go', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(config(), '{ "merge": { "checks": ["pnpm check"] } }\n');
  // Null while the server writes it.
  const merge = () => {
    try {
      return (JSON.parse(readFileSync(config(), 'utf8')) as { merge?: Record<string, unknown> })
        .merge;
    } catch {
      return null;
    }
  };
  await page.goto(`${symbiote.url}settings`);
  await agents(page).getByRole('button', { name: 'Merger' }).click();
  await expect(page).toHaveURL(`${symbiote.url}settings?prompt=merger`);
  const effort = part(page, 'Effort').getByRole('slider', { name: 'Effort' });
  await expect(effort).toHaveAttribute('aria-valuetext', 'Claude Code’s default');
  await expect(stops(effort)).toHaveText(['Default', 'Low', 'Medium', 'High', 'xHigh', 'Max']);
  await dragTo(page, effort, 3);
  await expect(effort).toHaveAttribute('aria-valuetext', 'high');
  await expect(part(page, 'Effort').getByRole('status')).toHaveText(
    'Saved. The merger agent’s next run is asked at high.',
  );
  // Beside the merge's other settings, which stay.
  await expect.poll(merge).toEqual({ checks: ['pnpm check'], effort: 'high' });
  await page.reload();
  await expect(effort).toHaveAttribute('aria-valuetext', 'high');
  await effort.press('Home');
  await expect.poll(merge).toEqual({ checks: ['pnpm check'] });
  // A level its agent does not list is said.
  writeFileSync(config(), '{ "merge": { "effort": "ultra" } }\n');
  await page.reload();
  await expect(part(page, 'Effort').getByRole('alert')).toHaveText(
    'merge.effort is ultra, which Claude Code does not list: the merger runs it at its default.',
  );
});

test('Nucleus’s effort: a level its agent does not list is said, and Nucleus starts at the agent’s default', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(config(), '{ "nucleus": { "effort": "ultra" } }\n');
  await page.goto(`${symbiote.url}settings?prompt=nucleus`);
  await expect(part(page, 'Effort').getByRole('alert')).toHaveText(
    'nucleus.effort is ultra, which Claude Code does not list: Nucleus starts it at its default.',
  );
  await expect(part(page, 'Effort').getByRole('slider', { name: 'Effort' })).toHaveAttribute(
    'aria-valuetext',
    'Claude Code’s default',
  );
});

// Nucleus's, Scribe's and the merger's model (V47): from their agent's own list, saved in the
// project's config when picked; their Effort follows it.
const section =
  <T>(name: string) =>
  (): T | null | undefined => {
    try {
      return (JSON.parse(readFileSync(config(), 'utf8')) as Record<string, T>)[name];
    } catch {
      // Null while the server writes it.
      return null;
    }
  };
const modelSelect = (page: Page) => part(page, 'Model').getByRole('combobox', { name: 'Model' });

test('Nucleus’s model: Claude Code’s own list, saved as nucleus.model when picked; the Effort beside it and the next conversation follow it', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const nucleus = section<Record<string, unknown>>('nucleus');
  await page.goto(`${symbiote.url}settings`);
  await agents(page).getByRole('button', { name: 'Nucleus' }).click();
  await expect(page).toHaveURL(`${symbiote.url}settings?prompt=nucleus`);
  await expect(modelSelect(page).locator('option')).toHaveText([
    'Claude Code’s default',
    'Opus 5.5',
    'Sonnet 5.5',
    'Haiku 4.5',
    'Opus 4.6',
  ]);
  // xhigh, on Claude Code's default model.
  const effort = part(page, 'Effort').getByRole('slider', { name: 'Effort' });
  await dragTo(page, effort, 4);
  await expect.poll(nucleus).toEqual({ effort: 'xhigh' });
  await modelSelect(page).selectOption({ label: 'Opus 4.6' });
  await expect(part(page, 'Model').getByRole('status')).toHaveText(
    'Saved. Nucleus’s next conversation starts on Opus 4.6.',
  );
  await expect.poll(nucleus).toEqual({ effort: 'xhigh', model: 'claude-opus-4-6' });
  await expect(part(page, 'Model').locator('.group-about')).toHaveText(
    'Best for everyday, complex tasks',
  );
  // The Effort beside it follows at once: Opus 4.6 has no xhigh, so Nucleus starts at the default.
  await expect(stops(effort)).toHaveText(['Default', 'Low', 'Medium', 'High', 'Max']);
  await expect(effort).toHaveAttribute('aria-valuetext', 'Claude Code’s default');
  await expect(part(page, 'Effort').getByRole('alert')).toHaveText(
    'nucleus.effort is xhigh, which Claude Code does not list: Nucleus starts it at its default.',
  );
  // The next conversation starts on it, opened with the page (V50), and its line says so (V78).
  await page.goto(`${symbiote.url}nucleus`);
  const nucleusPage = page.getByRole('region', { name: 'Nucleus' });
  await expect
    .poll(() => symbiote.calls().find((call) => call.args.includes('Nucleus'))?.args ?? [])
    .toEqual(expect.arrayContaining(['--model', 'claude-opus-4-6']));
  await expect(nucleusPage.locator('.page-line')).toContainText('with Claude Code on Opus 4.6');
  // Back to the default: the key goes.
  await page.goto(`${symbiote.url}settings?prompt=nucleus`);
  await expect(modelSelect(page)).toHaveValue('claude-opus-4-6');
  await modelSelect(page).selectOption({ label: 'Claude Code’s default' });
  await expect.poll(nucleus).toEqual({ effort: 'xhigh' });
});

test('the merger’s model: Symbiote’s sonnet named as its default; merge.model saved, one written by hand said', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(config(), '{ "merge": { "checks": ["pnpm check"] } }\n');
  const merge = section<Record<string, unknown>>('merge');
  await page.goto(`${symbiote.url}settings?prompt=merger`);
  await expect(modelSelect(page).locator('option').first()).toHaveText(
    'Symbiote’s default (Sonnet 5.5)',
  );
  await modelSelect(page).selectOption({ label: 'Opus 5.5' });
  await expect(part(page, 'Model').getByRole('status')).toHaveText(
    'Saved. The merger agent’s next run is asked on Opus 5.5.',
  );
  await expect.poll(merge).toEqual({ checks: ['pnpm check'], model: 'opus' });
  // A full name Claude Code takes but does not list: passed as written (decision 343), and said.
  writeFileSync(config(), '{ "merge": { "model": "claude-sonnet-4-5-20250929" } }\n');
  await page.reload();
  await expect(part(page, 'Model').getByRole('alert')).toHaveText(
    'merge.model is claude-sonnet-4-5-20250929, which Claude Code does not list: the merger asks on it as written.',
  );
});

// Scribe's effort (fix/scribe-effort-level): `scribe.effort`, the level each of its conversations
// starts at, as Nucleus's.
test('Scribe’s page: its Model, Effort and Instructions; saved as scribe.model and scribe.effort', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const scribe = section<Record<string, unknown>>('scribe');
  await page.goto(`${symbiote.url}settings`);
  await agents(page).getByRole('button', { name: 'Scribe' }).click();
  await expect(page).toHaveURL(`${symbiote.url}settings?prompt=scribe`);
  await expect(editor(page).getByRole('heading')).toHaveText([
    'Scribe',
    'How it runs',
    'This file',
    'InstructionsAs Symbiote wrote it',
    'Placeholders',
    // What its {library} becomes when a skill library is set (SK1).
    'LibraryAs Symbiote wrote it',
    'Placeholders',
  ]);
  await modelSelect(page).selectOption({ label: 'Sonnet 5.5' });
  await expect.poll(scribe).toEqual({ model: 'sonnet' });
  const effort = part(page, 'Effort').getByRole('slider', { name: 'Effort' });
  await expect(effort).toHaveAttribute('aria-valuetext', 'Claude Code’s default');
  await expect(stops(effort)).toHaveText(['Default', 'Low', 'Medium', 'High', 'xHigh', 'Max']);
  await dragTo(page, effort, 3);
  await expect(part(page, 'Effort').getByRole('status')).toHaveText(
    'Saved. Scribe’s next conversation starts at high.',
  );
  await expect.poll(scribe).toEqual({ model: 'sonnet', effort: 'high' });
  // Nucleus's is not Scribe's.
  await expect.poll(section('nucleus')).toBeUndefined();
  await page.reload();
  await expect(effort).toHaveAttribute('aria-valuetext', 'high');
  // Home: the agent's own, and the key goes.
  await effort.press('Home');
  await expect.poll(scribe).toEqual({ model: 'sonnet' });
  // One its agent does not list: said, and Scribe starts at the agent's default.
  writeFileSync(config(), '{ "scribe": { "effort": "ultra" } }\n');
  await page.reload();
  await expect(part(page, 'Effort').getByRole('alert')).toHaveText(
    'scribe.effort is ultra, which Claude Code does not list: Scribe starts it at its default.',
  );
  await expect(effort).toHaveAttribute('aria-valuetext', 'Claude Code’s default');
});

// The advisor's model and level on each agent (V75c, decision 556): Suggest Settings' page, a
// section for Claude Code and one for Codex above its instructions, saved as advisor.<agent>; the
// next suggestion runs on them.
test("Suggest Settings' page: a Model and an Effort for each agent, saved as advisor.<agent>; the next suggestion asks on them", async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ codex: true, appServer: true });
  const advisor = section<Record<string, unknown>>('advisor');
  await page.goto(`${symbiote.url}settings`);
  await entry(page, 'Suggest Settings').click();
  await expect(page).toHaveURL(`${symbiote.url}settings?prompt=advisor`);
  await expect(editor(page).getByRole('heading')).toHaveText([
    'Suggest Settings',
    'Claude Code',
    'Codex',
    'InstructionsAs Symbiote wrote it',
    'Placeholders',
    'This file',
  ]);
  const claude = editor(page).getByRole('region', { name: 'Claude Code' });
  const codex = editor(page).getByRole('region', { name: 'Codex' });
  const model = (agent: Locator) => agent.getByRole('combobox', { name: 'Model' });
  const effort = (agent: Locator) => agent.getByRole('slider', { name: 'Effort' });
  // Codex lists its small model: Symbiote's default, at Symbiote's low.
  await expect(model(codex).locator('option')).toHaveText([
    'Symbiote’s default (GPT-6-Luna)',
    'GPT-6-Luna',
    'GPT-5.6-Terra',
    'GPT-5.6-Luna',
  ]);
  await expect(effort(codex)).toHaveAttribute('aria-valuetext', 'Symbiote’s default (low)');
  // This Claude Code lists no Haiku 5.5: the advisor asks on its default model.
  await expect(model(claude).locator('option').first()).toHaveText('Claude Code’s default');
  await expect(effort(claude)).toHaveAttribute('aria-valuetext', 'Claude Code’s default');

  await model(claude).selectOption({ label: 'Sonnet 5.5' });
  await expect(claude.getByRole('region', { name: 'Model' }).getByRole('status')).toHaveText(
    'Saved. With Claude Code picked, Suggest Settings asks Sonnet 5.5.',
  );
  await expect.poll(advisor).toEqual({ claude: { model: 'sonnet' } });
  // On Sonnet 5.5, Symbiote's low is the default level.
  await expect(effort(claude)).toHaveAttribute('aria-valuetext', 'Symbiote’s default (low)');
  await dragTo(page, effort(claude), 2);
  await expect(claude.getByRole('region', { name: 'Effort' }).getByRole('status')).toHaveText(
    'Saved. With Claude Code picked, Suggest Settings asks at medium.',
  );
  await expect.poll(advisor).toEqual({ claude: { model: 'sonnet', effort: 'medium' } });
  await model(codex).selectOption({ label: 'GPT-5.6-Terra' });
  await expect.poll(advisor).toEqual({
    claude: { model: 'sonnet', effort: 'medium' },
    codex: { model: 'gpt-5.6-terra' },
  });
  await expect(stops(effort(codex))).toHaveText([
    'Default',
    'Low',
    'Medium',
    'High',
    'xHigh',
    'Max',
    'Ultra',
  ]);
  await page.reload();
  await expect(model(claude)).toHaveValue('sonnet');
  await expect(effort(claude)).toHaveAttribute('aria-valuetext', 'medium');

  // The next suggestion with Claude Code asks Sonnet 5.5 at medium, and says so.
  symbiote.advise({ model: 'opus', effort: 'high', planFirst: true, why: 'A migration.' });
  await page.goto(`${symbiote.url}start`);
  const start = page.getByRole('region', { name: 'New Workspace' });
  await start.getByRole('textbox', { name: 'Title' }).fill('Move workspace records to SQLite');
  await start.getByRole('textbox', { name: 'Goal' }).fill('Move the records to one database.');
  await start.getByRole('button', { name: 'Suggest Settings' }).click();
  await expect(start.locator('.start-proposal')).toContainText(
    'Sonnet 5.5 suggests Opus 5.5 at high effort, plan first',
  );
  expect(symbiote.adviceCalls()[0]?.args.slice(0, 5)).toEqual([
    '-p',
    '--model',
    'sonnet',
    '--effort',
    'medium',
  ]);

  // Back to Symbiote's: the keys go. A model written by hand that Claude Code does not list is said.
  await page.goto(`${symbiote.url}settings?prompt=advisor`);
  await model(claude).selectOption({ label: 'Claude Code’s default' });
  await effort(claude).press('Home');
  await model(codex).selectOption({ label: 'Symbiote’s default (GPT-6-Luna)' });
  await expect.poll(advisor).toBeUndefined();
  writeFileSync(config(), '{ "advisor": { "claude": { "model": "gpt-6-luna" } } }\n');
  await page.reload();
  await expect(claude.getByRole('region', { name: 'Model' }).getByRole('alert')).toHaveText(
    'advisor.claude.model is gpt-6-luna, which Claude Code does not list: Suggest Settings asks on the default.',
  );
});

// fix/flaky-e2e-specs: the Effort was drawn anew when its model's save was answered, and the focus
// on it went with the old one: a key pressed then reached nothing, and the level stayed saved (the
// test above under load: advisor.claude.effort still in the config after Home).
test("an agent's Effort keeps the focus when its model's save is answered: a key then still saves", async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ codex: true, appServer: true });
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(
    config(),
    JSON.stringify({ advisor: { claude: { model: 'sonnet', effort: 'medium' } } }),
  );
  const advisor = section<Record<string, unknown>>('advisor');
  await page.goto(`${symbiote.url}settings?prompt=advisor`);
  const claude = editor(page).getByRole('region', { name: 'Claude Code' });
  const effort = claude.getByRole('slider', { name: 'Effort' });
  await expect(effort).toHaveAttribute('aria-valuetext', 'medium');
  // The model's answer held until the Effort has the focus, as under load.
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/api/workspaces/advisor/claude/model', async (route) => {
    const response = await route.fetch();
    await held;
    await route.fulfill({ response });
  });
  await claude.getByRole('combobox', { name: 'Model' }).selectOption({
    label: 'Claude Code’s default',
  });
  await effort.focus();
  answer();
  await expect(claude.getByRole('region', { name: 'Model' }).getByRole('status')).toHaveText(
    'Saved. With Claude Code picked, Suggest Settings asks Claude Code’s default.',
  );
  await expect(effort).toBeFocused();
  await page.keyboard.press('Home');
  await expect.poll(advisor).toBeUndefined();
  await expect(effort).toHaveAttribute('aria-valuetext', 'Claude Code’s default');
});

// fix/flaky-e2e-specs: a model's save, answered after the person had moved the Effort, put the
// level that answer had read back on the stepper, though the move's own save had cleared it (the
// advisor test above under load: "asks at medium" saved again, advisor.claude.effort kept).
test("an agent's Effort keeps the level just picked when an older model's answer comes after", async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ codex: true, appServer: true });
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(
    config(),
    JSON.stringify({ advisor: { claude: { model: 'sonnet', effort: 'medium' } } }),
  );
  const advisor = section<Record<string, unknown>>('advisor');
  await page.goto(`${symbiote.url}settings?prompt=advisor`);
  const claude = editor(page).getByRole('region', { name: 'Claude Code' });
  const effort = claude.getByRole('slider', { name: 'Effort' });
  await expect(effort).toHaveAttribute('aria-valuetext', 'medium');
  // Both saves reach the server at once; their answers are held, then given model first.
  const answers: Record<string, () => void> = {};
  const answered = (name: string) =>
    new Promise<void>((resolve) => {
      answers[name] = resolve;
    });
  const gates = { model: answered('model'), effort: answered('effort') };
  const reached: string[] = [];
  await page.route('**/api/workspaces/advisor/claude/*', async (route) => {
    const name = route.request().url().split('/').pop() as 'model' | 'effort';
    if (route.request().method() !== 'POST' || !(name in gates)) return route.continue();
    const response = await route.fetch();
    reached.push(name);
    await gates[name];
    await route.fulfill({ response });
  });
  await claude.getByRole('combobox', { name: 'Model' }).selectOption({
    label: 'Claude Code’s default',
  });
  await expect.poll(() => reached).toEqual(['model']);
  await effort.press('Home');
  await expect.poll(() => reached).toEqual(['model', 'effort']);
  answers.model?.();
  await expect(claude.getByRole('region', { name: 'Model' }).getByRole('status')).toHaveText(
    'Saved. With Claude Code picked, Suggest Settings asks Claude Code’s default.',
  );
  answers.effort?.();
  await expect(effort).toHaveAttribute('aria-valuetext', 'Claude Code’s default');
  // Left, the stepper saves nothing more.
  await page.locator('body').click({ position: { x: 600, y: 1 } });
  await expect.poll(advisor).toBeUndefined();
});

// fix/settings-page: the check, one for the merger and Hive, set from Settings in both modes.
const command = (page: Page, n: number) =>
  editor(page).getByRole('textbox', { name: `Command ${n}` });
const merge = () =>
  (JSON.parse(readFileSync(config(), 'utf8')) as { merge?: Record<string, unknown> }).merge;
const setHive = (page: Page, on: boolean) =>
  page.evaluate(async (on) => {
    const response = await fetch('/api/hive', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
      body: JSON.stringify({ on }),
    });
    if (!response.ok) throw new Error(await response.text());
  }, on);

test('the check: set from Settings as merge.checks, kept, shown on the Hive page; Reset removes it', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings`);
  // This repository first, the check its first entry: opened by default.
  const repository = list(page).getByRole('region', { name: 'This repository' });
  await expect(repository.getByRole('button')).toHaveText([/^Checks/, /^Hive Mode/]);
  await expect(entry(page, /^Checks/)).toHaveAttribute('aria-current', 'true');
  // The callers fixture has no check to find: none, said in the list and on the page.
  await expect(entry(page, /^Checks/)).toContainText('None');
  await expect(title(page)).toHaveText('Checks');
  await expect(editor(page)).toContainText('None are set or found');
  await expect(editor(page).getByRole('button', { name: 'Reset…' })).toHaveCount(0);
  await expect(save(page)).toBeDisabled();

  await command(page, 1).fill('git diff --check');
  // Enter adds a command after it, and what is typed right on is that one's (V119: the focus moved
  // a frame later, and the first letters went to the command before it).
  await command(page, 1).press('Enter');
  await page.keyboard.type('test -f README.md');
  await expect(command(page, 1)).toHaveValue('git diff --check');
  await expect(command(page, 2)).toHaveValue('test -f README.md');
  await expect(command(page, 2)).toBeFocused();
  await expect(entry(page, /^Checks/)).toContainText('Not saved');
  // The buttons under the list act on the command picked.
  await editor(page).getByRole('button', { name: 'Move command 2 up' }).click();
  await expect(command(page, 1)).toHaveValue('test -f README.md');
  await expect(command(page, 2)).toHaveValue('git diff --check');
  await save(page).click();
  await expect(editor(page).getByRole('status')).toHaveText(
    'Saved. The next merge runs these 2 commands.',
  );
  expect(merge()).toEqual({ checks: ['test -f README.md', 'git diff --check'] });
  // The project's own: what Reset takes away.
  await expect(editor(page).getByRole('button', { name: 'Reset…' })).toBeEnabled();
  await expect(entry(page, /^Checks/)).not.toContainText('Not saved');

  // Kept: read again on a reload.
  await page.reload();
  await expect(command(page, 1)).toHaveValue('test -f README.md');
  // Hive Mode's section shows it, from merge.checks, and opens this one.
  await entry(page, 'Hive Mode').click();
  const row = editor(page).getByRole('group', { name: 'The check' });
  await expect(row).toContainText('from merge.checks');
  await expect(row.locator('code')).toHaveText(['test -f README.md', 'git diff --check']);
  await row.getByRole('link', { name: 'Open Checks' }).click();
  await expect(page).toHaveURL(/\?prompt=checks$/);
  await expect(title(page)).toHaveText('Checks');

  // A command removed, then the change taken back: nothing saved.
  await command(page, 2).click();
  await editor(page).getByRole('button', { name: 'Remove command 2' }).click();
  await expect(command(page, 2)).toHaveCount(0);
  await revert(page).click();
  await expect(command(page, 2)).toHaveValue('git diff --check');

  // Reset asks first; then merge.checks leaves the file, and none is found again.
  await reset(page, 'Reset the checks?');
  await expect(editor(page).getByRole('status')).toHaveText(
    'Reset. None are found, so a merge waits for you to land it.',
  );
  expect(merge()).toBeUndefined();
  await expect(entry(page, /^Checks/)).toContainText('None');
});

// V119's list box: one command is picked, by a click on its row, the arrows or the focus, and the
// buttons under the list add after it, take it out and move it.
test('the checks: the arrows pick a command, the buttons under the list act on it', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(config(), '{ "merge": { "checks": ["one", "two", "three"] } }\n');
  await page.goto(`${symbiote.url}settings?prompt=checks`);
  const commands = () =>
    editor(page)
      .locator('.checks-command')
      .evaluateAll((all) => all.map((field) => (field as HTMLInputElement).value));
  const button = (name: string) => editor(page).getByRole('button', { name, exact: true });
  await expect.poll(commands).toEqual(['one', 'two', 'three']);
  // Nothing picked: there is nothing to take out or to move.
  await expect(button('Remove the command')).toBeDisabled();
  await expect(button('Move the command up')).toBeDisabled();

  // A click on the row's number picks it, as one on its text does.
  await editor(page).locator('.checks-step').first().click();
  await expect(command(page, 1)).toBeFocused();
  await expect(button('Move command 1 up')).toBeDisabled();
  await page.keyboard.press('ArrowDown');
  await expect(command(page, 2)).toBeFocused();
  await button('Move command 2 down').click();
  expect(await commands()).toEqual(['one', 'three', 'two']);
  // Still the one picked, where it went.
  await expect(button('Move command 3 down')).toBeDisabled();
  await button('Remove command 3').click();
  expect(await commands()).toEqual(['one', 'three']);
  await expect(command(page, 2)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(command(page, 1)).toBeFocused();
  await button('Add a command').click();
  await page.keyboard.type('between');
  expect(await commands()).toEqual(['one', 'between', 'three']);
});

test('in Hive mode, the same list: the check under This repository, Alpha Ceph and the reviewer among the agents, prompts in groups that fold', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings?prompt=checks`);
  await command(page, 1).fill('git diff --check');
  await save(page).click();
  await expect(editor(page).getByRole('status')).toContainText('Saved.');
  await setHive(page, true);
  await page.reload();

  await expect(list(page).getByRole('heading', { level: 2 })).toHaveText([
    'This repository',
    'Agents',
    'Prompts',
    'This machine',
  ]);
  await expect(
    list(page).getByRole('region', { name: 'This repository' }).getByRole('button'),
  ).toHaveText([/^Checks/, /^Hive ModeOn/]);
  await expect(list(page).getByRole('region', { name: 'Agents' }).getByRole('button')).toHaveText([
    'Workspace Agents',
    'Alpha Ceph',
    'Merger',
    'Scribe',
    'Reviewer',
    'Suggest Settings',
  ]);
  // The prompts' groups folded, Hive's first; the open entry's group opens with it.
  const prompts = list(page).getByRole('region', { name: 'Prompts' });
  const heads = prompts.locator('.settings-fold-head');
  await expect(heads).toHaveText(['Hive15', 'Workspaces8', 'Reviews6']);
  await expect(heads.first()).toHaveAttribute('aria-expanded', 'false');
  await heads.first().click();
  await expect(heads.first()).toHaveAttribute('aria-expanded', 'true');
  await prompts.getByRole('button', { name: 'Check Failed' }).click();
  await expect(title(page)).toHaveText('Check Failed');
  await expect(line(page)).toHaveText('Hive’s prompt, as Symbiote wrote it');
  // The fold is kept: open after a reload.
  await page.reload();
  await expect(heads.first()).toHaveAttribute('aria-expanded', 'true');

  // The page says Hive runs it on every commit.
  await entry(page, /^Checks/).click();
  await expect(editor(page)).toContainText('Hive runs them in this order on every commit');

  // The filter: a setting's config key, a theme, nothing.
  const find = list(page).getByRole('searchbox', { name: 'Find a setting' });
  await find.fill('theme');
  await expect(list(page).getByRole('button')).toHaveText(['Appearance']);
  await find.fill('check');
  await expect(list(page).locator('li button')).toHaveText([/^Checks/, 'Merger', 'Check Failed']);
  await find.fill('zzz');
  await expect(list(page).getByRole('status')).toHaveText('No setting matches “zzz”.');
  await find.press('Escape');
  await expect(find).toHaveValue('');
  await setHive(page, false);
});

// V110 (decisions 1090, 1091): the agents' permission mode, `agent.permissionMode`, the first
// choice of every start; a start's own pick holds for that start only.
test("Workspace Agents: the permission mode saved as agent.permissionMode, every start's first choice; a draft's own pick for that start only", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  // Null while the server writes it: it truncates the file, then writes it.
  const agent = () => {
    try {
      return (JSON.parse(readFileSync(config(), 'utf8')) as { agent?: Record<string, unknown> })
        .agent;
    } catch {
      return null;
    }
  };
  await page.goto(`${symbiote.url}settings`);
  await agents(page).getByRole('button', { name: 'Workspace Agents' }).click();
  await expect(page).toHaveURL(`${symbiote.url}settings?prompt=workspace-agents`);
  await expect(editor(page).getByRole('heading')).toHaveText(['Workspace Agents', 'Permissions']);
  const modes = editor(page).getByRole('radiogroup', { name: 'Permissions' });
  const mode = (name: string) => modes.getByRole('radio', { name, exact: true });
  // Ask with no key (no file here); each mode's sentence beside it, as its description.
  expect(agent() ?? undefined).toBeUndefined();
  await expect(mode('Ask')).toBeChecked();
  await expect(mode('Ask')).toHaveAccessibleDescription(
    'Asks before every edit, and before commands your settings do not allow.',
  );
  await expect(mode('Accept edits')).toHaveAccessibleDescription(
    'Edits freely and runs file commands (rm, mv, cp, sed…) unasked; asks for other commands.',
  );
  await expect(mode('Auto')).toHaveAccessibleDescription(
    'Claude decides what is safe: it approves routine actions and checks in on risky ones.',
  );
  // Picked, saved; the prompts' version read again after, as an agent page's save.
  const reread = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/settings/prompts') && response.request().method() === 'GET',
  );
  await mode('Auto').check();
  await expect(part(page, 'Permissions').getByRole('status')).toHaveText(
    'Saved. Workspaces started from now on run in Auto, unless a start picks another mode.',
  );
  await expect.poll(agent).toEqual({ permissionMode: 'auto' });
  await reread;
  await page.reload();
  await expect(mode('Auto')).toBeChecked();

  // The Start page's first choice, and the mode its start runs in.
  const start = page.getByRole('region', { name: 'New Workspace' });
  const permissions = start.getByLabel('Permissions');
  const begin = async (what: string) => {
    await page.goto(`${symbiote.url}git`);
    await page.getByRole('link', { name: 'New Workspace' }).click();
    await start.getByRole('textbox', { name: 'Title' }).fill(what);
    await start.getByRole('textbox', { name: 'Goal' }).fill(what);
  };
  await begin('Add a half function');
  await expect(permissions.locator('option:checked')).toHaveText('Auto');
  expect(await permissions.getAttribute('data-tip')).toContain('Settings, Workspace Agents');
  await start.getByRole('button', { name: 'Start Workspace' }).click();
  await expect(start).toBeHidden();
  expect(symbiote.calls()[0]?.args).toEqual(expect.arrayContaining(['--permission-mode', 'auto']));

  // A draft's own pick holds for its start, whatever Settings says meanwhile.
  await begin('Add a third function');
  await permissions.selectOption({ label: 'Accept edits' });
  await start.getByRole('textbox', { name: 'Title' }).press('Escape');
  await expect(start).toBeHidden();
  await page.goto(`${symbiote.url}settings?prompt=workspace-agents`);
  await mode('Ask').check();
  await expect.poll(agent).toEqual({ permissionMode: 'default' });
  await page.goto(`${symbiote.url}git`);
  await page.getByRole('link', { name: 'New Workspace' }).click();
  await expect(permissions.locator('option:checked')).toHaveText('Accept edits');
  await start.getByRole('button', { name: 'Start Workspace' }).click();
  await expect(start).toBeHidden();
  expect(symbiote.calls()[1]?.args).toEqual(
    expect.arrayContaining(['--permission-mode', 'acceptEdits']),
  );
  // That pick went with its start: the next one starts at Settings' Ask.
  await page.goto(`${symbiote.url}git`);
  await page.getByRole('link', { name: 'New Workspace' }).click();
  await expect(permissions.locator('option:checked')).toHaveText('Ask');
});

test('Workspace Agents: a save that fails says why, and the mode saved before stays', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.route('**/api/settings/agent', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 500, json: { error: 'the disk is full' } })
      : route.fallback(),
  );
  await page.goto(`${symbiote.url}settings?prompt=workspace-agents`);
  const modes = editor(page).getByRole('radiogroup', { name: 'Permissions' });
  await modes.getByRole('radio', { name: 'Auto', exact: true }).click();
  await expect(part(page, 'Permissions').getByRole('status')).toHaveText('the disk is full');
  await expect(modes.getByRole('radio', { name: 'Ask', exact: true })).toBeChecked();
});

test('before your review: what agents change is checked, and they add tests first, each a switch (V120)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  // This machine may have no sandbox (CI's): said in the next test.
  await page.route('**/api/settings/to-check', async (route) => {
    const response = await route.fetch();
    const setting = (await response.json()) as { why?: string };
    delete setting.why;
    return route.fulfill({ response, json: setting });
  });
  await page.goto(`${symbiote.url}settings?prompt=checks`);
  const before = editor(page).getByRole('region', { name: 'Before your review' });
  const checked = before.getByRole('switch', { name: 'Check what agents change' });
  const first = before.getByRole('switch', { name: 'Let the agent add tests first' });
  // Both are on without a word in the config.
  await expect(checked).toBeChecked();
  await expect(first).toBeChecked();
  await expect(before.getByRole('alert')).toHaveCount(0);
  const review = section<Record<string, unknown>>('review');

  await first.click();
  await expect(first).not.toBeChecked();
  await expect.poll(review).toEqual({ agentFirst: false });
  // Nothing is checked: nothing goes to an agent.
  await checked.click();
  await expect(checked).not.toBeChecked();
  await expect(first).toBeDisabled();
  await expect.poll(review).toEqual({ check: false, agentFirst: false });

  // The file changed under the commands: theirs are saved as before, not refused as stale.
  await command(page, 1).fill('git diff --check');
  await save(page).click();
  await expect(editor(page).locator('.settings-actions').getByRole('status')).toHaveText(
    'Saved. The next merge runs it.',
  );
  expect(review()).toEqual({ check: false, agentFirst: false });

  // Kept; and on again is how it is without a word.
  await page.reload();
  await expect(checked).not.toBeChecked();
  await checked.click();
  await expect(first).toBeEnabled();
  await first.click();
  await expect(first).toBeChecked();
  await expect.poll(review).toBeUndefined();
});

test('before your review: why nothing is checked on this machine, and a save that fails (V120)', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  const why = 'Broken code runs in a sandbox only: install bubblewrap (bwrap).';
  await page.route('**/api/settings/to-check', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 500, json: { error: 'the disk is full' } })
      : route.fulfill({ json: { check: true, agentFirst: true, why } }),
  );
  await page.goto(`${symbiote.url}settings?prompt=checks`);
  const before = editor(page).getByRole('region', { name: 'Before your review' });
  await expect(before).toContainText(`Not on this machine. ${why}`);
  // The project's word holds for everyone who has it: it can be set here too.
  const checked = before.getByRole('switch', { name: 'Check what agents change' });
  await checked.click();
  await expect(before.getByRole('status')).toHaveText('the disk is full');
  await expect(checked).toBeChecked();
});
