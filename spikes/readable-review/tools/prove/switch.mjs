// The same switch in a program that a test starts.
import { appendFileSync } from 'node:fs';
const on = Number(process.env.BREAK ?? 0),
  log = process.env.BREAK_HITS,
  seen = new Set();
if (process.env.BREAK_FILE)
  globalThis.__m = (id) => {
    if (log && !seen.has(id)) {
      seen.add(id);
      try {
        appendFileSync(
          `${log}/${process.env.BREAK_FILE}.txt`,
          `${id}\t${process.env.BREAK_TEST ?? ''}\n`,
        );
      } catch {}
    }
    return id === on;
  };
