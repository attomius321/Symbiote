import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Skills (V41a): the checkout's skills listed, edited, checked, added, deleted and linked for
// Codex, in the repository `symbiote view` runs in.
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

const REVIEW =
  '---\nname: review\ndescription: Reviews a change. Use when asked to review a branch.\n---\n\n# Review\n\nRead the tests first.\n';
const STYLE =
  '---\nname: style\ndescription: The look of the pages. Use when changing CSS.\n---\n\n# Style\n\nSee [tokens](tokens.md).\n';

/** Writes files into the repository and commits them. */
function commit(files: Record<string, string>) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(symbiote.repo, path)), { recursive: true });
    writeFileSync(join(symbiote.repo, path), text);
  }
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Test', ...args], { cwd: symbiote.repo, stdio: 'pipe' });
  git('add', '--all');
  git('commit', '-q', '-m', 'Skills');
}

const list = (page: Page) => page.getByRole('navigation', { name: 'Skills' });
/** The list's rows by name, Scribe's first; a row says under its name what the skill is for. */
const names = (page: Page) => list(page).locator('.skills-row .list-name');
const entry = (page: Page, name: string) =>
  list(page)
    .locator('.skills-row')
    .filter({ has: page.locator('.list-name').getByText(name, { exact: true }) });
/** V119: what is done with a skill is on the toolbar, what is said of it in the inspector. */
const command = (page: Page, name: string) =>
  page.locator('.skills-bar').getByRole('button', { name, exact: true });
const inspector = (page: Page) => page.getByRole('complementary', { name: 'This skill' });
const notice = (page: Page) => page.locator('.notice-text');
const editor = (page: Page) => page.locator('.skills-editor');
const text = (page: Page, name: string) =>
  editor(page).getByRole('textbox', { name: `${name} SKILL.md` });
const file = (path: string) => readFileSync(join(symbiote.repo, path), 'utf8');

test('lists the skills, checks one as it is typed, saves it, and refuses a save over a newer file', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  commit({
    '.claude/skills/review/SKILL.md': REVIEW,
    '.claude/skills/style/SKILL.md': STYLE,
    '.claude/skills/style/tokens.md': '# Tokens\n',
  });
  await page.goto(symbiote.url);
  await expect(page.getByRole('link', { name: 'Skills' })).toBeVisible();
  await page.keyboard.press('i');
  await expect(page).toHaveURL(`${symbiote.url}skills`);
  await expect(page.getByRole('link', { name: 'Skills' })).toHaveAttribute('aria-current', 'page');
  // Scribe first, in Agent (V64); then the skills, each with what it is for (V119).
  await expect(list(page).getByRole('heading')).toHaveText(['Agent', 'This checkout']);
  await expect(names(page)).toHaveText(['Scribe', 'review', 'style']);
  await expect(entry(page, 'review').locator('.list-more')).toHaveText(
    'Reviews a change. Use when asked to review a branch.',
  );
  // The first is open, with nothing to say of it.
  await expect(entry(page, 'review')).toHaveAttribute('aria-current', 'true');
  await expect(text(page, 'review')).toHaveValue(REVIEW);
  await expect(inspector(page).locator('dt, dd')).toHaveText([
    ...['File', '.claude/skills/review'],
    ...['Read by', 'Claude Code'],
    ...['Shared', 'Committed as it is'],
    ...['Length', `8 lines, ${Math.ceil(REVIEW.length / 4)} tokens`],
  ]);
  await expect(inspector(page).locator('.skills-checks-none')).toHaveText(
    'Nothing an agent would refuse',
  );

  await entry(page, 'style').click();
  await expect(page).toHaveURL(`${symbiote.url}skills?skill=.claude%2Fskills%2Fstyle%2FSKILL.md`);
  await expect(inspector(page).locator('.skills-files li')).toHaveText(['tokens.md']);
  // Checked as it is typed: a link to a file it does not have, then no frontmatter at all.
  await text(page, 'style').fill(STYLE.replace('tokens.md', 'colours.md'));
  await expect(inspector(page).locator('.skills-checks li')).toHaveText([
    'Links to colours.md, which is not in the skill’s folder.',
  ]);
  await expect(entry(page, 'style').locator('.list-end')).toHaveText('Not saved');
  await text(page, 'style').fill('# Style\n');
  await expect(inspector(page).locator('.skills-checks li.error')).toContainText('No frontmatter');

  // Saved in place, with Ctrl+S; git says it is changed.
  const changed = `${STYLE}\nKeep 8 px radii.\n`;
  await text(page, 'style').fill(changed);
  await text(page, 'style').press('Control+s');
  await expect(notice(page)).toHaveText('Saved. Changes not committed: commit them to share them.');
  expect(file('.claude/skills/style/SKILL.md')).toBe(changed);
  await expect(entry(page, 'style').locator('.list-end')).toHaveText('Changed');

  // Written elsewhere since it was read (by an editor, by Scribe): the save is refused, the draft
  // kept; read again, it saves.
  writeFileSync(join(symbiote.repo, '.claude/skills/style/SKILL.md'), `${changed}Elsewhere.\n`);
  await text(page, 'style').fill(`${changed}Here.\n`);
  await command(page, 'Save').click();
  await expect(editor(page).getByRole('alert')).toContainText(
    'SKILL.md changed since you opened it. What you typed is kept.',
  );
  await editor(page).getByRole('button', { name: 'Read It Again' }).click();
  await expect(editor(page).getByRole('alert')).toHaveCount(0);
  await expect(text(page, 'style')).toHaveValue(`${changed}Here.\n`);
  await command(page, 'Save').click();
  await expect(command(page, 'Save')).toBeDisabled();
  expect(file('.claude/skills/style/SKILL.md')).toBe(`${changed}Here.\n`);

  // Leaving with a draft asks first.
  await text(page, 'style').fill('draft');
  await page.getByRole('link', { name: 'Git' }).click();
  const asking = page.getByRole('alertdialog', { name: 'Leave Skills?' });
  await expect(asking).toBeVisible();
  await asking.getByRole('button', { name: 'Stay' }).click();
  await expect(page).toHaveURL(/skills/);
});

test('makes a new skill from its name and description, then deletes it', async ({ page }) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}skills`);
  // No skill yet: the form for the first one.
  await expect(list(page)).toContainText('No skills in this checkout yet.');
  const form = page.getByRole('form', { name: 'New skill' });
  await expect(form).toBeVisible();
  // Create stands on the toolbar in Save's place (V119); each field says what is wrong with it.
  const create = command(page, 'Create');
  await expect(create).toBeDisabled();
  const name = form.getByRole('textbox', { name: 'Name' });
  await name.fill('Release');
  await expect(name).toHaveAccessibleDescription(
    'A name holds only lowercase letters, digits and hyphens',
  );
  await name.fill('release-notes');
  await expect(name).toHaveAccessibleDescription('Its folder: .claude/skills/release-notes');
  const description = form.getByRole('textbox', { name: 'Description' });
  await description.fill(
    'Writes release notes from merged branches: use when asked for release notes.',
  );
  await expect(description).toHaveAccessibleDescription('76 of 1,024 characters');
  await create.click();

  await expect(entry(page, 'release-notes')).toHaveAttribute('aria-current', 'true');
  await expect(entry(page, 'release-notes').locator('.list-end')).toHaveText('New');
  expect(file('.claude/skills/release-notes/SKILL.md')).toBe(
    '---\nname: release-notes\ndescription: "Writes release notes from merged branches: use when asked for release notes."\n---\n',
  );
  await expect(notice(page)).toHaveText(
    'Made .claude/skills/release-notes/SKILL.md. Write its instructions under the frontmatter, then save.',
  );
  await expect(inspector(page).locator('.skills-checks li')).toHaveText([
    'No instructions after the frontmatter: the skill gives an agent nothing when it is picked.',
  ]);

  await command(page, 'Delete…').click();
  const asking = page.getByRole('alertdialog', { name: 'Delete “release-notes”?' });
  await expect(asking).toContainText(
    'It deletes .claude/skills/release-notes. It is not committed: it is gone for good.',
  );
  await asking.getByRole('button', { name: 'Cancel' }).click();
  await expect(asking).toHaveCount(0);
  await command(page, 'Delete…').click();
  await asking.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(notice(page)).toHaveText('Deleted .claude/skills/release-notes.');
  await expect(list(page)).toContainText('No skills in this checkout yet.');
  await expect(form).toBeVisible();
  expect(existsSync(join(symbiote.repo, '.claude/skills/release-notes'))).toBe(false);
});

test('links .agents/skills to .claude/skills for Codex, which then reads them', async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ codex: true });
  commit({ '.claude/skills/review/SKILL.md': REVIEW });
  await page.goto(`${symbiote.url}skills`);
  await expect(page.locator('.skills-codex')).toContainText(
    'Codex reads .agents/skills, not .claude/skills: it sees none of these skills.',
  );
  await page.getByRole('button', { name: 'Link for Codex', exact: true }).click();
  await expect(notice(page)).toHaveText(
    'Linked: Codex reads .agents/skills, now .claude/skills. The link is not committed: commit it to share it.',
  );
  await expect(page.locator('.skills-codex')).toHaveCount(0);
  await expect(list(page).getByRole('heading')).toHaveText(['Agent', 'This checkout']);
  const link = join(symbiote.repo, '.agents/skills');
  expect(lstatSync(link).isSymbolicLink()).toBe(true);
  expect(readlinkSync(link)).toBe('../.claude/skills');
  await expect(inspector(page).locator('dd').nth(1)).toHaveText('Claude Code and Codex');
});

test('on a phone, the list first; a skill takes the page, and goes back to the list', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  symbiote = await serveWorkspaces();
  commit({ '.claude/skills/review/SKILL.md': REVIEW, '.claude/skills/style/SKILL.md': STYLE });
  await page.goto(`${symbiote.url}skills`);
  await expect(list(page)).toBeVisible();
  await expect(editor(page)).toBeHidden();
  await entry(page, 'style').click();
  await expect(list(page)).toBeHidden();
  await expect(text(page, 'style')).toBeVisible();
  const wide = await page.evaluate(
    () =>
      [...document.querySelectorAll('.skills *')].filter(
        (element) => element.getBoundingClientRect().right > window.innerWidth + 1,
      ).length,
  );
  expect(wide).toBe(0);
  // What has no room on the toolbar is in its ⋯ menu.
  await command(page, 'More actions').click();
  await expect(page.getByRole('menuitem')).toHaveText([
    'Improve with Scribe',
    'Open in VS Code',
    'Discard Changes',
    'Delete…',
    'Set a Skill Library…',
  ]);
  await page.keyboard.press('Escape');
  await command(page, 'All skills').click();
  await expect(list(page)).toBeVisible();
});

// V56 (decisions 407–409): Skills over the whole main area. V119 (decision 1255): its panes meet at a
// hairline under the toolbar: the list, 320 px as drawn, the text, the inspector, up to 340 px.
test('uses the whole main area: the list, the skill, the inspector, from edge to edge', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  commit({
    '.claude/skills/review/SKILL.md': REVIEW,
    '.claude/skills/style/SKILL.md': STYLE,
    '.claude/skills/style/tokens.md': '# Tokens\n',
  });
  for (const [width, height, listWidth, sideWidth] of [
    [1280, 720, 240, 300],
    [1440, 900, 320, 317],
    [1920, 1080, 320, 340],
    [2560, 1440, 320, 340],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`${symbiote.url}skills?skill=.claude%2Fskills%2Fstyle%2FSKILL.md`);
    await expect(text(page, 'style')).toBeVisible();
    const main = await page.locator('.shell-main').boundingBox();
    const bar = await page.locator('.skills-bar').boundingBox();
    const l = await list(page).boundingBox();
    const e = await editor(page).boundingBox();
    const side = await inspector(page).boundingBox();
    if (!main || !bar || !l || !e || !side) throw new Error('no box');
    expect(Math.abs(l.x - main.x)).toBeLessThanOrEqual(1);
    expect(Math.round(l.width)).toBe(listWidth);
    expect(Math.abs(e.x - (l.x + l.width))).toBeLessThanOrEqual(1);
    expect(Math.round(side.width)).toBe(sideWidth);
    expect(Math.abs(side.x - (e.x + e.width))).toBeLessThanOrEqual(1);
    expect(Math.abs(side.x + side.width - (main.x + main.width))).toBeLessThanOrEqual(1);
    for (const box of [l, e, side]) {
      expect(Math.abs(box.y - (bar.y + bar.height))).toBeLessThanOrEqual(1);
      expect(Math.abs(box.y + box.height - (main.y + main.height))).toBeLessThanOrEqual(1);
    }
    // The text is wide enough to write in at every size.
    expect(e.width).toBeGreaterThanOrEqual(320);
  }
  // None of Settings' rules.
  await expect(page.locator('.skills[class*="settings"], .skills [class*="settings"]')).toHaveCount(
    0,
  );
  await expect(editor(page).getByRole('textbox')).toHaveCount(1);
});

// V119 (decision 1254): one toolbar, one filled button, blue only once there is something to save.
test('the toolbar: its title and line, and Save, filled when there is something to save', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  commit({ '.claude/skills/review/SKILL.md': REVIEW });
  await page.goto(`${symbiote.url}skills`);
  const head = page.locator('.skills-bar');
  await expect(head.getByRole('heading', { level: 1 })).toHaveText('Skills');
  await expect(head.locator('.page-line')).toHaveText('What your agents load for a kind of work');
  await expect(command(page, 'Save')).toBeDisabled();
  await expect(command(page, 'Save')).not.toHaveCSS('background-color', 'rgb(10, 108, 255)');
  await text(page, 'review').fill(`${REVIEW}\nMore.\n`);
  await expect(command(page, 'Save')).toBeEnabled();
  await expect(command(page, 'Save')).toHaveCSS('background-color', 'rgb(10, 108, 255)');
  // Nothing moves on it when what is open cannot do what it holds.
  const places = () =>
    head.getByRole('button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().x));
  const before = await places();
  await command(page, 'New skill').click();
  await expect(command(page, 'Create')).toBeVisible();
  await expect(command(page, 'Improve with Scribe')).toBeDisabled();
  expect(await places()).toEqual(before);
});

// V119: a draft is saved from wherever the keyboard is, and goes back to the file as saved.
test('Ctrl+S saves from the list too; Discard Changes gives the file back', async ({ page }) => {
  symbiote = await serveWorkspaces();
  commit({ '.claude/skills/review/SKILL.md': REVIEW, '.claude/skills/style/SKILL.md': STYLE });
  await page.goto(`${symbiote.url}skills`);
  await text(page, 'review').fill(`${REVIEW}\nMore.\n`);
  await entry(page, 'review').focus();
  await page.keyboard.press('Control+s');
  await expect(notice(page)).toContainText('Saved.');
  expect(file('.claude/skills/review/SKILL.md')).toBe(`${REVIEW}\nMore.\n`);
  await page.locator('.notice-close').click();

  await text(page, 'review').fill('gone');
  await command(page, 'More actions').click();
  await page.getByRole('menuitem', { name: 'Discard Changes' }).click();
  await expect(text(page, 'review')).toHaveValue(`${REVIEW}\nMore.\n`);
  await expect(command(page, 'Save')).toBeDisabled();

  // The arrows walk the list as they walk Git's and History's.
  await entry(page, 'review').focus();
  await page.keyboard.press('ArrowDown');
  await expect(entry(page, 'style')).toBeFocused();
  await expect(text(page, 'style')).toHaveValue(STYLE);
  // Scribe's row takes the focus only: opening it starts its conversation.
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(entry(page, 'Scribe')).toBeFocused();
  await expect(text(page, 'review')).toBeVisible();
});

// V119: a save takes a moment, and the person types on.
test('what is typed while a save is on its way is kept, and waits for the next', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  commit({ '.claude/skills/review/SKILL.md': REVIEW });
  let answer = () => {};
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/api/skills', async (route) => {
    if (route.request().method() === 'POST') await answered;
    await route.continue();
  });
  await page.goto(`${symbiote.url}skills`);
  await text(page, 'review').fill(`${REVIEW}One.\n`);
  await page.keyboard.press('Control+s');
  await expect(command(page, 'Save')).toBeDisabled();
  await text(page, 'review').fill(`${REVIEW}One.\nTwo.\n`);
  answer();
  await expect(notice(page)).toContainText('Saved.');
  expect(file('.claude/skills/review/SKILL.md')).toBe(`${REVIEW}One.\n`);
  await expect(text(page, 'review')).toHaveValue(`${REVIEW}One.\nTwo.\n`);
  await expect(command(page, 'Save')).toBeEnabled();
});

// V64 (decision 459): a search over the skills' names and descriptions.
test('the search keeps the skills whose name or description holds it', async ({ page }) => {
  symbiote = await serveWorkspaces();
  commit({ '.claude/skills/review/SKILL.md': REVIEW, '.claude/skills/style/SKILL.md': STYLE });
  await page.goto(`${symbiote.url}skills`);
  const search = list(page).getByRole('searchbox', { name: 'Filter skills' });
  await search.fill('sty');
  await expect(names(page)).toHaveText(['Scribe', 'style']);
  // By its description: "Use when changing CSS."
  await search.fill('css');
  await expect(names(page)).toHaveText(['Scribe', 'style']);
  await search.fill('deploy');
  await expect(names(page)).toHaveText(['Scribe']);
  await expect(list(page)).toContainText('No skill matches “deploy”.');
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(names(page)).toHaveText(['Scribe', 'review', 'style']);
});

const LONG =
  '---\nname: long\ndescription: A skill with long lines. Use when testing the editor.\n---\n\n# Long\n\n' +
  `${'A line long enough to wrap in any pane, with `code` in it and [a link](a.md). '.repeat(6)}\n` +
  '\n```sh\npnpm check\n```\n\n- [ ] one\n- [x] two\n';

/** The drawn copy's height, and the text area's text's own (its height at 0 shows it). */
async function heights(page: Page) {
  return page.evaluate(() => {
    const area = document.querySelector<HTMLTextAreaElement>('.skills-code textarea');
    const copy = document.querySelector<HTMLElement>('.skills-code-lines');
    if (!area || !copy) return null;
    const kept = area.style.height;
    area.style.height = '0px';
    const own = area.scrollHeight;
    area.style.height = kept;
    return { copy: copy.getBoundingClientRect().height, own };
  });
}

// V64 (decision 460): the text area over a drawn copy holding its line numbers and colours.
test('the editor: a number a line, Markdown in colour, the copy always as tall as the text', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  commit({ '.claude/skills/long/SKILL.md': LONG });
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`${symbiote.url}skills?skill=.claude%2Fskills%2Flong%2FSKILL.md`);
    await expect(text(page, 'long')).toHaveValue(LONG);
    const numbers = editor(page).locator('.skills-code-number');
    // The last newline makes an empty last line, as in the text area.
    await expect(numbers).toHaveCount(LONG.split('\n').length);
    await expect(numbers.first()).toHaveText('1');
    await expect(editor(page).locator('.md-heading')).toHaveText('# Long');
    await expect(editor(page).locator('.md-code').first()).toHaveText('`code`');
    await expect(editor(page).locator('.md-key')).toHaveText(['name:', 'description:']);
    const wrapped = await heights(page);
    if (!wrapped) throw new Error('no editor');
    expect(Math.abs(wrapped.copy - wrapped.own)).toBeLessThanOrEqual(1);
    // As it is typed: a long line added, then the last line taken away.
    await text(page, 'long').press('Control+End');
    await text(page, 'long').pressSequentially('More words to wrap the line again. '.repeat(4));
    await expect(numbers).toHaveCount(LONG.split('\n').length);
    const typed = await heights(page);
    if (!typed) throw new Error('no editor');
    expect(Math.abs(typed.copy - typed.own)).toBeLessThanOrEqual(1);
    expect(typed.copy).toBeGreaterThan(wrapped.copy);
  }
});

// V64 (decision 461): Preview shows the skill as it reads; Only the Text (Expand until V119) hides
// the list and the inspector.
test('Preview draws the skill and keeps the draft; Only the Text takes the main area until Esc', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  commit({ '.claude/skills/review/SKILL.md': REVIEW, '.claude/skills/style/SKILL.md': STYLE });
  await page.goto(`${symbiote.url}skills`);
  await text(page, 'review').fill(`${REVIEW}\n## Drafted\n`);
  await command(page, 'Preview').click();
  await expect(command(page, 'Preview')).toHaveAttribute('aria-pressed', 'true');
  const preview = editor(page).locator('.skills-preview');
  await expect(preview.getByRole('heading', { name: 'Drafted' })).toBeVisible();
  await expect(preview.getByRole('heading').first()).toHaveText('review');
  await expect(preview).toContainText('Reviews a change. Use when asked to review a branch.');
  await expect(text(page, 'review')).toBeHidden();
  // The next skill too, and the next visit (V119).
  await entry(page, 'style').click();
  await expect(preview.getByRole('heading').first()).toHaveText('style');
  await entry(page, 'review').click();
  await command(page, 'Preview').click();
  await expect(text(page, 'review')).toHaveValue(`${REVIEW}\n## Drafted\n`);

  const main = await page.locator('.shell-main').boundingBox();
  await command(page, 'More actions').click();
  await page.getByRole('menuitemcheckbox', { name: 'Only the Text' }).click();
  await expect(list(page)).toBeHidden();
  await expect(inspector(page)).toBeHidden();
  const alone = await editor(page).boundingBox();
  if (!main || !alone) throw new Error('no box');
  expect(Math.abs(alone.width - main.width)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(list(page)).toBeVisible();
  await expect(inspector(page)).toBeVisible();
});

// V64 (decision 462): each check's lead in the text's colour; the inspector's first section (V119).
test('Checks: each check its lead and the rest', async ({ page }) => {
  symbiote = await serveWorkspaces();
  commit({
    '.claude/skills/review/SKILL.md': REVIEW.replace('Reviews a change.', 'Reviews a <change>.'),
  });
  await page.goto(`${symbiote.url}skills`);
  const checks = inspector(page).getByRole('region', { name: 'Checks' });
  await expect(checks.getByRole('heading', { name: 'Checks' })).toBeVisible();
  await expect(checks.locator('li.warning')).toHaveText(
    'The description holds < or >: Anthropic’s API and claude.ai refuse it; Claude Code and Codex take it.',
  );
  await expect(checks.locator('li.warning strong')).toHaveText('The description holds < or >:');
});

// V64 (decision 464): Open in VS Code, at the caret's line; a library's in the library's window.
test('Open in VS Code opens the skill at the caret’s line', async ({ page }) => {
  symbiote = await serveWorkspaces();
  commit({ '.claude/skills/review/SKILL.md': REVIEW });
  await page.goto(`${symbiote.url}skills`);
  await expect(text(page, 'review')).toHaveValue(REVIEW);
  // The caret at the start of line 6, "# Review".
  await text(page, 'review').evaluate((area: HTMLTextAreaElement) => {
    const at = area.value.indexOf('# Review');
    area.focus();
    area.setSelectionRange(at, at);
  });
  await command(page, 'Open in VS Code').click();
  await expect(notice(page)).toHaveText(
    'Opened .claude/skills/review/SKILL.md in VS Code at line 6.',
  );
  expect(symbiote.opened()).toEqual([
    [symbiote.repo, '--goto', `${join(symbiote.repo, '.claude/skills/review/SKILL.md')}:6:1`],
  ]);
});

/** Lists are read every 5 s while an agent works (V18b). */
const POLL = { timeout: 15_000 };
const scribePane = (page: Page) => page.getByRole('region', { name: 'Scribe' });
const screen = (page: Page) => scribePane(page).locator('.agent-terminal .xterm-rows');
const keys = (page: Page) => scribePane(page).locator('.xterm-helper-textarea');
/** The fake's starts named Scribe, as Claude Code was asked for them. */
const scribeCalls = () => symbiote.calls().filter((call) => call.args.includes('Scribe'));

// V78 (decisions 569, 570): Scribe's pane is its terminal, opened with no request, as Nucleus's page.
test('Scribe: its pane is its terminal, Claude Code opened writing skills only; what it writes is listed', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  commit({ '.claude/skills/review/SKILL.md': REVIEW });
  await page.goto(`${symbiote.url}skills`);
  // Nothing is started before its pane is opened.
  await expect(entry(page, 'review')).toBeVisible();
  expect(scribeCalls()).toEqual([]);
  await entry(page, 'Scribe').click();
  await expect(page).toHaveURL(`${symbiote.url}skills?scribe`);
  await expect(scribePane(page).getByRole('heading', { name: 'Scribe' })).toBeVisible();
  await expect.poll(() => scribeCalls().length, POLL).toBe(1);
  await expect(screen(page)).toContainText('Fake Claude Code · fake0', POLL);
  await expect(keys(page)).toBeFocused();
  await expect(page.locator('.page-head .agent-capsule')).toHaveCount(0);
  // No box, no Effort, no Agent, no Write: only New Conversation.
  await expect(scribePane(page).getByRole('textbox', { name: /Ask Scribe/ })).toHaveCount(0);
  await expect(scribePane(page).getByRole('slider')).toHaveCount(0);
  await expect(scribePane(page).getByRole('combobox')).toHaveCount(0);
  await expect(scribePane(page).getByRole('button', { name: 'Write' })).toHaveCount(0);
  await expect(scribePane(page).getByRole('button', { name: 'New Conversation' })).toBeVisible();
  const [call] = scribeCalls();
  expect(call?.cwd).toBe(symbiote.repo);
  const args = call?.args ?? [];
  // The mode that asks, by the name the agent's help lists (fix/default-permission-mode).
  expect(args.slice(0, 9)).toEqual([
    '--bg',
    '--name',
    'Scribe',
    '--tools',
    'Read,Grep,Glob,Bash,Write,Edit',
    '--permission-mode',
    'manual',
    '--strict-mcp-config',
    '--settings',
  ]);
  const settings = join(symbiote.repo, 'symbiote', 'scribe-settings.json');
  expect(args[9]).toBe(settings);
  // Its gate is given the skills folder.
  expect(readFileSync(settings, 'utf8')).toContain(join(symbiote.repo, '.claude', 'skills'));
  // Its instructions are its system prompt, and nothing follows: no prompt (decision 570).
  expect(args.at(-2)).toBe('--append-system-prompt');
  expect(args.at(-1)).toContain('You are Scribe');
  // The request is typed in its terminal.
  await page.keyboard.type('A skill for adding a prompt to Settings');
  await page.keyboard.press('Enter');
  await expect(screen(page)).toContainText('got: A skill for adding a prompt to Settings');
  symbiote.setSession('fake0', { state: 'working', status: 'busy' });
  // What it does stands in the page's toolbar, as Nucleus's on its page (V119).
  await expect(page.locator('.page-head .agent-capsule .capsule-says > b')).toHaveText(
    'Scribe is answering',
    POLL,
  );

  // While it works, what it writes shows in the list; the sidenav marks Skills elsewhere.
  mkdirSync(join(symbiote.repo, '.claude/skills/adding-prompts'), { recursive: true });
  writeFileSync(
    join(symbiote.repo, '.claude/skills/adding-prompts/SKILL.md'),
    '---\nname: adding-prompts\ndescription: Adds a prompt to Settings. Use when an agent needs a new text.\n---\n\n# Adding a prompt\n',
  );
  await expect(entry(page, 'adding-prompts')).toBeVisible(POLL);
  await expect(entry(page, 'adding-prompts').locator('.list-end')).toHaveText('New');
  await page.getByRole('link', { name: 'Git' }).click();
  const skillsLink = page.getByRole('navigation', { name: 'Pages' }).getByRole('link', {
    name: /Skills/,
  });
  await expect(skillsLink).toHaveAttribute('data-state', 'working', POLL);
  // It asks the person (V59, decision 424): Skills' row says it, as Nucleus's does.
  symbiote.setSession('fake0', {
    state: 'waiting',
    status: 'idle',
    waitingFor: 'permission prompt',
  });
  await expect(skillsLink).toHaveAttribute('data-state', 'waiting', POLL);
  await expect(skillsLink).toHaveAccessibleName('Skills, Scribe waits for you');
  await expect(skillsLink).toHaveAttribute('data-tip', 'Skills\nScribe waits for you');
  await expect(skillsLink.locator('.sidenav-waits')).toHaveText('Waits');
  symbiote.setSession('fake0', { state: 'done', status: 'idle', answer: 'Wrote it.' });
  await expect(skillsLink).toHaveAttribute('data-state', 'answered', POLL);
  await skillsLink.click();
  await expect(skillsLink).not.toHaveAttribute('data-state');
});

// V56 (decision 410): Scribe's terminal edge to edge in the pane, as Nucleus's and a workspace's.
test('Scribe’s terminal fills the pane: to the main area’s right and bottom edges', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}skills?scribe`);
  const terminal = page.locator('.scribe-pane .agent-terminal');
  await expect(terminal.locator('.xterm-rows')).toContainText('Fake Claude Code', POLL);
  for (const [width, height] of [
    [1440, 900],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    const main = await page.locator('.shell-main').boundingBox();
    const l = await list(page).boundingBox();
    const box = await terminal.boundingBox();
    if (!main || !l || !box) throw new Error('no box');
    // To the main area's edges: the pane has none of its own (V119).
    expect(Math.abs(box.x + box.width - (main.x + main.width))).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y + box.height - (main.y + main.height))).toBeLessThanOrEqual(1);
    expect(Math.abs(box.width - (main.width - l.width))).toBeLessThanOrEqual(1);
  }
});

// Scribe's effort (fix/scribe-effort-level): its conversation opens at the project's `scribe.effort`.
test("Effort: Scribe opens at the project's level, which reaches Claude Code; its line says it", async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  commit({
    'symbiote/config.json':
      '{ "nucleus": { "effort": "low" }, "scribe": { "effort": "medium" } }\n',
  });
  await page.goto(`${symbiote.url}skills?scribe`);
  await expect.poll(() => scribeCalls().length, POLL).toBe(1);
  const args = scribeCalls()[0]?.args ?? [];
  expect(args[args.indexOf('--effort') + 1]).toBe('medium');
  await expect(scribePane(page).locator('.scribe-about')).toContainText(
    'with Claude Code at medium effort',
  );
});

// V78 (decision 571): Improve with Scribe types the skill to change in its terminal, unsent.
test('Improve with Scribe: the skill to change typed in its terminal, not sent', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  commit({ '.claude/skills/review/SKILL.md': REVIEW });
  await page.goto(`${symbiote.url}skills`);
  await command(page, 'Improve with Scribe').click();
  await expect(page).toHaveURL(`${symbiote.url}skills?scribe`);
  await expect(screen(page)).toContainText('> Improve .claude/skills/review/SKILL.md:', POLL);
  await expect(screen(page)).not.toContainText('got:');
  await expect(keys(page)).toBeFocused();
  // The person finishes it, and sends it.
  await page.keyboard.type('say when to run it');
  await page.keyboard.press('Enter');
  await expect(screen(page)).toContainText(
    'got: Improve .claude/skills/review/SKILL.md: say when to run it',
  );
  expect(scribeCalls()).toHaveLength(1);

  // Again from a skill, with the conversation running: the same conversation's terminal, joined
  // again (the fake prints nothing of before), the text typed there.
  await entry(page, 'review').click();
  await command(page, 'Improve with Scribe').click();
  await expect.poll(() => symbiote.attaches(), POLL).toEqual(['fake0', 'fake0']);
  await expect(screen(page)).toContainText('> Improve .claude/skills/review/SKILL.md:', POLL);
  await expect(screen(page)).not.toContainText('got:');
  expect(scribeCalls()).toHaveLength(1);

  // From the new skill's form: the pane, nothing typed.
  await command(page, 'New skill').click();
  await page.getByRole('button', { name: 'ask Scribe to write it' }).click();
  await expect(page).toHaveURL(`${symbiote.url}skills?scribe`);
  await expect(screen(page)).toContainText('Fake Claude Code', POLL);
});

// V78 (decision 572): Scribe runs in a terminal; without one, no box.
test('without terminals, Scribe says it runs in a terminal and why none runs, starting nothing', async ({
  page,
}) => {
  symbiote = await serveWorkspaces({ terminal: false });
  await page.goto(`${symbiote.url}skills?scribe`);
  const none = scribePane(page).locator('.nothing');
  await expect(none.getByRole('heading')).toHaveText('Scribe runs in a terminal');
  await expect(none).toContainText(
    'None runs here: terminals are turned off (SYMBIOTE_TERMINAL=off).',
  );
  await expect(scribePane(page).getByRole('textbox')).toHaveCount(0);
  await expect(scribePane(page).getByRole('slider')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(scribeCalls()).toEqual([]);
});
