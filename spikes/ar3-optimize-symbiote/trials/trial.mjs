// AR3 trial 1: replay a merged workspace's brief from its starting commit, as a `claude -p` run in a
// fresh clone under /tmp, with one of three setups (arms). Usage:
//   node trial.mjs <case id> <arm: A0|A1|A2> <rep> [--dry]
// A0: today's setup (Opus at xhigh, the workspace's own start prompt, one conversation).
// A1: the same at high effort.
// A2: A0 plus two subagents (an explorer on Sonnet, a checker on Haiku that returns only failures)
//     and the instruction to run only the touched tests while working, the whole check once at the end.
// The run gets the start prompt Symbiote gave the original workspace (from its transcript), its
// paths moved to the clone. Writes <dir>/run.json and <dir>/stream.jsonl; the clone has no remote.
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, createWriteStream, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [caseId, arm, rep, ...flags] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(join(here, 'cases.json'), 'utf8'));
const c = cases[caseId];
if (!c || !['A0', 'A1', 'A2'].includes(arm)) throw new Error('usage: trial.mjs <case> <A0|A1|A2> <rep>');
const SOURCE = '/home/anton/projects/Symbiote';
const dir = join(process.env.AR3_TRIALS ?? '/home/anton/ar3-trials', `${caseId}-${arm}-${rep}`);
const repo = join(dir, 'repo');
mkdirSync(dir, { recursive: true });

const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });

// The start prompt Symbiote gave the original workspace: its first prompt, from its transcript.
function startPrompt() {
  const tdir = join(homedir(), '.claude', 'projects', c.worktree.replace(/[^A-Za-z0-9]/g, '-'));
  for (const f of readdirSync(tdir).filter((x) => x.endsWith('.jsonl')).sort()) {
    for (const line of readFileSync(join(tdir, f), 'utf8').split('\n')) {
      if (!line.includes('You are starting a new')) continue;
      const o = JSON.parse(line);
      if (o.type !== 'user' || o.isMeta) continue;
      const cnt = o.message.content;
      const t = typeof cnt === 'string' ? cnt : cnt.map((x) => x.text ?? '').join('');
      if (t.startsWith('You are starting a new')) return t;
    }
  }
  throw new Error('no start prompt in ' + tdir);
}
let prompt = startPrompt().split(c.worktree).join(repo);
// Its last paragraph names the record and reviews in the person's checkout: not for a replay.
prompt = prompt.replace(/\n\nThis (\w+)'s record: [\s\S]*$/, '\n\nThis is a replay in a scratch clone: Symbiote keeps no record of it and no one reviews it in Symbiote. The clone has no remote: commit, do not push. Never edit anything outside this folder.\n');
if (!prompt.includes('This is a replay')) throw new Error("the start prompt's last paragraph was not found");

const AGENTS = {
  explorer: {
    description:
      'Reads and searches the repository to answer one question about it: where something is, how a part works, what calls what, which tests cover it. Use it instead of reading many files yourself; it answers briefly with file:line references.',
    prompt:
      'You explore a code repository to answer one question for another agent, who will change the code. Read only: never edit a file, never commit, never run builds or tests. Find the code that matters and read it. Answer in at most 300 words: the answer to the question, what is where (path:line), how it works and what calls it. Quote at most a few short lines of code; give paths and line numbers instead of whole files.',
    tools: ['Read', 'Grep', 'Glob', 'Bash'],
    model: 'sonnet',
  },
  checker: {
    description:
      "Runs the test or check commands you give it, from the repository's root, and reports only what failed. Use it for every test or check run.",
    prompt:
      "You run checks for another agent and report only what failed. Run exactly the commands you are given, from the repository's root, in order, each to its end (long runs: give them up to 20 minutes). Do not edit files and do not fix anything. Report, for each command: passed or failed, and its time. For a failure: the failing tests' names and, for each, the first lines of its error (at most 15 lines a test, at most 60 lines in all). Nothing else.",
    tools: ['Bash', 'Read'],
    model: 'haiku',
  },
};
const A2_WORDS =
  'This session has two subagents (the Agent tool). `explorer`, on a cheaper model, reads and searches the code and answers a question: use it for reading you have not done yet (where something is, how a part works, what calls what) instead of reading many files yourself; read yourself only the lines you will change. `checker`, on a small model, runs commands and returns only what failed: use it for every test or check run. While you work, run only the tests your change touches; where the project’s instructions ask for the whole check before you finish, run it once, at the end, through the checker.';

const effort = arm === 'A1' ? 'high' : 'xhigh';
const args = ['-p', '--output-format', 'stream-json', '--verbose', '--model', 'opus', '--effort', effort, '--permission-mode', 'auto', '--strict-mcp-config', '--max-budget-usd', String(c.budget ?? 45)];
if (arm === 'A2') args.push('--agents', JSON.stringify(AGENTS), '--append-system-prompt', A2_WORDS);
writeFileSync(join(dir, 'prompt.txt'), prompt);
writeFileSync(join(dir, 'args.json'), JSON.stringify(args, null, 1));
if (flags.includes('--dry')) {
  console.log(prompt.slice(0, 400), '…', prompt.slice(-500));
  process.exit(0);
}

// The clone: the original's base, the original's branch name, no remote.
if (!existsSync(repo)) {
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
  const t0 = Date.now();
  sh('pnpm', ['install', '--frozen-lockfile', '--offline'], { cwd: repo });
  console.log('installed in', Date.now() - t0, 'ms');
}

const env = { ...process.env, SYMBIOTE_CACHE_DIR: join(dir, 'cache') };
delete env.WAYLAND_DISPLAY; // Playwright hangs on it here (the memory "Headless GPU hang in e2e")
const started = new Date().toISOString();
const out = createWriteStream(join(dir, 'stream.jsonl'));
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
let stderr = '';
child.stderr.on('data', (d) => (stderr += d));
child.on('close', (code) => {
  out.end();
  const ended = new Date().toISOString();
  const head = sh('git', ['-C', repo, 'rev-parse', 'HEAD']).trim();
  const run = {
    case: caseId,
    arm,
    rep,
    effort,
    started,
    ended,
    wallMs: Date.parse(ended) - Date.parse(started),
    exit: code,
    head,
    commits: +sh('git', ['-C', repo, 'rev-list', '--count', `${c.base}..HEAD`]).trim(),
    uncommitted: sh('git', ['-C', repo, 'status', '--porcelain']).split('\n').filter(Boolean).length,
    shortstat: sh('git', ['-C', repo, 'diff', '--shortstat', `${c.base}..HEAD`]).trim(),
    result: result && { cost: result.total_cost_usd, ms: result.duration_ms, apiMs: result.duration_api_ms, turns: result.num_turns, isError: result.is_error, subtype: result.subtype, session: result.session_id, usage: result.usage, modelUsage: result.modelUsage, text: String(result.result ?? '').slice(0, 4000) },
    stderr: stderr.slice(-2000),
  };
  writeFileSync(join(dir, 'run.json'), JSON.stringify(run, null, 1));
  console.log(caseId, arm, rep, 'exit', code, 'cost', run.result?.cost, 'wall min', (run.wallMs / 6e4).toFixed(1), run.shortstat);
});
