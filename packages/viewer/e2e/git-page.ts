import type { Locator, Page } from '@playwright/test';

// Git's page as its specs use it (V119): what has no button on its toolbar is in the ⋯ menu.

/** Chooses `name` in the toolbar's ⋯ menu. */
export async function gitMenu(page: Page, name: string): Promise<void> {
  await page.locator('.git-bar').getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name }).click();
}

/** Compare mode on, from the ⋯ menu (`x` has a spec of its own). */
export const startComparing = (page: Page): Promise<void> => gitMenu(page, 'Compare Two Commits…');

/** Compare mode's bar under the rows: there while the mode is on, and only then. */
export const compareBar = (page: Page): Locator => page.locator('.compare-bar');

/** Which commits are listed, the toolbar's pop-up: `all` or `current`. */
export const scopeOf = (page: Page): Locator => page.getByRole('combobox', { name: 'Commits of' });

/** What Symbiote says after an action, at the window's top right (V119; the status bar's line before). */
export const notices = (page: Page): Locator => page.locator('.notices');
