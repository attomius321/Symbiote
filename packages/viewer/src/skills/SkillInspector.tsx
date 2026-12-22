// The Skills page's inspector (V119; V64's cards, decision 462): what an agent would refuse of the
// skill as typed, its facts, its other files.
import { Fragment, useMemo, type ReactNode } from 'react';
import type { LibraryState, Skill } from '@symbiote/core';
import { Help } from '../ui/Help.js';
import { Inspector, type InspectorState } from '../ui/Inspector.js';
import { DoneIcon, FailedIcon, FileIcon, NoteIcon, WarningIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { splitPath } from '../workspaces/changes.js';
import { checkParts, skillChecks, skillFacts, type SkillCheck } from './skills.js';

const SIGNS: Record<SkillCheck['level'], () => ReactNode> = {
  error: FailedIcon,
  warning: WarningIcon,
  note: NoteIcon,
};

export function SkillInspector({
  state,
  skill,
  text,
  library,
}: {
  state: InspectorState;
  skill: Skill;
  text: string;
  library: LibraryState | undefined;
}) {
  const checks = useMemo(() => (skill.tooLarge ? [] : skillChecks(skill, text)), [skill, text]);
  return (
    <Inspector state={state} label="This skill" className="skills-inspector">
      {!skill.tooLarge && (
        <section className="inspector-section" aria-label="Checks">
          <h2 className="section-head">
            Checks
            <span className="end">
              <Help label="About the checks">
                The checks are the open standard&apos;s (agentskills.io) and what Claude Code, Codex
                and Anthropic&apos;s API refuse or cut. Whether it says the right thing is yours to
                read.
              </Help>
            </span>
          </h2>
          {checks.length > 0 ? (
            <ul className="skills-checks">
              {checks.map((check) => {
                const [lead, rest] = checkParts(check.text);
                const Sign = SIGNS[check.level];
                return (
                  <li key={check.text} className={check.level}>
                    <Sign />
                    <span>
                      <strong>{lead}</strong>
                      {rest && ` ${rest}`}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="skills-checks-none">
              <DoneIcon /> Nothing an agent would refuse
            </p>
          )}
        </section>
      )}
      <section className="inspector-section" aria-label="Skill">
        <h2 className="section-head">Skill</h2>
        <dl className="fact-list skills-where">
          {skillFacts(skill, text, library).map(({ name, value, more }) => (
            <Fragment key={name}>
              <dt>{name}</dt>
              <dd {...tip(more)}>{value}</dd>
            </Fragment>
          ))}
        </dl>
      </section>
      {skill.files.length > 0 && (
        <section className="inspector-section" aria-label="Its other files">
          <h2 className="section-head">
            Other files
            <span className="count">
              {skill.files.length}
              {skill.moreFiles && ' and more'}
            </span>
          </h2>
          <ul className="changes-list skills-files">
            {skill.files.map((file) => {
              const { name, folder } = splitPath(file);
              return (
                <li key={file} className="changes-file" {...tip(file)}>
                  <FileIcon />
                  <span className="changes-name">{name}</span>
                  <span className="changes-folder">{folder}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </Inspector>
  );
}
