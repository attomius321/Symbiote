// The Graph page's summary card (V118, decision 1247): what the branch does, what it touches and
// what to check first, above the canvas. Its words are `summary.ts`'s.
import { useEffect, useMemo, useState } from 'react';
import type { Finding, Graph } from '@symbiote/core';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { AlertIcon, ChevronIcon, FailedIcon } from '../ui/icons.js';
import { markdownLine, markdownNodes, useMarkdown } from '../ui/markdown.js';
import { readStored, writeStored } from '../ui/stored.js';
import { tip } from '../ui/tip.js';
import type { FindingFold } from './review.js';
import {
  aboutBrief,
  aboutCommits,
  aboutPullRequest,
  checkFirst,
  moreSubjects,
  touches,
  touchesWords,
  type About,
} from './summary.js';

/** Where the card's fold is kept in this browser (`ui/stored.ts`). */
const FOLD_KEY = 'symbiote.viewer.summary-card';

/** What `./api/about` answers: the commits' subjects, and a pull request's own words. */
interface AboutAnswer {
  commits: string[];
  pullRequest?: { title: string; description: string };
}

/** The change's `./api/about`, read once a graph; none where it is not served (a graph file). */
function useAboutAnswer(graph: Graph): AboutAnswer | null {
  const [answer, setAnswer] = useState<AboutAnswer | null>(null);
  useEffect(() => {
    let live = true;
    setAnswer(null);
    fetch('./api/about')
      .then((response) => (response.ok ? (response.json() as Promise<AboutAnswer>) : null))
      .then((value) => live && setAnswer(value))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [graph]);
  return answer;
}

interface Props {
  graph: Graph;
  findings: { shown: Finding[]; folds: FindingFold[] };
  /** A branch review's branch: a workspace's brief says what it does. */
  branch?: string | undefined;
  /** Picks the symbol to check first. */
  onPick: (id: string) => void;
}

/** The card; a branch review reads its workspace's brief first (as the head reads its name). */
export function SummaryCard(props: Props) {
  return props.branch ? (
    <BranchSummary {...props} branch={props.branch} />
  ) : (
    <SummaryBody {...props} brief={null} />
  );
}

/** A branch review's card: its workspace's brief, read from the list the shell keeps. */
function BranchSummary(props: Props & { branch: string }) {
  const workspace = useWorkspaces().list?.workspaces.find((w) => w.branch === props.branch);
  const brief = workspace ? aboutBrief(workspace.brief, workspace.title) : null;
  return <SummaryBody {...props} brief={brief} />;
}

const SOURCE_WORDS: Record<About['source'], string> = {
  brief: 'from its brief',
  'pull request': 'from the pull request',
  commits: 'from its commits',
};

function SummaryBody({ graph, findings, onPick, brief }: Props & { brief: About | null }) {
  const answer = useAboutAnswer(graph);
  const about =
    brief ??
    (answer?.pullRequest
      ? aboutPullRequest(answer.pullRequest.title, answer.pullRequest.description)
      : aboutCommits(answer?.commits ?? []));
  const [folded, setFolded] = useState(() => readStored(FOLD_KEY) === 'folded');
  const [whole, setWhole] = useState(false);
  const lexer = useMarkdown();
  const touched = useMemo(() => touchesWords(touches(graph)), [graph]);
  const first = checkFirst(findings.shown, findings.folds);
  const fold = () => {
    writeStored(FOLD_KEY, folded ? 'open' : 'folded');
    setFolded(!folded);
  };
  const title = about?.title ?? touched[0];
  return (
    <section
      className={`summary-card${folded ? ' folded' : ''}`}
      aria-label="What this branch does"
    >
      <div className="summary-card-head">
        <span className="summary-card-label">What this branch does</span>
        {about && <span className="summary-card-from">{SOURCE_WORDS[about.source]}</span>}
        {folded && <span className="summary-card-folded-title">{title}</span>}
        <button
          type="button"
          className="summary-card-fold"
          aria-expanded={!folded}
          {...tip(folded ? 'Show what this branch does' : 'Fold it to one line')}
          onClick={fold}
        >
          {folded ? 'Show' : 'Fold'}
          <ChevronIcon open={!folded} />
        </button>
      </div>
      {!folded && (
        <>
          {about && <h2 className="summary-card-title">{about.title}</h2>}
          {about && about.source !== 'commits' && (
            <div className="summary-card-about">
              {whole && lexer ? (
                <div className="markdown summary-card-whole">
                  {markdownNodes(lexer(about.whole))}
                </div>
              ) : (
                <p>{lexer ? markdownLine(lexer(about.text)) : about.text}</p>
              )}
              <button
                type="button"
                className="link summary-card-more"
                onClick={() => setWhole(!whole)}
              >
                {whole
                  ? 'Show less'
                  : about.source === 'brief'
                    ? 'Show the brief'
                    : 'Show the description'}
              </button>
            </div>
          )}
          {about?.source === 'commits' && <Subjects subjects={about.subjects} />}
          <div className="summary-card-parts">
            <div className="summary-card-part">
              <h3 className="summary-card-label">What it touches</h3>
              <p>{touched.join(' ')}</p>
            </div>
            <div className="summary-card-part">
              <h3 className="summary-card-label">Check first</h3>
              {'finding' in first ? (
                <button
                  type="button"
                  className="summary-card-check"
                  data-severity={first.finding.severity}
                  {...tip(`Pick ${shortName(first.finding.symbol)}`)}
                  onClick={() => onPick(first.finding.symbol)}
                >
                  {first.finding.severity === 'error' ? <FailedIcon /> : <AlertIcon />}
                  {/* Core's message names its symbol; a click picks it, as the Findings tab does. */}
                  <span>{first.finding.message}</span>
                </button>
              ) : (
                <p>{first.words}</p>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

/** A symbol's name in its id: after the file. */
function shortName(id: string): string {
  return id.slice(id.indexOf('#') + 1);
}

/** The commits after the first (the title): three, and how many more. */
function Subjects({ subjects }: { subjects: readonly string[] }) {
  const { shown, more } = moreSubjects(subjects);
  if (shown.length === 0) return null;
  return (
    <ul className="summary-card-subjects">
      {shown.map((subject, i) => (
        <li key={i}>{subject}</li>
      ))}
      {more > 0 && <li className="muted">and {more} more</li>}
    </ul>
  );
}
