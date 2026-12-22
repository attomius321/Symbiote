// The Skills page's form for a new skill (V41a; V119): its name, its description, where it goes. Its
// button, Create, stands on the toolbar, in Save's place.
import { Help } from '../ui/Help.js';
import { tip } from '../ui/tip.js';
import type { NewSkillDraft, newSkillProblems } from './skills.js';

/** The form's id: the toolbar's Create submits it. */
export const NEW_SKILL_FORM = 'new-skill';

export interface NewSkillForm extends NewSkillDraft {
  where: 'checkout' | 'library';
}

/**
 * A new skill: its name and description, written as its frontmatter in `.claude/skills/`, or in the
 * skill library's folder (SK1) when one is set and the person picks it.
 */
export function NewSkill({
  form,
  library,
  problems,
  refused,
  onForm,
  onCreate,
  onScribe,
}: {
  form: NewSkillForm;
  /** The library's folder, when a skill can be made there. */
  library: string | undefined;
  problems: ReturnType<typeof newSkillProblems>;
  /** Why the server did not make it. */
  refused: string | null;
  onForm: (form: NewSkillForm) => void;
  onCreate: () => void;
  onScribe: () => void;
}) {
  const { name, description, where } = form;
  // A field left empty is not wrong yet: Create waits for it, and says so.
  const nameWrong = name !== '' && problems.name;
  const descriptionWrong = description !== '' && problems.description;
  return (
    <form
      id={NEW_SKILL_FORM}
      className="pane skills-pane skills-new"
      aria-label="New skill"
      onSubmit={(event) => {
        event.preventDefault();
        onCreate();
      }}
    >
      <h2>New skill</h2>
      <p className="skills-where">
        Its name and description here, its instructions next; or{' '}
        <button type="button" className="link" onClick={onScribe}>
          ask Scribe to write it
        </button>
        .
      </p>
      {library && (
        <div className="skills-field">
          <span className="field-label" id="skill-where">
            Where
          </span>
          <span className="scopes skills-where-choice" role="group" aria-labelledby="skill-where">
            {(['checkout', 'library'] as const).map((place) => (
              <button
                key={place}
                type="button"
                className={where === place ? 'scope active' : 'scope'}
                aria-pressed={where === place}
                {...tip(place === 'library' ? library : '.claude/skills, read by its agents')}
                onClick={() => onForm({ ...form, where: place })}
              >
                {place === 'library' ? 'Library' : 'This Checkout'}
              </button>
            ))}
          </span>
        </div>
      )}
      <div className="skills-field">
        <span className="field-label">
          <label htmlFor="skill-name">Name</label>
          <Help label="About the name">
            Lowercase letters, digits and hyphens, 64 at most: the folder&apos;s name in
            .claude/skills or the library, and the /command in Claude Code. Say the activity:
            release-notes, reviewing-migrations.
          </Help>
        </span>
        <input
          id="skill-name"
          value={name}
          autoComplete="off"
          spellCheck={false}
          placeholder="release-notes"
          aria-describedby="skill-name-said"
          aria-invalid={nameWrong ? true : undefined}
          onChange={(event) => onForm({ ...form, name: event.target.value })}
        />
        <p id="skill-name-said" className={nameWrong ? 'skills-said error' : 'skills-said'}>
          {nameWrong ||
            (name === ''
              ? 'Lowercase letters, digits and hyphens'
              : `Its folder: ${where === 'library' && library ? library : '.claude/skills'}/${name}`)}
        </p>
      </div>
      <div className="skills-field">
        <span className="field-label">
          <label htmlFor="skill-description">Description</label>
          <Help label="About the description">
            What it does and when to use it, in the third person, the main use first: an agent reads
            only this before loading the skill. &quot;Writes release notes from merged branches. Use
            when asked for release notes or a changelog.&quot;
          </Help>
        </span>
        <textarea
          id="skill-description"
          rows={4}
          value={description}
          aria-describedby="skill-description-said"
          aria-invalid={descriptionWrong ? true : undefined}
          onChange={(event) => onForm({ ...form, description: event.target.value })}
        />
        <p
          id="skill-description-said"
          className={descriptionWrong ? 'skills-said error' : 'skills-said'}
        >
          {descriptionWrong || `${description.length.toLocaleString('en-US')} of 1,024 characters`}
        </p>
      </div>
      {refused && (
        <p className="skills-said error" role="alert">
          {refused}
        </p>
      )}
    </form>
  );
}
