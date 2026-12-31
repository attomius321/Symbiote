// HV3: one real running review, as Hive runs it, of any project: in `<folder>`, a checkout of it with
// all that its commands need installed, through a layer that is thrown away, at `<tip>`; `claude -p` in
// Claude Code's sandbox, then Symbiote's rerun of each test under bubblewrap. Prints the review
// (verdict; the findings proven, not proven and dropped; time, cost) as JSON; `<folder>` is left as it was.
// Usage: node scripts/hive/reviewer-probe.mjs <folder> <base> <tip> <brief file>
//          [--model opus] [--effort high] [--out <review.json>]
// Build first: pnpm build. Runs a real Claude Code on your subscription.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { findClaude } from '../../packages/cli/dist/claude-code.js';
import { findReviewFolders } from '../../packages/cli/dist/hive-folder.js';
import {
  reviewPrompt,
  REVIEWER_EFFORT,
  REVIEWER_MODEL,
  startReview,
} from '../../packages/cli/dist/hive-review.js';
import { DEFAULT_PROMPTS } from '../../packages/cli/dist/prompt-text.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    model: { type: 'string', default: REVIEWER_MODEL },
    effort: { type: 'string', default: REVIEWER_EFFORT },
    out: { type: 'string' },
  },
});
const [folderArg, base, tip, briefFile] = positionals;
if (!folderArg || !base || !tip || !briefFile) {
  throw new Error('usage: node scripts/hive/reviewer-probe.mjs <folder> <base> <tip> <brief file>');
}
const workspace = resolve(folderArg);
const git = (...args) => execFileSync('git', args, { cwd: workspace, encoding: 'utf8' });
const at = git('rev-parse', tip).trim();
const from = git('rev-parse', base).trim();
const kept = mkdtempSync(join(tmpdir(), 'symbiote-reviewer-probe-'));
const prompt = reviewPrompt({
  brief: readFileSync(briefFile, 'utf8'),
  branch: tip,
  base: from,
  tip: at,
  diff: git('diff', from, at),
  check: null,
});
const started = Date.now();
const run = startReview(
  {
    repo: workspace,
    workspace,
    tip: at,
    round: 1,
    folder: join(kept, 'folder'),
    log: join(kept, 'reviewer.jsonl'),
    prompt,
    instructions: DEFAULT_PROMPTS['hive.reviewer'],
    model: values.model,
    effort: values.effort,
  },
  {
    claude: await findClaude(process.env),
    folders: await findReviewFolders(process.env),
    onPid: (pid) =>
      process.stderr.write(`[${Math.round((Date.now() - started) / 1000)} s] pid ${pid}\n`),
  },
);
process.on('SIGINT', () => run.stop());
const outcome = await run.done;
const review = outcome?.review ?? null;
if (values.out) writeFileSync(values.out, `${JSON.stringify(review, null, 2)}\n`);
console.log(
  JSON.stringify(
    review && {
      verdict: review.verdict,
      proven: review.findings.filter((f) => f.kept).map((f) => f.defect),
      notProven: review.findings.filter((f) => f.unproven).map((f) => `${f.defect}: ${f.why}`),
      dropped: review.findings
        .filter((f) => !f.kept && !f.unproven)
        .map((f) => `${f.defect}: ${f.why}`),
      seconds: Math.round(review.ms / 1000),
      cost: review.cost,
      error: review.error,
      stream: join(kept, 'reviewer.jsonl'),
    },
    null,
    2,
  ),
);
