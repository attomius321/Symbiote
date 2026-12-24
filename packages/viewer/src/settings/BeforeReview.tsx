// Settings' two switches on Checks (V120, decision 1311): what agents change is checked before the
// person's review, and the agent adds tests before they read what is left. The project's own words,
// `review.check` and `review.agentFirst`, on unless it says otherwise.
import { useEffect, useId, useState } from 'react';
import type { ToCheckSetting, ToCheckSettingChange } from '@symbiote/core';
import { getJson, postJson } from '../ui/http.js';
import { Group, Row, SaveSaid, Switch, Warned } from './SettingsSection.js';

const API = '/api/settings/to-check';

/** The switches as a group; nothing where the server has none. `onSaved`: the file changed. */
export function BeforeReview({ onSaved }: { onSaved: () => void }) {
  const [setting, setSetting] = useState<ToCheckSetting | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checkId = useId();
  const firstId = useId();
  useEffect(() => {
    let current = true;
    getJson<ToCheckSetting>(API)
      .then((read) => current && setSetting(read))
      // No setting here (an older server): no group.
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, []);
  if (!setting) return null;

  const turn = async (change: ToCheckSettingChange) => {
    setSaving(true);
    setError(null);
    try {
      setSetting(await postJson<ToCheckSetting>(API, change));
      onSaved();
    } catch (failed) {
      setError((failed as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Group title="Before your review" note={error && <SaveSaid text={error} error />}>
      <Row
        id={checkId}
        name="Check what agents change"
        about="Symbiote breaks the new code on purpose and runs the tests. Your review opens on what no test noticed."
        under={
          setting.why !== undefined && (
            <div className="group-about">
              <Warned>Not on this machine. {setting.why}</Warned>
            </div>
          )
        }
      >
        <Switch
          labelledBy={checkId}
          on={setting.check}
          disabled={saving}
          onTurn={(check) => void turn({ check })}
        />
      </Row>
      <Row
        id={firstId}
        name="Let the agent add tests first"
        about="It gets that list once, and adds a test for each or says why it needs none. You read what is left."
      >
        <Switch
          labelledBy={firstId}
          on={setting.agentFirst}
          disabled={saving || !setting.check}
          onTurn={(agentFirst) => void turn({ agentFirst })}
        />
      </Row>
    </Group>
  );
}
