// AR3 trial 1, case B4: the plan's OK, then the build in the same conversation (today) or in a
// fresh one given only the written plan. One plan run, then both builds from it. Usage:
//   node handoff.mjs <case> plan              the plan session (clone 1), stops at the plan
//   node handoff.mjs <case> resume            the build: the plan session resumed (a fork) with the OK
//   node handoff.mjs <case> fresh             the build: a new session (clone 2) with the plan and the OK
// Opus at the original's effort; the person's OK is the original's answer to its plan.
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, createWriteStream, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const [caseId, step] = process.argv.slice(2);
const c = JSON.parse(readFileSync(join(here, 'cases.json'), 'utf8'))[caseId];
const SOURCE = '/home/anton/projects/Symbiote';
const root = join(process.env.AR3_TRIALS ?? '/home/anton/ar3-trials', caseId);
const planRepo = join(root, 'plan', 'repo');
const freshRepo = join(root, 'fresh', 'repo');
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });

function firstPrompts() {
  const tdir = join(homedir(), '.claude', 'projects', c.worktree.replace(/[^A-Za-z0-9]/g, '-'));
  const out = [];
  for (const f of readdirSync(tdir).filter((x) => x.endsWith('.jsonl')).sort())
    for (const line of readFileSync(join(tdir, f), 'utf8').split('\n')) {
      if (!line) continue;
      const o = JSON.parse(line);
      if (o.type !== 'user' || o.isMeta) continue;
      const cnt = o.message.content;
      if (Array.isArray(cnt) && cnt.some((x) => x.type === 'tool_result')) continue;
      out.push(typeof cnt === 'string' ? cnt : cnt.map((x) => x.text ?? '').join(''));
    }
  return out;
}
const prompts = firstPrompts();
let start = prompts.find((t) => t.startsWith('You are starting a new'));
start = start.split(c.worktree).join(planRepo).replace(/\n\nThis (\w+)'s record: [\s\S]*$/, '\n\nThis is a replay in a scratch clone: Symbiote keeps no record of it and no one reviews it in Symbiote. The clone has no remote: commit, do not push. Never edit anything outside this folder.\n');
const PLAN_FIRST = "First write a plan: what you will change and how you will check it, then stop and wait for the person's OK before changing anything.";
if (!start.includes(PLAN_FIRST)) throw new Error('not a plan-first start prompt');
const answer = c.answer;

function clone(repo) {
  if (existsSync(repo)) return;
  sh('git', ['clone', '-q', SOURCE, repo]);
  sh('git', ['-C', repo, 'checkout', '-q', '-b', c.branch, c.base]);
  sh('git', ['-C', repo, 'remote', 'remove', 'origin']);
  // Only the base's history: the person's later `main` holds the original's own fix.
  for (const ref of sh('git', ['-C', repo, 'for-each-ref', '--format=%(refname)']).split('\n').filter(Boolean))
    if (ref !== `refs/heads/${c.branch}`) sh('git', ['-C', repo, 'update-ref', '-d', ref]);
  sh('git', ['-C', repo, 'reflog', 'expire', '--expire=now', '--all']);
  sh('git', ['-C', repo, 'gc', '--prune=now', '-q']);
  sh('git', ['-C', repo, 'config', 'user.name', 'AR3 trial']);
  sh('git', ['-C', repo, 'config', 'user.email', 'ar3-trial@example.invalid']);
  sh('pnpm', ['install', '--frozen-lockfile', '--offline'], { cwd: repo });
}

function run(dir, repo, prompt, extra) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'prompt.txt'), prompt);
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--model', 'opus', '--effort', c.effort, '--permission-mode', 'auto', '--strict-mcp-config', '--max-budget-usd', String(c.budget ?? 40), ...extra];
  const env = { ...process.env, SYMBIOTE_CACHE_DIR: join(dir, 'cache') };
  delete env.WAYLAND_DISPLAY;
  const started = new Date().toISOString();
  const out = createWriteStream(join(dir, 'stream.jsonl'));
  return new Promise((resolve) => {
    const child = spawn('claude', args, { cwd: repo, env, stdio: ['pipe', 'pipe', 'pipe'] });
    child.stdin.end(prompt);
    let result = null;
    let buf = '';
    child.stdout.on('data', (d) => {
      out.write(d);
      buf += d;
      const parts = buf.split('\n');
      buf = parts.pop();
      for (const p of parts) {
        try {
          const o = JSON.parse(p);
          if (o.type === 'result') result = o;
        } catch {}
      }
    });
    child.on('close', (code) => {
      out.end();
      const ended = new Date().toISOString();
      const head = sh('git', ['-C', repo, 'rev-parse', 'HEAD']).trim();
      const r = {
        case: caseId, step, effort: c.effort, started, ended, wallMs: Date.parse(ended) - Date.parse(started), exit: code, head,
        commits: +sh('git', ['-C', repo, 'rev-list', '--count', `${c.base}..HEAD`]).trim(),
        shortstat: sh('git', ['-C', repo, 'diff', '--shortstat', `${c.base}..HEAD`]).trim(),
        result: result && { cost: result.total_cost_usd, ms: result.duration_ms, apiMs: result.duration_api_ms, turns: result.num_turns, isError: result.is_error, session: result.session_id, modelUsage: result.modelUsage, text: String(result.result ?? '') },
      };
      writeFileSync(join(dir, 'run.json'), JSON.stringify(r, null, 1));
      console.log(caseId, step, 'exit', code, 'cost', r.result?.cost, 'wall min', (r.wallMs / 6e4).toFixed(1), r.shortstat);
      resolve(r);
    });
  });
}

if (step === 'plan') {
  clone(planRepo);
  const id = randomUUID();
  writeFileSync(join(root, 'plan-session.txt'), id);
  await run(join(root, 'plan'), planRepo, start, ['--session-id', id]);
} else if (step === 'resume') {
  const id = readFileSync(join(root, 'plan-session.txt'), 'utf8').trim();
  // A fork of the plan's session, so the plan's own record stays as it was.
  await run(join(root, 'resume'), planRepo, answer, ['--resume', id, '--fork-session']);
} else if (step === 'fresh') {
  clone(freshRepo);
  const plan = JSON.parse(readFileSync(join(root, 'plan', 'run.json'), 'utf8')).result.text;
  const fresh = start
    .split(planRepo)
    .join(freshRepo)
    .replace(PLAN_FIRST, `In an earlier session you read the code and wrote this plan, and the person answered it. Build it now, as planned; this session starts fresh, so read what you need.\n\nThe plan:\n\n${plan.trim()}\n\nThe person's answer: ${answer}`);
  await run(join(root, 'fresh'), freshRepo, fresh, []);
} else throw new Error('step: plan | resume | fresh');
