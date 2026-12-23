import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { readReviewConfig, toCheckSettingService } from '../src/to-check-setting.js';

function folder(config?: string): { root: string; text: () => string } {
  const root = tempDir();
  const file = join(root, 'symbiote', 'config.json');
  mkdirSync(join(root, 'symbiote'), { recursive: true });
  if (config !== undefined) writeFileSync(file, config);
  return { root, text: () => readFileSync(file, 'utf8') };
}

describe('the checks’ switches (V120d)', () => {
  it('are on unless the project says no', () => {
    const on = { check: true, agentFirst: true, skip: [] };
    expect(readReviewConfig(folder().root)).toEqual(on);
    expect(readReviewConfig(folder('{ "merge": { "push": true } }').root)).toEqual(on);
    expect(readReviewConfig(folder('not JSON').root)).toEqual(on);
    expect(readReviewConfig(folder('{ "review": { "check": false } }').root)).toEqual({
      ...on,
      check: false,
    });
  });

  it('leave out what the project says, as .symbioteignore’s patterns', () => {
    const skip = (value: string) =>
      readReviewConfig(folder(`{ "review": { "skip": ${value} } }`).root).skip;
    expect(skip('["spikes/**", "scripts/"]')).toEqual(['spikes/**', 'scripts/']);
    // Anything else says nothing.
    expect(skip('"spikes"')).toEqual([]);
    expect(skip('[1, "a", null]')).toEqual(['a']);
  });

  it('write an off, and take it out again', async () => {
    const { root, text } = folder('{\n  "merge": { "push": true }\n}\n');
    const service = toCheckSettingService(root, () => Promise.resolve(null));
    expect(await service.set({ agentFirst: false })).toEqual({ check: true, agentFirst: false });
    expect(JSON.parse(text())).toEqual({ merge: { push: true }, review: { agentFirst: false } });
    expect(await service.set({ agentFirst: true })).toEqual({ check: true, agentFirst: true });
    expect(JSON.parse(text())).toEqual({ merge: { push: true } });
  });

  it('say what this machine lacks', async () => {
    const service = toCheckSettingService(folder().root, () => Promise.resolve('No sandbox.'));
    expect(await service.read()).toEqual({ check: true, agentFirst: true, why: 'No sandbox.' });
  });
});
