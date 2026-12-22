// Settings › Appearance's first group (V119, decisions 1259–1261): what stands behind the glass, one of
// Symbiote's pictures, one of the person's own or none, and the glass from clear to tinted. Each is
// shown at once, in this window and in every other of this machine's.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  BACKGROUNDS,
  setOwnBackground,
  tileOf,
  tryAppearance,
  useAppearance,
  type Appearance,
} from '../shell/appearance.js';
import { ownCopies, pictureIn } from './own-background.js';
import { Group, Row } from './SettingsSection.js';

/** A background as a small picture of the window over it, in the glass as it is set. */
function Tile({
  id,
  name,
  own,
  picked,
  onPick,
}: {
  id: string;
  name: string;
  own?: number | undefined;
  picked: boolean;
  onPick: () => void;
}) {
  const pictures =
    id === 'none'
      ? undefined
      : ({
          '--dark': `url("${tileOf(id, 'dark', own)}")`,
          '--light': `url("${tileOf(id, 'light', own)}")`,
        } as CSSProperties);
  return (
    <button type="button" className="wall-choice" aria-pressed={picked} onClick={onPick}>
      <span
        className={pictures ? 'wall-picture' : 'wall-picture none'}
        style={pictures}
        aria-hidden
      >
        <span className="wall-window">
          <i />
          <b />
        </span>
      </span>
      {name}
    </button>
  );
}

export function BackgroundPart({
  onChange,
  onRefused,
}: {
  /** Shows a change and keeps it. */
  onChange: (change: Partial<Appearance>) => void;
  /** Why the person's picture could not be used; null as another is tried. */
  onRefused: (why: string | null) => void;
}) {
  const { background, own, glass } = useAppearance();
  const input = useRef<HTMLInputElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const [dropping, setDropping] = useState(false);
  const [busy, setBusy] = useState(false);
  const solid = matchMedia('(prefers-reduced-transparency: reduce)').matches;

  const use = async (picture: File) => {
    onRefused(null);
    setBusy(true);
    try {
      await setOwnBackground(await ownCopies(picture));
    } catch (error) {
      onRefused((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const latest = useRef(use);
  latest.current = use;

  // A picture dropped anywhere on the page, or pasted while no field has the keys.
  useEffect(() => {
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDropping(true);
    };
    const onDragLeave = (event: DragEvent) => {
      if (event.relatedTarget === null) setDropping(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDropping(false);
      const picture = pictureIn(event.dataTransfer?.files);
      if (picture) void latest.current(picture);
    };
    const onPaste = (event: ClipboardEvent) => {
      const picture = pictureIn(event.clipboardData?.files);
      if (!picture) return;
      event.preventDefault();
      void latest.current(picture);
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('paste', onPaste);
    };
  }, []);

  // The input's own `change` comes once the knob is let go; React's onChange at every step on the way.
  const keep = useRef(onChange);
  keep.current = onChange;
  useEffect(() => {
    const knob = slider.current;
    if (!knob) return;
    const onLetGo = () => keep.current({ glass: Number(knob.value) });
    knob.addEventListener('change', onLetGo);
    return () => knob.removeEventListener('change', onLetGo);
  }, []);

  const tiles = [
    ...BACKGROUNDS,
    ...(own === undefined ? [] : [{ id: 'own', name: 'Your picture' }]),
    { id: 'none', name: 'None' },
  ];
  return (
    <Group note={solid && 'Your system asks for less transparency, so the window is solid.'}>
      <Row
        name="Background"
        about="One of these, or a picture of your own: choose it, drop it here or paste it"
        className={`wall-row${dropping ? ' dropping' : ''}`}
        under={
          <div className="wall-choices">
            {tiles.map(({ id, name }) => (
              <Tile
                key={id}
                id={id}
                name={name}
                own={own}
                picked={background === id}
                onPick={() => onChange({ background: id })}
              />
            ))}
          </div>
        }
      >
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          Choose Picture…
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const picture = event.target.files?.[0];
            // Chosen again, the same file is a change too.
            event.target.value = '';
            if (picture) void use(picture);
          }}
        />
      </Row>
      <Row
        name="Glass"
        id="glass-name"
        about="How much of the background shows through"
        className="glass-row"
      >
        <span className="slider-ends">
          <span aria-hidden="true">Clear</span>
          <input
            ref={slider}
            className="slider"
            type="range"
            min={0}
            max={100}
            value={glass}
            disabled={solid || background === 'none'}
            aria-labelledby="glass-name"
            aria-valuetext={`${glass} % tinted`}
            style={{ '--at': glass / 100 } as CSSProperties}
            onChange={(event) => tryAppearance({ glass: Number(event.target.value) })}
          />
          <span aria-hidden="true">Tinted</span>
        </span>
      </Row>
    </Group>
  );
}
