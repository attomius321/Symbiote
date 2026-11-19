// The sidenav's cards moving to their new place (V48): a card whose workspace changed group, or
// that moved because one above it came or went, slides there from where it was (FLIP); a new card
// fades in. After each render, from each card's place in the list; nothing under reduced motion.
//
// Only while the list is laid out (fix/card-moves-hidden-frame): the nexus hides every Symbiote
// but the shown one (an iframe with `hidden`), and the hidden page goes on drawing each push with
// no layout (every card's `offsetTop` 0) and no frames (a slide started there waits, then plays
// once it is shown). So a render with no layout records no places and ends any slide under way;
// the first render laid out again records the places and moves nothing.
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { moves, type Place } from './transitions.js';

const CARD = '.workspace-row[data-branch]';
const MOVE = { duration: 200, easing: 'ease-out' };

export function useCardMoves(list: RefObject<HTMLElement | null>): void {
  const last = useRef<Map<string, Place> | null>(null);
  const started = useRef(new Set<Animation>());
  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return;
    if (box.getClientRects().length === 0) {
      last.current = null;
      for (const move of started.current) move.finish();
      started.current.clear();
      return;
    }
    // Places in the list (it is positioned): untouched by its scroll, and by a move under way.
    const now = new Map<string, Place>();
    for (const card of box.querySelectorAll<HTMLElement>(CARD)) {
      const group = card.closest('.workspace-group')?.getAttribute('aria-label') ?? '';
      if (card.dataset.branch) now.set(card.dataset.branch, { top: card.offsetTop, group });
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!still) {
      for (const move of moves(last.current, now)) {
        const card = box.querySelector(`${CARD}[data-branch="${CSS.escape(move.key)}"]`);
        if (!card) continue;
        const animation =
          'enter' in move
            ? card.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1 }], MOVE)
            : card.animate(
                [{ transform: `translateY(${move.dy}px)` }, { transform: 'none' }],
                MOVE,
              );
        started.current.add(animation);
        const done = () => started.current.delete(animation);
        animation.addEventListener('finish', done);
        animation.addEventListener('cancel', done);
      }
    }
    last.current = now;
  });
}
