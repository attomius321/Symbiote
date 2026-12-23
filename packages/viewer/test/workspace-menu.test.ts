import { describe, expect, it, vi } from 'vitest';
import { menuLines } from '../src/ui/menu-lines.js';
import { workspaceMenu, type MenuState } from '../src/workspaces/workspace-menu.js';

// V119 (decision 1259): the tab strip's, the thread's bar's and the head's rarer buttons, in ⋯.
const state = (over: Partial<MenuState> = {}): MenuState => ({
  busy: false,
  shells: 0,
  terminal: true,
  split: false,
  focus: false,
  worktree: true,
  raw: false,
  exportFrom: '/api/workspaces/activity/export?branch=b',
  talk: null,
  live: true,
  startable: false,
  reviewable: false,
  merged: false,
  ...over,
});
const on = {
  newTerminal: vi.fn(),
  split: vi.fn(),
  insertImage: vi.fn(),
  focus: vi.fn(),
  openInCode: vi.fn(),
  raw: vi.fn(),
  copyThread: vi.fn(),
  talk: vi.fn(),
  copyPrompt: vi.fn(),
  review: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  cleanUp: vi.fn(),
};
const lines = (over?: Partial<MenuState>) => menuLines(workspaceMenu(state(over), on));
const labels = (over?: Partial<MenuState>) => lines(over).map((line) => line?.label ?? '—');

describe('workspaceMenu', () => {
  it('an agent at work in its terminal: no Clean Up until it stops', () => {
    expect(labels()).toEqual([
      'New Terminal',
      'Split',
      'Insert Image…',
      'Focus',
      '—',
      'Show Raw Events',
      'Export Thread as Markdown',
      'Export Thread as JSON Lines',
      'Copy Thread as Markdown',
      '—',
      'Open in VS Code',
      'Copy the Prompt',
      'Stop the Agent',
    ]);
  });

  it('stopped, with no terminal here: how to talk to it, and Clean Up last, in red', () => {
    const shown = lines({
      shells: null,
      split: null,
      terminal: false,
      worktree: false,
      live: false,
      talk: { command: 'claude attach s1', why: 'claude attach s1' },
    });
    expect(shown.map((line) => line?.label ?? '—')).toEqual([
      'Focus',
      '—',
      'Show Raw Events',
      'Export Thread as Markdown',
      'Export Thread as JSON Lines',
      'Copy Thread as Markdown',
      '—',
      'Talk to the Agent',
      'Copy the Prompt',
      '—',
      'Clean Up…',
    ]);
    expect(shown.at(-1)).toMatchObject({ danger: true });
  });

  it('merged: Clean Up is on the toolbar, and what is rare then is here', () => {
    const shown = labels({ live: false, merged: true, startable: true, reviewable: true });
    expect(shown).not.toContain('Clean Up…');
    expect(shown.slice(shown.indexOf('Copy Thread as Markdown') + 1)).toEqual([
      '—',
      'Review',
      'Start the Agent',
      'Open in VS Code',
      'Copy the Prompt',
    ]);
    // Until then each is a button of the toolbar's.
    const open = labels({ live: false, startable: true, reviewable: true });
    expect(open).not.toContain('Review');
    expect(open).not.toContain('Start the Agent');
  });

  it('says what is on, waits while something is done to it, and no ninth shell', () => {
    const shown = lines({ busy: true, shells: 8, split: true, focus: true, raw: true });
    const of = (label: string) => shown.find((line) => line?.label === label);
    expect(of('Split')?.checked).toBe(true);
    expect(of('Focus')?.checked).toBe(true);
    expect(of('Show Raw Events')?.checked).toBe(true);
    expect(of('New Terminal')?.disabled).toBe(true);
    expect(of('Stop the Agent')?.disabled).toBe(true);
    expect(of('Export Thread as JSON Lines')?.download).toBe(
      '/api/workspaces/activity/export?branch=b&format=jsonl',
    );
  });
});
