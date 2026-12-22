// The toolbar's middle in a workspace (V119, decision 1263; V89's bar under the terminal until then):
// what waits or what goes on, ticking; opened, the agent's own words, the keys that answer them and
// where to go. None of its buttons answers the agent's prompt for the person (decision 828).
import type { ReactNode } from 'react';
import type { MergeEntry, ThreadEntry } from '@symbiote/core';
import { Capsule } from '../ui/Capsule.js';
import {
  DoneIcon,
  FailedIcon,
  IdleIcon,
  NoteIcon,
  PausedIcon,
  SpinIcon,
  StoppedIcon,
  WaitingIcon,
} from '../ui/icons.js';
import { MAC } from '../ui/keys.js';
import { tip } from '../ui/tip.js';
import { useNow, useSecondsWhile } from './clock.js';
import {
  capsuleAt,
  capsuleOf,
  capsuleTicks,
  promptKey,
  type CapsuleKey,
  type CapsuleModel,
} from './capsule-words.js';
import type { WorkspaceRow } from './workspace-groups.js';

/** Symbiote's own keys in its terminals (V36, V38): ⌘ on macOS, where Ctrl+V stays the agent's. */
const TERMINAL_KEYS: CapsuleKey[] = [
  { keys: [MAC ? '⌘' : 'Ctrl', 'Click'], what: 'opens a path' },
  { keys: [MAC ? '⌘' : 'Ctrl', 'V'], what: 'pastes an image' },
  { keys: MAC ? ['⌘', 'K'] : ['Ctrl', 'Shift', 'K'], what: 'finds anything' },
];

/** The sign of what the toolbar's middle says. */
export const CAPSULE_SIGNS: Record<CapsuleModel['tone'], () => ReactNode> = {
  you: WaitingIcon,
  run: SpinIcon,
  error: FailedIcon,
  stop: StoppedIcon,
  ok: DoneIcon,
  info: PausedIcon,
  idle: IdleIcon,
  note: NoteIcon,
};

/** "Enter allows it. Esc says no and ends its turn." */
function Keys({ keys }: { keys: readonly CapsuleKey[] }) {
  return keys.map(({ keys: chord, what }, i) => (
    <span key={what}>
      {i > 0 && ' '}
      <kbd>{chord.map((key) => (MAC && key === 'Enter' ? 'Return' : key)).join(' ')}</kbd> {what}.
    </span>
  ));
}

export function AgentCapsule({
  row,
  entries,
  merge,
  merges,
  stopping,
  terminalShown,
  waiting,
  onTerminal,
  onThread,
  onMerge,
  onNext,
  onVerdict,
}: {
  row: WorkspaceRow;
  /** Its thread: the agent's own notices are in it. */
  entries: readonly ThreadEntry[];
  /** Its newest entry in the merge queue, and the queue. */
  merge: MergeEntry | undefined;
  merges: readonly MergeEntry[];
  /** Its stop asked, until the server answers (V48). */
  stopping: boolean;
  /** The agent's terminal (or a shell) is shown: its keys apply. */
  terminalShown: boolean;
  /** The other workspaces waiting for the person, in the sidebar's order. */
  waiting: string[];
  /** Shows the agent's terminal and focuses it; absent where there is none. */
  onTerminal?: () => void;
  onThread: () => void;
  onMerge: () => void;
  onNext: (branch: string) => void;
  /** Types the review's verdict into the open terminal, without Enter (decision 114). */
  onVerdict?: () => void;
}) {
  // Its age moves with the page's clock, a clock of seconds each second.
  useNow();
  const now = Date.now();
  const model = capsuleOf({ row, entries, merge, merges, now });
  useSecondsWhile(!stopping && capsuleTicks(model, now));
  if (stopping) {
    return <Capsule sign={<SpinIcon />} word="Stopping" detail="its agent" label="Its agent" />;
  }
  const Sign = CAPSULE_SIGNS[model.tone];
  const at = capsuleAt(model, now);
  const yours = model.tone === 'you';
  // What waits is the agent's prompt, not a merge or a review.
  const agent = yours && row.workspace.agent.state === 'needs-you';
  const [after] = waiting;
  const symbiotes = model.keys.length === 0 && model.terminalKeys && terminalShown;
  return (
    <Capsule
      className="agent-capsule"
      sign={<Sign />}
      word={model.word}
      label={model.title}
      progress={model.progress}
      {...(model.detail ? { detail: model.detail } : {})}
      {...(at ? { at } : {})}
    >
      <h2>{model.title}</h2>
      {model.questions?.map(({ question, options }) => (
        <div key={question} className="capsule-question">
          <p>{question}</p>
          {options.length > 0 && (
            <ul>
              {options.map((option) => (
                <li key={option}>{option}</li>
              ))}
            </ul>
          )}
        </div>
      ))}
      {model.says && (model.code ? <pre>{model.says}</pre> : <p>{model.says}</p>)}
      {model.note && <p className="muted">{model.note}</p>}
      {model.keys.length > 0 && (
        <p className="muted">
          In its terminal, <Keys keys={model.keys} />
        </p>
      )}
      {symbiotes && (
        <p className="muted">
          In the terminal, <Keys keys={[...TERMINAL_KEYS, promptKey(row.workspace.agent.kind)]} />
        </p>
      )}
      <div className="capsule-buttons">
        <span className="muted">
          {yours && waiting.length > 0
            ? `${waiting.length} other${waiting.length === 1 ? ' waits' : 's wait'}`
            : ''}
        </span>
        {onVerdict && (
          <button
            type="button"
            className="button secondary"
            {...tip('Types its first line and where the review is\nEnter sends it')}
            onClick={onVerdict}
          >
            Send the Verdict
          </button>
        )}
        {model.plan && terminalShown && (
          <button type="button" className="button secondary" onClick={onThread}>
            Read the Plan
          </button>
        )}
        {model.thread && (
          <button type="button" className="button secondary" onClick={onThread}>
            Read Its Thread
          </button>
        )}
        {model.merge && (
          <button type="button" className="button secondary" onClick={onMerge}>
            Show the Merge
          </button>
        )}
        {agent && !terminalShown && !model.plan && !model.thread && onTerminal && (
          <button type="button" className="button secondary" onClick={onTerminal}>
            Answer in Its Terminal
          </button>
        )}
        {yours && after && (
          <button
            type="button"
            className="button secondary"
            {...tip(after)}
            onClick={() => onNext(after)}
          >
            Next Waiting
          </button>
        )}
      </div>
    </Capsule>
  );
}
