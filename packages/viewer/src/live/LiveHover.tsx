// Live's hover card (V112d, decision 1176): drawn in the canvas's box beside what the pointer is
// over — under it, above it where the box has no room below, always inside the box — so a hover
// moves nothing on the canvas. Its words are the mode's (Hive's: `live-hover.ts`).
import { useLayoutEffect, useRef, useState } from 'react';
import { FEED_ICONS } from '../overview/parts.js';
import type { LiveHoverCard } from './live-spec.js';
import { Since, useLiveSpec } from './LiveNodes.js';
import { SaidLine } from './LiveSaid.js';

/** The gap between the card and what it is about, and the box's edge it keeps off. */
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
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const area = stage.getBoundingClientRect();
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const below = anchor.bottom + GAP;
    const top =
      below + height <= area.bottom - GAP
        ? below
        : Math.max(area.top + GAP, anchor.top - GAP - height);
    const left = Math.min(Math.max(anchor.left, area.left + GAP), area.right - GAP - width);
    setAt({ left: left - area.left, top: top - area.top });
  }, [anchor, stage, card]);
  const icons = useLiveSpec().stationIcons;
  const Icon = card.station ? icons[card.station] : card.icon ? FEED_ICONS[card.icon] : null;
  return (
    <div
      ref={box}
      className="live-hover"
      role="tooltip"
      data-tone={card.tone}
      style={at ? { left: at.left, top: at.top } : { visibility: 'hidden', left: 0, top: 0 }}
    >
      <div className="live-hover-head">
        {Icon && (
          <span className="live-hover-icon" data-tone={card.tone}>
            <Icon />
          </span>
        )}
        <span className="live-hover-title">{card.head}</span>
        {card.since && (
          <span className="live-hover-since" data-tone={card.tone}>
            <Since at={card.since} clock />
          </span>
        )}
      </div>
      {card.sub && <div className="live-hover-sub">{card.sub}</div>}
      {card.lines.length > 0 && (
        <ol className="live-said live-hover-lines">
          {card.lines.map((line, i) => (
            <SaidLine key={i} line={line} />
          ))}
        </ol>
      )}
    </div>
  );
}
