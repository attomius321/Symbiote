// One skill on the Skills page (V64; V119): its `SKILL.md` in the middle pane, to change or as it
// reads. What the page can do with it is on the toolbar, what it says of it in the inspector.
import type { RefObject } from 'react';
import type { Skill } from '@symbiote/core';
import { DocumentsIcon, WarningIcon } from '../ui/icons.js';
import { Nothing } from '../ui/Nothing.js';
import { SkillPreview } from './SkillPreview.js';
import { SkillText } from './SkillText.js';

export function SkillEditor({
  skill,
  text,
  area,
  preview,
  stale,
  onText,
  onLoad,
  onCode,
}: {
  skill: Skill;
  /** Its text as typed here, else as read. */
  text: string;
  /** The text area, for the caret's line (Open in VS Code). */
  area: RefObject<HTMLTextAreaElement | null>;
  /** As it reads, not as it is written. */
  preview: boolean;
  /** Why it was not saved: its file changed, or went, since it was read. */
  stale: 'changed' | 'gone' | null;
  onText: (text: string) => void;
  /** Reads the skills again, what is typed kept. */
  onLoad: () => void;
  /** Opens it in VS Code. */
  onCode: () => void;
}) {
  return (
    <section className="pane skills-pane skills-editor" aria-label={`Skill: ${skill.name}`}>
      {stale && (
        <div className="card-head skills-stale" role="alert">
          <WarningIcon />
          <span>
            SKILL.md {stale === 'gone' ? 'is gone' : 'changed'} since you opened it. What you typed
            is kept.
          </span>
          <span className="end">
            <button type="button" className="button secondary" onClick={onLoad}>
              Read It Again
            </button>
          </span>
        </div>
      )}
      {skill.tooLarge ? (
        <Nothing
          icon={<DocumentsIcon />}
          title="Too Large to Edit Here"
          action={
            <button type="button" className="button secondary" onClick={onCode}>
              Open in VS Code
            </button>
          }
        >
          <p>Its SKILL.md is over 256 KB.</p>
        </Nothing>
      ) : preview ? (
        <SkillPreview name={skill.name} text={text} />
      ) : (
        <SkillText name={skill.name} text={text} area={area} onText={onText} />
      )}
    </section>
  );
}
