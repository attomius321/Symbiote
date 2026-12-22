// A workspace: its agent's terminal, its thread with the plan, its brief. The terminal is where the
// person spends most of their time, so everything here gives it room.
(() => {
  const { act, bar, more, next, seg, tb, sec, kv, file, win, side, esc } = K;
  const t = (cls, s) => `<span class="${cls}">${s}</span>`;
  const add = (n, s) => `      ${t('td', n)} <span class="ta">+ ${esc(s)}</span>`;
  /** A line inside Claude's box, from a line with ╭ to one with ╰: `term` draws the frame. */
  const box = (s = '') => s;
  const del = (n, s) => `      ${t('td', n)} <span class="tr">- ${esc(s)}</span>`;
  const same = (n, s) => `      ${t('td', n)}   ${esc(s)}`;
  const line = (n, s) => `      ${t('td', String(n).padStart(2))} ${esc(s)}`;
  const did = (what, on, said) => [`${t('tg', '●')} <b>${what}</b>(${on})`, t('td', `  ⎿  ${said}`), ''];
  // What scrolled away before it: the plan, and the first edits.
  const BEFORE = [
    `<span class="tu">&gt; A signed-in customer can save the cart and find it again. Plan first. </span>`,
    '',
    '● I’ll look at the cart, at accounts, and at how an order is stored.',
    '',
    ...did('Read', 'src/cart/cart.ts', 'Read 88 lines'),
    ...did('Read', 'src/accounts/session.ts', 'Read 54 lines'),
    ...did('Search', 'pattern: "requireSession", path: "src"', 'Found 4 files'),
    ...did('Read', 'src/catalog/products.ts', 'Read 61 lines'),
    '● <b>Save a cart for later</b>',
    '',
    '  A cart lives only in memory: it is lost when the page closes.',
    '',
    `  1. ${t('tb1', 'src/cart/saved.ts')} (new): saveCart and loadCart, one cart an account`,
    `  2. ${t('tb1', 'src/api/carts.ts')} (new): PUT /carts/:account saves, GET loads`,
    `  3. ${t('tb1', 'src/ui/cart-view.ts')}: a Save for later button, shown when signed in`,
    '  4. Tests: a saved cart loads the same; a product removed since is dropped',
    '',
    '  Prices are not stored: a loaded cart is priced again from the catalog.',
    '',
  ];
  const LINES = [
    ...BEFORE,
    `<span class="tu">&gt; Your plan is approved. Build it as planned, and commit in small steps. </span>`,
    '',
    '● I’ll start with where the cart is stored.',
    '',
    `${t('tg', '●')} <b>Update</b>(src/accounts/session.ts)`,
    t('td', '  ⎿  Updated src/accounts/session.ts with 2 additions and 1 removal'),
    same('11', 'export interface Session {'),
    del('12', '  account: string;'),
    add('12', '  /** Whose cart, and whose orders. */'),
    add('13', '  accountId: string;'),
    same('14', '}'),
    '',
    `${t('tg', '●')} <b>Write</b>(src/cart/saved.ts)`,
    t('td', '  ⎿  Wrote 38 lines to src/cart/saved.ts'),
    line(1, "import type { Cart } from './cart';"),
    line(2, ''),
    line(3, '/** Where carts are kept: Postgres, or a map in the tests. */'),
    line(4, 'export interface CartStore {'),
    line(5, '  put(account: string, cart: string): Promise<void>;'),
    line(6, '  get(account: string): Promise<string | undefined>;'),
    line(7, '}'),
    line(8, ''),
    line(9, '/** Saves an account’s cart over the one before it. */'),
    line(10, 'export function saveCart(store: CartStore, account: string, cart: Cart) {'),
    t('td', '     … +28 lines (ctrl+r to expand)'),
    '',
    `${t('tg', '●')} <b>Update</b>(src/api/carts.ts)`,
    t('td', '  ⎿  Updated src/api/carts.ts with 14 additions'),
    add('10', "import { loadCart, saveCart } from '../cart/saved';"),
    add('24', "router.put('/carts/:account', requireSession, async (req, res) => {"),
    add('25', '  await saveCart(store, req.params.account, req.body);'),
    add('26', '  res.status(204).end();'),
    '',
    `${t('tg', '●')} <b>Bash</b>(npm test -- saved)`,
    `  ${t('td', '⎿')}  ${t('tg', '✓')} a saved cart loads the same ${t('td', '(3.1 ms)')}`,
    `     ${t('tg', '✓')} a product removed since is dropped, with a note ${t('td', '(1.4 ms)')}`,
    t('td', '     … +4 lines (ctrl+r to expand)'),
    '',
    '● Saving needs a database, and the project has none yet. I’ll add Postgres’s',
    '  driver.',
    '',
    `${t('to', '●')} <b>Bash</b>(npm install pg)`,
    t('td', '  ⎿  Running…'),
    '',
    '╭',
    box(`${t('tb1', '<b>Bash command</b>')}`),
    box(),
    box('  npm install pg'),
    box(`  ${t('td', 'Install the Postgres driver for saved carts')}`),
    box(),
    box('Do you want to proceed?'),
    box(t('tb1', '❯ 1. Yes')),
    box('  2. Yes, and don’t ask again for npm install in this project'),
    box('  3. No, and tell Claude what to do differently (esc)'),
    '╰',
  ];
  // A terminal is a grid, and a sign the font lacks comes from another font, of another width: each
  // such sign gets a cell of its own, and the frame is drawn with a border, as xterm.js draws it.
  const cells = (l) => l.replace(/[^\x00-\x7f’…]/g, (c) => `<i>${c}</i>`);
  const term = (lines) => {
    let html = '';
    let inside = null;
    for (const l of lines) {
      if (l.includes('╭')) inside = [];
      else if (l.includes('╰')) { html += `<span class="tbox">${inside.join('\n')}\n</span>`; inside = null; }
      else if (inside) inside.push(cells(l) || ' ');
      else html += `${cells(l)}\n`;
    }
    return `<div class="term"><pre>${html}</pre></div>`;
  };
  Object.assign(K, { term, box, tone: t });
  const DEV = [
    `${t('td', 'storefront/feature-saved-carts')} ${t('tb1', '❯')} npm run dev`,
    '',
    `  ${t('tg', '<b>VITE</b> v7.2.4')}  ready in 312 ms`,
    '',
    `  ${t('tg', '➜')}  <b>Local</b>:   ${t('tb1', 'http://localhost:5173/')}`,
    t('td', '  ➜  Network: use --host to expose'),
    '',
    `${t('td', '14:31:07')} ${t('tb1', '[vite]')} ${t('tg', 'hmr update')} /src/ui/cart-view.ts`,
    `${t('td', '14:33:52')} ${t('tb1', '[vite]')} ${t('tg', 'hmr update')} /src/ui/cart-view.ts`,
  ];
  // What stands in today's tab strip, over the Thread and behind ⋯ keeps a place here.
  const MORE = more([['New Terminal', '⌘T'], ['Insert Image…', ''], ['Focus', ''], null, ['Show Raw Events', ''], ['Export Thread…', ''], null, ['Talk to the Agent', ''], ['Copy the Prompt', ''], ['Stop the Agent', ''], null, ['Clean Up…', '', 'bad']]);
  const views = (on) => seg([['workspace', 'Terminal'], ['thread', 'Thread'], ['brief', 'Brief']], on);
  const head = (on, act) =>
    bar({
      title: 'Save a cart for later',
      sub: 'feature/saved-carts, from main',
      mid: act,
      end: `${views(on)}<div class="tools">${tb('split', 'Split the terminal  ⌘D')}${tb('code', 'Open in VS Code  ⌘O')}${MORE}</div><button class="tb on" title="Hide the inspector  ⌥⌘I" data-toggle="insp">${icon('inspector')}</button>`,
    });
  const step = (st, l, r) => `<li>${state(st, 16)}<span>${l}</span><span class="r">${r}</span></li>`;
  const inspector = ({ steps, changes, commits = '' }) => `<aside class="pane insp" aria-label="Inspector">
    ${sec('Progress', `<ol class="steps">${steps.map((s) => step(...s)).join('')}</ol>`)}
    ${changes}${commits}
    ${sec('Brief', `<p class="say">A signed-in customer can save the cart and find it again on another visit or device. A saved cart loads the same, and npm test passes.</p>`)}
    ${sec('Agent', kv([['Agent', 'Claude Code'], ['Model', 'Default model'], ['Effort', 'Default'], ['Started', '14:02, plan first']]))}
  </aside>`;
  const asks = act({ st: 'dot', b: 'Asks permission', r: 'npm install pg', at: '0:02', pop: { h: 'Claude Code asks permission', say: '<code>npm install pg</code>', note: 'In its terminal, Return allows it. Esc says no and ends its turn.', ...next('question') } });
  const building = inspector({
    steps: [['ok', 'Plan', '14:10'], ['ok', 'Your OK', '14:31'], ['now', '<b>Build</b>', '<span class="accent">Asks you</span>'], ['ring', 'Review', ''], ['ring', 'Merge into main', '']],
    changes: sec('Not committed', [['carts.ts', 'src/api'], ['saved.ts', 'src/cart'], ['saved.test.ts', 'test']].map(([n, d]) => file(n, d, '<span class="green let">New</span>')).join(''), { n: 3 }),
    commits: sec('Commits', `<p class="say dim">None yet</p>`, { r: '<button class="pop plain small">Since main</button>' }),
  });
  const asking = () => side('workspace').replace('Plan ready', 'Asks permission');
  SCREENS.workspace = () => win(asking(), `${head('workspace', asks)}<div class="panes with-insp"><div class="pane termpane">${term([...LINES, '<span class="cur"> </span>'])}</div>${building}</div>`);

  SCREENS.workspace.under = true; // In glass, what scrolls goes under the toolbar.

  // A second terminal: only then a tab bar, as in Terminal.
  const tabs = (items, on) => `<div class="tabs" role="tablist">${items.map(([i, l], n) => `<button role="tab" class="${n === on ? 'on' : ''}">${n === on ? `<span class="tx" title="Close  ⌘W">${icon('x', 11)}</span>` : ''}${i}<span>${l}</span></button>`).join('')}<button class="tb plain add" title="New terminal  ⌘T">${icon('plus', 15)}</button></div>`;
  SCREENS.split = () => win(asking(), `${head('workspace', asks)}<div class="panes with-insp"><div class="tabbed">${tabs([[state('dot', 14), 'Claude Code'], ['', 'npm run dev']], 0)}<div class="halves"><div class="pane termpane">${term([...LINES, '<span class="cur"> </span>'])}</div><div class="pane termpane">${term(DEV)}</div></div></div>${building}</div>`);

  // The plan, set as a document, answered under it.
  const c = (s) => `<code>${s}</code>`;
  const PLAN = `<article class="doc">
    <p class="by">Claude Code’s plan <span class="dim">14:10</span></p>
    <h2>Save a cart for later</h2>
    <h3>Today</h3>
    <p>A cart lives only in memory (${c('src/cart/cart.ts')}): it is lost when the page closes. Accounts and sessions exist, but nothing stores a cart.</p>
    <h3>What I’d change</h3>
    <ol><li>${c('src/cart/saved.ts')} (new): ${c('saveCart(accountId, cart)')} and ${c('loadCart(accountId)')}, the lines and the code as JSON, one cart an account.</li>
    <li>${c('src/api/carts.ts')} (new): ${c('PUT /carts/:account')} saves, ${c('GET')} loads; both 401 without a session.</li>
    <li>${c('src/ui/cart-view.ts')}: a <b>Save for later</b> button, shown when signed in.</li>
    <li><b>Tests</b>: a saved cart loads the same; a product removed since is dropped, with a note.</li></ol>
    <h3>Unless you say otherwise</h3>
    <ul><li>One saved cart an account; saving again replaces it.</li><li>Prices are not stored: a loaded cart is priced again from the catalog.</li></ul>
  </article>`;
  const ready = act({ st: 'dot', b: 'Plan ready', r: 'Read it and answer', at: '4m', pop: { h: 'The plan waits for your OK', say: 'Approve it here, or say what to change.', ...next('question') } });
  const planned = inspector({
    steps: [['ok', 'Plan', '14:10'], ['now', '<b>Your OK</b>', '<span class="accent">Waiting</span>'], ['ring', 'Build', ''], ['ring', 'Review', ''], ['ring', 'Merge into main', '']],
    changes: sec('Changes', `<p class="say dim">None before your OK</p>`),
  });
  const reply = `<footer class="reply"><button class="tb" title="Attach a file or an image">${icon('clip')}</button><div class="in msg"><span class="ph">Reply to Claude Code</span></div><button class="btn off">Send</button><button class="btn go" title="⌘↩">Approve Plan</button></footer>`;
  SCREENS.thread = () => win(side('workspace'), `${head('thread', ready)}<div class="panes with-insp"><div class="threadpane"><div class="pane">${PLAN}</div>${reply}</div>${planned}</div>`);
})();
