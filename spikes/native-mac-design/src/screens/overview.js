// The Overview: what waits for the person, each with what they need to decide it there; beside it,
// what goes on without them. No figures for their own sake.
(() => {
  const { bar, sec, win, side, tb } = K;
  const item = ({ st = 'dot', title, what, at, branch, body, acts, go }) => `<section class="todo">
    <header>${state(st, 15)}<h2 class="cut">${title}</h2><p class="what"><b>${what}</b><span class="dim">${branch}</span></p><span class="at">${at}</span></header>
    <div class="tbody">${body}<div class="acts"><span class="grow"></span>${acts}</div></div></section>`;
  const line = (st, a, b, r) => `<li>${state(st, 15)}<span class="two"><b class="cut">${a}</b><span class="cut">${b}</span></span><span class="at">${r}</span></li>`;
  const ev = (at, a, b) => `<li><span class="at">${at}</span><span class="two"><b class="cut">${a}</b><span class="cut">${b}</span></span></li>`;
  SCREENS.overview = () =>
    win(
      side('overview'),
      `${bar({ title: 'Overview', sub: 'main b0e738e, up to date with origin/main', end: `<button class="tb text" data-go="nucleus">${icon('nucleus')}Ask Nucleus</button><button class="tb text" data-go="start" title="⌘N">${icon('plus', 16)}New Workspace</button>` })}
      <div class="panes over-grid"><div class="pane"><div class="todos"><h1 class="big">Waiting for you</h1><div class="todolist">
        ${item({
          title: 'Add a discount code', what: 'Ready to review', at: '6m', branch: 'feature/discount-code, 3 commits',
          body: `<p>A code takes a percentage off the order total, from a minimum. An unknown code is refused.</p><ul class="finds"><li>${state('error', 15)}<span>${`<code>applyPercent</code> was removed but is still used by <code>receiptLines</code>`}</span></li><li>${state('warn', 15)}<span>4 warnings: 3 new functions nothing uses, 1 changed signature</span></li></ul>`,
          acts: `<button class="btn go" data-go="files">Review</button>`,
        })}
        ${item({
          title: 'Save a cart for later', what: 'Plan ready', at: '4m', branch: 'feature/saved-carts',
          body: `<p>One saved cart an account, its lines and its code kept as JSON; <code>PUT /carts/:account</code> saves it, <code>GET</code> loads it. A product removed since is dropped, with a note.</p>`,
          acts: `<button class="btn" data-go="thread">Read the Plan</button><button class="btn">Approve Plan</button>`,
        })}
        ${item({
          title: 'Which search library fits the catalog?', what: 'Answered', at: '2m', branch: 'spike/catalog-search, no commits',
          body: `<p>Meilisearch fits: typo tolerance and facets out of the box, one container to run.</p>`,
          acts: `<button class="btn">Read the Report</button>`,
        })}
        ${item({
          title: 'Charge tax on shipping', what: 'Asks a question', at: '1m', branch: 'fix/shipping-tax',
          body: `<p>Tax shipping for EU orders only?</p><div class="opts"><label><span class="rb on"></span>EU only</label><label><span class="rb"></span>Everywhere</label></div>`,
          acts: `<button class="btn">Answer in Words…</button><button class="btn">Answer</button>`,
        })}
      </div></div></div>
      <aside class="pane insp" aria-label="Going on without you">
        ${sec('Working', `<ul class="lines">${line('spin', 'Show stock levels on product pages', 'Running npm test. Claude Code, Opus 5.5', '3:01')}${line('spin', 'Paginate the order history', 'Editing src/orders/list.ts. Codex', '7:31')}</ul>`, { n: 2 })}
        ${sec('Merging', `<ul class="lines">${line('spin', 'Fix order total rounding', 'Checking the merge: npm test', '2:01')}</ul><div class="meter live slim"><i style="width:62%"></i></div>`, { n: 1 })}
        ${sec('Merged today', `<ul class="lines">${line('ok', 'Email a receipt after checkout', '3c1e0f2, pushed', '13:14')}${line('ok', 'Rename the cart’s coupon field', '5a77b31, pushed', '12:34')}${line('ok', 'Retry failed payment webhooks', '0e44b7d, pushed', '12:14')}</ul>`, { n: 3, r: '<button class="link" data-go="history">History</button>' })}
        ${sec('Earlier today', `<ul class="lines evs">${ev('14:13', 'Asked you a question', 'Charge tax on shipping')}${ev('14:12', 'Answered with a report', 'Which search library fits the catalog?')}${ev('14:12', 'Queued to merge into main', 'Fix order total rounding')}${ev('14:10', 'Plan ready', 'Save a cart for later')}</ul>`)}
      </aside></div>`,
    );
  SCREENS.overview.under = true;
})();
