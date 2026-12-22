import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The app's start page (N1b; V119): the window as `symbiote view` has it, in the viewer's own
// stylesheet and look. A page of plain files, so these guard what a build would.
const start = fileURLToPath(new URL('../start/', import.meta.url));
const viewer = fileURLToPath(new URL('../../viewer/src/', import.meta.url));
const read = (name: string) => readFileSync(join(start, name), 'utf8');
const html = read('index.html');
const css = read('start.css');
const js = read('start.js');

describe("the app's start page", () => {
  it('links files that are there: the look, the stylesheet, the font, its own', () => {
    const linked = [
      ...[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1] ?? ''),
      ...[...css.matchAll(/url\('([^']+)'\)/g)].map((match) => match[1] ?? ''),
    ];
    for (const path of linked) expect(existsSync(join(start, path)), path).toBe(true);
    expect(linked).toContain('../node_modules/@symbiote/viewer/public/look.js');
    expect(linked).toContain('../node_modules/@symbiote/viewer/src/styles.css');
    expect(linked.filter((path) => path.endsWith('.woff2'))).toEqual([
      '../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
    ]);
  });

  it('runs and loads files only: no inline script or style, nothing from the network', () => {
    const policy = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)?.[1];
    expect(policy).toBe(
      "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'",
    );
    expect(html).not.toMatch(/<script(?![^>]*\ssrc=)|<style|\sstyle="|\son[a-z]+="/);
    // The look is marked before the stylesheet draws anything.
    expect(html.indexOf('look.js')).toBeLessThan(html.indexOf('styles.css'));
  });

  it("is drawn in classes the viewer's stylesheet has, or its own", () => {
    const sheets = readdirSync(viewer, { recursive: true, encoding: 'utf8' })
      .filter((name) => name.endsWith('.css'))
      .map((name) => readFileSync(join(viewer, name), 'utf8'));
    const has = (sheet: string, name: string) => new RegExp(`\\.${name}(?![\\w-])`).test(sheet);
    const used = new Set(
      [
        ...[...html.matchAll(/class="([^"]+)"/g)].map((match) => match[1] ?? ''),
        ...[...js.matchAll(/className = '([^']+)'|'class', '([^']+)'/g)].map(
          (match) => match[1] ?? match[2] ?? '',
        ),
      ].flatMap((names) => names.split(' ')),
    );
    expect(used.size).toBeGreaterThan(10);
    for (const name of used) {
      const own = name.startsWith('start-');
      expect(own ? has(css, name) : sheets.some((sheet) => has(sheet, name)), name).toBe(true);
    }
  });

  it("takes its sizes and colours from the viewer's tokens", () => {
    const rules = css.replace(/@font-face \{[^}]*\}/, '');
    for (const [, size] of rules.matchAll(/font-size:\s*([^;]+);/g)) {
      expect(size).toMatch(/^var\(--size-[a-z]+\)$/);
    }
    expect(rules).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|font-family|text-transform/i);
  });
});
