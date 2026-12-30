// The projects window's questions (decisions 542, 928), as the viewer asks them (its `ConfirmDialog`):
// Stop's and `git init`'s. Symbiote's mark, the question, what happens; staying at the left with the
// focus, going on at the right; Escape stays.
import { el, mark, type Child } from './dom.js';
import { shownPath, type Row } from './search.js';
import type { PageState } from './state.js';

/** The question before a Symbiote stops. */
export function confirmStop(name: string): Promise<boolean> {
  return ask({
    question: `Stop ${name}?`,
    detail: [
      'Its terminals end, and any agent working in them. You can open it again from Projects.',
    ],
    stay: 'Keep Running',
    go: 'Stop',
    danger: true,
  });
}

/** The question before `git init` (decision 928). */
export function confirmInit(row: Row, state: { known: PageState['known'] }): Promise<boolean> {
  const where = state.known ? shownPath(row.path, state.known.home) : row.path;
  return ask({
    question: `Make ${row.name} a git repository?`,
    detail: [
      'Symbiote runs ',
      el('code', {}, 'git init'),
      ` in ${where}, which adds a .git folder and nothing else. Its Overview then offers its first commit and a repository on GitHub.`,
    ],
    stay: 'Cancel',
    go: 'Run git init',
    danger: false,
  });
}

function ask({
  question,
  detail,
  stay,
  go,
  danger,
}: {
  question: string;
  detail: Child[];
  stay: string;
  go: string;
  /** Something is lost: its button in red. */
  danger: boolean;
}): Promise<boolean> {
  return new Promise((resolve) => {
    const keep = el('button', { type: 'button', class: 'button secondary' }, stay);
    const yes = el('button', { type: 'button', class: danger ? 'button danger' : 'button' }, go);
    const box = el(
      'div',
      {
        class: 'dialog alert over',
        role: 'alertdialog',
        'aria-modal': 'true',
        'aria-labelledby': 'nexus-ask-question',
        'aria-describedby': 'nexus-ask-detail',
      },
      mark(),
      el('h2', { id: 'nexus-ask-question' }, question),
      el('p', { id: 'nexus-ask-detail' }, ...detail),
      el('div', { class: 'alert-buttons' }, keep, yes),
    );
    const backdrop = el('div', { class: 'dialog-backdrop' }, box);
    const answer = (value: boolean) => {
      backdrop.remove();
      resolve(value);
    };
    keep.addEventListener('click', () => answer(false));
    yes.addEventListener('click', () => answer(true));
    box.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      answer(false);
    });
    document.body.append(backdrop);
    keep.focus();
  });
}
