import { glassRim } from './glass-rim.js';

/**
 * A question before something is lost, in Symbiote's own dialog (N1c): the browser's `confirm` is
 * headed by the page's address ("127.0.0.1:<port> says"). Staying is the default; Escape stays.
 */
export function ConfirmDialog({
  question,
  detail,
  leave,
  stay = 'Stay',
  onLeave,
  onStay,
}: {
  question: string;
  detail: string;
  /** What the button that goes on says. */
  leave: string;
  /** What the default button says, where nothing is left: "Keep It". */
  stay?: string;
  onLeave: () => void;
  onStay: () => void;
}) {
  return (
    <div className="dialog-backdrop">
      <div
        ref={glassRim}
        className="dialog over"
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
        <h2 id="confirm-question">{question}</h2>
        <p id="confirm-detail">{detail}</p>
        <div className="dialog-buttons">
          <button type="button" className="button ghost" onClick={onLeave}>
            {leave}
          </button>
          <button type="button" className="button" autoFocus onClick={onStay}>
            {stay}
          </button>
        </div>
      </div>
    </div>
  );
}
