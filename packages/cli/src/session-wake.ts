// A stopped Claude Code session continued with a message (fix/hive-night-problems, decision 1362).
// Claude Code still counts a session as running for a moment after `claude stop` answers and its
// list shows no process: a resume then starts a copy instead, without the options the session was
// started with. Such a copy records nothing (no hooks), and has no sandbox and no gate either.
// Measured on 2.1.358: up to 150 ms after the stop a copy 6 of 6 times, from 200 ms on none of 12.
import type { ClaudeCode, PageSessionOptions, SessionOptions } from './claude-code.js';

/** How long a session just stopped is left before it is woken: 5 times the longest it took. */
export const SETTLE_MS = 1_000;

/**
 * A session continued: woken; `adopted`, the short ID of the copy its conversation goes on in, one
 * with the options given; `copy`, that of a copy without them, whose turn nothing records.
 */
export type Woken = { ok: true; adopted?: string; copy?: string } | { ok: false; error: string };

/**
 * Continues a session that is not running with `text`. A copy Claude Code starts in its place is
 * ended before it does much, and the conversation goes on in one started with `options`, whose
 * hooks record it: one stray copy at most, never two at work. `adopt`: at once, where the session is
 * itself a copy without them. `settleMs`: how long it is left first, when it was just stopped.
 */
export async function wakeSession(
  agent: Pick<ClaudeCode, 'resume' | 'stop' | 'remove'>,
  {
    options,
    adopt = false,
    settleMs = 0,
    ...to
  }: {
    sessionId: string;
    cwd: string;
    text: string;
    options?: SessionOptions | PageSessionOptions;
    adopt?: boolean;
    settleMs?: number;
  },
): Promise<Woken> {
  if (settleMs > 0) await new Promise((done) => setTimeout(done, settleMs));
  if (!adopt || !options) {
    const woken = await agent.resume(to);
    if (!woken.ok || !woken.copy || !options) return woken;
    const ended = await agent.stop(woken.copy);
    if (!ended.ok) return woken;
    await agent.remove(woken.copy);
  }
  const started = await agent.resume({ ...to, as: options });
  if (!started.ok) return started;
  return { ok: true, ...(started.copy ? { adopted: started.copy } : {}) };
}
