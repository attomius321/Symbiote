import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEME_KEY, themeOf } from '../src/shell/theme.js';
import { runLook } from './look-page.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const stored = (theme: string) => ({ stored: { [THEME_KEY]: theme } });

describe('the theme (V29b, decision 179)', () => {
  it('is dark unless the person chose light or the system', () => {
    expect(themeOf(null)).toBe('dark');
    expect(themeOf('dark')).toBe('dark');
    expect(themeOf('light')).toBe('light');
    expect(themeOf('system')).toBe('system');
    expect(themeOf('blue')).toBe('dark');
  });

  it('is set on <html> before the first paint, by a plain script before any other', () => {
    expect(html.indexOf('<script src="/look.js"></script>')).toBeGreaterThan(0);
    expect(html.indexOf('/look.js')).toBeLessThan(html.indexOf('type="module"'));
    // Nothing inline is left to say it twice.
    expect(html).not.toMatch(/<script>/);
    expect(runLook().marks.theme).toBe('dark');
    expect(runLook(stored('light')).marks.theme).toBe('light');
    expect(runLook(stored('blue')).marks.theme).toBe('dark');
    expect(runLook({ stored: new Error('SecurityError') }).marks.theme).toBe('dark');
  });

  // The stylesheet knows two themes; which of them the system's is, is the script's to say (V119).
  it("is the system's scheme for a page set to follow it, and changes with it", () => {
    const page = runLook({ ...stored('system'), light: true });
    expect(page.marks.theme).toBe('light');
    expect(page.look.theme).toBe('system');
    page.system({ light: false });
    expect(page.marks.theme).toBe('dark');
    expect(page.look.theme).toBe('system');
    // A theme chosen stays, whatever the system does.
    const chosen = runLook(stored('light'));
    chosen.system({ light: false });
    expect(chosen.marks.theme).toBe('light');
    chosen.look.showTheme('dark');
    chosen.system({ light: true });
    expect(chosen.marks.theme).toBe('dark');
  });
});
