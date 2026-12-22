// The change's facts, in the inspector of a review (V119, decision 1254): on Files when asked for, on
// Graph while no symbol is picked. What the page's head held until then (V90, decision 839).
import type { ReactNode } from 'react';
import type { BranchReviewInfo, Finding, Graph, ReviewFile } from '@symbiote/core';
import { diffName, revisionsLabel } from '../shell/pages.js';
import { SeveritySign } from '../graph/SeveritySign.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { briefTip, workspaceHref, workspaceName } from '../workspaces/workspaces.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { commitCount } from './DiffHead.js';
import { FileTotals } from './FileTotals.js';
import { findingCounts } from './review.js';

export function ChangeFacts({
  graph,
  review,
  commits,
  files,
  shown,
  onFinding,
}: {
  graph: Graph;
  review: BranchReviewInfo | undefined;
  commits: readonly string[] | undefined;
  files: readonly ReviewFile[];
  /** The findings listed (`foldFindings`' `shown`). */
  shown: readonly Finding[];
  onFinding: (finding: Finding) => void;
}) {
  const request = graph.changeRequest;
  const { symbols, filesChanged } = graph.stats;
  const bySeverity = findingCounts(shown);
  return (
    <>
      <section className="inspector-section change-facts">
        <h2 className="section-head">This change</h2>
        <dl className="fact-list">
          {/* Only a review reads the workspaces: a diff of two commits asks nothing more. */}
          {review && <WorkspaceFact branch={review.branch} />}
          {request && (
            <Fact name="Request">
              <a className="link" href={request.url} target="_blank" rel="noreferrer">
                {diffName(graph)}
              </a>
            </Fact>
          )}
          {review && <Fact name="Branch">{review.branch}</Fact>}
          {review?.into && <Fact name="Into">{review.into}</Fact>}
          {commitCount(commits) && <Fact name="Commits">{commitCount(commits)}</Fact>}
          {review && (
            <Fact name="Last review">
              <span className="review-after">{lastReview(review.since)}</span>
            </Fact>
          )}
          <Fact name="Compared">
            <span className="revisions" {...tip(revisionsLabel(graph))}>
              {revisionsLabel(graph)}
            </span>
          </Fact>
          <Fact name="Files">
            <span className="summary">
              <span className="summary-files">{filesChanged}</span> <FileTotals files={files} />
            </span>
          </Fact>
          <Fact name="Symbols">
            <span className="summary-symbols">
              {counts([
                ['added', symbols.added],
                ['edited', symbols.modified],
                ['removed', symbols.removed],
              ]) || 'none changed'}
            </span>
          </Fact>
          {graph.since && (
            <Fact name={`Since ${graph.since.sha.slice(0, 7)}`}>
              <SinceWords graph={graph} />
            </Fact>
          )}
        </dl>
        {review?.note && <p className="change-note">{review.note}</p>}
      </section>
      <section className="inspector-section change-findings">
        <h2 className="section-head">
          Findings <span className="count">{shown.length}</span>
        </h2>
        {bySeverity.length === 0 ? (
          <p className="change-note">Nothing found that needs a look.</p>
        ) : (
          bySeverity.map(({ severity, words }) => (
            <button
              key={severity}
              type="button"
              className="finding-count"
              data-severity={severity}
              {...tip('Go to the first of them')}
              onClick={() => {
                const first = shown.find((finding) => finding.severity === severity);
                if (first) onFinding(first);
              }}
            >
              <SeveritySign severity={severity} />
              {words}
            </button>
          ))
        )}
      </section>
    </>
  );
}

/** What a branch review covers beside the last one (V15): null when there was none. */
function lastReview(since: number | null): string {
  if (since === null) return 'none yet';
  return `${since === 0 ? 'no commits' : plural(since, 'commit')} since`;
}

/** "8 added, 1 removed": those there are. */
const counts = (parts: readonly (readonly [string, number])[]) =>
  parts
    .filter(([, n]) => n > 0)
    .map(([word, n]) => `${n} ${word}`)
    .join(', ');

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </>
);

/** The workspace whose branch it is, a link to it (V18b). */
function WorkspaceFact({ branch }: { branch: string }) {
  const workspace = useWorkspaces().list?.workspaces.find((f) => f.branch === branch);
  if (!workspace) return null;
  return (
    <Fact name="Workspace">
      <a className="link" href={workspaceHref(branch)} {...tip(briefTip(workspace.brief))}>
        {workspaceName(workspace)}
      </a>
    </Fact>
  );
}

/** How this version compares with the earlier one (`--since`). */
function SinceWords({ graph }: { graph: Graph }) {
  const since = graph.since;
  if (!since) return null;
  const count = (status: string) => graph.nodes.filter((n) => n.since === status).length;
  return (
    <span
      className="chip-since"
      {...tip(
        since.dropped.length
          ? `No longer changed\n${since.dropped.join(', ')}`
          : `Compared with ${since.ref}`,
      )}
    >
      {counts([
        ['new', count('new')],
        ['updated', count('updated')],
        ['the same', count('same')],
        ['dropped', since.dropped.length],
      ])}
    </span>
  );
}
