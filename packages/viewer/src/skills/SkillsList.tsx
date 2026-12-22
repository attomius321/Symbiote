// The Skills page's list (V64, decision 459; V119): Scribe first, then the skills by where they are,
// each with what it is for, and the library with its own; what filters them at its foot.
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import type { LibraryState, PageAgentConversation, Skill, SkillsState } from '@symbiote/core';
import { pageAgentStateText } from '../nucleus/page-agent.js';
import { Help } from '../ui/Help.js';
import { FindField } from '../ui/Nothing.js';
import { moveToRow } from '../ui/row-keys.js';
import { StatusLabel } from '../ui/StatusLabel.js';
import { tip } from '../ui/tip.js';
import { libraryGitText, libraryName, librarySync, libraryWords } from './library.js';
import { scribeState, skillAbout, skillGroups, skillMark, skillMatches } from './skills.js';
import { LIBRARY, SCRIBE } from './open.js';

/** The library's row's tip: its git, and how far it is from its upstream. */
function libraryTip(library: LibraryState): string {
  const sync = library.git ? librarySync(library.git) : '';
  return `${libraryGitText(library)}${sync ? ` ${sync}.` : ''}`;
}

export function SkillsList({
  state,
  scribe,
  open,
  edited,
  error,
  busy,
  onePane,
  hidden,
  onOpen,
  onLink,
}: {
  state: SkillsState;
  scribe: PageAgentConversation | null;
  /** What is open: a skill's path, or one of `open.ts`'s. */
  open: string | null;
  /** The paths of the skills changed here and not saved. */
  edited: readonly string[];
  /** Why the skills were not read again. */
  error: string | null;
  busy: boolean;
  /** No room for what is open beside it: the arrows only move the focus then. */
  onePane: boolean;
  hidden: boolean;
  onOpen: (at: string) => void;
  onLink: () => void;
}) {
  const [query, setQuery] = useState('');
  const { codex, library } = state;
  const found = (skills: readonly Skill[]) => skills.filter((skill) => skillMatches(skill, query));
  const groups = skillGroups(state);
  const shown = groups
    .map((group) => ({ ...group, skills: found(group.skills) }))
    .filter((group) => group.skills.length > 0);
  const inLibrary = found(state.skills.filter((skill) => skill.folder === 'library'));
  const nothing = query.trim() !== '' && shown.length === 0 && inLibrary.length === 0;
  const how = scribeState(scribe);

  /** The arrows move the pick with the focus, but to Scribe, which would start its conversation. */
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const at = moveToRow(event, '.skills-row')?.dataset.at;
    if (at && at !== SCRIBE && at !== open && !onePane) onOpen(at);
  };

  const row = (at: string, name: string, more: ReactNode, end?: string | null, tips?: string) => (
    <li key={at}>
      <button
        type="button"
        className="list-row tall skills-row"
        data-at={at}
        aria-current={open === at ? 'true' : undefined}
        {...tip(tips, { side: 'right' })}
        onClick={() => onOpen(at)}
      >
        <span className="list-line">
          <span className="list-name" {...tip(name)}>
            {name}
          </span>
          {end && <span className="list-end">{end}</span>}
        </span>
        <span className="list-more">{more}</span>
      </button>
    </li>
  );
  // Its tip, as a name's, shows only when the row cuts it.
  const about = (words: string) => (
    <span className="skills-about" {...tip(words)}>
      {words}
    </span>
  );
  const skillRow = (skill: Skill) =>
    row(
      skill.path,
      skill.name,
      about(skillAbout(skill)),
      skillMark(skill.git, edited.includes(skill.path)),
    );

  return (
    <nav className="pane list-pane skills-list" aria-label="Skills" hidden={hidden}>
      <div className="list-rows" onKeyDown={onKeyDown}>
        <section aria-label="Agent">
          <h2 className="list-group">Agent</h2>
          <ul>
            {row(
              SCRIBE,
              'Scribe',
              how ? (
                <StatusLabel tone={how.tone}>{how.words}</StatusLabel>
              ) : (
                about('Writes and improves skills with you')
              ),
              null,
              scribe ? pageAgentStateText(scribe) : undefined,
            )}
          </ul>
        </section>
        {shown.map((group) => (
          <section key={group.folder} aria-label={group.title}>
            <h2 className="list-group">{group.title}</h2>
            <ul>{group.skills.map(skillRow)}</ul>
          </section>
        ))}
        {groups.length === 0 && <p className="skills-none">No skills in this checkout yet.</p>}
        {library && (
          <section aria-label="Library">
            <h2 className="list-group">Library</h2>
            <ul>
              {row(
                LIBRARY,
                libraryName(library),
                library.exists ? (
                  about(libraryWords(library))
                ) : (
                  <StatusLabel tone="warning">{libraryWords(library)}</StatusLabel>
                ),
                null,
                libraryTip(library),
              )}
              {inLibrary.map(skillRow)}
            </ul>
          </section>
        )}
        {nothing && <p className="skills-none">No skill matches “{query.trim()}”.</p>}
      </div>
      {codex.installed && codex.link === 'none' && (
        <div className="list-note skills-codex" role="note">
          Codex reads .agents/skills, not .claude/skills: it sees none of these skills.{' '}
          {codex.canLink ? (
            <button type="button" className="link" disabled={busy} onClick={onLink}>
              Link for Codex
            </button>
          ) : (
            codex.reason
          )}
          <Help label="About Link for Codex">
            Makes .agents/skills a link to .claude/skills: one copy of each skill, read by both
            agents. The link is a file git shows as new; commit it to share it.
          </Help>
        </div>
      )}
      {error && (
        <p className="list-note error" role="alert">
          Not read again: {error}
        </p>
      )}
      <div className="list-foot">
        <FindField filter>
          <input
            type="search"
            className="search-input"
            aria-label="Filter skills"
            placeholder="Filter skills"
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
    </nav>
  );
}
