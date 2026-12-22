import { useEffect, useState } from 'react';
import type { WorkspaceAgainst, WorkspaceChanges, WorkspaceFileChange } from '@symbiote/core';
import {
  againstOptions,
  baseTitle,
  commitTitle,
  fileTitle,
  moreText,
  sinceText,
} from './changes.js';
import { FileRow, Lines } from './FileRow.js';
import { getJson, postJson, serverWords } from '../ui/http.js';
import { reloadWorkspaces } from './useWorkspaces.js';
import { shortAge } from './workspaces.js';
import { tip } from '../ui/tip.js';
import { Loading } from '../ui/Loading.js';

export { FileRow, Lines };

/**
 * A workspace's changes (V29d), read when it is picked and with every read of the list (on focus,
 * every 5 s while an agent works or waits): the last answer stays drawn while the next is read.
 */
export function useChanges(
  branch: string,
  version: unknown,
  /** Changed to read them again now (V65: after a pick of what it is reviewed against). */
  again = 0,
  /** False: not read (the page read them already, V89). */
  on = true,
): WorkspaceChanges | string | null {
  const [changes, setChanges] = useState<WorkspaceChanges | string | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    fetch(`/api/workspaces/changes?branch=${encodeURIComponent(branch)}`)
      .then(async (response) =>
        response.ok
          ? ((await response.json()) as WorkspaceChanges)
          : `Could not read its changes: ${serverWords(await response.text())}`,
      )
      .then((read) => {
        // An error keeps what was read before.
        if (live) setChanges((before) => (typeof read === 'string' && before ? before : read));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [branch, version, again, on]);
  return changes;
}

/**
 * The branch a workspace is reviewed against (V65), at the end of Commits' heading: where it started,
 * or a branch picked here; its Review, these changes and the merge check follow. Read once per
 * branch; the words alone until then, or when it cannot be read.
 */
function AgainstChoice({
  branch,
  changes,
  onPicked,
  onSaid,
}: {
  branch: string;
  changes: WorkspaceChanges;
  onPicked: () => void;
  onSaid: (words: string, error?: boolean) => void;
}) {
  const [against, setAgainst] = useState<WorkspaceAgainst | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    setAgainst(null);
    getJson<WorkspaceAgainst>(`/api/workspaces/against?branch=${encodeURIComponent(branch)}`)
      .then((read) => live && setAgainst(read))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [branch]);
  if (!against) return <span className="muted">{sinceText(changes.since)}</span>;
  const pick = (value: string) => {
    setBusy(true);
    postJson<WorkspaceAgainst>('/api/workspaces/against', { branch, against: value || null })
      .then((read) => {
        setAgainst(read);
        onPicked();
        return reloadWorkspaces();
      })
      .catch((e: unknown) => onSaid((e as Error).message, true))
      .finally(() => setBusy(false));
  };
  // What is picked in its own few words; the choices in full are the system's list over it.
  const since = against.against ?? changes.since ?? against.from ?? against.base.slice(0, 7);
  return (
    <span className="pop-up" {...tip(baseTitle(changes.base, changes.since))}>
      <span aria-hidden="true">Since {since}</span>
      <select
        aria-label="Review against"
        value={against.against ?? ''}
        disabled={busy}
        onChange={(event) => pick(event.target.value)}
      >
        {againstOptions(against).map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </span>
  );
}

/** Whether a tool's subject (a path, maybe absolute) names the repo-relative `path`. */
const isPath = (subject: string, path: string) => subject === path || subject.endsWith(`/${path}`);

function Files({
  files,
  editing,
  onOpen,
}: {
  files: { count: number; listed: WorkspaceFileChange[] };
  /** The file the agent edits now (V89): the wheel is at it. */
  editing?: string | undefined;
  onOpen: (file: WorkspaceFileChange) => void;
}) {
  const more = moreText(files.count, files.listed.length);
  return (
    <>
      <ul className="changes-list">
        {files.listed.map((file) => (
          <li key={file.path}>
            <FileRow
              file={file}
              label={`Open the changes to ${file.path} in VS Code`}
              hover={fileTitle(file)}
              editing={editing !== undefined && isPath(editing, file.path)}
              onOpen={onOpen}
            />
          </li>
        ))}
      </ul>
      {more && <p className="muted changes-more">{more}</p>}
    </>
  );
}

/** A commit's time: today's as the time of day, as the proofs write it (V93); older, its age. */
function commitTime(iso: string, now: number): string {
  const date = new Date(iso);
  if (date.toDateString() !== new Date(now).toDateString()) return shortAge(iso, now);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(date.getHours())}:${two(date.getMinutes())}`;
}

/**
 * A workspace's branch in the inspector's sections (V29d, decision 186; V119): the files its worktree
 * has not committed, live, the one its agent edits marked; its commits since the fork point; and the
 * files they change, what Review will show. A file opens as its diff in VS Code, what its row counts
 * (V43): the branch's from the fork point, one not committed from the worktree's HEAD.
 */
export function ChangesSections({
  branch,
  changes,
  finished = false,
  planned = false,
  editing,
  onPicked,
  onSaid,
}: {
  branch: string;
  /** As read: words when they could not be, null until they are. */
  changes: WorkspaceChanges | string | null;
  /**
   * A finished workspace's (V77), in History: read only — what it is reviewed against is not
   * picked — and no worktree, so nothing not committed.
   */
  finished?: boolean;
  /** Its plan waits for the person's OK: nothing is changed before it. */
  planned?: boolean;
  editing?: string | undefined;
  /** What it is reviewed against was picked: its changes are read again. */
  onPicked: () => void;
  /** How opening a file went, in words. */
  onSaid: (words: string, error?: boolean) => void;
}) {
  if (changes === null || typeof changes === 'string') {
    return (
      <section className="inspector-section" aria-label="Changes">
        <h2 className="section-head">Changes</h2>
        {changes === null ? (
          <Loading className="muted">Reading its changes…</Loading>
        ) : (
          <p className="error">{changes}</p>
        )}
      </section>
    );
  }
  const opener = (uncommitted: boolean) => (file: WorkspaceFileChange) =>
    void postJson('/api/workspaces/diff', {
      branch,
      file: file.path,
      ...(file.previousPath ? { previousPath: file.previousPath } : {}),
      ...(uncommitted ? { uncommitted } : {}),
    }).then(
      () => onSaid(`Opened the changes to ${file.path} in VS Code`),
      (e: unknown) => onSaid((e as Error).message, true),
    );
  const { uncommitted, commits, files } = changes;
  const nothing = uncommitted?.count === 0 && commits.count === 0 && files.count === 0;
  if (planned && nothing) {
    return (
      <section className="inspector-section" aria-label="Changes">
        <h2 className="section-head">Changes</h2>
        <p className="muted">None before your OK</p>
      </section>
    );
  }
  const more = moreText(commits.count, commits.listed.length);
  return (
    <>
      {!finished && uncommitted?.count !== 0 && (
        <section className="inspector-section" aria-label="Not committed">
          <h2 className="section-head">
            Not committed
            {uncommitted && <span className="count">{uncommitted.count}</span>}
          </h2>
          {uncommitted ? (
            <Files files={uncommitted} editing={editing} onOpen={opener(true)} />
          ) : (
            <p className="muted">Its worktree is gone</p>
          )}
        </section>
      )}
      <section className="inspector-section" aria-label="Commits">
        <h2 className="section-head">
          Commits
          {commits.count > 0 && <span className="count">{commits.count}</span>}
          <span className="end">
            {finished ? (
              <span className="muted">{sinceText(changes.since)}</span>
            ) : (
              <AgainstChoice
                branch={branch}
                changes={changes}
                onPicked={onPicked}
                onSaid={onSaid}
              />
            )}
          </span>
        </h2>
        {changes.tip === null ? (
          <p className="muted">
            {finished ? 'Where its branch ended is not known' : 'Its branch is gone'}
          </p>
        ) : commits.count === 0 ? (
          <p className="muted">None yet</p>
        ) : (
          <ol className="changes-list">
            {commits.listed.map((commit) => (
              <li key={commit.sha} className="commit-line" {...tip(commitTitle(commit))}>
                <code>{commit.sha.slice(0, 7)}</code>
                <span className="commit-line-subject">{commit.subject}</span>
                <time dateTime={commit.date}>{commitTime(commit.date, Date.now())}</time>
              </li>
            ))}
          </ol>
        )}
        {more && <p className="muted changes-more">{more}</p>}
      </section>
      {files.count > 0 && (
        <section className="inspector-section" aria-label="Files">
          <h2 className="section-head">
            Files
            <span className="count">{files.count}</span>
            <span className="end">
              <Lines added={files.added} removed={files.removed} />
            </span>
          </h2>
          <Files files={files} onOpen={opener(false)} />
        </section>
      )}
    </>
  );
}

/** A finished workspace's changes (V77), in History: read here, and read only. */
export function ChangesPanel({
  branch,
  version,
  finished = false,
  onSaid,
}: {
  branch: string;
  /** The list as last read: the changes are read again with it. */
  version: unknown;
  finished?: boolean;
  /** How opening a file went, in words. */
  onSaid: (words: string) => void;
}) {
  const [picks, setPicks] = useState(0);
  const changes = useChanges(branch, version, picks);
  return (
    <div className="changes" role="group" aria-label="Changes">
      <ChangesSections
        branch={branch}
        changes={changes}
        finished={finished}
        onPicked={() => setPicks((n) => n + 1)}
        onSaid={onSaid}
      />
    </div>
  );
}
