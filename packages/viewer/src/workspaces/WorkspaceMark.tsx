import type { ReactNode } from 'react';
import type { AgentChip } from './workspace-next.js';
import { DoneIcon, FailedIcon, IdleIcon, SpinIcon, WaitingIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';

/** Whose turn it is, in the signs of the sidebar's rows (V119, decision 1257). */
const SIGNS: Record<AgentChip['tone'], () => ReactNode> = {
  working: SpinIcon,
  hive: SpinIcon,
  waiting: WaitingIcon,
  ready: WaitingIcon,
  failed: FailedIcon,
  idle: IdleIcon,
  done: DoneIcon,
};

/** A workspace's mark on its branch (V18b): what its agent is doing, a link to the workspace. */
export function WorkspaceMark({ chip }: { chip: AgentChip & { href: string } }) {
  const Sign = SIGNS[chip.tone];
  return (
    <a
      className={`workspace-mark workspace-mark-${chip.tone}`}
      href={chip.href}
      {...tip(chip.title)}
      aria-label={chip.title}
      onClick={(event) => event.stopPropagation()}
    >
      <Sign />
    </a>
  );
}
