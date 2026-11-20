// The five moments of the design (`spikes/normal-live-design/`, proofs a-1 to a-5) as the stream
// would send them to normal mode's Live (V117c): `<moment>.json` beside this file.
//
// - `normal`: V117b's part, read by its own reader (`packages/cli/dist/normal-live-read.js`, after
//   `pnpm build`) from V117b's fixtures (`packages/cli/test/fixtures/normal-live/<moment>/`), the
//   records as they were at that second.
// - `workspaces`, `nucleus`: from the spike's replay of the same records (`src/moments.js`), each
//   workspace's state in Claude Code's words (working, plan-ready, needs-you, ready, done).
// - `merges`: the merge queue's file at that second; `reviews`: the verdicts given by then.
// - `tools`, `texts`: each workspace's calls this turn and its newest report, for the card.
//
// Usage, from the repository's root: node packages/viewer/test/fixtures/normal-live/make.mjs
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '../../../../../');
const { normalLiveService } = await import(join(root, 'packages/cli/dist/normal-live-read.js'));
const box = { window: {} };
vm.runInNewContext(readFileSync(join(root, 'spikes/normal-live-design/src/moments.js'), 'utf8'), box);
const MOMENTS = box.window.MOMENTS;

const sha = (s) => s.padEnd(40, '0');

/** Claude Code's state for the spike's: what the `workspaces` part would say at that second. */
const AGENT = {
  turn: 'working',
  plan: 'plan-ready',
  asked: 'needs-you',
  permission: 'needs-you',
  report: 'ready',
  merging: 'ready',
  idle: 'done',
  landed: 'done',
};

function summary(w, m) {
  const calls = w.calls ?? [];
  const running = [...calls].reverse().find((c) => c.running);
  const working = w.state === 'turn';
  const report = w.text ? { at: w.since, text: w.text.slice(0, 200) } : undefined;
  return {
    branch: w.branch,
    kind: w.kind,
    title: w.title,
    base: sha('ba5e'),
    from: 'main',
    created: w.created,
    planFirst: w.planFirst,
    brief: `# ${w.title}`,
    worktree: { path: `/work/Symbiote.worktrees/${w.branch.replace('/', '-')}`, exists: true },
    tip: sha('71b'),
    // Its commits: a workspace that reported work has some (the spike counts its reports).
    ahead: w.state === 'plan' || w.reports === 0 ? 0 : w.reports,
    merged: w.state === 'landed',
    ...(w.state === 'landed' ? { finished: w.since } : {}),
    ...(w.via ? { via: w.via } : {}),
    agent: {
      state: AGENT[w.state] ?? 'done',
      kind: 'claude',
      ...(w.model ? { model: w.model } : {}),
      ...(w.effort ? { effort: w.effort } : {}),
      ...(w.state === 'asked' || w.state === 'permission' ? { waitingFor: w.what ?? 'you' } : {}),
    },
    activity: {
      since: w.since,
      ...(report ? { report } : {}),
      ...(working
        ? {
            doing: running ? { tool: running.tool, subject: running.subject, at: running.at } : { thinking: true },
            tools: calls.length,
          }
        : {}),
    },
  };
}

/** The verdicts given by the moment, as `GET /api/reviews` answers them. */
function reviewsOf(dir) {
  const reviews = [];
  const base = join(dir, 'symbiote/reviews');
  let files = [];
  try {
    files = readdirSync(base, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.json'));
  } catch {
    return reviews;
  }
  for (const f of files) {
    const r = JSON.parse(readFileSync(join(base, f), 'utf8'));
    const last = r.verdicts.at(-1);
    reviews.push({
      branch: r.branch,
      base: r.base,
      head: r.head,
      updated: r.updated,
      marks: 0,
      refs: [],
      added: [],
      ...(last
        ? { verdict: { event: last.event, head: last.head, at: last.at, comments: 0, ...(last.into ? { into: last.into } : {}) } }
        : {}),
    });
  }
  return reviews.sort((a, b) => a.branch.localeCompare(b.branch));
}

for (const [name, m] of Object.entries(MOMENTS)) {
  const fixture = join(root, 'packages/cli/test/fixtures/normal-live', name);
  const dir = mkdtempSync(join(tmpdir(), 'normal-live-'));
  cpSync(fixture, dir, { recursive: true });
  const activity = join(dir, 'symbiote', 'activity');
  for (const file of readdirSync(activity, { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.jsonl')) continue;
    const path = join(activity, file);
    const at = new Date(JSON.parse(readFileSync(path, 'utf8')).at);
    utimesSync(path, at, at);
  }
  const merges = JSON.parse(readFileSync(join(dir, 'state/merges.json'), 'utf8')).merges;
  const normal = await normalLiveService({
    folder: () => Promise.resolve(join(dir, 'symbiote')),
    merges: () => Promise.resolve(merges),
    now: () => Date.parse(m.at),
  }).read();
  const nu = m.nucleus;
  const out = {
    name,
    at: new Date(m.at).toISOString(),
    normal,
    workspaces: m.workspaces.map((w) => summary(w, m)),
    merges,
    reviews: reviewsOf(dir),
    nucleus: {
      state: nu.state === 'turn' ? 'working' : 'answered',
      ...(nu.prompt ? { prompt: nu.prompt } : {}),
      ...(nu.report ? { report: { at: nu.report.at, text: nu.report.text.slice(0, 600) } } : {}),
    },
    tools: Object.fromEntries(
      m.workspaces
        .filter((w) => w.state === 'turn' && w.calls?.length)
        .map((w) => [
          w.branch,
          w.calls.slice(-12).map((c) => ({
            tool: c.tool,
            ...(c.subject ? { subject: c.subject } : {}),
            at: c.at,
            ...(c.ms !== undefined ? { ms: c.ms } : {}),
            ...(c.running ? { running: true } : {}),
          })),
        ]),
    ),
    texts: Object.fromEntries(m.workspaces.filter((w) => w.text).map((w) => [w.branch, { at: w.since, text: w.text }])),
    landedToday: m.landedToday,
  };
  writeFileSync(join(here, `${name}.json`), `${JSON.stringify(out, null, 2)}\n`);
  rmSync(dir, { recursive: true, force: true });
  console.log(name, out.normal.wires.length, 'wires', out.workspaces.length, 'workspaces');
}
