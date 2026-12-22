// "⋯": the rarer actions of what is picked, in a menu under its button, drawn as the viewer's
// `MoreActions`.
import { CHECK, el, icon, MORE } from './dom.js';

export interface MenuAction {
  label: string;
  onSelect: () => void;
}

export interface MoreActions {
  element: HTMLElement;
  button: HTMLButtonElement;
  isOpen: () => boolean;
}

/**
 * The button and its menu. `done`: what an action has just done, said by a check in place of the
 * dots. `closed`: called when the menu closes, so what is around it may be drawn again.
 */
export function moreActions(
  actions: readonly MenuAction[],
  { name, done, closed }: { name: string; done: string | null; closed: () => void },
): MoreActions {
  const button = el(
    'button',
    {
      type: 'button',
      class: 'icon-button',
      'aria-label': done ?? `More actions for ${name}`,
      title: done ?? 'More actions',
      'aria-haspopup': 'menu',
      'aria-expanded': 'false',
    },
    icon(done ? CHECK : MORE),
  );
  const element = el('div', { class: 'more-actions' }, button);
  let menu: HTMLElement | null = null;

  const away = (event: PointerEvent) => {
    if (!element.contains(event.target as Node)) close();
  };

  function close(): void {
    if (!menu) return;
    if (menu.contains(document.activeElement)) button.focus();
    menu.remove();
    menu = null;
    button.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', away);
    // Focus gone to a frame, or the window behind another.
    window.removeEventListener('blur', close);
    closed();
  }

  function open(): void {
    const items = actions.map((action) => {
      const item = el('button', { type: 'button', role: 'menuitem' }, action.label);
      item.addEventListener('click', () => {
        close();
        action.onSelect();
      });
      return item;
    });
    menu = el(
      'div',
      { class: 'more-menu over', role: 'menu', 'aria-label': `More actions for ${name}` },
      ...items,
    );
    element.append(menu);
    button.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', away);
    window.addEventListener('blur', close);
  }

  button.addEventListener('click', () => (menu ? close() : open()));
  element.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu) {
      event.preventDefault();
      close();
      return;
    }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    if (!menu) open();
    const items = [...(menu?.querySelectorAll('button') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = at < 0 ? (step > 0 ? 0 : items.length - 1) : at + step;
    items[(next + items.length) % items.length]?.focus();
  });

  return { element, button, isOpen: () => menu !== null };
}
