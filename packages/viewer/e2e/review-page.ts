// A review's page as a spec uses it (V119): its list in the sidebar's place, what the graph shows in
// one menu, and Finish Review, the panel its button opens.
import { expect, type Locator, type Page } from '@playwright/test';

/** One side of the page's list: its files (with their findings and comments) or its changes. */
export async function showSide(page: Page, side: 'Files' | 'Changes'): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Review' })
    .getByRole('tab', { name: new RegExp(`^${side}`) })
    .click();
}

/** The Graph page's Show menu, opened. */
export async function showMenu(page: Page): Promise<Locator> {
  const menu = page.getByRole('dialog', { name: 'What the graph shows' });
  if (!(await menu.isVisible()))
    await page.getByRole('button', { name: 'Show', exact: true }).click();
  return menu;
}

/** Sets a box of the Show menu, then closes the menu. */
export async function setShown(page: Page, name: string | RegExp, on: boolean): Promise<void> {
  const menu = await showMenu(page);
  await menu.getByRole('checkbox', { name }).setChecked(on);
  await closeMenu(page, menu);
}

/** Waits for a box of the Show menu to be on or off, then closes the menu. */
export async function expectShown(page: Page, name: string | RegExp, on: boolean): Promise<void> {
  const menu = await showMenu(page);
  await expect(menu.getByRole('checkbox', { name })).toBeChecked({ checked: on });
  await closeMenu(page, menu);
}

/** By its button: no key goes to the graph, no press to the canvas. */
async function closeMenu(page: Page, menu: Locator): Promise<void> {
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(menu).toHaveCount(0);
}

/** The change's facts: the inspector's while nothing is picked on Graph, asked for on Files. */
export async function showFacts(page: Page): Promise<Locator> {
  const facts = page.getByRole('complementary', { name: 'This change' });
  if (!(await facts.isVisible()))
    await page.getByRole('button', { name: "Show this change's facts" }).click();
  await expect(facts).toBeVisible();
  return facts;
}

/** What Finish Review opens, opened. */
export async function finishPanel(page: Page): Promise<Locator> {
  const panel = page.getByRole('dialog', { name: 'Finish the review' });
  if (!(await panel.isVisible()))
    await page.getByRole('button', { name: 'Finish Review…' }).click();
  await expect(panel).toBeVisible();
  return panel;
}

/** A finished review: the panel opened, its verdict and its summary given, sent. */
export async function finishReview(
  page: Page,
  verdict: 'Comment' | 'Approve' | 'Request changes',
  summary?: string,
): Promise<Locator> {
  const panel = await finishPanel(page);
  if (summary !== undefined)
    await panel.getByRole('textbox', { name: 'Review summary' }).fill(summary);
  await panel.getByRole('radio', { name: verdict }).check();
  await panel.locator('.finish-foot .button:not(.secondary)').click();
  return panel;
}

/**
 * How far the review is, at the list's foot: both counts in its tooltip, on both pages; its words are
 * the shown side's own. `('1 of 3', '2 of 5')`: files viewed, changes reviewed.
 */
export async function expectProgress(page: Page, files: string, changes: string): Promise<void> {
  await expect(page.locator('.review-progress')).toHaveAttribute(
    'data-tip',
    new RegExp(`^${files} files? viewed, ${changes} changes? reviewed`),
  );
}
