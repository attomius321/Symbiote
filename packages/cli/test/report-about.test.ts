import { describe, expect, it } from 'vitest';
import { reportAbout } from '../src/report-about.js';

// What the Overview says of a report under its workspace's name (V119, decision 1268): its first
// words of prose, never its heading, a table or a block of code.
describe('reportAbout (V119)', () => {
  it('is the first paragraph after the headings, on one line', () => {
    expect(
      reportAbout(
        '# Save a cart\n\n## Goal\n\nOne saved cart an account,\nits lines as JSON.\n\nMore.',
      ),
    ).toBe('One saved cart an account, its lines as JSON.');
  });

  it('keeps code and bold as written: the page draws them', () => {
    expect(reportAbout('`PUT /carts` saves it, **once**.')).toBe(
      '`PUT /carts` saves it, **once**.',
    );
  });

  it("takes a line in bold alone, a rule, a table and a block of code for no paragraph's words", () => {
    const text = [
      '**Plan**',
      '',
      '---',
      '',
      '| File | Change |',
      '|---|---|',
      '| a.ts | b |',
      '',
      '```ts',
      'const a = 1;',
      '```',
      '',
      'Keep it in one file.',
    ].join('\n');
    expect(reportAbout(text)).toBe('Keep it in one file.');
  });

  it("says a list's items as sentences, and ends each", () => {
    expect(
      reportAbout('# Plan\n\n1. Store the sessions\n2. Add an endpoint.\n   In `api.ts`.'),
    ).toBe('Store the sessions. Add an endpoint. In `api.ts`.');
  });

  it('goes on into the list a paragraph ends on a colon for', () => {
    expect(
      reportAbout('What I did:\n\n- a code takes a percentage off\n- an unknown code is refused'),
    ).toBe('What I did: a code takes a percentage off; an unknown code is refused.');
  });

  it('is cut at a word, with an ellipsis', () => {
    const cut = reportAbout('word '.repeat(200)) ?? '';
    expect(cut.length).toBeLessThanOrEqual(401);
    expect(cut).toMatch(/word…$/);
  });

  it('is none for a report without prose', () => {
    expect(reportAbout('# Only a heading')).toBeUndefined();
    expect(reportAbout('')).toBeUndefined();
    expect(reportAbout('```\ncode\n```')).toBeUndefined();
  });
});
