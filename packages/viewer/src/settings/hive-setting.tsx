// What the groups of Hive Mode's section share (V92, decision 870; V119): a group that says under
// its rows what its last save did, a setting read and changed at Hive's server, and the two selects
// of a model and an effort.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AgentLevels } from '@symbiote/core';
import { useHive } from '../shell/hive.js';
import { getJson, postJson } from '../ui/http.js';
import { effortChoices, keptEffort, keptModel, modelChoices } from '../workspaces/run-choices.js';
import { Group, SaveSaid } from './SettingsSection.js';

/** What a save did, or why it could not: one line for the section, in the group it was made in. */
export interface Said {
  group: string;
  text: string;
  error?: boolean;
}

/** Says a line under the group the caller's rows are in. */
type Say = (text: string, error?: boolean) => void;
const SayContext = createContext<Say>(() => undefined);

/** A group of Hive's settings, by its name; its note, and what was said in it, under its rows. */
export function HiveGroup({
  title,
  note,
  said,
  onSaid,
  children,
}: {
  title: string;
  note?: string;
  said: Said | null;
  onSaid: (said: Said) => void;
  children: ReactNode;
}) {
  const say = useCallback<Say>(
    (text, error = false) => onSaid({ group: title, text, error }),
    [title, onSaid],
  );
  const own = said?.group === title ? said : null;
  return (
    <SayContext.Provider value={say}>
      <Group
        title={title}
        role="group"
        note={
          (note !== undefined || own) && (
            <>
              {note && <p>{note}</p>}
              {own && <SaveSaid text={own.text} error={own.error} />}
            </>
          )
        }
      >
        {children}
      </Group>
    </SayContext.Provider>
  );
}

/**
 * One of Hive's settings as its server has it: read at first, and again as Hive turns on or off.
 * `save` posts a change, whose answer is the setting as it is now; what it did, or why not, is said
 * under the group.
 */
export function useHiveSetting<T>(path: string) {
  const say = useContext(SayContext);
  const hive = useHive();
  const [setting, setSetting] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    getJson<T>(path)
      .then((read) => live && setSetting(read))
      .catch((failed: unknown) => live && say((failed as Error).message, true));
    return () => {
      live = false;
    };
  }, [path, hive, say]);

  const save = async (
    change: unknown,
    said: (answer: T) => string,
    {
      to = path,
      what,
    }: {
      /** Where it is posted, when not where it is read. */
      to?: string;
      /** What could not be set, before why: "The label watch". */
      what?: string;
    } = {},
  ): Promise<T | null> => {
    setBusy(true);
    try {
      const answer = await postJson<T>(to, change);
      setSetting(answer);
      say(said(answer));
      return answer;
    } catch (failed) {
      const why = (failed as Error).message;
      say(what ? `${what} could not be set: ${why}` : why, true);
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { setting, busy, save };
}

/**
 * A model's and an effort's selects of Claude Code's own models and levels (the running reviewer's,
 * the classifier's), saved when picked; short, as a row's: "Opus 5.5 (default)".
 */
export function LevelSelects({
  read,
  busy,
  onSave,
}: {
  read: AgentLevels | null;
  busy: boolean;
  onSave: (what: 'model' | 'effort', value: string, label: string) => void;
}) {
  const agent = read?.agents[0];
  if (!agent) return null;
  const short = (choices: { value: string; label: string }[]) =>
    choices.map((c, i) => {
      const named = i === 0 ? /\(([^)]+)\)$/.exec(c.label)?.[1] : undefined;
      const label = i === 0 ? (named ? `${named} (default)` : 'Default') : c.label;
      return { value: c.value, label: label.charAt(0).toUpperCase() + label.slice(1) };
    });
  const selects = [
    {
      what: 'model',
      label: 'Model',
      choices: short(modelChoices(agent)),
      value: keptModel(read.model, agent),
    },
    {
      what: 'effort',
      label: 'Effort',
      choices: short(effortChoices(agent)),
      value: keptEffort(read.effort, agent),
    },
  ] as const;
  return selects
    .filter(({ choices }) => choices.length > 0)
    .map(({ what, label, choices, value }) => (
      <select
        key={what}
        aria-label={label}
        value={value ?? ''}
        disabled={busy}
        onChange={(event) => {
          const picked = event.target.value;
          onSave(what, picked, choices.find((c) => c.value === picked)?.label ?? picked);
        }}
      >
        {choices.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </select>
    ));
}
