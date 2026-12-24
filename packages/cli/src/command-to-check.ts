// `symbiote to-check` (V120): a change broken on purpose under its tests, and what none of them
// noticed. `symbiote view` runs it too, a process of its own that tells it each step.
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { defaultCacheDir, openRepo, resolveRevisions, SymbioteError } from '@symbiote/core';
import { parse, UsageError } from './command-args.js';
import type { CliContext } from './command-context.js';
import { pidLock } from './pid-lock.js';
import { findSandbox } from './to-check-sandbox.js';
import { toCheckStore } from './to-check-store.js';
import { toCheckText } from './to-check-text.js';
import { toCheck, type ToCheckProgress } from './to-check.js';

const TO_CHECK_HELP = `Usage: symbiote to-check <base> [head] [options]

Breaks each changed line of code on purpose, one small slip at a time, in a copy of the
project, and runs its tests. What none of them notices is what to look at yourself. Compares
head (default: HEAD) against the merge-base of base and head, like \`symbiote diff\`.

The project needs Vitest (3 or later); its Playwright tests run too, if it has any. Broken
code runs in a sandbox, bubblewrap on Linux: no network, and only the copy to write in. Your
checkout stays as it is. One check runs at a time on a machine; Ctrl+C stops it.

Options:
  --json               Print the result as JSON
  --no-browser         Leave the browser tests out: minutes less, and more to look at
  --no-sandbox         Run the broken code without a sandbox. It may then delete, send or
                       stop what your user can
  --no-merge-base      Compare against base directly
  -h, --help           Show this help
`;

/** What a step is called while it runs. */
const STEPS: Record<ToCheckProgress['step'], string> = {
  copy: 'Copying the project',
  types: 'Checking the types',
  unit: 'Running the unit tests',
  breaks: 'Breaking the code',
  browser: 'Building it, and running the browser tests',
  'browser-breaks': 'Breaking what is left, under the browser tests',
  'old-code': 'Running the new tests on the old code',
};

/** How long between two lines of one step. */
const SAY_MS = 20_000;

/** `symbiote to-check <base> [head]`; its exit code: 0 whatever it finds. */
export async function toCheckCommand(argv: string[], ctx: CliContext): Promise<number> {
  const { values, positionals } = parse(
    {
      args: argv,
      allowPositionals: true,
      options: {
        json: { type: 'boolean', default: false },
        'no-browser': { type: 'boolean', default: false },
        'no-sandbox': { type: 'boolean', default: false },
        'no-merge-base': { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    },
    TO_CHECK_HELP,
  );
  if (values.help) {
    ctx.stdout(TO_CHECK_HELP);
    return 0;
  }
  const [baseRef, headRef = 'HEAD', ...extra] = positionals;
  if (!baseRef || extra.length > 0)
    throw new UsageError('one or two revisions to compare', TO_CHECK_HELP);
  const repo = await openRepo(ctx.cwd);
  const mergeBase = !values['no-merge-base'];
  const revisions = await resolveRevisions(repo, baseRef, headRef, { mergeBase });
  const [base, head] = [revisions.from, revisions.head.sha];
  const sandbox = values['no-sandbox'] ? null : await findSandbox(ctx.env);
  if (sandbox && 'why' in sandbox)
    throw new SymbioteError(`${sandbox.why} With --no-sandbox it runs without one.`);

  const cacheDir = defaultCacheDir(ctx.env);
  const stop = new AbortController();
  const { signal } = stop;
  void ctx.waitForExit().then(() => stop.abort());
  let free: (() => Promise<void>) | null = null;
  try {
    free = await alone(join(cacheDir, 'to-check.lock'), signal, () => {
      ctx.onCheck?.('waiting');
      ctx.stderr('Another check runs on this machine: waiting for it to end…\n');
    });
    const result = await toCheck({
      repo,
      base,
      head,
      folder: join(cacheDir, 'to-check', repo.id),
      env: ctx.env,
      ...(sandbox ?? {}),
      ...(values['no-browser'] ? { browser: false } : {}),
      signal,
      onProgress: sayer(ctx),
    });
    await toCheckStore(join(cacheDir, 'state', repo.id)).write(base, head, {
      state: 'done',
      result,
    });
    const { lines, places, ms } = result;
    ctx.log?.log.info({ base, head, ms, lines, places: places.length }, 'change checked');
    ctx.stdout(values.json ? `${JSON.stringify(result)}\n` : toCheckText(result));
    return 0;
  } catch (error) {
    if (!signal.aborted) throw error;
    ctx.stderr('Stopped.\n');
    return 130;
  } finally {
    await free?.();
  }
}

/** The machine's one check: its lock, once no other process holds it. */
async function alone(
  file: string,
  signal: AbortSignal,
  onWait: () => void,
): Promise<() => Promise<void>> {
  const lock = pidLock(file, { staleMs: 120_000 });
  for (let waited = false; ; waited = true) {
    const free = await lock.take();
    if (free) return free;
    if (!waited) onWait();
    await sleep(1_000, undefined, { signal });
  }
}

/** Tells `symbiote view` each step, and the terminal: a line a step, and now and then how far. */
function sayer(ctx: CliContext): (progress: ToCheckProgress) => void {
  let last: ToCheckProgress['step'] | undefined;
  let said = 0;
  return (progress) => {
    ctx.onCheck?.(progress);
    const { step, count } = progress;
    if (step === last && (!count || Date.now() - said < SAY_MS)) return;
    const far = step === last && count ? ` ${count.done} of ${count.of}` : '…';
    ctx.stderr(`${STEPS[step]}${far}\n`);
    last = step;
    said = Date.now();
  };
}
