import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openRepo } from '@symbiote/core';
import type { Logger } from '@symbiote/log';
import { afterEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { repositoryChecks } from '../src/to-check-view.js';

let repo: TestRepo;
afterEach(() => repo.cleanup());

// There is a sandbox on Linux only.
describe.skipIf(process.platform !== 'linux')('repositoryChecks (V120d)', () => {
  it('takes what the project leaves out as it is now, not as it was at the start', async () => {
    repo = createRepo();
    repo.write({ 'package.json': '{ "scripts": { "test": "vitest run" } }' });
    const base = repo.commit('base');
    repo.write({ 'spikes/a.ts': 'export const a = 1;\n' });
    const head = repo.commit('head');
    const bin = tempDir();
    writeFileSync(join(bin, 'bwrap'), '#!/bin/sh\n', { mode: 0o755 });
    const unused = () => Promise.reject(new Error('not asked for'));
    const { service } = repositoryChecks(await openRepo(repo.root), tempDir(), {
      command: [],
      cwd: repo.root,
      env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ''}` },
      hive: () => Promise.resolve(false),
      workspaces: () => ({ summaryOf: unused, thread: unused, reply: unused }),
      log: console as unknown as Logger,
    });
    const answer = () => service.answer({ base, head });
    expect(await answer()).toEqual({ state: 'idle' });
    repo.write({ 'symbiote/config.json': '{ "review": { "skip": ["spikes/**"] } }' });
    expect(await answer()).toEqual({ state: 'off', why: 'No code changed.' });
    repo.write({ 'symbiote/config.json': '{}' });
    expect(await answer()).toEqual({ state: 'idle' });
  });
});
