// What a run did, step by step (V119, as drawn; V92's timeline until then): each step its sign, its name and
// what it did, at the line's end when or how long; under it what it ran, committed or said. Hive's Run tab
// and a merge's page draw theirs with it.
import type { ReactNode } from 'react';
import { clockClass } from '../ui/clock-words.js';
import {
  ChevronIcon,
  DoneIcon,
  FailedIcon,
  IdleIcon,
  PausedIcon,
  SpinIcon,
  StoppedIcon,
  WaitingIcon,
  WarningIcon,
} from '../ui/icons.js';
import { tip } from '../ui/tip.js';

/** A step's sign: done, at work, failed, stopped by Hive, worth a look, the person's turn, held, to come. */
export type ItemState = 'ok' | 'run' | 'fail' | 'stop' | 'warning' | 'you' | 'paused' | 'todo';

const SIGNS: Record<ItemState, () => ReactNode> = {
  ok: DoneIcon,
  run: SpinIcon,
  fail: FailedIcon,
  stop: StoppedIcon,
  warning: WarningIcon,
  you: WaitingIcon,
  paused: PausedIcon,
  todo: IdleIcon,
};

/** A step of a run. */
export function Item({
  name,
  state,
  words,
  end,
  children,
}: {
  name: string;
  state: ItemState;
  words?: ReactNode;
  end?: ReactNode;
  children?: ReactNode;
}) {
  const Sign = SIGNS[state];
  return (
    <li className={`run-item is-${state}`} aria-label={name}>
      <Sign />
      <div className="run-body">
        <div className="run-line">
          <h3>{name}</h3>
          {words && <span className="run-words">{words}</span>}
          {end && <span className={clockClass('run-end', end)}>{end}</span>}
        </div>
        {children}
      </div>
    </li>
  );
}

/** A command a check runs. */
export interface RunCommand {
  command: string;
  mark: 'passed' | 'failed' | 'running' | 'waiting' | 'skipped';
  /** Its time on a clock: "1:58". */
  time?: string;
}

const COMMAND_SIGNS: Record<RunCommand['mark'], [() => ReactNode, string]> = {
  passed: [DoneIcon, 'passed'],
  failed: [FailedIcon, 'failed'],
  running: [SpinIcon, 'running'],
  waiting: [IdleIcon, 'waiting'],
  skipped: [IdleIcon, 'not run'],
};

/**
 * A check's commands, each with its time; under the one that runs or failed the last lines it wrote. A
 * press on one that ran shows all of it (`onOpen`), where its log is kept.
 */
export function RunCommands({
  commands,
  wrote,
  onOpen,
}: {
  commands: readonly RunCommand[];
  /** The last lines of the one that runs, or of the one that failed. */
  wrote?: readonly string[] | undefined;
  onOpen?: ((index: number) => void) | undefined;
}) {
  if (commands.length === 0) return null;
  return (
    <ul className="group run-group" aria-label="Its commands">
      {commands.map(({ command, mark, time }, i) => {
        const [Sign, word] = COMMAND_SIGNS[mark];
        const ran = mark !== 'waiting' && mark !== 'skipped';
        const row = (
          <>
            <Sign />
            <code>{command}</code>
            <span className="run-time">{mark === 'skipped' ? 'Not run' : time}</span>
          </>
        );
        return (
          <li key={i} className={`run-command is-${mark}`}>
            {ran && onOpen ? (
              <button
                type="button"
                className="group-row"
                aria-label={`${command}, ${word}${time ? `, ${time}` : ''}: show what it wrote`}
                {...tip(command.length > 60 ? command : undefined, { code: true })}
                onClick={() => onOpen(i)}
              >
                {row}
                <ChevronIcon open={false} />
              </button>
            ) : (
              <div className="group-row" aria-label={`${command}, ${word}`}>
                {row}
              </div>
            )}
            {(mark === 'running' || mark === 'failed') && wrote && wrote.length > 0 && (
              <pre className="run-wrote" aria-label="The last lines it wrote">
                {wrote.join('\n')}
              </pre>
            )}
          </li>
        );
      })}
    </ul>
  );
}
