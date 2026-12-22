// ⌘K: one field that finds a workspace, an issue, a page or a command, as Spotlight does. Empty, it
// starts with what waits for the person, so ⌘K and Return is the next thing to answer.
{
  const { esc, NAV, NORMAL, HIVE } = K;
  // Its state in the words of the sidebar beside it.
  const space = ([go, st, title, , branch, words]) => ({ group: 'Workspaces', sign: state(st, 15), title, hint: document.querySelector(`.ws[data-go="${go}"] > span:last-child em`)?.textContent ?? words, also: branch, go });
  const spaces = (hive) => (hive ? HIVE : NORMAL).flatMap(([, rows]) => rows);
  const REST = [
    ...[['Cart total is off by one cent with three items', 48], ['Guests lose their cart when the tab closes', 47], ['Order history is slow with 500 orders', 45], ['Let support refund a single line', 44], ['Discount code field refuses pasted spaces', 41], ['Receipts show the time in UTC', 39], ['Search finds nothing for “mugs”', 36]].map(([title, n]) => ({ group: 'Issues', sign: icon('issue', 17), title, hint: `#${n}`, go: 'issues' })),
    ...[...NAV, ['settings', 'gear', 'Settings']].map(([go, i, title]) => ({ group: 'Pages', sign: icon(i, 17), title, hint: go === 'settings' ? '⌘,' : '', go })),
    { group: 'Commands', sign: icon('plus', 16), title: 'New Workspace', hint: '⌘N', go: 'start' },
    { group: 'Commands', sign: icon('right', 14), title: 'Next Waiting', hint: '⇧⌘J', go: 'question' },
    { group: 'Commands', sign: icon('split', 17), title: 'Split the Terminal', hint: '⌘D', go: 'split' },
    { group: 'Commands', sign: icon('sidebar', 17), title: 'Show or Hide the Sidebar', hint: '⌃⌘S', toggle: 'side' },
    { group: 'Commands', sign: icon('inspector', 17), title: 'Show or Hide the Inspector', hint: '⌥⌘I', toggle: 'insp' },
  ];
  const start = (hive) => [...spaces(hive).filter(([, st]) => st === (hive ? 'stopped' : 'dot')).map(space).map((r) => ({ ...r, group: hive ? 'Stopped' : 'Waiting for you' })), ...REST.filter((r) => r.group === 'Commands')];
  /** Every word typed starts a word of the row; the rows keep their order. */
  const found = (words, hive) => (words.length ? [...spaces(hive).map(space), ...REST].filter((r) => words.every((w) => ` ${r.title} ${r.also ?? ''}`.toLowerCase().split(/[\s/-]+/).some((p) => p.startsWith(w)))) : start(hive));

  window.openFind = (win, first, done) => {
    const hive = document.documentElement.dataset.mode === 'hive';
    const box = document.createElement('div');
    box.className = 'over cmdk';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Find');
    box.innerHTML = `<label class="cmdk-in">${icon('search', 20)}<input type="text" spellcheck="false" autocomplete="off" placeholder="Find a workspace, issue, page or command" aria-label="Find"></label><div class="cmdk-list" role="listbox"></div>`;
    win.append(box);
    const input = box.querySelector('input');
    const list = box.querySelector('.cmdk-list');
    let rows = [];
    let on = 0;
    const paint = () => {
      list.innerHTML = rows.length
        ? rows.map((r, i) => `${r.group !== rows[i - 1]?.group ? `<h3>${r.group}</h3>` : ''}<button class="cmdk-row ${i === on ? 'on' : ''}" role="option" aria-selected="${i === on}" data-i="${i}" tabindex="-1"><span class="cmdk-sign">${r.sign}</span><span class="cut">${esc(r.title)}</span><span class="dim">${esc(r.hint)}</span></button>`).join('')
        : '<p class="dim cmdk-none">Nothing by that name</p>';
      list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
      window.glassRim && 'glass' in document.documentElement.dataset && window.glassRim(box);
    };
    const look = () => { rows = found(input.value.toLowerCase().split(/\s+/).filter(Boolean), hive); on = 0; paint(); };
    input.value = first;
    input.oninput = look;
    input.onkeydown = (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (step && rows.length) { on = (on + step + rows.length) % rows.length; paint(); e.preventDefault(); }
      if (e.key === 'Enter' && rows[on]) done(rows[on]);
    };
    list.onclick = (e) => { const b = e.target.closest('.cmdk-row'); if (b) done(rows[b.dataset.i]); };
    look();
    input.focus({ preventScroll: true });
  };
}
