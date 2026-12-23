// The new first side of a review, a prototype on three real changes of this repository. Nothing here is sent anywhere.
(() => {
  const root = document.documentElement, app = document.getElementById('root');
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const n = (x) => x.toLocaleString('en-US'); const many = (x, one, more = `${one}s`) => `${n(x)} ${x === 1 ? one : more}`; const nameOf = (p) => p.slice(p.lastIndexOf('/') + 1), folderOf = (p) => p.slice(0, Math.max(0, p.lastIndexOf('/')));
  const icon = (body, cls = '') => `<svg class="icon${cls ? ` ${cls}` : ''}" viewBox="0 0 20 20" aria-hidden="true" focusable="false">${body}</svg>`;
  const I = {
    back: icon('<path d="M12.3 4 6.4 10l5.9 6"/>'), up: icon('<path d="m4.4 12.6 5.6-5.4 5.6 5.4"/>'), down: icon('<path d="m4.4 7.4 5.6 5.4 5.6-5.4"/>'),
    side: icon('<rect x="2.4" y="4" width="15.2" height="12" rx="3"/><path d="M7.6 4v12"/><path d="M4.4 7h1.3M4.4 9.2h1.3M4.4 11.4h1.3" stroke-width="1.1"/>'),
    file: icon('<path d="M5 3h6.3L15 6.7V15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M11 3.2V7h3.8"/>'),
    ok: icon('<circle class="ground" cx="10" cy="10" r="8"/><path class="mark" d="m6.4 10.4 2.6 2.6 4.8-5.8" stroke-width="1.8"/>', 'sign sign-ok'),
    wait: icon('<circle class="ground" cx="10" cy="10" r="4.6"/>', 'sign sign-wait'), idle: icon('<circle class="ring" cx="10" cy="10" r="6.6"/>', 'sign sign-idle'),
    said: icon('<path class="ring" d="M4 5.6A1.6 1.6 0 0 1 5.6 4h8.8A1.6 1.6 0 0 1 16 5.6v6a1.6 1.6 0 0 1-1.6 1.6H9.6L6.4 16v-2.8h-.8A1.6 1.6 0 0 1 4 11.6z"/>', 'sign sign-idle'),
  };

  const S = {}; const fresh = () => Object.assign(S, { view: 'check', at: 0, file: null, line: 0, answers: {}, notes: {}, writing: null, finish: false, verdict: null, body: null, sent: false, side: false });
  S.key = 'feature'; fresh();
  const G = () => window.REVIEWS[S.key];
  // What waits for the person: the places no test holds, then what older tests expect now. After them: the new tests, to read; and the end.
  const items = () => { const g = G(); return (g.items ??= [...g.places.map((p) => ({ kind: 'place', ...p })), ...(g.changed.length ? [{ kind: 'changed' }] : [])]); };
  const NEW = () => items().length, END = () => items().length + 1; const answered = (i) => S.answers[i] ?? ((S.notes[i] ?? '').trim() ? 'said' : undefined); const open = () => items().map((_, i) => i).filter((i) => !answered(i));

  // ---- the sidebar: what waits ----
  const place = (p) => `${nameOf(p.path)}, line${p.from === p.to ? ` ${p.from}` : `s ${p.from} to ${p.to}`}`;
  const sign = (i) => ({ right: I.ok, test: I.said, said: I.said })[answered(i)] ?? I.wait; const SAID = { right: 'right', test: 'a test asked for', said: 'your comment' };
  const lines = (p) => (p.from === p.to ? `${p.from}` : `${p.from}–${p.to}`);
  const line = (i, name, end, code) => `<li><button type="button" class="rv-row" data-act="item" data-i="${i}"${S.at === i ? ' aria-current="step"' : ''}${code ? ` aria-label="${esc(code)}: ${esc(name)}, line ${esc(end)}${answered(i) ? `, ${SAID[answered(i)]}` : ''}"` : ''}>${i < items().length ? sign(i) : '<span></span>'}<span class="rv-row-name${code ? ' code' : ''}">${esc(name)}</span><span class="rv-row-end">${esc(end)}</span></button></li>`;
  /** More places than one reads in one go: the list names files, and the page says to let the agent go first. */
  const many15 = () => G().places.length > 15;
  function fileLine(f) {
    const its = G().places.map((p, i) => i).filter((i) => G().places[i].path === f), left = its.filter((i) => !answered(i)); const s = left.length ? I.wait : its.every((i) => answered(i) === 'right') ? I.ok : I.said;
    return `<li><button type="button" class="rv-row" data-act="item" data-i="${left[0] ?? its[0]}" data-tip="${esc(f)}"${its.includes(S.at) ? ' aria-current="step"' : ''} aria-label="${esc(nameOf(f))}, ${left.length ? `${many(left.length, 'place')} to check` : 'nothing left'}">${s}<span class="rv-row-name">${esc(nameOf(f))}</span><span class="rv-row-end">${left.length || ''}</span></button></li>`;
  }
  function sidebar() {
    const g = G(); const tests = new Set(g.changed.flatMap((c) => c.tests.map((t) => t.name))).size;
    const list = S.view === 'check'
      ? `<div class="rv-lists">${many15() ? `<ul class="rv-list" aria-label="Files with places to check">${[...new Set(g.places.map((p) => p.path))].map(fileLine).join('')}</ul>` : [...new Set(g.places.map((p) => p.path))].map((f) => `<h2 class="rv-file-name" data-tip="${esc(f)}">${esc(nameOf(f))}</h2><ul class="rv-list" aria-label="${esc(nameOf(f))}">${g.places.map((p, i) => (p.path === f ? line(i, p.gist, lines(p), p.fn) : '')).join('')}</ul>`).join('')}${g.changed.length ? `<h2 class="rv-file-name">Older tests</h2><ul class="rv-list" aria-label="Older tests">${line(NEW() - 1, 'Expect something else', `${tests}`)}</ul>` : ''}<ul class="rv-list rv-more" aria-label="To read">${line(NEW(), 'New tests', `${g.fresh.length}`)}</ul></div>`
      : `<ul class="files-list" aria-label="Files">${g.files.map((f) => `<li class="files-item"><button type="button" class="changes-file" data-act="file" data-file="${esc(f.path)}"${S.file === f.path ? ' aria-current="true"' : ''} data-tip="${esc(f.path)}">${I.file}<span class="changes-name">${esc(nameOf(f.path))}</span><span class="changes-folder">${esc(folderOf(f.path))}</span><span class="changes-lines"><span class="changes-added">+${f.added}</span> <span class="${f.removed ? 'changes-removed' : 'none'}">−${f.removed}</span></span></button></li>`).join('')}</ul>`;
    return `<aside class="sidenav page-sidebar rv-side"><div class="sidenav-top"><div class="page-sidebar-back"><span class="back-button">${I.back}<span>Back to Git</span></span></div><button type="button" class="icon-button sidenav-hide" data-act="side" aria-label="Hide the sidebar" data-tip="Hide the sidebar">${I.side}</button></div><div class="page-sidebar-place"><nav class="page-sidebar-nav" aria-label="Review"><div class="page-sidebar-list">${list}</div></nav></div></aside>`;
  }

  // ---- the toolbar and Finish Review ----
  function toolbar() {
    const g = G(); const left = open().length; const tab = (v, name, tip) => `<button type="button" role="tab" class="scope${S.view === v ? ' active' : ''}" aria-selected="${S.view === v}" data-act="view" data-view="${v}" data-tip="${tip}">${name}</button>`;
    const at = S.view === 'check' ? S.at : g.files.findIndex((f) => f.path === S.file), end = S.view === 'check' ? NEW() : g.files.length - 1; const what = S.view === 'check' ? 'place' : 'file';
    return `<header class="page-head bar"><button type="button" class="icon-button rv-show" data-act="side" aria-label="Show the list" data-tip="Show the list">${I.side}</button><div class="page-title"><div class="page-name-line"><h1>${esc(g.title)}</h1></div><div class="page-line"><span>${esc(g.branch)} into main, ${many(g.commits, 'commit')}</span></div></div><div class="page-actions"><div class="scopes page-switch" role="tablist" aria-label="Page">${tab('check', `To Check${left ? ` <span class="count">${left}</span>` : ''}`, 'The code no test holds, and what changed for older tests')}${tab('files', 'Files', 'The changed files and their diffs, as today')}${tab('graph', 'Graph', 'The changed symbols and the calls between them, as today')}</div>${S.view === 'graph' ? '' : `<div class="tools rv-walk"><button type="button" class="icon-button" data-act="go" data-by="-1" aria-label="The ${what} before" data-tip="The ${what} before" data-tip-keys="k"${at <= 0 ? ' disabled' : ''}>${I.up}</button><button type="button" class="icon-button" data-act="go" data-by="1" aria-label="The ${what} after" data-tip="The ${what} after" data-tip-keys="j"${at >= end ? ' disabled' : ''}>${I.down}</button></div>`}<div class="finish-box"><button type="button" class="button" data-act="finish" aria-haspopup="dialog" aria-expanded="${S.finish}">Finish Review…</button>${S.finish ? finish() : ''}</div></div></header>`;
  }
  const tried = (t) => `\`${t.code}\` ${t.said}`; const list = (a, and) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} ${and} ${a.at(-1)}`);
  /** What the agent is told: each place in its file, and what could be broken there with no test failing. */
  const asked = (xs) => [...new Set(xs.map((x) => x.path))].flatMap((f) => [f, ...xs.filter((x) => x.path === f).map((x) => `- line ${x.from}, ${x.fn}: ${x.tries.every((t) => !t.ran) ? 'no test runs it' : list(x.tries.map(tried), 'and')}`)]);
  const written = () => { const its = items(); const asks = its.filter((x, i) => S.answers[i] === 'test' && x.kind === 'place'); const notes = its.map((x, i) => [x, (S.notes[i] ?? '').trim()]).filter(([, t]) => t); return [...(asks.length ? [`No test fails when ${asks.length === 1 ? 'this breaks. Add one, or say why it needs none.' : 'these break. Add a test for each, or say why it needs none.'}`, ...asked(asks)] : []), ...notes.map(([x, t]) => (x.kind === 'place' ? `${x.path}, line ${x.from}: ${t}` : `What older tests expect: ${t}`))]; };
  const verdict = () => S.verdict ?? (written().length ? 'request' : 'approve');
  const VERDICTS = [['comment', 'Comment', 'The agent answers each comment.', 'Comment'], ['approve', 'Approve', 'Symbiote’s merger merges it into main.', 'Approve'], ['request', 'Request changes', 'The agent fixes each comment in new commits.', 'Request Changes']];
  function finish() {
    const g = G(); const v = verdict(); const left = open().length;
    if (S.sent) { const words = { approve: `Approved ${g.head}`, comment: 'Comments recorded', request: 'Changes requested' }[S.sent]; const then = { approve: 'Symbiote’s merger merges it into main.', comment: 'The agent answers each one.', request: 'When the agent is done, Symbiote breaks the same code again. Only what still goes unnoticed comes back to you.' }[S.sent];
      return `<div class="over finish" role="dialog" aria-label="Finish the review"><section class="sent"><h2 class="finish-title">${I.ok}${words}</h2><p class="finish-note">${then} A prototype: nothing was sent.</p><div class="finish-foot"><span class="finish-drafted"></span><button type="button" class="button secondary" data-act="again">Start Again</button></div></section></div>`; }
    const body = S.body ?? written().join('\n'); const need = v !== 'approve' && !body.trim();
    return `<div class="over finish" role="dialog" aria-label="Finish the review"><form class="finish-form"><h2 class="finish-title">Finish the review</h2><textarea class="comment-input" data-field="body" aria-label="Review summary" placeholder="Summary for the agent (optional)" rows="${Math.min(12, Math.max(3, body.split('\n').length * 2))}">${esc(body)}</textarea><div class="verdicts" role="radiogroup" aria-label="Verdict">${VERDICTS.map(([value, name, hint]) => `<label class="verdict"><input type="radio" name="event" value="${value}"${v === value ? ' checked' : ''}><span class="verdict-name">${name}</span><span class="verdict-hint">${hint}</span></label>`).join('')}</div>${v === 'approve' && left ? `<p class="rv-reminder">${I.wait}<span>${left === 1 ? 'One place is' : `${n(left)} places are`} not looked at.</span></p>` : ''}<div class="finish-foot"><span class="finish-drafted"></span><button type="button" class="button secondary" data-act="finish">Cancel</button><button type="submit" class="button"${need ? ' disabled' : ''}>${VERDICTS.find(([value]) => value === v)[3]}</button></div></form></div>`;
  }

  // ---- the whole change in one line ----
  function change() {
    const g = G(); const left = open(); const mine = (k) => typeof k === 'number' && left.includes(k); const waits = g.strip.reduce((a, f) => a + f.runs.filter(([k]) => mine(k)).reduce((b, [, c]) => b + c, 0), 0);
    const bars = g.strip.filter((f) => f.runs.length).map((f) => { const all = f.runs.reduce((a, [, c]) => a + c, 0); return `<span class="rv-file" style="flex-grow:${all};max-width:${all * 7}px" data-tip="${esc(nameOf(f.path))}">${f.runs.map(([k, c]) => (typeof k === 'number' ? `<button type="button" tabindex="-1" class="rv-run ${mine(k) ? 'left' : 'seen'}" style="flex-grow:${c}" data-act="item" data-i="${k}" data-tip="${esc(g.places[k].fn)}, ${place(g.places[k])}"></button>` : `<i class="rv-run ${k === 'h' ? 'held' : 'quiet'}" style="flex-grow:${c}"></i>`)).join('')}</span>`; }).join('');
    const unseen = left.filter((i) => items()[i].kind === 'place').length, marks = g.strip.reduce((a, f) => a + f.runs.filter(([k]) => typeof k === 'number').length, 0);
    return `<section class="rv-change" aria-label="The whole change"><div class="rv-bars" style="--least:${marks > 40 ? 1 : marks > 16 ? 2 : 4}px" aria-hidden="true">${bars}</div><div class="rv-legend"><ul><li class="left"><b>${n(waits)}</b> ${waits === 1 ? 'line' : 'lines'} to check</li><li class="held"><b>${n(g.lines.held)}</b> held by tests</li><li class="quiet"><b>${n(g.lines.quiet)}</b> words, types and looks</li></ul>${unseen > 1 ? `<button type="button" class="link" data-act="all" data-tip="Request changes: a test for each place you have not looked at">Ask for All Tests</button>` : ''}</div>${unseen > 15 ? `<p class="rv-many">${n(unseen)} places are a lot to read. Let the agent add tests first: only what is left comes back to you.</p>` : ''}</section>`;
  }

  // ---- one place: its lines, what was broken there, the person's answer ----
  const codeRow = (r) => `<div class="row row-${r.k === '+' ? 'add' : r.k === '-' ? 'del' : 'same'}" role="row"${r.n ? ` data-n="${r.n}"` : ''}><span class="ln">${r.o || ''}</span><span class="ln">${r.n || ''}</span><span class="mark">${r.k === '-' ? '−' : r.k === '+' ? '+' : ' '}</span><span class="text"${r.hang ? ` style="padding-left:${r.hang};text-indent:-${r.hang}"` : ''}>${r.h || ' '}</span></div>`;
  const code = (rows, label) => `<div class="code file-code" role="table" aria-label="${esc(label)}">${rows.map((r) => (r.fold ? `<div class="fold rv-gap"><span>${esc(r.fold)}</span></div>` : codeRow(r))).join('')}</div>`;
  function answer(i, test) {
    const a = S.answers[i]; const writing = S.writing === i || (S.notes[i] ?? '') !== ''; const b = (act, name, key, tip) => `<button type="button" class="button secondary${a === act ? ' active' : ''}" aria-pressed="${a === act}" data-act="answer" data-answer="${act}" data-i="${i}" data-tip="${tip}" data-tip-keys="${key}">${name}</button>`;
    return `<div class="rv-answer">${b('right', 'It’s Right', 'y', 'You read it and it is right')}${test ? b('test', 'Ask for a Test', 't', 'The agent adds a test that fails when this breaks') : ''}<button type="button" class="button secondary" aria-pressed="${writing}" data-act="note" data-i="${i}" data-tip="Tell the agent what is wrong" data-tip-keys="c">Comment…</button>${writing ? `<textarea class="comment-input rv-text" rows="2" data-field="note" data-i="${i}" aria-label="Your comment" placeholder="What is wrong?">${esc(S.notes[i] ?? '')}</textarea>` : ''}</div>`;
  }
  function check() {
    const g = G(); const x = items()[S.at];
    if (S.at === NEW()) return `<section class="pane rv-main" aria-label="New tests">${head()}<div class="rv-read"><h2 class="rv-title">What the new tests promise</h2><p class="rv-note">Each should fail on the old code. ${g.fresh.every((t) => t.proven) ? 'They all do.' : `${n(g.fresh.filter((t) => t.proven).length)} do.`}</p><ul class="rv-promises">${g.fresh.map((t) => `<li>${t.proven ? I.ok : I.idle}<button type="button" class="rv-case" data-act="open" data-file="${esc(t.path)}" data-line="${t.line}" data-tip="${esc(nameOf(t.path))}, line ${t.line}">${esc(t.name)}</button>${t.proven ? '' : '<span class="rv-note">passes on the old code too</span>'}</li>`).join('')}</ul></div>${foot()}`;
    if (S.at === END()) { const a = Object.values(S.answers); const tests = a.filter((v) => v === 'test').length, notes = Object.values(S.notes).filter((t) => t.trim()).length; return `<section class="pane rv-main" aria-label="Done">${head()}<div class="rv-read"><h2 class="rv-title">Nothing left to check</h2><p class="rv-note">${[`${n(a.filter((v) => v === 'right').length)} right`, ...(tests ? [`${many(tests, 'test')} asked for`] : []), ...(notes ? [many(notes, 'comment')] : [])].join(', ')}.</p><div class="rv-answer"><button type="button" class="button secondary" data-act="finish">Finish Review…</button><button type="button" class="button secondary" data-act="item" data-i="${NEW()}">Read the New Tests</button></div></div>${foot()}`; }
    if (x.kind === 'changed') return `<section class="pane rv-main" aria-label="Changed expectations">${head()}<div class="rv-read wide"><h2 class="rv-title">Older tests expect something else now</h2><p class="rv-note">This worked in another way before. Did you want the change?</p><ul class="rv-diffs">${g.changed.map((c) => `<li><code>${c.parts.map((p) => (p.k === '=' ? esc(p.s) : p.k === '+' ? `<ins>${esc(p.s)}</ins>` : `<del>${esc(p.s)}</del>`)).join('')}</code><span class="rv-of">${esc(c.tests[0].name.split(' › ').at(-1))}</span><button type="button" class="link" data-act="open" data-file="${esc(c.tests[0].path)}" data-line="${c.tests[0].line}" data-tip="${esc(c.tests[0].name)}">${many(c.tests.length, 'test')}</button></li>`).join('')}</ul>${answer(S.at, false)}</div>${foot()}`;
    const none = x.tries.every((t) => !t.ran);
    return `<section class="pane rv-main" aria-label="${esc(x.fn)}">${head()}<header class="rv-place"><h2>${esc(x.fn)}</h2><span>${esc(place(x))}${many15() ? `, ${n(g.places.filter((p, i) => p.path === x.path && i <= S.at).length)} of ${n(g.places.filter((p) => p.path === x.path).length)}` : ''}</span><button type="button" class="link" data-act="open" data-file="${esc(x.path)}" data-line="${x.from}">Show in Files</button></header>${code(x.rows, `${x.path}, lines ${x.from} to ${x.to}`)}<div class="rv-read"><h3>${none ? 'No test runs the marked code.' : 'Symbiote broke the marked code on purpose. No test failed.'}</h3>${none ? '' : `<table class="rv-tries"><thead><tr><th>What it broke</th><th>Tests that ran</th></tr></thead><tbody>${x.tries.map((t) => `<tr><td><code>${esc(t.code)}</code> ${esc(t.said)}</td><td>${t.ran ? n(t.ran) : 'none'}</td></tr>`).join('')}</tbody></table>`}${answer(S.at, true)}</div>${foot()}`;
  }
  const head = () => `<div class="rv-scroll">${change()}`; const foot = () => `</div></section>${checked()}`;

  // ---- what Symbiote looked at by itself ----
  function checked() {
    const f = G().facts, g = G(); const show = (act) => ` <button type="button" class="link" ${act}>Show</button>`; const ok = [], look = []; const add = (good, yes, no) => (good ? ok.push(`<li>${I.ok}<span>${yes}</span></li>`) : look.push(`<li>${I.idle}<span>${no}</span></li>`));
    add(true, `Tests pass: ${n(f.tests.unit)} unit${f.tests.browser ? `, ${n(f.tests.browser)} browser` : ''}`); add(true, 'Types fit, at every caller');
    add(f.fresh.all === f.fresh.proven, 'New tests fail on the old code', `${f.fresh.all - f.fresh.proven === 1 ? '1 new test passes' : `${n(f.fresh.all - f.fresh.proven)} new tests pass`} on the old code too${show(`data-act="item" data-i="${NEW()}"`)}`);
    add(!f.removed && !f.off, 'No older test removed or switched off', `${many(f.removed, 'older test')} removed`); add(!f.copies && !f.unused, 'No copied or unused code', `${many(f.copies, 'copy', 'copies')}`); add(!f.cycles && !f.packages, 'No new package or import cycle', 'New links between packages');
    add(!f.found.length, 'No new deletes, programs or network calls', f.found.map((x) => `${x.kind}, ${nameOf(x.path)}`).join('; ')); if (f.styles.length) add(false, '', `${n(f.styles.reduce((a, s) => a + s.lines, 0))} lines of styles, not checked${show(`data-act="open" data-file="${esc(f.styles[0].path)}" data-line="0"`)}`);
    return `<aside class="pane rv-checked" aria-label="Symbiote checked"><div class="rv-scroll"><section class="rv-part"><h3>Symbiote checked</h3><ul class="rv-facts">${look.join('')}${ok.join('')}</ul></section></div></aside>`;
  }

  // ---- Files and Graph, as today; the marks stand in Files too ----
  function files() {
    const g = G(); const f = g.files.find((x) => x.path === S.file) ?? g.files[0]; const i = g.files.indexOf(f); const marked = new Map(g.places.filter((p) => p.path === f.path).flatMap((p) => p.rows.filter((r) => r.k !== '-' && r.n && /<mark>/.test(r.h ?? '')).map((r) => [r.n, r.h]))); const rows = f.rows.map((r) => (r.k !== '-' && marked.has(r.n) ? { ...r, h: marked.get(r.n) } : r));
    return `<section class="pane file-view" aria-label="Changes to ${esc(f.path)}"><header class="card-head file-head"><h2 class="file-path"><span dir="ltr">${folderOf(f.path).split('/').filter(Boolean).map((p) => `${esc(p)}<span class="file-sep">/</span>`).join('')}<b>${esc(nameOf(f.path))}</b></span></h2><span class="changes-lines"><span class="changes-added">+${f.added}</span> <span class="changes-removed">−${f.removed}</span></span><span class="end"><span class="file-position">${i + 1} of ${g.files.length}</span></span></header><div class="file-scroll">${code(rows, `Diff of ${f.path}`)}</div></section>`;
  }
  const graph = () => `<section class="pane rv-graph" aria-label="Graph"><img src="media/graph-${S.key}.webp" alt="Symbiote’s Graph of this change today: a picture"><p class="over still rv-picture">A picture of today’s Graph</p></section>`;

  // ---- drawing ----
  let left = false; const SCROLLS = '.rv-scroll, .file-scroll, .page-sidebar-list'; const same = (e) => [e.dataset.act, e.dataset.i, e.dataset.field, e.dataset.answer, e.dataset.view, e.dataset.by, e.dataset.file].join('|'); let drawnAt = '';
  function draw() {
    left = false;
    const f = document.activeElement; const back = f && f !== document.body && app.contains(f) ? same(f) : null; const at = [S.key, S.view, S.at, S.file].join(), side = app.querySelector('.page-sidebar-list')?.scrollTop ?? 0; const keep = at === drawnAt ? [...app.querySelectorAll(SCROLLS)].map((e) => e.scrollTop) : null;
    app.innerHTML = `<div class="shell diff-shell rv-shell${S.side ? ' side-toggled' : ''}">${sidebar()}<div class="shell-main"><div class="page review-page">${toolbar()}<main class="panes rv-panes">${S.view === 'files' ? files() : S.view === 'graph' ? graph() : check()}</main></div></div></div>`;
    if (keep) [...app.querySelectorAll(SCROLLS)].forEach((e, i) => { e.scrollTop = keep[i] ?? 0; }); else { const l = app.querySelector('.page-sidebar-list'); if (l) l.scrollTop = side; app.querySelector('.rv-row[aria-current], .changes-file[aria-current]')?.scrollIntoView({ block: 'nearest' }); }
    drawnAt = at; for (const c of app.querySelectorAll('.rv-scroll, .file-scroll')) c.style.setProperty('--digits', String(Math.max(3, ...[...c.querySelectorAll('.ln')].map((l) => l.textContent.length))));
    if (S.view === 'files' && S.line && !keep) { const r = [...app.querySelectorAll('.row[data-n]')].find((x) => +x.dataset.n >= S.line); if (r) { r.classList.add('rv-here'); r.scrollIntoView({ block: 'center' }); } }
    if (back) [...app.querySelectorAll('[data-act], [data-field]')].find((e) => same(e) === back)?.focus({ preventScroll: true });
  }
  const focusField = (sel) => { const e = app.querySelector(sel); if (e) { e.focus(); e.setSelectionRange(e.value.length, e.value.length); } };
  function openFile(file, line) { S.view = 'files'; S.file = file; S.line = +line || 0; S.side = false; draw(); }
  function goItem(i) { S.view = 'check'; S.at = Math.max(0, Math.min(END(), i)); S.side = false; draw(); }
  function go(by) { if (S.view === 'check') return goItem(Math.min(NEW(), S.at + by)); if (S.view === 'files') { const f = G().files; const i = f.findIndex((x) => x.path === S.file) + by; if (f[i]) openFile(f[i].path, 0); } }
  /** Answered: on to the next that waits, after this one and then from the top; the end when none does. */
  function give(i, a) { if (S.answers[i] === a) { delete S.answers[i]; S.body = S.verdict = null; return draw(); } S.answers[i] = a; S.body = S.verdict = null; S.writing = null; const left = open(); goItem(left.find((x) => x > i) ?? left[0] ?? END()); app.querySelector('.rv-answer button')?.focus({ preventScroll: true }); }
  function toggleFinish() { S.finish = !S.finish; if (S.finish) S.body = null; draw(); if (S.finish) app.querySelector('.finish input:checked, .finish button')?.focus(); else app.querySelector('.finish-box > .button').focus(); }

  app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); hideTip(); if (!b) { if (S.finish && !e.target.closest('.finish')) { S.finish = false; draw(); } return; }
    const i = +b.dataset.i, act = b.dataset.act; if (S.finish && act !== 'finish' && !b.closest('.finish-box')) S.finish = false;
    if (act === 'item') goItem(i); else if (act === 'go') go(+b.dataset.by); else if (act === 'answer') give(i, b.dataset.answer);
    else if (act === 'view') { S.view = b.dataset.view; if (S.view !== 'check' && !S.file) S.file = G().files[0].path; S.line = 0; draw(); }
    else if (act === 'file') openFile(b.dataset.file, 0); else if (act === 'open') openFile(b.dataset.file, b.dataset.line);
    else if (act === 'note') { S.writing = i; draw(); focusField('[data-field="note"]'); }
    else if (act === 'all') { for (const x of open()) if (items()[x].kind === 'place') S.answers[x] = 'test'; S.finish = false; S.verdict = null; toggleFinish(); }
    else if (act === 'side') { S.side = !S.side; draw(); } else if (act === 'finish') toggleFinish(); else if (act === 'again') { fresh(); draw(); }
  });
  app.addEventListener('input', (e) => {
    const f = e.target.dataset?.field; if (f === 'note') { S.notes[+e.target.dataset.i] = e.target.value; S.body = S.verdict = null; } else if (f === 'body') { S.body = e.target.value; const b = app.querySelector('.finish button[type=submit]'); if (b) b.disabled = verdict() !== 'approve' && !S.body.trim(); }
    if (e.target.name === 'event') { S.verdict = e.target.value; draw(); app.querySelector('.finish input:checked')?.focus(); }
  });
  // A comment left: the list says so. Not before the click that left it has landed, or it would land on nothing.
  app.addEventListener('change', (e) => { if (e.target.dataset?.field === 'note') left = true; }); for (const up of ['pointerup', 'keyup']) addEventListener(up, () => setTimeout(() => { if (left && document.activeElement?.dataset?.field !== 'note') draw(); }));
  app.addEventListener('submit', (e) => { e.preventDefault(); S.sent = verdict(); draw(); app.querySelector('.finish button')?.focus(); });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (S.finish || S.side)) { S.finish = S.side = false; draw(); app.querySelector('.finish-box > .button').focus(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || S.finish || /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement?.tagName ?? '')) return;
    const x = S.view === 'check' ? items()[S.at] : undefined;
    if (e.key === 'j' || e.key === 'ArrowDown' && S.view === 'check' && document.activeElement?.closest?.('.rv-side')) { e.preventDefault(); go(1); } else if (e.key === 'k') { e.preventDefault(); go(-1); }
    else if (x && e.key === 'y') give(S.at, 'right'); else if (x?.kind === 'place' && e.key === 't') give(S.at, 'test'); else if (x && e.key === 'c') { e.preventDefault(); S.writing = S.at; draw(); focusField('[data-field="note"]'); }
  });

  // ---- tooltips, as the app's ----
  let tip = null, timer = 0; function hideTip() { clearTimeout(timer); tip?.remove(); tip = null; }
  function showTip(el) { hideTip(); tip = document.createElement('div'); tip.className = 'tooltip'; tip.setAttribute('role', 'tooltip'); tip.innerHTML = `<div class="tooltip-head"><span class="tooltip-text">${esc(el.dataset.tip)}</span>${el.dataset.tipKeys ? `<span class="tooltip-keys"><kbd>${esc(el.dataset.tipKeys)}</kbd></span>` : ''}</div>`; document.body.append(tip);
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect(); const left = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2)); const below = r.bottom + 6 + t.height < innerHeight; tip.style.left = `${left}px`; tip.style.top = `${below ? r.bottom + 6 : r.top - t.height - 6}px`; }
  app.addEventListener('pointerover', (e) => { if (e.pointerType === 'touch') return; const el = e.target.closest('[data-tip]'); clearTimeout(timer); if (!el) return hideTip(); timer = setTimeout(() => { if (el.isConnected) showTip(el); }, 450); });
  app.addEventListener('pointerleave', hideTip); app.addEventListener('focusin', (e) => { if (e.target.matches?.(':focus-visible[data-tip]')) showTip(e.target); }); app.addEventListener('focusout', hideTip); addEventListener('scroll', hideTip, true);

  // ---- the page around it says which change and which theme ----
  function look(theme) { root.dataset.theme = theme; root.style.setProperty('--g', '0.46'); root.style.setProperty('--wall', `url("${new URL(`media/hills-${theme}.webp`, document.baseURI).href}")`); }
  const media = matchMedia('(prefers-color-scheme: light)'); const params = new URLSearchParams(location.hash.slice(1)); look(params.get('theme') ?? (media.matches ? 'light' : 'dark'));
  if (window.REVIEWS[params.get('change')]) S.key = params.get('change'); if (['check', 'files', 'graph'].includes(params.get('view'))) { S.view = params.get('view'); if (S.view !== 'check') S.file = G().files[0].path; } if (params.get('at')) S.at = Math.min(END(), +params.get('at') || 0);
  addEventListener('message', (e) => { const m = e.data; if (!m || typeof m !== 'object' || m.symbiote !== 'review') return; if (m.theme === 'light' || m.theme === 'dark') look(m.theme); if (window.REVIEWS[m.change] && m.change !== S.key) { fresh(); S.key = m.change; draw(); } });
  draw();
})();
