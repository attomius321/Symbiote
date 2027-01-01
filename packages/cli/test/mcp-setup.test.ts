// Nucleus's set_up_repository (NU11, decisions 1340, 1341, 1344): always on the person's Confirm,
// whose words say every effect; a yes is for the folder they were made from, a late one too.
import type { RepositorySetup, SetupDone, SetupRequest } from '@symbiote/core';
import { describe, expect, it } from 'vitest';
import type { McpOptions, McpServices } from '../src/mcp-context.js';
import type { RepoSetup } from '../src/repo-setup.js';
import { ALPHA_CEPH, askOf, call, fakes, NUCLEUS, server } from './mcp-fakes.js';

const NEW: RepositorySetup = {
  id: 'one',
  name: 'atlas',
  branch: 'main',
  first: {
    files: ['.gitignore', 'README.md', 'src/a.ts', 'src/b.ts'],
    count: 4,
    bytes: 40,
    leftOut: [
      { why: 'dependencies', paths: ['node_modules/'] },
      { why: 'secret', paths: ['.env'] },
    ],
    ignore: ['node_modules/', '.env'],
  },
  author: { name: 'Ada', email: 'ada@example.com' },
};

/** The same once it has a commit. */
const born: RepositorySetup = { id: 'born', name: 'atlas', branch: 'main', author: NEW.author };

/** A setup that records what it is asked to do; `read` may change between two reads. */
function fakeSetup(
  states: RepositorySetup | (() => RepositorySetup) = NEW,
  done: SetupDone = { commit: { sha: 'c'.repeat(40), files: 4 } },
) {
  const ran: SetupRequest[] = [];
  const read = typeof states === 'function' ? states : () => states;
  const setup: RepoSetup = {
    missing: () =>
      Promise.resolve({ commit: read().first !== undefined, origin: read().origin === undefined }),
    read: () => Promise.resolve(read()),
    account: () => Promise.resolve({ login: 'ada' }),
    run: (request) => {
      ran.push(request);
      return Promise.resolve(done);
    },
  };
  return { setup, ran };
}

const ask = async (services: McpServices, method: string, params?: unknown) =>
  (
    (await server(services).handle({ jsonrpc: '2.0', id: 1, method, params }, NUCLEUS)) as {
      result: Record<string, unknown>;
    }
  ).result;
const listed = async (services: McpServices) =>
  ((await ask(services, 'tools/list')).tools as { name: string }[]).map((t) => t.name);

/** The words a call asks the person with. */
async function wordsOf(setup: RepoSetup, args: Record<string, unknown> = {}, options?: McpOptions) {
  const mcp = server({ ...fakes().services, setup }, options);
  const pending = call(mcp, 'set_up_repository', args);
  const id = await askOf(mcp);
  const { words } = mcp.asks().asks[0] ?? {};
  await mcp.answer({ id, yes: false });
  await pending;
  return words;
}

describe('set_up_repository (NU11)', () => {
  it('is listed while a commit or origin is missing, and only then', async () => {
    const { services } = fakes();
    expect(await listed({ ...services, setup: fakeSetup().setup })).toContain('set_up_repository');
    expect(await listed({ ...services, setup: fakeSetup(born).setup })).toContain(
      'set_up_repository',
    );
    const whole = { ...born, origin: 'git@github.com:ada/atlas.git' };
    expect(await listed({ ...services, setup: fakeSetup(whole).setup })).toEqual(
      await listed(services),
    );
    expect(await listed(services)).not.toContain('set_up_repository');
  });

  it('is named by the overview and the instructions of a repository with no commit', async () => {
    const { services } = fakes();
    const mcp = server({ ...services, setup: fakeSetup().setup });
    expect((await call(mcp, 'overview')).value).toMatchObject({
      setup: { missing: ['a first commit', 'origin'], tool: 'set_up_repository' },
    });
    const told = await ask({ ...services, setup: fakeSetup().setup }, 'initialize');
    expect(told.instructions).toMatch(
      /has no commit yet, so no workspace can start: offer set_up_repository/,
    );
    // With a commit, both as they were.
    const after = server({ ...services, setup: fakeSetup(born).setup });
    expect((await call(after, 'overview')).value).toEqual(
      (await call(server(services), 'overview')).value,
    );
    expect(await ask({ ...services, setup: fakeSetup(born).setup }, 'initialize')).toEqual(
      await ask(services, 'initialize'),
    );
  });

  it('asks with every effect in words, then does it', async () => {
    const { setup, ran } = fakeSetup(NEW, {
      commit: { sha: 'c'.repeat(40), files: 4 },
      repository: {
        project: 'ada/atlas',
        url: 'https://github.com/ada/atlas',
        visibility: 'private',
      },
      pushed: 'origin/main',
    });
    const mcp = server({ ...fakes().services, setup });
    const pending = call(mcp, 'set_up_repository', { github: 'private' });
    const id = await askOf(mcp);
    expect(mcp.asks().asks[0]?.words).toBe(
      'Make the first commit on main, "Initial commit": 4 files (.gitignore, README.md, src/a.ts and 1 more), leaving out node_modules/ and .env by .gitignore; make the private GitHub repository ada/atlas; push main to it',
    );
    expect(ran).toEqual([]);
    await mcp.answer({ id, yes: true });
    expect((await pending).value).toMatchObject({ pushed: 'origin/main' });
    expect(ran).toEqual([
      {
        id: 'one',
        message: 'Initial commit',
        github: { name: 'atlas', visibility: 'private' },
        push: true,
      },
    ]);
  });

  it('says each case as it is', async () => {
    const empty = { ...NEW, first: { files: [], count: 0, bytes: 0, leftOut: [], ignore: [] } };
    expect(await wordsOf(fakeSetup(empty).setup)).toBe(
      'Make an empty first commit on main, "Initial commit"',
    );
    expect(
      await wordsOf(fakeSetup(empty).setup, {
        message: 'Start',
        github: 'public',
        name: 'other',
        push: false,
      }),
    ).toBe(
      'Make an empty first commit on main, "Start"; make the public GitHub repository ada/other, which anyone can read',
    );
    const origin = 'git@github.com:ada/atlas.git';
    expect(await wordsOf(fakeSetup({ ...empty, origin }).setup)).toBe(
      `Make an empty first commit on main, "Initial commit"; push main to origin (${origin})`,
    );
    expect(await wordsOf(fakeSetup({ ...born, origin }).setup)).toBe(
      `Push main to origin (${origin})`,
    );
  });

  it('refuses before asking what cannot be done', async () => {
    const origin = 'git@github.com:ada/atlas.git';
    const said = async (setup: RepoSetup, args: Record<string, unknown> = {}) => {
      const mcp = server({ ...fakes().services, setup });
      const answer = await call(mcp, 'set_up_repository', args);
      expect(answer.isError).toBe(true);
      expect(mcp.asks().asks).toEqual([]);
      return answer.text;
    };
    expect(await said(fakeSetup({ ...born, origin, upstream: 'origin/main' }).setup)).toBe(
      `Nothing to set up: main has commits and is pushed to origin/main`,
    );
    expect(await said(fakeSetup(born).setup)).toBe(
      'There is a commit already, and no origin: pass github to make a GitHub repository, if the person wants one',
    );
    expect(await said(fakeSetup({ ...NEW, origin }).setup, { github: 'private' })).toBe(
      `origin is already ${origin}: leave github out to push to it`,
    );
    expect(await said(fakeSetup({ ...NEW, author: null }).setup)).toMatch(
      /git does not know who commits/,
    );
    const { setup } = fakeSetup();
    setup.account = () => Promise.resolve({ why: 'no GitHub login here' });
    expect(await said(setup, { github: 'private' })).toBe('no GitHub login here');
    expect(await said(fakeSetup().setup, { github: 'yes' })).toMatch(/github/);
  });

  it('waits for the person with Hive on and starts set to go without (decision 1341)', async () => {
    const groups = {
      agents: true,
      merges: true,
      verdicts: true,
      cleanups: true,
      marks: true,
    };
    const { setup, ran } = fakeSetup();
    const mcp = server(
      {
        ...fakes().services,
        setup,
        orchestrator: {
          limits: () => Promise.resolve(true),
          groups: () => Promise.resolve(groups),
          hive: () => Promise.reject(new Error('not asked')),
          paused: () => Promise.resolve(null),
          lands: () => Promise.reject(new Error('not asked')),
        } as unknown as NonNullable<McpServices['orchestrator']>,
      },
      { ...ALPHA_CEPH, hive: () => Promise.resolve(true) },
    );
    const pending = call(mcp, 'set_up_repository');
    const id = await askOf(mcp);
    expect(ran).toEqual([]);
    await mcp.answer({ id, yes: false });
    expect(await pending).toMatchObject({ isError: true });
    expect(ran).toEqual([]);
  });

  it('tells what was done and what was not when a step fails', async () => {
    const { setup } = fakeSetup(NEW, {
      commit: { sha: 'c'.repeat(40), files: 4 },
      repository: {
        project: 'ada/atlas',
        url: 'https://github.com/ada/atlas',
        visibility: 'private',
      },
      failed: { step: 'push', why: 'Permission denied (publickey)' },
    });
    const mcp = server({ ...fakes().services, setup });
    const pending = call(mcp, 'set_up_repository', { github: 'private' });
    await mcp.answer({ id: await askOf(mcp), yes: true });
    expect(await pending).toMatchObject({
      isError: true,
      text: 'Not all was done. Done: the first commit (ccccccc), the GitHub repository https://github.com/ada/atlas. The push failed: Permission denied (publickey). Call again for the rest.',
    });
  });

  it('does nothing on a late yes once the folder changed (decision 1344)', async () => {
    let now = NEW;
    const { setup, ran } = fakeSetup(() => now);
    const mcp = server({ ...fakes().services, setup }, { askMs: 20 });
    expect((await call(mcp, 'set_up_repository')).isError).toBe(true);
    const [lapsed] = mcp.asks().asks;
    expect(lapsed?.stage).toBe('lapsed');
    now = { ...NEW, id: 'two' };
    await mcp.answer({ id: lapsed?.id ?? '', yes: true });
    expect(ran).toEqual([]);
    expect(mcp.asks().asks[0]).toMatchObject({
      stage: 'done',
      failed:
        'What this was asked for changed since: nothing was done. Ask again to see it as it is now.',
    });
    // Unchanged, a late yes does it.
    const same = fakeSetup();
    const again = server({ ...fakes().services, setup: same.setup }, { askMs: 20 });
    await call(again, 'set_up_repository');
    await again.answer({ id: again.asks().asks[0]?.id ?? '', yes: true });
    expect(same.ran).toHaveLength(1);
  });
});
