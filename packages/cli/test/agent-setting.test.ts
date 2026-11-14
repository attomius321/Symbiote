// V110: the agents' permission mode (`agent.permissionMode`) set from Settings, every start's default.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { agentSettingService, parseAgentSettingChange } from '../src/agent-setting.js';
import { readWorkspaceConfig } from '../src/workspaces.js';

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

/** A project folder, with `config` as its `symbiote/config.json` when given. */
function project(config?: string) {
  const root = tempDir();
  folders.push(root);
  if (config !== undefined) {
    mkdirSync(join(root, 'symbiote'), { recursive: true });
    writeFileSync(join(root, 'symbiote', 'config.json'), config);
  }
  return { root, service: agentSettingService(root) };
}

const fileOf = (root: string) => readFileSync(join(root, 'symbiote', 'config.json'), 'utf8');

describe("Settings' permission mode (V110)", () => {
  it('reads Ask with no file, and with no agent key', async () => {
    expect(await project().service.read()).toEqual({
      file: 'symbiote/config.json',
      permissionMode: 'default',
    });
    expect(await project('{ "merge": { "push": true } }\n').service.read()).toEqual({
      file: 'symbiote/config.json',
      permissionMode: 'default',
    });
  });

  it('reads the mode the file sets', async () => {
    const { service } = project('{ "agent": { "kind": "claude", "permissionMode": "auto" } }\n');
    expect((await service.read()).permissionMode).toBe('auto');
  });

  it('names a mode the file sets that Symbiote does not start with: starts use Ask', async () => {
    const { service } = project('{ "agent": { "permissionMode": "bypassPermissions" } }\n');
    expect(await service.read()).toEqual({
      file: 'symbiote/config.json',
      permissionMode: 'default',
      unlisted: 'bypassPermissions',
    });
  });

  it('saves agent.permissionMode, the rest of the file kept; every start reads it', async () => {
    const before =
      '{\n    "agent": { "kind": "codex", "model": "opus" },\n    "merge": { "push": true }\n}\n';
    const { root, service } = project(before);
    expect(await service.set({ permissionMode: 'acceptEdits' })).toEqual({
      file: 'symbiote/config.json',
      permissionMode: 'acceptEdits',
    });
    // The key added in the file's own indentation (`writeConfig`'s, as every Settings key): the
    // section it joins laid out, the other keys as they were.
    expect(fileOf(root)).toBe(
      '{\n    "agent": {\n        "kind": "codex",\n        "model": "opus",\n        "permissionMode": "acceptEdits"\n    },\n    "merge": { "push": true }\n}\n',
    );
    expect(readWorkspaceConfig(root)).toMatchObject({
      agent: 'codex',
      model: 'opus',
      permissionMode: 'acceptEdits',
    });
  });

  it('writes Ask as picked, "default", in place of a mode it replaces', async () => {
    const { root, service } = project();
    await service.set({ permissionMode: 'auto' });
    expect(JSON.parse(fileOf(root))).toEqual({ agent: { permissionMode: 'auto' } });
    expect(await service.set({ permissionMode: 'default' })).toMatchObject({
      permissionMode: 'default',
    });
    expect(JSON.parse(fileOf(root))).toEqual({ agent: { permissionMode: 'default' } });
  });

  it('refuses a mode Symbiote does not start with (400), and a file that is not JSON (409)', async () => {
    const { service } = project();
    await expect(
      service.set({ permissionMode: 'bypassPermissions' as never }),
    ).rejects.toMatchObject({ status: 400 });
    const broken = project('{ "agent": ');
    await expect(broken.service.set({ permissionMode: 'auto' })).rejects.toMatchObject({
      status: 409,
    });
    expect(fileOf(broken.root)).toBe('{ "agent": ');
  });
});

describe("POST /api/settings/agent's body (V110)", () => {
  it('takes one of the modes', () => {
    for (const permissionMode of ['default', 'acceptEdits', 'auto']) {
      expect(parseAgentSettingChange(JSON.stringify({ permissionMode }))).toEqual({
        permissionMode,
      });
    }
  });

  it('refuses anything else, saying what it takes', () => {
    for (const body of ['null', '[]', '{}', '{"permissionMode":"plan"}', '{"permissionMode":1}']) {
      expect(() => parseAgentSettingChange(body), body).toThrow(
        'permissionMode: default (Ask), acceptEdits or auto',
      );
    }
  });
});
