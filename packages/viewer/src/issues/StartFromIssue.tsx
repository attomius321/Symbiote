import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Issue } from '@symbiote/core';
import { useShell } from '../shell/shell-context.js';
import { ConfirmDialog } from '../ui/ConfirmDialog.js';
import { getJson, postJson } from '../ui/http.js';
import { tip } from '../ui/tip.js';
import { workspaceName } from '../workspaces/workspaces.js';
import { begunDraft, draftIsFrom, issueDraft } from './issue-workspace.js';
import type { IssueWork } from './IssueRows.js';

/** The brief not started yet, kept by `symbiote view` for the Start page (V24c). */
const DRAFT_ADDRESS = '/api/workspaces/draft';

/**
 * The toolbar's next step (V119): Start Workspace opens the Start page with the issue as its brief,
 * its text there to read and change before an agent has it. The brief one is still writing is asked
 * about, never replaced; the issue's own is opened as it was left. With a workspace open on the
 * issue, that one opens. Not in Hive mode, where Hive's part starts what the classifier took (1011).
 */
export function StartFromIssue({
  issue,
  work,
}: {
  issue: Issue | undefined;
  work: IssueWork | undefined;
}) {
  const shell = useShell();
  const [busy, setBusy] = useState(false);
  /** Asked before the begun brief is replaced: the draft it is, its title. */
  const [asking, setAsking] = useState<{ draft: unknown; title: string } | null>(null);
  if (work) {
    const { branch } = work.row.workspace;
    return (
      <button
        type="button"
        className="button"
        {...tip(workspaceName(work.row.workspace), { side: 'bottom' })}
        onClick={() => shell?.navigate({ page: 'workspace', branch })}
      >
        Open Workspace
      </button>
    );
  }

  const failed = (error: unknown) =>
    shell?.notify({ text: `The brief was not made: ${(error as Error).message}`, error: true });
  const write = (from: Issue, draft: unknown) =>
    postJson(DRAFT_ADDRESS, issueDraft(from, draft)).then(() => shell?.startWorkspace());
  const start = async (from: Issue) => {
    setBusy(true);
    try {
      const draft = await getJson<unknown>(DRAFT_ADDRESS);
      const begun = begunDraft(draft);
      if (draftIsFrom(draft, from)) shell?.startWorkspace();
      else if (begun !== null) setAsking({ draft, title: begun });
      else await write(from, draft);
    } catch (error) {
      failed(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="button"
        disabled={!issue || busy}
        {...tip(
          issue ? 'Its brief is the issue, to read and change first' : 'Pick an issue first',
          {
            side: 'bottom',
          },
        )}
        onClick={() => issue && void start(issue)}
      >
        Start Workspace
      </button>
      {issue &&
        asking &&
        // Over the window: the toolbar's glass would hold a fixed box in itself.
        createPortal(
          <ConfirmDialog
            question="Replace the brief you began?"
            detail={`${asking.title ? `“${asking.title}”` : 'A brief without a title'} is not started yet. The brief from issue #${issue.number} takes its place.`}
            leave="Replace It"
            stay="Keep It"
            onLeave={() => {
              setAsking(null);
              write(issue, asking.draft).catch(failed);
            }}
            onStay={() => setAsking(null)}
          />,
          document.body,
        )}
    </>
  );
}
