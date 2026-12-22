// A workspace's ⋯ menu (V119, decision 1259): what its tab strip, its thread's bar and its head's rarer
// buttons did, in groups: the terminal, the thread, the agent, then what ends it. Split and VS Code are
// on the toolbar too, where it has the room. Pure: `test/workspace-menu.test.ts`.
import type { MenuAction } from '../ui/menu-lines.js';
import { MAX_SHELLS } from './shells.js';

/** What the menu knows of the workspace's page. */
export interface MenuState {
  /** Being done to it now: its writes wait. */
  busy: boolean;
  /** How many shells are open; null where none can be. */
  shells: number | null;
  /** The agent's terminal and a shell side by side; null where that cannot be. */
  split: boolean | null;
  /** The agent's terminal is open on the page: it takes images. */
  terminal: boolean;
  focus: boolean;
  /** Its worktree is there to open. */
  worktree: boolean;
  /** The thread shows every recorded event, as recorded. */
  raw: boolean;
  /** Its thread's export, without its format. */
  exportFrom: string;
  /** The command that continues its session, where it opens in no terminal here, and why not. */
  talk: { command: string; why: string } | null;
  /** Its agent works or waits: it can be stopped. */
  live: boolean;
  merged: boolean;
}

export interface MenuActions {
  newTerminal: () => void;
  split: () => void;
  insertImage: () => void;
  focus: () => void;
  openInCode: () => void;
  raw: () => void;
  copyThread: () => void;
  talk: () => void;
  copyPrompt: () => void;
  stop: () => void;
  cleanUp: () => void;
}

export function workspaceMenu(state: MenuState, on: MenuActions): (MenuAction | null)[] {
  const { busy, shells, talk } = state;
  const full = shells !== null && shells >= MAX_SHELLS;
  return [
    ...(shells === null
      ? []
      : [
          {
            label: 'New Terminal',
            title: full
              ? `${MAX_SHELLS} shells are open\nClose one first`
              : 'A shell in the worktree\nIt runs until you close it or Symbiote quits',
            disabled: full,
            onSelect: on.newTerminal,
          },
        ]),
    ...(state.split === null
      ? []
      : [
          {
            label: 'Split',
            title: 'The agent and a shell side by side\nA shell opens if none is',
            checked: state.split,
            onSelect: on.split,
          },
        ]),
    ...(state.terminal
      ? [
          {
            label: 'Insert Image…',
            title: 'Attach images to the message being typed\nPNG, JPEG, GIF or WebP',
            onSelect: on.insertImage,
          },
        ]
      : []),
    {
      label: 'Focus',
      title: 'This page alone: no sidebar and no inspector',
      checked: state.focus,
      onSelect: on.focus,
    },
    null,
    {
      label: 'Show Raw Events',
      title: 'In the thread, every line as Symbiote recorded it',
      checked: state.raw,
      onSelect: on.raw,
    },
    { label: 'Export Thread as Markdown', download: `${state.exportFrom}&format=markdown` },
    { label: 'Export Thread as JSON Lines', download: `${state.exportFrom}&format=jsonl` },
    { label: 'Copy Thread as Markdown', onSelect: on.copyThread },
    null,
    ...(state.worktree
      ? [{ label: 'Open in VS Code', disabled: busy, onSelect: on.openInCode }]
      : []),
    ...(talk ? [{ label: 'Talk to the Agent', title: talk.why, onSelect: on.talk }] : []),
    { label: 'Copy the Prompt', disabled: busy, onSelect: on.copyPrompt },
    ...(state.live ? [{ label: 'Stop the Agent', disabled: busy, onSelect: on.stop }] : []),
    null,
    // Merged, Clean Up is the toolbar's own button (V55).
    ...(!state.merged && !state.live
      ? [
          {
            label: 'Clean Up…',
            title: 'Not merged: removes its worktree, keeps its branch',
            danger: true,
            disabled: busy,
            onSelect: on.cleanUp,
          },
        ]
      : []),
  ];
}
