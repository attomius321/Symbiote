import { spawn } from 'node:child_process';
import { existsSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { pidLock } from '../src/pid-lock.js';

const others: ReturnType<typeof spawn>[] = [];
afterEach(() => others.splice(0).forEach((p) => p.kill()));

/** Another process that lives while the test does. */
function another(): number {
  const process_ = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)']);
  others.push(process_);
  return process_.pid ?? 0;
}

describe('pidLock', () => {
  it('is one process’s until it lets go, and says whose', async () => {
    const file = join(tempDir(), 'deep', 'x.lock');
    const lock = pidLock(file);
    const free = await lock.take();
    expect(readFileSync(file, 'utf8')).toBe(`${process.pid}\n`);
    expect(await lock.elsewhere()).toBe(false);
    await free?.();
    expect(existsSync(file)).toBe(false);
    writeFileSync(file, `${another()}\n`);
    expect(await lock.elsewhere()).toBe(true);
    expect(await lock.take()).toBeNull();
  });

  it('takes the lock of a process that is gone', async () => {
    const file = join(tempDir(), 'x.lock');
    writeFileSync(file, '999999999\n');
    expect(await pidLock(file).take()).not.toBeNull();
  });

  it('kept fresh, takes one that nobody touched for a while: its number is another program’s now', async () => {
    const file = join(tempDir(), 'x.lock');
    writeFileSync(file, `${another()}\n`);
    const lock = pidLock(file, { staleMs: 60_000 });
    expect(await lock.take()).toBeNull();
    const old = new Date(Date.now() - 61_000);
    utimesSync(file, old, old);
    const free = await lock.take();
    expect(readFileSync(file, 'utf8')).toBe(`${process.pid}\n`);
    await free?.();
  });
});
