// Turning Hive off (HV4, decision 771): asked first while Hive's work is in flight, saying what
// happens to each workspace and, since HV13b, to the issues in its queue (1112); at once otherwise.
// While Alpha Ceph is busy, the question says why it cannot turn off yet (decision 1152). One way
// for Settings' Hive page and the Overview's head (V91).
import { useState } from 'react';
import type { HiveState } from '@symbiote/core';
import { setHive } from '../shell/hive.js';
import { getJson } from '../ui/http.js';
import { PowerIcon } from '../ui/icons.js';
import { nameOf, nucleusBusyWords, offHead, offWords, queueOffItems } from './hive-switch.js';
import { glassRim } from '../ui/glass-rim.js';

/**
 * Turn off Hive: a secondary with red words (V88). While Hive's work is in flight it asks first;
 * `onError` hears why it could not, and the page says it.
 */
export function TurnOffHive({
  label,
  icon = false,
  onError,
}: {
  label: string;
  /** Its power icon before the words (the Overview's head). */
  icon?: boolean;
  onError: (error: string | null) => void;
}) {
  const [flight, setFlight] = useState<HiveState | null>(null);
  const [busy, setBusy] = useState(false);

  const turnOff = async () => {
    setBusy(true);
    onError(null);
    try {
      await setHive(false, { then: () => setFlight(null) });
    } catch (failed) {
      onError(`Hive mode could not be turned off: ${(failed as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  /** Unread, it turns off at once, as before. */
  const ask = async () => {
    onError(null);
    const read = await getJson<HiveState>('/api/hive/state').catch((): HiveState => ({
      on: true,
      normal: [],
      flight: [],
    }));
    // HV13b: the issues in the queue are paused too, and said (decision 1112); Alpha Ceph busy
    // keeps Hive on, and is said (1152).
    if (read.flight.length > 0 || queueOffItems(read).length > 0 || read.nucleus) {
      setFlight(read);
    } else await turnOff();
  };

  return (
    <>
      <button type="button" className="button danger" disabled={busy} onClick={() => void ask()}>
        {icon && <PowerIcon />}
        {label}
      </button>
      {flight && (
        <HiveOffQuestion
          busy={busy}
          state={flight}
          onTurnOff={() => void turnOff()}
          onCancel={() => setFlight(null)}
        />
      )}
    </>
  );
}

/**
 * Turning Hive off while its work is in flight asks first (HV4, decision 771): each workspace and
 * what happens to it, then and when Hive is on again. Cancel is focused; Escape and a click
 * beside the dialog cancel.
 */
function HiveOffQuestion({
  busy,
  state,
  onTurnOff,
  onCancel,
}: {
  busy: boolean;
  state: HiveState;
  onTurnOff: () => void;
  onCancel: () => void;
}) {
  const flight = state.flight;
  const queue = queueOffItems(state);
  const nucleus = state.nucleus ? nucleusBusyWords(state.nucleus) : null;
  return (
    <div
      className="dialog-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={glassRim}
        className="dialog hive-off-question over"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="hive-off-question"
        aria-describedby="hive-off-detail"
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          onCancel();
        }}
      >
        <h2 id="hive-off-question">Turn off Hive Mode?</h2>
        {nucleus && (
          <p id={flight.length + queue.length > 0 ? undefined : 'hive-off-detail'}>
            <strong>{nucleus.text}</strong>: {nucleus.detail}. Hive cannot turn off until then.
          </p>
        )}
        {flight.length + queue.length > 0 && (
          <>
            <p id="hive-off-detail">{offHead(flight.length, state)}</p>
            <ul className="hive-off-list">
              {flight.map((w) => (
                <li key={w.branch}>
                  <strong>{nameOf(w)}</strong>: {offWords(w.step, w.request)}.
                </li>
              ))}
              {queue.map((issue) => (
                <li key={issue.name}>
                  <strong>{issue.name}</strong>: {issue.words}.
                </li>
              ))}
            </ul>
          </>
        )}
        <p>
          Alpha Ceph becomes Nucleus again: its conversation starts again. Nothing that was done is
          undone.
        </p>
        <div className="dialog-buttons">
          <button type="button" className="button secondary" autoFocus onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="button danger"
            disabled={busy || nucleus !== null}
            onClick={onTurnOff}
          >
            Turn Off Hive Mode
          </button>
        </div>
      </div>
    </div>
  );
}
