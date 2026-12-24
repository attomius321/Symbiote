import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CheckSetting, PromptKey, PromptSetting, PromptSettings } from '@symbiote/core';
import { PageSidebar } from '../shell/PageSidebar.js';
import { useHive } from '../shell/hive.js';
import { useShell } from '../shell/shell-context.js';
import { FindField, Reading } from '../ui/Nothing.js';
import { getJson, postJson } from '../ui/http.js';
import { ChevronIcon } from '../ui/icons.js';
import { AdvisorPage, AgentPage } from './AgentPage.js';
import { AppearancePage } from './AppearancePage.js';
import { ChecksPage, type ChecksNotice } from './ChecksPage.js';
import { HivePage } from './HivePage.js';
import { LibraryPage } from './LibraryPage.js';
import { type Notice, PromptEditor } from './PromptEditor.js';
import {
  Group,
  Row,
  SettingsAlert,
  SettingsFrameContext,
  SettingsSection,
  type SettingsFrame,
} from './SettingsSection.js';
import { StartConfirm } from './StartConfirm.js';
import { WorkspaceAgentsPage } from './WorkspaceAgentsPage.js';
import { agentSettings } from './agent-settings.js';
import { checksEdited } from './checks.js';
import {
  APPEARANCE,
  CHECKS,
  WORKSPACE_AGENTS,
  HIVE,
  LIBRARY,
  filterNav,
  foldOpen,
  gitNote,
  isEdited,
  keptNote,
  markOf,
  promptOfUrl,
  settingsNav,
  agentName,
  type EntryKey,
  type NavEntry,
  type NavFold,
} from './settings.js';

const API = '/api/settings/prompts';
const CHECKS_API = '/api/settings/checks';

/** The groups of prompts folded or opened by the person, kept in this browser. */
const FOLDS_KEY = 'symbiote.viewer.settings-folds';

function readFolds(): Record<string, boolean> {
  try {
    const kept = JSON.parse(window.localStorage.getItem(FOLDS_KEY) ?? '{}') as unknown;
    return kept && typeof kept === 'object' ? (kept as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function keepFolds(folds: Record<string, boolean>) {
  try {
    window.localStorage.setItem(FOLDS_KEY, JSON.stringify(folds));
  } catch {
    // Kept for this page only: the browser keeps nothing here.
  }
}

/** The list's mark for an entry, by `markOf`. */
const MARKS = { unsaved: 'Not saved', warning: 'Not used', changed: 'Changed' } as const;

/** The drafts without `key`'s. */
const without = (drafts: Partial<Record<PromptKey, string>>, key: PromptKey) =>
  Object.fromEntries(Object.entries(drafts).filter(([k]) => k !== key)) as typeof drafts;

/**
 * Settings (V28b): every agent's prompts, Symbiote's until the project changes them, and the
 * settings that are not prompts. A change is saved in `symbiote/config.json`; unsaved drafts are
 * kept while another section is open, and leaving the page with one asks first. The list
 * (fix/settings-page) is by what is set, in both modes, in the sidebar's place with a field that
 * finds in it (V119, decision 1254): This repository (the checks, one for the merger and Hive; Hive
 * Mode), Agents (each one section: its model, its effort, its prompts), Prompts in groups that fold,
 * This machine's Skill Library (SK1) and Appearance (V51). The settings that are not prompts are
 * listed even when the prompts cannot be read.
 */
export function SettingsPage({
  asked,
  visit,
  from,
  onBack,
}: {
  /** The section its address names. */
  asked?: string | undefined;
  /** Counts the ways here: the same section may be asked for again. */
  visit: number;
  /** The page before Settings, by its name. */
  from: string;
  /** To it. */
  onBack: () => void;
}) {
  const [settings, setSettings] = useState<PromptSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<EntryKey | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<PromptKey, string>>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  // The check (fix/settings-page): read with the prompts, its draft kept as theirs.
  const [checks, setChecks] = useState<CheckSetting | null>(null);
  const [checksError, setChecksError] = useState<string | null>(null);
  const [checksDraft, setChecksDraft] = useState<string[] | undefined>(undefined);
  const [checksNotice, setChecksNotice] = useState<ChecksNotice | null>(null);
  const [query, setQuery] = useState('');
  const [folds, setFolds] = useState(readFolds);
  const hive = useHive();

  const loadChecks = useCallback(async () => {
    try {
      setChecks(await getJson<CheckSetting>(CHECKS_API));
      setChecksError(null);
    } catch (failed) {
      setChecksError(`The checks could not be read: ${(failed as Error).message}`);
    }
  }, []);
  // Every save changes the config file: both reads again, or the next save is refused as stale.
  const load = useCallback(async () => {
    void loadChecks();
    try {
      const read = await getJson<PromptSettings>(API);
      setSettings(read);
      setError(null);
      return read;
    } catch (failed) {
      setError(`The prompts could not be read: ${(failed as Error).message}`);
      return null;
    }
  }, [loadChecks]);
  // Read when the page opens: Hive mode's own state, not a dependency (its group follows below).
  const hiveAtOpen = useRef(hive);
  useEffect(() => {
    void load().then((read) => {
      const keys = settingsNav(read?.prompts ?? null, { hive: hiveAtOpen.current }).flatMap((s) => [
        ...s.entries.map((e) => e.key),
        ...s.folds.flatMap((f) => f.entries.map((e) => e.key)),
      ]);
      setOpen(promptOfUrl<EntryKey>(window.location.search, keys));
    });
  }, [load]);

  const sections = useMemo(
    () => settingsNav(settings?.prompts ?? null, { hive, alpha: hive }),
    [settings, hive],
  );
  const shown = useMemo(() => filterNav(sections, query), [sections, query]);
  // The list scrolls when it is taller than the window: the entry open, from the address, is
  // scrolled to; one clicked is in view already.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, sections]);
  const edited = useMemo(
    () => settings?.prompts.filter((p) => isEdited(p, drafts[p.key])).map((p) => p.key) ?? [],
    [settings, drafts],
  );
  const checksChanged = checksEdited(checks?.commands ?? checks?.found?.commands, checksDraft);
  const unsaved = edited.length + (checksChanged ? 1 : 0);
  // Leaving with an unsaved change asks first: closing or reloading the page (the browser asks),
  // and going elsewhere in the shell (V29a), which does not load another page.
  const setLeaveGuard = useShell()?.setLeaveGuard;
  useEffect(() => {
    if (unsaved === 0) return;
    const onLeave = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onLeave);
    setLeaveGuard?.({
      question: 'Leave Settings?',
      detail: `${unsaved === 1 ? 'A change is' : `${unsaved} changes are`} not saved.`,
    });
    return () => {
      window.removeEventListener('beforeunload', onLeave);
      setLeaveGuard?.(null);
    };
  }, [unsaved, setLeaveGuard]);

  const show = (key: EntryKey) => {
    setOpen(key);
    setNotice((current) => (current?.key === key ? current : null));
    // The check is read again as it opens: another page's save changed the file's version.
    if (key === CHECKS) void loadChecks();
    window.history.replaceState(null, '', `?prompt=${encodeURIComponent(key)}`);
  };
  // Another section asked for while the page is open (⌘K's, a link's).
  const shownAt = useRef(visit);
  useEffect(() => {
    if (visit === shownAt.current) return;
    shownAt.current = visit;
    const keys = sections.flatMap((s) => [...s.entries, ...s.folds.flatMap((f) => f.entries)]);
    const entry = keys.find((e) => e.key === asked);
    if (entry) show(entry.key);
  });
  const fold = (group: string, isOpen: boolean) =>
    setFolds((all) => {
      const next = { ...all, [group]: !isOpen };
      keepFolds(next);
      return next;
    });

  const save = async (prompt: PromptSetting, text: string | null) => {
    if (!settings) return;
    setBusy(true);
    try {
      const next = await postJson<PromptSettings>(API, {
        key: prompt.key,
        text,
        version: settings.version,
      });
      setSettings(next);
      setDrafts((all) => without(all, prompt.key));
      setNotice({
        key: prompt.key,
        text: `${text === null ? 'Symbiote’s text again.' : 'Saved.'} ${gitNote(next)}`,
      });
      void loadChecks();
    } catch (failed) {
      const message = (failed as Error).message;
      setNotice({
        key: prompt.key,
        text: message,
        error: true,
        ...(message.includes('changed since') ? { stale: true } : {}),
      });
    } finally {
      setBusy(false);
    }
  };

  const saveChecks = async (commands: string[] | null) => {
    if (!checks) return;
    setBusy(true);
    try {
      const next = await postJson<CheckSetting>(CHECKS_API, { commands, version: checks.version });
      setChecks(next);
      setChecksDraft(undefined);
      setChecksNotice({
        text:
          commands === null
            ? next.found
              ? `Reset. Symbiote runs the checks it finds in ${next.found.source}.`
              : 'Reset. None are found, so a merge waits for you to land it.'
            : `Saved. The next merge${hive ? ' and Hive’s next check run' : ' runs'} ${
                commands.length === 1 ? 'it' : `these ${commands.length} commands`
              }.`,
      });
      // The prompts' version too: the file changed.
      void load();
    } catch (failed) {
      const message = (failed as Error).message;
      setChecksNotice({
        text: message,
        error: true,
        ...(message.includes('changed since') ? { stale: true } : {}),
      });
    } finally {
      setBusy(false);
    }
  };

  const current = sections
    .flatMap((s) => [...s.entries, ...s.folds.flatMap((f) => f.entries)])
    .find((e) => e.key === open);
  const prompts = current?.prompts ?? [];
  const file = settings && (
    <Group title="This file">
      <Row name="Kept in" about={keptNote(settings.git, 'the prompts')}>
        <span className="settings-file">{settings.file}</span>
      </Row>
    </Group>
  );
  const editor = (prompt: PromptSetting, name: string, more: { part?: true; file?: ReactNode }) => (
    <PromptEditor
      key={prompt.key}
      prompt={prompt}
      name={name}
      {...more}
      draft={drafts[prompt.key]}
      busy={busy}
      notice={notice?.key === prompt.key ? notice : null}
      onDraft={(text) => setDrafts((all) => ({ ...all, [prompt.key]: text }))}
      onDiscard={() => setDrafts((all) => without(all, prompt.key))}
      onSave={(text) => void save(prompt, text)}
      onLoad={() => void load().then(() => setNotice(null))}
    />
  );

  /** An entry's row: its name, and at its end Hive Mode's On or Off, or its mark. */
  const entryRow = (entry: NavEntry) => {
    const mark =
      entry.key === CHECKS
        ? checksChanged
          ? 'unsaved'
          : checks && !checks.commands && !checks.found
            ? 'warning'
            : null
        : markOf(entry.prompts, edited);
    return (
      <li key={entry.key}>
        <button
          type="button"
          className="list-row"
          // Picked, it closes the sidebar where that lies over the page (WindowFrame).
          data-go=""
          aria-current={entry.key === open ? 'true' : undefined}
          // Hive Mode's name, and "on" while it is: Off, the default, is its word at the end alone.
          {...(entry.key === HIVE ? { 'aria-label': hive ? 'Hive Mode, on' : 'Hive Mode' } : {})}
          onClick={() => show(entry.key)}
        >
          <span className="list-name">{entry.name}</span>
          {entry.key === HIVE ? (
            // On is Hive's red word here, as beside the project's name: the arrival lights it last.
            <span className={`list-end${hive ? ' hive-word' : ''}`} aria-hidden="true">
              {hive ? 'On' : 'Off'}
            </span>
          ) : (
            mark && (
              <span className={`list-end settings-mark ${mark}`}>
                {entry.key === CHECKS && mark === 'warning' ? 'None' : MARKS[mark]}
              </span>
            )
          )}
        </button>
      </li>
    );
  };
  /** A group of prompts: its name a button that folds it, its count and mark while folded. */
  const foldOf = (group: NavFold) => {
    const isOpen = foldOpen(group, { open, kept: folds, query });
    const mark = markOf(
      group.entries.flatMap((e) => e.prompts),
      edited,
    );
    const id = `settings-fold-${group.group.toLowerCase().replace(/\W+/g, '-')}`;
    return (
      <section key={group.group} className="settings-fold" aria-label={group.group}>
        <button
          type="button"
          className="list-row settings-fold-head"
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={() => fold(group.group, isOpen)}
        >
          <span className="list-name">
            {group.group}
            <ChevronIcon open={isOpen} />
          </span>
          {!isOpen && mark && (
            <span className={`list-end settings-mark ${mark}`}>{MARKS[mark]}</span>
          )}
          <span className="list-end">{group.entries.length}</span>
        </button>
        {isOpen && <ul id={id}>{group.entries.map(entryRow)}</ul>}
      </section>
    );
  };

  const warning = settings?.warning;
  const frame = useMemo<SettingsFrame>(
    () => ({
      back: { label: `Back to ${from}`, onBack },
      alerts: (error !== null || warning !== undefined) && (
        <>
          {error && <SettingsAlert error>{error}</SettingsAlert>}
          {warning && <SettingsAlert>{warning}</SettingsAlert>}
        </>
      ),
    }),
    [from, onBack, error, warning],
  );

  /** The section picked. */
  const section = () => {
    if (!current)
      return (
        <SettingsSection label="Settings" reading={<Reading>Reading the settings…</Reading>} />
      );
    // A save of theirs changes the file: the prompts' version is read again, or their next save
    // would be refused as changed since.
    const reread = () => void load();
    switch (current.key) {
      case CHECKS:
        return (
          <ChecksPage
            setting={checks}
            error={checksError}
            hive={hive}
            draft={checksDraft}
            busy={busy}
            notice={checksNotice}
            onDraft={(commands) => {
              setChecksDraft(commands);
              setChecksNotice(null);
            }}
            onDiscard={() => setChecksDraft(undefined)}
            onSave={(commands) => void saveChecks(commands)}
            onLoad={() => void loadChecks().then(() => setChecksNotice(null))}
            onSaved={reread}
          />
        );
      case APPEARANCE:
        return <AppearancePage />;
      case HIVE:
        return <HivePage onChecks={() => show(CHECKS)} />;
      case LIBRARY:
        return <LibraryPage name={current.name} />;
      case WORKSPACE_AGENTS:
        return <WorkspaceAgentsPage name={current.name} onSaved={reread} />;
      case 'advisor':
        return (
          <AdvisorPage name={current.name} onSaved={reread}>
            {prompts.map((prompt) => editor(prompt, 'Instructions', { part: true, file }))}
          </AdvisorPage>
        );
    }
    if (current.agent) {
      const name = agentName(current.agent, hive);
      return (
        <AgentPage
          key={current.key}
          name={name}
          settings={agentSettings(current.agent, hive)}
          file={file}
          onSaved={reread}
          {...(current.agent === 'Nucleus' ? { rows: <StartConfirm name={name} /> } : {})}
          {...(current.agent === 'Reviewer'
            ? {
                // Its model and effort are set with Hive's limits (V92, decision 870).
                levels: (
                  <Row name="Model and effort" about="With the running reviewer, in Hive mode">
                    <a
                      className="button secondary"
                      href={`?prompt=${HIVE}`}
                      // Settings' own, not the shell's: no page is left, so nothing is asked.
                      target="_self"
                      onClick={(event) => {
                        event.preventDefault();
                        show(HIVE);
                      }}
                    >
                      Open Hive Mode
                    </a>
                  </Row>
                ),
              }
            : {})}
        >
          {prompts.map((prompt) =>
            editor(prompt, prompt.key === 'hive.reviewer' ? 'Instructions' : prompt.title, {
              part: true,
            }),
          )}
        </AgentPage>
      );
    }
    return prompts[0] && editor(prompts[0], current.name, { file });
  };

  return (
    <SettingsFrameContext.Provider value={frame}>
      <PageSidebar
        label="Settings"
        head={
          <div className="settings-find">
            <FindField>
              <input
                type="search"
                aria-label="Find a setting"
                placeholder="Search"
                value={query}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape' || query === '') return;
                  event.preventDefault();
                  setQuery('');
                }}
              />
            </FindField>
          </div>
        }
      >
        <div ref={list} className="settings-list">
          {(settings || error) &&
            shown.map((section) => (
              <section key={section.name} aria-label={section.name}>
                <h2 className="list-group">{section.name}</h2>
                {section.entries.length > 0 && <ul>{section.entries.map(entryRow)}</ul>}
                {section.folds.map(foldOf)}
              </section>
            ))}
          {shown.length === 0 && (
            <p className="settings-none" role="status">
              No setting matches “{query.trim()}”.
            </p>
          )}
        </div>
      </PageSidebar>
      {section()}
    </SettingsFrameContext.Provider>
  );
}
