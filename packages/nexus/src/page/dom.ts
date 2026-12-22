// The page's drawing helpers (NX1b): elements, and the viewer's icons and signs as it draws them
// (`ui/icons.tsx`; V119: on a grid of 20, one stroke).

export type Child = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | boolean> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === false) continue;
    node.setAttribute(name, value === true ? '' : value);
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

function svg(paths: string, grid: number, className = ''): SVGSVGElement {
  const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  if (className) node.setAttribute('class', className);
  node.setAttribute('viewBox', `0 0 ${grid} ${grid}`);
  node.setAttribute('aria-hidden', 'true');
  node.setAttribute('focusable', 'false');
  node.innerHTML = paths;
  return node;
}

/** An icon by its paths; `more`: classes of its kind, a chevron's or a sign's. */
export const icon = (paths: string, more = '') => svg(paths, 20, more ? `icon ${more}` : 'icon');

export const SEARCH = '<circle cx="8.6" cy="8.6" r="5.3" /><path d="m12.6 12.6 4 4" />';
export const FOLDER =
  '<path d="M2.6 6.2A2.2 2.2 0 0 1 4.8 4h2.6l1.8 1.9h6a2.2 2.2 0 0 1 2.2 2.2v5.7a2.2 2.2 0 0 1-2.2 2.2H4.8a2.2 2.2 0 0 1-2.2-2.2z" /><path d="M2.8 8.6h14.4" />';
export const CLOSE = '<path d="m5 5 10 10M15 5 5 15" />';
export const CHECK = '<path d="m4.4 10.6 3.8 4 7.4-9" />';
export const REFRESH =
  '<path d="M16.3 10a6.3 6.3 0 1 1-1.9-4.5l1.9 1.8" /><path d="M16.5 3.6v3.9h-3.9" />';
export const POWER = '<path d="M10 3v6.4M14.3 5.4a6.6 6.6 0 1 1-8.6 0" />';
export const MORE = [4.6, 10, 15.4]
  .map((x) => `<circle cx="${x}" cy="10" r="1.5" fill="currentColor" stroke="none" />`)
  .join('');
/** This page's own: the viewer has none. */
export const PIN = '<path d="M7 3h6M8 3v4.7l-2.3 2.6v1.5h8.6v-1.5L12 7.7V3M10 11.8V17" />';

/** Open or folded: down or right. */
export const chevron = (open: boolean) =>
  icon('<path d="m7.7 4 5.9 6-5.9 6" />', open ? 'chevron open' : 'chevron');

/** Failed, or gone: a cross on its fill (`FailedIcon`). */
export const failedSign = () =>
  icon(
    '<circle class="ground" cx="10" cy="10" r="8" /><path class="mark" d="m7.2 7.2 5.6 5.6M12.8 7.2l-5.6 5.6" stroke-width="1.8" />',
    'sign sign-error',
  );

/** A Symbiote that runs: its dot, and its word, since a colour alone says nothing. */
export const runningDot = () =>
  el('span', { class: 'nexus-dot', role: 'img', 'aria-label': 'Running', title: 'Running' });

/** Under way (`SpinIcon`): the system's wheel, eight spokes, each fainter than the next. */
export const wheel = () =>
  icon(
    Array.from(
      { length: 8 },
      (_, i) =>
        `<path d="M10 2.6v4" opacity="${(0.22 + (i / 7) * 0.78).toFixed(2)}" transform="rotate(${i * 45} 10 10)" />`,
    ).join(''),
    'wheel spin',
  );

/** Something under way, as the viewer's `Loading` draws it: the wheel, then its words. */
export const loading = (words: string, tag: 'span' | 'p' = 'span'): HTMLElement =>
  el(tag, { class: 'loading' }, wheel(), words);

/** Nothing to show (`Nothing`): an icon, why in a heading, then a sentence and what to do. */
export const nothing = (paths: string, title: string, ...children: Child[]) =>
  el('div', { class: 'nothing' }, icon(paths), el('h2', {}, title), ...children);

/** What a pane shows while its content is read (`Reading`). */
export const reading = (words: string) =>
  el('div', { class: 'nothing reading' }, loading(words, 'p'));

/** Symbiote's mark (`SymbioteMark`): on a question, and on a first run; the window has none (V119). */
export const mark = () =>
  el('img', {
    class: 'symbiote-mark',
    src: '/mark.png',
    alt: '',
    width: '56',
    height: '56',
    draggable: 'false',
  });

/** A window's button: a Mac's dot, its sign under the pointer (`WindowButtons`). */
export const windowDot = (path: string) =>
  svg(`<circle cx="6" cy="6" r="6" /><path d="${path}" />`, 12);
