// The projects window's parts as the specs find them (V119): the tabs and the field on its toolbar,
// the table, the picked project's inspector, a Symbiote's frame.
import type { FrameLocator, Locator, Page } from '@playwright/test';

/** Every uncaught error of the page, its frames' too (they share its process: one site). */
export function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

export const tabs = (page: Page): Locator => page.locator('.nexus-tabs').getByRole('tab');
export const tab = (page: Page, name: string | RegExp): Locator =>
  page.locator('.nexus-tabs').getByRole('tab', { name });

export const field = (page: Page): Locator =>
  page.getByRole('combobox', { name: 'Find a project by name or path' });

/** The table: its groups in one listbox, then home's in another. */
export const table = (page: Page): Locator => page.locator('.nexus-table');
export const groups = (page: Page): Locator => table(page).locator('.nexus-group-name');
export const rows = (page: Page): Locator => table(page).getByRole('option');
export const rowNames = (page: Page): Locator => table(page).locator('.nexus-row-name');
export const picked = (page: Page): Locator =>
  table(page).locator('[role="option"][aria-selected="true"]');
/** A group's rows. */
export const rowsIn = (page: Page, group: string): Locator =>
  table(page)
    .locator('.nexus-group')
    .filter({ has: page.locator('.nexus-group-name', { hasText: new RegExp(`^${group}$`) }) })
    .getByRole('option');
/** A row by its name: the first, in a group above home's tree (which lists it again). */
export const row = (page: Page, name: string): Locator =>
  rows(page)
    .filter({ has: page.locator('.nexus-row-name', { hasText: new RegExp(`^${name}$`) }) })
    .first();
/** The green dot of what runs. */
export const RUNNING = '.nexus-dot:not(.stopped)';

/** What Home's head says of the last scan. */
export const scanned = (page: Page): Locator => table(page).locator('.nexus-group-end');

/** The picked project's inspector. */
export const inspector = (page: Page): Locator => page.locator('.nexus-detail');
/** What its ⋯ holds: chosen by name. */
export async function choose(page: Page, name: string): Promise<void> {
  await inspector(page).getByRole('button', { name: /^More/ }).click();
  await page.getByRole('menuitem', { name }).click();
}

export const frameOf = (page: Page, name: string): FrameLocator =>
  page.frameLocator(`iframe.nexus-frame[title="${name}"]`);
/** A framed Symbiote is there: its Overview's title. */
export const overviewOf = (page: Page, name: string): Locator =>
  frameOf(page, name).getByRole('heading', { name: 'Overview', level: 1 });
