// Live's keys (V112e, decision 1179), bound while the canvas is drawn: `j` `k` the groups as they
// stand, `→` `←` the picked group's stations then the spine, `y` what waits for the person, `↵`
// `r` `o` `⇧O` the details' jumps, `f` all of the map, `+` `−` zoom, `Esc` the core, `?` every key. A
// pick by key brings what it picked into view: the view pans, nothing is laid out (1159, 1175).
// Never a key typed into a field, the sidenav's arrows, nor `↵` or the arrows on a button.
import { useReactFlow } from '@xyflow/react';
import { useEffect, useRef, type RefObject } from 'react';
import { useShell } from '../shell/shell-context.js';
import { keyIsTaken } from '../ui/keys.js';
import { jumpOfKey, nextWaiting, stepAlong, stepGroup } from './live-keys.js';
import type { LiveLayout } from './live-layout.js';
import { CORE_PICK, pickBox, type SpecPick } from './live-pick.js';
import type { LiveGroupWords, LiveJumpIn, LiveSpec } from './live-spec.js';
import { wholeView } from './live-view.js';

export interface LiveKeysInput<P extends string, S extends string, C extends P> {
  spec: LiveSpec<P, S, C>;
  layout: LiveLayout<P, S>;
  groupWords: Readonly<Record<string, LiveGroupWords<S>>>;
  /** Each participant's tone now: `you`, what waits for the person. */
  tones: Partial<Record<P, string>>;
  /** What is picked now, whether its card shows or not. */
  current: SpecPick<P, S, C>;
  onPick: (pick: SpecPick<P, S, C>) => void;
  /** The details' jumps as drawn. */
  jumps: RefObject<readonly LiveJumpIn[]>;
  width: number;
  height: number;
}

/** Where a control has the key itself: a button's `↵`, a list's arrows. */
const CONTROL = 'button, a[href], input, select, textarea, summary, [role="button"], [role="tab"]';
/** Room kept between what a key picked and the canvas's edge: less than the map keeps itself. */
const ROOM = 16;

export function useLiveKeys<P extends string, S extends string, C extends P>(
  input: LiveKeysInput<P, S, C>,
): void {
  const { zoomIn, zoomOut, setViewport, getViewport } = useReactFlow();
  const shell = useShell();
  const latest = useRef(input);
  latest.current = input;
  // The station a walk along the arrows left its group from: `←` from the spine goes back to it.
  const walked = useRef<SpecPick<P, S, C> | null>(null);

  useEffect(() => {
    /** Pans the least that shows `pick` whole; nothing when it shows already. */
    const bringIntoView = (pick: SpecPick<P, S, C>) => {
      const { layout, width, height } = latest.current;
      const box = pickBox(layout, pick);
      if (!box) return;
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
    const pick = (next: SpecPick<P, S, C> | null) => {
      if (!next) return;
      latest.current.onPick(next);
      bringIntoView(next);
    };

    const onKey = (event: KeyboardEvent) => {
      if (keyIsTaken(event)) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('.sidenav')) return;
      const onControl = target !== null && target.closest(CONTROL) !== null;
      const { spec, layout, groupWords, tones, current, jumps } = latest.current;
      // The spine's participants drawn now, in its order; the groups row by row.
      const spine = spec.spine
        .map(({ name }) => name)
        .filter((name) => !layout.spine.participants[name].hidden);
      const order = layout.groups.map((g) => g.key);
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
          const stations: S[] = group ? group.stations.map((s) => s.name) : [];
          const next = stepAlong(
            spec,
            current,
            stations,
            spine,
            event.key === 'ArrowRight' ? 1 : -1,
            walked.current ?? undefined,
          );
          if (current.kind === 'group' && next?.kind === 'participant') walked.current = current;
          pick(next);
          break;
        }
        case 'y': {
          const waiting: SpecPick<P, S, C>[] = [
            ...order.flatMap((key): SpecPick<P, S, C>[] =>
              groupWords[key]?.status.tone === 'you' ? [{ kind: 'group', key }] : [],
            ),
            ...spine.flatMap((name): SpecPick<P, S, C>[] =>
              name !== spec.core && tones[name] === 'you'
                ? [{ kind: 'participant', name: name as Exclude<P, C> }]
                : [],
            ),
          ];
          pick(nextWaiting(waiting, current));
          break;
        }
        case 'Escape':
          latest.current.onPick(CORE_PICK);
          break;
        case 'f':
          void setViewport(wholeView(layout), { duration: 200 });
          break;
        case '+':
        case '=':
          void zoomIn({ duration: 150 });
          break;
        case '-':
          void zoomOut({ duration: 150 });
          break;
        case '?':
          document.querySelector<HTMLButtonElement>('.live-head .help-button')?.click();
          break;
        case 'Enter':
        case 'r':
        case 'o':
        case 'O': {
          if (event.key === 'Enter' && onControl) return;
          const jump = jumpOfKey(spec, event.key, jumps.current ?? []);
          if (!jump) return;
          if (jump.external) window.open(jump.href, '_blank', 'noreferrer');
          else if (jump.anew) window.location.assign(jump.href);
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
