// A comment on a line (V60; V90, decision 844): one that is drafted, and the form that writes one.
// Under its line on Files, under a place's answers on To Check (V120).
import type { KeyboardEvent, ReactNode } from 'react';
import { tip } from '../ui/tip.js';
import type { Draft } from './comments.js';

/** A comment not sent yet: what it is on, its words, Edit and Delete. */
export function DraftNote({
  draft,
  on,
  onEdit,
  onRemove,
}: {
  draft: Draft;
  /** "on this line", "on slugify". */
  on: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const line = draft.anchor?.line ?? '';
  return (
    <div>
      <div className="draft-where">
        <span>
          <strong>You</strong> {on}, not sent yet
        </span>
        <button
          type="button"
          className="link"
          aria-label={`Edit comment on line ${line}`}
          onClick={onEdit}
        >
          Edit
        </button>
        <button
          type="button"
          className="link"
          aria-label={`Delete comment on line ${line}`}
          onClick={onRemove}
        >
          Delete
        </button>
      </div>
      <p className="draft-body">{draft.body}</p>
    </div>
  );
}

/** A comment's form as it opens: under the last line in view, its buttons would be out of it. */
const wholeInView = (form: HTMLElement | null) => form?.scrollIntoView({ block: 'nearest' });

/** The form that writes a comment, or one again (`editing`): Ctrl+Enter adds it, Escape leaves it. */
export function CommentForm({
  text,
  onText,
  placeholder,
  where,
  editing,
  onCancel,
  onAdd,
}: {
  text: string;
  onText: (text: string) => void;
  placeholder: string;
  /** The line it goes on, in words. */
  where: ReactNode;
  editing: boolean;
  onCancel: () => void;
  onAdd: () => void;
}) {
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      if (text.trim()) onAdd();
    } else if (event.key === 'Escape') onCancel();
  };
  return (
    <div className="file-comment-form" ref={wholeInView}>
      <textarea
        id="comment-input"
        className="comment-input"
        aria-label="Comment"
        placeholder={placeholder}
        autoFocus
        value={text}
        onChange={(e) => onText(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="comment-actions">
        <span className="comment-on">{where}</span>
        <button type="button" className="button secondary" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="button"
          onClick={onAdd}
          disabled={!text.trim()}
          {...tip(editing ? 'Save the comment' : 'Add the comment', { keys: 'Ctrl+Enter' })}
        >
          {editing ? 'Save Comment' : 'Add Comment'}
        </button>
      </div>
    </div>
  );
}
