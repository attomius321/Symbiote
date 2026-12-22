// The shared parts of every screen: the sidebar, the toolbar, the inspector's sections. Static HTML
// from the demo shop's data (the README's "storefront"), so a screen compares with today's.
(() => {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const NAV = [
    ['overview', 'inbox', 'Overview'],
    ['live', 'live', 'Live'],
    ['nucleus', 'nucleus', 'Nucleus'],
    ['git', 'branch', 'Git'],
    ['skills', 'book', 'Skills'],
    ['monitor', 'treemap', 'Monitor'],
    ['issues', 'issue', 'Issues'],
    ['history', 'clock', 'History'],
  ];
  // [screen, state, title, when, branch, state's words]
  const NORMAL = [
    ['Merging', [['merging', 'spin', 'Fix order total rounding', '2:01', 'fix/order-total-rounding', 'Checking']]],
    ['Waiting for you', [
      ['workspace', 'dot', 'Save a cart for later', '4m', 'feature/saved-carts', 'Plan ready'],
      ['question', 'dot', 'Charge tax on shipping', '1m', 'fix/shipping-tax', 'Asks a question'],
    ]],
    ['To review', [
      ['files', 'dot', 'Add a discount code', '6m', 'feature/discount-code', '1 error, 4 warnings'],
      ['report', 'dot', 'Which search library fits the catalog?', '2m', 'spike/catalog-search', 'Answered'],
    ]],
    ['Working', [
      ['stock', 'spin', 'Show stock levels on product pages', '3:01', 'feature/stock-levels', 'Running npm test'],
      ['pages', 'spin', 'Paginate the order history', '7:31', 'feature/order-pages', 'Editing list.ts'],
    ]],
  ];
  const HIVE = [
    ['In flight', [
      ['run', 'spin', 'Retry failed payment webhooks', '18:36', 'fix/payment-webhook-retry', 'Checking 4 of 4'],
      ['r2', 'spin', 'Cache product search results', '9:12', 'feature/search-cache', 'Reviewing'],
      ['r3', 'spin', 'Show stock levels on product pages', '3:06', 'feature/stock-levels', 'Writing'],
      ['r4', 'spin', 'Export orders as CSV', '14:24', 'feature/orders-csv', 'Landing'],
    ]],
    ['Stopped', [['stopped', 'stopped', 'Import products from a supplier feed', '14:00', 'feature/import-feed', '3 of 3 rounds']]],
  ];
  // Folded until opened, as the person chose (859, 877): Done today and Earlier; Hive's Earlier (868).
  const FOLDED = { normal: [['Done today', 3], ['Earlier', 5]], hive: [['Earlier', 9]] };
  const DONE = {
    hive: ['Landed today', [['Add a discount code', '13:58'], ['Fix tax rounding on invoices', '13:12'], ['Paginate the order history', '11:54'], ['Rename the cart’s coupon field', '11:14'], ['Can we drop lodash?', '10:49']]],
  };

  const lights = () => `<span class="lights" role="group" aria-label="Close, minimize, zoom"><i></i><i></i><i></i></span>`;
  const row = ([to, st, t, at, b, s], on) =>
    `<button class="ws ${on === to ? 'on' : ''}" data-go="${to}">${state(st, st === 'dot' ? 14 : 15)}<span><b class="cut">${esc(t)}</b><em>${at}</em></span><span><i class="cut">${b}</i><em>${esc(s)}</em></span></button>`;

  /** The app's sidebar: pages, then every open workspace by whose turn it is, the plan's usage at its foot. */
  const side = (on, { hive = false, empty = false, asks = false } = {}) => {
    const groups = hive ? HIVE : NORMAL;
    const [dh, dl] = hive ? DONE.hive : ['', []];
    const folded = empty ? [] : FOLDED[hive ? 'hive' : 'normal'];
    return `<aside class="side" aria-label="Sidebar">
      <div class="side-top">${lights()}<button class="pop plain" data-menu="project"><b>storefront</b>${hive ? '<span class="hive-word">Hive</span>' : ''}</button><span class="grow"></span><button class="tb" title="Hide the sidebar  ⌃⌘S" data-toggle="side">${icon('sidebar')}</button></div>
      <div class="side-scroll sl">
        ${NAV.map(([id, i, l]) => { const waits = asks && id === 'nucleus'; return `<button class="row ${on === id ? 'on' : ''} ${waits ? 'waits' : ''}" data-go="${id}">${icon(i, 19)}<span>${hive && id === 'nucleus' ? 'Alpha Ceph' : l}</span>${waits ? `<span class="badge">Waits</span>${state('dot', 14)}` : ''}</button>`; }).join('')}
        <div class="ws-bar"><span>Workspaces</span><button class="tb plain" title="Read the workspaces again  ⌘R">${icon('refresh', 16)}</button><button class="tb plain" title="New workspace  ⌘N" data-go="start">${icon('plus', 16)}</button></div>
        ${empty ? '<p class="noitems">None yet</p>' : ''}${(empty ? [] : groups).map(([h, rows]) => `<div class="sl-head">${h}<span class="n">${rows.length}</span></div>${rows.map((r) => row(r, on)).join('')}`).join('')}
        ${dl.length ? `<div class="sl-head">${dh}<span class="n">${dl.length}</span></div>` : ''}
        ${dl.map(([t, at]) => `<button class="row done">${state('ok', 14)}<span class="cut">${esc(t)}</span><span class="badge">${at}</span></button>`).join('')}
        ${folded.map(([h, n]) => `<button class="sl-head fold" title="Show them">${h}${icon('right', 11)}<span class="n">${n}</span></button>`).join('')}
      </div>
      <div class="side-foot"><button class="usage" title="Claude Pro. The 5-hour window resets at 15:00, the week on Friday">${icon('gauge', 17)}<span>5 h <b>${hive ? 41 : 34} %</b></span><span>Week <b>${hive ? 63 : 58} %</b></span></button><span class="grow"></span><button class="tb plain" title="Settings  ⌘," data-go="settings">${icon('gear', 18)}</button></div>
    </aside>`;
  };

  /** What is going on, in the toolbar's middle. A click opens `pop`: the words in full, the keys that
      answer it and where to go next, which today stand in the bar under the terminal. */
  const act = ({ st, b, r = '', at = '', line = '', pop: p }) =>
    `<button class="act" title="What is going on  ⌘J" aria-haspopup="dialog" data-toggle="pop">${state(st, st === 'dot' ? 14 : 15)}<b>${b}</b><span class="cut dim">${r}</span><span class="at">${at}</span>${line ? `<span class="bar-line" style="width:${line}"></span>` : ''}</button><div class="over askpop" role="dialog" aria-label="${p.h}"><h2>${p.h}</h2>${p.say ? `<p>${p.say}</p>` : ''}${p.note ? `<p class="dim">${p.note}</p>` : ''}${p.left || p.btns ? `<div class="acts"><span class="dim">${p.left ?? ''}</span><span class="grow"></span>${p.btns ?? ''}</div>` : ''}</div>`;
  /** At its end: how many others wait, and the way to the next. */
  const next = (to, btns = '') => ({ left: '3 others wait', btns: `${btns}<button class="btn" title="⇧⌘J" data-go="${to}">Next Waiting</button>` });
  const tb = (i, title, x = '') => `<button class="tb ${x}" title="${title}" aria-label="${title}">${icon(i)}</button>`;
  const seg = (items, on, cls = '') => `<div class="seg ${cls}" role="tablist">${items.map(([id, l]) => `<button role="tab" class="${id === on ? 'on' : ''}" aria-selected="${id === on}" ${id ? `data-go="${id}"` : ''}>${l}</button>`).join('')}</div>`;
  /** The one bar over the content: the title and where it stands, what is going on, commands. */
  const bar = ({ title, sub, back, mid = '', end = '' }) =>
    `<header class="bar"><span class="barlights">${lights()}</span>${back ? `<button class="tb plain back" title="Back  ⌘[" data-go="${back}">${icon('left')}</button>` : ''}<button class="tb plain showside" title="Show the sidebar  ⌃⌘S" data-toggle="side">${icon('sidebar')}</button><div class="ttl"><h1 class="cut">${title}</h1>${sub ? `<p class="cut">${sub}</p>` : ''}</div>${mid ? `${mid}<span class="sp"></span>` : ''}${end}</header>`;
  const sec = (h, body, { n, r } = {}) => `<section class="isec"><h3>${h}${n === undefined ? '' : `<span class="n">${n}</span>`}${r ? `<span class="r">${r}</span>` : ''}</h3>${body}</section>`;
  const kv = (rows) => `<dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd class="cut">${v}</dd>`).join('')}</dl>`;
  const file = (n, d, e = '', l = '') => `<div class="f">${icon('file', 17)}<span class="cut"><span>${n}</span> <span class="d">${d}</span></span><span class="e">${e}${l}</span></div>`;
  const pm = (a, d) => `<span class="green">+${a}</span> <span class="${d ? 'red' : 'dim'}">−${d}</span>`;
  /** A list whose filter stands at its foot, as in Xcode's navigators. */
  const list = (rows, filter, cls = '') => `<div class="lcol"><div class="pane ${cls}">${rows}</div><footer class="lfoot"><div class="in find">${icon('filter', 15)}<span class="ph">${filter}</span></div></footer></div>`;
  /** A page's ⋯ and the menu it opens: what has no button of its own. */
  const more = (items) => `<span class="morebox"><button class="tb" title="More" aria-label="More" aria-haspopup="menu" data-toggle="menu">${icon('more')}</button><ul class="menu morepop" role="menu">${items.map((it) => (it ? `<li role="menuitem" class="${it[2] ?? ''}"><span class="i"></span>${it[0]}<span class="k">${it[1] ?? ''}</span></li>` : '<hr>')).join('')}</ul></span>`;
  const win = (sidebar, body, cls = '') => `<div class="win ${cls}">${sidebar}<main class="main">${body}</main></div>`;
  window.K = { esc, side, list, more, bar, act, next, tb, seg, sec, kv, file, pm, win, lights, row, NAV, NORMAL, HIVE };
  window.SCREENS = {};
})();
