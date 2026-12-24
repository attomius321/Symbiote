import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { checkRunner, type CheckMessage } from '../src/to-check-runner.js';

// Each test starts programs, which takes seconds on a busy machine.
vi.setConfig({ testTimeout: 60_000 });

// Stands in for the CLI: answers by the base's first letter.
const FAKE_CLI = `
import { readFileSync } from 'node:fs';
const [, , command, base, head, ...rest] = process.argv;
const at = (step) => process.send({ check: { step } });
if (base.startsWith('a')) {
  process.send({ check: 'waiting' });
  at([command, head.slice(0, 1), ...rest].join(' '));
} else if (base.startsWith('o')) {
  at(readFileSync('/proc/self/oom_score_adj', 'utf8').trim());
} else if (base.startsWith('f')) {
  process.stderr.write('Copying the project…\\nsymbiote: No install (npm ci):\\nnpm: no lock\\n');
  process.exitCode = 1;
} else if (base.startsWith('c')) {
  throw new TypeError('the lock is gone');
} else if (base.startsWith('k')) {
  process.kill(process.pid, 'SIGKILL');
} else {
  // At work; 'd' is deaf to being stopped, as one that never comes back from its types.
  process.on('SIGTERM', () => base.startsWith('d') || process.exit(130));
  setInterval(() => {}, 1000);
  at('unit');
}
`;

const folder = tempDir();
const script = join(folder, 'fake-cli.mjs');
writeFileSync(script, FAKE_CLI);
const run = checkRunner({
  command: [process.execPath, script],
  cwd: folder,
  env: process.env,
  stopMs: 300,
});
const pair = (letter: string) => ({ base: letter.repeat(40), head: 'b'.repeat(40) });

describe('checkRunner (V120d)', () => {
  it('runs symbiote to-check on the pair as it is, and tells each step', async () => {
    const told: CheckMessage['check'][] = [];
    const { signal } = new AbortController();
    await run(pair('a'), { signal, onProgress: (step) => told.push(step) });
    expect(told).toEqual(['waiting', { step: 'to-check b --no-merge-base' }]);
  });

  it.runIf(process.platform === 'linux')('is the first to go where memory runs out', async () => {
    const onProgress = vi.fn();
    await run(pair('o'), { signal: new AbortController().signal, onProgress });
    expect(onProgress).toHaveBeenCalledWith({ step: '800' });
  });

  it('fails with its own words, or with how it ended', async () => {
    const options = { signal: new AbortController().signal, onProgress: () => undefined };
    // All of its message: what went wrong stands at the end of it.
    await expect(run(pair('f'), options)).rejects.toThrow(/^No install \(npm ci\):\nnpm: no lock$/);
    // A fault of Symbiote's own: what it was, without where in its code.
    await expect(run(pair('c'), options)).rejects.toThrow(
      /^The check’s process ended with exit code 1: the lock is gone$/,
    );
    await expect(run(pair('k'), options)).rejects.toThrow(
      'The check’s process ended with SIGKILL.',
    );
  });

  it.each(['s', 'd'])('is stopped, also one that does not hear it (%s)', async (letter) => {
    const stop = new AbortController();
    const running = run(pair(letter), { signal: stop.signal, onProgress: () => stop.abort() });
    await expect(running).rejects.toThrow('The check’s process ended with');
  });
});
