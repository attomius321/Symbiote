// The watch's reads (HV13a, decisions 1027, 1100, 1101): the labelled issues and who set a label,
// on answers recorded on 2026-11-15 (test/fixtures/issues): vite's #24083 (its author's form
// label) and #15410 (a maintainer's labels); the person's scratch repository's permissions
// (`admin`, a stranger's `none`) and vite's 403 to a token without push access; gitlab-runner's
// labelled list and its 401 for label events without a token. No GitLab token here:
// `gitlab-label-events.json` is made by hand in the Resource label events API's shape.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { ForgeError, GitHubForge, GitLabForge } from '../src/index.js';
import { clearConditional } from '../src/http.js';
import { mockApi, type Recorded, type Reply } from './mock-api.js';

const recorded = <T>(name: string): T =>
  JSON.parse(readFileSync(new URL(`./fixtures/issues/${name}.json`, import.meta.url), 'utf8')) as T;

type Item = Record<string, unknown>;
const githubIssues = recorded<Item[]>('github-issues');
const authorEvents = recorded<Item[]>('github-label-events-author');
const maintainerEvents = recorded<Item[]>('github-label-events-maintainer');
const admin = recorded<Item>('github-permission-admin');
const none = recorded<Item>('github-permission-none');
const noPush = recorded<Item>('github-permission-no-push');
const gitlabLabelled = recorded<Item[]>('gitlab-labelled-issues');
const gitlabEvents = recorded<Item[]>('gitlab-label-events');
const gitlabNoToken = recorded<Item>('gitlab-label-events-no-token');

let api: Awaited<ReturnType<typeof mockApi>> | undefined;
afterEach(async () => {
  await api?.close();
  api = undefined;
  clearConditional();
});

async function serve(
  answer: (path: string, query: URLSearchParams, r: Recorded) => Reply | undefined,
) {
  api = await mockApi({}, (request) => {
    const [path = '', query = ''] = request.path.split('?');
    return answer(path, new URLSearchParams(query), request);
  });
  return api;
}

const github = (token = true) =>
  new GitHubForge(
    'github.com',
    'vitejs/vite',
    { GITHUB_API_URL: api?.url, ...(token ? { GITHUB_TOKEN: 'ghp_x' } : {}) },
    () => undefined,
  );

const gitlab = (token = true) =>
  new GitLabForge('gitlab.com', 'gitlab-org/gitlab-runner', {
    GITLAB_API_URL: api?.url,
    ...(token ? { GITLAB_TOKEN: 'glpat-x' } : {}),
  });

const REPO = '/repos/vitejs/vite';

describe('GitHub: the labelled issues and who set the label (HV13a)', () => {
  it('lists the open issues with the label, most recently updated first, no pull request', async () => {
    await serve((path) => (path === `${REPO}/issues` ? { body: githubIssues } : undefined));
    const issues = await github().labelledIssues('pending triage');
    expect(issues.map((i) => i.number)).toEqual([24019, 24017, 24015]);
    expect(Object.fromEntries(new URLSearchParams(api?.requests[0]?.path.split('?')[1]))).toEqual({
      state: 'open',
      labels: 'pending triage',
      sort: 'updated',
      direction: 'desc',
      per_page: '100',
    });
  });

  it('leaves out a form label: its author set it and may not write', async () => {
    await serve((path) => {
      if (path === `${REPO}/issues/24083/events`) return { body: authorEvents };
      if (path === `${REPO}/collaborators/KurathSec/permission`) return { body: none };
      return undefined;
    });
    expect(await github().labelSetter(24083, 'pending triage')).toEqual({
      event: '35912655616',
      at: '2026-11-12T12:44:52Z',
      login: 'KurathSec',
      write: false,
      access: 'none',
    });
  });

  it('lets in a maintainer’s label: the last event that added it, its actor’s write access', async () => {
    await serve((path) => {
      if (path === `${REPO}/issues/15410/events`) return { body: maintainerEvents };
      if (path === `${REPO}/collaborators/bluwy/permission`) return { body: admin };
      return undefined;
    });
    expect(await github().labelSetter(15410, 'Feat: CSS')).toEqual({
      event: '11330175049',
      at: '2023-12-23T03:18:15Z',
      login: 'bluwy',
      write: true,
      access: 'admin',
    });
  });

  it('counts write and maintain as write access, triage and read as none', async () => {
    const as = (permission: string, role_name: string) => ({ ...admin, permission, role_name });
    for (const [permission, role, write] of [
      ['write', 'write', true],
      ['write', 'maintain', true],
      ['read', 'triage', false],
      ['read', 'read', false],
    ] as const) {
      await serve((path) => {
        if (path === `${REPO}/issues/15410/events`) return { body: maintainerEvents };
        if (path.endsWith('/permission')) return { body: as(permission, role) };
        return undefined;
      });
      const setter = await github().labelSetter(15410, 'feat: css');
      expect([role, setter?.write, setter?.access]).toEqual([role, write, role]);
      await api?.close();
      clearConditional();
    }
  });

  it('leaves out a bot’s label without asking its access', async () => {
    const byBot = authorEvents.map((e) =>
      e.event === 'labeled' ? { ...e, actor: { login: 'github-actions[bot]', type: 'Bot' } } : e,
    );
    await serve((path) => (path === `${REPO}/issues/24083/events` ? { body: byBot } : undefined));
    expect(await github().labelSetter(24083, 'pending triage')).toMatchObject({
      login: 'github-actions[bot]',
      bot: true,
      write: false,
      access: 'bot',
    });
    expect(api?.requests.some((r) => r.path.includes('/permission'))).toBe(false);
  });

  it('answers null when no event added the label', async () => {
    await serve((path) =>
      path === `${REPO}/issues/24083/events` ? { body: authorEvents } : undefined,
    );
    expect(await github().labelSetter(24083, 'symbiote')).toBeNull();
  });

  it('reads the events’ next pages for the last one', async () => {
    const upstream = maintainerEvents.find(
      (e) => (e.label as Item | undefined)?.name === 'bug: upstream',
    );
    const later = { ...upstream, id: 99, created_at: '2024-01-01T00:00:00Z' };
    await serve((path, query) => {
      if (path === `${REPO}/issues/15410/events`) {
        return query.get('page') === '2'
          ? { body: [later] }
          : {
              body: maintainerEvents,
              headers: {
                link: `<${api?.url}${REPO}/issues/15410/events?per_page=100&page=2>; rel="next"`,
              },
            };
      }
      if (path.endsWith('/permission')) return { body: admin };
      return undefined;
    });
    expect((await github().labelSetter(15410, 'bug: upstream'))?.event).toBe('99');
  });

  it('says a token without push access cannot tell who may write (decision 1101)', async () => {
    await serve((path) => {
      if (path === `${REPO}/issues/15410/events`) return { body: maintainerEvents };
      if (path.endsWith('/permission')) return { status: 403, body: noPush };
      return undefined;
    });
    const refused = await github()
      .labelSetter(15410, 'feat: css')
      .catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(ForgeError);
    expect((refused as ForgeError).status).toBe(403);
    expect((refused as ForgeError).message).toBe(
      'GitHub says who may write to vitejs/vite only to a token that may push to it',
    );
  });

  it('a 304 of the labelled list is answered from what was kept', async () => {
    await serve((path, _query, request) => {
      if (path !== `${REPO}/issues`) return undefined;
      return request.headers['if-none-match'] === 'W/"list"'
        ? { status: 304, body: null }
        : { body: githubIssues, headers: { etag: 'W/"list"' } };
    });
    const first = await github().labelledIssues('symbiote');
    const again = await github().labelledIssues('symbiote');
    expect(again).toEqual(first);
    expect(api?.requests.map((r) => r.headers['if-none-match'])).toEqual([undefined, 'W/"list"']);
  });
});

describe('GitLab: the labelled issues and who set the label (HV13a)', () => {
  const PROJECT = `/projects/${encodeURIComponent('gitlab-org/gitlab-runner')}`;

  it('lists the open issues with the label, most recently updated first', async () => {
    await serve((path) => (path === `${PROJECT}/issues` ? { body: gitlabLabelled } : undefined));
    const issues = await gitlab().labelledIssues('type::bug');
    expect(issues.map((i) => i.number)).toEqual([40283, 39029, 39145]);
    expect(Object.fromEntries(new URLSearchParams(api?.requests[0]?.path.split('?')[1]))).toEqual({
      state: 'opened',
      labels: 'type::bug',
      order_by: 'updated_at',
      sort: 'desc',
      per_page: '100',
    });
  });

  it('lets in a Developer or above: the last add, after a remove', async () => {
    await serve((path) => {
      if (path === `${PROJECT}/issues/40283/resource_label_events`) return { body: gitlabEvents };
      if (path === `${PROJECT}/members/all/4001`) return { body: { access_level: 30 } };
      return undefined;
    });
    expect(await gitlab().labelSetter(40283, 'type::bug')).toEqual({
      event: '9003',
      at: '2026-11-11T09:05:00.000Z',
      login: 'runner-maintainer',
      write: true,
      access: 'developer',
    });
  });

  it('leaves out a reporter, and someone outside the project', async () => {
    for (const member of [
      { body: { access_level: 20 } },
      { status: 404, body: { message: '404' } },
    ]) {
      await serve((path) => {
        if (path === `${PROJECT}/issues/40283/resource_label_events`) {
          return { body: gitlabEvents.slice(0, 1) };
        }
        if (path === `${PROJECT}/members/all/37702883`) return member;
        return undefined;
      });
      const setter = await gitlab().labelSetter(40283, 'type::bug');
      expect(setter).toMatchObject({ login: 'lachie-gitlab', write: false });
      expect(setter?.access).toBe(member.status ? 'none' : 'reporter');
      await api?.close();
      clearConditional();
    }
  });

  it('takes no failed member read for someone outside the project', async () => {
    await serve((path) => {
      if (path === `${PROJECT}/issues/40283/resource_label_events`) return { body: gitlabEvents };
      if (path === `${PROJECT}/members/all/4001`) return { status: 500, body: { message: '500' } };
      return undefined;
    });
    await expect(gitlab().labelSetter(40283, 'type::bug')).rejects.toBeInstanceOf(ForgeError);
  });

  it('without a token, refuses with why and reads nothing (gitlab.com answers 401)', async () => {
    await serve(() => ({ status: 401, body: gitlabNoToken }));
    const refused = await gitlab(false)
      .labelSetter(40283, 'type::bug')
      .catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(ForgeError);
    expect((refused as ForgeError).message).toBe(
      'GitLab says who set a label only with a token: set GITLAB_TOKEN (a personal or project access token with api scope)',
    );
    expect(api?.requests).toHaveLength(0);
  });
});
