// What a workspace's thread is answered with (V18c; V119): a strip at its foot with one field, one
// message that continues the agent's session. Sending to an agent that works, or waits on a prompt, ends
// its turn, so that is asked first (decision 82). Under a plan that waits (V89, decisions 833, 834),
// Approve Plan beside it, which sends the plan's OK; with its terminal, both are typed there and sent.
import type { WorkspaceThread } from '@symbiote/core';
import { ConfirmDialog } from '../ui/ConfirmDialog.js';
import type { replyMode } from './thread-items.js';
import { tip } from '../ui/tip.js';

export function ReplyForm({
  hidden,
  who,
  text,
  mode,
  verdict,
  confirming,
  busy,
  waitingFor,
  plan = false,
  inTerminal = false,
  onText,
  onSend,
  onApprove,
  onCancel,
}: {
  hidden: boolean;
  /** Who it goes to: its agent's name. */
  who: string;
  text: string;
  mode: ReturnType<typeof replyMode>;
  /** The review's verdict, in words for the agent; null when there is none to send. */
  verdict: WorkspaceThread['verdict'] | null;
  /** Sending stops the agent's turn: asked before it is sent. */
  confirming: boolean;
  busy: boolean;
  /** What the agent waits on, said when sending stops it. */
  waitingFor: string | undefined;
  /** A plan waits for the person's OK: Send and Approve Plan. */
  plan?: boolean;
  /** What is sent is typed into the agent's terminal (decision 834). */
  inTerminal?: boolean;
  onText: (text: string) => void;
  /** Sends the text; `stop`: its turn stopped first, as asked. */
  onSend: (stop: boolean) => void;
  /** Sends the plan's OK. */
  onApprove?: () => void;
  onCancel: () => void;
}) {
  const approve = plan && onApprove;
  const send = mode === 'stop-and-send' && !approve ? 'Stop and Send' : 'Send';
  return (
    <form
      hidden={hidden}
      className="reply"
      onSubmit={(event) => {
        event.preventDefault();
        onSend(false);
      }}
    >
      <textarea
        aria-label="Reply to the agent"
        placeholder={
          mode === 'none' ? 'No session to answer: start the agent again' : `Reply to ${who}`
        }
        value={text}
        rows={1}
        disabled={mode === 'none'}
        {...(approve && inTerminal
          ? tip('Typed into its terminal and sent there\nIt answers there', { side: 'top' })
          : {})}
        onChange={(event) => onText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            // Nothing typed under a plan: Ctrl+Enter approves it, as its button says.
            if (approve && text.trim() === '') onApprove();
            else onSend(false);
          }
        }}
      />
      {verdict && (
        <button
          type="button"
          className="button ghost"
          {...tip(
            `Your ${verdict.event === 'approve' ? 'approval' : 'review'} at ${verdict.head.slice(0, 7)}\nPuts it in the field, in words for the agent`,
            { side: 'top' },
          )}
          onClick={() => onText(verdict.text)}
        >
          Send the Verdict
        </button>
      )}
      <button
        type="submit"
        className={approve ? 'button secondary' : 'button'}
        disabled={busy || mode === 'none' || text.trim() === ''}
        {...tip(send, approve ? { side: 'top' } : { keys: 'Ctrl+Enter', side: 'top' })}
      >
        {send}
      </button>
      {approve && (
        <button
          type="button"
          className="button"
          disabled={busy}
          {...tip(
            `Sends: Your plan is approved.\nBuild it as planned, and commit in small steps.`,
            { keys: 'Ctrl+Enter', side: 'top' },
          )}
          onClick={onApprove}
        >
          Approve Plan
        </button>
      )}
      {confirming && (
        <ConfirmDialog
          question="Stop its turn and send this?"
          detail={
            waitingFor
              ? `It waits on you (${waitingFor}). Sending ends its turn, and that with it.`
              : 'It is at work. Sending ends its turn.'
          }
          leave="Stop and Send"
          stay="Cancel"
          danger={false}
          busy={busy}
          onLeave={() => onSend(true)}
          onStay={onCancel}
        />
      )}
    </form>
  );
}
