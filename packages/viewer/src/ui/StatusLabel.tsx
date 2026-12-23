import type { ReactNode } from 'react';
import {
  DoneIcon,
  FailedIcon,
  HexagonIcon,
  IdleIcon,
  PausedIcon,
  SpinIcon,
  WaitingIcon,
  WarningIcon,
} from './icons.js';

/**
 * A state's tone (V88, decision 813; V119, decision 1257), the same in both modes: in progress or the
 * agent's turn (`run`), passed (`ok`), failed or stopped (`error`), paused (`info`), not run
 * (`idle`), the person's turn (`you`, the accent), a real warning, and Hive's own (`hive`, its
 * identity).
 */
export type StatusTone = 'run' | 'ok' | 'error' | 'info' | 'idle' | 'you' | 'warning' | 'hive';

const ICONS: Record<StatusTone, () => ReactNode> = {
  run: SpinIcon,
  ok: DoneIcon,
  error: FailedIcon,
  info: PausedIcon,
  idle: IdleIcon,
  you: WaitingIcon,
  warning: WarningIcon,
  hive: HexagonIcon,
};

/**
 * A status (V88, decision 817; V119, decision 1257): a sign of its own shape and its word, never the
 * colour alone (`ui/status.css`). `className` is the place's own, for its rules and its tests.
 */
export function StatusLabel({
  tone,
  icon,
  className,
  children,
}: {
  tone: StatusTone;
  /** In place of the tone's own icon. */
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const Icon = ICONS[tone];
  return (
    <span className={className ? `status-label ${className}` : 'status-label'} data-tone={tone}>
      {icon ?? <Icon />}
      <span className="status-word">{children}</span>
    </span>
  );
}
