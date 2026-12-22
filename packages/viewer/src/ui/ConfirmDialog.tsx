import type { ReactNode } from 'react';
import { glassRim } from './glass-rim.js';
import { SymbioteMark } from './icons.js';

/**
 * A question before something is lost, as the Mac asks it (N1c; V119): Symbiote's mark, the question,
 * what happens, staying at the left and going on at the right. Staying has the focus; Escape stays.
 * The browser's `confirm` is headed by the page's address ("127.0.0.1:<port> says").
 */
export function ConfirmDialog({
  question,
  detail,
  leave,
  stay = 'Stay',
  danger = true,
  busy = false,
  onLeave,
  onStay,
}: {
  question: string;
  detail: ReactNode;
  /** What the button that goes on says. */
  leave: string;
  /** What the button that goes back says. */
  stay?: string;
  /** Something is lost: its button in red. */
  danger?: boolean;
  busy?: boolean;
  onLeave: () => void;
  onStay: () => void;
}) {
  return (
    <div className="dialog-backdrop">
      <div
        ref={glassRim}
        className="dialog alert over"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-question"
        aria-describedby="confirm-detail"
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          onStay();
        }}
      >
        <SymbioteMark size={56} />
        <h2 id="confirm-question">{question}</h2>
        <p id="confirm-detail">{detail}</p>
        <div className="alert-buttons">
          <button type="button" className="button secondary" autoFocus onClick={onStay}>
            {stay}
          </button>
          <button
            type="button"
            className={danger ? 'button danger' : 'button'}
            disabled={busy}
            onClick={onLeave}
          >
            {leave}
          </button>
        </div>
      </div>
    </div>
  );
}
