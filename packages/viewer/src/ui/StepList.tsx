// A run's steps as a list, in the inspector (V119, decision 1257): each its sign, its name, and at the
// line's end when it was done or what it waits on.
import type { ReactNode } from 'react';
import { DoneIcon, FailedIcon, IdleIcon, NowIcon, PausedIcon, SpinIcon } from './icons.js';
import { clockClass } from './clock-words.js';
import { tip } from './tip.js';

export type StepState = 'done' | 'now' | 'held' | 'you' | 'todo' | 'bad';

const SIGNS: Record<StepState, () => ReactNode> = {
  done: DoneIcon,
  now: SpinIcon,
  held: PausedIcon,
  you: NowIcon,
  todo: IdleIcon,
  bad: FailedIcon,
};

const STATE_WORDS: Record<StepState, string> = {
  done: 'done',
  now: 'now',
  held: 'held',
  you: 'waits for you',
  todo: 'to come',
  bad: 'failed',
};

export function StepList({
  steps,
  label,
}: {
  /** `more` says what the end's words leave out, in its tooltip. */
  steps: readonly { name: string; state: StepState; end?: ReactNode; more?: string }[];
  label: string;
}) {
  return (
    <ol className="step-list" aria-label={label}>
      {steps.map(({ name, state, end, more }) => {
        const Sign = SIGNS[state];
        return (
          <li key={name} className={`is-${state}`} aria-label={`${name}, ${STATE_WORDS[state]}`}>
            <Sign />
            <span className="step-name">{name}</span>
            {end !== undefined && (
              <span className={clockClass('step-end', end)} {...tip(more)}>
                {end}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
