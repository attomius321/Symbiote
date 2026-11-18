// AR3 trial 1's judge: one replay's result (or the original branch's, with `--original`), judged
// three ways. Usage:
//   node evaluate.mjs <case> <run dir> [--original] [--reviewer-effort high] [--skip-check] [--skip-review]
// 1. The merge's check (main's merge.checks: install, pnpm check, pnpm build, pnpm test:e2e), in a
//    fresh clone of the result's last commit.
// 2. The original branch's own tests (its changed test files, copied in) run against the result.
// 3. Hive's running reviewer as Symbiote runs it (main's built hive-review.js and prompt-text.js:
//    the same prompt, instructions, schema, settings and sandbox), Opus at high by default.
//    Not done: Symbiote's rerun of each finding in bubblewrap.
// Writes <run dir>/eval.json.
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const DIST = '/home/anton/projects/Symbiote/packages/cli/dist';
const { reviewPrompt, reviewerArgs, reviewerSettings, installCommands, parseReviewAnswer } = await import(join(DIST, 'hive-review.js'));
const { DEFAULT_PROMPTS } = await import(join(DIST, 'prompt-text.js'));

const [caseId, runDir, ...flags] = process.argv.slice(2);
const opt = (name, d) => (flags.includes(name) ? flags[flags.indexOf(name) + 1] : d);
const c = JSON.parse(readFileSync(join(here, 'cases.json'), 'utf8'))[caseId];
const SOURCE = '/home/anton/projects/Symbiote';
const original = flags.includes('--original');
const head = original ? execFileSync('git', ['-C', SOURCE, 'rev-parse', `${c.merge}^2`], { encoding: 'utf8' }).trim() : JSON.parse(readFileSync(join(runDir, 'run.json'), 'utf8')).head;
// B4's resumed build ran in the plan's clone
const from = original ? SOURCE : existsSync(join(runDir, 'repo')) ? join(runDir, 'repo') : join(dirname(runDir), 'plan', 'repo');
const COMMANDS = ['pnpm install --frozen-lockfile', 'pnpm check', 'pnpm build', 'pnpm test:e2e'];
const env = { ...process.env, SYMBIOTE_CACHE_DIR: join(runDir, 'eval-cache') };
delete env.WAYLAND_DISPLAY;
const evalFile = join(runDir, original ? 'eval-original.json' : 'eval.json');
const result = existsSync(evalFile) ? JSON.parse(readFileSync(evalFile, 'utf8')) : {};
result.case = caseId;
result.head = head;
const save = () => writeFileSync(evalFile, JSON.stringify(result, null, 1));

function clone(to) {
  if (existsSync(to)) rmSync(to, { recursive: true, force: true });
  execFileSync('git', ['clone', '-q', from, to]);
  execFileSync('git', ['-C', to, 'checkout', '-q', head]);
  // Only the reviewed commit's history: later commits may hold the original's own fix.
  for (const ref of execFileSync('git', ['-C', to, 'for-each-ref', '--format=%(refname)'], { encoding: 'utf8' }).split('\n').filter(Boolean))
    execFileSync('git', ['-C', to, 'update-ref', '-d', ref]);
  execFileSync('git', ['-C', to, 'reflog', 'expire', '--expire=now', '--all']);
  execFileSync('git', ['-C', to, 'gc', '--prune=now', '-q']);
}
function run(command, cwd, timeoutMs = 40 * 60_000) {
  const t0 = Date.now();
  const r = spawnSync('sh', ['-c', command], { cwd, env, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 256 * 1024 * 1024 });
  const output = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  // vitest's and Playwright's own count lines, wherever they are in the output
  const counts = output.split('\n').filter((l) => /^\s*(Test Files|Tests)\s+\d|^\s*\d+ (passed|failed|flaky|skipped)\b/.test(l)).map((l) => l.trim()).join('; ');
  return { command, ok: r.status === 0, ms: Date.now() - t0, counts, tail: output.split('\n').slice(-40).join('\n').slice(-4000) };
}

// 1. The merge's check.
const evalCopy = join(runDir, original ? 'eval-original' : 'eval');
if (!flags.includes('--skip-check')) {
  clone(evalCopy);
  result.check = [];
  for (const command of COMMANDS) {
    const step = run(command.replace('pnpm install --frozen-lockfile', 'pnpm install --frozen-lockfile --offline'), evalCopy);
    result.check.push(step);
    save();
    console.log(caseId, original ? 'original' : runDir, command, step.ok ? 'ok' : 'FAILED', (step.ms / 1000).toFixed(0), 's');
    if (!step.ok) break;
  }
  result.checkOk = result.check.length === COMMANDS.length && result.check.every((s) => s.ok);

  // 2. The original's tests against this result (skipped for the original itself).
  if (!original && result.check.some((s) => s.command === 'pnpm build' && s.ok)) {
    const files = execFileSync('git', ['-C', SOURCE, 'diff', '--name-only', `${c.merge}^1`, c.merge], { encoding: 'utf8' })
      .split('\n')
      .filter((f) => /(^|\/)(test|e2e)\/|\.(test|spec)\.tsx?$|__snapshots__/.test(f));
    for (const f of files) {
      const content = execFileSync('git', ['-C', SOURCE, 'show', `${c.merge}^2:${f}`]);
      mkdirSync(dirname(join(evalCopy, f)), { recursive: true });
      writeFileSync(join(evalCopy, f), content);
    }
    const unit = files.filter((f) => /\.test\.tsx?$/.test(f));
    const e2e = files.filter((f) => /\.spec\.ts$/.test(f));
    result.originalTests = { files };
    if (unit.length) {
      const r = run(`npx vitest run ${unit.join(' ')}`, evalCopy, 15 * 60_000);
      result.originalTests.unit = { ok: r.ok, summary: r.counts || null, tail: r.tail };
    }
    if (e2e.length) {
      const specs = e2e.map((f) => f.replace(/^packages\/viewer\//, ''));
      const r = run(`cd packages/viewer && npx playwright test ${specs.join(' ')}`, evalCopy, 20 * 60_000);
      result.originalTests.e2e = { ok: r.ok, summary: r.counts || null, tail: r.tail };
    }
    save();
    console.log('original tests', JSON.stringify({ unit: result.originalTests.unit?.summary, e2e: result.originalTests.e2e?.summary }));
  }
}

// 3. Hive's running reviewer.
if (!flags.includes('--skip-review')) {
  const effort = opt('--reviewer-effort', 'high');
  const model = opt('--reviewer-model', 'opus');
  const folder = join(runDir, `review-${model}-${effort}`);
  mkdirSync(folder, { recursive: true });
  const copy = join(folder, 'review');
  clone(copy);
  const installs = installCommands(COMMANDS);
  for (const command of installs) run(command.replace('--frozen-lockfile', '--frozen-lockfile --offline'), copy);
  const diff = execFileSync('git', ['-C', copy, 'diff', `${c.base}..${head}`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const brief = JSON.parse(readFileSync(join(here, '../../../coverage/ar3/records/symbiote/workspaces', `${c.branch}.json`), 'utf8')).brief;
  const check = result.checkOk ? { ok: true, ms: result.check.reduce((a, s) => a + s.ms, 0), commands: COMMANDS } : null;
  const prompt = reviewPrompt({ brief, branch: c.branch, base: c.base, tip: head, diff, check, installs });
  const settings = join(folder, 'reviewer-settings.json');
  writeFileSync(settings, reviewerSettings());
  const args = reviewerArgs({ settings, instructions: DEFAULT_PROMPTS['hive.reviewer'], model, effort });
  writeFileSync(join(folder, 'prompt.txt'), prompt);
  const t0 = Date.now();
  const answer = await new Promise((resolve) => {
    const child = spawn('claude', args, { cwd: copy, env, stdio: ['pipe', 'pipe', 'pipe'] });
    child.stdin.end(prompt);
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => resolve({ code, out, err }));
  });
  writeFileSync(join(folder, 'stream.jsonl'), answer.out);
  const last = answer.out
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter((o) => o?.type === 'result')
    .at(-1);
  const parsed = parseReviewAnswer(last?.structured_output);
  (result.reviews ??= {})[`${model}-${effort}`] = {
    ms: Date.now() - t0,
    cost: last?.total_cost_usd ?? null,
    turns: last?.num_turns ?? null,
    exit: answer.code,
    findings: parsed?.findings ?? null,
    summary: parsed?.summary ?? null,
    ran: parsed?.ran ?? null,
    error: parsed ? null : (last?.result ?? answer.err).slice(-1500),
  };
  save();
  console.log('review', model, effort, 'findings', parsed?.findings?.length ?? 'none', 'cost', last?.total_cost_usd, 'min', ((Date.now() - t0) / 6e4).toFixed(1));
}
