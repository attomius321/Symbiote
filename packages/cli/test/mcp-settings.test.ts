// Symbiote's settings by tool (NU12, decision 1401): `settings` and `change_setting`, Alpha Ceph's
// alone; at once while the person keeps no limits on it, else on their Confirm.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { McpCaller } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { ASKS } from '../src/mcp-tools.js';
import { symbioteSettings } from '../src/symbiote-settings.js';
import { NUCLEUS, askOf, type Mcp } from './mcp-fakes.js';
import { FORGED, PEER, callOver, setup } from './mcp-orchestrated.js';

const AGENT: McpCaller = { via: 'mcp', client: 'claude-code', folder: '/w/fix-a' };

/** Alpha Ceph beside a project's own config file; without limits unless `over` says so. */
function project(over: Parameters<typeof setup>[0] = {}, config?: string) {
  const root = tempDir();
  const file = join(root, 'symbiote.config.json');
  if (config !== undefined) writeFileSync(file, config);
  const service = symbioteSettings(root);
  const s = setup({ limits: false, ...over, more: { symbioteSettings: service } });
  const written = () =>
    existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as unknown) : null;
  return { ...s, file, written };
}

const EMPTY = '{}\n';

async function listed(mcp: Mcp, caller: McpCaller = NUCLEUS) {
  const answer = (await mcp.handle(
    { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    caller,
    undefined,
    PEER,
  )) as { result: { tools: { name: string; description: string }[] } };
  return new Map(answer.result.tools.map((t) => [t.name, t.description]));
}

describe('settings and change_setting (NU12, decision 1401)', () => {
  it('are Alpha Ceph’s: listed to Nucleus while Hive is on, and unknown to anyone else', async () => {
    const on = project();
    const names = [...(await listed(on.mcp)).keys()];
    expect(names).toEqual(expect.arrayContaining(['settings', 'change_setting']));
    for (const [mcp, caller] of [
      [project().mcp, AGENT],
      [project({ hive: false }).mcp, NUCLEUS],
    ] as const) {
      const theirs = [...(await listed(mcp, caller)).keys()];
      expect(theirs).not.toContain('settings');
      expect(theirs).not.toContain('change_setting');
      for (const [name, args] of [
        ['settings', {}],
        ['change_setting', { key: 'hive.rounds', value: 8 }],
      ] as const) {
        expect(await callOver(mcp, name, args, caller)).toMatchObject({
          isError: true,
          text: `unknown tool: ${name}`,
        });
      }
    }
  });

  it('reads them all, or those under a key', async () => {
    const { mcp } = project({}, '{ "hive": { "rounds": 8 } }\n');
    const all = await callOver(mcp, 'settings');
    expect(all.isError).toBe(false);
    expect(all.value).toMatchObject({ file: 'symbiote.config.json' });
    const one = await callOver(mcp, 'settings', { key: 'hive.rounds' });
    expect(one.value).toEqual({
      file: 'symbiote.config.json',
      settings: [
        {
          key: 'hive.rounds',
          value: 8,
          default: 5,
          takes: 'a whole number, 1 to 20',
          about:
            'The rounds a workspace gets before Hive stops it; workspaces under way take it too.',
        },
      ],
    });
    expect((await callOver(mcp, 'settings', { key: 'hive.round' })).text).toBe(
      'no setting hive.round: settings lists them (hive.rounds?)',
    );
    expect((await callOver(mcp, 'settings', { key: 7 })).text).toBe(
      'key: a setting, as hive.rounds',
    );
  });

  it('sets one at once without limits, recorded in words', async () => {
    const { mcp, written, lines } = project({}, EMPTY);
    const done = await callOver(mcp, 'change_setting', { key: 'hive.rounds', value: 8 });
    expect(done.value).toEqual({
      key: 'hive.rounds',
      file: 'symbiote.config.json',
      value: 8,
      was: 5,
      withoutConfirm: 'no-limits',
    });
    expect(written()).toEqual({ hive: { rounds: 8 } });
    expect(lines.find((l) => 'kind' in l && l.kind === 'confirm')).toMatchObject({
      stage: 'skipped',
      why: 'no-limits',
      tool: 'change_setting',
      words: 'Set hive.rounds to 8 (now 5)',
    });
    const back = await callOver(mcp, 'change_setting', { key: 'hive.rounds', value: null });
    expect(back.value).toMatchObject({ value: 5, was: 8 });
    expect(written()).toEqual({});
  });

  it('takes a value a client sent as text, for it knows no type', async () => {
    const { mcp, written } = project({}, EMPTY);
    for (const [key, value] of [
      ['hive.rounds', '8'],
      ['merge.push', 'true'],
      ['merge.checks', '["make deps", "make test"]'],
      // A text stays one, though it reads as a number.
      ['hive.issues.watch.label', '8'],
      ['prompts.merger', ['Resolve it.', 'Keep both sides.']],
    ] as const) {
      const done = await callOver(mcp, 'change_setting', { key, value });
      expect(done.isError, done.text).toBe(false);
    }
    expect(written()).toEqual({
      hive: { rounds: 8, issues: { watch: { label: '8' } } },
      merge: { push: true, checks: ['make deps', 'make test'] },
      prompts: { merger: ['Resolve it.', 'Keep both sides.'] },
    });
    await callOver(mcp, 'change_setting', { key: 'merge.checks', value: 'null' });
    expect(written()).toMatchObject({ merge: { push: true } });
    expect((written() as { merge: object }).merge).not.toHaveProperty('checks');
  });

  it('refuses in the setting’s own words, and writes nothing', async () => {
    const { mcp, written } = project({}, EMPTY);
    const many = await callOver(mcp, 'change_setting', { key: 'hive.rounds', value: 99 });
    expect(many).toMatchObject({
      isError: true,
      text: 'hive.rounds takes a whole number, 1 to 20, not 99',
    });
    const none = await callOver(mcp, 'change_setting', { key: 'hive.rounds' });
    expect(none.text).toBe('value: what hive.rounds takes, or null for its default');
    expect(written()).toEqual({});
  });

  it('waits for the person’s Confirm while they keep limits, whatever the groups say', async () => {
    for (const over of [{ limits: true }, { proof: FORGED }]) {
      const { mcp, written } = project(over, EMPTY);
      const args = { key: 'merge.checks', value: ['make test'] };
      const no = callOver(mcp, 'change_setting', args);
      const id = await askOf(mcp);
      expect(mcp.asks().asks[0]?.words).toBe(
        'Set merge.checks to "make test" (now not set: the command Symbiote finds)',
      );
      await mcp.answer({ id, yes: false });
      expect((await no).isError).toBe(true);
      expect(written()).toEqual({});
      const yes = callOver(mcp, 'change_setting', args);
      await mcp.answer({ id: await askOf(mcp), yes: true });
      expect((await yes).value).toMatchObject({ value: ['make test'], was: null });
      expect(written()).toEqual({ merge: { checks: ['make test'] } });
    }
  });

  it('does nothing on a late yes once the setting changed (decision 1344)', async () => {
    const { mcp, written, file } = project({ limits: true, askMs: 20 }, EMPTY);
    expect((await callOver(mcp, 'change_setting', { key: 'hive.rounds', value: 8 })).isError).toBe(
      true,
    );
    const [lapsed] = mcp.asks().asks;
    expect(lapsed?.stage).toBe('lapsed');
    writeFileSync(file, '{ "hive": { "rounds": 12 } }\n');
    await mcp.answer({ id: lapsed?.id ?? '', yes: true });
    expect(written()).toEqual({ hive: { rounds: 12 } });
  });

  it('says in its text whether it acts at once', async () => {
    const free = (await listed(project().mcp)).get('change_setting');
    expect(free).toContain("Acts at once, without the person's Confirm");
    const held = (await listed(project({ limits: true }).mcp)).get('change_setting');
    expect(held).toContain(ASKS.trim());
  });
});
