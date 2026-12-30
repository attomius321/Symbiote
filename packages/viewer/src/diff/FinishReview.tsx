// Finish Review (V119, decision 1254): the toolbar's filled button and what opens from it: a summary,
// the verdict, whether the branch merges; once sent, what that did and what follows it.
import { useCallback, useId, useRef, useState, type ReactNode } from 'react';
import type { FinishResult, Graph } from '@symbiote/core';
import { glassRim } from '../ui/glass-rim.js';
import { Help } from '../ui/Help.js';
import { DoneIcon } from '../ui/icons.js';
import { Loading } from '../ui/Loading.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { useDismiss } from '../ui/useDismiss.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { workspaceHref } from '../workspaces/workspaces.js';
import {
  canFinish,
  canSubmit,
  finishReview,
  postReview,
  toLocalReview,
  toReview,
  type ReviewDraft,
  type ReviewEvent,
} from './comments.js';
import { MergeCheck, MergeNow, useMergeCheck, type MergeAnswer } from './ReviewMerge.js';

export interface ReviewProps {
  forge: 'github' | 'gitlab' | 'local';
  /** The request is the reviewer's own: the forge takes only comments on it (decision 1338). */
  own?: true;
  draft: ReviewDraft;
  onBody: (body: string) => void;
  /** The verdict picked: the page's, so closing the panel, or `g`, keeps it. */
  verdict: ReviewEvent;
  onVerdict: (verdict: ReviewEvent) => void;
  /**
   * The review is being sent: a draft save still pending must not land after it, over the drafts
   * Finish clears (fix-ci-green: a summary's, 300 ms after its typing).
   */
  onSending?: () => void;
  /** The review was posted, with a test asked for at these places: its drafts are done. */
  onPosted: (tests: readonly string[]) => void;
  /** To Check (V120): the places, by id, where the person asks for a test in this review. */
  tests: readonly string[];
  /** To Check's places without an answer. */
  unseen: number;
  /** A branch review (V16). */
  local?: ReviewedBranch;
}

/** A branch review's branch and the tip reviewed. */
export interface ReviewedBranch {
  branch: string;
  head: string;
  /** What an approval merges it into (V17); absent on the default branch's own review. */
  into?: string;
  /** Its last verdict approves this tip. */
  approved?: true;
}

type Submission =
  | { status: 'writing' }
  | { status: 'sending' }
  | { status: 'failed'; error: string }
  /** On the forge. */
  | { status: 'posted'; url: string }
  /** A branch review (V16), just finished. */
  | { status: 'finished'; result: FinishResult }
  /** Approved before the page was opened. */
  | { status: 'approved' };

const VERDICTS: { value: ReviewEvent; label: string; button: string }[] = [
  { value: 'comment', label: 'Comment', button: 'Comment' },
  { value: 'approve', label: 'Approve', button: 'Approve' },
  { value: 'request-changes', label: 'Request changes', button: 'Request Changes' },
];

const short = (sha: string) => sha.slice(0, 7);

/** What a review has so far: "2 comments drafted", "2 comments, 5 tests asked for". */
function drafted(comments: number, tests: number): string {
  if (tests === 0)
    return comments === 0 ? 'No comments yet' : `${plural(comments, 'comment')} drafted`;
  const said = comments > 0 ? `${plural(comments, 'comment')}, ` : '';
  return `${said}${plural(tests, 'test')} asked for`;
}

/** What each verdict asks of the agent on a branch review (areas/reviews.md's table). */
function verdictHint(
  value: ReviewEvent,
  into: string | undefined,
  { comments, tests }: { comments: number; tests: number },
): string {
  if (value === 'approve')
    return into ? `Symbiote’s merger merges it into ${into}.` : 'These commits may be pushed.';
  const answers = value === 'comment';
  if (tests === 0)
    return answers
      ? 'The agent answers each comment.'
      : 'The agent fixes each comment in new commits.';
  if (comments === 0) return 'The agent adds each test you ask for, in new commits.';
  return answers
    ? 'The agent adds the tests and answers each comment.'
    : 'The agent adds the tests and fixes each comment, in new commits.';
}

export function FinishReview({
  graph,
  review,
  canOpen,
  open,
  onOpen,
}: {
  graph: Graph;
  review: ReviewProps;
  /** The server opens files in VS Code: a conflicting one too (V17). */
  canOpen: boolean;
  open: boolean;
  onOpen: (open: boolean) => void;
}) {
  const { forge, draft, verdict, local, tests } = review;
  const [submission, setSubmission] = useState<Submission>({
    status: local?.approved ? 'approved' : 'writing',
  });
  // Seconds on a long-lived branch: asked while the change is read.
  const merge = useMergeCheck(local?.into !== undefined);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => onOpen(false), [onOpen]);
  useDismiss(box, open, close);

  const send = async () => {
    review.onSending?.();
    setSubmission({ status: 'sending' });
    try {
      const { drafts, body } = draft;
      const asked = toLocalReview(drafts, verdict, body, tests);
      setSubmission(
        forge === 'local'
          ? { status: 'finished', result: await finishReview(asked) }
          : {
              status: 'posted',
              url: (await postReview(toReview(graph, drafts, verdict, body))).url,
            },
      );
      review.onPosted(asked.tests ?? []);
    } catch (error) {
      setSubmission({ status: 'failed', error: (error as Error).message });
    }
  };
  // What a review did stands until something new is written. An approval sent no test asked for: they
  // are still there, and nothing new.
  const approved =
    submission.status === 'approved' ||
    (submission.status === 'finished' && submission.result.verdict.event === 'approve');
  const written =
    draft.drafts.length > 0 || draft.body.trim() !== '' || (tests.length > 0 && !approved);
  const sent = !written && submission.status in SENT;
  const site = forge === 'gitlab' ? 'GitLab' : 'GitHub';
  const mergeable = { answer: merge, canOpen };

  return (
    <div className="finish-box" ref={box}>
      <button
        type="button"
        className="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        {...tip(open ? undefined : 'A summary, your verdict, and how it merges', {
          side: 'bottom',
        })}
        onClick={() => onOpen(!open)}
      >
        Finish Review…
      </button>
      {open && (
        <div className="over finish" role="dialog" aria-label="Finish the review" ref={glassRim}>
          {sent ? (
            <Sent
              submission={submission}
              site={site}
              local={local}
              merge={mergeable}
              onAnother={() => setSubmission({ status: 'writing' })}
            />
          ) : (
            <ReviewForm
              review={review}
              site={site}
              merge={mergeable}
              sending={submission.status === 'sending'}
              error={submission.status === 'failed' ? submission.error : undefined}
              onCancel={close}
              onSend={() => void send()}
            />
          )}
        </div>
      )}
    </div>
  );
}

/** The submissions that did something: the panel says what. */
const SENT = { posted: true, finished: true, approved: true };

interface Mergeable {
  answer: MergeAnswer | null;
  canOpen: boolean;
}

/** The review to send: its summary, its verdict, what of it is drafted. */
function ReviewForm({
  review,
  site,
  merge,
  sending,
  error,
  onCancel,
  onSend,
}: {
  review: ReviewProps;
  site: string;
  merge: Mergeable;
  sending: boolean;
  error: string | undefined;
  onCancel: () => void;
  onSend: () => void;
}) {
  const { forge, own, draft, verdict, local, tests, unseen } = review;
  const id = useId();
  const ready =
    !sending &&
    (local
      ? canFinish(draft.drafts, verdict, draft.body, tests)
      : canSubmit(draft.drafts, verdict, draft.body));
  return (
    <form
      className="finish-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSend();
      }}
    >
      <h2 className="finish-title">
        Finish the review
        {local && (
          <Help label="Where the verdict goes">
            The verdict and its comments stay in this repository, for the agent to read.{' '}
            {local.into
              ? `Approve, then Merge: Symbiote merges ${short(local.head)} into ${local.into} (or a branch you pick), checks it and lands it.`
              : 'Approve tells it these commits may be pushed.'}
          </Help>
        )}
      </h2>
      <textarea
        className="comment-input"
        aria-label="Review summary"
        placeholder={local ? 'Summary for the agent (optional)' : 'Summary (optional)'}
        autoFocus
        value={draft.body}
        onChange={(e) => review.onBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || !ready) return;
          e.preventDefault();
          onSend();
        }}
      />
      <div className="verdicts" role="radiogroup" aria-label="Verdict">
        {VERDICTS.map((option) => (
          <label key={option.value} className="verdict">
            {/* Named by the verdict; what it asks of the agent describes it. */}
            <input
              type="radio"
              name="event"
              value={option.value}
              aria-label={option.label}
              {...(local ? { 'aria-describedby': `${id}-${option.value}` } : {})}
              {...(own && option.value !== 'comment'
                ? { disabled: true, 'aria-describedby': `${id}-own` }
                : {})}
              checked={verdict === option.value}
              onChange={() => review.onVerdict(option.value)}
            />
            <span className="verdict-name">{option.label}</span>
            {local && (
              <span className="verdict-hint" id={`${id}-${option.value}`}>
                {verdictHint(option.value, local.into, {
                  comments: draft.drafts.length,
                  tests: tests.length,
                })}
              </span>
            )}
          </label>
        ))}
      </div>
      {own && (
        <p className="finish-note" id={`${id}-own`}>
          This pull request is yours: {site} takes only comments from its author.
        </p>
      )}
      {forge === 'gitlab' && verdict === 'request-changes' && (
        <p className="finish-note">
          GitLab gets a note marked “Changes requested”, and your approval is withdrawn.
        </p>
      )}
      {verdict === 'approve' && tests.length + unseen > 0 && (
        <p className="finish-note">
          {[
            ...(tests.length > 0
              ? [
                  `You asked for ${plural(tests.length, 'test')}: Approve leaves ${tests.length === 1 ? 'it' : 'them'} out.`,
                ]
              : []),
            ...(unseen > 0
              ? [`${unseen === 1 ? '1 place is' : `${unseen} places are`} not looked at.`]
              : []),
          ].join(' ')}
        </p>
      )}
      {local?.into && <MergeCheck into={local.into} {...merge} />}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="finish-foot">
        <span className="finish-drafted">{drafted(draft.drafts.length, tests.length)}</span>
        <button type="button" className="button secondary" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="submit"
          className="button"
          disabled={!ready}
          {...(ready || sending
            ? tip('Send the review', { keys: 'Ctrl+Enter' })
            : tip('Write a summary or a comment first'))}
        >
          {sending ? (
            <Loading inline>Sending…</Loading>
          ) : local ? (
            VERDICTS.find((v) => v.value === verdict)?.button
          ) : (
            `Submit to ${site}`
          )}
        </button>
      </div>
    </form>
  );
}

/**
 * What a review did and what follows it: the page on the forge; Symbiote's merge of an approved
 * branch (V26), or what its agent does with it when asked.
 */
function Sent({
  submission,
  site,
  local,
  merge,
  onAnother,
}: {
  submission: Submission;
  site: string;
  local: ReviewedBranch | undefined;
  merge: Mergeable;
  onAnother: () => void;
}) {
  const result = submission.status === 'finished' ? submission.result : undefined;
  const event = submission.status === 'approved' ? 'approve' : result?.verdict.event;
  const words =
    submission.status === 'posted'
      ? 'Review posted'
      : event === 'approve'
        ? `Approved ${short(result?.verdict.head ?? local?.head ?? '')}`
        : event === 'request-changes'
          ? 'Changes requested'
          : 'Comments recorded';
  return (
    <section className={submission.status === 'posted' ? 'sent posted' : 'sent finished'}>
      <h2 className="finish-title">
        <DoneIcon />
        {words}
        <button type="button" className="link end" onClick={onAnother}>
          Write another
        </button>
      </h2>
      {submission.status === 'posted' && (
        <Next>
          <a className="button" href={submission.url} target="_blank" rel="noreferrer">
            Open on {site}
          </a>
        </Next>
      )}
      {local && event !== 'approve' && (
        <>
          <p className="finish-note">
            The agent finds your review in {`symbiote/reviews/${local.branch}/`}.
            {result?.again &&
              ' When it is done, Symbiote breaks the same code again. Only what still goes unnoticed comes back to you.'}
          </p>
          <TellAgent branch={local.branch} text={result?.text} />
        </>
      )}
      {local && event === 'approve' && !local.into && (
        <>
          <p className="finish-note">
            The agent may push these commits when you ask it to act on this review.
          </p>
          <TellAgent branch={local.branch} text={result?.text} />
        </>
      )}
      {local?.into && event === 'approve' && (
        <MergeNow
          branch={local.branch}
          head={local.head}
          before={
            <>
              <p className="finish-note">Symbiote merges it, checks it and lands it.</p>
              <MergeCheck into={local.into} {...merge} />
            </>
          }
        >
          <TellAgent branch={local.branch} text={result?.text} quiet />
        </MergeNow>
      )}
    </section>
  );
}

const Next = ({ children }: { children: ReactNode }) => (
  <div className="finish-foot">
    <span className="finish-drafted" />
    {children}
  </div>
);

/**
 * The verdict in words for a chat (V16), to copy; on a workspace's branch, a link that opens its
 * panel with them in its box (V18c). `quiet`: beside the merge, which is what follows then.
 */
function TellAgent({
  branch,
  text,
  quiet = false,
}: {
  branch: string;
  text: string | undefined;
  quiet?: boolean;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const workspace = useWorkspaces().list?.workspaces.some((w) => w.branch === branch) ?? false;
  const copy = text !== undefined && (
    <button
      type="button"
      className={quiet ? 'link' : `button${workspace ? ' secondary' : ''}`}
      onClick={() =>
        void navigator.clipboard
          .writeText(text)
          .then(() => setCopied('Copied.'))
          .catch((error: unknown) => setCopied(`Could not copy: ${(error as Error).message}`))
      }
    >
      {quiet ? 'Copy for the agent' : 'Copy for the Agent'}
    </button>
  );
  const send = workspace && (
    <a className={quiet ? 'link' : 'button'} href={`${workspaceHref(branch)}&send=verdict`}>
      {quiet ? 'Send to the agent' : 'Send to the Agent'}
    </a>
  );
  const status = (
    <span className="finish-drafted" role="status">
      {copied}
    </span>
  );
  return quiet ? (
    <p className="finish-tell">
      {copy}
      {send}
      {status}
    </p>
  ) : (
    <div className="finish-foot">
      {status}
      {copy}
      {send}
    </div>
  );
}
