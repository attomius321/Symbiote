import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { FolderIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { count, heatOf, type CodeNode, type Colour } from './codemap.js';
import { drawnAt, layoutTreemap, type Tile } from './treemap.js';

/** A folder drawn whole has its icon from this width: under it, only its name. */
const ICON_ROOM = 84;

/**
 * The folder in view as a squarified treemap (RM1, decision 324): area is lines of code, colour a
 * file's length from 250 lines (RM2, decision 332) or only its kind. A folder is its name over its
 * tiles (V119), the one under the pointer on a wash. Laid out again when the folder or the box's size
 * changes, never on hover, selection or colour (the viewer's rule): those only change classes.
 */
export function TreemapView({
  node,
  colour,
  tips,
  hovered,
  selected,
  onHover,
  onPick,
}: {
  node: CodeNode;
  colour: Colour;
  /** A tile says its name and lines in a tooltip: the inspector, which says them, is away. */
  tips: boolean;
  /** The tile or row under the pointer, by id. */
  hovered: string | null;
  /** The file picked, by path. */
  selected: string | null;
  onHover: (tile: Tile | null) => void;
  onPick: (tile: Tile) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize({ w: Math.floor(width), h: Math.floor(height) });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const tiles = useMemo(() => layoutTreemap(node, size.w, size.h), [node, size.w, size.h]);
  const byId = useMemo(() => new Map(tiles.map((tile) => [tile.id, tile])), [tiles]);
  const lit = hovered ? byId.get(hovered)?.section : undefined;

  // One listener for every tile: the tile is the element's `data-id`.
  const tileAt = (event: MouseEvent) =>
    byId.get((event.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id ?? '') ??
    null;

  return (
    <div
      ref={box}
      className={`monitor-map by-${colour}`}
      onMouseOver={(event) => onHover(tileAt(event))}
      onMouseLeave={() => onHover(null)}
      onClick={(event) => {
        const tile = tileAt(event);
        if (tile) onPick(tile);
      }}
    >
      {tiles.map((tile) => {
        const frame = tile.type === 'frame';
        const heat = tile.kind && colour === 'lines' ? heatOf(tile.lines) : 0;
        const at = drawnAt(tile);
        if (!at) return null;
        return (
          <div
            key={tile.id}
            data-id={tile.id}
            className={[
              'monitor-tile',
              `type-${tile.type}`,
              tile.depth === 1 ? 'level-1' : '',
              tile.kind ? `kind-${tile.kind}` : '',
              heat ? `heat-${heat}` : '',
              frame && tile.id === lit ? 'lit' : '',
              tile.id === hovered ? 'hovered' : '',
              tile.type === 'file' && tile.path === selected ? 'selected' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{ left: at.x, top: at.y, width: at.w, height: at.h }}
            {...(tips && !frame ? tip(`${tile.name}\n${count(tile.lines)} lines`) : {})}
          >
            {tile.label !== 'none' && (
              <span className="monitor-tile-name">
                {tile.type === 'folder' && tile.w >= ICON_ROOM && <FolderIcon />}
                {tile.name}
              </span>
            )}
            {!frame && tile.label === 'full' && (
              <span className="monitor-tile-lines">{count(tile.lines)}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
