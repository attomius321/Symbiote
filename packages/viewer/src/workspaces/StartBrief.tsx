// The brief on New Workspace (V18, V24c; V119: a form): what the server makes the agent's brief of, its
// main part growing with the window, shown as Markdown when asked (V63).
import { useState, type ReactNode } from 'react';
import type { BriefPart, StartCheck, WorkKindSpec, WorkspaceOptions } from '@symbiote/core';
import { HINTS, checkFile, morePartsOf, nearLimit, type BriefForm } from './brief.js';
import { ChevronIcon, FailedIcon, MarkdownIcon } from '../ui/icons.js';
import { markdownNodes, useMarkdown } from '../ui/markdown.js';
import { CommandWords, HiveCheckLine, HiveTrustLine, type useHiveStart } from './StartHive.js';
import { tip } from '../ui/tip.js';

/** The goal (or a kind's main part) as Markdown, as the agent's brief will be drawn (V63). */
function GoalPreview({ text }: { text: string }) {
  const lexer = useMarkdown();
  return (
    <div className="start-preview markdown" tabIndex={0}>
      {text.trim() === '' ? (
        <p className="muted">Nothing to preview yet.</p>
      ) : lexer ? (
        markdownNodes(lexer(text))
      ) : (
        <p>{text}</p>
      )}
    </div>
  );
}

/** Its title, its main part, Done when with the check that runs, the more parts folded, its files. */
export function StartBrief({
  form,
  edit,
  spec,
  options,
  main,
  mainHeading,
  heading,
  length,
  tooLong,
  merge,
  hive,
  hiveCheck,
  untrusted,
  files,
}: {
  form: BriefForm;
  edit: (next: BriefForm) => void;
  spec: WorkKindSpec;
  options: Pick<WorkspaceOptions, 'branchPrefixes' | 'maxBrief'>;
  /** The kind's one part a start needs, and its heading. */
  main: BriefPart;
  mainHeading: string;
  heading: (part: string) => string;
  length: number;
  tooLong: boolean;
  /** What a merge of it runs, once read; nothing when the project has no check. */
  merge: StartCheck['merge'];
  hive: boolean;
  hiveCheck: ReturnType<typeof useHiveStart>['check'];
  /** The folder Claude Code does not trust (HV7a): said under Hive's check. */
  untrusted: string | undefined;
  /** The files given with it (V40). */
  files: ReactNode;
}) {
  const [moreShown, setMoreShown] = useState(false);
  // The goal shown as Markdown (V63), until written again.
  const [previewing, setPreviewing] = useState(false);
  const more = morePartsOf(spec);
  const moreText = more.some((part) => (form.more[part] ?? '').trim() !== '');
  const moreOpen = moreShown || moreText;
  const most = options.maxBrief.toLocaleString('en');
  return (
    <>
      <div className="start-field">
        <label
          htmlFor="start-name"
          {...tip(
            `The workspace’s name in Symbiote; its branch is named after it (${options.branchPrefixes[form.kind]}…) until you type another`,
          )}
        >
          Title
        </label>
        <input
          id="start-name"
          className="field"
          type="text"
          name="title"
          autoFocus
          autoComplete="off"
          value={form.title}
          placeholder="A short name for the workspace and its branch"
          onChange={(event) => edit({ ...form, title: event.target.value })}
        />
      </div>
      <div className="start-field grows">
        <div className="start-label">
          <label
            htmlFor="start-main"
            {...tip(
              'What the agent reads first, and the one part a start needs; kept as you write it, Markdown and all',
            )}
          >
            {mainHeading}
          </label>
          {nearLimit(length, options.maxBrief) && (
            <span className="start-count" {...tip('The brief’s length: the title and every part')}>
              {length.toLocaleString('en')} of {most} characters
            </span>
          )}
        </div>
        {previewing ? (
          <GoalPreview text={form.main} />
        ) : (
          <textarea
            id="start-main"
            className="field"
            rows={7}
            value={form.main}
            placeholder={HINTS[main]}
            onChange={(event) => edit({ ...form, main: event.target.value })}
          />
        )}
        {/* At the end of the name's line; after the text here, as Tab goes. */}
        <button
          type="button"
          className="icon-button plain start-preview-button"
          aria-label="Preview"
          aria-pressed={previewing}
          {...tip(previewing ? 'Write' : 'Preview as Markdown')}
          onClick={() => setPreviewing(!previewing)}
        >
          <MarkdownIcon />
        </button>
        {tooLong && (
          <p className="start-said error">
            <FailedIcon />
            <span>
              The brief is {length.toLocaleString('en')} characters; at most {most}.
            </span>
          </p>
        )}
      </div>
      <div className="start-field">
        <label
          htmlFor="start-done"
          {...tip('How the agent knows it is done: a check it can run (a test, a command) is best')}
        >
          Done when <span className="field-optional">Optional</span>
        </label>
        <textarea
          id="start-done"
          className="field"
          rows={3}
          value={form.doneWhen}
          placeholder={HINTS.doneWhen}
          onChange={(event) => edit({ ...form, doneWhen: event.target.value })}
        />
        {hive ? (
          <>
            <HiveCheckLine check={hiveCheck} />
            <HiveTrustLine folder={untrusted} />
          </>
        ) : (
          merge && (
            <p className="start-said">
              <span>
                The merge also runs <CommandWords commands={merge.commands} />, from{' '}
                {checkFile(merge.source)}.
              </span>
            </p>
          )
        )}
      </div>
      <button
        type="button"
        className="start-more"
        aria-expanded={moreOpen}
        onClick={() => setMoreShown(!moreOpen)}
      >
        <ChevronIcon open={moreOpen} />
        {more
          .map(heading)
          .join(', ')
          .toLowerCase()
          .replace(/^./, (c) => c.toUpperCase())}
      </button>
      {moreOpen &&
        more.map((part) => (
          <div key={part} className="start-field">
            <label htmlFor={`start-${part}`}>
              {heading(part)} <span className="field-optional">Optional</span>
            </label>
            <textarea
              id={`start-${part}`}
              className="field"
              rows={2}
              value={form.more[part] ?? ''}
              placeholder={HINTS[part]}
              onChange={(event) =>
                edit({ ...form, more: { ...form.more, [part]: event.target.value } })
              }
            />
          </div>
        ))}
      {files}
    </>
  );
}
