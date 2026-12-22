import { describe, expect, it } from 'vitest';
import { inlineParts } from '../src/ui/inline-parts.js';

// An agent's words in a line of the page (V119): its `code` in the code font, its bold and its links as
// words; the names a finding is about as code.
const said = (text: string, names?: string[]) =>
  inlineParts(text, names).map(({ text, code }) => (code ? `<${text}>` : text));

describe('inlineParts (V119)', () => {
  it('sets apart what is in backticks', () => {
    expect(said('`PUT /carts/:account` saves it, `GET` loads it.')).toEqual([
      '<PUT /carts/:account>',
      ' saves it, ',
      '<GET>',
      ' loads it.',
    ]);
  });

  it('says bold and links as plain words, never within code', () => {
    expect(said('**Done.** See the [review page](https://example.com/x), not `**this**`.')).toEqual(
      ['Done. See the review page, not ', '<**this**>', '.'],
    );
  });

  it('leaves a backtick without its pair as it is', () => {
    expect(said('a ` b')).toEqual(['a ` b']);
  });

  it('sets a name apart where it stands alone, the longest first', () => {
    expect(said('Cart.total was renamed to Cart, not Cartage', ['Cart', 'Cart.total'])).toEqual([
      '<Cart.total>',
      ' was renamed to ',
      '<Cart>',
      ', not Cartage',
    ]);
  });

  it('takes a name with signs of its own as it is', () => {
    expect(said('src/a.ts (top level) uses $el', ['src/a.ts', '$el'])).toEqual([
      '<src/a.ts>',
      ' (top level) uses ',
      '<$el>',
    ]);
  });
});
