// Live's keys (V112e, decision 1179), bound while the canvas is drawn: `j` `k` the groups in slot
// order, `→` `←` the picked group's stations then the spine, `y` what waits for the person, `↵`
// `r` `o` `⇧O` the card's jumps, `f` the first view, `+` `−` zoom, `Esc` Hive, `?` every key. A
// pick by key brings what it picked into view: the view pans, nothing is laid out (1159, 1175).
// Never a key typed into a field, the sidenav's arrows, nor `↵` or the arrows on a button.
import { useReactFlow } from '@xyflow/react';
import { useEffect, useRef, type RefObject } from 'react';
import type { LiveShared, LiveStation } from '@symbiote/core';
import { useShell } from '../shell/shell-context.js';
import { keyIsTaken } from '../ui/keys.js';
import type { LiveJump } from './live-card.js';
import { jumpOfKey, nextWaiting, stepAlong, stepGroup } from './live-keys.js';
import type { LiveLayout } from './live-layout.js';
import { HIVE_PICK, type LivePick } from './live-pick.js';
import { liveFrame, liveView } from './live-view.js';
import { LIVE_SHARED, type LiveGroupWords } from './live-words.js';

export interface LiveKeysInput {
  layout: LiveLayout;
  groupWords: Readonly<Record<string, LiveGroupWords>>;
  /** Each participant's tone now: the person's turn is violet. */
  tones: Partial<Record<LiveShared, string>>;
  /** What is picked now, whether its card shows or not. */
  current: LivePick;
  onPick: (pick: LivePick) => void;
  /** The card's jumps as drawn. */
  jumps: RefObject<readonly LiveJump[]>;
  width: number;
  height: number;
}

/** Where a control has the key itself: a button's `↵`, a list's arrows. */
const CONTROL = 'button, a[href], input, select, textarea, summary, [role="button"], [role="tab"]';
/** Room kept between what a key picked and the canvas's edge. */
const ROOM = 24;

export function useLiveKeys(input: LiveKeysInput): void {
  const { zoomIn, zoomOut, setViewport, getViewport } = useReactFlow();
  const shell = useShell();
  const latest = useRef(input);
  latest.current = input;
  // The station a walk along the arrows left its group from: `←` from the spine goes back to it.
  const walked = useRef<LivePick | null>(null);

  useEffect(() => {
    /** The box a pick stands in, in the layout's space; none for Hive. */
    const boxOf = (pick: LivePick) => {
      const { layout } = latest.current;
      if (pick.kind === 'group') {
        const g = layout.groups.find((group) => group.key === pick.key);
        // Its tab stands 12 px over its top.
        return g ? { x: g.x, y: g.y - 12, width: g.width, height: g.height + 12 } : null;
      }
      if (pick.kind === 'participant') {
        const p = layout.spine.participants[pick.name];
        const bottom = layout.spine.top + layout.spine.height;
        return { x: p.x - p.width / 2, y: p.y, width: p.width, height: bottom - p.y };
      }
      return null;
    };
    /** Pans the least that shows `pick` whole; nothing when it shows already. */
    const bringIntoView = (pick: LivePick) => {
      const box = boxOf(pick);
      if (!box) return;
      const { width, height } = latest.current;
      const view = getViewport();
      const left = box.x * view.zoom + view.x;
      const right = (box.x + box.width) * view.zoom + view.x;
      const top = box.y * view.zoom + view.y;
      const bottom = (box.y + box.height) * view.zoom + view.y;
      const dx = left < ROOM ? ROOM - left : right > width - ROOM ? width - ROOM - right : 0;
      const dy = top < ROOM ? ROOM - top : bottom > height - ROOM ? height - ROOM - bottom : 0;
      if (dx === 0 && dy === 0) return;
      void setViewport({ x: view.x + dx, y: view.y + dy, zoom: view.zoom }, { duration: 200 });
    };
    const pick = (next: LivePick | null) => {
      if (!next) return;
      latest.current.onPick(next);
      bringIntoView(next);
    };

    const onKey = (event: KeyboardEvent) => {
      if (keyIsTaken(event)) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('.sidenav')) return;
      const onControl = target !== null && target.closest(CONTROL) !== null;
      const { layout, groupWords, tones, current, jumps, width, height } = latest.current;
      const slots = [...layout.groups].sort((a, b) => a.slot - b.slot);
      const order = slots.map((g) => g.key);
      switch (event.key) {
        case 'j':
        case 'k':
          pick(stepGroup(order, current, event.key === 'j' ? 1 : -1));
          break;
        case 'ArrowRight':
        case 'ArrowLeft': {
          if (onControl) return;
          const group =
            current.kind === 'group' ? layout.groups.find((g) => g.key === current.key) : null;
          const stations: LiveStation[] = group ? group.stations.map((s) => s.name) : [];
          const next = stepAlong(
            current,
            stations,
            LIVE_SHARED,
            event.key === 'ArrowRight' ? 1 : -1,
            walked.current ?? undefined,
          );
          if (current.kind === 'group' && next?.kind === 'participant') walked.current = current;
          pick(next);
          break;
        }
        case 'y': {
          const waiting: LivePick[] = [
            ...order.flatMap((key): LivePick[] =>
              groupWords[key]?.status.tone === 'you' ? [{ kind: 'group', key }] : [],
            ),
            ...LIVE_SHARED.flatMap((name): LivePick[] =>
              name !== 'hive' && tones[name] === 'you' ? [{ kind: 'participant', name }] : [],
            ),
          ];
          pick(nextWaiting(waiting, current));
          break;
        }
        case 'Escape':
          latest.current.onPick(HIVE_PICK);
          break;
        case 'f':
          void setViewport(liveView(liveFrame(width), width, height), { duration: 200 });
          break;
        case '+':
        case '=':
          void zoomIn({ duration: 150 });
          break;
        case '-':
          void zoomOut({ duration: 150 });
          break;
        case '?':
          document.querySelector<HTMLButtonElement>('.live-foot .help-button')?.click();
          break;
        case 'Enter':
        case 'r':
        case 'o':
        case 'O': {
          if (event.key === 'Enter' && onControl) return;
          const jump = jumpOfKey(event.key, jumps.current ?? []);
          if (!jump) return;
          if (jump.external) window.open(jump.href, '_blank', 'noreferrer');
          else shell?.open?.(jump.href);
          break;
        }
        default:
          return;
      }
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomIn, zoomOut, setViewport, getViewport, shell]);
}
