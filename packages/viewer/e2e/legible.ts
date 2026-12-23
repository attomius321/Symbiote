import type { Page } from '@playwright/test';

// Glass has no ground of its own to compute with (V119, decision 1260): a word is held against the
// pixels really behind it. The page is drawn, its words are hidden, what stood behind each is read.

/** What floats over the content on glass; the rest is the page. */
const PANES = '.sidenav, .page-head, .inspector, .git-details, .over';

/** Words read together: those `within` and not `without`, their picture taken with `hidden` hidden. */
interface Layer {
  within: string;
  without?: string;
  hidden: string;
}
/** Under what opened the page and the panes keep their words: they show through it. */
const OPENED: Layer = { within: '.over', hidden: '.over' };
const LAYERS: readonly Layer[] = [
  { within: 'body', without: PANES, hidden: 'body' },
  { within: PANES, without: '.over', hidden: PANES },
  OPENED,
];
/** What a page's content passes under. */
const OVER_CONTENT: readonly Layer[] = [
  { within: '.page.under > .page-head', without: '.over', hidden: PANES },
  OPENED,
];

interface Word {
  text: string;
  where: string;
  color: string;
  alpha: number;
  /** The least contrast it needs: 4.5 for a word, 3 for an icon or a mark. */
  min: number;
  box: [x: number, y: number, width: number, height: number];
}

/** The words and the icons of one layer that show, whole, where the pointer would find them. */
const wordsOf = (page: Page, { within, without }: Layer): Promise<Word[]> =>
  page.evaluate(
    ([within, without]) => {
      const found: Word[] = [];
      const ink = document.createElement('canvas').getContext('2d')!;
      const opened = [...document.querySelectorAll('.over')]
        .filter((over) => over.checkVisibility())
        .map((over) => [over, over.getBoundingClientRect()] as const);
      const name = (el: Element) =>
        `${el.tagName.toLowerCase()}${[...el.classList].map((c) => `.${c}`).join('')}`;

      /** The part of `whole` that no ancestor of `el` cuts off. */
      const shown = (el: Element, whole: DOMRect) => {
        let { left, top, right, bottom } = whole;
        for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
          const style = getComputedStyle(e);
          if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
            const clip = e.getBoundingClientRect();
            [left, top] = [Math.max(left, clip.left), Math.max(top, clip.top)];
            [right, bottom] = [Math.min(right, clip.right), Math.min(bottom, clip.bottom)];
          }
          if (style.position === 'fixed') break;
        }
        return { left, top, right, bottom };
      };
      const alphaOf = (el: Element) => {
        let alpha = 1;
        for (let e: Element | null = el; e; e = e.parentElement)
          alpha *= Number(getComputedStyle(e).opacity);
        return alpha;
      };
      const take = (el: Element, whole: DOMRect, text: string, min: number, color?: string) => {
        if (el.closest(':disabled, [aria-disabled="true"], [inert]')) return;
        if (!el.closest(within) || (without && el.closest(without))) return;
        // Not drawn: the slash between a path's folders, there to be copied.
        const ink = color ?? getComputedStyle(el).color;
        if (ink === 'rgba(0, 0, 0, 0)') return;
        const { left, top, right, bottom } = shown(el, whole);
        if (bottom - top < Math.max(6, whole.height - 1) || right - left < 3) return;
        if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) return;
        // Half under what opened: what is read there is that.
        const covered = opened.some(
          ([over, at]) =>
            !over.contains(el) &&
            left < at.right + 2 &&
            right > at.left - 2 &&
            top < at.bottom + 2 &&
            bottom > at.top - 2,
        );
        if (covered) return;
        // Drawn only while the pointer is on its row.
        const alpha = alphaOf(el);
        if (alpha < 0.05) return;
        const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
        if (!hit || !(el.contains(hit) || hit.contains(el))) return;
        found.push({
          text: text.trim().slice(0, 40),
          where: `${name(el)} in ${el.parentElement ? name(el.parentElement) : '-'}`,
          color: ink,
          alpha,
          min,
          box: [left + 1, top + 2, right - left - 2, bottom - top - 4].map(
            Math.round,
          ) as Word['box'],
        });
      };

      const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = texts.nextNode(); node; node = texts.nextNode()) {
        const el = node.parentElement!;
        const text = node.textContent ?? '';
        if (!text.trim() || el.closest('script, style, .xterm, .xterm-helpers')) continue;
        if (!el.checkVisibility({ visibilityProperty: true })) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const line of range.getClientRects()) take(el, line, text, 4.5);
      }
      for (const field of document.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
        'input:not([type=checkbox], [type=radio], [type=range], [type=file]), textarea, select',
      )) {
        const style = getComputedStyle(field);
        if (style.opacity === '0' || field.closest('.xterm')) continue;
        const picked = field instanceof HTMLSelectElement ? field.selectedOptions[0]?.text : null;
        const text = picked ?? (field.value || (field as HTMLInputElement).placeholder);
        if (!text) continue;
        const box = field.getBoundingClientRect();
        const [from, to] = [parseFloat(style.paddingLeft), parseFloat(style.paddingRight)];
        ink.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const width = Math.min(ink.measureText(text).width, box.width - from - to);
        const height = parseFloat(style.fontSize) * 1.3;
        const top =
          field.tagName === 'TEXTAREA'
            ? box.top + parseFloat(style.paddingTop)
            : box.top + (box.height - height) / 2;
        const placed = new DOMRect(box.left + from, top, width, height);
        const hint = !picked && !field.value;
        take(
          field,
          placed,
          text,
          4.5,
          hint ? getComputedStyle(field, '::placeholder').color : style.color,
        );
      }
      // A state's sign has its own ground (icons.css); the rest are lines in the text's colour.
      for (const icon of document.querySelectorAll('svg.icon:not(.sign, .wheel)')) {
        if (!icon.checkVisibility({ visibilityProperty: true })) continue;
        if (icon.querySelector('[fill]:not([fill=none], [fill=currentColor])')) continue;
        const of =
          icon.parentElement?.getAttribute('aria-label') ?? icon.parentElement?.textContent;
        take(icon, icon.getBoundingClientRect(), `icon of ${of ?? ''}`, 3);
      }
      return found;
    },
    [within, without] as const,
  );

/** Each word's contrast with the worst of what is behind it, a rim's one-pixel line (2 %) left out. */
const contrasts = (page: Page, png: string, words: Word[]): Promise<number[]> =>
  page.evaluate(
    async ([png, words]) => {
      const picture = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${png}`)).blob(),
      );
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [picture.width, picture.height];
      const drawn = canvas.getContext('2d', { willReadFrequently: true })!;
      drawn.drawImage(picture, 0, 0);
      const linear = (v: number) =>
        v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;
      const luminance = (r: number, g: number, b: number) =>
        0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
      return words.map(({ box: [x, y, width, height], color, alpha }) => {
        // A mixed colour reads `color(srgb 0…1)`, any other `rgb(0…255)`.
        const parts = color.match(/[\d.]+(e-?\d+)?/g)!.map(Number);
        const scale = color.startsWith('color(') ? 255 : 1;
        const [r = 0, g = 0, b = 0] = parts.map((part) => part * scale);
        const a = (parts[3] ?? 1) * alpha;
        const { data } = drawn.getImageData(x, y, Math.max(1, width), Math.max(1, height));
        const ratios: number[] = [];
        for (let i = 0; i < data.length; i += 4) {
          const [p, q, s] = [data[i]!, data[i + 1]!, data[i + 2]!];
          const back = luminance(p, q, s);
          const front = luminance(r * a + p * (1 - a), g * a + q * (1 - a), b * a + s * (1 - a));
          ratios.push((Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05));
        }
        ratios.sort((m, n) => m - n);
        return ratios[Math.floor(ratios.length * 0.02)]!;
      });
    },
    [png, words] as const,
  );

/** Hides words where they stand, for the picture of what is behind them. */
const HIDE = `
  .unsaid, .unsaid *, .unsaid *::before, .unsaid *::after, .unsaid *::placeholder {
    color: transparent !important;
  }
  .unsaid svg.icon { visibility: hidden !important; }
  *, *::before, *::after {
    transition: none !important;
    animation: none !important;
    caret-color: transparent !important;
  }`;

/**
 * The page's words under 4.5:1 and its icons under 3:1, each said with its contrast; how many were
 * read. `behind` lays a screen of that colour over the page's content first: the worst that can
 * scroll under the toolbar and what opened, whose words alone are read then.
 */
export async function illegible(
  page: Page,
  { behind }: { behind?: string } = {},
): Promise<{ low: string[]; read: number }> {
  // Off what was clicked: its own tooltip would cover what is under it.
  await page.mouse.move(2, 2);
  const style = await page.addStyleTag({ content: HIDE });
  if (behind)
    await page.evaluate((colour) => {
      const screen = document.createElement('div');
      screen.className = 'behind';
      screen.style.cssText = `position:absolute;inset:0;z-index:5;background:${colour}`;
      document.querySelector('.page')?.append(screen);
    }, behind);
  const low: string[] = [];
  let read = 0;
  for (const layer of behind ? OVER_CONTENT : LAYERS) {
    const words = await wordsOf(page, layer);
    if (words.length === 0) continue;
    const hidden = page.locator(layer.hidden);
    await hidden.evaluateAll((all) => all.forEach((el) => el.classList.add('unsaid')));
    const png = (await page.screenshot()).toString('base64');
    await hidden.evaluateAll((all) => all.forEach((el) => el.classList.remove('unsaid')));
    const ratios = await contrasts(page, png, words);
    read += words.length;
    words.forEach(({ text, where, min }, i) => {
      if (ratios[i]! < min) low.push(`“${text}”, ${where}: ${ratios[i]!.toFixed(2)}:1`);
    });
  }
  await page.evaluate(() => document.querySelector('.behind')?.remove());
  await style.evaluate((element: Element) => element.remove());
  return { low, read };
}
