import { describe, expect, it } from 'vitest';
import { fromFirstError, lastLines, projectCommands } from '../src/to-check-project.js';

describe('projectCommands (V120)', () => {
  const of = (scripts: Record<string, string>) =>
    projectCommands({
      files: ['package.json', 'pnpm-lock.yaml'],
      read: () => JSON.stringify({ scripts }),
    });
  it('has the project’s own type check by the names in use, and its build', async () => {
    for (const name of [
      'typecheck',
      'type-check',
      'check-types',
      'test:types',
      'lint:types',
      'tsc',
    ])
      expect(await of({ [name]: 'tsc --noEmit' })).toEqual({ types: `pnpm run ${name}` });
    expect(await of({ build: 'vite build', test: 'vitest' })).toEqual({ build: 'pnpm run build' });
  });
  it('has none of a watcher', async () => {
    expect(await of({ 'typecheck:watch': 'tsc -w' })).toEqual({});
  });
});

describe('lastLines', () => {
  it('is the end of what a command wrote, as plain text', () => {
    const lines = Array.from({ length: 100 }, (_, i) => `line ${i}`);
    expect(lastLines(`${lines.join('\n')}\n\n`).split('\n')).toEqual(lines.slice(-60));
    const coloured =
      '\x1b[31m✘ \x1b[41;31m[\x1b[41;97mERROR\x1b[41;31m]\x1b[0m \x1b[1mCould not resolve\x1b[0m\r\n';
    expect(lastLines(coloured)).toBe('✘ [ERROR] Could not resolve');
    const link = '\x1b]8;;https://a.test\x07here\x1b]8;;\x07';
    expect(lastLines(link)).toBe('here');
    // A line that a program wrote over and over is what it said last.
    expect(lastLines('10 %\r50 %\r100 %\ndone')).toBe('100 %\ndone');
  });
});

describe('fromFirstError', () => {
  it('is what a type check found from its first error on', () => {
    const more = Array.from({ length: 80 }, (_, i) => `a.ts(${i},1): error TS2304: No name.`);
    const said = ['> tsc', '', '\x1b[31mb.ts(1,2)\x1b[0m: error TS2322: Not a string.', ...more];
    expect(fromFirstError(said.join('\n')).split('\n')).toEqual([
      'b.ts(1,2): error TS2322: Not a string.',
      ...more.slice(0, 59),
    ]);
    // Another program's: the end, where most say what went wrong.
    expect(fromFirstError('checking\nError: no\n')).toBe('checking\nError: no');
  });
});
