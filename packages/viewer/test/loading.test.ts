import { readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnalysisActivity } from '../src/diff/DiffProgress.js';
import { SpinIcon } from '../src/ui/icons.js';
import { Loading } from '../src/ui/Loading.js';
import { StatusLabel } from '../src/ui/StatusLabel.js';

// fix/static-loadings: whatever is under way moves. Until this fix the loader arc turned only in
// a sidenav row (`.sidenav .ws-row-icon.spinning`): a pipeline's step at work, a merge's steps,
// every "run" status label and the review page's bar stood still, and 26 loading lines were
// words alone.
const SRC = new URL('../src/', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, SRC), 'utf8');
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).map((file) =>
  file.replaceAll('\\', '/'),
);
const css = files
  .filter((file) => file.endsWith('.css'))
  .map(read)
  .join('\n')
  .replace(/\/\*[^]*?\*\//g, '');

/** The declarations of every rule whose selector list has `selector`, outside or inside `@media`. */
function rules(text: string, selector: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1]!.split(',').map((s) => s.trim());
    if (selectors.includes(selector)) out.push(match[2]!);
  }
  return out;
}

/** The text of every `@media (prefers-reduced-motion: reduce)` block. */
const reduced = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{/g)]
  .map((match) => {
    let depth = 0;
    const start = match.index + match[0].length;
    for (let i = start; i < css.length; i++) {
      if (css[i] === '{') depth++;
      if (css[i] === '}') {
        if (depth === 0) return css.slice(start, i);
        depth--;
      }
    }
    return '';
  })
  .join('\n');
const outside = css.replace(
  /@media \(prefers-reduced-motion: reduce\) \{(?:[^{}]*\{[^{}]*\})*\s*\}/g,
  '',
);

/** Whether `selector` moves, and holds still without motion. */
function moves(selector: string) {
  return {
    moves: rules(outside, selector).some((body) => /animation:\s*[a-z-]+ /.test(body)),
    stillWithoutMotion: rules(reduced, selector).some((body) => /animation:\s*none/.test(body)),
  };
}

describe('the loader arc', () => {
  it('turns wherever it is drawn, not only in a sidenav row', () => {
    expect(renderToStaticMarkup(createElement(SpinIcon))).toMatch(/^<svg class="icon wheel spin"/);
    expect(moves('.icon.spin')).toEqual({ moves: true, stillWithoutMotion: true });
  });

  it('is a run status label’s icon: in progress, it turns', () => {
    const html = renderToStaticMarkup(
      createElement(StatusLabel, { tone: 'run', children: 'Analyzing' }),
    );
    expect(html).toContain('<svg class="icon wheel spin"');
  });
});

describe('a loading line', () => {
  it('is the turning arc and its words, a live region only when asked', () => {
    expect(
      renderToStaticMarkup(createElement(Loading, { className: 'hint', children: 'Reading…' })),
    ).toMatch(/^<p class="loading hint"><svg class="icon wheel spin"[^]*<\/svg>Reading…<\/p>$/);
    expect(
      renderToStaticMarkup(createElement(Loading, { status: true, children: 'Laying out…' })),
    ).toMatch(/^<p class="loading" role="status"><svg class="icon wheel spin"/);
  });

  it('inline, in a busy button or a list’s empty place: a span', () => {
    expect(
      renderToStaticMarkup(createElement(Loading, { inline: true, children: 'Working…' })),
    ).toMatch(/^<span class="loading"><svg class="icon wheel spin"[^]*<\/svg>Working…<\/span>$/);
  });

  // A phrase of something under way: "Reading the diff…", "Starting {name}…", "Working…".
  const UNDER_WAY = /\b[A-Z][a-z]+ing\b(?:[^'"`<>{}\n]|\{[^}\n]*\})*…/g;

  it('is never words alone: every "…ing…" the pages draw is in a Loading, or a pane’s Reading', () => {
    const bare = files
      .filter((file) => file.endsWith('.tsx'))
      .flatMap((file) => {
        const text = read(file);
        return [...text.matchAll(UNDER_WAY)]
          .filter((match) => {
            const line = text.slice(text.lastIndexOf('\n', match.index) + 1, match.index).trim();
            if (/^(\/\/|\*|\/\*|\{\/\*)/.test(line)) return false;
            // Given to what draws it: Live's frame in a Reading, the refresh button's turning sign.
            if (/\breading: '$/.test(text.slice(0, match.index))) return false;
            // `Reading` is a pane's Loading, in its middle (V119); `LiveReading` the page around one.
            return ['Loading', 'Reading', 'LiveReading'].every(
              (tag) =>
                text.lastIndexOf(`<${tag}`, match.index) <=
                text.lastIndexOf(`</${tag}>`, match.index),
            );
          })
          .map((match) => `${file}: ${match[0]}`);
      });
    expect(bare).toEqual([]);
  });

  it('ends with an ellipsis on every page: “Reading the workspaces…” (V119)', () => {
    const cut = files
      .filter((file) => file.endsWith('.tsx'))
      .flatMap((file) =>
        [
          ...read(file).matchAll(/<(?:Loading|\w*Reading)\b[^>]*>\s*([^<]*[^<\s])\s*<\//g),
          ...read(file).matchAll(/\breading: '([^']*)'/g),
        ]
          .map((match) => match[1]!)
          // Words made elsewhere: `{children}`, `{why}`.
          .filter((words) => /^[A-Z]/.test(words) && !words.endsWith('…'))
          .map((words) => `${file}: ${words}`),
      );
    expect(cut).toEqual([]);
  });
});

describe('what else waits', () => {
  it('a review’s analysis: its sign in the toolbar is the turning arc, still once it ended', () => {
    const sign = (loaded: Parameters<typeof AnalysisActivity>[0]['loaded']) =>
      renderToStaticMarkup(createElement(AnalysisActivity, { loaded, seen: {} }));
    const pair = { base: 'a'.repeat(40), head: 'b'.repeat(40) };
    expect(sign({ kind: 'progress', phase: 'loadBase', queued: 0, elapsedMs: 0, pair })).toContain(
      '<svg class="icon wheel spin"',
    );
    expect(sign({ kind: 'failed', error: 'No.', pair })).not.toContain('spin');
  });

  it('the workspaces’ first read and Git’s rows not read yet: their outlines pulse', () => {
    expect(moves('.skeleton-row span')).toEqual({ moves: true, stillWithoutMotion: true });
    expect(moves('.loading-bar')).toEqual({ moves: true, stillWithoutMotion: true });
  });
});
