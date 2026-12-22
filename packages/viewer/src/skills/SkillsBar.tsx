// The Skills page's toolbar (V119): what is done with the skill open under it. What does not apply (to
// Scribe, to a new skill) is grey, not gone, so nothing moves from one to the next.
import type { ReactNode } from 'react';
import type { LibraryState, Skill } from '@symbiote/core';
import { Help } from '../ui/Help.js';
import { EditorIcon, EyeIcon, PlusIcon, TrashIcon } from '../ui/icons.js';
import { InspectorButton, type InspectorState } from '../ui/Inspector.js';
import { MoreActions, type MenuAction } from '../ui/MoreActions.js';
import { PageHead } from '../ui/PageHead.js';
import { tip } from '../ui/tip.js';
import { useMedia } from '../ui/useMedia.js';
import { NEW_SKILL_FORM } from './NewSkill.js';

/** No room for every command: the rarer ones are in the ⋯ menu alone. */
const TIGHT = '(max-width: 1099px)';
const LINE = 'What your agents load for a kind of work';

const HELP = (
  <Help label="About Skills">
    <p>
      A skill is a folder with a SKILL.md: its name and description tell an agent when to load it,
      and the rest how to do the work. Claude Code reads .claude/skills, Codex .agents/skills.
    </p>
    <p>
      Saved in this checkout as files: commit them to share them with everyone who uses this
      repository.
    </p>
    <p>
      The skill library, set in Settings, keeps skills outside the repository, for every repository
      on this machine.
    </p>
  </Help>
);

export function SkillsBar({
  skill,
  making,
  library,
  read,
  busy,
  changed,
  preview,
  onlyText,
  shown,
  inspector,
  activity,
  onNew,
  onDelete,
  onImprove,
  onCode,
  onPreview,
  onOnlyText,
  onDiscard,
  onSettings,
  onSave,
  onBack,
}: {
  /** The skill open under it. */
  skill: Skill | undefined;
  /** The form for a new skill is open: what it still lacks, null when the skill can be made. */
  making: { problem: string | null } | null;
  library: LibraryState | undefined;
  /** The skills are read. */
  read: boolean;
  busy: boolean;
  /** The skill is changed here and not saved. */
  changed: boolean;
  preview: boolean;
  onlyText: boolean;
  /** Both panes, or the one a narrow window shows. */
  shown: 'both' | 'list' | 'picked';
  inspector: InspectorState;
  /** What Scribe does or waits for, in the middle. */
  activity: ReactNode;
  onNew: () => void;
  onDelete: () => void;
  onImprove: () => void;
  onCode: () => void;
  onPreview: (preview: boolean) => void;
  onOnlyText: (onlyText: boolean) => void;
  onDiscard: () => void;
  onSettings: () => void;
  onSave: () => void;
  /** To the list, in a narrow window. */
  onBack: () => void;
}) {
  const tight = useMedia(TIGHT);
  const none = skill === undefined;
  const editable = skill !== undefined && !skill.tooLarge;
  const inLibrary = skill?.folder === 'library';
  const improveTip = 'Ask Scribe to change this skill';
  const codeTip = inLibrary
    ? `Open it in VS Code, in a window on ${library?.folder ?? 'the library'}`
    : 'Open it in VS Code, at the caret’s line';

  const settings: MenuAction = {
    label: library ? 'Skill Library Settings…' : 'Set a Skill Library…',
    onSelect: onSettings,
  };
  const discard: MenuAction = {
    label: 'Discard Changes',
    title: 'Back to the file as saved',
    disabled: !changed || busy,
    onSelect: onDiscard,
  };
  const alone: MenuAction = {
    label: 'Only the Text',
    title: 'Without the list and the inspector, until Escape',
    disabled: none,
    checked: onlyText,
    onSelect: () => onOnlyText(!onlyText),
  };
  let more: (MenuAction | null)[];
  if (shown === 'list') more = [settings];
  else if (!tight) more = [alone, discard, null, settings];
  else {
    more = [
      { label: 'Improve with Scribe', title: improveTip, disabled: none, onSelect: onImprove },
      { label: 'Open in VS Code', title: codeTip, disabled: none, onSelect: onCode },
      {
        label: 'Preview',
        disabled: !editable,
        checked: preview,
        onSelect: () => onPreview(!preview),
      },
      ...(shown === 'both' ? [alone] : []),
      discard,
      null,
      { label: 'Delete…', danger: true, disabled: none || busy, onSelect: onDelete },
      null,
      settings,
    ];
  }

  const newButton = (
    <button
      type="button"
      className="icon-button"
      aria-label="New skill"
      aria-current={making ? 'true' : undefined}
      disabled={!read}
      {...tip('New skill', { side: 'bottom' })}
      onClick={onNew}
    >
      <PlusIcon />
    </button>
  );
  /** The filled button: Save, and for a new skill Create in its place. */
  const filled = making ? (
    <button
      type="submit"
      form={NEW_SKILL_FORM}
      className="button"
      disabled={busy || making.problem !== null}
      {...tip(making.problem ?? 'Make it, then write its instructions', { side: 'bottom' })}
    >
      Create
    </button>
  ) : (
    <button
      type="button"
      className="button"
      disabled={!changed || !editable || busy}
      {...tip(inLibrary ? 'Save it in your skill library' : 'Save it in this checkout', {
        keys: 'Ctrl+S',
        side: 'bottom',
      })}
      onClick={onSave}
    >
      Save
    </button>
  );

  let actions: ReactNode;
  if (tight) {
    actions = (
      <>
        <span className="tools">
          {shown !== 'picked' && newButton}
          <MoreActions actions={more} />
        </span>
        {shown !== 'list' && filled}
      </>
    );
  } else {
    actions = (
      <>
        <span className="tools">
          {newButton}
          <button
            type="button"
            className="icon-button"
            aria-label="Delete…"
            disabled={none || busy}
            {...tip('Delete this skill…', { side: 'bottom' })}
            onClick={onDelete}
          >
            <TrashIcon />
          </button>
        </span>
        <button
          type="button"
          className="button secondary"
          disabled={none}
          {...tip(improveTip, { side: 'bottom' })}
          onClick={onImprove}
        >
          Improve with Scribe
        </button>
        <span className="tools">
          <button
            type="button"
            className="icon-button"
            aria-label="Open in VS Code"
            disabled={none}
            {...tip(codeTip, { side: 'bottom' })}
            onClick={onCode}
          >
            <EditorIcon />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Preview"
            aria-pressed={preview && editable}
            disabled={!editable}
            {...tip(preview ? 'Back to its Markdown' : 'The skill as it reads', { side: 'bottom' })}
            onClick={() => onPreview(!preview)}
          >
            <EyeIcon />
          </button>
          <MoreActions actions={more} />
        </span>
        {filled}
      </>
    );
  }

  return (
    <PageHead
      className="skills-bar"
      title="Skills"
      beside={HELP}
      line={<span {...tip(LINE, { side: 'bottom' })}>{LINE}</span>}
      back={
        onlyText
          ? { label: 'Show the list and the inspector', onBack: () => onOnlyText(false) }
          : shown === 'picked'
            ? { label: 'All skills', onBack }
            : undefined
      }
      activity={activity}
      actions={actions}
      end={shown !== 'list' && <InspectorButton state={inspector} disabled={none || onlyText} />}
    />
  );
}
