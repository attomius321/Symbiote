import { spawn } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const MODULE = new URL('../src/wait-for-exit.ts', import.meta.url).href;
// The child runs the source itself, with Node's own type stripping (Node 22.18 and later).
const strips = Boolean((process.features as { typescript?: unknown }).typescript);

/** A command started with a channel to this process, as `symbiote view` starts one. */
function command(work: string, env: Record<string, string> = {}) {
  const script = `const { exitWaiter } = await import('${MODULE}');
    const waitForExit = exitWaiter(process.env);\n${work}`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    env: { ...process.env, ...env },
  });
  // Not `close`: Node never says it once this side has disconnected.
  const ended = new Promise<number | null>((resolve) => child.once('exit', resolve));
  return { child, ended };
}

describe.skipIf(!strips)('exitWaiter', () => {
  it('does not keep a command that is done from ending (V120)', async () => {
    const { ended } = command(`void waitForExit(); process.send('done');`);
    expect(await ended).toBe(0);
  });

  it('tells a command at work that what started it has ended', async () => {
    const { child, ended } = command(
      `setInterval(() => {}, 1000); process.send('at work'); await waitForExit(); process.exit(7);`,
    );
    child.once('message', () => child.disconnect());
    expect(await ended).toBe(7);
  });

  it('stops with the input the desktop’s app holds, and hands that on to nothing it starts', async () => {
    // A check that `symbiote view` started took it over, and stopped at once: it has no input.
    const { child, ended } = command(
      `setInterval(() => {}, 1000); process.send(process.env.SYMBIOTE_STDIN_STOPS ?? 'gone');
       await waitForExit(); process.exit(7);`,
      { SYMBIOTE_STDIN_STOPS: '1' },
    );
    const left = new Promise((resolve) => child.once('message', resolve));
    expect(await ended).toBe(7);
    expect(await left).toBe('gone');
  });
});
