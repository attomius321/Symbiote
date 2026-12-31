import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StageTrack, HIVE_STAGES, NORMAL_STAGES } from '../src/ui/StageTrack.js';
import { StatusLabel } from '../src/ui/StatusLabel.js';
import { StepList } from '../src/ui/StepList.js';

// V88 (decisions 817, 818), drawn as V119's decision 1257 says: a sign and a word, a mark a step.
describe('StatusLabel (V88)', () => {
  it('is a sign and a word: never colour alone', () => {
    const html = renderToStaticMarkup(
      createElement(StatusLabel, { tone: 'run', children: 'Checking 2/4' }),
    );
    expect(html).toMatch(/^<span class="status-label" data-tone="run"><svg class="icon[^"]*"/);
    expect(html).toContain('<span class="status-word">Checking 2/4</span>');
  });

  it('has an icon of its own for each tone, or the one given', () => {
    const icons = (['run', 'ok', 'error', 'info', 'idle', 'you', 'hive', 'warning'] as const).map(
      (tone) =>
        renderToStaticMarkup(createElement(StatusLabel, { tone, children: 'x' })).replace(
          /^.*?<svg/,
          '<svg',
        ),
    );
    expect(new Set(icons).size).toBe(icons.length);
    const given = renderToStaticMarkup(
      createElement(StatusLabel, {
        tone: 'ok',
        icon: createElement('i'),
        className: 'history-outcome',
        children: 'Merged',
      }),
    );
    expect(given).toBe(
      '<span class="status-label history-outcome" data-tone="ok"><i></i><span class="status-word">Merged</span></span>',
    );
  });
});

describe('StageTrack (V88)', () => {
  it("names Hive's four steps and normal mode's five", () => {
    expect(HIVE_STAGES).toEqual(['Write', 'Check', 'Review', 'Land']);
    expect(NORMAL_STAGES).toEqual(['Plan', 'Your OK', 'Build', 'Review', 'Merge']);
  });

  it('draws a mark a step, those before now done, and says it in words', () => {
    const html = renderToStaticMarkup(
      createElement(StageTrack, { steps: HIVE_STAGES, at: 1, state: 'now' }),
    );
    expect(html.match(/<span class="stage-step (\w+)" aria-hidden="true"/g)).toEqual(
      ['done', 'now', 'todo', 'todo'].map(
        (mark) => `<span class="stage-step ${mark}" aria-hidden="true"`,
      ),
    );
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Write done, Check now, Review and Land to come"');
  });

  it('marks the step that failed, and all done once landed', () => {
    const bad = renderToStaticMarkup(
      createElement(StageTrack, { steps: HIVE_STAGES, at: 1, state: 'bad' }),
    );
    expect(bad).toContain('class="stage-step bad"');
    expect(bad).toContain('Check failed');
    const landed = renderToStaticMarkup(
      createElement(StageTrack, { steps: NORMAL_STAGES, at: 5, state: 'now' }),
    );
    expect(landed.match(/class="stage-step done"/g)).toHaveLength(5);
    expect(landed).toContain('aria-label="Plan, Your OK, Build, Review and Merge done"');
  });

  // V89 (decision 826): the person's step, in the accent.
  it("marks the person's step: waiting for them", () => {
    const html = renderToStaticMarkup(
      createElement(StageTrack, { steps: NORMAL_STAGES, at: 1, state: 'you' }),
    );
    expect(html).toContain('class="stage-step you"');
    expect(html).toContain(
      'aria-label="Plan done, Your OK waits for you, Build, Review and Merge to come"',
    );
  });
});

describe('StepList (V119)', () => {
  it('says each step with its sign, its state in words, and what ends its line', () => {
    const html = renderToStaticMarkup(
      createElement(StepList, {
        label: 'Its steps',
        steps: [
          { name: 'Write', state: 'done', end: '12:34' },
          { name: 'Check', state: 'now', end: '4:18 of ~7 min' },
          { name: 'Review', state: 'you' },
          { name: 'Land', state: 'todo' },
        ],
      }),
    );
    expect([...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1])).toEqual([
      'Its steps',
      'Write, done',
      'Check, now',
      'Review, waits for you',
      'Land, to come',
    ]);
    expect([...html.matchAll(/class="icon (?:sign sign-)?(\w+)/g)].map((m) => m[1])).toEqual([
      'ok',
      'wheel',
      'now',
      'idle',
    ]);
    expect(html).toContain('<span class="step-end clock">4:18 of ~7 min</span>');
  });
});
