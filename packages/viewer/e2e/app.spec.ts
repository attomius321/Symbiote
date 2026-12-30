import { execFileSync, spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Readable } from 'node:stream';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { serveCommits, serveWorkspaces, type Opens, type RunningCommits } from './symbiote.js';

// Symbiote's desktop app (N1): the window `symbiote view` opens on its server. It needs Electron's
// binary (`pnpm app:setup`) and Xvfb: the app's windows open on a display of the specs' own, never
// on the screen of whoever runs them (Symbiote's merge check, on the person's desktop), where a
// window manager would also move them.
const root = fileURLToPath(new URL('../../..', import.meta.url));
const desktop = join(root, 'packages/desktop');
const electron = ((): string | null => {
  try {
    const path: unknown = createRequire(join(desktop, 'package.json'))('electron');
    return typeof path === 'string' && existsSync(path) ? path : null;
  } catch {
    return null;
  }
})();

const xvfb = (() => {
  try {
    execFileSync('which', ['Xvfb'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

test.skip(electron === null, 'the app is not set up: pnpm app:setup');
test.skip(!xvfb, "the app's specs need Xvfb, a display of their own");

/**
 * A display of the specs' own: Xvfb on the first free number from :99, as xvfb-run picks one;
 * it is ready when it writes that number back (`-displayfd`). Left to choose a number itself,
 * Xvfb finds none on WSL (/tmp/.X11-unix is not world-writable), and there it listens on an
 * abstract socket only: no socket file to wait for.
 */
async function startXvfb(): Promise<{ name: string; stop(): void }> {
  for (let number = 99; number < 140; number++) {
    if (existsSync(`/tmp/.X${number}-lock`)) continue;
    const server = spawn(
      'Xvfb',
      [`:${number}`, '-displayfd', '3', '-screen', '0', '1920x1080x24', '-nolisten', 'tcp'],
      { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] },
    );
    const ready = await new Promise<boolean>((resolve) => {
      (server.stdio[3] as Readable).once('data', () => resolve(true));
      server.once('exit', () => resolve(false));
      server.once('error', () => resolve(false));
    });
    if (ready) return { name: `:${number}`, stop: () => server.kill() };
  }
  throw new Error('no free display for Xvfb');
}

let display: { name: string; stop(): void };

/**
 * The environment for the app: its settings in `config`, on the specs' own display (X11); the
 * servers it starts write no lines into your log folder (LG2: 55 a run did, 21 `app started`
 * among them).
 */
function appEnv(config: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== 'WAYLAND_DISPLAY') env[key] = value;
  }
  return {
    ...env,
    DISPLAY: display.name,
    XDG_CONFIG_HOME: config,
    SYMBIOTE_LOG: 'off',
  };
}

let symbiote: RunningCommits;
let config: string;
const errors: string[] = [];
const running: ElectronApplication[] = [];

test.beforeAll(async () => {
  [symbiote, display] = await Promise.all([serveCommits(), startXvfb()]);
});

test.afterAll(() => {
  symbiote.stop();
  display.stop();
});

test.beforeEach(() => {
  config = mkdtempSync(join(tmpdir(), 'symbiote-app-'));
  errors.length = 0;
});

test.afterEach(async () => {
  for (const app of running.splice(0)) await app.close().catch(() => undefined);
  rmSync(config, { recursive: true, force: true });
  expect(errors).toEqual([]);
});

/**
 * An address Symbiote's window opens a server at (SC1): `path` on it, with a fresh open token in
 * its fragment, as `symbiote view` hands the window one.
 */
async function addressOf(served: Opens, path = ''): Promise<string> {
  return (await served.freshAddress()).replace('#', `${path}#`);
}

/** The app on `url` (by default a fresh address of the specs' server): its first window. */
async function launch(url?: string): Promise<{ app: ElectronApplication; page: Page }> {
  url ??= await addressOf(symbiote);
  const app = await _electron.launch({
    executablePath: electron as string,
    args: [desktop, '--url', url, '--title', 'repo'],
    env: appEnv(config),
  });
  running.push(app);
  const page = await app.firstWindow();
  page.on('pageerror', (error) => errors.push(error.message));
  // Its first page drawn: the Overview, at `/` (V91; Git before), or the page `url` names; the
  // root moved to its address (the window's URL follows the page's history a moment later).
  await expect(page.locator('.page-head').first()).toBeVisible();
  await expect.poll(() => new URL(page.url()).pathname).not.toBe('/');
  return { app, page };
}

/**
 * Presses a key as the system would: Playwright's keys reach the page but not Electron's
 * `before-input-event`, where the app's own keys (zoom) are taken.
 */
const press = (app: ElectronApplication, keyCode: string, modifiers: ('control' | 'alt')[]) =>
  app.evaluate(
    ({ BrowserWindow }, key) => {
      const contents = BrowserWindow.getAllWindows()[0]?.webContents;
      contents?.sendInputEvent({ type: 'keyDown', ...key });
      contents?.sendInputEvent({ type: 'keyUp', ...key });
    },
    { keyCode, modifiers },
  );

const zoomLevel = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.getZoomLevel());

/**
 * Records what the page asks of the first window (N1d) instead of doing it: the specs' display
 * has no window manager, and a closed window would end the app.
 */
const recordWindow = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0];
    if (!window) return;
    const asked: string[] = [];
    Object.assign(globalThis, { asked });
    for (const name of ['minimize', 'maximize', 'unmaximize', 'close'] as const) {
      window[name] = () => {
        asked.push(name);
      };
    }
  });

const calls = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as { asked?: string[] }).asked ?? []);

const style = (page: Page, selector: string, property: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);

/** Writes to the server as its own page does, with the page key the window keeps (SC1). */
const post = (page: Page, path: string, body: unknown) =>
  page.evaluate(
    async ([path, body]) => {
      const response = await fetch(path, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-symbiote': '1',
          'x-symbiote-key': localStorage.getItem('symbiote.viewer.key') ?? '',
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await response.text());
    },
    [path, body] as const,
  );

/** A workspace started in the window, and shown; the form that starts one is start.spec.ts's. */
async function startWorkspace(page: Page, branch: string, title: string): Promise<void> {
  const parts = { goal: `${title}.` };
  await post(page, '/api/workspaces', { kind: 'feature', title, parts, branch, planFirst: false });
  await page.goto(new URL(`/?branch=${encodeURIComponent(branch)}`, page.url()).href);
  await expect(page.getByRole('region', { name: `Workspace ${branch}` })).toBeVisible();
}

/** The window's own buttons (N1d), where Symbiote draws them, and their names in order. */
const windowButtons = (page: Page, on: string) =>
  page.locator(on).getByRole('group', { name: 'Window', exact: true });
const names = (group: ReturnType<typeof windowButtons>) =>
  group
    .getByRole('button')
    .evaluateAll((all) => all.map((button) => button.getAttribute('aria-label')));

test('opens the server in a window of its own: no menu bar, the page’s title', async () => {
  const { app, page } = await launch();
  // `/` opens the Overview (V91, decision 848), at its own address: the open token gone from it.
  expect(page.url()).toBe(`${symbiote.url}overview`);
  // Traded for the page key (SC1), kept in the window's storage: its writes are the page's.
  expect(
    await page.evaluate(async () => {
      const key = localStorage.getItem('symbiote.viewer.key') ?? '';
      const res = await fetch('/api/session', { headers: { 'x-symbiote-key': key } });
      return (await res.json()) as unknown;
    }),
  ).toEqual({ page: true });
  // Shown at `ready-to-show`, Chromium's first paint: after the page's parts are laid out, and on a
  // cold start that falls back to software GL (a CI runner) later than that (fix-ci-green).
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible()))
    .toBe(true);
  const window = await app.evaluate(({ BrowserWindow, Menu }) => {
    const windows = BrowserWindow.getAllWindows();
    return {
      count: windows.length,
      title: windows[0]?.getTitle(),
      visible: windows[0]?.isVisible(),
      menu: Menu.getApplicationMenu(),
    };
  });
  expect(window).toEqual({ count: 1, title: await page.title(), visible: true, menu: null });
  expect(window.title).toMatch(/^Overview · .+ — Symbiote$/);
});

test("keeps Symbiote's pages in the window and hands other links to the browser", async () => {
  const { app, page } = await launch();
  await app.evaluate(({ shell }) => {
    const opened: string[] = [];
    Object.assign(globalThis, { opened });
    shell.openExternal = (url: string) => {
      opened.push(url);
      return Promise.resolve();
    };
  });
  const here = page.url();
  await page.evaluate(() => {
    const link = document.createElement('a');
    link.id = 'out';
    link.href = 'https://example.com/pull/1';
    link.target = '_blank';
    link.textContent = 'a pull request';
    document.body.append(link);
  });
  await page.locator('#out').click();
  await page.evaluate(() => window.location.assign('https://example.com/elsewhere'));
  await page.evaluate(() => window.location.assign('file:///etc/passwd'));
  await expect
    .poll(() => app.evaluate(() => (globalThis as { opened?: string[] }).opened))
    .toEqual(['https://example.com/pull/1', 'https://example.com/elsewhere']);
  expect(page.url()).toBe(here);
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1);
});

test('back and forward with Alt+arrows, zoom with Ctrl+= and Ctrl+0', async () => {
  const { app, page } = await launch();
  await page.keyboard.press('s');
  await expect(page).toHaveURL(/\/settings$/);
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(page).toHaveURL(/\/overview$/);
  await page.keyboard.press('Alt+ArrowRight');
  await expect(page).toHaveURL(/\/settings$/);

  await press(app, '=', ['control']);
  await expect.poll(() => zoomLevel(app)).toBe(1);
  await press(app, '0', ['control']);
  await expect.poll(() => zoomLevel(app)).toBe(0);
});

test('remembers the window, the zoom and the page’s choices for the next run', async () => {
  const first = await launch();
  await first.page.evaluate(() => window.localStorage.setItem('symbiote.viewer.theme', 'light'));
  // Git's inspector hidden (V119): the window kept only the choices it knew by name.
  await first.page.goto(new URL('/git', first.page.url()).href);
  await first.page.getByRole('button', { name: 'Hide the inspector' }).click();
  await press(first.app, '=', ['control']);
  await expect.poll(() => zoomLevel(first.app)).toBe(1);
  await first.app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.setBounds({ x: 40, y: 30, width: 1000, height: 700 }),
  );
  await first.app.close();
  const state = JSON.parse(readFileSync(join(config, 'symbiote', 'app', 'state.json'), 'utf8')) as {
    window: unknown;
    choices: unknown;
  };
  expect(state).toMatchObject({
    window: { x: 40, y: 30, width: 1000, height: 700, maximized: false },
    zoom: 1,
    choices: { 'symbiote.viewer.theme': 'light', 'symbiote.viewer.git-details': 'hidden' },
  });

  // Another server is another origin, with empty storage: the choices come back before the
  // page's own scripts read them.
  const other = await serveCommits();
  try {
    const second = await launch(await addressOf(other, 'git'));
    expect(await second.page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
    expect(await zoomLevel(second.app)).toBe(1);
    expect(
      await second.app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0]?.getBounds(),
      ),
    ).toEqual({ x: 40, y: 30, width: 1000, height: 700 });
    // Wide enough, zoomed, for the inspector to stand beside the page: it stays hidden.
    await second.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.setBounds({ x: 0, y: 0, width: 1800, height: 1000 }),
    );
    await second.page.waitForFunction(() => window.innerWidth === 1500);
    await expect(second.page.getByRole('button', { name: 'Show the inspector' })).toBeVisible();
  } finally {
    other.stop();
  }
});

// No first-time intro (decision 1157; V39's koi before): a fresh config folder opens the window on
// its first page with nothing over it, silent, and the page never asks for one.
test('a fresh config opens the window on its first page, nothing over it', async () => {
  const home = mkdtempSync(join(tmpdir(), 'symbiote-app-home-'));
  const first = await serveCommits({ HOME: home, XDG_CONFIG_HOME: join(home, '.config') });
  try {
    const { app, page } = await launch(await addressOf(first));
    const asked: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/intro') asked.push(request.method());
    });
    await expect(page.locator('.overview')).toBeVisible();
    await expect(page.locator('.intro')).toHaveCount(0);
    expect(
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0]?.webContents.isCurrentlyAudible(),
      ),
    ).toBe(false);
    await page.reload();
    await expect(page.locator('.overview')).toBeVisible();
    expect(asked).toEqual([]);
    expect(existsSync(join(home, '.config', 'symbiote', 'intro.json'))).toBe(false);
  } finally {
    first.stop();
    rmSync(home, { recursive: true, force: true });
  }
});

test('closing the window ends the app', async () => {
  const { app } = await launch();
  const ended = new Promise((resolve) => app.process().once('exit', resolve));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
  await ended;
});

test('says so and ends when the server is not there', async () => {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));

  const child = spawn(electron as string, [desktop, '--url', `http://127.0.0.1:${port}/`], {
    env: appEnv(config),
  });
  let stderr = '';
  child.stderr.on('data', (data: Buffer) => (stderr += data.toString()));
  const code = await new Promise((resolve) => child.once('exit', resolve));
  expect(code).toBe(1);
  expect(stderr).toMatch(
    new RegExp(`^symbiote app: could not load http://127\\.0\\.0\\.1:${port}/: `, 'm'),
  );
});

test('symbiote view opens its window, and ends when the window closes', async () => {
  const cli = spawn(process.execPath, [join(root, 'packages/cli/dist/bin.js'), 'view'], {
    cwd: symbiote.repo,
    env: {
      ...appEnv(config),
      SYMBIOTE_CLAUDE: '/nonexistent/claude',
      SYMBIOTE_CODEX: '/nonexistent/codex',
      SYMBIOTE_USAGE: 'off',
    },
  });
  let output = '';
  cli.stdout.on('data', (data: Buffer) => (output += data.toString()));
  cli.stderr.on('data', (data: Buffer) => (output += data.toString()));
  const ended = new Promise((resolve) => cli.once('exit', resolve));
  try {
    await expect.poll(() => output).toMatch(/Symbiote viewer: http:\/\/127\.0\.0\.1:\d+\//);
    await expect.poll(() => output, { timeout: 30_000 }).toContain("Symbiote's window is open");
    // The app is the command's child, found by its command line: the command's other children
    // (git) come and go.
    const app = execFileSync('pgrep', ['-P', String(cli.pid), '-f', 'packages/desktop'], {
      encoding: 'utf8',
    }).trim();
    expect(app).toMatch(/^\d+$/);
    process.kill(Number(app), 'SIGTERM');
    expect(await ended).toBe(0);
    expect(output).not.toContain('opening the browser');
  } finally {
    cli.kill();
  }
});

// Symbiote's own window (N1c, N1d; V119, decisions 1254, 1262): no system frame and no title bar. The
// toolbar and the sidebar's top move it, and its buttons stand on them. All else is the page a browser
// shows (title-bar.spec.ts compares the two).
test.describe('the window', () => {
  test('the toolbar and the sidebar’s top are its title bar: they move it, its buttons stand on them', async () => {
    const { page } = await launch(await addressOf(symbiote, 'git'));
    for (const bar of ['.sidenav-top', '.shell-main .page-head']) {
      expect(await style(page, bar, '-webkit-app-region'), bar).toBe('drag');
      expect(await style(page, bar, 'height'), bar).toBe('52px');
      expect(await style(page, `${bar} button`, '-webkit-app-region'), bar).toBe('no-drag');
    }
    // On Linux the window's buttons are Symbiote's (N1d): no overlay of the system's over the page.
    expect(
      await page.evaluate(
        () =>
          (navigator as Navigator & { windowControlsOverlay: { visible: boolean } })
            .windowControlsOverlay.visible,
      ),
    ).toBe(false);
    // A Mac's three, before the project's name (V88: Symbiote's no longer beside it).
    expect(await names(windowButtons(page, '.sidenav-top'))).toEqual([
      'Close',
      'Minimize',
      'Maximize',
    ]);
    await expect(windowButtons(page, '.page-head')).toHaveCount(0);
    await expect(page.locator('.sidenav-brand')).toHaveAccessibleName(/^Symbiote, .+/);

    // The sidebar away, they stand on the toolbar, before the button that brings it back.
    await page.getByRole('button', { name: 'Hide the sidebar' }).click();
    await expect(page.locator('.shell')).toHaveClass(/folded/);
    await expect(windowButtons(page, '.page-head')).toBeVisible();
    await page.getByRole('button', { name: 'Show the sidebar' }).click();
    await expect(windowButtons(page, '.sidenav-top')).toBeVisible();
    await expect(windowButtons(page, '.page-head')).toHaveCount(0);
  });

  test('follows the look: the theme, the side its buttons stand on; no overlay of the system’s', async () => {
    const { app, page } = await launch();
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0];
      if (!window) return;
      const calls: Electron.TitleBarOverlayOptions[] = [];
      Object.assign(globalThis, { overlay: calls });
      const set = window.setTitleBarOverlay.bind(window);
      window.setTitleBarOverlay = (options) => {
        calls.push(options);
        set(options);
      };
    });
    // As Settings' Appearance does it (look.spec.ts).
    const showTheme = (theme: string) =>
      page.evaluate(
        (chosen) =>
          (
            window as unknown as { symbioteLook: { showTheme(theme: string): void } }
          ).symbioteLook.showTheme(chosen),
        theme,
      );
    const title = page.locator('.page-head h1').first();
    await showTheme('light');
    await expect(title).toHaveCSS('color', 'rgb(21, 23, 26)');
    await showTheme('dark');
    await expect(title).toHaveCSS('color', 'rgb(244, 245, 248)');
    // The overlay is the system's buttons' on Windows: none on Linux.
    expect(await app.evaluate(() => (globalThis as { overlay?: unknown[] }).overlay?.length)).toBe(
      0,
    );

    // At the right, in the order a desktop there has them: this machine's choice (decision 1262),
    // made in another window and read as this one comes to the front.
    try {
      await post(page, '/api/appearance', { buttons: 'right' });
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await expect(windowButtons(page, '.page-head')).toBeVisible();
      expect(await names(windowButtons(page, '.page-head'))).toEqual([
        'Minimize',
        'Maximize',
        'Close',
      ]);
      await expect(windowButtons(page, '.sidenav-top')).toHaveCount(0);
    } finally {
      await post(page, '/api/appearance', { buttons: 'left' });
    }
  });

  test('on Linux the corners are Symbiote’s: round until maximized; its buttons ask the window (N1d)', async () => {
    const { app, page } = await launch();
    await recordWindow(app);
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-frame', 'own');
    await expect(html).toHaveAttribute('data-window', 'normal');
    // The page carries the window's background and corners; around it, the window is clear.
    expect(await style(page, 'html', 'background-color')).toBe('rgba(0, 0, 0, 0)');
    expect(await style(page, 'body', 'background-color')).toBe('rgba(0, 0, 0, 0)');
    expect(await style(page, '.shell', 'background-image')).toContain('hills-dark.webp');
    // Cut where they stand, not on the window as a whole, which the processor would draw twice
    // (V119): the sidebar's two, the toolbar's and the last pane's.
    expect(await style(page, '.shell', 'border-radius')).toBe('12px');
    expect(await style(page, '.shell', 'overflow')).not.toBe('clip');
    expect(await style(page, '.sidenav', 'border-radius')).toBe('12px 0px 0px 12px');
    expect(await style(page, '.page-head', 'border-top-right-radius')).toBe('12px');
    expect(await style(page, '.panes > :last-child', 'border-bottom-right-radius')).toBe('12px');

    const bar = page.locator('.sidenav-top');
    await bar.getByRole('button', { name: 'Minimize', exact: true }).click();
    await bar.getByRole('button', { name: 'Maximize', exact: true }).click();
    await expect.poll(() => calls(app)).toEqual(['minimize', 'maximize']);
    // The window says it is maximized (the display has no window manager to do it): square.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.emit('maximize'));
    await expect(html).toHaveAttribute('data-window', 'maximized');
    expect(await style(page, '.shell', 'border-radius')).toBe('0px');
    await bar.getByRole('button', { name: 'Restore', exact: true }).click();
    await expect.poll(() => calls(app)).toEqual(['minimize', 'maximize', 'unmaximize']);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.emit('unmaximize'));
    await expect(html).toHaveAttribute('data-window', 'normal');
    await expect(bar.getByRole('button', { name: 'Maximize', exact: true })).toBeVisible();
    // Full screen is square too.
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.emit('enter-full-screen'),
    );
    await expect(html).toHaveAttribute('data-window', 'maximized');
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.emit('leave-full-screen'),
    );
    await expect(html).toHaveAttribute('data-window', 'normal');

    await bar.getByRole('button', { name: 'Close', exact: true }).click();
    await expect.poll(() => calls(app)).toEqual(['minimize', 'maximize', 'unmaximize', 'close']);
  });

  test('a workspace: the page a browser shows, its shell a real one', async () => {
    const served = await serveWorkspaces();
    try {
      const { page } = await launch(await addressOf(served));
      await startWorkspace(page, 'feature/add-clamp', 'Add clamp');
      const here = page.getByRole('region', { name: 'Workspace feature/add-clamp' });
      await expect(here.getByRole('tab', { name: 'Thread' })).toBeVisible();
      await here.getByRole('tab', { name: 'Brief' }).click();
      await expect(page.locator('.workspace-brief')).toBeVisible();
      // A shell of the person's own (V45), from its menu: the terminals then have tabs of their own.
      await here.getByRole('button', { name: 'More actions' }).click();
      await here.getByRole('menuitem', { name: 'New Terminal' }).click();
      const terminals = here.getByRole('tablist', { name: 'Terminals' });
      await expect(terminals.getByRole('tab', { name: 'Shell 1' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await expect(page.locator('.agent-terminal .xterm-rows').last()).toContainText('shell$');
    } finally {
      served.stop();
    }
  });

  test('closing with a prompt not saved asks first, in a dialog of the system', async () => {
    const { app, page } = await launch();
    await page.goto(`${symbiote.url}settings?prompt=start.spike`);
    await page
      .locator('.settings-editor')
      .getByRole('textbox', { name: 'Spike prompt' })
      .fill('Spike {branch}.\n\n{brief}\n');
    await app.evaluate(({ dialog }) => {
      const asked: string[] = [];
      Object.assign(globalThis, { asked });
      dialog.showMessageBoxSync = ((_window: unknown, options: { message: string }) => {
        asked.push(options.message);
        return 1;
      }) as typeof dialog.showMessageBoxSync;
    });
    // Playwright hears the page's beforeunload too. With a listener it leaves it to the app;
    // without one it dismisses a dialog Electron never shows, and fails.
    page.on('dialog', () => undefined);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
    await expect
      .poll(() => app.evaluate(() => (globalThis as { asked?: string[] }).asked))
      .toEqual(['Leave this page? What you changed is not saved.']);
    expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1);

    await app.evaluate(({ dialog }) => {
      dialog.showMessageBoxSync = () => 0;
    });
    const ended = new Promise((resolve) => app.process().once('exit', resolve));
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
    await ended;
  });
});

// What waits for the person, on the window's icon (N2), as X11 has it for the taskbar (read with
// xprop): a dot in the accent at its top-right while an agent waits; a blink, X11's urgency hint,
// from when more waits while the person is in another window until they come back.
test.describe('what waits for you, on the taskbar (N2)', () => {
  const xprop = (() => {
    try {
      execFileSync('which', ['xprop'], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  })();
  test.skip(!xprop, "reads the window's icon from X11: xprop");

  // V119 (decisions 1256, 1257): what waits for the person is in the accent, blue at first.
  const ACCENT = 'ff2e8bff';
  /** A property of the window, as numbers (xprop's `format`: `32c`, `32i`); none when unset. */
  const property = (id: string, name: string, format: string) => {
    const text = execFileSync(
      'xprop',
      ['-display', display.name, '-id', id, '-len', '4000000', '-notype'].concat([
        '-f',
        name,
        format,
        '=$0+',
        name,
      ]),
      { encoding: 'utf8', maxBuffer: 1 << 26 },
    );
    if (!text.startsWith(`${name}=`)) return [];
    return text
      .slice(name.length + 1)
      .split(',')
      .map((value) => Number(value.trim()));
  };
  /** The icon's pixel at the dot's centre (ARGB), in its first and largest size. */
  const dot = (id: string) => {
    const [width = 0, height = 0, ...pixels] = property(id, '_NET_WM_ICON', '32c');
    const at = Math.floor(0.23 * height) * width + Math.floor(0.77 * width);
    return ((pixels[at] ?? 0) >>> 0).toString(16);
  };
  /** Whether the window asks for the person: WM_HINTS' urgency bit (256). */
  const urgent = (id: string) => ((property(id, 'WM_HINTS', '32i')[0] ?? 0) & 256) > 0;

  test('a dot while an agent waits; a blink until its window has the focus', async () => {
    const served = await serveWorkspaces();
    try {
      const { app, page } = await launch(await addressOf(served));
      const id = await app.evaluate(({ BrowserWindow }) => {
        const handle = BrowserWindow.getAllWindows()[0]?.getNativeWindowHandle();
        return `0x${(handle?.readUInt32LE(0) ?? 0).toString(16)}`;
      });
      // A minimized window reads as often as a shown one: Chromium's minute-long wake-ups are off.
      expect(
        await app.evaluate(({ app }) => app.commandLine.getSwitchValue('disable-features')),
      ).toContain('IntensiveWakeUpThrottling');
      // The S: opaque, not the accent, where the dot goes.
      expect(dot(id)).toMatch(/^ff/);
      expect(dot(id)).not.toBe(ACCENT);
      await startWorkspace(page, 'feature/add-clamp', 'Add clamp');

      // The person is in another window when its agent asks.
      await app.evaluate(async ({ BrowserWindow }) => {
        const elsewhere = new BrowserWindow({ width: 300, height: 200 });
        Object.assign(globalThis, { elsewhere });
        await elsewhere.loadURL('data:text/html,elsewhere');
        elsewhere.focus();
      });
      served.session('feature/add-clamp', { state: 'blocked', waitingFor: 'permission prompt' });
      await expect.poll(() => dot(id), { timeout: 15_000 }).toBe(ACCENT);
      expect(urgent(id)).toBe(true);

      // Back in Symbiote's window: no more blink; the dot stays while it waits.
      await app.evaluate(({ BrowserWindow }) => {
        const { elsewhere } = globalThis as unknown as { elsewhere: unknown };
        BrowserWindow.getAllWindows()
          .find((window) => window !== elsewhere)
          ?.focus();
      });
      await expect.poll(() => urgent(id)).toBe(false);
      expect(dot(id)).toBe(ACCENT);

      // Answered: the plain S again.
      served.session('feature/add-clamp', { state: 'working' });
      await expect.poll(() => dot(id), { timeout: 15_000 }).not.toBe(ACCENT);
    } finally {
      served.stop();
    }
  });
});

// From the desktop's launcher (N1b): the app starts the repository's server itself.
test.describe('from the launcher', () => {
  const cli = join(root, 'packages/cli/dist/bin.js');

  /** What `symbiote app install` records, and the repositories opened before. */
  function installed(recent: string[] = [], record = true) {
    mkdirSync(join(config, 'symbiote', 'app'), { recursive: true });
    if (record) {
      writeFileSync(
        join(config, 'symbiote', 'app.json'),
        JSON.stringify({ node: process.execPath, cli, path: process.env.PATH }),
      );
    }
    writeFileSync(
      join(config, 'symbiote', 'app', 'state.json'),
      JSON.stringify({ choices: {}, recent }),
    );
  }

  /** The app as a launcher starts it: no address; never a real agent or your usage. */
  const launcherEnv = () => ({
    ...appEnv(config),
    SYMBIOTE_CLAUDE: '/nonexistent/claude',
    SYMBIOTE_CODEX: '/nonexistent/codex',
    SYMBIOTE_USAGE: 'off',
  });

  async function fromLauncher(
    env: Record<string, string> = {},
  ): Promise<{ app: ElectronApplication; page: Page }> {
    const app = await _electron.launch({
      executablePath: electron as string,
      args: [desktop],
      env: { ...launcherEnv(), ...env },
    });
    running.push(app);
    const page = await app.firstWindow();
    page.on('pageerror', (error) => errors.push(error.message));
    return { app, page };
  }

  /** Until the repository's own page is there, on a server of the app's: the root, moved to it. */
  const served = (page: Page) =>
    expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:\d+\/overview$/, { timeout: 20_000 });

  /** The `symbiote view` the app started: its process ID. */
  const server = (app: ElectronApplication) => {
    try {
      const pid = String(app.process().pid);
      return execFileSync('pgrep', ['-P', pid, '-f', 'bin.js view --no-open'], {
        encoding: 'utf8',
      }).trim();
    } catch {
      return '';
    }
  };

  const alive = (pid: number) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };

  test('opens the last repository on a server of its own, stopped with the window', async () => {
    installed([symbiote.repo]);
    const { app, page } = await fromLauncher();
    await served(page);
    await expect.poll(() => server(app)).toMatch(/^\d+$/);
    const pid = Number(server(app));

    const ended = new Promise((resolve) => app.process().once('exit', resolve));
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
    await ended;
    await expect.poll(() => alive(pid)).toBe(false);
  });

  test('its server ends with the app, even a killed one', async () => {
    installed([symbiote.repo]);
    const { app, page } = await fromLauncher();
    await served(page);
    await expect.poll(() => server(app)).toMatch(/^\d+$/);
    const pid = Number(server(app));
    app.process().kill('SIGKILL');
    await expect.poll(() => alive(pid), { timeout: 10_000 }).toBe(false);
  });

  test('the start page: a folder that is no repository, then one; the recent list', async () => {
    installed();
    const { app, page } = await fromLauncher();
    await expect(page.getByRole('heading', { name: 'Symbiote', exact: true })).toBeVisible();
    await expect(page.getByText('The repositories you open show here.')).toBeVisible();

    const notes = mkdtempSync(join(tmpdir(), 'symbiote-notes-'));
    try {
      await app.evaluate(
        ({ dialog }, chosen) => {
          dialog.showOpenDialog = () =>
            Promise.resolve({ canceled: false, filePaths: [chosen.shift() ?? ''] });
        },
        [notes, symbiote.repo],
      );
      await page.getByRole('button', { name: 'Open a Repository…' }).click();
      await expect(
        page.getByRole('heading', { name: `${basename(notes)} is no git repository yet` }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Open a Repository…' }).click();
      await served(page);
      const state = JSON.parse(
        readFileSync(join(config, 'symbiote', 'app', 'state.json'), 'utf8'),
      ) as {
        recent: string[];
      };
      expect(state.recent).toEqual([symbiote.repo]);
    } finally {
      rmSync(notes, { recursive: true, force: true });
    }
  });

  test('the start page makes a plain folder a repository, once asked, and opens it (NU11)', async () => {
    const home = mkdtempSync(join(tmpdir(), 'symbiote-home-'));
    const outside = mkdtempSync(join(tmpdir(), 'symbiote-outside-'));
    const notes = join(home, 'notes');
    mkdirSync(notes);
    installed();
    const { app, page } = await fromLauncher({ HOME: home });
    try {
      await app.evaluate(
        ({ dialog }, chosen) => {
          dialog.showOpenDialog = () =>
            Promise.resolve({ canceled: false, filePaths: [chosen.shift() ?? ''] });
        },
        [outside, notes],
      );
      const init = page.getByRole('button', { name: 'Run git init' });
      await page.getByRole('button', { name: 'Open a Repository…' }).click();
      await expect(init).toBeVisible();
      expect(readdirSync(outside)).toEqual([]);
      // Refused as the projects window refuses it: nothing written, and why.
      await init.click();
      await expect(page.getByRole('heading', { name: / did not open$/ })).toBeVisible();
      await expect(page.getByRole('status')).toContainText('Only a folder in your home');
      expect(readdirSync(outside)).toEqual([]);

      await page.getByRole('button', { name: 'Open a Repository…' }).click();
      await expect(
        page.getByRole('heading', { name: 'notes is no git repository yet' }),
      ).toBeVisible();
      await expect(page.getByRole('status')).toContainText(
        'it adds a .git folder and nothing else',
      );
      expect(readdirSync(notes)).toEqual([]);
      await init.click();
      await served(page);
      expect(readdirSync(notes)).toEqual(['.git']);
      await expect(page.getByRole('link', { name: 'Set Up Project' })).toBeVisible();
    } finally {
      rmSync(home, { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    }
  });

  test('the start page opens one that did not open, or stopped, again (V119)', async () => {
    const late = mkdtempSync(join(tmpdir(), 'symbiote-late-'));
    // Gone as it is opened, there again as it is tried again.
    rmSync(late, { recursive: true });
    installed();
    const { app, page } = await fromLauncher();
    try {
      await app.evaluate(({ dialog }, folder) => {
        dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [folder] });
      }, late);
      // Ctrl+O, as its button's tooltip says.
      await expect(page.getByRole('heading', { name: 'No repository is open' })).toBeVisible();
      await page.keyboard.press('Control+o');
      await expect(page.getByRole('heading', { name: / did not open$/ })).toBeVisible();
      execFileSync('git', ['init', '-q', late]);
      await page.getByRole('button', { name: 'Try Again' }).click();
      await served(page);

      await expect.poll(() => server(app)).toMatch(/^\d+$/);
      process.kill(Number(server(app)), 'SIGKILL');
      await expect(page.getByRole('heading', { name: `${basename(late)} stopped` })).toBeVisible();
      await expect(page.getByRole('status')).toHaveText(
        'Its server was ended (SIGKILL). Its last lines are in Symbiote’s log.',
      );
      // It is among the recent ones by now, by its folder.
      const recent = page.getByRole('complementary', { name: 'Recent repositories' });
      await expect(recent.getByRole('listitem')).toHaveText([new RegExp(basename(late))]);
      await page.getByRole('button', { name: 'Open Again' }).click();
      await served(page);
    } finally {
      rmSync(late, { recursive: true, force: true });
    }
  });

  test('the start page is the window it becomes: its frame, its buttons, its look (N1d, V119)', async () => {
    installed();
    // This machine's look, and what the viewer keeps: the theme, the sidebar's width.
    writeFileSync(
      join(config, 'symbiote', 'appearance.json'),
      JSON.stringify({ background: 'sea', glass: 40, accent: 'green', buttons: 'left' }),
    );
    writeFileSync(
      join(config, 'symbiote', 'app', 'state.json'),
      JSON.stringify({
        choices: {
          'symbiote.viewer.theme': 'light',
          'symbiote.viewer.widths': '{"sidenav":320}',
        },
        recent: ['/nowhere/storefront'],
      }),
    );
    const { app, page } = await fromLauncher();
    // What the page may not load, its policy says on the console.
    const refused: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') refused.push(message.text());
    });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Symbiote', exact: true })).toBeVisible();
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', 'light');
    await expect(html).toHaveAttribute('data-accent', 'green');
    expect(await style(page, '.shell', 'background-image')).toMatch(
      /^url\("file:\/\/.+\/viewer\/public\/backgrounds\/sea-light\.webp"\)$/,
    );
    expect(await page.evaluate(() => document.fonts.check('15px "Inter Variable"'))).toBe(true);
    expect((await page.locator('.sidenav').boundingBox())?.width).toBe(320);
    // A folder that is gone is not offered.
    await expect(page.getByRole('listitem')).toHaveCount(0);
    expect(refused).toEqual([]);

    await recordWindow(app);
    await expect(html).toHaveAttribute('data-frame', 'own');
    expect(await style(page, '.shell', 'border-radius')).toBe('12px');
    expect(await names(windowButtons(page, '.sidenav-top'))).toEqual([
      'Close',
      'Minimize',
      'Maximize',
    ]);
    const bar = page.locator('.sidenav-top');
    await bar.getByRole('button', { name: 'Maximize', exact: true }).click();
    await bar.getByRole('button', { name: 'Close', exact: true }).click();
    await expect.poll(() => calls(app)).toEqual(['maximize', 'close']);
  });

  test('launched again, the running app takes it: one window', async () => {
    installed([symbiote.repo]);
    const { app, page } = await fromLauncher();
    await served(page);
    const again = spawn(electron as string, [desktop], { env: launcherEnv() });
    expect(await new Promise((resolve) => again.once('exit', resolve))).toBe(0);
    expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1);
  });

  test('says what to run when symbiote app install never ran', async () => {
    installed([symbiote.repo], false);
    const { page } = await fromLauncher();
    await expect(page.getByRole('status')).toContainText('run symbiote app install in a terminal');
  });
});
