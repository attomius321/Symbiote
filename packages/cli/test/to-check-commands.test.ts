import { describe, expect, it } from 'vitest';
import { projectCommands } from '../src/to-check-project.js';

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
