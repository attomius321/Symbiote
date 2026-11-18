// AR3 trial 2: rerun a recorded round-1 Hive review at another model or effort, exactly as Symbiote
// runs its reviewer (main's built hive-review.js: prompt, instructions, schema, settings, sandbox),
// on a fresh clone of the reviewed commit. Usage:
//   node review.mjs <repo> <records dir (copy of symbiote/)> <branch> <model> <effort> <out root>
// The prompt is rebuilt from the records: the workspace's brief and base, the reviewed commit and
// the check that passed before it (round 1 has no earlier findings). Writes <out>/result.json.
import { spawn, execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const DIST = '/home/anton/projects/Symbiote/packages/cli/dist';
const { reviewPrompt, reviewerArgs, reviewerSettings, installCommands, parseReviewAnswer } = await import(join(DIST, 'hive-review.js'));
const { DEFAULT_PROMPTS } = await import(join(DIST, 'prompt-text.js'));

const [repo, records, branch, model, effort, outRoot] = process.argv.slice(2);
const rec = JSON.parse(readFileSync(join(records, 'workspaces', `${branch}.json`), 'utf8'));
const hive = readFileSync(join(records, 'hive', `${branch}.jsonl`), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const started = hive.find((e) => e.kind === 'review-started');
const checkStarted = hive.filter((e) => e.kind === 'check-started' && e.at < started.at).at(-1);
const check = hive.filter((e) => e.kind === 'check' && e.at < started.at).at(-1);
const recorded = hive.find((e) => e.kind === 'review' && e.at > started.at);
const out = join(outRoot, `${branch.replace(/\//g, '-')}-${model}-${effort}`);
if (existsSync(join(out, 'result.json'))) {
  console.log('done already', out);
  process.exit(0);
}
mkdirSync(out, { recursive: true });
const copy = join(out, 'review');
if (existsSync(copy)) rmSync(copy, { recursive: true, force: true });
execFileSync('git', ['clone', '-q', repo, copy]);
execFileSync('git', ['-C', copy, 'checkout', '-q', started.commit]);
// Only the reviewed commit's history: the target's later commits hold the fixes of its defects.
for (const ref of execFileSync('git', ['-C', copy, 'for-each-ref', '--format=%(refname)'], { encoding: 'utf8' }).split('\n').filter(Boolean))
  execFileSync('git', ['-C', copy, 'update-ref', '-d', ref]);
execFileSync('git', ['-C', copy, 'reflog', 'expire', '--expire=now', '--all']);
execFileSync('git', ['-C', copy, 'gc', '--prune=now', '-q']);
const env = { ...process.env };
delete env.WAYLAND_DISPLAY;
const commands = checkStarted?.commands ?? [];
const installs = installCommands(commands);
for (const c of installs) spawnSync('sh', ['-c', c.replace('--frozen-lockfile', '--frozen-lockfile --offline')], { cwd: copy, env, stdio: 'ignore' });
const diff = execFileSync('git', ['-C', copy, 'diff', `${rec.base}..${started.commit}`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
const prompt = reviewPrompt({
  brief: rec.brief,
  branch,
  base: rec.base,
  tip: started.commit,
  diff,
  check: check?.ok ? { ok: true, ms: check.ms, commands } : null,
  installs,
});
const settings = join(out, 'reviewer-settings.json');
writeFileSync(settings, reviewerSettings());
writeFileSync(join(out, 'prompt.txt'), prompt);
const args = reviewerArgs({ settings, instructions: DEFAULT_PROMPTS['hive.reviewer'], model, effort });
const t0 = Date.now();
const answer = await new Promise((resolve) => {
  const child = spawn('claude', args, { cwd: copy, env, stdio: ['pipe', 'pipe', 'pipe'] });
  child.stdin.end(prompt);
  let o = '';
  let e = '';
  child.stdout.on('data', (d) => (o += d));
  child.stderr.on('data', (d) => (e += d));
  child.on('close', (code) => resolve({ code, out: o, err: e }));
});
writeFileSync(join(out, 'stream.jsonl'), answer.out);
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
const result = {
  branch,
  model,
  effort,
  commit: started.commit,
  recorded: { effort: started.effort, verdict: recorded?.verdict, kept: recorded?.kept, cost: recorded?.cost, ms: recorded?.ms },
  ms: Date.now() - t0,
  cost: last?.total_cost_usd ?? null,
  usage: last?.modelUsage ?? null,
  turns: last?.num_turns ?? null,
  exit: answer.code,
  findings: parsed?.findings ?? null,
  summary: parsed?.summary ?? null,
  ran: parsed?.ran ?? null,
  error: parsed ? null : String(last?.result ?? answer.err).slice(-1500),
};
writeFileSync(join(out, 'result.json'), JSON.stringify(result, null, 1));
rmSync(copy, { recursive: true, force: true });
console.log(branch, model, effort, 'findings', parsed?.findings?.length ?? 'none', 'cost', result.cost, 'min', (result.ms / 6e4).toFixed(1), '| recorded', recorded?.verdict, recorded?.kept);
