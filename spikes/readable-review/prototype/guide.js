// The review guide, a prototype on three real changes of this repository. Nothing here is sent anywhere.
(() => {
  const root = document.documentElement,
    app = document.getElementById('root');
  const esc = (t) =>
    String(t).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
    );
  const n = (x) => x.toLocaleString('en-US');
  const many = (x, one, more = `${one}s`) => `${n(x)} ${x === 1 ? one : more}`;
  const icon = (body, cls = '') =>
    `<svg class="icon${cls ? ` ${cls}` : ''}" viewBox="0 0 20 20" aria-hidden="true" focusable="false">${body}</svg>`;
  const I = {
    back: icon('<path d="M12.3 4 6.4 10l5.9 6"/>'),
    up: icon('<path d="m4.4 12.6 5.6-5.4 5.6 5.4"/>'),
    down: icon('<path d="m4.4 7.4 5.6 5.4 5.6-5.4"/>'),
    side: icon(
      '<rect x="2.4" y="4" width="15.2" height="12" rx="3"/><path d="M7.6 4v12"/><path d="M4.4 7h1.3M4.4 9.2h1.3M4.4 11.4h1.3" stroke-width="1.1"/>',
    ),
    file: icon(
      '<path d="M5 3h6.3L15 6.7V15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M11 3.2V7h3.8"/>',
    ),
    close: icon('<path d="m5 5 10 10M15 5 5 15"/>'),
    chevron: (open) => icon('<path d="m7.7 4 5.9 6-5.9 6"/>', open ? 'chevron open' : 'chevron'),
    ok: icon(
      '<circle class="ground" cx="10" cy="10" r="8"/><path class="mark" d="m6.4 10.4 2.6 2.6 4.8-5.8" stroke-width="1.8"/>',
      'sign sign-ok',
    ),
    wait: icon('<circle class="ground" cx="10" cy="10" r="4.6"/>', 'sign sign-wait'),
    idle: icon('<circle class="ring" cx="10" cy="10" r="6.6"/>', 'sign sign-idle'),
    out: icon(
      '<circle class="ring" cx="10" cy="10" r="6.6"/><path class="ring" d="M7.6 10h4.8"/>',
      'sign sign-out',
    ),
    warn: icon(
      '<path class="ground" d="M8.6 3.1a1.6 1.6 0 0 1 2.8 0l6.4 11.6a1.6 1.6 0 0 1-1.4 2.4H3.6a1.6 1.6 0 0 1-1.4-2.4z"/><path class="mark" d="M10 7.2v4.2" stroke-width="1.8"/><circle class="mark-dot" cx="10" cy="14" r="1.1"/>',
      'sign sign-warn',
    ),
  };

  const S = {
    key: 'feature',
    view: 'guide',
    step: 0,
    file: null,
    line: 0,
    answers: {},
    notes: {},
    writing: null,
    group: null,
    open: {},
    finish: false,
    verdict: null,
    body: null,
    sent: false,
    done: false,
    side: false,
  };
  const fresh = () =>
    Object.assign(S, {
      view: 'guide',
      step: 0,
      file: null,
      line: 0,
      answers: {},
      notes: {},
      writing: null,
      group: null,
      open: {},
      finish: false,
      verdict: null,
      body: null,
      sent: false,
      done: false,
      side: false,
    });
  const G = () => window.GUIDES[S.key];
  const last = () => G().steps.length + 1;

  // ---- the sidebar ----
  const row = (step, name, end) =>
    `<li><button type="button" class="guide-row${step && step < last() ? '' : ' plain'}" data-act="step" data-i="${step}"${S.step === step ? ' aria-current="step"' : ''}>${step && step < last() ? `<span class="guide-num">${step}</span>` : ''}<span class="guide-name">${esc(name)}</span><span class="guide-end">${end}</span></button></li>`;
  const linesOf = (s) =>
    s.places.reduce(
      (a, p) => a + p.rows.filter((r) => !r.fold && r.k !== ' ' && r.c !== 'comment').length,
      0,
    );
  function sidebar() {
    const g = G();
    const guide = S.view === 'guide';
    const list = guide
      ? `<ul class="guide-list" aria-label="The guide">${row(0, 'In short', '')}${g.steps.map((s, i) => row(i + 1, s.title, n(linesOf(s)))).join('')}${row(last(), 'The rest', n(g.total - g.shown))}</ul>`
      : `<ul class="files-list" aria-label="Files">${g.files
          .map((f) => {
            const at = f.path.lastIndexOf('/');
            return `<li class="files-item"><button type="button" class="changes-file" data-act="file" data-file="${esc(f.path)}"${S.file === f.path ? ' aria-current="true"' : ''} data-tip="${esc(f.path)}">${I.file}<span class="changes-name">${esc(f.path.slice(at + 1))}</span><span class="changes-folder">${esc(f.path.slice(0, Math.max(0, at)))}</span><span class="changes-lines"><span class="changes-added">+${f.added}</span> <span class="${f.removed ? 'changes-removed' : 'none'}">−${f.removed}</span></span></button></li>`;
          })
          .join('')}</ul>`;
    return `<aside class="sidenav page-sidebar guide-side"><div class="sidenav-top"><div class="page-sidebar-back"><span class="back-button">${I.back}<span>Back to Git</span></span></div><button type="button" class="icon-button sidenav-hide" data-act="side" aria-label="Hide the sidebar" data-tip="Hide the sidebar">${I.side}</button></div><div class="page-sidebar-place"><nav class="page-sidebar-nav" aria-label="Review"><div class="page-sidebar-list">${list}</div></nav></div></aside>`;
  }

  // ---- the toolbar and Finish Review ----
  function toolbar() {
    const g = G();
    const tab = (v, name, tip) =>
      `<button type="button" role="tab" class="scope${S.view === v ? ' active' : ''}" aria-selected="${S.view === v}" data-act="view" data-view="${v}" data-tip="${tip}">${name}</button>`;
    const steps = S.view !== 'graph';
    const at = S.view === 'guide' ? S.step : g.files.findIndex((f) => f.path === S.file),
      end = S.view === 'guide' ? last() : g.files.length - 1;
    const what = S.view === 'guide' ? 'step' : 'file';
    return `<header class="page-head bar"><button type="button" class="icon-button guide-show" data-act="side" aria-label="Show the steps" data-tip="Show the steps">${I.side}</button><div class="page-title"><div class="page-name-line"><h1>${esc(g.title)}</h1></div><div class="page-line"><span>${esc(g.branch)} into main, ${many(g.commits, 'commit')}</span></div></div><div class="page-actions"><div class="scopes page-switch" role="tablist" aria-label="Page">${tab('guide', 'Guide', 'What needs you, then the lines that matter')}${tab('files', 'Files', 'The changed files and their diffs, as today')}${tab('graph', 'Graph', 'The changed symbols and the calls between them, as today')}</div>${steps ? `<div class="tools steps-track"><button type="button" class="icon-button" data-act="go" data-by="-1" aria-label="The ${what} before" data-tip="The ${what} before" data-tip-keys="k"${at <= 0 ? ' disabled' : ''}>${I.up}</button><button type="button" class="icon-button" data-act="go" data-by="1" aria-label="The ${what} after" data-tip="The ${what} after" data-tip-keys="j"${at >= end ? ' disabled' : ''}>${I.down}</button></div>` : ''}<div class="finish-box"><button type="button" class="button" data-act="finish" aria-haspopup="dialog" aria-expanded="${S.finish}">Finish Review…</button>${S.finish ? finish() : ''}</div></div></header>`;
  }
  const changes = () =>
    G()
      .decide.map((d, i) => [d, S.answers[i]])
      .filter(([, a]) => a && a.change !== undefined);
  const written = () =>
    [
      ...changes().map(([, a]) => a.change),
      ...Object.entries(S.notes)
        .filter(([, t]) => t.trim())
        .map(([i, t]) => `${G().steps[i].title}: ${t}`),
    ].filter((t) => t.trim());
  const verdict = () =>
    S.verdict ?? (changes().length ? 'request' : written().length ? 'comment' : 'approve');
  const VERDICTS = [
    ['comment', 'Comment', 'The agent answers each comment.', 'Comment'],
    ['approve', 'Approve', 'Symbiote’s merger merges it into main.', 'Approve'],
    [
      'request',
      'Request changes',
      'The agent fixes each comment in new commits.',
      'Request Changes',
    ],
  ];
  function finish() {
    const g = G();
    const v = verdict();
    const open = g.decide.filter((_, i) => !S.answers[i]).length;
    if (S.sent) {
      const words = {
        approve: `Approved ${g.head}`,
        comment: 'Comments recorded',
        request: 'Changes requested',
      }[S.sent];
      return `<div class="over finish" role="dialog" aria-label="Finish the review"><section class="sent"><h2 class="finish-title">${I.ok}${words}</h2><p class="finish-note">${S.sent === 'approve' ? 'Symbiote’s merger merges it into main.' : 'The agent has it. This page says when it answers.'} A prototype: nothing was sent.</p><div class="finish-foot"><span class="finish-drafted"></span><button type="button" class="button secondary" data-act="again">Start Again</button></div></section></div>`;
    }
    const body = S.body ?? written().join('\n');
    const need = v !== 'approve' && !body.trim();
    const left =
      v === 'approve' && open
        ? `<p class="guide-reminder">${I.idle}<span>${many(open, 'choice')} not answered. Approving keeps ${open === 1 ? 'it' : 'them'}.</span></p>`
        : '';
    return `<div class="over finish" role="dialog" aria-label="Finish the review"><form class="finish-form"><h2 class="finish-title">Finish the review</h2><textarea class="comment-input" data-field="body" aria-label="Review summary" placeholder="Summary for the agent (optional)">${esc(body)}</textarea><div class="verdicts" role="radiogroup" aria-label="Verdict">${VERDICTS.map(([value, name, hint]) => `<label class="verdict"><input type="radio" name="event" value="${value}"${v === value ? ' checked' : ''}><span class="verdict-name">${name}</span><span class="verdict-hint">${hint}</span></label>`).join('')}</div>${left}${v === 'approve' && g.after.length ? g.after.map((a) => `<p class="guide-reminder">${I.wait}<span>Then, for you: ${esc(a.what[0].toLowerCase() + a.what.slice(1))}</span></p>`).join('') : ''}<div class="finish-foot"><span class="finish-drafted"></span><button type="button" class="button secondary" data-act="finish">Cancel</button><button type="submit" class="button"${need ? ' disabled' : ''}>${VERDICTS.find(([value]) => value === v)[3]}</button></div></form></div>`;
  }

  // ---- in short ----
  function short() {
    const g = G();
    const t = g.table;
    const both = t.head.length === 3;
    const pictures = g.pictures
      ? `<div class="guide-shots">${[
          ['Before', g.pictures.before],
          ['Now', g.pictures.after],
        ]
          .map(
            ([name, src]) =>
              `<figure><figcaption>${name}</figcaption><img src="media/${src}" width="334" height="71" alt="${esc(g.pictures.of)}, ${name.toLowerCase()}"></figure>`,
          )
          .join('')}</div>`
      : '';
    const table = `<div class="guide-table${both ? ' three' : ''}" role="table" aria-label="What it does"><div class="guide-tr head" role="row">${t.head.map((h) => `<span role="columnheader">${esc(h)}</span>`).join('')}</div>${t.rows
      .map(
        (r, i) =>
          `<div class="guide-tr" role="row"><span role="cell"><button type="button" class="guide-case" data-act="test" data-i="${i}" data-tip="Show its test: ${esc(r.test)}">${esc(r.cells[0])}</button></span>${r.cells
            .slice(1)
            .map(
              (c, j) =>
                `<span role="cell" class="${j === r.cells.length - 2 ? 'now' : 'was'}">${both ? `<i class="guide-label">${esc(t.head[j + 1])}</i>` : ''}${c ? esc(c) : '<span class="unseen">nothing</span>'}</span>`,
            )
            .join('')}</div>`,
      )
      .join('')}</div>`;
    const lead = `<section class="pane guide-main" aria-label="In short"><div class="guide-scroll"><div class="guide-read"><h2 class="guide-lead">${esc(g.lead)}</h2>${pictures}${table}<p class="guide-proof">${I.ok}<span>The agent’s words. Each line is a test, and all ${t.rows.length} pass.</span></p><div class="guide-next"><button type="button" class="button secondary" data-act="step" data-i="1">Read the Code</button><span>${many(g.steps.length, 'step')}, ${n(g.shown)} of ${n(g.total)} lines</span></div></div></div></section>`;
    const choice = (d, i) => {
      const a = S.answers[i];
      const change = a && a.change !== undefined;
      return `<li class="guide-choice"><div class="guide-words"><p>${esc(d.what)}</p><p class="guide-why">${esc(d.why)}</p></div><div class="scopes box guide-answer" role="radiogroup" aria-label="${esc(d.what)}"><button type="button" class="scope${a && !change ? ' active' : ''}" role="radio" aria-checked="${!!a && !change}" data-act="keep" data-i="${i}">Keep</button><button type="button" class="scope${change ? ' active' : ''}" role="radio" aria-checked="${!!change}" data-act="change" data-i="${i}" data-tip="${esc(d.change)}">Change…</button></div>${change ? `<textarea class="comment-input guide-text" rows="2" data-field="change" data-i="${i}" aria-label="What to change">${esc(a.change)}</textarea>` : ''}</li>`;
    };
    const facts = (list) => `<ul class="guide-facts">${list.join('')}</ul>`;
    const fact = (sign, words, more = '') => `<li>${sign}<span>${words}${more}</span></li>`;
    const seen = [
      fact(I.ok, `${n(g.seen.tests)} tests passed on this code`),
      g.seen.changed.length
        ? fact(
            I.warn,
            `${many(g.seen.changed.length, 'older test')} changed`,
            ` <button type="button" class="link" data-act="open" data-file="${esc(g.seen.changed[0].file)}" data-line="${g.seen.changed[0].line}">Show</button>`,
          )
        : fact(I.ok, 'No older test changed or removed'),
      fact(I.ok, 'No new dependency'),
    ];
    const you = `<section class="pane guide-you" aria-label="For you"><div class="guide-scroll">${g.decide.length ? `<section class="guide-part"><h3>For you to decide</h3><ul class="guide-choices">${g.decide.map(choice).join('')}</ul></section>` : ''}${g.after.length ? `<section class="guide-part"><h3>After you approve</h3>${facts(g.after.map((a) => fact(I.wait, esc(a.what), `<span class="guide-why">${esc(a.why)}</span>`)))}</section>` : ''}${g.open.length ? `<section class="guide-part"><h3>Open ends</h3>${facts(g.open.map((o) => fact(o.kind === 'Left out' ? I.out : I.idle, `${esc(o.kind)}: ${esc(o.what)}`)))}</section>` : ''}<section class="guide-part"><h3>Symbiote checked</h3>${facts(seen)}</section></div></section>`;
    return lead + you;
  }

  // ---- a step: what it does at the left, its lines at the right ----
  const codeRow = (r) =>
    `<div class="row row-${r.k === '+' ? 'add' : r.k === '-' ? 'del' : 'same'}" role="row"${r.n ? ` data-n="${r.n}"` : ''}><span class="ln">${r.o || ''}</span><span class="ln">${r.n || ''}</span><span class="mark">${r.k === '-' ? '−' : r.k === '+' ? '+' : ' '}</span><span class="text"${r.hang ? ` style="padding-left:${r.hang};text-indent:-${r.hang}"` : ''}>${r.h || ' '}</span></div>`;
  function folded(rows, id) {
    let out = '',
      i = 0;
    while (i < rows.length) {
      const r = rows[i];
      if (r.fold) {
        out += `<div class="fold guide-gap"><span>${esc(r.fold)}</span></div>`;
        i++;
        continue;
      }
      if (r.c !== 'comment') {
        out += codeRow(r);
        i++;
        continue;
      }
      let j = i;
      while (j < rows.length && rows[j].c === 'comment') j++;
      const key = `${id}:${i}`;
      const open = S.open[key];
      const len = j - i;
      out += `<button type="button" class="fold" data-act="fold" data-key="${key}" aria-expanded="${!!open}"><span>${many(len, 'line')} of comment</span></button>`;
      if (open) out += rows.slice(i, j).map(codeRow).join('');
      i = j;
    }
    return out;
  }
  function step() {
    const g = G();
    const i = S.step - 1,
      s = g.steps[i];
    const next = g.steps[i + 1];
    const writing = S.writing === i || S.notes[i];
    const path = `<ol class="guide-path" aria-label="What happens">${s.path.map((p) => `<li${p.symbol === p.label ? ' class="guide-symbol"' : ''}>${esc(p.label)}</li>`).join('')}</ol>`;
    const words = `<section class="pane guide-step" aria-label="Step ${S.step}"><div class="guide-scroll"><div class="guide-read"><h2 class="guide-lead">${esc(s.title)}</h2><p class="guide-says">${esc(s.says)}</p>${path}<section class="guide-check"><h3>Is this right?</h3><p>${esc(s.check)}</p>${writing !== undefined && writing !== false && writing !== '' ? `<textarea class="comment-input guide-text" rows="2" data-field="note" data-i="${i}" aria-label="Your comment" placeholder="What should be different?">${esc(S.notes[i] ?? '')}</textarea>` : ''}<div class="guide-next">${writing ? '' : `<button type="button" class="button secondary" data-act="note" data-i="${i}">Comment…</button>`}<button type="button" class="button secondary" data-act="step" data-i="${S.step + 1}">${next ? 'Next Step' : 'The Rest'}</button></div></section></div></div></section>`;
    const code = `<section class="pane guide-code" aria-label="Its lines"><div class="file-scroll">${s.places
      .map((p, j) => {
        const at = p.file.lastIndexOf('/');
        return `<header class="card-head file-head"><h3 class="file-path"><span dir="ltr"><b>${esc(p.file.slice(at + 1))}</b></span></h3><span class="file-words">${esc(p.file.slice(0, at))}</span><span class="end"><button type="button" class="link" data-act="open" data-file="${esc(p.file)}" data-line="${p.from}">Show in Files</button></span></header><div class="code file-code" role="table" aria-label="${esc(p.file)}, lines ${p.from} to ${p.to}">${folded(p.rows, `${i}.${j}`)}</div>`;
      })
      .join('')}</div></section>`;
    return words + code;
  }

  // ---- what no step shows ----
  function rest() {
    const g = G();
    const all = g.total - g.shown;
    const pick = g.rest.find((r) => r.name === S.group) ?? g.rest[0];
    const max = Math.max(...g.rest.map((r) => r.lines));
    const left = `<section class="pane guide-main" aria-label="The rest"><div class="guide-scroll"><div class="guide-read"><h2 class="guide-lead">${n(all)} lines no step shows</h2><div class="guide-groups">${g.rest.map((r) => `<button type="button" class="guide-group" data-act="group" data-name="${esc(r.name)}"${pick === r ? ' aria-current="true"' : ''}><span>${esc(r.name)}</span><span class="guide-count">${n(r.lines)}</span><span class="guide-bar"><i style="width:${((100 * r.lines) / max).toFixed(1)}%"></i></span></button>`).join('')}</div></div></div></section>`;
    const right = `<section class="pane guide-you" aria-label="${esc(pick.name)}"><div class="guide-scroll"><section class="guide-part"><h3>${esc(pick.name)} <span class="count">${many(pick.files.length, 'file')}</span></h3><ul class="guide-files">${pick.files
      .map(([f, lines, line]) => {
        const at = f.lastIndexOf('/');
        return `<li><button type="button" class="guide-file" data-act="open" data-file="${esc(f)}" data-line="${line ?? 0}" data-tip="${esc(f)}"><span class="guide-name">${esc(f.slice(at + 1))}</span><span class="guide-folder">${esc(f.slice(0, Math.max(0, at)))}</span><span class="guide-count">${n(lines)}</span></button></li>`;
      })
      .join('')}</ul></section></div></section>`;
    return left + right;
  }

  // ---- Files and Graph, as today ----
  function files() {
    const g = G();
    const f = g.files.find((x) => x.path === S.file) ?? g.files[0];
    const i = g.files.indexOf(f);
    const at = f.path.lastIndexOf('/');
    return `<section class="pane file-view" aria-label="Changes to ${esc(f.path)}"><header class="card-head file-head"><h2 class="file-path"><span dir="ltr">${f.path
      .slice(0, at + 1)
      .split('/')
      .filter(Boolean)
      .map((p) => `${esc(p)}<span class="file-sep">/</span>`)
      .join(
        '',
      )}<b>${esc(f.path.slice(at + 1))}</b></span></h2><span class="changes-lines"><span class="changes-added">+${f.added}</span> <span class="changes-removed">−${f.removed}</span></span><span class="end"><span class="file-position">${i + 1} of ${g.files.length}</span></span></header><div class="file-scroll"><div class="code file-code" role="table" aria-label="Diff of ${esc(f.path)}">${f.rows.map((r) => (r.fold ? `<div class="fold guide-gap"><span>${esc(r.fold)}</span></div>` : codeRow(r))).join('')}</div></div></section>`;
  }
  const graph = () =>
    `<section class="pane guide-graph" aria-label="Graph"><img src="media/graph-${S.key}.webp" alt="Symbiote’s Graph of this change today: a picture"><p class="over still guide-note">A picture of today’s Graph</p></section>`;

  // ---- after Approve ----
  function notices() {
    const g = G();
    if (S.sent !== 'approve' || !g.after.length || S.finish) return '';
    const a = g.after[0];
    return `<div class="notices"><div class="notice over still" role="status">${S.done ? I.ok : I.wait}<div class="notice-text">${S.done ? 'Done. The reminder is gone.' : `Merged. One thing is yours: ${esc(a.what[0].toLowerCase() + a.what.slice(1))}`}${S.done ? '' : `<br><button type="button" class="button secondary" data-act="did">${esc(a.action)}</button>`}</div><button type="button" class="icon-button plain notice-close" data-act="again" aria-label="Close">${I.close}</button></div></div>`;
  }

  // ---- drawing ----
  const main = () =>
    S.view === 'files'
      ? files()
      : S.view === 'graph'
        ? graph()
        : S.step === 0
          ? short()
          : S.step === last()
            ? rest()
            : step();
  let drawnAt = '';
  function draw() {
    const f = document.activeElement;
    const back =
      f && f !== document.body && app.contains(f)
        ? [
            f.dataset.act,
            f.dataset.i,
            f.dataset.field,
            f.dataset.name,
            f.dataset.view,
            f.dataset.by,
            f.dataset.key,
            f.dataset.file,
          ]
        : null;
    const at = [S.key, S.view, S.step, S.file].join();
    const keep =
      at === drawnAt
        ? [...app.querySelectorAll('.guide-scroll, .file-scroll, .page-sidebar-list')].map(
            (e) => e.scrollTop,
          )
        : null;
    app.innerHTML = `<div class="shell diff-shell guide-shell${S.side ? ' side-toggled' : ''}">${sidebar()}<div class="shell-main"><div class="page review-page">${toolbar()}<main class="panes guide-panes">${main()}</main></div></div>${notices()}</div>`;
    if (keep)
      [...app.querySelectorAll('.guide-scroll, .file-scroll, .page-sidebar-list')].forEach(
        (e, i) => {
          e.scrollTop = keep[i] ?? 0;
        },
      );
    drawnAt = at;
    for (const c of app.querySelectorAll('.file-scroll'))
      c.style.setProperty(
        '--digits',
        String(Math.max(3, ...[...c.querySelectorAll('.ln')].map((l) => l.textContent.length))),
      );
    if (S.view === 'files') {
      const cur = app.querySelector('[aria-current="true"]');
      cur?.scrollIntoView({ block: 'nearest' });
      if (S.line && !keep) {
        const r = [...app.querySelectorAll('.row[data-n]')].find((x) => +x.dataset.n >= S.line);
        if (r) {
          r.classList.add('guide-here');
          r.scrollIntoView({ block: 'center' });
        }
      }
    }
    if (back) {
      const same = [...app.querySelectorAll('[data-act], [data-field]')].find((e) =>
        back.every(
          (v, i) =>
            v ===
            [
              e.dataset.act,
              e.dataset.i,
              e.dataset.field,
              e.dataset.name,
              e.dataset.view,
              e.dataset.by,
              e.dataset.key,
              e.dataset.file,
            ][i],
        ),
      );
      same?.focus({ preventScroll: true });
    }
  }
  const focusField = (sel) => {
    const e = app.querySelector(sel);
    if (e) {
      e.focus();
      e.setSelectionRange(e.value.length, e.value.length);
    }
  };
  function openFile(file, line) {
    S.view = 'files';
    S.file = file;
    S.line = +line || 0;
    S.side = false;
    draw();
  }
  function goStep(i) {
    S.view = 'guide';
    S.step = Math.max(0, Math.min(last(), i));
    S.side = false;
    draw();
  }
  function go(by) {
    if (S.view === 'guide') return goStep(S.step + by);
    if (S.view === 'files') {
      const f = G().files;
      const i = f.findIndex((x) => x.path === S.file) + by;
      if (f[i]) openFile(f[i].path, 0);
    }
  }

  app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    hideTip();
    if (!b) {
      if (S.finish && !e.target.closest('.finish')) {
        S.finish = false;
        draw();
      }
      return;
    }
    const i = +b.dataset.i;
    const act = b.dataset.act;
    if (S.finish && !b.closest('.finish-box')) S.finish = false;
    if (act === 'step') goStep(i);
    else if (act === 'go') go(+b.dataset.by);
    else if (act === 'view') {
      S.view = b.dataset.view;
      if (S.view !== 'guide' && !S.file) {
        S.file = G().files[0].path;
      }
      S.line = 0;
      draw();
    } else if (act === 'file') openFile(b.dataset.file, 0);
    else if (act === 'open') openFile(b.dataset.file, b.dataset.line);
    else if (act === 'test') {
      const r = G().table.rows[i];
      openFile(r.file, r.line);
    } else if (act === 'keep') {
      S.answers[i] = {};
      S.verdict = S.body = null;
      draw();
    } else if (act === 'change') {
      if (S.answers[i]?.change === undefined) S.answers[i] = { change: G().decide[i].change };
      S.verdict = S.body = null;
      draw();
      focusField(`[data-field="change"][data-i="${i}"]`);
    } else if (act === 'note') {
      S.writing = i;
      draw();
      focusField('[data-field="note"]');
    } else if (act === 'group') {
      S.group = b.dataset.name;
      draw();
    } else if (act === 'fold') {
      S.open[b.dataset.key] = !S.open[b.dataset.key];
      draw();
    } else if (act === 'side') {
      S.side = !S.side;
      draw();
    } else if (act === 'finish') {
      S.finish = !S.finish;
      if (S.finish) S.body = null;
      draw();
      if (S.finish) app.querySelector('.finish input:checked, .finish button')?.focus();
      else app.querySelector('.finish-box > .button').focus();
    } else if (act === 'again') {
      fresh();
      draw();
    } else if (act === 'did') {
      S.done = true;
      draw();
    }
  });
  app.addEventListener('input', (e) => {
    const f = e.target.dataset?.field;
    if (f === 'change') {
      S.answers[+e.target.dataset.i].change = e.target.value;
      S.body = S.verdict = null;
    } else if (f === 'note') {
      S.notes[+e.target.dataset.i] = e.target.value;
      S.body = S.verdict = null;
    } else if (f === 'body') {
      S.body = e.target.value;
      const b = app.querySelector('.finish button[type=submit]');
      if (b) b.disabled = verdict() !== 'approve' && !S.body.trim();
    }
    if (e.target.name === 'event') {
      S.verdict = e.target.value;
      draw();
      app.querySelector('.finish input:checked')?.focus();
    }
  });
  app.addEventListener('submit', (e) => {
    e.preventDefault();
    S.sent = verdict();
    draw();
    if (S.sent === 'approve' && G().after.length)
      setTimeout(() => {
        if (S.sent === 'approve') {
          S.finish = false;
          draw();
        }
      }, 1600);
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (S.finish || S.side)) {
      S.finish = S.side = false;
      draw();
      app.querySelector('.finish-box > .button').focus();
      return;
    }
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement?.tagName ?? '')
    )
      return;
    if (e.key === 'j' || e.key === 'ArrowRight') {
      e.preventDefault();
      go(1);
    } else if (e.key === 'k' || e.key === 'ArrowLeft') {
      e.preventDefault();
      go(-1);
    }
  });

  // ---- tooltips, as the app's ----
  let tip = null,
    timer = 0;
  function hideTip() {
    clearTimeout(timer);
    tip?.remove();
    tip = null;
  }
  function showTip(el) {
    hideTip();
    tip = document.createElement('div');
    tip.className = 'tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.innerHTML = `<div class="tooltip-head"><span class="tooltip-text">${esc(el.dataset.tip)}</span>${el.dataset.tipKeys ? `<span class="tooltip-keys"><kbd>${esc(el.dataset.tipKeys)}</kbd></span>` : ''}</div>`;
    document.body.append(tip);
    const r = el.getBoundingClientRect(),
      t = tip.getBoundingClientRect();
    const left = Math.max(
      8,
      Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2),
    );
    const below = r.bottom + 6 + t.height < innerHeight;
    tip.style.left = `${left}px`;
    tip.style.top = `${below ? r.bottom + 6 : r.top - t.height - 6}px`;
  }
  app.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest('[data-tip]');
    clearTimeout(timer);
    if (!el) return hideTip();
    timer = setTimeout(() => {
      if (el.isConnected) showTip(el);
    }, 450);
  });
  app.addEventListener('pointerleave', hideTip);
  app.addEventListener('focusin', (e) => {
    if (e.target.matches?.(':focus-visible[data-tip]')) showTip(e.target);
  });
  app.addEventListener('focusout', hideTip);
  addEventListener('scroll', hideTip, true);

  // ---- the page around it says which change and which theme ----
  function look(theme) {
    root.dataset.theme = theme;
    root.style.setProperty('--g', '0.46');
    root.style.setProperty(
      '--wall',
      `url("${new URL(`media/hills-${theme}.webp`, document.baseURI).href}")`,
    );
  }
  const media = matchMedia('(prefers-color-scheme: light)');
  const params = new URLSearchParams(location.hash.slice(1));
  look(params.get('theme') ?? (media.matches ? 'light' : 'dark'));
  if (window.GUIDES[params.get('change')]) S.key = params.get('change');
  if (params.get('view')) {
    S.view = params.get('view');
    if (S.view !== 'guide') S.file = G().files[0].path;
  }
  if (params.get('step')) S.step = Math.min(last(), +params.get('step') || 0);
  addEventListener('message', (e) => {
    const m = e.data;
    if (!m || typeof m !== 'object' || m.symbiote !== 'guide') return;
    if (m.theme === 'light' || m.theme === 'dark') look(m.theme);
    if (window.GUIDES[m.change] && m.change !== S.key) {
      fresh();
      S.key = m.change;
      draw();
    }
  });
  draw();
})();
