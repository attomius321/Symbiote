// The steps of a merge or a run (V93, decisions 880, 884; V119, decision 1257): each its sign, its
// name and a detail, in order, then the figures at the end (the queue and the time on a merge; the
// turn, commits, round, time or spend on a workspace).
import type { ReactNode } from 'react';
import { DoneIcon, FailedIcon, IdleIcon, SpinIcon, WaitingIcon } from './icons.js';

export type PipelineState = 'done' | 'now' | 'you' | 'todo' | 'bad';

export interface PipelineStep {
  name: string;
  state: PipelineState;
  detail?: ReactNode;
  /** In progress: how far, 0–1, as a bar under its words. */
  progress?: number | undefined;
}

export interface PipelineCell {
  label: string;
  value: ReactNode;
  /** Under the value. */
  words?: ReactNode;
  /** The value's tone: the person's turn in the accent. */
  tone?: 'you';
}

const SIGNS: Record<PipelineState, () => ReactNode> = {
  done: DoneIcon,
  now: SpinIcon,
  you: WaitingIcon,
  todo: IdleIcon,
  bad: FailedIcon,
};

const STATE_WORDS: Record<PipelineState, string> = {
  done: 'done',
  now: 'now',
  you: 'waits for you',
  todo: 'to come',
  bad: 'failed',
};

/** A step's sign, for the lists that draw the same steps elsewhere (the inspector's Progress). */
export function StepSign({ state }: { state: PipelineState }) {
  const Sign = SIGNS[state];
  return (
    <span className="pipeline-sign" aria-hidden="true">
      <Sign />
    </span>
  );
}

export function Pipeline({
  steps,
  cells,
  label,
}: {
  steps: readonly PipelineStep[];
  cells: readonly PipelineCell[];
  label: string;
}) {
  return (
    <section className="pipeline" aria-label={label}>
      <ol className="pipeline-steps">
        {steps.map((step) => (
          <li
            key={step.name}
            className={`pipeline-step is-${step.state}`}
            aria-label={`${step.name}, ${STATE_WORDS[step.state]}`}
          >
            <StepSign state={step.state} />
            <span className="pipeline-words">
              <span className="pipeline-name">{step.name}</span>
              {step.detail !== undefined && <span className="pipeline-detail">{step.detail}</span>}
              {step.progress !== undefined && (
                <span
                  className="pipeline-progress"
                  role="progressbar"
                  aria-label={`${step.name}, against its last run`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(step.progress * 100)}
                >
                  <i style={{ width: `${step.progress * 100}%` }} />
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
      {cells.length > 0 && (
        <dl className="pipeline-cells">
          {cells.map((cell) => (
            <div key={cell.label} className="pipeline-cell">
              <dt>{cell.label}</dt>
              <dd className={`pipeline-value${cell.tone ? ` tone-${cell.tone}` : ''}`}>
                {cell.value}
              </dd>
              {cell.words !== undefined && <dd className="pipeline-cell-words">{cell.words}</dd>}
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
