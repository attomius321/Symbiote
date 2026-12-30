import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The page's guards (NX1b, decision 523): it is drawn in the viewer's classes, so they must still be
// the viewer's; its own sizes are the viewer's tokens; it runs in a browser.
const nexus = fileURLToPath(new URL('..', import.meta.url));
const viewerSrc = fileURLToPath(new URL('../../viewer/src', import.meta.url));

function cssUnder(dir: string): string {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.css'))
    .map((name) => readFileSync(join(dir, name), 'utf8'))
    .join('\n');
}

/** The viewer's classes the page's markup takes its look from. */
const VIEWER_CLASSES = [
  // V119: the toolbar, what stands on it, the panes, the inspector and its facts.
  'page-head',
  'window-buttons',
  'find-field',
  'search-input',
  'panes',
  'pane',
  'inspector',
  'inspector-body',
  'inspector-section',
  'section-head',
  'fact-list',
  // Nothing to show, and what is being read: the wheel before its words (fix/static-loadings).
  'nothing',
  'reading',
  'loading',
  'wheel',
  'spin',
  // Icons and signs; the white of a sign on a row in the accent.
  'icon',
  'chevron',
  'open',
  'sign',
  'sign-error',
  'ground',
  'mark',
  'on-accent',
  'icon-button',
  'button',
  'secondary',
  'danger',
  'error',
  // "⋯" and what opens; Stop's and git init's question, with Symbiote's mark.
  'more-actions',
  'more-menu',
  'over',
  'dialog',
  'dialog-backdrop',
  'alert',
  'alert-buttons',
  'symbiote-mark',
];

describe("the nexus page's look", () => {
  const page = readdirSync(join(nexus, 'src/page'))
    .map((name) => readFileSync(join(nexus, 'src/page', name), 'utf8'))
    .join('\n');
  const viewer = cssUnder(viewerSrc);

  it("uses classes the viewer's stylesheet still has", () => {
    for (const name of VIEWER_CLASSES) {
      expect(viewer, name).toMatch(new RegExp(`\\.${name}(?![\\w-])`));
      expect(page, name).toMatch(new RegExp(`['"\`\\s]${name}['"\`\\s]`));
    }
  });

  it("sizes its text with the viewer's tokens, never a px value", () => {
    const css = readFileSync(join(nexus, 'page/nexus.css'), 'utf8');
    const sizes = [...css.matchAll(/font-size:\s*([^;]+);/g)].map((match) => match[1]);
    expect(sizes.length).toBeGreaterThan(0);
    for (const size of sizes) expect(size).toMatch(/^var\(--size-[a-z]+\)$/);
    // Fonts are the viewer's (Inter): the nexus names none.
    expect(css).not.toMatch(/font-family|font:/);
    // Whole lines, as the viewer's (its `tokens.test.ts`): a factor gives them parts of a pixel, and
    // the lines of one text stood 22, then 23 px apart.
    const lines = [...css.matchAll(/line-height:\s*([^;]+);/g)].map((match) => match[1]);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).toMatch(/^(var\(--leading\)|calc\(.* \+ \dpx\))$/);
  });

  it('draws nothing under way as words alone: each "…ing…" is a loading, its wheel turning', () => {
    // `reading(` is a pane's; `reading:` what the table reads (`Message`), drawn by `list-view.ts`.
    const bare = [...page.matchAll(/['`]([A-Z][a-z]+ing\b[^'`\n]*…)['`]/g)]
      .filter((match) => !/(loading\(|reading\(|reading: )$/.test(page.slice(0, match.index)))
      .map((match) => match[1]);
    expect(bare).toEqual([]);
  });

  it("imports nothing of Node's in the page's scripts: they run in the browser", () => {
    for (const name of readdirSync(join(nexus, 'src/page'))) {
      const text = readFileSync(join(nexus, 'src/page', name), 'utf8');
      const runtime = [...text.matchAll(/^import (?!type )[^;]*from '([^']+)'/gm)].map((m) => m[1]);
      for (const from of runtime) expect(from, `${name}: ${from}`).toMatch(/^\.\/[\w-]+\.js$/);
    }
  });
});
