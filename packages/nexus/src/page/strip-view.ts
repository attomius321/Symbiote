// The projects window's tabs, on its toolbar (decision 551; V119): Projects, then each running
// Symbiote with its dot; one that stopped, a ring and its ×. The arrows, Home and End move between
// them.
import { CLOSE, el, icon, type Child } from './dom.js';
import { shownPath } from './search.js';
import { checkoutText, type Tab } from './tabs.js';
import type { PageState } from './state.js';

/** The tabs over the page's state: `draw` draws them again when what they show changed. */
export function stripView(
  state: PageState,
  {
    select,
    closeStopped,
  }: {
    select: (root: string | null, options?: { focusFrame?: boolean }) => void;
    closeStopped: (root: string) => void;
  },
) {
  const strip = el('div', { class: 'nexus-tabs', role: 'tablist', 'aria-label': 'Projects' });

  /** What the tabs last showed: drawn again only when it changed. */
  let drawn = '';

  function draw(): void {
    const home = state.known?.home ?? '';
    const key = JSON.stringify([
      state.selected,
      home,
      state.tabs.map((t) => [t.root, t.name, t.url !== null, t.branch, t.head]),
    ]);
    if (key === drawn) return;
    drawn = key;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.tab;
    strip.replaceChildren(
      tabButton(null, {}, 'Projects'),
      ...state.tabs.map((tab) =>
        tab.url === null ? stoppedTab(tab, home) : runningTab(tab, home),
      ),
    );
    if (focused !== undefined) tabOf(focused)?.focus();
    // Among many, the open one is in sight.
    strip.querySelector('[aria-selected="true"]')?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
    });
  }

  const tabOf = (root: string) =>
    strip.querySelector<HTMLElement>(`[data-tab="${CSS.escape(root)}"]`);

  const name = (tab: Tab) => el('span', { class: 'nexus-tab-name' }, tab.name);

  const runningTab = (tab: Tab, home: string) =>
    tabButton(
      tab.root,
      { title: `${shownPath(tab.root, home)}\n${checkoutText(tab)}` },
      el('span', { class: 'nexus-dot', 'aria-hidden': 'true' }),
      name(tab),
    );

  /** A stopped tab closes: its × inside it, a button of its own. */
  function stoppedTab(tab: Tab, home: string): HTMLElement {
    const button = tabButton(
      tab.root,
      { title: shownPath(tab.root, home) },
      el('span', { class: 'nexus-dot stopped', 'aria-hidden': 'true' }),
      name(tab),
      el('span', { class: 'nexus-tab-state' }, 'stopped'),
    );
    const close = el(
      'button',
      {
        type: 'button',
        class: 'icon-button nexus-tab-close',
        'aria-label': `Close ${tab.name}`,
        title: 'Close',
      },
      icon(CLOSE),
    );
    close.addEventListener('click', () => closeStopped(tab.root));
    return el('div', { class: 'nexus-tab-box', role: 'presentation' }, button, close);
  }

  function tabButton(
    root: string | null,
    more: Record<string, string>,
    ...children: Child[]
  ): HTMLButtonElement {
    const open = root === state.selected;
    const button = el(
      'button',
      {
        type: 'button',
        role: 'tab',
        class: 'nexus-tab',
        'aria-selected': open ? 'true' : 'false',
        tabindex: open ? '0' : '-1',
        'data-tab': root ?? '',
        ...more,
      },
      ...children,
    );
    button.addEventListener('click', () => select(root, { focusFrame: true }));
    return button;
  }

  // The tabs by the keys, as a tab list has them: the arrows, Home and End.
  strip.addEventListener('keydown', (event) => {
    const buttons = [...strip.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    const to =
      event.key === 'ArrowRight'
        ? (at + 1) % buttons.length
        : event.key === 'ArrowLeft'
          ? (at - 1 + buttons.length) % buttons.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : -1;
    const next = buttons[to];
    if (!next) return;
    event.preventDefault();
    const root = next.dataset.tab ?? '';
    select(root === '' ? null : root);
    tabOf(root)?.focus();
  });

  return { element: strip, draw };
}
