// Git: branches as a source list, commits as a table with real column headers, the picked commit under it.
(() => {
  const { bar, win, side, tb, pm, file, kv, list, more } = K;
  const COMMITS = [
    ['9370a02', 'Round totals to whole cents', 'Noor Haddad', '24 min ago', 1, ['fix/order-total-rounding']],
    ['3ae8e1f', 'Refuse an unknown code', 'Sam Rivera', '48 min ago', 2, ['feature/discount-code']],
    ['085337c', 'Apply a code to the order total', 'Sam Rivera', '1 h ago', 2],
    ['9dc9abe', 'Add discount codes to the pricing rules', 'Sam Rivera', '1 h ago', 2],
    ['befde3a', 'Add order history', 'Noor Haddad', '6 h ago', 0, ['*main', 'origin/main']],
    ['714b469', 'Add search and filters', 'Sam Rivera', '9 h ago', 0, ['#v0.2.0']],
    ['7d6da8d', 'Add shipping rates', 'Kim Osei', 'Yesterday', 0],
    ['971c5d6', 'Add VAT and receipts', 'Noor Haddad', 'Yesterday', 0],
    ['cac9d03', 'Add accounts and sessions', 'Sam Rivera', '2 days ago', 0],
    ['caa20d9', 'Add product pages', 'Kim Osei', '3 days ago', 0],
    ['4f5df85', 'Add the orders API', 'Noor Haddad', '4 days ago', 0, ['#v0.1.0']],
    ['02d34ad', 'Add checkout and its tests', 'Kim Osei', '4 days ago', 0],
    ['972b274', 'Add the cart', 'Sam Rivera', '4 days ago', 0],
    ['bcff540', 'Format prices in one place', 'Noor Haddad', '5 days ago', 0],
    ['0b93fcf', 'Start the shop: a catalog of products', 'Sam Rivera', '5 days ago', 0],
  ];
  const H = 28;
  const lane = (i) => {
    // Three lanes over one table column: main at 0, the two branches joining it at row 4.
    const x = [12, 26, 40];
    const c = COMMITS[i][4];
    const colour = ['var(--lane0)', 'var(--lane1)', 'var(--lane2)'];
    const v = (l, a, b) => `<path d="M${x[l]} ${a}V${b}" stroke="${colour[l]}"/>`;
    let g = '';
    if (i > 4) g += v(0, 0, i === COMMITS.length - 1 ? H / 2 : H);
    if (i === 0) g += v(1, H / 2, H);
    if (i > 0 && i < 4) g += v(1, 0, H);
    if (i === 1) g += v(2, H / 2, H);
    if (i > 1 && i < 4) g += v(2, 0, H);
    if (i === 4) g += `<path d="M${x[1]} 0C${x[1]} 9 ${x[0]} 6 ${x[0]} ${H / 2}" stroke="${colour[1]}"/><path d="M${x[2]} 0C${x[2]} 12 ${x[0]} 6 ${x[0]} ${H / 2}" stroke="${colour[2]}"/>${v(0, H / 2, H)}`;
    return `<svg width="52" height="${H}" viewBox="0 0 52 ${H}" fill="none" stroke-width="2" aria-hidden="true">${g}<circle cx="${x[c]}" cy="${H / 2}" r="${i === 4 ? 5 : 4}" fill="${i === 4 ? 'var(--content)' : colour[c]}" stroke="${colour[c]}"/></svg>`;
  };
  const ref = (r) => (r[0] === '*' ? `<span class="tag me">${r.slice(1)}</span>` : r[0] === '#' ? `<span class="tag">${icon('tag', 12)}${r.slice(1)}</span>` : `<span class="tag">${r}</span>`);
  const LOCAL = [['feature/saved-carts', 'dot'], ['fix/shipping-tax', 'dot'], ['feature/discount-code', 'dot'], ['spike/catalog-search', 'dot'], ['fix/order-total-rounding', 'spin'], ['feature/stock-levels', 'spin'], ['feature/order-pages', 'spin'], ['main', '']];
  SCREENS.git = () =>
    win(
      side('git'),
      `${bar({ title: 'Git', sub: 'main, up to date with origin/main', end: `<button class="pop barpop">All Branches</button><div class="tools">${tb('fetch', 'Fetch  ⇧⌘F')}${tb('pull', 'Pull  ⇧⌘L')}${tb('push', 'Push  ⇧⌘P')}${more([['Compare Two Commits…', ''], ['Compare With Its Parent', ''], null, ['New Branch…', ''], ['Check Out…', '']])}</div><div class="in find tbfind">${icon('search', 15)}<span class="ph">Find a commit</span></div><button class="tb on" title="Hide the details  ⌥⌘I" data-toggle="insp">${icon('inspector')}</button>` })}
      <div class="panes git">${list(`<div class="sl-head" style="margin-top:6px">Local<span class="n">8</span></div>${LOCAL.map(([b, s]) => `<button class="row ${b === 'main' ? 'on' : ''}">${icon('branch', 16)}<span class="cut">${b === 'main' ? '<b>main</b>' : b}</span>${s ? `<span class="badge">${state(s, 13)}</span>` : '<span class="badge">Checked out</span>'}</button>`).join('')}
        <div class="sl-head">origin<span class="n">1</span></div><button class="row">${icon('branch', 16)}<span>main</span></button><div class="sl-head">Tags<span class="n">2</span></div><button class="row">${icon('tag', 16)}<span>v0.2.0</span></button><button class="row">${icon('tag', 16)}<span>v0.1.0</span></button>`, 'Filter branches', 'sl gitside')}
        <div class="gitmain"><div class="pane"><table class="tbl commits"><colgroup><col style="width:62px"><col><col style="width:84px"><col style="width:118px"><col style="width:104px"></colgroup><thead><tr><th></th><th>Description</th><th>Commit</th><th>Author</th><th>Date</th></tr></thead><tbody>
        ${COMMITS.map(([h, s, a, d, , refs], i) => `<tr class="${h === '971c5d6' ? 'on' : ''}"><td class="lane">${lane(i)}</td><td>${(refs ?? []).map(ref).join(' ')} ${h === 'befde3a' ? `<b>${s}</b>` : s}</td><td class="mono dim">${h}</td><td class="dim">${a}</td><td class="dim">${d}</td></tr>`).join('')}</tbody></table></div>
        <div class="pane detail"><div class="dhead"><h2 class="cut">Add VAT and receipts</h2><button class="btn">Review This Commit</button></div>${kv([['Commit', '971c5d6'], ['Author', 'Noor Haddad, yesterday at 09:12'], ['Parent', 'cac9d03']])}<h3 class="fh">2 files <span class="green">+20</span> <span class="dim">−0</span></h3><div class="files2">${file('receipt.ts', 'src/checkout', pm(8, 0))}${file('rules.ts', 'src/pricing', pm(12, 0))}</div></div></div>
      </div>`,
    );
})();
