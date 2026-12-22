// Settings' Workspace agents section (V110, decision 1090): the agents' permission mode,
// `agent.permissionMode`, the first choice of every normal-mode start — the Start page's and
// Nucleus's `start_workspace` — unless the start picks its own.
import { useEffect, useState } from 'react';
import type { AgentSetting, PermissionMode } from '@symbiote/core';
import { Help } from '../ui/Help.js';
import { Reading } from '../ui/Nothing.js';
import { getJson, postJson } from '../ui/http.js';
import { useHive } from '../shell/hive.js';
import {
  Column,
  Columns,
  Group,
  SaveSaid,
  SettingsAlert,
  SettingsSection,
} from './SettingsSection.js';
import { PERMISSION_CHOICES, permissionNotes, permissionSaved } from './permission-setting.js';

const API = '/api/settings/agent';

/** The section: each permission mode a radio with what it does under its name, saved when picked. */
export function WorkspaceAgentsPage({
  name,
  onSaved,
}: {
  /** The section's name in the list. */
  name: string;
  /** After a save: the config file changed. */
  onSaved: () => void;
}) {
  const hive = useHive();
  const [setting, setSetting] = useState<AgentSetting | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The mode picked while it is saved: shown at once, the saved one again if the save fails.
  const [picking, setPicking] = useState<PermissionMode | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  useEffect(() => {
    let current = true;
    getJson<AgentSetting>(API)
      .then((read) => current && setSetting(read))
      .catch(
        (failed: unknown) =>
          current &&
          setError(`The permission mode could not be read: ${(failed as Error).message}`),
      );
    return () => {
      current = false;
    };
  }, []);

  const pick = async (mode: PermissionMode) => {
    setPicking(mode);
    try {
      setSetting(await postJson<AgentSetting>(API, { permissionMode: mode }));
      onSaved();
      setNotice({ text: permissionSaved(mode) });
    } catch (failed) {
      setNotice({ text: (failed as Error).message, error: true });
    } finally {
      setPicking(null);
    }
  };
  const shown = picking ?? setting?.permissionMode;

  const file = setting?.file ?? 'symbiote/config.json';
  const notes = setting ? permissionNotes(setting, hive) : [];
  return (
    <SettingsSection
      label={name}
      reading={!setting && !error && <Reading>Reading the permission mode…</Reading>}
    >
      {error && <SettingsAlert error>{error}</SettingsAlert>}
      <Columns>
        <Column>
          <Group
            title="Permissions"
            beside={
              <Help label="About the permission mode">
                <p>
                  Claude Code&apos;s permission mode for every workspace you start: the Start
                  page&apos;s first choice, and Nucleus&apos;s when it names none. A start&apos;s
                  own choice holds for that start only; an agent started again keeps the mode it
                  started in.
                </p>
                <p>
                  Claude Code&apos;s only: Codex runs in its workspace-write sandbox. While Hive
                  mode is on, its workspaces&apos; agents run in Auto. Saved in {file} (
                  <code>agent.permissionMode</code>) when you pick one.
                </p>
              </Help>
            }
            note={
              <>
                {notes.map((note) => (
                  <p key={note}>{note}</p>
                ))}
                {notice && <SaveSaid text={notice.text} error={notice.error} />}
              </>
            }
          >
            <div role="radiogroup" aria-label="Permissions">
              {PERMISSION_CHOICES.map((choice) => (
                <label key={choice.mode} className="group-row settings-mode">
                  {/* Named by the mode; what it does describes it. */}
                  <input
                    type="radio"
                    name="settings-permission-mode"
                    value={choice.mode}
                    aria-label={choice.label}
                    aria-describedby={`settings-mode-${choice.mode}`}
                    checked={shown === choice.mode}
                    disabled={!setting || picking !== null}
                    onChange={() => void pick(choice.mode)}
                  />
                  <span className="group-words">
                    <span className="group-name">{choice.label}</span>
                    <span className="group-about" id={`settings-mode-${choice.mode}`}>
                      {choice.says}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </Group>
        </Column>
      </Columns>
    </SettingsSection>
  );
}
