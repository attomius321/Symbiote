import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { openRepo, type ToCheckResult } from '@symbiote/core';
import { afterEach, describe, expect, it } from 'vitest';
import { tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import type { CliContext } from '../src/command-context.js';
import { run } from '../src/main.js';
import { toCheckStore } from '../src/to-check-store.js';
import { project } from './to-check-project.js';

let repo: TestRepo | undefined;
afterEach(() => {
  repo?.cleanup();
  repo = undefined;
});

async function symbiote(argv: string[], options: Partial<CliContext> = {}) {
  let stdout = '';
  let stderr = '';
  const code = await run(argv, {
    cwd: repo?.root ?? process.cwd(),
    stdout: (text) => (stdout += text),
    stderr: (text) => (stderr += text),
    openUrl: () => undefined,
    waitForExit: () => new Promise(() => undefined),
    env: process.env,
    ...options,
  });
  return { code, stdout, stderr };
}

/** An environment whose npm installs this repository's own Vitest, and a cache of its own. */
function shop() {
  const bin = join(tempDir(), 'bin');
  mkdirSync(bin, { recursive: true });
  const modules = resolve(import.meta.dirname, '../../../node_modules');
  writeFileSync(
    join(bin, 'npm'),
    `#!/bin/sh\nmkdir -p node_modules && ln -sfn ${modules}/vitest node_modules/vitest\n`,
  );
  chmodSync(join(bin, 'npm'), 0o755);
  const cache = join(tempDir(), 'cache');
  return {
    cache,
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH ?? ''}`,
      SYMBIOTE_CACHE_DIR: cache,
    },
  };
}

describe('symbiote to-check (V120)', () => {
  it('explains itself, and refuses what it does not know', async () => {
    const help = await symbiote(['to-check', '--help']);
    expect(help.code).toBe(0);
    expect(help.stdout).toContain('Usage: symbiote to-check <base> [head]');
    expect((await symbiote([])).stdout).toMatch(/to-check <base> \[head\]/);
    expect((await symbiote(['to-check'])).code).toBe(2);
    expect((await symbiote(['to-check', 'a', 'b', 'c'])).code).toBe(2);
  });

  it('refuses without a sandbox, and says the way round it', async () => {
    const made = project();
    repo = made.repo;
    const env = { ...process.env, PATH: join(tempDir(), 'empty') };
    const { code, stderr } = await symbiote(['to-check', made.base, made.head], { env });
    expect(code).toBe(1);
    expect(stderr).toMatch(/sandbox.*--no-sandbox/s);
  });

  it('prints the places no test holds, keeps the result, and tells symbiote view each step', async () => {
    const made = project();
    repo = made.repo;
    const { env, cache } = shop();
    const told: unknown[] = [];
    const onCheck = (check: unknown) => void told.push(check);
    const args = ['to-check', made.base, made.head, '--no-sandbox'];
    const { code, stdout, stderr } = await symbiote(args, { env, onCheck });
    expect(stderr).toMatch(/^Copying the project…\nRunning the unit tests…\nBreaking the code…/);
    expect(code).toBe(0);
    expect(stdout).toContain('4 lines to check, 2 held by tests, 2 words, types and looks');
    expect(stdout).toContain('- line 4, total: `sum > 100` with >= for >, 2 tests ran');
    expect(told[0]).toEqual({ step: 'copy' });
    expect(told).toContainEqual({ step: 'breaks', count: { done: 0, of: 10 } });

    const { id } = await openRepo(repo.root);
    const kept = await toCheckStore(join(cache, 'state', id)).read(made.base, made.head);
    expect(kept).toMatchObject({ state: 'done', result: { lines: { check: 4 } } });
    expect(existsSync(join(cache, 'to-check.lock'))).toBe(false);

    // As JSON, against the merge base unless told otherwise.
    const json = await symbiote([...args, '--json'], { env });
    const result = JSON.parse(json.stdout) as ToCheckResult;
    expect(result.places).toHaveLength(2);
    expect([result.base, result.head]).toEqual([made.base, made.head]);
  }, 60_000);

  it('waits for the check of another process, and stops when it is told to', async () => {
    const made = project();
    repo = made.repo;
    const { env, cache } = shop();
    mkdirSync(cache, { recursive: true });
    // This test's parent lives as long as it does.
    writeFileSync(join(cache, 'to-check.lock'), `${process.ppid}\n`);
    let exit: () => void = () => undefined;
    const told: unknown[] = [];
    const { code, stderr } = await symbiote(['to-check', made.base, '--no-sandbox'], {
      env,
      onCheck: (check) => {
        told.push(check);
        setTimeout(() => exit(), 50);
      },
      waitForExit: () => new Promise((resolve) => (exit = resolve)),
    });
    expect(told).toEqual(['waiting']);
    expect(code).toBe(130);
    expect(stderr).toContain('Another check runs on this machine');
    expect(readFileSync(join(cache, 'to-check.lock'), 'utf8')).toBe(`${process.ppid}\n`);
  }, 30_000);
});

describe('toCheckStore', () => {
  it('keeps an answer for each pair of commits, the newest ones', async () => {
    const store = toCheckStore(join(tempDir(), 'state'), { most: 2 });
    const sha = (n: number) => String(n).repeat(40);
    expect(await store.read(sha(1), sha(2))).toBeNull();
    for (const n of [2, 3, 4]) {
      await store.write(sha(1), sha(n), { state: 'failed', why: `no ${n}` });
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    expect(await store.read(sha(1), sha(4))).toEqual({ state: 'failed', why: 'no 4' });
    expect(await store.read(sha(1), sha(2))).toBeNull();
    await store.remove(sha(1), sha(4));
    expect(await store.read(sha(1), sha(4))).toBeNull();
    expect(await store.read(sha(1), '../../x')).toBeNull();
  });
});
