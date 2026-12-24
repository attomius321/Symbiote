import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { readReport } from '../src/to-check-report.js';

describe('readReport (V120)', () => {
  it('says of each test how it ended, and where one failed', () => {
    const copy = tempDir();
    const at = (line: number) => ({ file: join(copy, 'app/e2e/cart.spec.ts'), line, column: 5 });
    const run = (more: object) => ({
      ...{ parallelIndex: 1, startTime: '2026-12-23T10:00:00.000Z', duration: 900 },
      ...more,
    });
    const spec = (title: string, line: number, status: string, result: object) => ({
      ...{ title, line, column: 1 },
      tests: [{ projectName: 'chromium', status, results: [run(result)] }],
    });
    const file = join(copy, 'report.json');
    const report = {
      config: { rootDir: join(copy, 'app/e2e') },
      suites: [
        {
          title: 'cart.spec.ts',
          file: 'cart.spec.ts',
          specs: [
            spec('opens', 3, 'expected', { errors: [] }),
            // What timed out says so first, without a place.
            spec('closes', 9, 'unexpected', {
              errors: [
                {
                  message:
                    'Test timeout of 30000ms exceeded.\n\n   9 | test(…\n> 10 |   await x;\n    at /tmp/a.ts:10',
                },
                { location: at(12) },
              ],
            }),
            spec('stops', 20, 'unexpected', {
              errors: [{ message: '\x1b[31mThe worker is gone.\x1b[39m' }],
            }),
            spec('prints', 40, 'unexpected', {
              errors: [
                {
                  message:
                    "Error: Chromium distribution 'chrome' is not found at /opt/chrome\nRun…",
                },
              ],
            }),
            spec('sees', 30, 'unexpected', {
              errors: [
                {
                  message: "Error: browserType.launch: Executable doesn't exist at /b/chrome\nRun…",
                },
              ],
            }),
          ],
        },
      ],
    };
    writeFileSync(file, JSON.stringify(report));
    const { tests = [] } = readReport(file, copy) ?? {};
    expect(tests.map(({ name, path, line, state, at }) => [name, path, line, state, at])).toEqual([
      ['opens', 'app/e2e/cart.spec.ts', 3, 'passed', undefined],
      ['closes', 'app/e2e/cart.spec.ts', 9, 'failed', 'app/e2e/cart.spec.ts:12'],
      ['stops', 'app/e2e/cart.spec.ts', 20, 'failed', undefined],
      // No fault of the project's: its browser is not on this machine.
      ['prints', 'app/e2e/cart.spec.ts', 40, 'skipped', undefined],
      ['sees', 'app/e2e/cart.spec.ts', 30, 'skipped', undefined],
    ]);
    expect(tests.filter((t) => t.lacking).map((t) => t.name)).toEqual(['prints', 'sees']);
    expect(tests.map((t) => t.said)).toEqual([
      ...[undefined, 'Test timeout of 30000ms exceeded.', 'The worker is gone.'],
      ...[undefined, undefined],
    ]);
  });
});
