import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { appearanceIn } from '@symbiote/nexus/appearance';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { startViewServer, type ViewServer } from '../src/server.js';
import { serverKeys } from '../src/server-keys.js';

const KEYS = serverKeys();
const PAGE = {
  'content-type': 'application/json',
  'x-symbiote': '1',
  'x-symbiote-key': KEYS.page,
};
const DEFAULTS = { background: 'hills', glass: 30, accent: 'blue', buttons: 'left' };

let dir: string;
let server: ViewServer;
/** Whether Hive mode is on, for the page's other mark. */
let hive = false;

beforeEach(async () => {
  dir = tempDir();
  hive = false;
  const viewerDir = join(dir, 'viewer');
  mkdirSync(join(viewerDir, 'backgrounds'), { recursive: true });
  writeFileSync(join(viewerDir, 'index.html'), '<!doctype html>\n<html lang="en"></html>');
  writeFileSync(join(viewerDir, 'backgrounds', 'hills-dark.webp'), 'hills');
  server = await startViewServer({
    keys: KEYS,
    viewerDir,
    appearance: appearanceIn(join(dir, 'config')),
    hive: {
      on: () => Promise.resolve(hive),
      since: () => Promise.resolve(undefined),
      set: () => Promise.resolve(),
    },
  });
});

afterEach(async () => {
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

const get = (path: string) => fetch(new URL(path, server.url));
const post = (path: string, body: unknown, headers: Record<string, string> = PAGE) =>
  fetch(new URL(path, server.url), { method: 'POST', headers, body: JSON.stringify(body) });

/** The look the page was sent with. */
async function sentWith(path = '/'): Promise<unknown> {
  const page = await (await get(path)).text();
  const value = /<html[^>]* data-appearance="([^"]*)"/.exec(page)?.[1];
  return value === undefined ? null : JSON.parse(value.replaceAll('&quot;', '"'));
}

const webp = (text: string) =>
  Buffer.concat([Buffer.from('RIFF'), Buffer.from([4, 0, 0, 0]), Buffer.from(`WEBP${text}`)]);
const OWN = {
  dark: webp('dark').toString('base64'),
  light: webp('light').toString('base64'),
  tile: webp('tile').toString('base64'),
};

describe('the look, kept for this machine (V119, decision 1261)', () => {
  it('is in the page it sends, so the first paint is right', async () => {
    expect(await sentWith()).toEqual(DEFAULTS);
    expect(await (await get('/api/appearance')).json()).toEqual(DEFAULTS);
    const changed = await post('/api/appearance', { background: 'sea', glass: 70 });
    expect(changed.status).toBe(200);
    expect(await changed.json()).toEqual({ ...DEFAULTS, background: 'sea', glass: 70 });
    expect(await sentWith()).toEqual({ ...DEFAULTS, background: 'sea', glass: 70 });
  });

  it("stands beside Hive mode's mark", async () => {
    hive = true;
    const page = await (await get('/')).text();
    expect(page).toMatch(/<html[^>]* data-hive="on"[^>]* lang="en">/);
    expect(await sentWith()).toEqual(DEFAULTS);
  });

  it("is changed by Symbiote's own page only, and by what it has", async () => {
    const { 'x-symbiote-key': _, ...keyless } = PAGE;
    expect((await post('/api/appearance', { glass: 1 }, keyless)).status).toBe(403);
    expect(
      (await post('/api/appearance', { glass: 1 }, { ...PAGE, origin: 'http://a.example' })).status,
    ).toBe(403);
    const wrong = await post('/api/appearance', { background: '../../secret' });
    expect(wrong.status).toBe(400);
    expect(await wrong.text()).toContain('background: hills');
    expect(existsSync(join(dir, 'config'))).toBe(false);
    const early = await post('/api/appearance', { background: 'own' });
    expect(early.status).toBe(409);
    expect(await early.json()).toEqual({ error: 'No picture of your own yet: choose one first' });
    expect((await fetch(new URL('/api/appearance', server.url), { method: 'PUT' })).status).toBe(
      405,
    );
  });

  it("shows the person's own picture: kept, served beside Symbiote's, its tile too", async () => {
    expect((await get('/backgrounds/own-dark.webp')).status).toBe(404);
    const kept = await post('/api/appearance/picture', OWN);
    expect(await kept.json()).toEqual({ ...DEFAULTS, background: 'own', own: 1 });
    const served = await get('/backgrounds/own-dark.webp?v=1');
    expect(served.headers.get('content-type')).toBe('image/webp');
    expect(Buffer.from(await served.arrayBuffer())).toEqual(webp('dark'));
    expect((await get('/backgrounds/own-tile.webp')).status).toBe(200);
    expect(await (await get('/backgrounds/hills-dark.webp')).text()).toBe('hills');
    expect((await get('/backgrounds/../appearance.json')).status).toBe(404);
    const { 'x-symbiote-key': _, ...keyless } = PAGE;
    expect((await post('/api/appearance/picture', OWN, keyless)).status).toBe(403);
    expect((await post('/api/appearance/picture', { dark: 'eA==' })).status).toBe(400);
  });

  it('is the built page as it is where a server has no settings folder', async () => {
    const plain = await startViewServer({ keys: KEYS, viewerDir: join(dir, 'viewer') });
    try {
      const page = await fetch(plain.url);
      expect(await page.text()).toBe('<!doctype html>\n<html lang="en"></html>');
      expect((await fetch(new URL('/api/appearance', plain.url))).status).toBe(404);
    } finally {
      await plain.close();
    }
  });
});
