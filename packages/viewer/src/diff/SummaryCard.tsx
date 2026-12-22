// What the branch does, what it touches and what to check first, over the Graph page's canvas (V118,
// decision 1247; a band since V119). Its words are `summary.ts`'s.
import { useMemo, useState } from 'react';
import type { Finding, Graph } from '@symbiote/core';
import { SeveritySign } from '../graph/SeveritySign.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { ChevronIcon } from '../ui/icons.js';
import { markdownLine, markdownNodes, useMarkdown } from '../ui/markdown.js';
import { plural } from '../ui/plural.js';
import { readStored, writeStored } from '../ui/stored.js';
import { tip } from '../ui/tip.js';
import { FindingWords } from './FindingWords.js';
import type { FindingFold } from './review.js';
import type { AboutAnswer } from './useAbout.js';
import {
  aboutBrief,
  aboutCommits,
  aboutPullRequest,
  checkFirst,
  entriesWords,
  moreSubjects,
  touches,
  touchesWords,
  type About,
} from './summary.js';

/** Where its fold is kept in this browser (`ui/stored.ts`). */
const FOLD_KEY = 'symbiote.viewer.summary-card';

interface Props {
  graph: Graph;
  findings: { shown: Finding[]; folds: FindingFold[] };
  /** A branch review's branch: a workspace's brief says what it does. */
  branch?: string | undefined;
  /** The commits' and a pull request's words, once read. */
  answer: AboutAnswer | null;
  /** Picks the symbol to check first. */
  onPick: (id: string) => void;
}

/** The band; a branch review reads its workspace's brief first (as the head reads its name). */
export function SummaryCard(props: Props) {
  return props.branch ? (
    <BranchSummary {...props} branch={props.branch} />
  ) : (
    <SummaryBody {...props} brief={null} />
  );
}

/** A branch review's: its workspace's brief, read from the list the shell keeps. */
function BranchSummary(props: Props & { branch: string }) {
  const workspace = useWorkspaces().list?.workspaces.find((w) => w.branch === props.branch);
  const brief = workspace ? aboutBrief(workspace.brief, workspace.title) : null;
  return <SummaryBody {...props} brief={brief} />;
}

/** The whole of what it says, asked for: a brief, a description, the other commits. */
function wholeWords(about: About): string | null {
  if (about.source === 'brief') return 'Show the brief';
  if (about.source === 'pull request') return about.whole.trim() ? 'Show the description' : null;
  return about.subjects.length > 1 ? `Show its ${plural(about.subjects.length, 'commit')}` : null;
}

function SummaryBody({ graph, findings, answer, onPick, brief }: Props & { brief: About | null }) {
  const about =
    brief ??
    (answer?.pullRequest
      ? aboutPullRequest(answer.pullRequest.title, answer.pullRequest.description)
      : aboutCommits(answer?.commits ?? []));
  const [folded, setFolded] = useState(() => readStored(FOLD_KEY) === 'folded');
  const [whole, setWhole] = useState(false);
  const lexer = useMarkdown();
  const touched = useMemo(() => touches(graph), [graph]);
  const [changes, users] = touchesWords(touched);
  const first = checkFirst(findings.shown, findings.folds);
  const fold = () => {
    writeStored(FOLD_KEY, folded ? 'open' : 'folded');
    setFolded(!folded);
  };
  // Its own first sentences, else its title (a commit's subject): the toolbar has a brief's.
  const lead = about ? (about.source === 'commits' ? '' : about.text) || about.title : null;
  const more = about && wholeWords(about);
  return (
    <section
      className={`summary-card${folded ? ' folded' : ''}`}
      aria-label="What this branch does"
    >
      <div className="summary-lead">
        <p>
          {/* Without anyone's words, what it changes leads. */}
          {lead ? (lexer ? markdownLine(lexer(lead)) : lead) : changes}{' '}
          {!folded && more && (
            <button type="button" className="link" onClick={() => setWhole(!whole)}>
              {whole ? 'Show less' : more}
            </button>
          )}
        </p>
        <button
          type="button"
          className="icon-button summary-fold"
          aria-expanded={!folded}
          aria-label={folded ? 'Show what this branch does' : 'Fold what this branch does'}
          {...tip(folded ? 'Show what this branch does' : 'Fold it to one line')}
          onClick={fold}
        >
          <ChevronIcon open={!folded} />
        </button>
      </div>
      {!folded && (
        <>
          {whole && about && about.source !== 'commits' && lexer && (
            <div className="markdown summary-whole">{markdownNodes(lexer(about.whole))}</div>
          )}
          {whole && about?.source === 'commits' && <Subjects subjects={about.subjects} />}
          <p className="summary-facts">
            {lead && `${changes} `}
            {/* Who they are, by name: the graph draws them. */}
            <span {...tip(entriesWords(touched))}>{users}</span>
            {'words' in first && ` ${first.words}`}
          </p>
          {'finding' in first && (
            <button
              type="button"
              className="summary-check"
              {...tip(`Pick ${shortName(first.finding.symbol)}`)}
              onClick={() => onPick(first.finding.symbol)}
            >
              <span className="summary-check-first">Check first</span>
              <SeveritySign severity={first.finding.severity} />
              {/* Core's message names its symbol; a click picks it, as the list does. */}
              <span>
                <FindingWords finding={first.finding} />
              </span>
            </button>
          )}
        </>
      )}
    </section>
  );
}

/** A symbol's name in its id: after the file. */
function shortName(id: string): string {
  return id.slice(id.indexOf('#') + 1);
}

/** The commits after the first (the lead): three, and how many more. */
function Subjects({ subjects }: { subjects: readonly string[] }) {
  const { shown, more } = moreSubjects(subjects);
  return (
    <ul className="summary-subjects">
      {shown.map((subject, i) => (
        <li key={i}>{subject}</li>
      ))}
      {more > 0 && <li className="muted">and {more} more</li>}
    </ul>
  );
}
