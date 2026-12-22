// Live keeps its map (take A, the spine, which the person chose): you in the middle, the queue and
// main at the end, a group a workspace. Drawn as the rest of the app: no hexagons, glow or dots.
(() => {
  const { bar, win, side, esc } = K;
  const W = [
    ['Paginate the order history', 'feature/order-pages', [0, 'now', '', ''], 'Editing src/orders/list.ts', '7:31', false, [['14:07', 'Read src/orders/list.ts'], ['14:09', 'Edited it, +18 −2'], ['14:11', 'Ran npm test: 1 failed']]],
    ['Show stock levels on product pages', 'feature/stock-levels', [0, 'now', '', ''], 'Running npm test', '3:01', false, [['14:11', 'Started from your brief'], ['14:12', 'Wrote src/catalog/stock.ts'], ['14:13', 'Edited src/ui/product-page.ts, +6 −0']]],
    ['Fix order total rounding', 'fix/order-total-rounding', [0, 'ok', 'ok', 'now'], 'Checking the merge', '2:01', false, [['14:07', 'Committed c54655f'], ['14:12', 'You approved it'], ['14:12', 'Merged at 7017d22, no conflicts']]],
    ['Add a discount code', 'feature/discount-code', [0, 'ok', 'you', ''], 'Review 3 commits', '6m', true, [['14:04', 'Committed 085337c'], ['14:08', 'Ended its turn with 3 commits'], ['14:08', 'Symbiote found 1 error, 4 warnings']]],
    ['Save a cart for later', 'feature/saved-carts', ['you', '', '', ''], 'Read its plan', '4m', true, [['14:02', 'Started, plan first'], ['14:06', 'Read src/cart/cart.ts'], ['14:10', 'Wrote its plan']]],
    ['Which search library fits the catalog?', 'spike/catalog-search', [0, 'ok', 'you', ''], 'Read its report', '2m', true, [['13:52', 'Started from your brief'], ['14:01', 'Indexed the catalog in three engines'], ['14:12', 'Answered: Meilisearch fits']]],
    ['Charge tax on shipping', 'fix/shipping-tax', [0, 'you', '', ''], 'Answer its question', '1m', true, [['14:08', 'Started from your brief'], ['14:11', 'Read src/checkout/shipping.ts'], ['14:13', 'Asked: tax for EU orders only?']]],
  ];
  const STEP = ['Plan', 'Work', 'Review', 'Merge'];
  const mark = (s) => (s === 'ok' ? state('ok', 18) : s === 'now' ? state('spin', 18) : s === 'you' ? state('now', 18) : state('ring', 18));
  const group = ([t, b, steps, who, at, you, recent]) => `<article class="lg ${you ? 'you' : ''}"><h2 class="cut">${esc(t)}</h2><p class="cut">${b}</p>
    <ol>${steps.map((s, i) => `<li class="${s === 0 ? 'none' : ''}">${mark(s)}<span>${STEP[i]}</span></li>`).join('')}</ol>
    <ul aria-label="Its last steps">${recent.map(([a, w]) => `<li><span>${a}</span><span class="cut">${w}</span></li>`).join('')}</ul>
    <footer>${you ? state('dot', 13) : state('spin', 14)}<b class="cut">${who}</b><span class="at">${at}</span></footer></article>`;
  const stn = (id, x, i, b, d, cls = '') => `<div class="stn ${cls}" data-stn="${id}" style="left:${x}%"><span class="c">${icon(i, cls ? 30 : 24)}</span><p><b>${b}</b>${d}</p></div>`;
  SCREENS.live = () =>
    win(
      side('live'),
      `${bar({ title: 'Live', sub: '2 agents at work, 4 things wait for you', end: `<button class="tb text" data-go="start">${icon('plus', 16)}New Workspace</button>` })}
      <div class="panes"><div class="livepage"><div class="lmap"><svg aria-hidden="true"></svg>
        <div class="lrowg">${W.slice(0, 3).map(group).join('')}</div>
        <div class="spine">${stn('nucleus', 16.1, 'nucleus', 'Nucleus', 'Ready')}${stn('you', 50, 'person', 'You', '4 wait for you', 'me')}${stn('queue', 76, 'merge', 'Merge queue', '1 merging')}${stn('main', 90.5, 'branch', 'main', '3 merged today')}</div>
        <div class="lrowg">${W.slice(3).map(group).join('')}</div>
      </div></div></div>`,
    );
  /** The wires, from where things are: what waits joins one line up to you, a merge goes to the queue. */
  SCREENS.live.after = (app) => {
    const map = app.querySelector('.lmap');
    const wires = () => {
      const m = map.getBoundingClientRect();
      const at = (e) => { const r = e.getBoundingClientRect(); return { t: r.top - m.top, b: r.bottom - m.top, x: (r.left + r.right) / 2 - m.left, y: (r.top + r.bottom) / 2 - m.top }; };
      const st = Object.fromEntries([...map.querySelectorAll('[data-stn]')].map((e) => [e.dataset.stn, at(e.querySelector('.c'))]));
      const [top, low] = [...map.querySelectorAll('.lrowg')].map((r) => [...r.children].map(at));
      const you = st.you;
      const first = low[0].t; // the first row of what waits; a later row's wire goes up beside it
      const bus = Math.round((st.nucleus.b + 62 + first) / 2) + 0.5;
      const path = (d, c) => `<path d="${d}" class="lw ${c}"/>`;
      const tip = (x, y, up, c) => path(`M${x - 5} ${y + up * 7}L${x} ${y}L${x + 5} ${y + up * 7}`, c);
      /** A line through points, its corners rounded. */
      const line = (pts, c) => path(pts.map(([x, y], i) => {
        if (!i) return `M${x} ${y}`;
        if (i === pts.length - 1) return `L${x} ${y}`;
        const [a, b] = [pts[i - 1], pts[i + 1]];
        const back = ([u, v]) => { const d = Math.hypot(u - x, v - y); const r = Math.min(10, d / 2); return `${x + ((u - x) / d) * r} ${y + ((v - y) / d) * r}`; };
        return `L${back(a)}Q${x} ${y} ${back(b)}`;
      }).join(''), c);
      const gutter = low.length > 1 ? (low[0].x + low[1].x) / 2 : 0;
      const q = st.queue;
      const m2 = top[2];
      const mid = Math.round((m2.b + q.t) / 2) + 0.5;
      map.querySelector('svg').innerHTML =
        path(`M${st.nucleus.x} ${you.y}H${st.main.x}`, 'base') +
        low.map((g) =>
          g.t > first + 8 ? line([[g.x, g.t - 3], [g.x, g.t - 9], [gutter, g.t - 9], [gutter, bus], [you.x, bus]], 'you')
          : Math.abs(g.x - you.x) < 2 ? path(`M${g.x} ${g.t - 4}V${bus}`, 'you')
          : line([[g.x, g.t - 4], [g.x, bus], [you.x, bus]], 'you')).join('') +
        path(`M${you.x} ${bus}V${you.b + 7}`, 'you') + tip(you.x, you.b + 6, 1, 'you') +
        (Math.abs(m2.x - q.x) < 2 ? path(`M${q.x} ${m2.b + 4}V${q.t - 7}`, 'go') : line([[m2.x, m2.b + 4], [m2.x, mid], [q.x, mid], [q.x, q.t - 7]], 'go')) + tip(q.x, q.t - 6, -1, 'go');
    };
    new ResizeObserver(wires).observe(map);
    wires();
  };
})();
