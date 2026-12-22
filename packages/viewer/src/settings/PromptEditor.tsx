// One prompt in Settings: its text to change, its placeholders, Save and Reset, and what the page
// says after either.
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { PromptKey, PromptSetting } from '@symbiote/core';
import { ConfirmDialog } from '../ui/ConfirmDialog.js';
import { FailedIcon, PlusIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { useHive } from '../shell/hive.js';
import { agentName, draftProblem, insertAt, isEdited, promptLine, sizeOf } from './settings.js';
import { Group, Pair, Row, SaveSaid, SettingsAlert, SettingsSection } from './SettingsSection.js';

/** What the page says after a save or a reset, under that prompt. */
export interface Notice {
  key: PromptKey;
  text: string;
  error?: boolean;
  /** The file changed since it was read (409): load it again, the drafts kept. */
  stale?: boolean;
}

/** Words with a path in them: it may break after a slash, not inside a name. */
const withBreaks = (words: string) =>
  words.split(/(?<=\/)(?=\S)/).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));

/**
 * One prompt (V28b; V119): its text at the left, what is filled into it at the right, one over the
 * other where the window is narrow. A section of its own, its name and whose words they are on the
 * toolbar; or a part of its agent's (`part`), those over its text.
 */
export function PromptEditor({
  prompt,
  part,
  name = prompt.title,
  draft,
  busy,
  notice,
  file,
  onDraft,
  onDiscard,
  onSave,
  onLoad,
}: {
  prompt: PromptSetting;
  part?: boolean;
  /** The section's name, or the part's on an agent's: the prompt's title, or the page's word for it. */
  name?: string | undefined;
  draft: string | undefined;
  busy: boolean;
  notice: Notice | null;
  /** Where the prompts are kept, under what is beside the text; once a section. */
  file?: ReactNode;
  onDraft: (text: string) => void;
  onDiscard: () => void;
  /** The text to save; null for Symbiote's. */
  onSave: (text: string | null) => void;
  onLoad: () => void;
}) {
  // Nucleus's group by its name: Alpha Ceph's while Hive mode is on (decision 682).
  const group = agentName(prompt.group, useHive());
  const text = draft ?? prompt.text;
  const edited = isEdited(prompt, draft);
  const problem = draftProblem(prompt, text);
  const [resetting, setResetting] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const canSave = edited && !problem && !busy;
  // As tall as its text, wrapped lines too, up to its CSS max-height; `field-sizing` does it, and
  // follows the window, where the browser has it.
  useLayoutEffect(() => {
    const field = area.current;
    if (!field || CSS.supports('field-sizing', 'content')) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
  }, [text]);

  const insert = (name: string) => {
    const field = area.current;
    const start = field?.selectionStart ?? text.length;
    const end = field?.selectionEnd ?? text.length;
    const next = insertAt(text, start, end, `{${name}}`);
    onDraft(next.text);
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(next.cursor, next.cursor);
    });
  };

  const reset = prompt.changed && (
    <button
      type="button"
      className="button secondary"
      disabled={busy}
      {...tip("Back to Symbiote's text", { side: 'bottom' })}
      onClick={() => setResetting(true)}
    >
      Reset…
    </button>
  );
  const body = (
    <>
      <div className="settings-column">
        <div>
          <h2 className="group-title">
            {part ? name : 'Prompt'}
            {part && (
              <span className="settings-whose">
                {prompt.changed ? 'Changed in this project' : 'As Symbiote wrote it'}
              </span>
            )}
          </h2>
          {prompt.warning && <SettingsAlert>{prompt.warning}</SettingsAlert>}
          <textarea
            ref={area}
            className="settings-field"
            aria-label={`${prompt.title} prompt`}
            value={text}
            spellCheck={false}
            rows={4}
            onChange={(event) => onDraft(event.target.value)}
            onKeyDown={(event) => {
              const saving =
                (event.key === 's' && (event.ctrlKey || event.metaKey)) ||
                (event.key === 'Enter' && (event.ctrlKey || event.metaKey));
              if (!saving) return;
              event.preventDefault();
              if (canSave) onSave(text);
            }}
          />
          <p className="group-note">{prompt.about}</p>
          <div className="settings-actions">
            {problem ? (
              <span className="settings-notice error">
                <FailedIcon />
                <span>{problem}</span>
              </span>
            ) : (
              <span className="settings-size">{sizeOf(prompt, text)}</span>
            )}
            {part && reset}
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
              {...tip("Save it in the project's config", { keys: 'Ctrl+S' })}
              onClick={() => onSave(text)}
            >
              Save
            </button>
          </div>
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
        </div>
        {prompt.fixed && (
          <div className="settings-fixed">
            <h2 className="group-title">Added after it</h2>
            <pre>{prompt.fixed}</pre>
            <p className="group-note">The answer Symbiote reads: it cannot be changed.</p>
          </div>
        )}
      </div>
      <div className="settings-column">
        <Group
          title="Placeholders"
          {...(prompt.placeholders.length > 0
            ? {
                note: 'Each is filled in when the prompt is used. A click puts one at the cursor.',
              }
            : {})}
        >
          {prompt.placeholders.map((p) => (
            <button
              key={p.name}
              type="button"
              className="group-row settings-token"
              {...tip('Put it at the cursor')}
              onClick={() => insert(p.name)}
            >
              <code>{`{${p.name}}`}</code>
              <span className="settings-token-about">
                {withBreaks(p.about)}
                {p.required && ' (required)'}
              </span>
              <PlusIcon />
            </button>
          ))}
          {prompt.placeholders.length === 0 && (
            <Row name="None" about="The agent is given the text as it is written." />
          )}
        </Group>
        {prompt.changed && (
          <details className="settings-default">
            <summary>Symbiote&apos;s text</summary>
            <pre>{prompt.default}</pre>
          </details>
        )}
        {file}
      </div>
      {resetting && (
        <ConfirmDialog
          question={`Reset “${part ? name : prompt.title}”?`}
          detail="This project's text goes, and the agent is told Symbiote's again."
          leave="Reset"
          stay="Cancel"
          onLeave={() => {
            setResetting(false);
            onSave(null);
          }}
          onStay={() => setResetting(false)}
        />
      )}
    </>
  );
  return part ? (
    <Pair label={name} className="settings-prompt">
      {body}
    </Pair>
  ) : (
    <SettingsSection
      label={`${group}: ${prompt.title}`}
      title={name}
      line={promptLine(prompt.group, prompt.changed)}
      actions={reset}
    >
      <Pair className="settings-prompt">{body}</Pair>
    </SettingsSection>
  );
}
