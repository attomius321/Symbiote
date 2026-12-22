// The sidebar's other rows, so that each opens something: agents at work, a question, a report, a
// merge on its way into main, a brief.
(() => {
  const { act, next, bar, seg, tb, sec, kv, file, pm, win, side, term, box, tone: t, rep, cmd } = K;
  const end = (on) => `${seg([['', 'Terminal'], ['t', 'Thread'], ['b', 'Brief']], on)}<div class="tools">${tb('split', 'Split the terminal  ⌘D')}${tb('code', 'Open in VS Code  ⌘O')}${tb('more', 'More')}</div><button class="tb on" title="Hide the inspector  ⌥⌘I" data-toggle="insp">${icon('inspector')}</button>`;
  const progress = (at, note) => sec('Progress', `<ol class="steps">${['Build', 'Review', 'Merge into main'].map((l, i) => `<li>${state(i < at ? 'ok' : i === at ? note[0] : 'ring', 16)}<span>${i === at ? `<b>${l}</b>` : l}</span><span class="r ${note[0] === 'now' ? 'accent' : ''}">${i === at ? note[1] : ''}</span></li>`).join('')}</ol>`);
  const agent = (rows) => sec('Agent', kv(rows));
  const line = (s) => `${t('tg', '●')} ${s}`;
  const sub = (s) => t('td', `  ⎿  ${s}`);
  const work = (on, title, branch, a, lines, inspector) => win(side(on), `${bar({ title, sub: `${branch}, from main`, mid: a, end: end('') })}<div class="panes with-insp"><div class="pane termpane">${term(lines)}</div><aside class="pane insp">${inspector}</aside></div>`);

  SCREENS.question = () =>
    work('question', 'Charge tax on shipping', 'fix/shipping-tax', act({ st: 'dot', b: 'Asks a question', r: 'Tax shipping for EU orders only?', at: '1m', pop: { h: 'Claude Code asks a question', say: 'Tax shipping for EU orders only?', note: 'Answer it in its terminal.', ...next('files') } }), [
      '<span class="tu">&gt; An order to Berlin pays VAT on the goods only. Charge it on shipping too. </span>', '', '● I’ll read how VAT is added today.', '',
      line('<b>Read</b>(src/pricing/rules.ts)'), sub('Read 29 lines'), '', line('<b>Read</b>(src/checkout/shipping.ts)'), sub('Read 41 lines'), '',
      '● Shipping is added after VAT, so it is never taxed. One thing decides how I', '  change that.', '',
      '╭', box(t('tb1', '<b>VAT</b>')), box(), box('Tax shipping for EU orders only?'), box(), box(t('tb1', '❯ 1. EU only')), box('  2. Everywhere'), box('  3. Type something'), '╰', '<span class="cur"> </span>',
    ], progress(0, ['now', 'Asks you']) + sec('Changes', '<p class="say dim">None yet</p>') + sec('Brief', '<p class="say">VAT on shipping too. The receipt shows it on the shipping line.</p>') + agent([['Agent', 'Claude Code'], ['Model', 'Default model'], ['Started', '14:09']]));

  SCREENS.stock = () =>
    work('stock', 'Show stock levels on product pages', 'feature/stock-levels', act({ st: 'spin', b: 'Running', r: 'npm test', at: '3:01', pop: { h: 'Claude Code is working', say: 'It runs npm test, for 3:01 now.', note: '⌘-click opens a path. ⌘V pastes an image.', left: '4 wait for you', btns: '<button class="btn" title="⇧⌘J" data-go="workspace">Next Waiting</button>' } }), [
      '<span class="tu">&gt; Say how many are left on a product’s page, from ten down. </span>', '', line('<b>Write</b>(src/catalog/stock.ts)'), sub('Wrote 24 lines to src/catalog/stock.ts'), '',
      line('<b>Update</b>(src/ui/product-page.ts)'), sub('Updated src/ui/product-page.ts with 6 additions'), '', `${t('to', '●')} <b>Bash</b>(npm test)`, `  ${t('td', '⎿')}  ${t('tg', '✓')} a product with ten left says so`, `     ${t('tg', '✓')} a product with eleven left says nothing`, t('td', '     … running'), '', t('td', '✻ Testing… (3m 01s · esc to interrupt)'),
    ], progress(0, ['spin', '']) + sec('Not committed', file('product-page.ts', 'src/ui', pm(6, 0)) + file('stock.ts', 'src/catalog', '<span class="green let">New</span>'), { n: 2 }) + sec('Brief', '<p class="say">Say how many are left.</p>') + agent([['Agent', 'Claude Code'], ['Model', 'Opus 5.5'], ['Started', '14:11']]));

  SCREENS.pages = () =>
    work('pages', 'Paginate the order history', 'feature/order-pages', act({ st: 'spin', b: 'Editing', r: 'src/orders/list.ts', at: '7:31', pop: { h: 'Codex is working', say: 'It edits src/orders/list.ts, for 7:31 now.', note: '⌘-click opens a path. ⌘V pastes an image.', left: '4 wait for you', btns: '<button class="btn" title="⇧⌘J" data-go="workspace">Next Waiting</button>' } }), [
      '<span class="tu">&gt; Twenty orders a page, newest first. </span>', '', line('<b>Read</b>(src/orders/list.ts)'), sub('Read 5 lines'), '', `${t('to', '●')} <b>Update</b>(src/orders/list.ts)`, sub('Updated src/orders/list.ts with 18 additions'), '', t('td', '✻ Writing… (7m 31s · esc to interrupt)'),
    ], progress(0, ['spin', '']) + sec('Not committed', file('list.ts', 'src/orders', pm(18, 2)), { n: 1 }) + sec('Brief', '<p class="say">Twenty orders a page.</p>') + agent([['Agent', 'Codex'], ['Effort', 'High'], ['Started', '14:06']]));

  const reply = (b) => `<footer class="reply"><button class="tb" title="Attach a file or an image">${icon('clip')}</button><div class="in msg"><span class="ph">Reply to Claude Code</span></div><button class="btn off">Send</button>${b}</footer>`;
  SCREENS.report = () =>
    win(side('report'), `${bar({ title: 'Which search library fits the catalog?', sub: 'spike/catalog-search, no commits', mid: act({ st: 'dot', b: 'Answered', r: 'Read its report', at: '2m', pop: { h: 'Its report waits for you', say: 'It made no commits, so there is nothing to merge.', ...next('workspace') } }), end: end('t') })}<div class="panes with-insp"><div class="threadpane"><div class="pane"><article class="doc"><p class="by">Claude Code’s report <span class="dim">14:12</span></p><h2>Meilisearch fits</h2><p>Typo tolerance and facets out of the box, and one container to run. The catalog’s 4,200 products index in 3 seconds here.</p><h3>What I compared</h3><ul><li><b>Meilisearch</b>: both needs met without settings. Its index lives beside the database, so a product change must be sent to it.</li><li><b>Postgres full text</b>: nothing new to run. No typo tolerance without <code>pg_trgm</code>, and facets are a query of your own.</li><li><b>Typesense</b>: as able as Meilisearch, with less to read about running it.</li></ul><h3>If you go on</h3><p>One workspace for the index and its updates, one for the search page.</p></article></div>${reply('<button class="btn">Clean Up…</button>')}</div><aside class="pane insp">${sec('Progress', `<ol class="steps"><li>${state('ok', 16)}<span>Report</span><span class="r">14:12</span></li><li>${state('now', 16)}<span><b>Your answer</b></span><span class="r"></span></li></ol>`)}${sec('Brief', '<p class="say">Typo tolerance and facets.</p>')}${agent([['Agent', 'Claude Code'], ['Model', 'Default model'], ['Started', '13:52']])}</aside></div>`);

  SCREENS.brief = () =>
    win(side('workspace'), `${bar({ title: 'Save a cart for later', sub: 'feature/saved-carts, from main', mid: act({ st: 'dot', b: 'Plan ready', r: 'Read it and answer', at: '4m', pop: { h: 'The plan waits for your OK', say: 'Approve it in the thread, or say what to change.', ...next('question', '<button class="btn" data-go="thread">Read the Plan</button>') } }), end: `${seg([['workspace', 'Terminal'], ['thread', 'Thread'], ['brief', 'Brief']], 'brief')}<div class="tools">${tb('split', 'Split the terminal  ⌘D')}${tb('code', 'Open in VS Code  ⌘O')}${tb('more', 'More')}</div>` })}<div class="panes"><div class="pane"><article class="doc"><p class="by">Your brief <span class="dim">14:02</span></p><h2>Save a cart for later</h2><h3>Goal</h3><p>A signed-in customer can save the cart and find it again on another visit or device. A saved cart loads the same, and npm test passes.</p><h3>How it runs</h3><p>Claude Code, its default model and effort. It plans first and waits for your OK.</p></article></div></div>`);

  SCREENS.merging = () =>
    win(
      side('merging'),
      `${bar({ title: 'Fix order total rounding', sub: 'fix/order-total-rounding into main', mid: act({ st: 'spin', b: 'Checking the merge', r: 'npm test', at: '0:12 of ~0:20', line: '60%', pop: { h: 'Checking the merge', say: 'It runs npm test, for 0:12 of about 0:20.', note: 'main moves only if it passes.' } }), end: `<div class="tools">${tb('code', 'Open in VS Code  ⌘O')}${tb('more', 'More')}</div><button class="tb on" title="Hide the inspector  ⌥⌘I" data-toggle="insp">${icon('inspector')}</button>` })}
      <div class="panes with-insp"><div class="pane"><div class="report">
        ${rep('ok', 'Approved', 'By you, on the second review', '14:12', '<p>“The rounding now matches the receipt. Ship it.”</p>')}
        ${rep('ok', 'Merge', 'Into main at 7017d22, no conflicts', '0.4 s')}
        ${rep('spin', 'Check', 'In a worktree of its own', '0:12 of ~0:20', `<div class="group cm2">${cmd('spin', 'npm test', '0:12')}<pre class="log">✓ a cart adds up its lines (0.6 ms)\n✓ a receipt ends with the total (0.9 ms)\n✓ three caps cost $54.00 (0.5 ms)\n✓ half a cent rounds away from zero (0.1 ms)\n✓ a discount rounds after the total (0.2 ms)\n› checkout › pays the rounded total …</pre></div>`)}
        ${rep('ring', 'Land', 'main moves to 7aeb0ad, then it is pushed', '')}
      </div></div><aside class="pane insp">${sec('Queue', kv([['Place', '1 of 1'], ['Behind it', 'Nothing'], ['Approved', '0:14 ago']]))}${sec('Commits', `<div class="f"><span class="mono dim">c54655f</span><span class="cut">Round totals to whole cents</span></div>`, { n: 1 })}${sec('If the check fails', '<p class="say dim">The merge waits here for you, with the output. main does not move.</p>')}</aside></div>`,
    );
})();
