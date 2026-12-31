import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { writeViewRecord } from '../src/mcp-bridge.js';
import { watchHook } from '../src/nucleus-watch.js';

// Alpha Ceph's Stop hook (decision 1373): it asks the `symbiote view` it works for whether a `wait`
// is missing, and gives Claude Code the words that keep the turn going. Anything wrong lets it end.

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const clean of cleanups.splice(0)) await clean();
});

/** A `symbiote view` that answers as `answer` does, and its record. */
async function view(answer: (req: IncomingMessage, res: ServerResponse) => void, key?: string) {
  const seen: { path: string; key: unknown }[] = [];
  const server = createServer((req, res) => {
    seen.push({ path: `${req.method} ${req.url}`, key: req.headers['x-symbiote-key'] });
    answer(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const dir = tempDir();
  const file = join(dir, 'view.json');
  await writeViewRecord(file, {
    url: `http://127.0.0.1:${port}/`,
    pid: process.pid,
    root: '/home/p/trial',
    started: 'now',
    ...(key ? { key } : {}),
  });
  const close = () =>
    new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  cleanups.push(close, () => rmSync(dir, { recursive: true, force: true }));
  return { file, seen, close };
}

const json =
  (value: unknown, status = 200) =>
  (_: unknown, res: ServerResponse) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(typeof value === 'string' ? value : JSON.stringify(value));
  };

const STOP = { hook_event_name: 'Stop', session_id: 's-1', stop_hook_active: false };

describe("Alpha Ceph's Stop hook (decision 1373)", () => {
  it("asks its symbiote view with the bridge's key, and keeps the turn going with its words", async () => {
    const v = await view(json({ ask: 'Call wait now.' }), 'bridge-key');
    expect(JSON.parse((await watchHook(STOP, v.file)) ?? '')).toEqual({
      hookSpecificOutput: { hookEventName: 'Stop', additionalContext: 'Call wait now.' },
    });
    expect(await watchHook({ ...STOP, stop_hook_active: true }, v.file)).not.toBeNull();
    expect(v.seen).toEqual([
      { path: 'GET /api/mcp/watch?session=s-1', key: 'bridge-key' },
      { path: 'GET /api/mcp/watch?session=s-1&again=1', key: 'bridge-key' },
    ]);
  });

  it('lets the turn end when there is nothing to ask', async () => {
    const v = await view(json({}), 'bridge-key');
    expect(await watchHook(STOP, v.file)).toBeNull();
  });

  it('asks at no other event, and with no session', async () => {
    const v = await view(json({ ask: 'x' }), 'bridge-key');
    for (const input of [
      { ...STOP, hook_event_name: 'StopFailure' },
      { ...STOP, session_id: undefined },
      null,
      'Stop',
    ]) {
      expect(await watchHook(input, v.file)).toBeNull();
    }
    expect(v.seen).toEqual([]);
  });

  it('lets the turn end on anything wrong: no view, a refusal, no JSON, no answer in time', async () => {
    const refused = await view(json('forbidden', 403), 'bridge-key');
    expect(await watchHook(STOP, refused.file)).toBeNull();
    const odd = await view(json('{not json'), 'bridge-key');
    expect(await watchHook(STOP, odd.file)).toBeNull();
    const words = await view(json({ ask: 7 }), 'bridge-key');
    expect(await watchHook(STOP, words.file)).toBeNull();
    const hung = await view(() => undefined, 'bridge-key');
    const at = Date.now();
    expect(await watchHook(STOP, hung.file, 100)).toBeNull();
    expect(Date.now() - at).toBeLessThan(2_000);
    await hung.close();
    expect(await watchHook(STOP, hung.file)).toBeNull();
    // A record from before SC1, and none.
    const keyless = await view(json({ ask: 'x' }));
    expect(await watchHook(STOP, keyless.file)).toBeNull();
    expect(keyless.seen).toEqual([]);
    writeFileSync(keyless.file, 'nothing');
    expect(await watchHook(STOP, keyless.file)).toBeNull();
    expect(await watchHook(STOP, '/nowhere/view.json')).toBeNull();
  });
});
