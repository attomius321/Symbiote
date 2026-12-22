// The tab of a Symbiote that stopped (NX2): start it again, or close the tab.
import { el, failedSign, loading, nothing, POWER } from './dom.js';
import { shownPath } from './search.js';
import type { Tab } from './tabs.js';
import type { PageState } from './state.js';

/** The panel of a stopped tab: `draw` when its tab is open, `clear` when another is. */
export function stoppedView(
  state: PageState,
  {
    startAgain,
    closeStopped,
  }: {
    startAgain: (root: string) => Promise<void>;
    closeStopped: (root: string) => void;
  },
) {
  const element = el('section', { class: 'nexus-stopped pane', role: 'tabpanel', hidden: true });

  /** What the panel last drew: drawn again only when what it shows changed. */
  let drawn = '';

  function draw(tab: Tab): void {
    const busy = state.restarting.has(tab.root);
    const why = state.restartFailure?.root === tab.root ? state.restartFailure.why : null;
    const where = shownPath(tab.root, state.known?.home ?? '');
    const key = JSON.stringify([tab.root, tab.name, where, busy, why]);
    if (key === drawn) return;
    drawn = key;
    const again = el(
      'button',
      { type: 'button', class: 'button', disabled: busy },
      busy ? loading('Starting…') : 'Start Again',
    );
    again.addEventListener('click', () => void startAgain(tab.root));
    const close = el('button', { type: 'button', class: 'button secondary' }, 'Close Tab');
    close.addEventListener('click', () => closeStopped(tab.root));
    element.setAttribute('aria-label', `${tab.name}, stopped`);
    element.replaceChildren(
      nothing(
        POWER,
        `${tab.name} stopped`,
        el(
          'p',
          {},
          'Start it again here, or run ',
          el('code', {}, 'symbiote view'),
          ` in ${where}: this tab shows it as soon as it answers.`,
        ),
        why &&
          el('p', { class: 'nexus-note failed', role: 'alert' }, failedSign(), el('span', {}, why)),
        el('div', { class: 'nexus-nothing-actions' }, close, again),
      ),
    );
  }

  /** Empties the panel, once, when no stopped tab is open. */
  function clear(): void {
    if (drawn === '') return;
    drawn = '';
    element.replaceChildren();
  }

  return { element, draw, clear };
}
