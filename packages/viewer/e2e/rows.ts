import type { Page } from '@playwright/test';

// Texts in one row stand on one line (V119). A row centres its texts, each by its own size: 14 px text
// in a line of 19.6 px and 13 px text in one of 18.2 end on other fractions of a pixel, and are then
// drawn a pixel apart. In whole lines (`--leading`, ui/base.css) 13, 14 and 15 px end on the same.

/** The texts of `page` drawn a pixel or two off the one beside them, each with the row they are in. */
export function unevenRows(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const ink = document.createElement('canvas').getContext('2d')!;
    const rises = new Map<string, number>();
    /** From the top of a text's box to the line it stands on: its font's rise, in whole pixels. */
    const rise = ({ fontStyle, fontWeight, fontSize, fontFamily }: CSSStyleDeclaration) => {
      const font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
      ink.font = font;
      if (!rises.has(font)) rises.set(font, Math.round(ink.measureText('x').fontBoundingBoxAscent));
      return rises.get(font)!;
    };
    const name = (el: Element) => [el.localName, ...el.classList].slice(0, 3).join('.');
    const texts: { el: Element; words: string; box: DOMRect; line: number }[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement!;
      const words = node.textContent!.trim();
      // A terminal and a canvas lay out their own.
      if (!words || el.closest('style, script, .xterm, .react-flow')) continue;
      if (!el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getClientRects()[0];
      const style = getComputedStyle(el);
      if (!box || box.width < 3 || style.clipPath !== 'none') continue;
      if (box.bottom < 0 || box.top > innerHeight || box.left > innerWidth) continue;
      texts.push({ el, words, box, line: Math.round(box.top + rise(style)) });
    }
    const uneven = texts.flatMap((a, at) =>
      texts.slice(at + 1, at + 7).flatMap((b) => {
        const off = Math.abs(a.line - b.line);
        if (off === 0 || off > 3) return [];
        if (a.box.right > b.box.left + 1 && b.box.right > a.box.left + 1) return [];
        let row = a.el;
        while (!row.contains(b.el)) row = row.parentElement!;
        if (row.getBoundingClientRect().height > 62) return [];
        return [
          `${off} px in ${name(row)}: "${a.words}" (${name(a.el)}), "${b.words}" (${name(b.el)})`,
        ];
      }),
    );
    return [...new Set(uneven)];
  });
}
