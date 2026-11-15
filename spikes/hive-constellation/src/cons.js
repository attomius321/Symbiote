// Hive's constellation: draws a state (states.js) as a page of the app — the shell, the canvas with
// the shared core and the working groups, and the details card. Two layouts: `spine` (take B, the
// one recommended: the shared participants on one line, in → Hive → out, the groups in fixed slots
// above and below it) and `orbit` (take A: Hive in the middle, the shared participants round it, the
// groups on an outer ring). Static HTML and SVG: no behaviour but what a proof needs.
(function () {
  const I = window.ICONS;
  const svg = (name, cls = '') =>
    `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[name] ?? ''}</svg>`;
  const HEX = '15,1 28.5,8.75 28.5,24.25 15,32 1.5,24.25 1.5,8.75';
  const HALO = '23,1 44,13 44,38 23,50 2,38 2,13';
  const hexSmall = '8,0.8 15.2,4.9 15.2,13.1 8,17.2 0.8,13.1 0.8,4.9';
  const STATION_ICON = { write: 'pencil', check: 'checks', review: 'eye', land: 'merge', pr: 'pr' };
  const STATION_NAME = { write: 'Write', check: 'Check', review: 'Review', land: 'Land' };
  const TONE_ICON = {
    run: 'spin',
    ok: 'circle-check',
    error: 'stopped',
    you: 'hand',
    info: 'circle-pause',
    wait: 'queued',
    muted: 'circle-pause',
  };

  // Alpha Ceph's mark: the Mind's core and first ring, gunmetal plates, crimson chambers (684).
  const mind = () => {
    const cells = [
      [12, 12, 1],
      [12, 5.4],
      [12, 18.6],
      [6.3, 8.7],
      [17.7, 8.7],
      [6.3, 15.3],
      [17.7, 15.3],
    ];
    const hex = (x, y, r) =>
      Array.from({ length: 6 }, (_, k) => {
        const a = (Math.PI / 3) * k;
        return `${(x + r * Math.cos(a)).toFixed(2)},${(y + r * Math.sin(a)).toFixed(2)}`;
      }).join(' ');
    return `<svg class="mind" viewBox="0 0 24 24" aria-hidden="true">${cells
      .map(
        ([x, y, core]) =>
          `<polygon class="plate" points="${hex(x, y, 3.7)}"/><polygon class="${core ? 'core' : 'chamber'}" points="${hex(x, y, 1.9)}"/>`,
      )
      .join('')}</svg>`;
  };
  const hexmark = () =>
    `<svg class="hexmark" viewBox="0 0 52 52" aria-hidden="true"><polygon class="o" points="26,2 47,14 47,38 26,50 5,38 5,14"/><polygon class="c" points="26,17 33.8,21.5 33.8,30.5 26,35 18.2,30.5 18.2,21.5"/></svg>`;
  const pillHex = `<svg viewBox="0 0 12 13" aria-hidden="true"><polygon points="6,0.5 11.5,3.5 11.5,9.5 6,12.5 0.5,9.5 0.5,3.5" style="fill:var(--hive)"/></svg>`;
  const status = (tone, word, icon) =>
    `<span class="status-label t-${tone === 'wait' ? 'muted' : tone}">${svg(icon ?? TONE_ICON[tone] ?? 'dot', 's14')}<span>${word}</span></span>`;

  // ---------- The shell ----------

  const NAV_ITEMS = (S) => [
    ['overview', 'Overview'],
    ['orbit', 'Constellation', 'l'],
    [S.mode === 'normal' ? 'nucleus' : 'alpha', S.mode === 'normal' ? 'Nucleus' : 'Alpha Ceph'],
    ['git', 'Git'],
    ['skills', 'Skills'],
    ['monitor', 'Monitor'],
    ['issue', 'Issues'],
    ['history', 'History'],
  ];
  function navHTML(S) {
    const items = NAV_ITEMS(S)
      .map(([icon, name, key]) => {
        const i =
          icon === 'alpha'
            ? `<span style="display:grid;width:16px;height:16px">${mind().replace('class="mind"', 'class="mind" style="width:16px;height:16px"')}</span>`
            : icon === 'nucleus'
              ? `<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>`
              : svg(icon);
        return `<div class="nav-item${name === 'Constellation' ? ' on' : ''}">${i}<span>${name}</span></div>`;
      })
      .join('');
    const row = (r) =>
      `<div class="ws${r.on ? ' on' : ''}">${svg(r.icon ?? 'spin', `s14 t-${r.tone ?? 'run'}`)}<div class="t">${r.title}</div><div class="m">${r.meta}</div></div>`;
    const small = (r) =>
      `<div class="ws small">${svg(r.icon ?? 'circle-check', `s14 t-${r.tone ?? 'ok'}`)}<div class="t">${r.title}</div><div class="when">${r.when}</div></div>`;
    const N = S.nav ?? {};
    let groups = '';
    const flightName = S.mode === 'normal' ? 'Paused by Hive off' : 'In flight';
    groups += `<div class="nav-group">${flightName} <span class="count">${(N.flight ?? []).length}</span></div>`;
    groups += (N.flight ?? []).length
      ? N.flight.map(row).join('')
      : `<div class="nav-empty">${N.emptyNote ?? 'Nothing in flight'}</div>`;
    if (N.stopped?.length)
      groups += `<div class="nav-group">Stopped <span class="count">${N.stopped.length}</span></div>${N.stopped.map(row).join('')}`;
    if (N.landed?.length)
      groups += `<div class="nav-group">Landed today <span class="count">${N.landed.length}</span></div>${N.landed.map(small).join('')}`;
    return `<nav class="nav">
      <div class="nav-top"><span class="mark">S</span><span class="repo">${S.repo}</span>${S.mode === 'normal' ? '' : `<span class="mode-pill">${pillHex}Hive</span>`}<span class="fold">${svg('panel')}</span></div>
      <div class="nav-list">${items}</div>
      <div class="nav-sep"></div>
      <div class="nav-head">Workspaces ${svg('plus', 's14')}</div>
      <div class="nav-scroll">${groups}</div>
      <div class="nav-foot"><div class="nav-item">${svg('settings')}<span>Settings</span></div></div>
    </nav>`;
  }
  function statusHTML(S) {
    const st = S.status ?? {};
    const left =
      S.mode === 'normal'
        ? `<span class="seg"><span class="dot off"></span>Hive off</span>`
        : st.paused
          ? `<span class="seg t-info">${svg('circle-pause', 's12')}Hive paused until ${st.until}</span>`
          : `<span class="seg"><span class="dot"></span>Hive on</span>`;
    return `<footer class="status">${left}
      <span class="seg">${svg('spin', 's12')}${st.flight ?? 0} in flight</span>
      ${st.you ? `<span class="seg t-you">${svg('hand', 's12')}${st.you} wait for you</span>` : ''}
      <span class="seg">${svg('merge', 's12')}${st.landed ?? 0} landed today</span>
      <span class="seg">${svg('branch', 's12')}main</span>
      <span class="right"><span><b style="color:var(--text);font-weight:600">Claude</b> Max</span>
      <span class="seg">5h <span class="meter"><i style="width:${st.five ?? 40}%"></i></span> ${st.five ?? 40}%</span>
      <span class="seg">week <span class="meter"><i style="width:${st.week ?? 40}%"></i></span> ${st.week ?? 40}%</span></span>
    </footer>`;
  }
  function headHTML(S) {
    const figs = (S.figs ?? [])
      .map(([k, v, tone]) => `<span class="${tone ? `t-${tone}` : ''}">${k} <b>${v}</b></span>`)
      .join('');
    const primary =
      S.mode === 'normal'
        ? `<span class="btn primary">${svg('hexagon', 's14')}Turn on Hive</span>`
        : `<span class="btn primary">${svg('plus', 's14')}New goal</span>`;
    return `<header class="head">
      <span class="tile">${svg('orbit', 's18')}</span>
      <div><h1>Constellation</h1><div class="sub">${(S.sub ?? []).join('<span class="sep">·</span>')}</div></div>
      <div class="actions"><span class="figs">${figs}</span>${primary}</div>
    </header>`;
  }
  function footHTML(S) {
    const lg = [
      ['spin', 'run', 'the agent’s turn'],
      ['hand', 'you', 'your turn'],
      ['circle-check', 'ok', 'passed, landed'],
      ['stopped', 'error', 'failed, stopped'],
      ['circle-pause', 'info', 'paused'],
    ]
      .map(([i, t, w]) => `<span class="lg">${svg(i, `s14 t-${t}`)}${w}</span>`)
      .join('');
    const keys = S.narrow
      ? `<span class="kbd">j</span><span class="kbd">k</span> a group<span class="sep"></span><span class="kbd">↵</span> its terminal<span class="sep"></span><span class="kbd">?</span> keys`
      : `<span class="kbd">j</span><span class="kbd">k</span> a group<span class="sep"></span><span class="kbd">Tab</span> its participants<span class="sep"></span><span class="kbd">↵</span> its terminal<span class="sep"></span><span class="kbd">r</span> Run tab<span class="sep"></span><span class="kbd">o</span> issue<span class="sep"></span><span class="kbd">y</span> your turn<span class="sep"></span><span class="kbd">?</span> keys`;
    return `<div class="canvas-foot">${S.narrow ? lg.split('</span>').slice(0, 4).join('</span>') + '</span>' : lg}<span class="keys">${keys}</span><span class="zoom"><span class="icon-button">${svg('minus', 's14')}</span><span class="num" style="min-width:40px;text-align:center">100 %</span><span class="icon-button">${svg('plus', 's14')}</span><span class="icon-button">${svg('fit', 's14')}</span></span></div>`;
  }

  // ---------- The details card ----------

  const P = {
    said: (lines) =>
      `<div class="said">${lines
        .map(
          ([at, w, now]) =>
            `<div class="l${now ? ' now' : ''}"><span class="at">${at}</span><span class="w">${w}</span></div>`,
        )
        .join('')}</div>`,
    loop: (rows) =>
      `<div class="loop-rows">${rows
        .map(
          ([cls, n, f, tm]) =>
            `<div class="loop-row ${cls}"><svg class="hex" viewBox="0 0 16 18"><polygon points="${hexSmall}"/></svg><span class="n">${n}</span><span class="f">${f}</span><span class="tm">${tm ?? ''}</span></div>`,
        )
        .join('')}</div>`,
    facts: (pairs) => `<dl class="facts">${pairs.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`,
    bar: (pct, tone = '', mark) =>
      `<div class="bar"><i class="${tone}" style="width:${Math.min(100, pct)}%"></i>${mark ? `<b style="left:${mark}%"></b>` : ''}</div>`,
    yours: (items) =>
      items
        .map(
          (y) =>
            `<div class="your-row">${svg(y.icon ?? 'hand')}<div class="t">${y.title}</div><div class="d">${y.detail}</div>${y.act ? `<div class="a"><span class="btn small">${y.act}</span></div>` : ''}</div>`,
        )
        .join(''),
    mini: (rows) =>
      `<div class="mini-rows">${rows
        .map(
          ([icon, tone, t, e]) =>
            `<div class="mini-row">${svg(icon, `s14 t-${tone}`)}<span class="t">${t}</span><span class="e">${e}</span></div>`,
        )
        .join('')}</div>`,
    why: (tone, html) => `<div class="why-box ${tone}">${html}</div>`,
    code: (html) => `<div class="code">${html}</div>`,
    jump: (icon, word, key, focus) =>
      `<span class="btn small${focus ? ' focus' : ''}">${svg(icon, 's14')}${word}${key ? `<span class="kbd">${key}</span>` : ''}</span>`,
  };
  window.P = P;

  function panelHTML(S, floating) {
    const p = S.panel;
    if (!p) return '';
    const sections = (p.sections ?? [])
      .map(
        (s) =>
          `<div class="p-sec">${s.label ? `<div class="p-label">${s.label}${s.end ? `<span class="end">${s.end}</span>` : ''}</div>` : ''}${s.html}</div>`,
      )
      .join('');
    return `<aside class="panel${floating ? ' floating' : ''}">
      <div class="p-head">${p.head}<span class="end"><span class="icon-button">${svg('pin', 's14')}</span><span class="icon-button">${svg('x', 's14')}</span></span></div>
      <div class="p-body">
        <div class="p-sec"><h2 class="p-title">${p.title}</h2>${p.sub ? `<div class="p-sub">${p.sub}</div>` : ''}${p.jumps ? `<div class="jumps">${p.jumps}</div>` : ''}</div>
        ${sections}
      </div>
    </aside>`;
  }

  // ---------- The canvas: nodes and groups as HTML, wires as SVG ----------

  function nodeHTML(id, n, pos) {
    const disc =
      id === 'hive'
        ? `<span class="disc">${hexmark()}</span>`
        : id === 'alpha' && n.icon === 'nucleus'
          ? `<span class="disc"><svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg></span>`
          : id === 'alpha'
            ? `<span class="disc">${mind()}</span>`
          : `<span class="disc">${svg(n.icon)}</span>`;
    const lines = (n.lines ?? []).map((l) => `<span class="line">${l}</span>`).join('');
    const dots = n.dots ? `<span class="dots">${n.dots.map((d) => `<i class="${d}"></i>`).join('')}</span>` : '';
    return `<div class="node ${id} ${n.tone ?? ''}${n.picked ? ' picked' : ''}" data-id="${id}" style="left:${pos.x}px;top:${pos.y}px;width:${pos.w}px">${disc}<span class="name">${n.name}</span>${lines}${dots}</div>`;
  }

  function groupHTML(g, r, geo) {
    const n = g.order.length;
    const first = geo.pad + geo.inset;
    const last = r.w - geo.pad - geo.inset;
    const step = (last - first) / (n - 1);
    g._x = {};
    const st = g.order
      .map((key, k) => {
        const [cls, name, fact] = g.st[key];
        const x = first + k * step;
        g._x[key] = x;
        const halo =
          cls === 'now' || cls === 'you'
            ? `<svg class="halo" viewBox="0 0 46 51"><polygon points="${HALO}"/></svg>`
            : '';
        const hex = key === 'pr' ? '' : `<svg class="hex" viewBox="0 0 30 33"><polygon points="${HEX}"/></svg>`;
        const picked = g.pickedStation === key ? ' picked' : '';
        return `<div class="st ${key} ${cls}${picked}" data-st="${g.id}.${key}" style="left:${x}px;top:${geo.cy - 16.5}px;width:${Math.floor(step - 8)}px"><span class="hexwrap">${halo}${hex}${svg(STATION_ICON[key])}</span><span class="s-name">${name ?? STATION_NAME[key]}</span><span class="s-fact">${fact ?? ''}</span></div>`;
      })
      .join('');
    const pips = g.rounds
      ? `<span class="pips">${g.rounds.map((c) => `<i class="${c}"></i>`).join('')}</span>`
      : '';
    const chipX = g.order.includes('review') ? (g._x.write + g._x.review) / 2 : g._x.write;
    const round = g.roundWord
      ? `<span class="round-chip" style="left:${chipX}px;top:${geo.arcY}px">${pips}<span>${g.roundWord}</span></span>`
      : '';
    const live = g.live
      ? `<div class="g-live ${g.live.cls ?? ''}" style="top:${geo.liveTop}px">${g.live.icon ? svg(g.live.icon, `s14 t-${g.live.tone ?? 'run'}`) : ''}${g.live.who ? `<span class="who">${g.live.who}</span>` : ''}<span class="say${g.live.mono ? ' mono' : ''}">${g.live.say}</span>${g.live.age ? `<span class="age">${g.live.age}</span>` : ''}</div>`
      : '';
    const from = g.from ? `<span class="from">from <b>${g.from}</b></span>` : '';
    const tab = g.branch
      ? `${svg('branch', 's12')}<span>${g.branch}</span>${from}`
      : `${svg('issue', 's12')}<span class="from"><b>${g.from}</b> · no branch until it starts</span>`;
    return `<div class="group ${g.kind ?? ''}${g.picked ? ' picked' : ''}" data-g="${g.id}" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px">
      <span class="tab">${tab}</span>
      <div class="g-head"><span class="g-title">${g.title}</span>${status(g.status[0], g.status[1], g.status[2])}</div>
      <div class="g-sub">${g.sub}</div>
      ${round}${st}${live}
    </div>`;
  }

  // A path through points, its corners cut at 45° (the circuit art's traces).
  function chamfer(pts, c = 10) {
    const q = pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) > 0.5);
    let d = `M${q[0].x},${q[0].y}`;
    for (let i = 1; i < q.length - 1; i++) {
      const a = q[i - 1];
      const b = q[i];
      const n = q[i + 1];
      const l1 = Math.hypot(b.x - a.x, b.y - a.y);
      const l2 = Math.hypot(n.x - b.x, n.y - b.y);
      const k = Math.min(c, l1 / 2, l2 / 2);
      d += ` L${b.x + ((a.x - b.x) * k) / l1},${b.y + ((a.y - b.y) * k) / l1} L${b.x + ((n.x - b.x) * k) / l2},${b.y + ((n.y - b.y) * k) / l2}`;
    }
    const z = q[q.length - 1];
    return `${d} L${z.x},${z.y}`;
  }

  // ---------- Layouts ----------

  // Take B: the spine. Three columns; the shared core's three regions under them (issues, Hive,
  // landing); groups in slots 1–3 above, 4–6 below, each keeping its slot until it leaves.
  function spine(S, sw, sh) {
    const big = sw > 1500;
    const geo = big
      ? { pad: 16, inset: 44, arcY: 86, cy: 130, liveTop: 198, gh: 240, m: 40, gap: 44, gwMax: 540 }
      : { pad: 14, inset: 40, arcY: 74, cy: 112, liveTop: 176, gh: 218, m: 20, gap: 22, gwMax: 380 };
    const gw = Math.min(geo.gwMax, (sw - 2 * geo.m - 2 * geo.gap) / 3);
    const x0 = (sw - 3 * gw - 2 * geo.gap) / 2;
    const cols = [0, 1, 2].map((i) => x0 + i * (gw + geo.gap));
    const spineH = 128;
    const chan = big ? Math.min(170, (sh - spineH) / 2 - geo.gh - 40) : (sh - spineH) / 2 - geo.gh - 26;
    // With no group below the spine, the top row and the spine are centred together.
    const lowerEmpty = !(S.groups ?? []).some((g) => g.slot > 3);
    const shift = S.spineShift ?? (lowerEmpty ? Math.round((geo.gh + chan) / 2) : 0);
    const spineTop = Math.round(sh / 2 - spineH / 2) + shift;
    const topY = spineTop - chan - geo.gh;
    const botY = spineTop + spineH + chan;
    const slots = {};
    for (let i = 0; i < 6; i++)
      slots[i + 1] = { x: cols[i % 3], y: i < 3 ? topY : botY, w: gw, h: geo.gh, row: i < 3 ? 'top' : 'bottom' };
    const regions = [
      ['watch', 'issues', 'classifier'],
      ['alpha', 'hive', 'limits'],
      ['mergeq', 'main', 'forge'],
    ];
    const nodes = {};
    regions.forEach((ids, i) =>
      ids.forEach((id, k) => {
        nodes[id] = { x: cols[i] + (gw * (2 * k + 1)) / 6, y: spineTop + 30, w: gw / 3 - 8 };
      }),
    );
    return {
      big,
      geo,
      slots,
      nodes,
      cols,
      gw,
      spineTop,
      busY: spineTop + 30 + 18,
      regionLabels: [
        { x: cols[0], y: spineTop - 2, text: 'Issues' },
        { x: cols[1], y: spineTop - 2, text: 'Hive' },
        { x: cols[2], y: spineTop - 2, text: 'Landing' },
      ],
      route: 'circuit',
    };
  }

  // Take A: the orbit. Hive in the middle, the shared participants on an inner ring, the groups on
  // an outer ellipse at fixed angles.
  function orbit(S, sw, sh) {
    const geo = { pad: 16, inset: 44, arcY: 86, cy: 130, liveTop: 198, gh: 240 };
    const cx = sw / 2;
    const cy = sh / 2;
    // The shared participants round Hive, clear of the four directions the groups sit in.
    const at = { alpha: -90, forge: -58, main: 0, mergeq: 58, limits: 90, classifier: 122, issues: 180, watch: -122 };
    const nodes = { hive: { x: cx, y: cy - 30, w: 160 } };
    for (const [id, deg] of Object.entries(at)) {
      const a = (deg * Math.PI) / 180;
      nodes[id] = { x: cx + 300 * Math.cos(a), y: cy + 200 * Math.sin(a) - 26, w: 150 };
    }
    const gw = 470;
    const slotAt = (ang) => {
      const a = (ang * Math.PI) / 180;
      const gx = cx + 660 * Math.cos(a);
      const gy = cy + 430 * Math.sin(a);
      return { x: gx - gw / 2, y: gy - geo.gh / 2, w: gw, h: geo.gh };
    };
    const slots = { 1: slotAt(-150), 2: slotAt(-30), 3: slotAt(30), 4: slotAt(150), 5: slotAt(-90), 6: slotAt(90) };
    return { big: true, geo, slots, nodes, route: 'curve', cx, cy };
  }

  // ---------- Drawing ----------

  function draw(S, stage, L) {
    const html = [];
    // Region labels (spine only).
    for (const r of Object.keys(S.core ?? {}).length ? L.regionLabels ?? [] : [])
      html.push(
        `<div class="region-label" style="left:${r.x}px;top:${r.y}px">${r.text}${r.note ? `<span class="note">${r.note}</span>` : ''}</div>`,
      );
    for (const [id, pos] of Object.entries(L.nodes)) if (S.core[id]) html.push(nodeHTML(id, S.core[id], { ...pos, x: pos.x, y: pos.y - (id === 'hive' ? 0 : 0), w: pos.w }));
    for (const g of S.groups ?? []) {
      const r = L.slots[g.slot];
      html.push(groupHTML(g, r, L.geo));
    }
    for (const n of S.notes ?? []) html.push(n(L));
    stage.insertAdjacentHTML('beforeend', html.join(''));

    // Measure, then wire.
    const box = stage.getBoundingClientRect();
    const rect = (el) => {
      const b = el.getBoundingClientRect();
      return { x: b.left - box.left, y: b.top - box.top, w: b.width, h: b.height, cx: b.left - box.left + b.width / 2 };
    };
    const ends = {};
    for (const el of stage.querySelectorAll('.node')) {
      const disc = rect(el.querySelector('.disc'));
      const all = rect(el);
      ends[el.dataset.id] = { kind: 'node', top: disc.y - 3, bottom: all.y + all.h + 4, x: disc.cx, cy: disc.y + disc.h / 2, r: disc.w / 2 };
    }
    const groupsById = Object.fromEntries((S.groups ?? []).map((g) => [g.id, g]));
    for (const g of S.groups ?? []) {
      const r = L.slots[g.slot];
      for (const key of g.order) {
        ends[`${g.id}.${key}`] = {
          kind: 'station',
          g,
          x: r.x + g._x[key],
          top: r.y,
          bottom: r.y + r.h,
          cy: r.y + L.geo.cy,
          row: r.row,
          rect: r,
        };
      }
      ends[g.id] = { kind: 'group', g, x: r.x + r.w / 2, top: r.y, bottom: r.y + r.h, row: r.row, rect: r };
    }

    const wires = [];
    const over = [];
    const chips = [];
    // The track and the arc inside each group.
    for (const g of S.groups ?? []) {
      const r = L.slots[g.slot];
      const y = r.y + L.geo.cy;
      g.order.forEach((key, k) => {
        if (k === 0) return;
        const prev = g.order[k - 1];
        const x1 = r.x + g._x[prev] + 17;
        const x2 = r.x + g._x[key] - (key === 'pr' ? 16 : 17);
        const done = g.st[prev][0] === 'done' && ['done', 'now', 'you', 'wait', 'bad'].includes(g.st[key][0]);
        wires.push(
          `<path class="wire ${key === 'pr' ? 'pr-link' : `track${done ? ' done' : ''}`}" d="M${x1},${y} L${x2},${y}"/>`,
        );
      });
      if (g.order.includes('review') && g.roundWord) {
        const xw = r.x + g._x.write;
        const xr = r.x + g._x.review;
        const ay = r.y + L.geo.arcY;
        const top = y - 22;
        const rr = 10;
        wires.push(
          `<path class="wire arc${g.arcBad ? ' bad' : ''}" d="M${xr},${top} L${xr},${ay + rr} Q${xr},${ay} ${xr - rr},${ay} L${xw + rr},${ay} Q${xw},${ay} ${xw},${ay + rr} L${xw},${top - 1}"/>`,
          `<path class="arrowhead" style="fill:var(--${g.arcBad ? 'error' : 'edge'})" d="M${xw - 4.5},${top - 7} L${xw + 4.5},${top - 7} L${xw},${top - 1} Z"/>`,
        );
      }
    }
    // The bus through the spine's nodes.
    if (L.busY && Object.keys(S.core ?? {}).length) {
      const xs = Object.values(ends).filter((e) => e.kind === 'node').map((e) => e.x);
      if (!xs.length) xs.push(0);
      const x1 = Math.min(...xs);
      const x2 = Math.max(...xs);
      wires.push(`<path class="wire bus" d="M${x1},${L.busY} L${x2},${L.busY}"/>`);
      for (const c of L.cols.slice(1)) {
        const x = c - L.geo.gap / 2;
        wires.push(`<path class="arrowhead" style="fill:var(--edge)" d="M${x - 3},${L.busY - 5} L${x + 3},${L.busY} L${x - 3},${L.busY + 5} Z"/>`);
      }
    }

    // Edges: tethers (each group to Hive, quiet) and the live ones.
    const lanes = { top: 0, bottom: 0 };
    const route = (a, b, edge) => {
      const ea = ends[a];
      const eb = ends[b];
      if (!ea || !eb) throw new Error(`no end ${!ea ? a : b}`);
      if (L.route === 'curve') {
        const pa = curvePort(ea, eb);
        const pb = curvePort(eb, ea);
        const mx = (pa.x + pb.x) / 2;
        const my = (pa.y + pb.y) / 2;
        // The chip near the group's end, as on the spine.
        const [gpp, other] = ea.kind === 'node' ? [pb, pa] : [pa, pb];
        const l = Math.hypot(other.x - gpp.x, other.y - gpp.y) || 1;
        const mid = ea.kind === 'node' && eb.kind === 'node' ? undefined : { x: gpp.x + ((other.x - gpp.x) * 34) / l, y: gpp.y + ((other.y - gpp.y) * 34) / l };
        return { d: `M${pa.x},${pa.y} Q${mx + (edge.bend ?? 0)},${my - (edge.bend ?? 0)} ${pb.x},${pb.y}`, pa, pb, last: [{ x: mx, y: my }, pb], mid };
      }
      if (ea.kind === 'node' && eb.kind === 'node') {
        const dir = Math.sign(eb.x - ea.x);
        if (edge.lift) {
          // Over the nodes between them, above the region labels: up, across, down.
          const y = L.spineTop - 16;
          const pts = [{ x: ea.x + (edge.off ?? 0), y: ea.top }, { x: ea.x + (edge.off ?? 0), y }, { x: eb.x + (edge.offB ?? 0), y }, { x: eb.x + (edge.offB ?? 0), y: eb.top }];
          return { d: chamfer(pts), pa: pts[0], pb: pts[3], last: pts.slice(-2), mid: { x: (ea.x + eb.x) / 2, y } };
        }
        // Neighbours: along the bus, between their discs.
        const y = L.busY;
        const pts = [{ x: ea.x + dir * (ea.r + 4), y }, { x: eb.x - dir * (eb.r + 4), y }];
        return { d: chamfer(pts), pa: pts[0], pb: pts[1], last: pts, mid: { x: (pts[0].x + pts[1].x) / 2, y: y - 24 } };
      }
      // A group's end and a node's: down (or up) from the group's edge to a channel, along it,
      // then into the node. Each edge of a row takes its own lane in the channel.
      const gEnd = ea.kind === 'node' ? eb : ea;
      const nEnd = ea.kind === 'node' ? ea : eb;
      const row = gEnd.row;
      const gp = { x: gEnd.x + (edge.gOff ?? 0), y: row === 'top' ? gEnd.bottom : gEnd.top };
      const nx = nEnd.x + (edge.off ?? 0);
      const ny = row === 'top' ? nEnd.top : nEnd.bottom;
      let cy;
      if (edge.cy != null) cy = edge.cy;
      else if (edge.tether) {
        const k = lanes[`t${row}`] = (lanes[`t${row}`] ?? 0) + 1;
        cy = row === 'top' ? ny - 16 - (k - 1) * 7 : ny + 16 + (k - 1) * 7;
      } else {
        const k = edge.lane ?? lanes[row]++;
        cy = row === 'top' ? gp.y + 34 + k * 18 : gp.y - 34 - k * 18;
      }
      let pts = [gp, { x: gp.x, y: cy }, { x: nx, y: cy }, { x: nx, y: ny }];
      // The chip sits on the wire just outside the group's port: what this group sends or gets.
      const mid = { x: gp.x, y: row === 'top' ? gp.y + 19 : gp.y - 19 };
      if (ea.kind === 'node') pts = pts.reverse();
      return { d: chamfer(pts, 12), pa: pts[0], pb: pts[pts.length - 1], last: pts.slice(-2), pts, mid };
    };
    const curvePort = (e, other) => {
      if (e.kind === 'node') {
        const dx = (other.x ?? 0) - e.x;
        const dy = (other.cy ?? other.top) - e.cy;
        const l = Math.hypot(dx, dy) || 1;
        return { x: e.x + (dx / l) * (e.r + 5), y: e.cy + (dy / l) * (e.r + 5) };
      }
      const r = e.rect;
      const cxg = r.x + r.w / 2;
      const cyg = r.y + r.h / 2;
      const dx = L.cx - cxg;
      const dy = L.cy - cyg;
      if (Math.abs(dy) * r.w > Math.abs(dx) * r.h) return { x: e.x, y: dy > 0 ? r.y + r.h : r.y };
      return { x: dx > 0 ? r.x + r.w : r.x, y: cyg };
    };

    const edges = [...(S.edges ?? [])];
    if (!S.noTethers)
      for (const g of S.groups ?? []) {
        if (g.kind === 'forming' || g.noTether) continue;
        if (edges.some((e) => e.to.startsWith(`${g.id}.`) || e.from.startsWith(`${g.id}.`))) continue;
        edges.unshift({ from: g.id, to: 'hive', tether: true });
      }
    // Several wires into one side of a node: spread 8 px apart, in the order of their groups' x.
    const arrivals = {};
    for (const e of edges) {
      if (e.tether || e.off != null) continue;
      const [n, gk] = ends[e.from]?.kind === 'node' ? [e.from, e.to] : [e.to, e.from];
      const g = ends[gk];
      if (ends[n]?.kind !== 'node' || !g || g.kind === 'node') continue;
      (arrivals[`${n}:${g.row}`] ??= []).push([e, g.x]);
    }
    for (const list of Object.values(arrivals)) {
      list.sort((a, b) => a[1] - b[1]);
      list.forEach(([e], i) => (e.off = (i - (list.length - 1) / 2) * 8));
    }
    for (const e of edges) {
      const r = route(e.from, e.to, e);
      if (e.tether) {
        wires.push(`<path class="wire tether" d="${r.d}"/>`);
        continue;
      }
      const tone = e.tone ?? 'muted';
      const cls = `wire ${tone}${e.old ? ' old' : ''}${e.dashed ? ' dashed' : ''}`;
      over.push(`<path class="wire-under" d="${r.d}"/>`, `<path class="${cls}" d="${r.d}" data-pulse="${e.old || e.still ? '' : tone}" data-at="${e.pulseAt ?? 0.62}"/>`);
      // Pads at both ends, an arrowhead at the receiver.
      const [p, q] = r.last;
      const ang = Math.atan2(q.y - p.y, q.x - p.x);
      const ah = (x, y) => {
        const s = 6;
        const a1 = ang + Math.PI * 0.82;
        const a2 = ang - Math.PI * 0.82;
        return `M${x},${y} L${x + s * Math.cos(a1)},${y + s * Math.sin(a1)} L${x + s * Math.cos(a2)},${y + s * Math.sin(a2)} Z`;
      };
      // A pad where the wire meets a group (its port); the receiver gets the arrowhead.
      const gp = ends[e.from]?.kind === 'station' ? r.pa : ends[e.to]?.kind === 'station' ? r.pb : null;
      if (gp && gp !== r.pb)
        over.push(`<circle class="pad" cx="${gp.x}" cy="${gp.y}" r="3.5" style="stroke:var(--${tone === 'muted' ? 'edge' : tone})${e.old ? ';opacity:.5' : ''}"/>`);
      over.push(
        `<path class="arrowhead" style="fill:var(--${tone === 'muted' ? 'edge' : tone})${e.old ? ';opacity:.5' : ''}" d="${ah(r.pb.x, r.pb.y)}"/>`,
      );
      if (e.label) chips.push({ e, d: r.d, tone, mid: r.mid });
    }
    stage.insertAdjacentHTML(
      'afterbegin',
      `<svg class="wires" aria-hidden="true">${wires.join('')}</svg>`,
    );
    stage.insertAdjacentHTML(
      'beforeend',
      `<svg class="wires" style="z-index:2" aria-hidden="true">${over.join('')}</svg>`,
    );
    // Pulses and chips need the paths' lengths.
    const svgs = stage.querySelectorAll('svg.wires');
    const top = svgs[svgs.length - 1];
    const measure = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    top.appendChild(measure);
    for (const path of top.querySelectorAll('path[data-pulse]')) {
      const tone = path.dataset.pulse;
      if (!tone) continue;
      const len = path.getTotalLength();
      const at = Number(path.dataset.at);
      const p = path.getPointAtLength(len * at);
      const live = document.body.classList.contains('live');
      const motion = live
        ? `<animateMotion dur="${Math.max(0.9, len / 260)}s" repeatCount="indefinite" path="${path.getAttribute('d')}"/>`
        : '';
      top.insertAdjacentHTML(
        'beforeend',
        live
          ? `<circle class="pulse ${tone}" r="4">${motion}</circle>`
          : `<circle class="pulse ${tone}" cx="${p.x}" cy="${p.y}" r="7" opacity="0.22"/><circle class="pulse ${tone}" cx="${p.x}" cy="${p.y}" r="4"/>`,
      );
    }
    for (const c of chips) {
      measure.setAttribute('d', c.d);
      const len = measure.getTotalLength();
      const p = c.e.at != null || !c.mid ? measure.getPointAtLength(len * (c.e.at ?? 0.5)) : c.mid;
      const x = p.x + (c.e.dx ?? 0);
      const y = p.y + (c.e.dy ?? 0);
      const icon = c.e.icon ?? TONE_ICON[c.tone] ?? 'dot';
      stage.insertAdjacentHTML(
        'beforeend',
        `<span class="edge-chip ${c.tone}${c.e.old ? ' old' : ''}" style="left:${x}px;top:${y}px;z-index:3">${svg(icon, 's14')}<span>${c.e.label}</span>${c.e.age ? `<span class="age">${c.e.age}</span>` : ''}</span>`,
      );
    }
    measure.remove();
    // Keep each chip inside the canvas.
    const sw = stage.clientWidth;
    for (const chip of stage.querySelectorAll('.edge-chip')) {
      const w = chip.offsetWidth;
      const x = parseFloat(chip.style.left);
      chip.style.left = `${Math.min(Math.max(x, w / 2 + 8), sw - w / 2 - 8)}px`;
    }
    return { ends, rect };
  }

  function hovercardHTML(h, at) {
    return `<div class="hovercard" style="left:${at.x}px;top:${at.y}px">
      <div class="h">${h.head}<span class="end">${h.end ?? ''}</span></div>
      ${h.sub ? `<div class="s">${h.sub}</div>` : ''}
      ${h.code ? `<div class="code">${h.code}</div>` : ''}
      ${h.keys ? `<div class="k">${h.keys}</div>` : ''}
    </div>`;
  }

  // ---------- The page ----------

  window.renderConstellation = function (S, opts = {}) {
    const narrow = innerWidth < 2000;
    S.narrow = narrow;
    const root = document.documentElement;
    root.dataset.theme = opts.theme ?? 'dark';
    document.body.classList.toggle('narrow', narrow);
    if (S.mode === 'normal') root.dataset.mode = 'normal';
    const showPanel = !narrow && !opts.noPanel;
    document.body.innerHTML = `<div class="app">${navHTML(S)}<main class="main">${headHTML(S)}<div class="body"><div class="canvas-card"><div class="stage"></div>${footHTML(S)}${narrow && opts.floatPanel ? panelHTML(S, true) : ''}</div>${showPanel ? panelHTML(S) : ''}</div></main>${statusHTML(S)}</div>`;
    const stage = document.querySelector('.stage');
    const b = stage.getBoundingClientRect();
    const L = (opts.layout === 'orbit' ? orbit : spine)(S, b.width, b.height);
    const out = draw(S, stage, L);
    if (S.hover) {
      const e = out.ends[S.hover.at];
      const x = e.x + (S.hover.dx ?? 24);
      const y = (e.cy ?? e.top) + (S.hover.dy ?? 26);
      stage.insertAdjacentHTML('beforeend', hovercardHTML(S.hover, { x, y }));
    }
    return { L, out };
  };
  window.Cons = { svg, status, mind, hexmark, P, chamfer };
})();
