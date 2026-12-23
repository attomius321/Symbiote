// The person's answer to an item of To Check (V120, decision 1304): it is right, a test is asked for,
// or a comment says what is wrong. A key each; an answer goes on to the next item that waits.
import { useState } from 'react';
import type { ReviewFile, ToCheckResult } from '@symbiote/core';
import { tip } from '../ui/tip.js';
import { anchorLine, type Anchor } from './comments.js';
import type { FileComments } from './FilesPage.js';
import { CommentForm, DraftNote } from './LineComment.js';
import { commentAnchor, commentsOn, type CheckItem } from './to-check.js';
import type { CheckReview } from './useCheckReview.js';

export function CheckAnswers({
  check,
  item,
  result,
  files,
  comments,
}: {
  check: CheckReview;
  item: Exclude<CheckItem, { kind: 'new' }>;
  result: ToCheckResult;
  files: readonly ReviewFile[];
  /** Absent until the graph is there: a comment is about its symbol. */
  comments: FileComments | undefined;
}) {
  /** The comment being written, `editing` one there already; its words. */
  const [writing, setWriting] = useState<{ anchor: Anchor; editing?: string } | null>(null);
  const [text, setText] = useState('');
  const drafts = comments ? commentsOn(item, result, comments.drafts) : [];
  const answer = check.answers.get(item.key);
  const button = (is: 'right' | 'test', name: string, keys: string, says: string) => (
    <button
      type="button"
      className="button secondary"
      aria-pressed={answer === is}
      {...tip(says, { keys })}
      // The focus stays on it for the next item: a double click answers one.
      onClick={(event) => event.detail < 2 && check.give(is)}
    >
      {name}
    </button>
  );
  const write = () => {
    const anchor = commentAnchor(item, result, files);
    if (!anchor) return;
    setText('');
    setWriting({ anchor });
  };
  const add = () => {
    if (!writing || !comments) return;
    setWriting(null);
    if (writing.editing !== undefined) return comments.onEdit(writing.editing, text);
    comments.onAdd(writing.anchor, text);
    check.said();
  };
  return (
    <>
      <div className="check-answers" role="group" aria-label="Your answer">
        {button('right', 'It’s Right', 'y', 'You read it and it is right')}
        {item.kind === 'place' &&
          button(
            'test',
            'Ask for a Test',
            't',
            'The agent adds a test that fails when this breaks',
          )}
        <button
          type="button"
          id="check-comment"
          className="button secondary"
          aria-pressed={drafts.length > 0 || writing !== null}
          disabled={!comments}
          {...tip(
            comments ? 'Tell the agent what is wrong' : 'Comments open once the change is analyzed',
            { keys: 'c' },
          )}
          onClick={write}
        >
          Comment…
        </button>
      </div>
      {(drafts.length > 0 || writing) && (
        <div className="check-comments">
          {drafts.map(
            (draft) =>
              writing?.editing !== draft.id && (
                <DraftNote
                  key={draft.id}
                  draft={draft}
                  on={draft.anchor ? anchorLine(draft.anchor) : 'on this'}
                  onEdit={() => {
                    if (!draft.anchor) return;
                    setText(draft.body);
                    setWriting({ anchor: draft.anchor, editing: draft.id });
                  }}
                  onRemove={() => comments?.onRemove(draft.id)}
                />
              ),
          )}
          {writing && (
            <CommentForm
              text={text}
              onText={setText}
              placeholder="What is wrong?"
              where={null}
              editing={writing.editing !== undefined}
              onCancel={() => setWriting(null)}
              onAdd={add}
            />
          )}
        </div>
      )}
    </>
  );
}
