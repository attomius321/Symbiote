// Runs before each test file: which break is on, and a note of which test reaches which break.
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, expect, inject } from 'vitest';
const file = (expect.getState().testPath ?? 'none')
  .replace(/^.*\/packages\//, 'packages/')
  .replaceAll('/', '~');
const on = Number(inject('break') ?? 0),
  log = process.env.BREAK_HITS,
  seen = new Set();
let test = '';
globalThis.__m = (id) => {
  if (log) {
    const k = `${id}\t${test}`;
    if (!seen.has(k)) {
      seen.add(k);
      try {
        appendFileSync(`${log}/${file}.txt`, `${k}\n`);
      } catch {}
    }
  }
  return id === on;
};
if (log) {
  beforeEach((c) => {
    test = `${c.task.id}\t${c.task.fullTestName}`;
    process.env.BREAK_TEST = test;
  });
  afterEach(() => {
    test = '';
    process.env.BREAK_TEST = '';
  });
}
process.env.BREAK_FILE = file;
process.env.BREAK = String(on);
process.env.NODE_OPTIONS = `--import=${pathToFileURL(new URL('./switch.mjs', import.meta.url).pathname).href}`;
