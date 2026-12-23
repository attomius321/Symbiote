// Skills, Monitor, Issues, History, Nucleus: a list, what is picked, and its details, on one frame.
(() => {
  const { act, bar, list, seg, sec, kv, term, win, side, tb, esc } = K;

  /* Skills: a list and an editor, like Notes. */
  const skill = (n, d, on) => `<button class="lrow ${on ? 'on' : ''}"><b class="cut">${n}</b><span class="cut">${d}</span></button>`;
  SCREENS.skills = () =>
    win(
      side('skills'),
      `${bar({ title: 'Skills', sub: 'What your agents load for a kind of work', end: `<div class="tools">${tb('plus', 'New skill  ⇧⌘N')}${tb('trash', 'Delete…')}</div><button class="tb text">Improve with Scribe</button><div class="tools">${tb('code', 'Open in VS Code  ⌘O')}${tb('more', 'More')}</div><button class="tb text off" title="Save  ⌘S">Save</button><button class="tb on" title="Hide the inspector  ⌥⌘I" data-toggle="insp">${icon('inspector')}</button>` })}
      <div class="panes three">${list(`<div class="lhead">Agent</div>${skill('Scribe', 'Writes and improves skills with you')}<div class="lhead">This checkout</div>${skill('release', 'Cuts a release of the shop: the changelog, the version, the tag', true)}${skill('write-tests', 'How this shop’s tests are written, and what each must prove')}`, 'Filter skills', 'lp')}
      <div class="pane"><article class="doc ed"><h2>release</h2><p class="dim">Cuts a release of the shop, the changelog, the version, the tag, and checks the build first. Use when asked to release, tag or publish a version.</p><h3>Release</h3><ol><li>Run <code>npm test</code> and <code>npm run build</code>; stop on a failure.</li><li>Write the changelog from the commits since the last tag.</li><li>Bump the version in package.json, commit, tag <code>v&lt;version&gt;</code>.</li></ol></article></div>
      <aside class="pane insp">${sec('Checks', `<div class="f">${state('ok', 15)}<span>Nothing an agent would refuse</span></div>`)}${sec('Skill', kv([['File', '.claude/skills/release'], ['Read by', 'Claude Code'], ['Shared', 'Committed as it is'], ['Length', '10 lines, 94 tokens']]))}</aside></div>`,
    );

  /* Monitor: where the code is. One hue, darker for a larger file; every tile says its name and lines. */
  const DIRS = { checkout: { 'checkout.ts': 512, 'receipt.ts': 298, 'shipping.ts': 214 }, pricing: { 'rules.ts': 1184, 'money.ts': 246 }, api: { 'orders.ts': 604 }, cart: { 'cart.ts': 388 }, catalog: { 'products.ts': 231, 'search.ts': 198 }, ui: { 'cart-view.ts': 176 }, orders: { 'list.ts': 143 }, accounts: { 'session.ts': 88 } };
  const sum = (o) => Object.values(o).reduce((a, n) => a + n, 0);
  /** Squarified: fills w × h with the items' boxes, their areas in proportion, as near square as it can. */
  const squares = (items, x, y, w, h) => {
    const out = [];
    let rest = [...items].sort((a, b) => b.n - a.n);
    let total = rest.reduce((s, i) => s + i.n, 0);
    while (rest.length) {
      const side = Math.min(w, h);
      const scale = (w * h) / total;
      let row = [];
      let worst = Infinity;
      for (const it of rest) {
        const next = [...row, it];
        const area = next.reduce((s, i) => s + i.n, 0) * scale;
        const thick = area / side;
        const bad = Math.max(...next.map((i) => { const l = (i.n * scale) / thick; return Math.max(l / thick, thick / l); }));
        if (bad > worst) break;
        row = next; worst = bad;
      }
      const n = row.reduce((s, i) => s + i.n, 0);
      const thick = (n * scale) / side;
      let at = 0;
      for (const i of row) {
        const l = (i.n * scale) / thick;
        out.push(w < h ? { ...i, x: x + at, y, w: l, h: thick } : { ...i, x, y: y + at, w: thick, h: l });
        at += l;
      }
      if (w < h) { y += thick; h -= thick; } else { x += thick; w -= thick; }
      rest = rest.slice(row.length); total -= n;
    }
    return out;
  };
  const step = (n) => (n < 250 ? 0 : n < 500 ? 1 : n < 1000 ? 2 : 3);
  const W = 640, HT = 770;
  const M = squares(Object.entries(DIRS).map(([d, fs]) => ({ d, n: sum(fs), fs })), 0, 0, W, HT).map((b) => {
    const iw = b.w - 6, ih = b.h - 29; // the folder's name above its files
    return [b.d, (b.x / W) * 100, (b.y / HT) * 100, (b.w / W) * 100, (b.h / HT) * 100,
      squares(Object.entries(b.fs).map(([f, n]) => ({ f, n })), 0, 0, iw, ih).map((t) => [t.f, t.n, (t.x / iw) * 100, (t.y / ih) * 100, (t.w / iw) * 100, (t.h / ih) * 100, step(t.n)])];
  });
  const TOTAL = M.flatMap((d) => d[5]).reduce((s, f) => s + f[1], 0);
  const LARGE = M.flatMap(([d, , , , , fs]) => fs.map(([n, l, , , , , s]) => [n, d, l, s])).sort((a, b) => b[2] - a[2]);
  const pct = (n) => `${Math.round((n / TOTAL) * 100)} %`;
  SCREENS.monitor = () =>
    win(
      side('monitor'),
      `${bar({ title: 'Monitor', sub: `${TOTAL.toLocaleString('en')} lines of source in ${LARGE.length} files`, end: `<button class="pop barpop">Source</button>${seg([['', 'Lines'], ['k', 'Kind']], '')}<button class="tb on" title="Hide the inspector  ⌥⌘I" data-toggle="insp">${icon('inspector')}</button>` })}
      <div class="panes with-insp wide"><div class="mapwrap"><div class="map" role="img" aria-label="Files by lines of code">${M.map(([d, x, y, w, h, fs]) => `<section style="left:${x}%;top:${y}%;width:${w}%;height:${h}%"><h3>${d}</h3><div>${fs.map(([n, l, fx, fy, fw, fh, s]) => `<button class="tile s${s} ${n === 'rules.ts' ? 'on' : ''}" style="left:${fx}%;top:${fy}%;width:${fw}%;height:${fh}%"><span><b class="cut">${n}</b><em>${l.toLocaleString('en')}</em></span></button>`).join('')}</div></section>`).join('')}</div>
      <div class="key"><span class="dim">Lines in a file</span>${['Under 250', '250', '500', '1,000 or more'].map((l, i) => `<span><i class="s${i}"></i>${l}</span>`).join('')}</div></div>
      <aside class="pane insp">${sec('<span>rules.ts</span>', kv([['Folder', 'src/pricing'], ['Lines', '1,184'], ['Share', `${pct(1184)} of the source`], ['Changed', 'in 9 commits, last yesterday']]), { r: '<button class="link">Open</button>' })}
      <section class="isec flush"><table class="tbl"><colgroup><col><col style="width:78px"><col style="width:70px"></colgroup><thead><tr><th>Largest files</th><th class="r">Lines</th><th class="r">Share</th></tr></thead><tbody>${LARGE.map(([n, d, l]) => `<tr class="${n === 'rules.ts' ? 'on' : ''}"><td>${n} <span class="dim">${d}</span></td><td class="r">${l.toLocaleString('en')}</td><td class="r dim">${pct(l)}</td></tr>`).join('')}</tbody></table></section></aside></div>`,
    );

  /* Issues: a list and the one you read, like Mail. */
  const ISS = [
    ['48', 'Cart total is off by one cent with three items', 'Noor Haddad', '10:12', 'Fix order total rounding is merging', 'spin'],
    ['47', 'Guests lose their cart when the tab closes', 'Kim Osei', '09:40', 'Save a cart for later has a plan', 'dot'],
    ['45', 'Order history is slow with 500 orders', 'Sam Rivera', 'Yesterday', 'Paginate the order history is at work', 'spin'],
    ['44', 'Let support refund a single line', 'Noor Haddad', 'Yesterday', '3 comments', '', true],
    ['41', 'Discount code field refuses pasted spaces', 'Kim Osei', 'Friday', '1 comment', ''],
    ['39', 'Receipts show the time in UTC', 'Sam Rivera', 'Thursday', 'No comments', ''],
    ['36', 'Search finds nothing for “mugs”', 'Kim Osei', '12 Dec', '2 comments', ''],
  ];
  SCREENS.issues = () =>
    win(
      side('issues'),
      `${bar({ title: 'Issues', sub: '7 open, from GitHub', end: `<button class="pop barpop">Open</button><div class="tools">${tb('refresh', 'Read them again  ⌘R')}${tb('out', 'Open on GitHub')}</div><button class="tb go">Start Workspace</button>` })}
      <div class="panes mail iss"><div class="pane lp">${ISS.map(([n, t, a, at, s, st, on]) => `<button class="lrow ml ${on ? 'on' : ''}"><span class="l1"><b class="cut">${t}</b><em>${at}</em></span><span class="cut">#${n} by ${a}</span><span class="l3">${st ? state(st, 13) : ''}<span class="cut">${s}</span></span></button>`).join('')}</div>
      <div class="pane"><article class="doc"><h2>Let support refund a single line</h2><p class="by dim">#44, opened yesterday by Noor Haddad</p><p>Support can refund a whole order or nothing. When one mug arrives broken they refund the order and ask the customer to buy the rest again.</p><h3>Wanted</h3><ul><li>Pick the lines to refund, and how many of each.</li><li>VAT and any discount are refunded in proportion.</li><li>The order history shows what was refunded and by whom.</li></ul><h3>Comments</h3><div class="cm"><b>Kim Osei</b> <span class="dim">yesterday</span><p>Shipping is not refunded unless every line is.</p></div><div class="cm"><b>Sam Rivera</b> <span class="dim">yesterday</span><p>The payment API takes partial refunds already, see <code>src/payments/refund.ts</code>.</p></div><div class="cm"><b>Noor Haddad</b> <span class="dim">09:05</span><p>Then this is mostly the page and the receipt.</p></div></article></div></div>`,
    );

  /* History: finished workspaces, what each agent did. */
  const HIS = [
    ['Today', [['Email a receipt after checkout', 'feature/receipt-email', 'Merged 13:14', 'ok', true], ['Rename the cart’s coupon field', 'refactor/coupon-field', 'Merged 12:34', 'ok'], ['Retry failed payment webhooks', 'fix/payment-webhook-retry', 'Merged 12:14', 'ok']]],
    ['Yesterday', [['Add VAT and receipts', 'feature/vat-receipts', 'Merged 09:12', 'ok'], ['Add shipping rates', 'feature/shipping-rates', 'Merged 16:40', 'ok'], ['Move prices to a worker', 'spike/price-worker', 'Not merged', 'ring']]],
  ];
  /** A step of the timeline: its kind of work has a sign and a colour (528), its result a state. */
  const tl = ([at, took, kind, i, b, d, res]) => `<li class="k-${kind}"><span class="at">${at}<em>${took}</em></span>${icon(i, 18)}<div><b>${b}</b>${d ? `<p>${d}</p>` : ''}</div>${res ? `<span class="res">${state(res, 15)}${res === 'ok' ? 'Passed' : 'Failed'}</span>` : ''}</li>`;
  const DID = [
    ['12:26', '', 'none', 'branch', 'Workspace made at 42c1a76', ''],
    ['12:26', '', 'none', 'thread', 'Your brief', 'A customer gets a receipt by email after each paid order.'],
    ['12:27', '6 min', 'explore', 'search', 'Exploration', '14 files read, 3 searches'],
    ['12:33', '18 min', 'implement', 'code', 'Implementation', '4 files, <span class="green">+118</span> <span class="red">−6</span>'],
    ['12:51', '1 min', 'test', 'flask', 'Testing', '<code>npm test</code>: a receipt without VAT had no total', 'error'],
    ['12:52', '6 min', 'debug', 'bug', 'Debugging', '<code>receipt.ts</code>, <span class="green">+4</span> <span class="red">−1</span>'],
    ['12:58', '1 min', 'test', 'flask', 'Testing', '<code>npm test</code>, 31 tests', 'ok'],
    ['13:00', '', 'git', 'commit', 'Email a receipt once an order is paid', '3 commits, the last 8d1f3c7'],
    ['13:01', '', 'none', 'doc', 'Reported', 'A receipt goes out once an order is paid; a failed send is tried again, at most 3 times.'],
    ['13:09', '', 'none', 'person', 'You approved it', ''],
    ['13:14', '', 'none', 'merge', 'Merged into main', '3c1e0f2, pushed'],
  ];
  SCREENS.history = () =>
    win(
      side('history'),
      `${bar({ title: 'History', sub: '6 finished workspaces', end: `<button class="pop barpop">All Kinds</button><div class="in find tbfind">${icon('search', 15)}<span class="ph">Search</span></div>` })}
      <div class="panes mail"><div class="pane lp">${HIS.map(([d, rows]) => `<div class="lhead">${d}</div>${rows.map(([t, b, s, st, on]) => `<button class="lrow ml ${on ? 'on' : ''}"><span class="l1"><b class="cut">${t}</b></span><span class="cut">${b}</span><span class="l3">${state(st, 13)}<span>${s}</span></span></button>`).join('')}`).join('')}</div>
      <div class="tabbed"><div class="hhead"><div><h2>Email a receipt after checkout</h2><p class="dim">Claude Code, 40 minutes, 3 commits. Merged into main at 13:14 as 3c1e0f2</p></div><div class="hrow">${seg([['', 'Activity'], ['t', 'Thread'], ['b', 'Brief'], ['c', 'Changes']], '')}<span class="grow"></span><button class="pop" title="Timeline or Raw Events">Timeline</button><button class="btn">Export…</button></div></div><div class="pane"><ol class="tl">${DID.map(tl).join('')}</ol></div></div></div>`,
    );

  /* Nucleus: its terminal, edge to edge. */
  const t = (c, s) => `<span class="${c}">${s}</span>`;
  const NUC = [
    `<span class="tu">&gt; What waits for me, and what should I do first? </span>`, '',
    `${t('tg', '●')} <b>symbiote</b> - workspaces (MCP)`, t('td', '  ⎿  7 open: 4 wait for you, 2 at work, 1 merging'), '',
    `● Four wait for you. In the order I’d take them:`, '',
    `  1. <b>Charge tax on shipping</b> asks if shipping is taxed for EU orders only. One`, `     word from you, and it goes on.`,
    `  2. <b>Save a cart for later</b> has a plan ready. It needs a database; the project`, `     has none yet, so read that part.`,
    `  3. <b>Add a discount code</b> is ready to review, with one error: applyPercent was`, `     removed but receiptLines still calls it. I’d send it back.`,
    `  4. <b>Which search library fits the catalog?</b> has its answer: Meilisearch.`, '',
    `  Shall I ask for changes on the discount code, with that error?`, '', t('td', '────────────────────────────────────────────────────────────────────────────────────────'), `&gt; <span class="cur"> </span>`, t('td', '────────────────────────────────────────────────────────────────────────────────────────'),
  ];
  SCREENS.nucleus = () =>
    win(
      side('nucleus', { asks: true }),
      `${bar({ title: 'Nucleus', sub: 'In storefront, with Claude Code', mid: act({ st: 'dot', b: 'Nucleus asks', r: 'Request changes on Add a discount code?', at: '0:12', pop: { h: 'Nucleus asks', say: 'Request changes on Add a discount code?', note: 'Because applyPercent was removed and receiptLines still calls it.', left: 'Lapses in 9:48', btns: '<button class="btn">Decline</button><button class="btn go">Confirm</button>' } }), end: `${seg([['nucleus', 'Terminal'], ['a', 'Activity']], 'nucleus')}<button class="tb text">New Conversation</button>` })}<div class="panes"><div class="pane termpane">${term(NUC)}</div></div>`,
    );
})();
