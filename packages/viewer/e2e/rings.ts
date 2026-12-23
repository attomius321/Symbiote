// The keyboard's focus is seen (WCAG 2.2's 2.4.7, level AA): each control's ring is drawn, and whole. A
// scroller, a rounded box or a heading cut with "…" clips what stands round its parts, and took a side
// of the ring from 14 kinds of control, all of it from the toolbar's middle (V119).

/**
 * The page's controls whose ring is missing or loses a side when they have the focus, run in the page
 * (`page.evaluate(cutRings)`), each kind once; the focus goes back where it was. Not checked: a
 * terminal and the graph's canvas, which draw their own; a resizer, whose line lights up; a slider,
 * whose thumb has the ring; a check's command, whose row says it is the picked one.
 */
export function cutRings(): string[] {
  const SKIP =
    '.xterm, .react-flow, .resizer, .slider, .checks-command, [inert], [aria-hidden="true"]';
  const CONTROLS = 'a[href], button, input, select, textarea, summary, [tabindex="0"]';
  const found = new Map<string, string>();
  const before = document.activeElement;
  const name = (element: Element) =>
    `${element.tagName.toLowerCase()}${[...element.classList].map((c) => `.${c}`).join('')}`;
  /** How far the ring reaches past the box: an outline, or a shadow with no blur; 0 for none. */
  const reach = (style: CSSStyleDeclaration): number => {
    if (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0)
      return Math.max(0.01, parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset));
    const spreads = style.boxShadow
      .split(/,(?![^(]*\))/)
      .map((shadow) => /(\S+)px (\S+)px 0px (\S+)px( inset)?$/.exec(shadow.trim()))
      .filter((shadow) => shadow && !shadow[4] && shadow[1] === '0' && shadow[2] === '0')
      .map((shadow) => Number(shadow![3]));
    return Math.max(0, ...spreads);
  };
  for (const control of document.querySelectorAll<HTMLElement>(CONTROLS)) {
    if (control.closest(SKIP) || control.matches(':disabled') || !control.checkVisibility())
      continue;
    control.focus({ preventScroll: true, focusVisible: true });
    if (document.activeElement !== control) continue;
    // What draws the ring: the control, or the row, the capsule or the pop-up it stands in.
    let drawn: HTMLElement | null = control;
    let by = 0;
    while (drawn && !by) {
      by = getComputedStyle(drawn).opacity === '0' ? 0 : reach(getComputedStyle(drawn));
      if (!by) drawn = drawn.parentElement;
    }
    const kind = `${name(control)} in ${control.parentElement ? name(control.parentElement) : '-'}`;
    if (!drawn || drawn === document.body) {
      found.set(kind, 'no ring');
      continue;
    }
    const box = drawn.getBoundingClientRect();
    const lost: string[] = [];
    for (let clip = drawn.parentElement; clip; clip = clip.parentElement) {
      const style = getComputedStyle(clip);
      if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
        const outer = clip.getBoundingClientRect();
        const left = outer.left + clip.clientLeft;
        const top = outer.top + clip.clientTop;
        const right = left + clip.clientWidth;
        const bottom = top + clip.clientHeight;
        const atEnd = clip.scrollTop + clip.clientHeight >= clip.scrollHeight - 1;
        // A side where the control stands whole and its ring does not; scrolled away is not cut.
        if (box.left >= left - 1 && box.left - by < left - 1) lost.push('left');
        if (box.right <= right + 1 && box.right + by > right + 1) lost.push('right');
        if (clip.scrollTop === 0 && box.top >= top - 1 && box.top - by < top - 1) lost.push('top');
        if (atEnd && box.bottom <= bottom + 1 && box.bottom + by > bottom + 1) lost.push('bottom');
        if (lost.length > 0) {
          found.set(kind, `${lost.join(', ')} cut by ${name(clip)}`);
          break;
        }
      }
      if (style.position === 'fixed') break;
    }
  }
  if (before instanceof HTMLElement && before !== document.body)
    before.focus({ preventScroll: true });
  else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  return [...found].map(([kind, what]) => `${kind}: ${what}`);
}
