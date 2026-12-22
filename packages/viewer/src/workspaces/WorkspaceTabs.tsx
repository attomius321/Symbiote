// A workspace's views (V21, V29a; V119, decision 1259): Run (Hive's), Terminal, Thread and Brief as a
// segmented control on its toolbar; and, only once a second terminal is open, the terminals' own tabs
// over them, as Terminal has them: its agent's, then its shells (V45), each by what runs in it.
import type { RefObject } from 'react';
import type { WorkspaceShell } from '@symbiote/core';
import { CloseIcon, PlusIcon } from '../ui/icons.js';
import { MAX_SHELLS, shellName } from './shells.js';
import { tip } from '../ui/tip.js';

export type View = 'terminal' | 'thread' | 'brief' | 'run' | 'shell';
/** The agent's own views: a shell's is picked by its number. */
export type AgentView = Exclude<View, 'shell'>;

const VIEW_NAMES: Record<AgentView, string> = {
  run: 'Run',
  terminal: 'Terminal',
  thread: 'Thread',
  brief: 'Brief',
};

/** The toolbar's segmented control: a shell's view is Terminal's. */
export function ViewSwitch({
  views,
  view,
  onShow,
}: {
  views: AgentView[];
  view: View;
  onShow: (view: AgentView) => void;
}) {
  const shown = view === 'shell' ? 'terminal' : view;
  return (
    <div className="scopes" role="tablist" aria-label="Views">
      {views.map((name) => (
        <button
          key={name}
          type="button"
          role="tab"
          className={shown === name ? 'scope active' : 'scope'}
          aria-selected={shown === name}
          onClick={() => onShow(name)}
        >
          {VIEW_NAMES[name]}
        </button>
      ))}
    </div>
  );
}

/** The terminals' tabs: the agent's by its name, each shell by what runs in it, then a new one. */
export function TerminalTabs({
  stripRef,
  agent,
  shells,
  shown,
  focused,
  onShowAgent,
  onShowShell,
  onCloseShell,
  onOpenShell,
}: {
  /** The strip: the page keeps the picked tab in sight as it scrolls. */
  stripRef: RefObject<HTMLDivElement | null>;
  /** The agent's own terminal: its name and what its state is, where it has one. */
  agent: { name: string; hint: string } | null;
  shells: readonly WorkspaceShell[];
  /** What is shown: the agent's, a shell's by its number, or both side by side. */
  shown: { agent: boolean; shell: number | null };
  /** Side by side, the one the keys go to. */
  focused: 'agent' | 'shell';
  onShowAgent: () => void;
  onShowShell: (number: number) => void;
  onCloseShell: (shell: WorkspaceShell) => void;
  onOpenShell: () => void;
}) {
  const split = shown.agent && shown.shell !== null;
  const tab = (on: boolean, keys: boolean) =>
    ['terminal-tab', on && 'on', on && split && !keys && 'beside'].filter(Boolean).join(' ');
  const full = shells.length >= MAX_SHELLS;
  return (
    <div
      ref={stripRef}
      className="terminal-tabs"
      role="tablist"
      aria-label="Terminals"
      onWheel={(event) => {
        // Many shells scroll the strip sideways: the wheel too, not only a trackpad.
        if (event.deltaX === 0) event.currentTarget.scrollLeft += event.deltaY;
      }}
    >
      {agent && (
        <span className={tab(shown.agent, focused === 'agent')}>
          <button
            type="button"
            role="tab"
            aria-selected={shown.agent}
            {...tip(agent.hint, { side: 'bottom' })}
            onClick={onShowAgent}
          >
            {agent.name}
          </button>
        </span>
      )}
      {shells.map((shell) => {
        const name = shellName(shell.number);
        const on = shown.shell === shell.number;
        return (
          <span key={shell.id} className={tab(on, focused === 'shell')}>
            <button
              type="button"
              role="tab"
              aria-label={name}
              aria-selected={on}
              {...tip(
                shell.running
                  ? `${name}, in the worktree\n${shell.running} runs in it`
                  : `${name}, in the worktree`,
                { side: 'bottom' },
              )}
              onClick={() => onShowShell(shell.number)}
            >
              {shell.running ?? name}
            </button>
            <button
              type="button"
              className="terminal-tab-close"
              aria-label={`Close ${name}`}
              {...tip(`Close ${name}`, { side: 'bottom' })}
              onClick={() => onCloseShell(shell)}
            >
              <CloseIcon />
            </button>
          </span>
        );
      })}
      <button
        type="button"
        className="icon-button terminal-new"
        aria-label="New terminal"
        disabled={full}
        {...tip(
          full
            ? `${MAX_SHELLS} shells are open\nClose one first`
            : 'A new shell in the worktree\nIt runs until you close it or Symbiote quits',
          { side: 'bottom' },
        )}
        onClick={onOpenShell}
      >
        <PlusIcon />
      </button>
    </div>
  );
}
