// A prebuilt agent's section in Settings (V51): its Model and Effort as rows, then its prompts;
// Suggest settings' (V75c), the advisor's on each agent.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AgentLevels } from '@symbiote/core';
import { EffortStepper } from '../workspaces/EffortStepper.js';
import { Help } from '../ui/Help.js';
import { getJson, postJson } from '../ui/http.js';
import { AGENT_NAMES } from '../workspaces/workspaces.js';
import { effortChoices, keptEffort, keptModel, modelChoices } from '../workspaces/run-choices.js';
import {
  Column,
  Columns,
  Group,
  Pair,
  Row,
  SaveSaid,
  SettingsAlert,
  SettingsSection,
} from './SettingsSection.js';
import { ADVISING, ADVISOR, type AgentSettings } from './agent-settings.js';

/**
 * A prebuilt agent's section (fix/scout-merger-scribe-settings): its Model and its Effort as rows
 * (V51), then its prompts (`children`), each its text and what is filled into it.
 */
export function AgentPage({
  name,
  settings,
  onSaved,
  rows,
  levels,
  file,
  children,
}: {
  /** Its name: Nucleus's, Alpha Ceph while Hive mode is on (decision 682). */
  name: string;
  settings: AgentSettings;
  onSaved: () => void;
  /** Its own rows under the Model and Effort: Nucleus's start without a Confirm (NU8). */
  rows?: ReactNode;
  /** In place of its Model and Effort: where they are set (the reviewer's, V92). */
  levels?: ReactNode;
  /** Where all of it is kept, beside how it runs. */
  file: ReactNode;
  children: ReactNode;
}) {
  const title = 'How it runs';
  return (
    <SettingsSection label={name}>
      <Pair>
        {levels ? (
          <Group title={title}>{levels}</Group>
        ) : (
          <AgentRows title={title} settings={settings} onSaved={onSaved}>
            {rows}
          </AgentRows>
        )}
        {file}
      </Pair>
      {children}
    </SettingsSection>
  );
}

/**
 * Suggest settings' section (V75c, decision 556): the advisor's Model and Effort on Claude Code and
 * on Codex, a group each, since it runs on the agent picked on the Start page; then its
 * instructions (`children`).
 */
export function AdvisorPage({
  name,
  onSaved,
  children,
}: {
  /** The section's name in the list. */
  name: string;
  onSaved: () => void;
  children: ReactNode;
}) {
  return (
    <SettingsSection
      label="Workspaces: Suggest settings"
      title={name}
      line="Reads a new workspace's brief and suggests its model, its effort and plan first"
    >
      <Columns>
        {ADVISING.map((kind) => (
          <Column key={kind}>
            <AgentRows title={AGENT_NAMES[kind]} settings={ADVISOR[kind]} onSaved={onSaved} />
          </Column>
        ))}
      </Columns>
      {children}
    </SettingsSection>
  );
}

/**
 * An agent's Model and Effort as a group's rows (V51). Its models and levels are read once for both:
 * a model saved answers with its own levels, and the Effort follows it.
 */
function AgentRows({
  title,
  settings,
  onSaved,
  children,
}: {
  /** The group's name. */
  title: string;
  settings: AgentSettings;
  /** After a save: the config file changed. */
  onSaved: () => void;
  /** The agent's own rows, after these two. */
  children?: ReactNode;
}) {
  const [read, setRead] = useState<AgentLevels | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    getJson<AgentLevels>(`${settings.api}/efforts`)
      .then((answer) => {
        if (current) setRead(answer);
      })
      .catch((failed: unknown) => {
        if (current) {
          setError(
            `${settings.whose} models and levels could not be read: ${(failed as Error).message}`,
          );
        }
      });
    return () => {
      current = false;
    };
  }, [settings]);
  const saved = (answer: AgentLevels) => {
    setRead(answer);
    onSaved();
  };

  // Its agent: Nucleus's and Scribe's (`agent.kind`'s, else Claude Code), the merger's, the
  // advisor's on that agent.
  const agent = read?.agents[0];
  const absent = read !== null && !agent;
  return (
    <Group title={title}>
      {error && <SettingsAlert error>{error}</SettingsAlert>}
      {absent &&
        (settings.missing ? (
          // One of the agents it can run on: without it, it runs on the other.
          <Row name="Model and effort" about={settings.missing} />
        ) : (
          <SettingsAlert>
            {settings.who} needs Claude Code or Codex: neither is installed here.
          </SettingsAlert>
        ))}
      {!absent && (
        <>
          <AgentModel settings={settings} read={read} onSaved={saved} />
          <AgentEffort settings={settings} read={read} onSaved={saved} />
        </>
      )}
      {children}
    </Group>
  );
}

/**
 * A prebuilt agent's effort in the project's config, on a stepper of its agent's levels, saved
 * when the handle is let go: `nucleus.effort` and `scribe.effort`, the level each of their
 * conversations starts at (fix/scout-effort-level, fix/scribe-effort-level); `merge.effort`, the
 * level each merger agent's run is asked at (V46d).
 */
function AgentEffort({
  settings,
  read,
  onSaved,
}: {
  settings: AgentSettings;
  /** The agent's models and levels, null while they are read. */
  read: AgentLevels | null;
  onSaved: (answer: AgentLevels) => void;
}) {
  const { effort: setting } = settings;
  const agent = read?.agents[0];
  const kept = read && agent ? (keptEffort(read.effort, agent) ?? '') : '';
  const [level, setLevel] = useState(kept);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  // On another model (or once read) its levels, and the level kept on them, are that model's. Set
  // here, not by drawing the stepper anew: a new one lost the focus, and a key pressed then reached
  // nothing. On another model the level shown is the person's, if that model lists it: an answer
  // read before their last move would put back what they had just moved from (fix/flaky-e2e-specs).
  const on = read ? `on ${read.model ?? ''}` : 'reading';
  const [shownOn, setShownOn] = useState(on);
  if (on !== shownOn) {
    const next =
      shownOn === 'reading' ? kept : agent ? (keptEffort(level || undefined, agent) ?? '') : '';
    setShownOn(on);
    if (next !== level) {
      setLevel(next);
      setNotice(null);
    }
  }
  // One save after another, in the order they were made.
  const saving = useRef<Promise<void>>(Promise.resolve());

  const name = agent ? AGENT_NAMES[agent.kind] : '';
  const choices = agent ? effortChoices(agent) : [];
  const unlisted =
    read?.effort && agent?.efforts && !agent.efforts.levels.includes(read.effort)
      ? read.effort
      : undefined;
  const commit = (next: string) => {
    saving.current = saving.current.then(async () => {
      try {
        onSaved(await postJson<AgentLevels>(`${settings.api}/effort`, { effort: next || null }));
        setNotice({ text: setting.saved(next || (choices[0]?.label ?? `${name}'s default`)) });
      } catch (failed) {
        setNotice({ text: (failed as Error).message, error: true });
      }
    });
  };

  return (
    <Row
      name="Effort"
      region
      className="settings-effort"
      beside={
        <Help label={`About ${settings.whose} effort`}>
          <p>
            {setting.about}
            {name ? `, from ${name}'s levels` : ''}.{' '}
            {setting.byDefault ?? "Default passes none: the agent's own setting decides."}
          </p>
          <p>
            {setting.also} Saved in {read?.file ?? 'symbiote/config.json'} (
            <code>{setting.key}</code>) when you let go.
          </p>
        </Help>
      }
      under={
        <>
          {agent && !agent.efforts && (
            <SettingsAlert>
              Symbiote cannot read {name}&apos;s effort levels: {setting.atDefault}.
            </SettingsAlert>
          )}
          {unlisted && (
            <SettingsAlert>
              {setting.key} is {unlisted}, which {name} does not list: {setting.atDefault}.
            </SettingsAlert>
          )}
          {notice && <SaveSaid text={notice.text} error={notice.error} />}
        </>
      }
    >
      {choices.length > 0 && (
        <EffortStepper
          label="Effort"
          choices={choices}
          value={level}
          onChange={setLevel}
          onCommit={commit}
        />
      )}
    </Row>
  );
}

/**
 * A prebuilt agent's model in the project's config (V47), a select of its agent's own list, saved
 * when picked: `nucleus.model`, `scribe.model`, `merge.model`.
 */
function AgentModel({
  settings,
  read,
  onSaved,
}: {
  settings: AgentSettings;
  /** The agent's models and levels, null while they are read. */
  read: AgentLevels | null;
  onSaved: (answer: AgentLevels) => void;
}) {
  const { model: setting } = settings;
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  const agent = read?.agents[0];
  const name = agent ? AGENT_NAMES[agent.kind] : '';
  const choices = agent ? modelChoices(agent) : [];
  const value = agent ? (keptModel(read?.model, agent) ?? '') : '';
  const unlisted = read?.model && agent?.models && value === '' ? read.model : undefined;
  const picked = choices.find((c) => c.value === value);
  const pick = async (next: string) => {
    setSaving(true);
    try {
      const answer = await postJson<AgentLevels>(`${settings.api}/model`, {
        model: next || null,
      });
      onSaved(answer);
      const label = choices.find((c) => c.value === next)?.label ?? next;
      setNotice({ text: setting.saved(label) });
    } catch (failed) {
      setNotice({ text: (failed as Error).message, error: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Row
      name="Model"
      region
      beside={
        <Help label={`About ${settings.whose} model`}>
          <p>
            {setting.about}
            {name ? `, from ${name}'s own list` : ''}.{' '}
            {setting.byDefault ??
              "Default passes none of Settings': the first entry says which it is."}
          </p>
          <p>
            The Effort below follows it: its levels are this model&apos;s. Saved in{' '}
            {read?.file ?? 'symbiote/config.json'} (<code>{setting.key}</code>) when you pick one.
          </p>
        </Help>
      }
      about={picked?.description}
      under={
        <>
          {agent && !agent.models && (
            <SettingsAlert>
              Symbiote cannot read {name}&apos;s models: none can be picked here.
            </SettingsAlert>
          )}
          {unlisted && (
            <SettingsAlert>
              {setting.key} is {unlisted}, which {name} does not list: {setting.unlisted}.
            </SettingsAlert>
          )}
          {notice && <SaveSaid text={notice.text} error={notice.error} />}
        </>
      }
    >
      {choices.length > 0 && (
        <select
          aria-label="Model"
          value={value}
          disabled={saving}
          onChange={(event) => void pick(event.target.value)}
        >
          {choices.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      )}
    </Row>
  );
}
