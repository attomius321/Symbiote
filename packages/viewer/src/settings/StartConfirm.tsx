// Settings' switch on Nucleus's page (NU8, decision 786): its start_workspace without the person's
// Confirm. Only the person sets it, here; on and fixed while Hive mode is on (decision 783).
import { useEffect, useId, useState } from 'react';
import { getJson, postJson } from '../ui/http.js';
import { Row, SaveSaid, Switch } from './SettingsSection.js';
import { startConfirmNote, type StartConfirmState } from './start-confirm.js';

const API = '/api/nucleus/start-confirm';

/** The switch as a row under Nucleus's Model and Effort; nothing where the server has none. */
export function StartConfirm({ name }: { name: string }) {
  const [state, setState] = useState<StartConfirmState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  useEffect(() => {
    let current = true;
    getJson<StartConfirmState>(API)
      .then((read) => current && setState(read))
      // No setting here (`symbiote pr`, an older server): no row.
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);
  if (!state) return null;

  const turn = async (on: boolean) => {
    setSaving(true);
    setError(null);
    try {
      setState(await postJson<StartConfirmState>(API, { on }));
    } catch (failed) {
      setError((failed as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Row
      id={id}
      className="settings-start-confirm"
      name="Start workspaces without a Confirm"
      about={startConfirmNote(state, name)}
      under={error && <SaveSaid text={error} error />}
    >
      <Switch
        labelledBy={id}
        on={state.withoutConfirm}
        disabled={state.hive || saving}
        onTurn={(on) => void turn(on)}
      />
    </Row>
  );
}
