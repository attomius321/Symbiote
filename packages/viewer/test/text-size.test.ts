import { describe, expect, it } from 'vitest';
import { TEXT_SIZE_KEY, TEXT_SIZES, textSizeOf } from '../src/shell/text-size.js';
import { runLook } from './look-page.js';

/** What `look.js` marks on <html> with `stored` as the kept text size. */
const beforePaint = (stored: string | null | Error) =>
  runLook({
    ...(stored === null
      ? {}
      : { stored: stored instanceof Error ? stored : { [TEXT_SIZE_KEY]: stored } }),
  }).marks;

// V87c (decision 763): Settings' text size, kept in this browser as the theme is.
describe('the text size (V87c)', () => {
  it('is the default unless the person chose compact or large', () => {
    expect(textSizeOf(null)).toBe('default');
    expect(textSizeOf('default')).toBe('default');
    expect(textSizeOf('compact')).toBe('compact');
    expect(textSizeOf('large')).toBe('large');
    expect(textSizeOf('huge')).toBe('default');
  });

  it('offers compact, the default and large, in that order', () => {
    expect(TEXT_SIZES).toEqual(['compact', 'default', 'large']);
  });

  it('is set on <html> before the first paint; the default sets nothing', () => {
    expect(beforePaint('compact').textSize).toBe('compact');
    expect(beforePaint('large').textSize).toBe('large');
    for (const stored of [null, 'default', 'huge']) {
      expect(beforePaint(stored).textSize).toBeUndefined();
    }
  });

  it('is the default where the browser blocks storage', () => {
    expect(beforePaint(new Error('SecurityError')).textSize).toBeUndefined();
  });
});
