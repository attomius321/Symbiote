// The projects window (Symbiote nexus), a window with nothing in it, a question before something is
// removed, and the kit on one sheet.
(() => {
  const { bar, seg, sec, kv, win, side, lights, file } = K;
  const RUN = [
    ['design-system', '~/code/design-system', 'main', '1 file', '10:05', true],
    ['feature-saved-carts', '~/code/storefront.worktrees', 'feature/saved-carts', '12 files', '09:40'],
    ['payments-api', '~/code/payments-api', 'fix/retry-webhooks', '', 'Yesterday'],
    ['storefront', '~/code/storefront', 'main', '3 files', '08:12'],
  ];
  const PIN = [['docs-site', '~/code/docs-site', 'main', '', ''], ['mobile-app', '~/code/mobile-app', 'release/4.2', '', '']];
  const OLD = [['blog', '~/code/blog', 'main', '', ''], ['infra', '~/code/infra', 'main', '', '2 Nov']];
  const r = ([n, d, b, c, at, on], run) => `<tr class="${on ? 'on' : ''}"><td class="r">${run ? '<span class="run"></span>' : ''}</td><td class="nm2">${n}</td><td class="dim">${d}</td><td>${b}</td><td class="${c ? '' : 'dim'}">${c || (run ? 'None' : '')}</td><td class="dim">${at}</td></tr>`;
  const head = (h) => `<tr class="sechead"><td></td><td colspan="5">${h}</td></tr>`;
  SCREENS.projects = () =>
    `<div class="win projwin"><main class="main"><header class="bar tabsbar">${lights()}<button role="tab" class="on" aria-selected="true">Projects</button>${RUN.map(([n]) => `<button role="tab" data-go="${n === 'storefront' ? 'overview' : ''}"><span class="run"></span><span class="cut">${n}</span></button>`).join('')}<span class="grow"></span><div class="in find tbfind">${icon('search', 15)}<span class="ph">Name or path</span></div><button class="tb text">Open…</button></header>
    <div class="panes with-insp wide keep"><div class="pane"><table class="tbl projs"><colgroup><col style="width:34px"><col style="width:24%"><col style="width:27%"><col><col style="width:90px"><col style="width:100px"></colgroup><thead><tr><th></th><th>Name</th><th>Folder</th><th>Branch</th><th>Changes</th><th>Opened</th></tr></thead><tbody>${head('Running')}${RUN.map((x) => r(x, true)).join('')}${head('Pinned')}${PIN.map((x) => r(x)).join('')}${head('Opened before')}${OLD.map((x) => r(x)).join('')}</tbody></table></div>
    <aside class="pane insp">${sec('<span class="pname">design-system</span>', `<div class="pbtns"><button class="btn go">Show</button><button class="btn">Stop</button></div>${kv([['Folder', '~/code/design-system'], ['Branch', 'main'], ['Changes', '1 file'], ['Running', 'since 10:05'], ['Serves at', '127.0.0.1:40004']])}`)}${sec('Beside it in ~/code', ['blog', 'docs-site', 'infra', 'payments-api', 'sandbox', 'storefront'].map((n) => `<div class="f">${icon('folder', 17)}<span class="cut">${n}</span></div>`).join(''))}</aside></div></main></div>`;

  SCREENS.empty = () =>
    win(
      side('overview', { empty: true }),
      `${bar({ title: 'Overview', sub: 'main b0e738e, up to date with origin/main', end: `<button class="tb text" data-go="nucleus">${icon('nucleus')}Ask Nucleus</button>` })}<div class="panes"><div class="nothing">${icon('branch', 44)}<h2>No Workspaces</h2><p>A workspace gives an agent a branch of its own. What it needs from you shows up here.</p><button class="btn go" data-go="start">New Workspace</button></div></div>`,
    );

  const LOGO = '<img class="appicon" src="mark.png" alt="">';
  const ask = `<div class="over alert" role="alertdialog">${LOGO}<h2>Clean up “Save a cart for later”?</h2><p>It is not merged. Its worktree is removed; its branch, feature/saved-carts, stays.</p><div class="two-b"><button class="btn">Cancel</button><button class="btn bad">Clean Up</button></div></div>`;
  SCREENS.alert = () => SCREENS.thread().replace(/<\/div>$/, `<div class="scrim">${ask}</div></div>`);

  const S = [
    [state('dot', 14), 'Waits for you', 'A plan, a question, a review'],
    [state('spin', 16), 'At work', 'An agent, a check, a merge'],
    [state('ok', 16), 'Done', 'Passed, approved, merged'],
    [state('ring', 16), 'Not yet', 'A step still to come'],
    [state('warn', 16), 'Warning', 'Read it before you approve'],
    [state('error', 16), 'Error', 'A check or a finding that blocks'],
    [state('stopped', 16), 'Stopped', 'Nothing goes on until you act'],
  ];
  const sw = (n, v) => `<div><i style="background:var(--${v})"></i>${n}</div>`;
  const rows = (cls) => `<table class="tbl ${cls}"><tbody><tr><td>Add shipping rates</td><td class="r dim">Yesterday</td></tr><tr class="on"><td>Add VAT and receipts</td><td class="r dim">Yesterday</td></tr></tbody></table>`;
  SCREENS.kit = () =>
    `<div class="win projwin"><main class="main"><header class="bar">${lights()}<div class="ttl"><h1>The kit</h1><p>Every screen is built from these</p></div></header><div class="pane"><div class="kitsheet">
      <section><h2>State: one sign each, the same everywhere</h2><div class="kitst">${S.map(([a, b, c]) => `<span>${a}</span><span>${b}</span><span>${c}</span>`).join('')}</div></section>
      <section><h2>Text: one family, your sizes</h2><div class="kittype"><div><b style="font-size:22px;line-height:28px;font-weight:700">Waiting for you</b><em>22 bold</em></div><div><b style="font-size:15px">Add a discount code</b><em>15 semibold</em></div><div><span>A code takes a percentage off</span><em>15</em></div><div><span style="font-size:14px">Review This Commit</span><em>14, controls</em></div><div><span style="font-size:13px" class="dim">feature/discount-code</span><em>13, second line</em></div><div><span style="font:400 14px/21px var(--mono)">applyPercent(order)</span><em>14, code</em></div></div></section>
      <section><h2>Buttons</h2><div class="kitrow"><button class="btn go">Approve</button><button class="btn">Read the Plan</button><button class="btn bad">Delete…</button><button class="btn off">Save</button></div><div class="kitrow"><button class="pop">Claude Code</button>${seg([['', 'Files'], ['g', 'Graph']], '', 'box')}<span class="sw on"></span><span class="sw"></span></div><div class="kitrow"><span class="cb on">${icon('check', 12)}</span><span class="cb"></span><span class="rb on"></span><span class="rb"></span></div><p class="note">One filled button a view. Return presses it.</p></section>
      <section><h2>Fields</h2><div class="kitrow"><div class="in">Save a cart for later</div></div><div class="kitrow"><div class="in focus"><span>Refuse an unknown code<span class="caret"></span></span></div></div><div class="kitrow"><div class="in find">${icon('search', 15)}<span class="ph">Find a commit</span></div></div></section>
      <section><h2>Selection: where the keyboard is</h2><div class="kitsel">${rows('')}</div><p class="note">The accent when the list has the keyboard</p><div class="kitsel" style="margin-top:12px">${rows('grey')}</div><p class="note">Grey when the keyboard is elsewhere, as in the sidebar beside a terminal</p></section>
      <section><h2>Menu</h2><ul class="menu" style="width:250px"><li class="on"><span class="i"></span>Open in VS Code<span class="k">⌘O</span></li><li><span class="i"></span>Copy the Prompt</li><li><span class="i"></span>Stop the Agent</li><hr><li class="bad"><span class="i"></span>Clean Up…</li></ul><p class="note">Every command, with its key. Keys leave the buttons.</p></section>
      <section style="grid-column:span 2"><h2>Surfaces and colours</h2><div class="sws">${sw('Content', 'content')}${sw('Sidebar', 'side')}${sw('Toolbar', 'toolbar')}${sw('Inspector', 'inspector')}${sw('Menu', 'menu')}${sw('Accent', 'accent')}${sw('Done', 'green-fill')}${sw('Error', 'red-fill')}${sw('Warning', 'yellow-fill')}${sw('Terminal', 'term')}</div></section>
      <section><h2>Asking first</h2><div style="display:grid;justify-items:start">${ask}</div></section>
    </div></div></main></div>`;
})();
