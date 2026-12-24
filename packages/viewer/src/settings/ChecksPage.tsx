import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { CheckSetting } from '@symbiote/core';
import { ConfirmDialog } from '../ui/ConfirmDialog.js';
import { Help } from '../ui/Help.js';
import { Reading } from '../ui/Nothing.js';
import { ArrowDownIcon, ArrowUpIcon, MinusIcon, PlusIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { BeforeReview } from './BeforeReview.js';
import { checksEdited, checksProblem, cleanCommands, foundButton, movedTo } from './checks.js';
import { keptNote } from './settings.js';
import {
  Column,
  Columns,
  Group,
  Row,
  SaveSaid,
  SettingsAlert,
  SettingsSection,
  Warned,
} from './SettingsSection.js';

/** What the page says after a save or a reset. */
export interface ChecksNotice {
  text: string;
  error?: boolean;
  /** The file changed since it was read (409): read it again, the draft kept. */
  stale?: boolean;
}

/**
 * Checks (fix/settings-page; V119's list box): the check the merger runs before a merge lands and
 * Hive on every commit — one for both modes — as commands run in order, saved as `merge.checks`.
 * Without one, the check Symbiote finds is shown in its place, and Reset gives it back. The commands
 * are typed in place; +, − and the arrows under them act on the one picked.
 */
export function ChecksPage({
  setting,
  error,
  hive,
  draft,
  busy,
  notice,
  onDraft,
  onDiscard,
  onSave,
  onLoad,
  onSaved,
}: {
  /** As read; null while it is read, or when it could not be (`error`). */
  setting: CheckSetting | null;
  error: string | null;
  hive: boolean;
  draft: string[] | undefined;
  busy: boolean;
  notice: ChecksNotice | null;
  onDraft: (commands: string[]) => void;
  onDiscard: () => void;
  /** The commands to save; null removes `merge.checks`, for the one Symbiote finds. */
  onSave: (commands: string[] | null) => void;
  onLoad: () => void;
  /** A switch of the page saved in the same file: its version is read again. */
  onSaved: () => void;
}) {
  const [resetting, setResetting] = useState(false);
  /** The command picked: the one the buttons under the list act on. */
  const [picked, setPicked] = useState<number | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const set = setting?.commands;
  const found = setting?.found;
  // The rows: the draft, else the check in use; one empty row when there is none.
  const base = set ?? found?.commands;
  const rows = draft ?? (base && base.length > 0 ? base : ['']);
  const edited = checksEdited(base, draft);
  const problem = edited ? checksProblem(rows) : null;
  const canSave = edited && !problem && !busy && setting !== null;
  const at = picked !== null && picked < rows.length ? picked : null;

  /**
   * Picks the command at `index`, its text to type in: of the `next` commands, drawn at once, so
   * that what is typed on goes in it.
   */
  const pick = (index: number, next?: string[]) => {
    flushSync(() => {
      if (next) onDraft(next);
      setPicked(index);
    });
    list.current?.children[index]?.querySelector('input')?.focus();
  };
  const change = (index: number, text: string) =>
    onDraft(rows.map((c, i) => (i === index ? text : c)));
  const add = (index: number) => pick(index, [...rows.slice(0, index), '', ...rows.slice(index)]);
  const remove = (index: number) => {
    const next = rows.filter((_, i) => i !== index);
    pick(Math.max(0, Math.min(index, next.length - 1)), next.length > 0 ? next : ['']);
  };
  const move = (index: number, by: -1 | 1) => {
    onDraft(movedTo(rows, index, index + by));
    setPicked(index + by);
  };
  const save = () => {
    if (canSave) onSave(cleanCommands(rows));
  };

  return (
    <SettingsSection
      label="Checks"
      reading={!setting && !error && <Reading>Reading the checks…</Reading>}
      actions={
        set && (
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            {...tip('Remove these commands: the check Symbiote finds runs', { side: 'bottom' })}
            onClick={() => setResetting(true)}
          >
            Reset…
          </button>
        )
      }
    >
      {error && <SettingsAlert error>{error}</SettingsAlert>}
      {setting?.warning && <SettingsAlert>{setting.warning}</SettingsAlert>}
      {setting && (
        <>
          <Columns>
            <Column>
              <Group
                title="Commands"
                beside={
                  <Help label="About the checks">
                    <p>
                      The merger runs them on the merged result before a merge lands, and Hive on
                      every commit of a Hive workspace: one check for both modes. They run in order
                      in the workspace’s worktree; the first that fails stops it.
                    </p>
                    <p>
                      Saved in {setting.file} as <code>merge.checks</code>. Put an install first if
                      the check needs dependencies.
                    </p>
                  </Help>
                }
                note={
                  <>
                    <p>
                      {hive
                        ? 'Hive runs them in this order on every commit, and the merger before a merge lands; the first that fails stops it.'
                        : 'The merger runs them in this order before a merge lands; the first that fails stops it. Hive runs them on every commit.'}
                    </p>
                    {!set &&
                      (found ? (
                        <p>
                          None are set here: these are the ones Symbiote finds in {found.source}.
                          Change them to set your own.
                        </p>
                      ) : (
                        <p>
                          <Warned>
                            None are set or found: a merge waits for you to land it
                            {hive ? '' : ', and Hive mode cannot turn on'}.
                          </Warned>
                        </p>
                      ))}
                  </>
                }
              >
                <ol ref={list} className="checks-list" aria-label="Commands">
                  {rows.map((command, index) => (
                    <li
                      key={index}
                      className={index === at ? 'checks-row picked' : 'checks-row'}
                      // A click beside the text is one on the row.
                      onClick={(event) => {
                        if (!(event.target instanceof HTMLInputElement)) pick(index);
                      }}
                    >
                      <span className="checks-step" aria-hidden="true">
                        {index + 1}
                      </span>
                      <input
                        type="text"
                        className="checks-command"
                        aria-label={`Command ${index + 1}`}
                        aria-invalid={
                          problem !== null && command.trim() === '' && rows.length === 1
                        }
                        value={command}
                        placeholder="npm test"
                        spellCheck={false}
                        autoComplete="off"
                        onFocus={() => setPicked(index)}
                        onChange={(event) => change(index, event.target.value)}
                        onKeyDown={(event) => {
                          const { key } = event;
                          const held = event.ctrlKey || event.metaKey;
                          if ((key === 's' || key === 'Enter') && held) save();
                          else if (key === 'Enter') add(index + 1);
                          else if (key === 'ArrowUp' && !held) pick(Math.max(0, index - 1));
                          else if (key === 'ArrowDown' && !held)
                            pick(Math.min(rows.length - 1, index + 1));
                          else return;
                          event.preventDefault();
                        }}
                      />
                    </li>
                  ))}
                </ol>
                <div className="checks-foot">
                  <button
                    type="button"
                    className="button secondary"
                    aria-label="Add a command"
                    {...tip('Add a command', { keys: 'Enter' })}
                    onClick={() => add(at === null ? rows.length : at + 1)}
                  >
                    <PlusIcon />
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    aria-label={at === null ? 'Remove the command' : `Remove command ${at + 1}`}
                    {...tip('Remove it')}
                    disabled={at === null || (rows.length === 1 && rows[0] === '')}
                    onClick={() => at !== null && remove(at)}
                  >
                    <MinusIcon />
                  </button>
                  {problem && (
                    <span className="checks-problem" role="status">
                      {problem}
                    </span>
                  )}
                  <button
                    type="button"
                    className="button secondary checks-up"
                    aria-label={at === null ? 'Move the command up' : `Move command ${at + 1} up`}
                    {...tip('Move it up')}
                    disabled={at === null || at === 0}
                    onClick={() => at !== null && move(at, -1)}
                  >
                    <ArrowUpIcon />
                  </button>
                  <button
                    type="button"
                    className="button secondary"
                    aria-label={
                      at === null ? 'Move the command down' : `Move command ${at + 1} down`
                    }
                    {...tip('Move it down')}
                    disabled={at === null || at === rows.length - 1}
                    onClick={() => at !== null && move(at, 1)}
                  >
                    <ArrowDownIcon />
                  </button>
                </div>
              </Group>
            </Column>
            <Column>
              <BeforeReview onSaved={onSaved} />
              <Group title="This file">
                <Row name="Kept in" about={keptNote(setting.git, 'the checks')}>
                  <span className="settings-file">{setting.file}</span>
                </Row>
                {found && (
                  <Row
                    name="Found in the project"
                    about={
                      found.commands.length === 1
                        ? found.source
                        : `${found.source}: ${found.commands.join(', ')}`
                    }
                  >
                    {set ? (
                      <button
                        type="button"
                        className="button secondary"
                        disabled={busy || !checksEdited(found.commands, rows)}
                        onClick={() => onDraft([...found.commands])}
                      >
                        {foundButton(found.commands)}
                      </button>
                    ) : (
                      'In use'
                    )}
                  </Row>
                )}
              </Group>
            </Column>
          </Columns>
          <div className="settings-actions">
            {notice && (
              <SaveSaid text={notice.text} error={notice.error}>
                {notice.stale && (
                  <>
                    {' '}
                    <button type="button" className="link" onClick={onLoad}>
                      Read it again
                    </button>
                  </>
                )}
              </SaveSaid>
            )}
            <button
              type="button"
              className="button secondary"
              disabled={busy || !edited}
              onClick={onDiscard}
            >
              Revert
            </button>
            <button
              type="button"
              className="button"
              disabled={!canSave}
              {...tip('Save them in the project’s config', { keys: 'Ctrl+S' })}
              onClick={save}
            >
              Save
            </button>
          </div>
        </>
      )}
      {resetting && setting && (
        <ConfirmDialog
          question="Reset the checks?"
          detail={`They leave ${setting.file}. ${
            found
              ? `Symbiote runs the ones it finds in ${found.source}: ${found.commands.join(', ')}.`
              : 'None are found in the project, so a merge waits for you to land it.'
          }`}
          leave="Reset"
          stay="Cancel"
          onLeave={() => {
            setResetting(false);
            onSave(null);
          }}
          onStay={() => setResetting(false)}
        />
      )}
    </SettingsSection>
  );
}
