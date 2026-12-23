import { BackIcon } from './icons.js';
import { tip } from './tip.js';

/** Out of what was opened from somewhere else: its address, or what goes back where there is none for
 * it. `keys`: what does the same. */
export type Back =
  { label: string; onBack: () => void; keys?: string } | { label: string; href: string };

/**
 * The way back, the same everywhere (fix/settings-back, decision 1292): an arrow and, in words, where
 * it goes ("Back to Git", "All issues"). Never the arrow alone: it does not say what is left.
 */
export function BackButton({ back, autoFocus }: { back: Back; autoFocus?: boolean }) {
  const words = (
    <>
      <BackIcon />
      <span>{back.label}</span>
    </>
  );
  // `data-go`: from the sidebar open over the page, it closes it too (WindowFrame.tsx).
  return 'href' in back ? (
    <a className="back-button" href={back.href} {...tip(back.label, { side: 'bottom' })}>
      {words}
    </a>
  ) : (
    <button
      type="button"
      className="back-button"
      data-go=""
      autoFocus={autoFocus}
      {...tip(back.label, { side: 'bottom', keys: back.keys })}
      onClick={back.onBack}
    >
      {words}
    </button>
  );
}
