import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openRepo } from '@symbiote/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { ALL_OFF, groupsOf, repositoryOrchestrator, stopsOf } from '../src/orchestrator.js';

// Alpha Ceph as orchestrator (NU10, decision 1120): the person's groups, kept as NU8 keeps its
// switch, and what the MCP's limits read of a Hive workspace (decision 1124).
describe('repositoryOrchestrator', () => {
  let repos: TestRepo[];
  let cache: string;
  const repository = () => {
    const repo = createRepo();
    repo.git('config', 'user.email', 'nucleus@example.com');
    repo.write({ 'a.ts': 'export const a = 1;\n' });
    repo.commit('one');
    repos.push(repo);
    return repo;
  };
  beforeEach(() => {
    repos = [];
    cache = tempDir();
  });
  afterEach(() => {
    for (const repo of repos) repo.cleanup();
    rmSync(cache, { recursive: true, force: true });
  });

  it('is all off until the person turns a group on; one group set keeps the others; out of git', async () => {
    const one = repository();
    const orchestrator = repositoryOrchestrator(await openRepo(one.root), cache, {
      now: () => new Date('2026-11-15T08:00:00Z'),
    });
    expect(await orchestrator.groups()).toEqual(ALL_OFF);
    await orchestrator.set('merges', true);
    expect(await orchestrator.set('cleanups', true)).toEqual({
      ...ALL_OFF,
      merges: true,
      cleanups: true,
    });
    expect(
      JSON.parse(readFileSync(join(one.root, 'symbiote', 'orchestrator.json'), 'utf8')),
    ).toEqual({ ...ALL_OFF, merges: true, cleanups: true, since: '2026-11-15T08:00:00.000Z' });
    expect(one.git('status', '--porcelain', '--untracked-files=all')).toBe('');
    await orchestrator.set('merges', false);
    expect((await orchestrator.groups()).merges).toBe(false);
  });

  it('a file git tracks, or a broken one, reads as all off: a commit never turns one on', async () => {
    const one = repository();
    one.write({ 'symbiote/orchestrator.json': '{"merges":true,"cleanups":true}\n' });
    one.git('add', '--force', 'symbiote/orchestrator.json');
    one.git('commit', '--quiet', '--message', 'No Confirms for anyone');
    expect(await repositoryOrchestrator(await openRepo(one.root), cache).groups()).toEqual(ALL_OFF);
    const two = repository();
    mkdirSync(join(two.root, 'symbiote'), { recursive: true });
    writeFileSync(join(two.root, 'symbiote', 'orchestrator.json'), '{"merges": tru');
    expect(await repositoryOrchestrator(await openRepo(two.root), cache).groups()).toEqual(ALL_OFF);
  });

  it("reads a Hive workspace's step, checked commit, stops and last review; none for a workspace Hive does not drive", async () => {
    const one = repository();
    const orchestrator = repositoryOrchestrator(await openRepo(one.root), cache);
    expect(await orchestrator.hive('fix/a')).toBeNull();
    const hive = join(one.root, 'symbiote', 'hive', 'fix');
    mkdirSync(hive, { recursive: true });
    writeFileSync(
      join(hive, 'a.json'),
      JSON.stringify({
        branch: 'fix/a',
        step: 'stuck',
        round: 3,
        rounds: 3,
        since: '2026-11-15T08:00:00.000Z',
        started: '2026-11-15T07:00:00.000Z',
        checks: [],
        checked: 'b'.repeat(40),
        reviews: [{ round: 3, at: 'b'.repeat(40), verdict: 'changes', ms: 1 }],
        note: 'its rounds ran out',
      }),
    );
    writeFileSync(
      join(hive, 'a.jsonl'),
      [
        { at: '1', kind: 'started' },
        { at: '2', kind: 'stuck', stop: 'failed', note: 'x' },
        { at: '3', kind: 'rounds-again' },
        { at: '4', kind: 'stuck', stop: 'rounds', note: 'y' },
      ]
        .map((e) => JSON.stringify(e))
        .join('\n') + '\n',
    );
    expect(await orchestrator.hive('fix/a')).toEqual({
      step: 'stuck',
      checked: 'b'.repeat(40),
      stops: ['failed', 'rounds'],
      review: { at: 'b'.repeat(40), verdict: 'changes' },
    });
  });
});

describe("Alpha Ceph's restarts for each kind of stop (decisions 1359, 1370)", () => {
  it("reads the project's at each ask: one unless `hive.restarts` says another", async () => {
    const repo = createRepo();
    const cache = tempDir();
    try {
      const orchestrator = repositoryOrchestrator(await openRepo(repo.root), cache);
      expect(orchestrator.restarts()).toBe(1);
      repo.write({ 'symbiote/config.json': '{ "hive": { "restarts": 4 } }\n' });
      expect(orchestrator.restarts()).toBe(4);
      repo.write({ 'symbiote/config.json': '{ "hive": { "restarts": 0 } }\n' });
      expect(orchestrator.restarts()).toBe(0);
    } finally {
      repo.cleanup();
      rmSync(cache, { recursive: true, force: true });
    }
  });
});

describe("the orchestrator's readers", () => {
  it('reads only `true` for a group; anything else is off', () => {
    expect(groupsOf({ merges: true, cleanups: 'yes', agents: 1, other: true })).toEqual({
      ...ALL_OFF,
      merges: true,
    });
    expect(groupsOf(null)).toEqual(ALL_OFF);
    expect(groupsOf([true])).toEqual(ALL_OFF);
  });

  it("reads the stops of Hive's events, a cut line and an unknown kind left out", () => {
    expect(
      stopsOf(
        '{"kind":"stuck","stop":"budget"}\n{"kind":"stuck","stop":"weird"}\n{"kind":"stu\n{"kind":"stuck","stop":"asked"}\n',
      ),
    ).toEqual(['budget', 'asked']);
  });
});
