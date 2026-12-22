import { expect, test, type Page } from '@playwright/test';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// The background behind the glass (V119, decisions 1259–1261): one of Symbiote's pictures, one of the
// person's own, or none; the glass from clear to tinted. Shown at once, kept for this machine.
let symbiote: RunningWorkspaces;
const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  symbiote = await serveWorkspaces({ terminal: false });
  await page.goto(`${symbiote.url}settings?prompt=appearance`);
});

test.afterEach(() => {
  symbiote.stop();
  expect(errors).toEqual([]);
});

const part = (page: Page) => page.getByRole('group', { name: 'Background', exact: true });
const tile = (page: Page, name: string) => part(page).getByRole('button', { name, exact: true });
const slider = (page: Page) => page.getByRole('slider', { name: 'Glass' });
const html = (page: Page) => page.locator('html');
/** The picture behind the window: its file, and which of the person's own it is. */
const wall = (page: Page) =>
  page.evaluate(() => {
    const at = document.documentElement.style.getPropertyValue('--wall');
    return /([^/]+)"\)$/.exec(at)?.[1] ?? null;
  });
const glass = (page: Page) =>
  page.evaluate(() => Number(document.documentElement.style.getPropertyValue('--g')));

/** A picture of one colour as a file's bytes. */
async function picture(page: Page, colour: string, type = 'image/png'): Promise<Buffer> {
  const base64 = await page.evaluate(
    ([colour, type]) => {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [800, 600];
      const context = canvas.getContext('2d')!;
      context.fillStyle = colour;
      context.fillRect(0, 0, 800, 600);
      return canvas.toDataURL(type).split(',')[1]!;
    },
    [colour, type] as const,
  );
  return Buffer.from(base64, 'base64');
}

test('one click on a picture sets it, for every window of this machine; None is the solid window', async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await other.goto(`${symbiote.url}git`);
  expect(await wall(other)).toBe('hills-dark.webp');

  await expect(part(page).getByRole('button', { pressed: true })).toHaveText('Hills');
  await expect(part(page).locator('.wall-choice')).toHaveText([
    'Hills',
    'Sea',
    'Forest',
    'Dunes',
    'Canyon',
    'Aurora',
    'Graphite',
    'None',
  ]);
  await tile(page, 'Aurora').click();
  await expect(tile(page, 'Aurora')).toHaveAttribute('aria-pressed', 'true');
  await expect(tile(page, 'Hills')).toHaveAttribute('aria-pressed', 'false');
  expect(await wall(page)).toBe('aurora-dark.webp');
  // A window opened before follows as it gets the focus; one opened after starts with it.
  await expect
    .poll(async () => {
      await other.evaluate(() => window.dispatchEvent(new Event('focus')));
      return wall(other);
    })
    .toBe('aurora-dark.webp');
  await other.reload();
  expect(await wall(other)).toBe('aurora-dark.webp');

  await tile(page, 'None').click();
  await expect(html(page)).not.toHaveAttribute('data-glass');
  await expect(slider(page)).toBeDisabled();
  await tile(page, 'Sea').click();
  await expect(html(page)).toHaveAttribute('data-glass');
  await expect(slider(page)).toBeEnabled();
});

test('the glass follows the slider as it is dragged, and is kept once it is let go', async ({
  page,
}) => {
  const kept: unknown[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/appearance')) {
      kept.push(request.postDataJSON());
    }
  });
  await expect(slider(page)).toHaveValue('30');
  const box = (await slider(page).boundingBox())!;
  const at = (share: number) =>
    [box.x + 9 + (box.width - 18) * share, box.y + box.height / 2] as const;
  await page.mouse.move(...at(0.3));
  await page.mouse.down();
  await page.mouse.move(...at(0.6), { steps: 5 });
  await expect.poll(() => glass(page)).toBeGreaterThan(0.55);
  await page.mouse.move(...at(1), { steps: 5 });
  await expect.poll(() => glass(page)).toBe(1);
  expect(kept).toEqual([]);
  await page.mouse.up();
  await expect.poll(() => kept).toEqual([{ glass: 100 }]);
  // The keys too, a step each.
  await slider(page).press('ArrowLeft');
  await expect.poll(() => kept.at(-1)).toEqual({ glass: 99 });
  await page.reload();
  expect(await glass(page)).toBe(0.99);
  await expect(slider(page)).toHaveValue('99');
});

test("one's own picture: a file, one dropped, one pasted; soft, and dark enough for the words", async ({
  page,
}) => {
  const white = await picture(page, '#ffffff');
  await part(page)
    .locator('input[type=file]')
    .setInputFiles({ name: 'white.png', mimeType: 'image/png', buffer: white });
  await expect(tile(page, 'Your Picture')).toHaveAttribute('aria-pressed', 'true');
  expect(await wall(page)).toBe('own-dark.webp?v=1');
  // White as it was, it would leave the sidebar's words at 2:1: its copy for the dark theme is dark.
  const lightest = await page.evaluate(async () => {
    const at = document.documentElement.style.getPropertyValue('--wall');
    const image = new Image();
    image.src = /url\("(.+)"\)/.exec(at)![1]!;
    await image.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [image.naturalWidth, image.naturalHeight];
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    return data.reduce((most, value, i) => (i % 4 < 3 ? Math.max(most, value) : most), 0);
  });
  expect(lightest).toBeLessThanOrEqual(171);

  // Dropped anywhere on the page: the part says it takes it, then it is the one.
  const drop = (type: string, bytes: Buffer, name: string, mime: string) =>
    page.evaluate(
      ([type, base64, name, mime]) => {
        const data = new DataTransfer();
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        data.items.add(new File([bytes], name, { type: mime }));
        const target = document.querySelector('.settings-form')!;
        const event =
          type === 'paste'
            ? new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
            : new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true });
        target.dispatchEvent(event);
        return event.defaultPrevented;
      },
      [type, bytes.toString('base64'), name, mime] as const,
    );
  const red = await picture(page, '#ff0000');
  expect(await drop('dragover', red, 'red.png', 'image/png')).toBe(true);
  await expect(part(page)).toHaveClass(/dropping/);
  expect(await drop('drop', red, 'red.png', 'image/png')).toBe(true);
  await expect(part(page)).not.toHaveClass(/dropping/);
  await expect.poll(() => wall(page)).toBe('own-dark.webp?v=2');
  const blue = await picture(page, '#0000ff', 'image/jpeg');
  await drop('paste', blue, 'image.jpg', 'image/jpeg');
  await expect.poll(() => wall(page)).toBe('own-dark.webp?v=3');

  // Another chosen for a while: the person's own is still there to come back to.
  await tile(page, 'Dunes').click();
  await tile(page, 'Your Picture').click();
  expect(await wall(page)).toBe('own-dark.webp?v=3');
  await page.reload();
  await expect(tile(page, 'Your Picture')).toHaveAttribute('aria-pressed', 'true');
});

test('what is no picture is refused in words, and the background stays', async ({ page }) => {
  await part(page)
    .locator('input[type=file]')
    .setInputFiles({
      name: 'notes.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not a picture'),
    });
  await expect(page.getByRole('alert')).toHaveText('notes.png could not be read as a picture');
  await expect(tile(page, 'Hills')).toHaveAttribute('aria-pressed', 'true');
  expect(await wall(page)).toBe('hills-dark.webp');
  // The next one that works takes the words away.
  await tile(page, 'Sea').click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('where the system asks for less transparency the window is solid, and the page says why', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }],
  });
  await page.reload();
  await expect(html(page)).not.toHaveAttribute('data-glass');
  await expect(slider(page)).toBeDisabled();
  await expect(page.locator('.settings-form')).toContainText(
    'Your system asks for less transparency, so the window is solid',
  );
});
