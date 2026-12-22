// A workspace's terminals (V45, V89; decision 831): its agent's and a shell's, side by side in Split,
// the agent's first at one place in the tree.
import type { WorkspaceShell } from '@symbiote/core';
import type { ReactNode } from 'react';
import { AgentTerminal, type OpenedTerminal } from './AgentTerminal.js';
import { Nothing } from '../ui/Nothing.js';
import { TerminalIcon } from '../ui/icons.js';

/** Under a terminal that ended: why, and what opens it again. */
export function TerminalEnd({ why, onAgain }: { why: string; onAgain: () => void }) {
  return (
    <p className="term-foot" role="status">
      The terminal {why === 'exited' ? 'ended' : 'lost its session'}.
      <button type="button" className="button secondary" onClick={onAgain}>
        Open Again
      </button>
    </p>
  );
}

/** The terminals shown: the agent's, a shell's, or both. */
export function TermPanes({
  branch,
  agent,
  shell,
  asking,
  onOpen,
  ended,
  onAgain,
  attempt,
  leavesKeys,
  onOpened,
  onEnded,
  onShellEnded,
  onQuiet,
  onFocused,
}: {
  branch: string;
  /** The agent's is shown. */
  agent: boolean;
  /** The shell shown, alone or beside it. */
  shell: WorkspaceShell | undefined;
  /** Opening the terminal continues a stopped session: asked first. */
  asking: boolean;
  onOpen: () => void;
  /** The agent's terminal ended: why. */
  ended: string | null;
  onAgain: () => void;
  /** Bumped to open the agent's terminal again. */
  attempt: number;
  /** The agent's takes no focus as it opens. */
  leavesKeys: boolean;
  onOpened: (opened: OpenedTerminal | null) => void;
  onEnded: (why: string) => void;
  onShellEnded: (id: string) => void;
  /** A shell's output stopped: what runs in it may have changed. */
  onQuiet: () => void;
  /** Side by side, which one the keys go to. */
  onFocused: (pane: 'agent' | 'shell') => void;
}) {
  if (!agent && !shell) return null;
  const half = (key: string, pane: 'agent' | 'shell', body: ReactNode) => (
    <div key={key} className="term-half" onFocusCapture={() => onFocused(pane)}>
      {body}
    </div>
  );
  return (
    <div className="term-halves">
      {/* The agent's first, at one place in the tree whether Split is on or off: a toggle resizes its
          terminal, never attaches it again (decision 831). */}
      {agent &&
        half(
          'agent',
          'agent',
          asking ? (
            <Nothing
              icon={<TerminalIcon />}
              title="The session is stopped"
              action={
                <button type="button" className="button" onClick={onOpen}>
                  Open the Terminal
                </button>
              }
            >
              <p>Opening its terminal continues it where it stopped.</p>
            </Nothing>
          ) : (
            <>
              <AgentTerminal
                key={attempt}
                branch={branch}
                leavesKeys={leavesKeys}
                onOpened={onOpened}
                onEnded={onEnded}
              />
              {ended && <TerminalEnd why={ended} onAgain={onAgain} />}
            </>
          ),
        )}
      {shell &&
        half(
          `shell-${shell.id}`,
          'shell',
          <AgentTerminal
            key={shell.id}
            id={shell.id}
            onEnded={() => onShellEnded(shell.id)}
            onQuiet={onQuiet}
          />,
        )}
    </div>
  );
}
