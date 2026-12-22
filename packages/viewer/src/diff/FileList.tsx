// The Files side of a review's list (V119, decision 1254): the change's files in order of risk, under
// each its findings and its comments, as Xcode lists issues.
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type { Finding, Project, ReviewFile } from '@symbiote/core';
import { findingCount } from '../graph/flow.js';
import { SeveritySign } from '../graph/SeveritySign.js';
import { ChevronIcon, CommentIcon, DoneIcon, TrashIcon } from '../ui/icons.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { fileFacts, splitPath } from '../workspaces/changes.js';
import { FileRow } from '../workspaces/FileRow.js';
import type { Draft } from './comments.js';
import { FindingWords } from './FindingWords.js';
import { findingMessage } from './finding-message.js';
import type { FindingFold } from './review.js';

/** A sentence that the row may cut: it shows four lines, of some 40 letters at the list's own width. */
const LONG = 150;

/**
 * A finding's row: its sign and its sentence, four lines of it (one that names five users of a symbol
 * takes ten); the rule that found it in its tooltip, under the whole sentence where that is long.
 */
const FindingRow = memo(function FindingRow({
  finding,
  project,
  current,
  onOpen,
}: {
  finding: Finding;
  /** Its symbol's project, when the change spans several. */
  project?: string | undefined;
  current: boolean;
  onOpen: (finding: Finding) => void;
}) {
  const by = project ? `${finding.rule}, in ${project}` : finding.rule;
  const message = findingMessage(finding.message);
  return (
    <button
      type="button"
      data-finding={finding.id}
      className={`finding-row finding-${finding.severity}${current ? ' current' : ''}`}
      {...(current ? { 'aria-current': true } : {})}
      {...tip(message.length > LONG ? `${message}\n${by}` : by, { side: 'right' })}
      onClick={() => onOpen(finding)}
    >
      <SeveritySign severity={finding.severity} />
      <span className="finding-row-message">
        <FindingWords finding={finding} />
      </span>
    </button>
  );
});

/** A comment's row: its words, two lines of them, and the line it is on; a click shows it there. */
function DraftRow({
  draft,
  name,
  onOpen,
  onRemove,
}: {
  draft: Draft;
  /** What it is on: a symbol, else a file and a line. */
  name: string;
  onOpen: (draft: Draft) => void;
  onRemove: (id: string) => void;
}) {
  const line = (draft.anchor ?? draft.was)?.line;
  return (
    <div className="draft-row">
      <button
        type="button"
        className="draft-open"
        aria-label={`Your comment on ${name}`}
        {...tip(
          draft.outdated
            ? `On ${name}: its code changed since, so it goes in the summary`
            : `On ${name}${line !== undefined && draft.symbol !== undefined ? `, line ${line}` : ''}`,
          { side: 'right' },
        )}
        onClick={() => onOpen(draft)}
      >
        <CommentIcon />
        <span className="draft-body">{draft.body}</span>
      </button>
      <button
        type="button"
        className="icon-button draft-remove"
        aria-label={`Delete comment on ${name}`}
        {...tip('Delete this comment')}
        onClick={() => onRemove(draft.id)}
      >
        <TrashIcon />
      </button>
    </div>
  );
}

interface FileItemProps {
  file: ReviewFile;
  viewed: boolean;
  /** The one shown on Files; on Graph, the picked symbol's, where no row under it says so. */
  current: boolean;
  /** Its findings and its comments hidden under it. */
  folded: boolean;
  /** Its project's name, when the change spans several. */
  project: string | undefined;
  findings: readonly Finding[] | undefined;
  drafts: readonly Draft[] | undefined;
  /** The symbol picked, when a finding under this file is on it. */
  selected: string | null;
  draftName: (draft: Draft) => string;
  onOpen: (path: string) => void;
  onFold: (path: string) => void;
  onFinding: (finding: Finding) => void;
  onOpenDraft: (draft: Draft) => void;
  onRemoveDraft: (id: string) => void;
}

const FileItem = memo(function FileItem({
  file,
  viewed,
  current,
  folded,
  project,
  findings = [],
  drafts = [],
  selected,
  draftName,
  onOpen,
  onFold,
  onFinding,
  onOpenDraft,
  onRemoveDraft,
}: FileItemProps) {
  const item = useRef<HTMLLIElement>(null);
  // j and k walk past the list's edge.
  useEffect(() => {
    if (current) item.current?.querySelector('.changes-file')?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  const { name } = splitPath(file.path);
  const count = { error: 0, warning: 0, info: 0 };
  for (const { severity } of findings) count[severity] += 1;
  const risk = findingCount(count);
  const under = [risk?.words, drafts.length > 0 && plural(drafts.length, 'comment')]
    .filter(Boolean)
    .join(', ');
  return (
    <li ref={item} className={`files-item${viewed ? ' viewed' : ''}`}>
      <FileRow
        file={file}
        label={`Show the changes to ${file.path}${under ? ` (${under})` : ''}`}
        hover={fileFacts(file)}
        current={current}
        sign={
          viewed ? (
            <span className="files-state viewed" role="img" aria-label="Viewed">
              <DoneIcon />
            </span>
          ) : undefined
        }
        // Folded, how much is under it.
        after={
          folded &&
          risk && (
            <span className="files-findings">
              <SeveritySign severity={risk.severity} />
              {risk.count}
            </span>
          )
        }
        onOpen={() => onOpen(file.path)}
      />
      {under && (
        <button
          type="button"
          className="file-fold"
          aria-expanded={!folded}
          aria-label={`${folded ? 'Show' : 'Hide'} what is under ${name}`}
          onClick={() => onFold(file.path)}
        >
          <ChevronIcon open={!folded} />
        </button>
      )}
      {!folded &&
        findings.map((finding) => (
          <FindingRow
            key={finding.id}
            finding={finding}
            project={project}
            current={finding.symbol === selected}
            onOpen={onFinding}
          />
        ))}
      {!folded &&
        drafts.map((draft) => (
          <DraftRow
            key={draft.id}
            draft={draft}
            name={draftName(draft)}
            onOpen={onOpenDraft}
            onRemove={onRemoveDraft}
          />
        ))}
    </li>
  );
});

/** One of a project's settled signature changes (V100, decision 969), folded in one row. */
function FoldRow({
  fold,
  open,
  named,
  onToggle,
}: {
  fold: FindingFold;
  open: boolean;
  /** Its project named, when the change spans several. */
  named: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="finding-row finding-fold"
      aria-expanded={open}
      onClick={onToggle}
      {...tip('Changed compatibly, or every user was updated in this change', { side: 'right' })}
    >
      <ChevronIcon open={open} />
      <span className="finding-row-message">
        {plural(fold.findings.length, 'signature change')}, nothing left to update
        {named && fold.project && ` in ${fold.project.name}`}
      </span>
    </button>
  );
}

interface ListFolds {
  /** The files whose findings and comments are hidden, by path. */
  folded: ReadonlySet<string>;
  onFold: (path: string) => void;
  /** The settled signature changes shown, by their project's folder. */
  shownSettled: ReadonlySet<string>;
  onShowSettled: (folder: string) => void;
}

/** What is folded in the list: kept while its other side is shown. */
export function useListFolds(): ListFolds {
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set());
  const [shownSettled, setShownSettled] = useState<ReadonlySet<string>>(new Set());
  const onFold = useCallback((path: string) => setFolded((now) => toggled(now, path)), []);
  const onShowSettled = useCallback(
    (folder: string) => setShownSettled((now) => toggled(now, folder)),
    [],
  );
  return { folded, onFold, shownSettled, onShowSettled };
}

/** The files, then the comments on none of them, then the signature changes with nothing left. */
export function FileList({
  files,
  viewed,
  current,
  selected,
  findings,
  drafts,
  loose,
  settled,
  folded,
  onFold,
  shownSettled,
  onShowSettled,
  asked = null,
  onAsked,
  projectOf,
  grouped,
  draftName,
  onOpen,
  onFinding,
  onOpenDraft,
  onRemoveDraft,
}: {
  files: readonly ReviewFile[];
  viewed: ReadonlySet<string>;
  /** The file shown on Files; on Graph, the one holding the picked symbol. */
  current: string | null;
  /** On Graph, the symbol picked: a finding's row on it is the current one. */
  selected: string | null;
  findings: ReadonlyMap<string, readonly Finding[]>;
  drafts: ReadonlyMap<string, readonly Draft[]>;
  /** Comments on code of no file listed. */
  loose: readonly Draft[];
  settled: readonly FindingFold[];
  /** A finding asked for: its row takes the focus; then `onAsked`. */
  asked?: Finding | null;
  onAsked?: () => void;
  /** A finding's project; undefined where the change spans one. */
  projectOf: (finding: Finding) => Project | undefined;
  grouped: boolean;
  draftName: (draft: Draft) => string;
  onOpen: (path: string) => void;
  onFinding: (finding: Finding) => void;
  onOpenDraft: (draft: Draft) => void;
  onRemoveDraft: (id: string) => void;
} & ListFolds) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!asked) return;
    const row = list.current?.querySelector<HTMLElement>(
      `[data-finding="${CSS.escape(asked.id)}"]`,
    );
    row?.scrollIntoView({ block: 'nearest' });
    row?.focus({ preventScroll: true });
    onAsked?.();
  }, [asked, onAsked]);
  return (
    <>
      <ul className="files-list" aria-label="Files" ref={list}>
        {files.map((file) => {
          const under = findings.get(file.path);
          const isFolded = folded.has(file.path);
          const picked = !isFolded && under?.some((f) => f.symbol === selected) ? selected : null;
          return (
            <FileItem
              key={file.path}
              file={file}
              viewed={viewed.has(file.path)}
              current={file.path === current && picked === null}
              folded={isFolded}
              project={under?.[0] && projectOf(under[0])?.name}
              findings={under}
              drafts={drafts.get(file.path)}
              selected={picked}
              draftName={draftName}
              onOpen={onOpen}
              onFold={onFold}
              onFinding={onFinding}
              onOpenDraft={onOpenDraft}
              onRemoveDraft={onRemoveDraft}
            />
          );
        })}
      </ul>
      {loose.length > 0 && (
        <section className="list-apart" aria-label="Comments on other code">
          <h3 className="list-group">Comments on other code</h3>
          {loose.map((draft) => (
            <DraftRow
              key={draft.id}
              draft={draft}
              name={draftName(draft)}
              onOpen={onOpenDraft}
              onRemove={onRemoveDraft}
            />
          ))}
        </section>
      )}
      {settled.length > 0 && (
        <section className="list-apart" aria-label="Nothing left to do">
          {settled.map((fold) => {
            const folder = fold.project?.folder ?? '';
            const open = shownSettled.has(folder);
            return (
              <div key={folder}>
                <FoldRow
                  fold={fold}
                  open={open}
                  named={grouped}
                  onToggle={() => onShowSettled(folder)}
                />
                {open &&
                  fold.findings.map((finding) => (
                    <FindingRow
                      key={finding.id}
                      finding={finding}
                      project={projectOf(finding)?.name}
                      current={finding.symbol === selected}
                      onOpen={onFinding}
                    />
                  ))}
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}

function toggled(set: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(key)) next.add(key);
  return next;
}
