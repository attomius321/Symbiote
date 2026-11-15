// Hive's terminal: draws a state (states.js) as the recommended page — the board of lanes (Now), the
// stream, the pane that follows the picked lane — and the shell around it. Hive Control's kit
// (../../hive-redesign/src/kit.js) gives the icons and the stage track. Static: no behaviour.
(function () {
  const Kit = window.Kit;
  Object.assign(Kit.ICONS, {
    tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
    scale:
      '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    'list-ordered':
      '<path d="M10 12h11"/><path d="M10 18h11"/><path d="M10 6h11"/><path d="M4 10h2"/><path d="M4 6h1v4"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    'folder-lock':
      '<rect width="8" height="5" x="14" y="17" rx="1"/><path d="M10 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v2.5"/><path d="M20 17v-2a2 2 0 1 0-4 0v2"/>',
    repeat:
      '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    hand: '<path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
    'arrow-up-right': '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
    enter: '<polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/>',
    send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
    dot: '<circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none"/>',
    queued:
      '<path d="M10.1 2.182a10 10 0 0 1 3.8 0"/><path d="M13.9 21.818a10 10 0 0 1-3.8 0"/><path d="M17.609 3.721a10 10 0 0 1 2.69 2.7"/><path d="M2.182 13.9a10 10 0 0 1 0-3.8"/><path d="M20.279 17.609a10 10 0 0 1-2.7 2.69"/><path d="M21.818 10.1a10 10 0 0 1 0 3.8"/><path d="M3.721 6.391a10 10 0 0 1 2.7-2.69"/><path d="M6.391 20.279a10 10 0 0 1-2.69-2.7"/>',
    hourglass:
      '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>',
    keyboard:
      '<path d="M10 8h.01"/><path d="M12 12h.01"/><path d="M14 8h.01"/><path d="M16 12h.01"/><path d="M18 8h.01"/><path d="M6 8h.01"/><path d="M7 16h10"/><path d="M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="2"/>',
    power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    'circle-dot': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="1"/>',
    zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
    rows: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/>',
    lanes: '<path d="M3 5h18"/><path d="M3 12h18"/><path d="M3 19h18"/><circle cx="8" cy="5" r="1.5"/><circle cx="14" cy="12" r="1.5"/><circle cx="18" cy="19" r="1.5"/>',
  });
  const svg = (name, cls = '') => Kit.svg(name, cls);
  const hexPoints = '6,0.5 11.5,3.5 11.5,9.5 6,12.5 0.5,9.5 0.5,3.5';
  // Hive's mark as a participant: its crimson hexagon (identity, never a state).
  const hexmark = () =>
    `<svg class="hexmark" viewBox="0 0 12 13" aria-hidden="true"><polygon points="${hexPoints}" style="fill:var(--hive);stroke:none"/></svg>`;
  // Alpha Ceph's mark: seven cells of the Hive Mind (kit.js's).
  const mind = (centre = 'var(--hive)') => {
    const cells = [
      [12, 12],
      [12, 5.2],
      [12, 18.8],
      [6.1, 8.6],
      [17.9, 8.6],
      [6.1, 15.4],
      [17.9, 15.4],
    ];
    const hex = (x, y, r) =>
      Array.from({ length: 6 }, (_, k) => {
        const a = (Math.PI / 3) * k + Math.PI / 6;
        return `${(x + r * Math.cos(a)).toFixed(2)},${(y + r * Math.sin(a)).toFixed(2)}`;
      }).join(' ');
    return `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${cells
      .map(
        ([x, y], k) =>
          `<polygon points="${hex(x, y, 3.3)}" style="fill:${k === 0 ? centre : 'none'};stroke:${k === 0 ? centre : 'currentColor'};stroke-width:1.4"/>`,
      )
      .join('')}</svg>`;
  };

  /** Hive's participants: a name and an icon each. Colour is for state, never for who. */
  const P = {
    writer: ['Writer', 'tty'],
    hive: ['Hive', 'hexmark'],
    check: ['Check', 'checks'],
    review: ['Reviewer', 'eye'],
    queue: ['Merge queue', 'merge'],
    forge: ['GitHub', 'pr'],
    watch: ['Label watch', 'tag'],
    issues: ['Issue queue', 'list-ordered'],
    classifier: ['Classifier', 'scale'],
    usage: ['Usage', 'gauge'],
    budget: ['Budget', 'coins'],
    you: ['You', 'user'],
    alpha: ['Alpha Ceph', 'mind'],
    nucleus: ['Nucleus', 'mind'],
  };
  const pIcon = (key, cls = 'i') => {
    const icon = P[key][1];
    if (icon === 'hexmark') return svg('hexagon', cls);
    if (icon === 'mind') return mind(key === 'nucleus' ? 'var(--accent)' : 'var(--hive)');
    return svg(icon, cls);
  };
  // A line's mark: its state as an icon in its colour (never colour alone).
  const MARK = {
    ok: ['circle-check', 'ok'],
    fail: ['circle-x', 'fail'],
    run: ['spin', 'run'],
    info: ['circle-pause', 'info'],
    you: ['hand', 'you'],
    send: ['send', 'faint'],
    say: ['dot', 'faint'],
    queued: ['queued', 'faint'],
    wait: ['hourglass', 'faint'],
    off: ['power', 'faint'],
  };
  const mark = (m) => {
    const [icon, cls] = MARK[m] ?? MARK.say;
    return svg(icon, cls);
  };

  // ---------- The shell ----------

  function sidenav(s) {
    const normal = s.mode === 'normal';
    const item = (key, label, icon, extra = '') =>
      `<div class="nav-item ${s.page === key ? 'on' : ''}">${icon}<span>${label}</span>${extra}</div>`;
    const row = (w) =>
      `<div class="ws ${w.on ? 'on' : ''}">${svg(w.icon, w.cls)}<div class="t">${w.title}</div><div class="m">${w.meta}</div></div>`;
    const small = (w) =>
      `<div class="ws small">${svg(w.icon ?? 'circle-check', w.cls ?? 'ok s14')}<div class="t">${w.title}</div><span class="when">${w.when}</span></div>`;
    const group = (name, list, fn) =>
      list
        ? `<div class="nav-group">${name} <span class="count">${list.length}</span></div>${
            list.length ? list.map(fn).join('') : `<div class="ws small"><span></span><div class="t" style="color: var(--faint)">${s.nav.emptyNote ?? 'Nothing yet: start a goal'}</div></div>`
          }`
        : '';
    const groups = normal
      ? group('Not running', s.nav.notRunning, row) + group('Done today', s.nav.landed, small)
      : group('In flight', s.nav.flight, row) +
        group('Stopped', s.nav.stopped, row) +
        group('Landed today', s.nav.landed, small);
    return `
      <div class="nav-top">
        <img class="mark" src="../../../packages/viewer/src/ui/${normal ? 'mark-96.png' : 'mark-hive-96.png'}" alt="">
        <span class="repo">${s.repo}</span>
        ${normal ? '' : `<span class="mode-pill"><svg viewBox="0 0 12 13"><polygon points="${hexPoints}"/></svg>Hive</span>`}
        <span class="icon-button">${svg('panel')}</span>
      </div>
      <div class="nav-list">
        ${item('overview', 'Overview', svg('overview'))}
        ${item('terminal', 'Terminal', svg('terminal'), '<span class="key">`</span>')}
        ${item('alpha', normal ? 'Nucleus' : 'Alpha Ceph', mind(normal ? 'var(--accent)' : 'var(--hive)'))}
        ${item('git', 'Git', svg('git'))}
        ${item('skills', 'Skills', svg('skills'))}
        ${item('monitor', 'Monitor', svg('monitor'))}
        ${s.issues ? item('issues', 'Issues', svg('circle-dot')) : ''}
        ${item('history', 'History', svg('history'))}
      </div>
      <div class="nav-sep"></div>
      <div class="nav-head">Workspaces<span class="icon-button">${svg('plus')}</span></div>
      <div class="nav-scroll">${groups}</div>
      <div class="nav-foot">${item('settings', 'Settings', svg('settings'))}</div>`;
  }

  function statusbar(s) {
    const st = s.status;
    const meter = (pct, tone) =>
      `<span class="meter"><i style="width:${pct}%;${tone ? `background:var(--${tone})` : ''}"></i><b style="left:90%"></b></span>`;
    const left =
      s.mode === 'normal'
        ? `<span class="seg"><span class="dot off"></span>Hive off</span><span class="seg">${svg('circle-pause', 's12 faint')}${st.paused} paused by Hive off</span>`
        : `<span class="seg"><span class="dot" style="${st.paused ? 'background:var(--info)' : ''}"></span>${st.paused ? `Hive paused by usage until ${st.until}` : 'Hive on'}</span>
           <span class="seg">${svg('spin', 's12 spin')}${st.flight} in flight</span>
           <span class="seg">${svg('merge', 's12')}${st.landed} landed today</span>`;
    return `${left}
      <span class="seg">${svg('branch', 's12')}${st.branch ?? 'main'}</span>
      <span class="right">
        <span class="seg"><b style="font-weight:600;color:var(--text)">Claude</b> ${st.plan ?? 'Max'}</span>
        <span class="seg">5h ${meter(st.five, st.five >= 90 ? 'info' : '')} ${st.five}%</span>
        <span class="seg">week ${meter(st.week)} ${st.week}%</span>
      </span>`;
  }

  // ---------- The head ----------

  function head(s) {
    const figs = s.figs
      .map((f, k) => `${k ? '<span class="sep"></span>' : ''}<span class="f"><span class="k">${f[0]}</span><b class="${f[2] ?? ''}">${f[1]}</b>${f[3] ? `<span class="k">${f[3]}</span>` : ''}</span>`)
      .join('');
    const pane = s.pane ? 'on' : '';
    return `
      <header class="head">
        <span class="tile">${svg('terminal')}</span>
        <div style="min-width: 0">
          <h1>Terminal</h1>
          <div class="sub">${s.sub.join('<span class="sep">·</span>')}</div>
        </div>
        <div class="actions">
          <div class="figs">${figs}</div>
          <span class="icon-button boxed ${pane}" data-tip="Split: the picked lane's pane (v)">${svg('columns')}</span>
          <span class="icon-button boxed" data-tip="Focus ([)">${svg('maximize')}</span>
          <span class="icon-button boxed">${svg('more')}</span>
          ${s.primary ?? `<span class="btn primary">${svg('plus', 's14')}New goal</span>`}
        </div>
      </header>`;
  }

  // ---------- Now: the lanes ----------

  function lane(l) {
    const time = l.time
      ? `<div class="tm"><span><b>${l.time}</b>${l.of ? ` <span class="of">of ${l.of}</span>` : ''}</span>${
          l.pct != null ? `<span class="bar"><i style="width:${l.pct}%;--c:var(--${l.tone ?? 'run'})"></i></span>` : ''
        }</div>`
      : '<div class="tm"></div>';
    const spend =
      l.spend != null
        ? `<div class="sp"><span><b>$${l.spend.toFixed(2)}</b> <span class="of">of $${l.budget}</span></span><span class="bar"><i style="width:${Math.min(100, (l.spend / l.budget) * 100)}%;--c:var(--${l.spend >= l.budget ? 'fail' : l.spend >= 0.85 * l.budget ? 'run' : 'muted'})"></i></span></div>`
        : '<div class="sp"></div>';
    return `
      <div class="lane ${l.picked ? 'picked' : ''}">
        ${svg(l.icon, l.cls)}
        <div class="who-t">
          <span class="t">${l.title}</span>
          <span class="b"><span class="mono">${l.branch}</span>${l.from ? `<span>· ${l.from}</span>` : ''}</span>
        </div>
        <div class="loop">
          <div class="stage"><span class="track">${Kit.track(l.track)}</span><span class="word ${l.tone ?? 'run'}">${l.word}</span></div>
          <span class="r">${l.round}</span>
        </div>
        <div class="act">
          <span class="p">${pIcon(l.who)}${P[l.who][0]}${l.whoNote ? `<span class="faint" style="font-weight:400">· ${l.whoNote}</span>` : ''}</span>
          <span class="l ${l.prose ? 'prose' : ''}">${l.live}</span>
        </div>
        ${time}
        ${spend}
        ${l.why ? `<div class="why">${l.why}${l.acts ? `<span class="acts">${l.acts}</span>` : ''}</div>` : ''}
      </div>`;
  }

  function part(p) {
    return `<div class="part ${p.picked ? 'picked' : ''}">${pIcon(p.who)}<span class="n">${P[p.who][0]}</span><span class="w">${p.text}</span><span class="e">${p.end ?? ''}</span></div>`;
  }

  function limits(s) {
    return `<div class="limits">${s.limits
      .map(
        (m) => `
        <div class="limit ${m.paused ? 'paused' : ''}">
          <div class="top">${svg(m.icon, 's14 i')}<span>${m.name}</span><span class="v">${m.value}</span></div>
          ${m.gauge != null ? `<div class="gauge2"><i style="width:${m.gauge}%;--c:var(--${m.tone ?? 'muted'})"></i>${m.at != null ? `<b style="left:${m.at}%"></b>` : ''}</div>` : ''}
          <div class="note">${m.note}</div>
        </div>`,
      )
      .join('')}</div>`;
  }

  function now(s) {
    const grp = (name, n, end = '') =>
      `<div class="grp">${name}${n != null ? ` <span class="count">${n}</span>` : ''}${end ? `<span class="end">${end}</span>` : ''}</div>`;
    const asks = s.yours ?? [];
    const yourLanes = s.yourLanes ?? [];
    const yours =
      asks.length + yourLanes.length
        ? `<div class="yours">${grp(`${svg('hand', 's12')} Your turn`, asks.length + yourLanes.length, '<kbd>y</kbd> the next one')}${asks
            .map(
              (a) =>
                `<div class="ask">${svg(a.icon ?? 'hand', 'i')}<div><div class="t">${a.title}</div><div class="d">${a.detail}</div></div><div class="acts">${a.acts ?? ''}</div></div>`,
            )
            .join('')}${yourLanes.map(lane).join('')}</div>`
        : '';
    const off = s.offband
      ? `<div class="offband">${svg('power', 'faint')}<div><div class="t">${s.offband.title}</div><div class="d">${s.offband.detail}</div></div><div class="acts">${s.offband.acts ?? ''}</div></div>`
      : '';
    const others = asks.length + yourLanes.length + (s.stopped?.length ?? 0) > 0 || s.offband;
    const flight =
      s.lanes != null && !(s.lanes.length === 0 && others)
        ? grp(s.lanesName ?? 'In flight', s.lanes.length, s.lanesEnd ?? '') +
          (s.lanes.length
            ? s.lanes.map(lane).join('')
            : `<div class="empty">${svg('hexagon', 'i')}<span><b>Nothing in flight.</b> Hive starts a workspace when you give Alpha Ceph a goal${s.issues ? ', or when someone with write access labels an issue <span class="mono">symbiote</span>' : ''}.</span></div>`)
        : '';
    const stopped = s.stopped?.length ? grp('Stopped', s.stopped.length, s.stoppedEnd ?? '') + s.stopped.map(lane).join('') : '';
    const intake = s.intake ? grp('Issues', null, s.intakeEnd ?? '') + s.intake.map(part).join('') : '';
    return `
      <section class="card now">
        <div class="card-head"><h2>Now</h2><span class="k">who does what, each lane its loop</span>
          <span class="end"><span class="hint"><kbd>j</kbd><kbd>k</kbd> pick a lane · <kbd>↵</kbd> its terminal · <kbd>r</kbd> its Run tab</span></span>
        </div>
        ${off}${yours}${flight}${stopped}${intake}
        <div style="height: 6px"></div>
        ${limits(s)}
      </section>`;
  }

  // ---------- The stream ----------

  function line(l) {
    if (l.sep) return `<div class="ln-sep">${l.sep}</div>`;
    const [t, m, who, ws, tx, opts = {}] = l;
    const name = P[who][0];
    const body = opts.body ? `<div class="ln-body">${opts.body}</div>` : '';
    return `<div class="ln ${opts.cur ? 'cur' : ''} ${who === 'you' ? 'you-line' : ''} ${opts.dim ? 'dim' : ''}"><span class="tt">${t}</span><span class="mk">${mark(m)}</span><span class="who">${pIcon(who)}${name}</span><span class="ws">${ws}</span><span class="tx">${tx}</span></div>${body}`;
  }

  function stream(s) {
    const f = s.filter ?? {};
    const chips = (f.chips ?? ['All', 'Writer', 'Hive', 'Check', 'Reviewer', 'Merge queue', 'GitHub', 'Issues', 'Limits'])
      .map((c) => {
        const [label, n] = Array.isArray(c) ? c : [c];
        const on = (f.on ?? ['All']).includes(label);
        const icon = { All: '', Writer: 'tty', Hive: '', Check: 'checks', Reviewer: 'eye', 'Merge queue': 'merge', GitHub: 'pr', Issues: 'list-ordered', Limits: 'gauge', You: 'hand' }[label];
        const ic = label === 'Hive' ? svg('hexagon', 's14 i') : icon ? svg(icon, 's14 i') : '';
        return `<span class="fchip ${label === 'All' ? '' : 'p'} ${on ? 'on' : ''} ${label === 'You' ? 'you-chip' : ''}">${ic}${label}${n != null ? `<span class="n">${n}</span>` : ''}</span>`;
      })
      .join('') + `<span class="fchip pmenu">${svg('filter', 's14 i')}Participants${svg('chevron-down', 's12 i')}</span>`;
    const keys = [
      ['<kbd>/</kbd>', 'filter'],
      ['<kbd>p</kbd>', 'participants'],
      ['<kbd>f</kbd>', 'this lane only'],
      ['<kbd>↵</kbd>', 'its terminal'],
      ['<kbd>r</kbd>', 'Run tab'],
      ['<kbd>o</kbd>', 'its issue'],
      ['<kbd>⇧</kbd><kbd>O</kbd>', 'on GitHub'],
      ['<kbd>l</kbd>', 'full log'],
      ['<kbd>v</kbd>', 'split'],
      ['<kbd>z</kbd>', 'zoom the pane'],
      ['<kbd>y</kbd>', 'your turn'],
    ]
      .map(([k, w]) => `<span>${k}${w}</span>`)
      .join('');
    return `
      <section class="card stream">
        <div class="fbar">
          <h2>Stream</h2>
          ${chips}
          ${f.lane ? `<span class="fchip on">${svg('lanes', 's14 i')}${f.lane}<span class="n">${svg('x', 's12')}</span></span>` : `<span class="fchip">${svg('lanes', 's14 i')}Every lane${svg('chevron-down', 's12 i')}</span>`}
          <span class="sp"></span>
          <span class="fsearch">${svg('search', 's14')}${f.text ? `<span class="typed">${f.text}</span>` : 'Filter the lines'}<kbd>/</kbd></span>
          <span class="follow ${f.paused ? 'paused' : ''}"><span class="dot"></span>${f.paused ? 'Paused: 14 new · <kbd>End</kbd>' : 'Following'}</span>
        </div>
        <div class="lines ${s.linesTop ? 'top' : ''}">${s.stream.map(line).join('')}${s.prompt ? `<div class="prompt">${svg('chevron-right', 's14')}<span>${s.prompt}</span><span class="cursor"></span></div>` : ''}</div>
        <div class="keys">${keys}<span class="end"><kbd>?</kbd> every key</span></div>
      </section>`;
  }

  // ---------- The pane ----------

  function pane(s) {
    const p = s.pane;
    if (!p) return '';
    const tabs = (p.tabs === true ? ['Issue', 'Classifier', 'Brief'] : ['Writer', 'Check', 'Reviewer', 'Land'])
      .map((t) => {
        const on = t === p.tab;
        const dot = p.now === t ? `<span class="now-dot ${p.nowTone ?? ''}"></span>` : '';
        const idle = p.idle?.includes(t) ? 'idle' : '';
        return `<span class="${on ? 'on' : ''} ${idle}">${t}${dot}</span>`;
      })
      .join('');
    return `
      <section class="card pane-card">
        <div class="pane-head">
          <div class="ttl"><b>${p.title}</b><span>${p.sub}</span></div>
          <span class="ptabs">${tabs}</span>
          <span class="icon-button" data-tip="Open its terminal (↵)">${svg('arrow-up-right', 's14')}</span>
          <span class="icon-button" data-tip="Zoom (z)">${svg('maximize', 's14')}</span>
        </div>
        <div class="pane-body">
          ${p.line ? `<div class="pane-sub">${p.line}</div>` : ''}
          <div class="tty-box ${p.top ? 'top' : ''}"><pre class="tty">${p.body}</pre></div>
        </div>
        <div class="pane-bar"><span class="lead">${p.bar ?? 'Follows the loop: the writer, then the check, the reviewer, the landing'}</span><span class="end"><span><kbd>1</kbd>–<kbd>4</kbd> pin one</span><span><kbd>0</kbd> follow</span></span></div>
      </section>`;
  }

  function render(s) {
    const q = new URLSearchParams(location.search);
    const theme = q.get('theme');
    if (theme) document.documentElement.dataset.theme = theme;
    if (s.mode === 'normal') document.documentElement.dataset.mode = 'normal';
    const narrow = window.innerWidth < 1800;
    const showPane = s.pane && !narrow;
    if (s.paneWidth) document.documentElement.style.setProperty('--pane-w', `${s.paneWidth}px`);
    document.title = `Terminal · ${s.repo} — Symbiote`;
    document.body.innerHTML = `
      <div class="app">
        <nav class="nav">${sidenav(s)}</nav>
        <main class="main">
          ${head({ ...s, pane: showPane })}
          <div class="hterm ${showPane ? '' : 'nopane'}">
            <div class="col">${now(s)}${stream(s)}</div>
            ${showPane ? pane(s) : ''}
          </div>
        </main>
        <footer class="status">${statusbar(s)}</footer>
      </div>`;
    if (new URLSearchParams(location.search).get('keys')) document.body.insertAdjacentHTML('beforeend', keySheet());
    // A stream shorter than its card starts at the top, as a terminal does; a longer one shows its
    // newest lines, the older ones cut under the filter bar.
    document.querySelectorAll('.lines').forEach((el) => {
      const used = [...el.children].reduce((sum, child) => sum + child.getBoundingClientRect().height, 0);
      if (used < el.clientHeight - 16) el.classList.add('top');
    });
  }

  /** `?`: every key of the page, by what it does. */
  function keySheet() {
    const k = (...keys) => keys.map((x) => `<kbd>${x}</kbd>`).join('');
    const groups = [
      ['Go', [
        [k('`'), 'Hive’s terminal, from any page (as t opens the Overview, u Issues)'],
        [k('['), 'Focus: fold the sidenav, the terminal takes its width'],
        [k('Tab'), 'Now, then the stream, then the pane'],
      ]],
      ['Move', [
        [k('j') + k('k'), 'the next or previous lane in Now, line in the stream (or the arrows)'],
        [k('y'), 'the next thing that waits for you'],
        [k('End'), 'the newest line, following again (scrolling up pauses it)'],
      ]],
      ['Open, from a lane or a line', [
        [k('↵'), 'its workspace’s terminal: the writer’s tab'],
        [k('r'), 'its Run tab: the rounds, each check and review'],
        [k('o'), 'its issue on the Issues page'],
        [k('⇧', 'O'), 'its pull request, or its issue, on GitHub'],
        [k('l'), 'the full log of the check, review or merge the line is about'],
      ]],
      ['Filter the stream', [
        [k('/'), 'words: a branch, a command, a commit, a test’s name'],
        [k('p'), 'participants: the writer, Hive, the check, the reviewer…; 1–9 in it'],
        [k('f'), 'the picked lane only; again for every lane'],
        [k('Esc'), 'every filter off'],
      ]],
      ['The pane', [
        [k('v'), 'split: the picked lane’s pane beside the stream, or not'],
        [k('1') + '–' + k('4'), 'pin it to the writer, the check, the reviewer, the landing'],
        [k('0'), 'follow the loop again: whoever acts now'],
        [k('z'), 'zoom it over the whole page; Esc back'],
      ]],
    ];
    return `<div class="keys-overlay"><div class="keys-sheet">
      <div class="ks-head"><h2>Keys</h2><span class="muted">Hive’s terminal · none of them types into a writer: its terminal has the keys once you open it</span><span class="icon-button">${svg('x', 's14')}</span></div>
      <div class="ks-body">${groups
        .map(([g, rows]) => `<div class="ks-group"><h3>${g}</h3>${rows.map(([key, what]) => `<div class="ks-row"><span class="ks-k">${key}</span><span>${what}</span></div>`).join('')}</div>`)
        .join('')}</div></div></div>`;
  }

  window.HT = { render, svg, mind, hexmark, pIcon, mark, P, sidenav, statusbar, head, lane, part, limits, line, pane, now, stream };
})();
