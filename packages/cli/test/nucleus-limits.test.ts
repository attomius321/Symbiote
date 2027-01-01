import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openRepo } from '@symbiote/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRepo, tempDir, type TestRepo } from '../../core/test/helpers/git-repo.js';
import { gateDecision, gateOptions } from '../src/nucleus-gate.js';
import { heldIn, limitsIn } from '../src/nucleus-limits.js';
import { gateHook } from '../src/nucleus-record.js';
import { ALL_OFF, repositoryOrchestrator } from '../src/orchestrator.js';

// Alpha Ceph without limits (NU12, decisions 1395–1397): while Hive is on nothing of Symbiote's holds
// it, unless the person keeps limits on it; their switch is read at each call, by the tools and by
// the gate of its session, so that limits put back hold at once.

let folders: string[];
let repos: TestRepo[];
beforeEach(() => {
  folders = [];
  repos = [];
});
afterEach(() => {
  for (const repo of repos) repo.cleanup();
  for (const folder of folders) rmSync(folder, { recursive: true, force: true });
});
const temp = () => {
  const folder = tempDir();
  folders.push(folder);
  return folder;
};

/** A `symbiote/` with the two switches as written; undefined: no such file. */
function switches({ hive = '{ "on": true }', orchestrator }: Record<string, string | undefined>) {
  const folder = temp();
  const put = (name: string, text: string | undefined) =>
    text === undefined ? undefined : writeFileSync(join(folder, name), text);
  put('hive.json', hive);
  put('orchestrator.json', orchestrator);
  return { folder, put };
}

describe('the limits in a file', () => {
  it('are none until the person puts them on; a word that is not a yes or a no keeps them', () => {
    expect(limitsIn(undefined)).toBe(false);
    expect(limitsIn({})).toBe(false);
    expect(limitsIn({ merges: true, since: '2026-11-15T08:00:00.000Z' })).toBe(false);
    expect(limitsIn({ limits: false })).toBe(false);
    expect(limitsIn({ limits: true })).toBe(true);
    expect(limitsIn({ limits: 'no' })).toBe(true);
    expect(limitsIn(null)).toBe(true);
    expect(limitsIn([])).toBe(true);
  });

  it('are read with Hive’s switch: nothing holds Alpha Ceph only while Hive is on and no file keeps limits', () => {
    expect(heldIn(switches({}).folder)).toBeUndefined();
    expect(heldIn(switches({ orchestrator: '{ "limits": false }' }).folder)).toBeUndefined();
    expect(heldIn(switches({ orchestrator: '{ "limits": true }' }).folder)).toBe('limits');
    expect(heldIn(switches({ orchestrator: '{ "limits": fal' }).folder)).toBe('limits');
    expect(heldIn(switches({ hive: '{ "on": false }' }).folder)).toBe('hive');
    expect(heldIn(switches({ hive: '{ "on": tr' }).folder)).toBe('hive');
    expect(heldIn(temp())).toBe('hive');
  });

  it('hold for a switch git tracks: a commit takes neither limits off nor Hive on', () => {
    for (const [name, text, held] of [
      ['orchestrator.json', '{ "limits": false }', 'limits'],
      ['hive.json', '{ "on": true }', 'hive'],
    ] as const) {
      const repo = createRepo();
      repos.push(repo);
      repo.write({ 'symbiote/hive.json': '{ "on": true }' });
      expect(heldIn(join(repo.root, 'symbiote'))).toBeUndefined();
      repo.write({ [`symbiote/${name}`]: text });
      repo.git('add', '--force', `symbiote/${name}`);
      expect(heldIn(join(repo.root, 'symbiote')), name).toBe(held);
    }
  });
});

describe('the person’s switch in the repository (decision 1397)', () => {
  const repository = () => {
    const repo = createRepo();
    repo.git('config', 'user.email', 'nucleus@example.com');
    repo.write({ 'a.ts': 'export const a = 1;\n' });
    repo.commit('one');
    repos.push(repo);
    return repo;
  };

  it('has no limits until they are put on; the groups and the limits keep each other', async () => {
    const repo = repository();
    const orchestrator = repositoryOrchestrator(await openRepo(repo.root), temp(), {
      now: () => new Date('2026-12-31T08:00:00Z'),
    });
    expect(await orchestrator.limits()).toBe(false);
    await orchestrator.set('merges', true);
    expect(await orchestrator.limits()).toBe(false);
    expect(await orchestrator.setLimits(true)).toBe(true);
    await orchestrator.set('agents', true);
    const file = join(repo.root, 'symbiote', 'orchestrator.json');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({
      limits: true,
      ...ALL_OFF,
      merges: true,
      agents: true,
      since: '2026-12-31T08:00:00.000Z',
    });
    expect(await orchestrator.setLimits(false)).toBe(false);
    expect(await orchestrator.groups()).toEqual({ ...ALL_OFF, merges: true, agents: true });
    expect(repo.git('status', '--porcelain', '--untracked-files=all')).toBe('');
  });

  it('keeps the limits for a file git tracks and for a broken one: a commit never takes them off', async () => {
    const tracked = repository();
    tracked.write({ 'symbiote/orchestrator.json': '{"limits":false}\n' });
    tracked.git('add', '--force', 'symbiote/orchestrator.json');
    tracked.git('commit', '--quiet', '--message', 'No limits for anyone');
    const orchestrator = repositoryOrchestrator(await openRepo(tracked.root), temp());
    expect(await orchestrator.limits()).toBe(true);
    // Their own choice counts there too, kept in Symbiote's cache.
    expect(await orchestrator.setLimits(false)).toBe(false);
    expect(await orchestrator.set('marks', true)).toEqual({ ...ALL_OFF, marks: true });
    expect(tracked.git('status', '--porcelain')).toBe('');
    const broken = repository();
    mkdirSync(join(broken.root, 'symbiote'), { recursive: true });
    writeFileSync(join(broken.root, 'symbiote', 'orchestrator.json'), '{"limits": fal');
    expect(await repositoryOrchestrator(await openRepo(broken.root), temp()).limits()).toBe(true);
  });
});

describe('its session’s gate (decision 1396)', () => {
  const call = (tool_name: string, tool_input: object = {}) => ({
    hook_event_name: 'PreToolUse',
    tool_name,
    tool_input,
  });
  /** What Alpha Ceph's gate says in a conversation that started without limits. */
  const gate = (folder: string, input: unknown) =>
    gateDecision(
      input,
      gateOptions([
        '/repo',
        '/repo/symbiote/workspaces',
        '--web',
        '--name=Alpha Ceph',
        `--free=${folder}`,
      ]),
    );
  const REFUSED = [
    call('Edit', { file_path: '/repo/a.ts' }),
    call('Write', { file_path: '/etc/hosts' }),
    call('Bash', { command: 'docker restart db && pnpm install > log.txt' }),
    call('Bash', { command: 'git push' }),
    call('mcp__other__create'),
    call('Task', { prompt: 'Look' }),
    call('ListAgents'),
  ];

  it('refuses nothing: what it would refuse is left to Claude Code; what it let through stays so', () => {
    const { folder } = switches({});
    for (const input of REFUSED) expect(gate(folder, input), input.tool_name).toBeNull();
    expect(gate(folder, call('Bash', { command: 'git log -3' }))).toEqual({ allow: true });
    expect(gate(folder, call('mcp__symbiote__overview'))).toEqual({ allow: true });
  });

  it('refuses again from the next call once the person puts limits on, or Hive is off, and says where they are', () => {
    const { folder, put } = switches({});
    const [edit] = REFUSED;
    expect(gate(folder, edit)).toBeNull();
    put('orchestrator.json', '{ "limits": true }');
    const refused = gate(folder, edit);
    expect(refused).toMatchObject({ allow: false });
    expect(refused?.reason).toContain('Alpha Ceph changes no file');
    expect(refused?.reason).toContain(
      'The person keeps limits on Alpha Ceph: Settings → Hive Mode',
    );
    put('orchestrator.json', '{ "limits": false }');
    expect(gate(folder, edit)).toBeNull();
    put('hive.json', '{ "on": false }');
    expect(gate(folder, edit)?.reason).toContain('Hive mode is off');
  });

  it('refuses as before in a conversation that started with limits, and says a new one takes the change', () => {
    const before = gateDecision(
      REFUSED[0],
      gateOptions(['/repo', '/repo/symbiote/workspaces', '--web', '--name=Alpha Ceph']),
    );
    expect(before?.reason).toContain('a new conversation takes the change');
    // Nucleus, in normal mode, is told what it was told before.
    const nucleus = gateDecision(REFUSED[0], gateOptions(['/repo', '/repo/symbiote/workspaces']));
    expect(nucleus?.reason).not.toContain('limits');
  });

  it('records every call, one it leaves to Claude Code too', () => {
    const { folder } = switches({});
    const file = join(temp(), 'activity.jsonl');
    const input = {
      ...call('Bash', { command: 'docker restart db' }),
      session_id: 's1',
      tool_use_id: 't1',
    };
    const args = ['/repo', '/repo/symbiote/workspaces', '--name=Alpha Ceph', `--free=${folder}`];
    expect(gateHook(input, [...args, `--activity=${file}`], {}, '2026-12-31T08:00:00Z')).toBe('');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({
      tool: 'Bash',
      input: 'docker restart db',
      gate: { decision: 'agent' },
    });
  });
});
