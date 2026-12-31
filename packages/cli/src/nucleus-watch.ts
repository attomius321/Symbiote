// Alpha Ceph's watch (decision 1373), run by its hook (`nucleus-hook.ts --watch=<view's record>`)
// when a turn ends. Hive's stops reach it only through a `wait` it called: Symbiote starts no turn
// of an agent's (364), so a turn that ended with none running left each later stop with nobody. The
// `symbiote view` it works for says whether one is missing (`GET /api/mcp/watch`), and its words go
// to Claude Code, which goes on with the turn. Whatever goes wrong here lets the turn end.
import { request } from 'node:http';
import { readViewRecord } from './mcp-bridge.js';

/** Most the question may take: Claude Code waits for it at the end of a turn. */
const CAP_MS = 3_000;

/** The answer's text to a read of `url` with the bridge's key; null for any other than a 200. */
function readText(url: URL, key: string, capMs: number): Promise<string | null> {
  return new Promise((resolve) => {
    const none = () => resolve(null);
    const req = request(
      url,
      { headers: { 'x-symbiote-key': key }, signal: AbortSignal.timeout(capMs) },
      (res) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (text += chunk));
        res.on('end', () => resolve(res.statusCode === 200 ? text : null));
        res.on('error', none);
      },
    );
    req.on('error', none);
    req.end();
  });
}

/**
 * What the hook answers the event `input`, for the `symbiote view` whose record is at `view`: the
 * words that keep the turn going, as Claude Code reads them, or null to let it end.
 */
export async function watchHook(
  input: unknown,
  view: string,
  capMs = CAP_MS,
): Promise<string | null> {
  const event = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  if (event.hook_event_name !== 'Stop' || typeof event.session_id !== 'string') return null;
  const record = readViewRecord(view);
  if (!record?.key) return null;
  const url = new URL('api/mcp/watch', record.url);
  url.searchParams.set('session', event.session_id);
  if (event.stop_hook_active === true) url.searchParams.set('again', '1');
  const text = await readText(url, record.key, capMs);
  try {
    const { ask } = JSON.parse(text ?? '{}') as { ask?: unknown };
    if (typeof ask !== 'string') return null;
    // The turn goes on with these words; a `decision: block` does too, but is shown as a problem.
    const output = { hookEventName: 'Stop', additionalContext: ask };
    return JSON.stringify({ hookSpecificOutput: output });
  } catch {
    return null;
  }
}
