// Hive mode: the same window with Hive's red as its accent. The Overview is a table of runs, a run
// reads like Xcode's build report.
(() => {
  const { act, bar, seg, sec, kv, win, side, tb, file, pm } = K;
  const hside = (on) => side(on, { hive: true });
  const STAGES = ['Write', 'Check', 'Review', 'Land'];
  const stage = (n) => `<span class="pips" role="img" aria-label="Stage ${n + 1} of 4: ${STAGES[n]}">${STAGES.map((_, i) => `<i class="${i < n ? 'done' : i === n ? 'now' : ''}"></i>`).join('')}</span>`;
  const R = [
    ['run', 'Retry failed payment webhooks', 1, 'Checking 4 of 4: pnpm test:e2e', '2 of 3', '18:36', '$1.92'],
    ['r2', 'Cache product search results', 2, 'Reviewing: vitest run test/search', '1 of 3', '9:12', '$0.86'],
    ['r3', 'Show stock levels on product pages', 0, 'Writing src/catalog/stock.ts', '1 of 3', '3:06', '$0.38'],
    ['r4', 'Export orders as CSV', 3, 'Landing: checking the merge', '1 of 3', '14:24', '$1.12'],
  ];
  const L = [
    ['Add a discount code', '2 rounds, 1 defect', '20c37bc', '$0.84', '13:58'],
    ['Fix tax rounding on invoices', '1 round', '8f3e1a2', '$0.51', '13:12'],
    ['Paginate the order history', '3 rounds, 2 defects', 'c41d9e0', '$2.10', '11:54'],
    ['Rename the cart’s coupon field', '1 round', '5a77b31', '$0.22', '11:14'],
    ['Can we drop lodash?', 'Answered', '', '$0.31', '10:49'],
  ];
  const limit = (l, v, r) => `<div class="lim"><span>${l}<b class="num">${v} %</b></span><div class="meter"><i style="width:${v}%"></i><u style="left:90%"></u></div><p class="dim">${r}</p></div>`;
  const ev = (at, st, a, b) => `<li><span class="at">${at}</span><span class="two"><b class="cut">${a}</b><span class="cut">${b}</span></span></li>`;
  SCREENS.hive = () =>
    win(
      hside('overview'),
      `${bar({ title: 'Overview', sub: 'Hive lands in main through the merge queue', end: `<button class="tb text">Turn Off Hive…</button><button class="tb go" data-go="start">New Goal</button>` })}
      <div class="panes over-grid"><div class="pane hv">
        <section class="stopbox">${state('stopped', 20)}<div><h2>Import products from a supplier feed</h2><p>Stopped after 3 of 3 rounds: <code>pnpm test:e2e</code> still fails, “imports a 10,000-row feed” timed out after 30 s.</p></div><button class="btn">Read Why</button></section>
        <h3 class="gh">In flight</h3>
        <table class="tbl roomy"><colgroup><col><col style="width:104px"><col style="width:72px"><col style="width:66px"><col style="width:68px"></colgroup><thead><tr><th>Workspace</th><th>Stage</th><th class="r">Round</th><th class="r">Time</th><th class="r">Spend</th></tr></thead><tbody>${R.map(([id, t, n, w, r, at, c]) => `<tr data-go="${id}"><td><b>${t}</b><small>${w}</small></td><td>${stage(n)}</td><td class="r">${r}</td><td class="r">${at}</td><td class="r">${c}</td></tr>`).join('')}</tbody></table>
        <h3 class="gh">Landed today</h3>
        <table class="tbl"><colgroup><col style="width:38%"><col><col style="width:80px"><col style="width:64px"><col style="width:66px"></colgroup><thead><tr><th>Workspace</th><th>Rounds</th><th>Commit</th><th class="r">Spend</th><th class="r">Landed</th></tr></thead><tbody>${L.map(([t, r, h, c, at]) => `<tr><td>${t}</td><td class="dim">${r}</td><td class="mono dim">${h}</td><td class="r">${c}</td><td class="r dim">${at}</td></tr>`).join('')}</tbody></table>
      </div>
      <aside class="pane insp">${sec('Today', kv([['Landed', '5, all pushed'], ['Defects', '1 proven by a failing test'], ['To land', '18 minutes, the median'], ['Spend', '$7.86, $0.80 a landing']]))}
      ${sec('Limits', limit('Claude usage, 5 hours', 41, 'Hive pauses at 90 %. Resets at 15:00') + limit('Claude usage, week', 63, 'Hive pauses at 90 %. Resets on Friday') + kv([['Budget', '$5.00 a workspace'], ['Rounds', '3 at most'], ['Reviewer', 'Opus, high'], ['Lands by', 'The merge queue']]), { r: '<button class="link">Settings</button>' })}
      ${sec('Earlier today', `<ul class="lines evs">${ev('14:10', '', 'Check failed: pnpm test:e2e', 'Retry failed payment webhooks, round 1')}${ev('14:06', '', 'Running review started', 'Cache product search results')}${ev('14:04', '', 'Queued to land in main', 'Export orders as CSV')}${ev('14:02', '', '1 defect proven by a failing test', 'Add a discount code')}${ev('14:00', '', 'Stopped after 3 rounds', 'Import products from a supplier feed')}</ul>`)}</aside></div>`,
    );

  const cmd = (st, c, at, x = '') => `<div class="g">${state(st, 15)}<code>${c}</code>${x}<span class="val num">${at}</span></div>`;
  const rep = (st, h, d, at, body = '') => `<section class="rep">${state(st, 18)}<div><header><h2>${h}</h2><span class="dim">${d}</span><span class="at">${at}</span></header>${body}</div></section>`;
  Object.assign(K, { rep, cmd });
  SCREENS.run = () =>
    win(
      hside('run'),
      `${bar({ title: 'Retry failed payment webhooks', sub: 'fix/payment-webhook-retry, from main', mid: act({ st: 'spin', b: 'Checking 4 of 4', r: 'pnpm test:e2e', at: '4:14 of ~7 min', line: '60%', pop: { h: 'Hive drives this writer', say: 'It answers the writer’s questions and sends it what the check and the reviewer found.', note: 'What you type reaches the writer too, recorded as yours.' } }), end: `${seg([['run', 'Run'], ['t', 'Thread'], ['b', 'Brief']], 'run')}<div class="tools">${tb('code', 'Open in VS Code  ⌘O')}${tb('more', 'More')}</div><button class="tb on" title="Hide the inspector  ⌥⌘I" data-toggle="insp">${icon('inspector')}</button>` })}
      <div class="panes with-insp"><div class="pane"><div class="report">
        <h1 class="big">Round 2</h1>
        ${rep('ok', 'Write', 'Fixed the proven defect', '0:04', `<div class="group cm2"><div class="g"><span class="mono dim">0e44b7d</span><span class="cut">Cover a 410 in the retry test</span></div><div class="g"><span class="mono dim">a91f3c2</span><span class="cut">Stop retrying a webhook the provider says is gone</span></div></div>`)}
        ${rep('spin', 'Check', 'On 0e44b7d', '7:25 of ~10 min', `<div class="group cm2">${cmd('ok', 'pnpm install --frozen-lockfile', '0:21')}${cmd('ok', 'pnpm check', '1:58')}${cmd('ok', 'pnpm build', '0:52')}${cmd('spin', 'pnpm test:e2e', '4:14')}<pre class="log">✓ webhooks › retries a 503 with backoff (1.2 s)\n✓ webhooks › gives up after 5 tries (0.9 s)\n✓ webhooks › does not retry a 410 Gone (0.4 s)\n› checkout › pays with a saved card …</pre></div>`)}
        ${rep('ring', 'Review', 'Starts when the check passes', '')}${rep('ring', 'Land', 'After an approval: the merge queue, then push', '')}
        <h1 class="big again">Round 1</h1>
        ${rep('error', 'Review found a defect', 'Proven by a failing test', '$0.44', `<p>A webhook the provider calls gone (410) is tried again for an hour, and each try is billed.</p>`)}
      </div></div>
      <aside class="pane insp">${sec('Progress', `<ol class="steps"><li>${state('ok', 16)}<span>Write</span><span class="r">2 commits</span></li><li>${state('spin', 16)}<span><b>Check</b></span><span class="r">4 of 4</span></li><li>${state('ring', 16)}<span>Review</span><span class="r">Opus, high</span></li><li>${state('ring', 16)}<span>Land in main</span><span class="r"></span></li></ol>`, { r: 'Round 2 of 3' })}
      ${sec('Spend', `<div class="lim"><span>$1.92<b class="dim num">of $5.00</b></span><div class="meter"><i style="width:38%"></i></div><p class="dim">Writer $1.48, one review $0.44. 18:36 since the brief</p></div>`)}
      ${sec('Commits', [['0e44b7d', 'Cover a 410 in the retry test', '14:06'], ['a91f3c2', 'Stop retrying a webhook the provider says is gone', '14:05'], ['5c2d8e0', 'Back off between webhook retries', '13:59'], ['3b9a1f4', 'Retry a failed payment webhook', '13:57']].map(([h, t, at]) => `<div class="f"><span class="mono dim">${h}</span><span class="cut">${t}</span><span class="e dim">${at}</span></div>`).join(''), { n: 4 })}
      ${sec('Files', file('webhooks.ts', 'src/payments', pm(38, 7)) + file('webhook-retry.test.ts', 'test', pm(52, 0)), { n: 2 })}</aside></div>`,
    );
  for (const n of ['hive', 'run']) SCREENS[n].hive = true;
})();
