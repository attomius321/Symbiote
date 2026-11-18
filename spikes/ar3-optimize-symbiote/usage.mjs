// AR3: the Claude subscription's usage windows, read as Symbiote reads them (main's built
// usage.js; no copy kept). Prints each window's percent and reset. Exit 2 at or over the limit.
// Usage: node usage.mjs [limit percent, default 80]
import { homedir } from 'node:os';
import { access } from 'node:fs/promises';
const { readClaudeUsage } = await import(process.env.SYMBIOTE_DIST ?? '/home/anton/projects/Symbiote/packages/cli/dist/usage.js');
const limit = Number(process.argv[2] ?? 80);
const read = await readClaudeUsage({ installed: async () => true, env: process.env, home: homedir() });
if (!read.subscription) {
  console.log('no read:', read.failed ?? 'nothing');
  process.exit(1);
}
let over = false;
for (const w of read.subscription.windows) {
  console.log(`${w.minutes} min${w.scope ? ` (${w.scope})` : ""}: ${w.usedPercent}% (resets ${w.resetsAt ?? "?"})`);
  if (w.usedPercent >= limit) over = true;
}
process.exit(over ? 2 : 0);
