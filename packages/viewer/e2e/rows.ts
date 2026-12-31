import type { Page } from '@playwright/test';

// Texts in one row stand on one line (V119). A row centres its texts, each by its own size: 14 px text
// in a line of 19.6 px and 13 px text in one of 18.2 end on other fractions of a pixel, and are then
// drawn a pixel apart. In whole lines (`--leading`, ui/base.css) 13, 14 and 15 px end on the same.
// And each is in a size of the scale, or it says neither what is read nor what stands beside it
// (decision 1352): code among words is a pixel under them.

/** The texts of `page` drawn a pixel or two off the one beside them, each with the row they are in. */
export function unevenRows(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    // What opens grows to its size: its rows are on their lines once it stands still.
    const ends = ({ effect, playState }: Animation) =>
      playState === 'running' && Number.isFinite(effect?.getComputedTiming().endTime);
    const moving = document.getAnimations().filter(ends);
    await Promise.all(moving.map(({ finished }) => finished.catch(() => undefined)));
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

/** The visible texts of `page` in a size the scale does not have, each once. */
export function oddSizes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const scale = ['caption', 'body', 'title', 'field', 'heading'].map((name) =>
      parseFloat(root.getPropertyValue(`--size-${name}`)),
    );
    // Code on its own is a pixel under a size of the scale; a line's number beside it is a caption.
    const code = [...scale.map((size) => size - 1), scale[0]];
    const odd = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement!;
      const words = node.textContent!.trim();
      // A terminal and the graph have their own.
      if (!words || el.closest('style, script, .xterm, .react-flow')) continue;
      if (!el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) continue;
      const { fontFamily, fontSize } = getComputedStyle(el);
      const size = parseFloat(fontSize);
      const among = el.closest('code')?.parentElement;
      const beside = [...(among?.childNodes ?? [])].some(
        ({ nodeType, textContent }) => nodeType === Node.TEXT_NODE && textContent!.trim(),
      );
      // Among words, it is a pixel under them.
      const right = beside
        ? size === parseFloat(getComputedStyle(among!).fontSize) - 1
        : (/^"?Geist Mono/.test(fontFamily) ? code : scale).includes(size);
      if (right) continue;
      odd.add(
        `${size} px in ${[el.localName, ...el.classList].join('.')}: "${words.slice(0, 40)}"`,
      );
    }
    return [...odd];
  });
}

/**
 * The texts of `page` with code in them whose lines are not one height: the code's box, on the words'
 * line, stood a pixel past theirs and made its own line taller.
 */
export function unevenLines(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const uneven = new Set<string>();
    for (const code of document.querySelectorAll('code, .mono')) {
      if (code.closest('pre, .xterm, .react-flow')) continue;
      if (getComputedStyle(code).display !== 'inline') continue;
      if (!code.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) continue;
      let text = code.parentElement!;
      while (getComputedStyle(text).display === 'inline') text = text.parentElement!;
      // One text, as tall as its lines: not a block with blocks in it, a table's cell or a row.
      const inline = [...text.children].every((el) => getComputedStyle(el).display === 'inline');
      const { display, lineHeight, paddingTop, paddingBottom } = getComputedStyle(text);
      const line = parseFloat(lineHeight);
      if (!inline || !line || !/^(block|list-item|inline-block)$/.test(display)) continue;
      const tall = text.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
      const over = tall % line;
      if (tall < line || over < 0.05 || line - over < 0.05) continue;
      const name = [text.localName, ...text.classList].join('.');
      uneven.add(`${tall} px in lines of ${line}, ${name}: "${text.textContent.slice(0, 60)}"`);
    }
    return [...uneven];
  });
}
