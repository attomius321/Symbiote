// Turning Hive on (HV4; V92, decision 872): always asked first, with what Hive checks before it
// starts, read while the question is open; the question folds into its Mind and Hive's look opens
// from it (874). One way for Settings' Hive page and Live's head with Hive off (V112e, decision
// 1182), as `TurnOffHive` is for Settings and the Overview.
import { useState } from 'react';
import type { HiveState } from '@symbiote/core';
import { setHive } from '../shell/hive.js';
import { getJson } from '../ui/http.js';
import { HexagonIcon } from '../ui/icons.js';
import { HiveQuestion } from './HiveQuestion.js';

/** Turn on Hive: its section's filled button; `onError` hears why it could not, and the page says it. */
export function TurnOnHive({
  label,
  onError,
  onAsking,
}: {
  label: string;
  onError: (error: string | null) => void;
  /** The question opened, with what it read (Settings shows its check from it), or closed. */
  onAsking?: (state: HiveState | null) => void;
}) {
  const [asking, setAsking] = useState(false);
  const [state, setState] = useState<HiveState | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = async () => {
    onError(null);
    setState(null);
    setAsking(true);
    const read = await getJson<HiveState>('/api/hive/state').catch((): HiveState => ({
      on: false,
      normal: [],
      flight: [],
    }));
    setState(read);
    onAsking?.(read);
  };

  const turnOn = async () => {
    setBusy(true);
    onError(null);
    try {
      // The question closes once the arrival no longer draws it.
      await setHive(true, { then: () => setAsking(false) });
    } catch (failed) {
      onError(`Hive mode could not be turned on: ${(failed as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="button" disabled={busy} onClick={() => void ask()}>
        <HexagonIcon />
        {label}
      </button>
      {asking && (
        <HiveQuestion
          busy={busy}
          state={state}
          onTurnOn={() => void turnOn()}
          onCancel={() => {
            setAsking(false);
            onAsking?.(null);
          }}
        />
      )}
    </>
  );
}
