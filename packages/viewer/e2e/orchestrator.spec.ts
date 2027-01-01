import { execFileSync, execSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { E2E_NUCLEUS_KEY } from './page-key.js';
import { serveWorkspaces, type RunningWorkspaces } from './symbiote.js';

// Alpha Ceph as orchestrator: while Hive is on nothing it does waits for the person's Confirm (NU12,
// decisions 1395–1401), unless Settings → Hive keeps limits on it, and then what goes at once is set
// there by group (NU10, decisions 1118–1128). Either way only a call that the kernel proves comes
// from the bridge of Alpha Ceph's own Claude Code process. Here that process is a stand-in that
// registers itself in Claude Code's registry, as Claude Code does, and starts the real bridge as
// its child; the spec's own bridge, holding the same key, is "another program".
const root = fileURLToPath(new URL('../../..', import.meta.url));
const BRIDGE = join(root, 'packages/cli/dist/mcp-stdio.js');
const BRANCH = 'feature/halve';

let symbiote: RunningWorkspaces;
let clients: ChildProcess[] = [];
const errors: string[] = [];

test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
});

test.afterEach(() => {
  for (const client of clients) client.kill();
  clients = [];
  symbiote.stop();
  expect(errors).toEqual([]);
});

/** `symbiote view`'s record for the bridge, in its cache. */
const viewRecord = () => {
  const [file = ''] = readdirSync(join(symbiote.cache, 'views'));
  return join(symbiote.cache, 'views', file);
};

/** An MCP client over a process's stdin and stdout: a tool's call as its text and JSON. */
function client(args: string[], env: Record<string, string>) {
  const child = spawn(process.execPath, args, {
    cwd: symbiote.repo,
    env: { ...process.env, ...env },
  });
  clients.push(child);
  const waiting = new Map<number, (message: Record<string, unknown>) => void>();
  let buffer = '';
  let id = 0;
  child.stdout?.on('data', (data: Buffer) => {
    buffer += data.toString();
    for (let at = buffer.indexOf('\n'); at >= 0; at = buffer.indexOf('\n')) {
      const message = JSON.parse(buffer.slice(0, at)) as Record<string, unknown>;
      buffer = buffer.slice(at + 1);
      waiting.get(message.id as number)?.(message);
      waiting.delete(message.id as number);
    }
  });
  const request = (method: string, params: unknown = {}) =>
    new Promise<Record<string, unknown>>((resolve) => {
      const n = ++id;
      waiting.set(n, resolve);
      child.stdin?.write(`${JSON.stringify({ jsonrpc: '2.0', id: n, method, params })}\n`);
    });
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const answer = await request('tools/call', { name, arguments: args });
    const result = answer.result as { content: { text: string }[]; isError?: boolean };
    const text = result.content[0]?.text ?? '';
    let value: Record<string, unknown> = {};
    try {
      value = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // A problem in words.
    }
    return { isError: result.isError === true, text, value };
  };
  const description = async (name: string) =>
    (
      (await request('tools/list')).result as { tools: { name: string; description: string }[] }
    ).tools.find((t) => t.name === name)?.description ?? '';
  return { child, request, call, description };
}

/**
 * Alpha Ceph's process, as Claude Code runs a background session: registered in
 * `<CLAUDE_CONFIG_DIR>/sessions/<pid>.json` with its session and the kernel's start time, its MCP
 * server (the real bridge, with this view's arguments) a child of it, its stdio relayed.
 */
async function alphaCeph(page: Page) {
  // Nucleus's page opens its conversation (V50): its record names the session Symbiote started.
  await page.goto(`${symbiote.url}nucleus?activity`);
  const file = join(symbiote.repo, 'symbiote', 'nucleus.json');
  await expect.poll(() => existsSync(file), POLL).toBe(true);
  const { sessionId: SESSION } = JSON.parse(readFileSync(file, 'utf8')) as { sessionId: string };
  const sessions = join(symbiote.claudeConfig, 'sessions');
  mkdirSync(sessions, { recursive: true });
  const script = `
const fs = require('fs');
const { spawn } = require('child_process');
const start = fs.readFileSync('/proc/' + process.pid + '/stat', 'utf8').split(') ').pop().split(' ')[19];
fs.writeFileSync(${JSON.stringify(sessions)} + '/' + process.pid + '.json', JSON.stringify({
  pid: process.pid, sessionId: ${JSON.stringify(SESSION)}, procStart: start, kind: 'bg',
}));
const bridge = spawn(process.execPath, ${JSON.stringify([BRIDGE, '--as', 'nucleus', '--view', viewRecord()])}, {
  env: { ...process.env, CLAUDE_CODE_SESSION_ID: ${JSON.stringify(SESSION)} },
  stdio: ['pipe', 'pipe', 'inherit'],
});
process.stdin.pipe(bridge.stdin);
bridge.stdout.pipe(process.stdout);
process.stdin.on('end', () => bridge.kill());
`;
  return client(['-e', script], { SYMBIOTE_NUCLEUS_KEY: E2E_NUCLEUS_KEY });
}

/** The spec's own bridge with Nucleus's key, read as any program of the user can read it. */
const forger = () =>
  client([BRIDGE, '--as', 'nucleus', '--view', viewRecord()], {
    SYMBIOTE_NUCLEUS_KEY: E2E_NUCLEUS_KEY,
  });

/** A request as the page makes it: its key goes with it (Playwright's config). */
const post = (page: Page, path: string, body: unknown) =>
  page.evaluate(
    async ({ path, body }) => {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-symbiote': '1' },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await response.text());
      return (await response.json()) as unknown;
    },
    { path, body },
  );

const hive = (page: Page, on: boolean) => post(page, '/api/hive', { on });
/** The person's limits on Alpha Ceph (NU12), as Settings → Hive's No limits puts them on. */
const limits = (page: Page, on: boolean) => post(page, '/api/hive/orchestrator', { limits: on });
const ask = (page: Page) => page.locator('section.asks');
const POLL = { timeout: 20_000 };
const startPage = (page: Page) => page.getByRole('region', { name: 'New Goal' });

const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: symbiote.repo, encoding: 'utf8' }).trim();

/** Hive's record of the workspace. */
const record = () =>
  JSON.parse(
    readFileSync(join(symbiote.repo, 'symbiote', 'hive', 'feature', 'halve.json'), 'utf8'),
  ) as { step: string };

/** Starts a Hive workspace from the Start page, as the person does. */
async function startHive(page: Page) {
  await page.goto(`${symbiote.url}start`);
  await startPage(page).getByRole('textbox', { name: 'Title' }).fill('Halve it');
  await startPage(page).getByRole('textbox', { name: 'Goal' }).fill('Return a / 2.');
  await startPage(page).getByRole('textbox', { name: 'Branch name', exact: true }).fill(BRANCH);
  await startPage(page).getByRole('button', { name: 'Start Goal' }).click();
  await expect(startPage(page)).toBeHidden();
}

/** The project's check (`merge.checks`). */
const setChecks = (checks: string[], hive?: Record<string, unknown>) => {
  mkdirSync(join(symbiote.repo, 'symbiote'), { recursive: true });
  writeFileSync(
    join(symbiote.repo, 'symbiote', 'config.json'),
    JSON.stringify({ merge: { checks }, ...(hive ? { hive } : {}) }),
  );
};

test('Settings → Hive: Alpha Ceph has no limits until the person keeps them on it; then each group is set, kept out of git, and it says whether its calls are proven', async ({
  page,
}) => {
  symbiote = await serveWorkspaces();
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  const group = page.getByRole('group', { name: /Alpha Ceph as orchestrator/ });
  await expect(group).toBeVisible();
  const free = group.getByRole('switch', { name: 'No limits', exact: true });
  const restarts = group.getByRole('combobox', { name: 'Restarts without you' });
  await expect(free).toBeChecked();
  await expect(group).toContainText('It can do here what you can: any file and command');
  await expect(group.getByRole('switch')).toHaveCount(1);
  await expect(restarts).toHaveCount(0);
  // No conversation yet: its calls cannot be proven, and the row says what holds meanwhile.
  await expect(group.getByRole('group', { name: 'Alpha Ceph’s calls' })).toContainText(
    'Not proven now: Nucleus has no conversation. Its actions ask for your Confirm until they are.',
  );
  const file = join(symbiote.repo, 'symbiote', 'orchestrator.json');
  const kept = () => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  // Turned off, what it does without a Confirm is set by group, and how often it restarts an agent.
  await free.click();
  await expect(free).not.toBeChecked();
  await expect(page.locator('.settings-notice')).toContainText(
    'Saved. Alpha Ceph has these limits once Hive mode is on.',
  );
  expect(kept().limits).toBe(true);
  await expect(group.getByRole('switch')).toHaveCount(6);
  await expect(restarts).toHaveValue('1');
  for (const [name, key] of [
    ['Agents', 'agents'],
    ['Merges', 'merges'],
    ['Verdicts', 'verdicts'],
    ['Clean-ups', 'cleanups'],
    ['Marking merged', 'marks'],
  ] as const) {
    // A switch each since V119, by its row's name.
    const choice = group.getByRole('switch', { name, exact: true });
    await expect(choice).not.toBeChecked();
    await choice.click();
    await expect(choice).toBeChecked();
    await expect.poll(() => kept()[key]).toBe(true);
  }
  await expect(page.locator('.settings-notice')).toContainText(
    'Saved. Alpha Ceph marks merged work merged without your Confirm once Hive mode is on.',
  );
  // Never committed: git does not see it.
  const merges = group.getByRole('switch', { name: 'Merges', exact: true });
  await merges.click();
  await expect.poll(() => kept().merges).toBe(false);
  await page.reload();
  await expect(merges).not.toBeChecked();
  await expect(group.getByRole('switch', { name: 'Clean-ups', exact: true })).toBeChecked();
  // No limits again: the groups go from sight, and are kept for the next time.
  await free.click();
  await expect(merges).toHaveCount(0);
  expect(kept()).toMatchObject({ limits: false, cleanups: true, merges: false });
  expect(git('status', '--porcelain', '--untracked-files=all')).not.toContain('orchestrator.json');
});

test("Alpha Ceph's own clean-up goes at once and is recorded; the same call from another program, or with Hive off, waits for a Confirm", async ({
  page,
}) => {
  test.setTimeout(120_000);
  symbiote = await serveWorkspaces();
  setChecks(['true']);
  await page.goto(`${symbiote.url}git`);
  await hive(page, true);
  await startHive(page);
  symbiote.commit(BRANCH, 'half.ts', 'export const half = (a: number) => a / 2;\n', 'Halve');
  symbiote.report(BRANCH, 'Done: half.ts.');
  // Hive lands it: the check passes, the running reviewer finds nothing, the queue merges it.
  await expect.poll(() => record().step, { timeout: 60_000 }).toBe('landed');
  await limits(page, true);
  await post(page, '/api/hive/orchestrator', { group: 'cleanups', on: true });

  const own = await alphaCeph(page);
  await own.request('initialize', { clientInfo: { name: 'claude-code', version: '2' } });
  const forged = forger();
  await forged.request('initialize', { clientInfo: { name: 'claude-code', version: '2' } });
  // Told which tools act at once: its own process only.
  expect(await own.description('clean_workspace')).toContain(
    "Acts at once, without the person's Confirm, for workspaces Hive drives that are merged",
  );
  expect(await forged.description('clean_workspace')).toContain("Waits for the person's Confirm");

  // Another program with the key: asked, and the Confirm says why.
  const refused = forged.call('clean_workspace', { branch: BRANCH });
  await expect(ask(page)).toContainText(
    "Asked because: Not from Alpha Ceph's own process: the call came from pid",
    POLL,
  );
  await ask(page).getByRole('button', { name: 'Decline' }).click();
  expect((await refused).text).toContain('The person declined');

  // Hive off: Alpha Ceph's own call asks as before.
  await hive(page, false);
  const off = own.call('clean_workspace', { branch: BRANCH });
  await expect(ask(page).locator('.ask-words')).toContainText(`Clean up ${BRANCH}`, POLL);
  await expect(ask(page)).not.toContainText('Asked because');
  await ask(page).getByRole('button', { name: 'Decline' }).click();
  expect((await off).text).toContain('The person declined');

  // Hive on: its own call goes at once, and Nucleus's Activity says so.
  await hive(page, true);
  const done = await own.call('clean_workspace', { branch: BRANCH });
  expect(done.isError).toBe(false);
  expect(done.value).toMatchObject({ withoutConfirm: 'orchestrator' });
  await expect(ask(page)).toHaveCount(0);
  expect(existsSync(symbiote.folder(BRANCH))).toBe(false);
  await expect(
    page.locator('.activity-group.kind-confirm', { hasText: 'Done without a Confirm' }),
  ).toContainText(`Done without a Confirm: Clean up ${BRANCH}`, POLL);
  await expect(
    page.locator('.activity-group.kind-confirm', { hasText: 'Done without a Confirm' }),
  ).toContainText('Alpha Ceph as orchestrator, Clean-ups');
});

test('Alpha Ceph cleans up at once what landed in the branch it started from, and an answered spike, each with its branch; of several, only the rest asks', async ({
  page,
}) => {
  test.setTimeout(150_000);
  symbiote = await serveWorkspaces();
  setChecks(['true']);
  const branches = () => git('for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n');
  // A branch that is not the default one, with a commit the default one does not have.
  git('branch', 'release', git('commit-tree', 'main^{tree}', '-p', 'main', '-m', 'Release'));
  await page.goto(`${symbiote.url}git`);
  // The person's own workspace, started in normal mode and merged into the default branch.
  const mine = 'fix/mine';
  await post(page, '/api/workspaces', { branch: mine, brief: 'Mine.', planFirst: false });
  symbiote.commit(mine, 'mine.ts', 'export const mine = 1;\n', 'Mine');
  git('merge', '-q', '--no-ff', '-m', 'Merge fix/mine', mine);
  await hive(page, true);
  await limits(page, true);
  await post(page, '/api/hive/orchestrator', { group: 'cleanups', on: true });
  const own = await alphaCeph(page);
  await own.request('initialize', { clientInfo: { name: 'claude-code', version: '2' } });
  const start = async (kind: string, branch: string, from?: string) => {
    const done = await own.call('start_workspace', {
      kind,
      title: branch,
      branch,
      parts: kind === 'spike' ? { question: 'Why?' } : { goal: 'Return a / 2.' },
      planFirst: false,
      ...(from ? { from } : {}),
    });
    expect(done.isError, done.text).toBe(false);
  };

  await start('feature', BRANCH, 'release');
  const tip = symbiote.commit(BRANCH, 'half.ts', 'export const half = 2;\n', 'Halve');
  symbiote.report(BRANCH, 'Done: half.ts.');
  await expect.poll(() => record().step, { timeout: 60_000 }).toBe('landed');
  // In git: in the branch it started from, not in the default one.
  expect(git('branch', '--contains', tip, '--format=%(refname:short)').split('\n')).toEqual([
    BRANCH,
    'release',
  ]);

  const both = own.call('clean_workspace', { branches: [mine, BRANCH] });
  await expect(ask(page).locator('.ask-item-branch')).toHaveText([mine], POLL);
  await expect(ask(page)).toContainText(`Asked because: ${mine} is not a workspace Hive drives`);
  // Asked of the person's alone: Hive's is gone by now, its commit where it landed.
  expect(existsSync(symbiote.folder(BRANCH))).toBe(false);
  expect(branches()).not.toContain(BRANCH);
  expect(git('branch', '--contains', tip, '--format=%(refname:short)')).toBe('release');
  expect(existsSync(symbiote.folder(mine))).toBe(true);
  await ask(page).getByRole('button', { name: 'Decline' }).click();
  const { isError, value } = await both;
  expect(isError).toBe(false);
  expect(value.results).toEqual([
    { branch: mine, outcome: 'declined' },
    { branch: BRANCH, outcome: 'cleaned', withoutConfirm: 'orchestrator' },
  ]);
  expect(branches()).toContain(mine);

  // A question answered: no commit, a clean folder.
  const spike = 'spike/why';
  await start('spike', spike, 'release');
  symbiote.report(spike, 'Because of the cache.');
  const answered = join(symbiote.repo, 'symbiote', 'hive', 'spike', 'why.json');
  const step = () => (JSON.parse(readFileSync(answered, 'utf8')) as { step: string }).step;
  await expect.poll(step, { timeout: 30_000 }).toBe('answered');
  const cleaned = await own.call('clean_workspace', { branch: spike });
  expect(cleaned.value, cleaned.text).toMatchObject({ withoutConfirm: 'orchestrator' });
  await expect(ask(page)).toHaveCount(0);
  expect(existsSync(symbiote.folder(spike))).toBe(false);
  expect(branches()).not.toContain(spike);

  // Each time by the machine's clock, with its offset (decision 1379).
  const said = (await own.call('workspaces')).text;
  expect(said).toMatch(/"created":"[\d-]+T[\d:]+[+-]\d\d:\d\d"/);
  expect(said).not.toMatch(/\d\dZ"/);
});

test("a writer whose rounds ran out: Alpha Ceph starts it again at once; the program's call asks", async ({
  page,
}) => {
  test.setTimeout(120_000);
  symbiote = await serveWorkspaces();
  // One round (decision 1358): the first failed check stops it.
  setChecks(['test -f fixed.txt'], { rounds: 1 });
  await page.goto(`${symbiote.url}git`);
  await hive(page, true);
  await startHive(page);
  symbiote.commit(BRANCH, 'half.ts', 'export const half = (a: number) => a / 2;\n', 'Halve');
  symbiote.report(BRANCH, 'Done: half.ts.');
  await expect.poll(() => record().step, { timeout: 40_000 }).toBe('stuck');
  await limits(page, true);
  await post(page, '/api/hive/orchestrator', { group: 'agents', on: true });
  const own = await alphaCeph(page);
  await own.request('initialize', {});
  const forged = forger();
  await forged.request('initialize', {});

  const refused = forged.call('restart_agent', { branch: BRANCH });
  await expect(ask(page)).toContainText("Not from Alpha Ceph's own process", POLL);
  await ask(page).getByRole('button', { name: 'Decline' }).click();
  expect((await refused).text).toContain('The person declined');

  const starts = () => symbiote.calls().filter((c) => c.args[0] === '--bg').length;
  const before = starts();
  const done = await own.call('restart_agent', { branch: BRANCH });
  expect(done.value, done.text).toMatchObject({ withoutConfirm: 'orchestrator' });
  expect(starts()).toBe(before + 1);
  await expect(
    page.locator('.activity-group.kind-confirm', { hasText: 'Done without a Confirm' }),
  ).toContainText('Alpha Ceph as orchestrator, Agents', POLL);
});

/**
 * What Alpha Ceph's hooks answer Claude Code when a turn ends: each one it waits for, run as Claude
 * Code runs it, from the settings file Symbiote wrote.
 */
function turnEnds(again = false): string | null {
  const folder = join(symbiote.repo, 'symbiote');
  const { sessionId } = JSON.parse(readFileSync(join(folder, 'nucleus.json'), 'utf8')) as {
    sessionId: string;
  };
  const settings = JSON.parse(readFileSync(join(folder, 'nucleus-settings.json'), 'utf8')) as {
    hooks: { Stop: { hooks: { command: string; async?: boolean }[] }[] };
  };
  const input = JSON.stringify({
    hook_event_name: 'Stop',
    session_id: sessionId,
    cwd: symbiote.repo,
    stop_hook_active: again,
  });
  const waited = settings.hooks.Stop.flatMap((entry) => entry.hooks).filter((h) => !h.async);
  expect(waited).toHaveLength(1);
  const said = waited.map((hook) => execSync(hook.command, { input, encoding: 'utf8' })).join('');
  if (said === '') return null;
  const { hookSpecificOutput: out } = JSON.parse(said) as {
    hookSpecificOutput: { hookEventName: string; additionalContext: string };
  };
  expect(out.hookEventName).toBe('Stop');
  return out.additionalContext;
}

test('a stop nobody waited for reaches Alpha Ceph: its turn does not end before it calls wait, which answers at once', async ({
  page,
}) => {
  test.setTimeout(120_000);
  symbiote = await serveWorkspaces();
  // One round (decision 1358): the first failed check stops it.
  setChecks(['test -f fixed.txt'], { rounds: 1 });
  await page.goto(`${symbiote.url}git`);
  await hive(page, true);
  await startHive(page);
  symbiote.commit(BRANCH, 'half.ts', 'export const half = (a: number) => a / 2;\n', 'Halve');
  symbiote.report(BRANCH, 'Done: half.ts.');
  await expect.poll(() => record().step, { timeout: 40_000 }).toBe('stuck');
  const own = await alphaCeph(page);
  await own.request('initialize', { clientInfo: { name: 'claude-code', version: '2' } });
  const news = `Hive has news you were not told of: ${BRANCH}.`;
  expect(turnEnds()).toContain(news);
  // With limits and no group on it acts on nothing by itself, and its turns end as before.
  await limits(page, true);
  expect(turnEnds()).toBeNull();
  await post(page, '/api/hive/orchestrator', { group: 'agents', on: true });
  expect(turnEnds()).toContain(news);

  const heard = await own.call('wait');
  expect(heard.value).toMatchObject({
    changed: [{ workspace: BRANCH, hive: { step: 'stuck', stop: 'rounds' } }],
  });
  // Told, and Hive works on nothing: the turn ends.
  expect(turnEnds(true)).toBeNull();

  // Started again, Hive works on it: a turn ends only with a `wait` running.
  expect((await own.call('restart_agent', { branch: BRANCH })).isError).toBe(false);
  expect(turnEnds()).toMatch(
    /Hive works on feature\/halve \((started again|writing)\), and no wait of yours runs/,
  );
  // Asked once in a turn, whatever it does next.
  expect(turnEnds(true)).toBeNull();
  const waits = own.call('wait');
  await expect.poll(() => turnEnds(), POLL).toBeNull();
  // Its process killed, its bridge keeps no `wait` that would hear a stop for nobody.
  own.child.kill('SIGKILL');
  await expect.poll(() => turnEnds(), POLL).not.toBeNull();
  void waits;
});

// fix/flaky-e2e-specs: a switch of Hive renews Nucleus's conversation after it is answered; a call
// of Alpha Ceph's own process in between found "Nucleus has no conversation" and waited for a
// Confirm (the test above, timed out at 120 s in AR3's merge check). It waits for the renewal.
test("a call of Alpha Ceph's own process while its conversation follows Hive goes at once once it has", async ({
  page,
}) => {
  test.setTimeout(90_000);
  symbiote = await serveWorkspaces();
  setChecks(['true']);
  await page.goto(`${symbiote.url}git`);
  await hive(page, true);
  const own = await alphaCeph(page);
  await own.request('initialize', { clientInfo: { name: 'claude-code', version: '2' } });
  // Nucleus's new conversation starts slowly, as under load.
  symbiote.slowStarts(2_000);
  await hive(page, false);
  await hive(page, true);
  // The call comes while the renewal has ended the old conversation and starts the new one.
  const conversation = join(symbiote.repo, 'symbiote', 'nucleus.json');
  await expect.poll(() => existsSync(conversation), POLL).toBe(false);
  const call = own.call('start_workspace', {
    kind: 'feature',
    title: 'Halve it',
    branch: BRANCH,
    parts: { goal: 'Return a / 2.' },
    planFirst: false,
  });
  const first = await Promise.race([
    call.then(() => 'went at once'),
    ask(page)
      .waitFor({ state: 'visible', timeout: 30_000 })
      .then(async () => {
        const because = await ask(page).locator('.ask-because').textContent();
        await ask(page).getByRole('button', { name: 'Decline' }).click();
        return `asked: ${because}`;
      }),
  ]);
  expect(first).toBe('went at once');
  expect((await call).value).toMatchObject({ withoutConfirm: 'hive' });
});

/** What Alpha Ceph's gate answers Claude Code before a tool runs: a refusal's words, or null. */
function gate(tool: string, input: Record<string, unknown>): string | null {
  const settings = JSON.parse(
    readFileSync(join(symbiote.repo, 'symbiote', 'nucleus-settings.json'), 'utf8'),
  ) as { hooks: { PreToolUse: { hooks: { command: string }[] }[] } };
  const [hook] = settings.hooks.PreToolUse.flatMap((entry) => entry.hooks);
  const said = execSync(hook?.command ?? 'false', {
    input: JSON.stringify({
      hook_event_name: 'PreToolUse',
      session_id: 's',
      cwd: symbiote.repo,
      tool_name: tool,
      tool_input: input,
    }),
    encoding: 'utf8',
  });
  if (said === '') return null;
  const { hookSpecificOutput: out } = JSON.parse(said) as {
    hookSpecificOutput: { permissionDecision: string; permissionDecisionReason?: string };
  };
  return out.permissionDecision === 'deny' ? (out.permissionDecisionReason ?? '') : null;
}

test('without limits Alpha Ceph does at once what the person could Confirm, settings too, and each limit it went past is said; its limits put on hold from the next call', async ({
  page,
}) => {
  test.setTimeout(120_000);
  symbiote = await serveWorkspaces();
  setChecks(['true']);
  await page.goto(`${symbiote.url}git`);
  // The person's own workspace, from normal mode: Hive does not drive it.
  const mine = 'fix/mine';
  await post(page, '/api/workspaces', { branch: mine, brief: 'Mine.', planFirst: false });
  symbiote.commit(mine, 'mine.ts', 'export const mine = 1;\n', 'Mine');
  git('merge', '-q', '--no-ff', '-m', 'Merge fix/mine', mine);
  await hive(page, true);
  const own = await alphaCeph(page);
  await own.request('initialize', { clientInfo: { name: 'claude-code', version: '2' } });
  const forged = forger();
  await forged.request('initialize', { clientInfo: { name: 'claude-code', version: '2' } });

  // Its session: every tool of Claude Code's, in auto mode; Symbiote's loaded with them.
  const started = symbiote
    .calls()
    .filter((c) => c.args.includes('Nucleus'))
    .at(-1)?.args;
  expect(started).toEqual(expect.arrayContaining(['--permission-mode', 'auto']));
  expect(started).not.toContain('--tools');
  expect(gate('Write', { file_path: join(symbiote.repo, 'a.txt'), content: 'a' })).toBeNull();
  expect(gate('Bash', { command: 'docker start db' })).toBeNull();

  // Another program with its key gets none of it.
  expect(await own.description('change_setting')).toContain("without the person's Confirm");
  expect(await forged.description('change_setting')).toContain("Waits for the person's Confirm");
  const refused = forged.call('change_setting', { key: 'hive.rounds', value: 20 });
  await expect(ask(page)).toContainText("Not from Alpha Ceph's own process", POLL);
  await ask(page).getByRole('button', { name: 'Decline' }).click();
  expect((await refused).text).toContain('The person declined');

  // A setting, read back by the page that shows it.
  const set = await own.call('change_setting', { key: 'hive.rounds', value: 8 });
  expect(set.value, set.text).toMatchObject({ withoutConfirm: 'no-limits' });
  expect(
    JSON.parse(readFileSync(join(symbiote.repo, 'symbiote', 'config.json'), 'utf8')),
  ).toMatchObject({ hive: { rounds: 8 }, merge: { checks: ['true'] } });

  // Past a limit: a workspace Hive does not drive. Done, and its Activity says what it went past.
  const cleaned = await own.call('clean_workspace', { branch: mine });
  expect(cleaned.isError, cleaned.text).toBe(false);
  expect(cleaned.text).toContain(`${mine} is not a workspace Hive drives`);
  await expect(ask(page)).toHaveCount(0);
  expect(existsSync(symbiote.folder(mine))).toBe(false);
  await page.goto(`${symbiote.url}nucleus?activity`);
  const done = page.locator('.activity-group.kind-confirm', { hasText: 'Done without a Confirm' });
  await expect(done.filter({ hasText: 'Set hive.rounds to 8' })).toContainText('No limits', POLL);
  await expect(done.filter({ hasText: `Clean up ${mine}` })).toContainText('Past a limit');
  // Its sign stands whole in a narrow window: the words give way to it.
  await page.setViewportSize({ width: 1000, height: 800 });
  const past = done.filter({ hasText: `Clean up ${mine}` });
  const over = () =>
    past.evaluate((row) => {
      const sign = row.querySelector('.activity-status')?.getBoundingClientRect();
      return sign ? Math.round(sign.right - row.getBoundingClientRect().right) : null;
    });
  await expect.poll(over).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1440, height: 900 });

  // The person's brake, on Settings → Hive: from the next call everything asks, its gate refuses.
  await page.goto(`${symbiote.url}settings?prompt=hive-mode`);
  await page.getByRole('switch', { name: 'No limits', exact: true }).click();
  await expect(page.locator('.settings-notice')).toContainText(
    'Saved. The limits hold from Alpha Ceph’s next call.',
  );
  expect(gate('Write', { file_path: join(symbiote.repo, 'a.txt'), content: 'a' })).not.toBeNull();
  expect(gate('Bash', { command: 'docker start db' })).not.toBeNull();
  const held = own.call('change_setting', { key: 'hive.rounds', value: 9 });
  await expect(ask(page).locator('.ask-words')).toContainText('Set hive.rounds to 9 (now 8)', POLL);
  await ask(page).getByRole('button', { name: 'Decline' }).click();
  expect((await held).text).toContain('The person declined');
});
