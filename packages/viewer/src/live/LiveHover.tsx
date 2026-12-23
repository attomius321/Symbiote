// Live's hover card (V112d, decision 1176; glass since V119): over the canvas beside what the pointer
// is over — under it, above it where the canvas has no room below, always inside it — so a hover
// moves nothing on the canvas. Its words are the mode's (Hive's: `live-hover.ts`).
import { useLayoutEffect, useRef, useState } from 'react';
import { useRimmed } from '../ui/useRimmed.js';
import type { LiveHoverCard } from './live-spec.js';
import { Since, STATION_SIGNS } from './LiveNodes.js';
import { SaidLines } from './LiveSaid.js';

/** The gap between the card and what it is about, and the canvas's edge it keeps off. */
const GAP = 8;

/** Where a hover card is anchored: the box of what is hovered, in the window's coordinates. */
export interface LiveAnchor {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function LiveHoverCardView({
  card,
  anchor,
  stage,
}: {
  card: LiveHoverCard;
  anchor: LiveAnchor;
  /** The canvas's box: the card stays inside it. */
  stage: HTMLElement;
}) {
  const box = useRef<HTMLDivElement>(null);
  const rimmed = useRimmed(box);
  const [at, setAt] = useState<{ left: number; top: number; above: boolean } | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const area = stage.getBoundingClientRect();
    // Its own size: it is drawn smaller while it unfolds.
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const below = anchor.bottom + GAP;
    const above = below + height > area.bottom - GAP;
    const top = above ? Math.max(area.top + GAP, anchor.top - GAP - height) : below;
    const left = Math.min(Math.max(anchor.left, area.left + GAP), area.right - GAP - width);
    setAt({ left: Math.round(left - area.left), top: Math.round(top - area.top), above });
  }, [anchor, stage, card]);
  const Sign = card.state && STATION_SIGNS[card.state];
  return (
    <div
      ref={rimmed}
      className="live-hover over"
      role="tooltip"
      style={
        at
          ? {
              left: at.left,
              top: at.top,
              transformOrigin: `${Math.round(anchor.left - stage.getBoundingClientRect().left - at.left)}px ${at.above ? '100%' : '0'}`,
            }
          : { visibility: 'hidden', left: 0, top: 0 }
      }
    >
      <div className="live-hover-head">
        {Sign && <Sign />}
        <b>{card.head}</b>
        {card.since && (
          <span className="live-hover-since">
            <Since at={card.since} clock />
          </span>
        )}
      </div>
      {card.sub && <p className="live-hover-sub">{card.sub}</p>}
      {card.lines.length > 0 && <SaidLines lines={card.lines} />}
    </div>
  );
}
