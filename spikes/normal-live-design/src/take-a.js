// Take A · The spine: Hive's Live with normal mode's participants. Nucleus · You · Landing on one
// line, each workspace a group in a fixed slot above or below it (three a row), its loop Plan ·
// Work · Review · Merge as the stage track's hexagons, one line for who acts now. Wires run from a
// station's port to a participant.
(function () {
  const { svg, esc, clock, t, trace, chipHTML, footHTML } = window.LIVE;
  const HEX = '16,1.5 30,9.5 30,25.5 16,33.5 2,25.5 2,9.5';
  const RING = '16,-4 35,7 35,28 16,39 -3,28 -3,7';
  const ST_ICON = { plan: 'list-ordered', work: 'pencil', review: 'eye', merge: 'merge' };
  const ST_NAME = { plan: 'Plan', work: 'Work', review: 'Review', merge: 'Merge' };
  const STATIONS = ['plan', 'work', 'review', 'merge'];

  /** Each station's state and fact, from the workspace's. */
  function stations(w, now) {
    const s = w.state;
    const after = (list) => list.includes(s);
    const plan = !w.planFirst
      ? { c: 'skip', f: 'none' }
      : s === 'plan'
        ? { c: 'yours', f: `ready ${clock(w.age)}` }
        : s === 'turn' && w.prompts <= 1
          ? { c: 'now', f: 'writing it' }
          : { c: 'done', f: 'OK' };
    const work =
      s === 'turn' && !(w.planFirst && w.prompts <= 1)
        ? { c: 'now', f: `${w.turnCalls.length} calls` }
        : ['asked', 'permission'].includes(s)
          ? { c: 'yours', f: 'asks you' }
          : after(['report', 'approved', 'merging', 'landed'])
            ? { c: 'done', f: `${w.reports} report${w.reports === 1 ? '' : 's'}` }
            : { c: '', f: w.modelWords };
    const review =
      s === 'report'
        ? { c: 'yours', f: 'yours' }
        : after(['approved', 'merging', 'landed'])
          ? { c: 'done', f: 'approved' }
          : { c: '', f: 'later' };
    const merge =
      s === 'merging'
        ? { c: 'now', f: w.merge?.state === 'checking' ? `${(w.merge.step?.command ?? 'check').replace('pnpm ', '')} ${clock(now - t(w.merge.step?.since ?? w.merge.checkStarted))}` : w.word.toLowerCase() }
        : s === 'landed'
          ? { c: 'done', f: 'landed' }
          : { c: '', f: 'queue' };
    return { plan, work, review, merge };
  }

  function nowLine(w, D) {
    const now = D.now;
    if (w.state === 'turn') {
      const d = w.doing;
      return `<div class="now-line">${svg('spin', 's14 t-run')}<b>Agent</b><span class="ell">${d ? `${esc(d.tool)} ${esc(window.LIVE.callText(d))}` : 'thinking'}</span><span class="when">${d ? clock(now - t(d.at)) : ''}</span></div>`;
    }
    if (w.yours) {
      const what =
        w.state === 'plan' ? 'read its plan, then OK or say what to change' : w.state === 'report' ? 'review its commits' : w.state === 'asked' ? esc(w.what) : `allow ${esc(w.what)}`;
      return `<div class="now-line you">${svg('hand', 's14 t-you')}<b class="t-you">You</b><span class="ell">${what}</span><span class="when">${clock(w.age)}</span></div>`;
    }
    if (w.state === 'merging')
      return `<div class="now-line">${svg('spin', 's14 t-run')}<b>Merge queue</b><span class="ell">${w.merge?.state === 'checking' ? `<span class="mono">${esc(w.merge.step?.command)}</span> · step ${(w.merge.steps ?? []).findIndex((x) => x.command === w.merge.step?.command) + 1} of ${(w.merge.steps ?? []).length}` : `waits for ${esc(D.queue[0]?.branch)}`}</span><span class="when">${clock(now - t(w.merge?.checkStarted ?? w.since))}</span></div>`;
    return `<div class="now-line">${svg('circle-check', 's14 t-ok')}<b>Landed</b><span class="ell">in main</span><span class="when">${clock(w.age)}</span></div>`;
  }

  function groupHTML(w, g, D) {
    const st = stations(w, D.now);
    const track = STATIONS.map((n) => {
      const s = st[n];
      const ring = s.c === 'now' || s.c === 'yours' ? `<polygon class="ring" points="${RING}"/>` : '';
      return `<div class="station ${s.c}"><svg class="hex" viewBox="0 0 32 35">${ring}<polygon points="${HEX}"/><g transform="translate(9 10.5) scale(.58)"><g class="ic" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${window.ICONS[ST_ICON[n]]}</g></g></svg><div class="sn">${ST_NAME[n]}</div><div class="sf ell">${esc(s.f)}</div></div>`;
    }).join('');
    return `<div class="group ${w.yours ? 'you' : ''}" style="left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px">
      <span class="tab">${svg('branch', 's12')}<span class="ell">${esc(w.branch)}</span></span>
      <div class="row1"><span class="title ell">${esc(w.title)}</span><span class="status-label t-${w.tone}">${svg(w.icon, 's14')}${esc(w.word)}</span></div>
      <div class="meta ell">started ${window.LIVE.hhmm(w.created)} by ${w.by} · ${esc(w.modelWords)}</div>
      <div class="track">${track}</div>
      ${nowLine(w, D)}
    </div>`;
  }

  window.takeA = function (D, { W, H }) {
    const small = W < 1500;
    const spineY = Math.round(H * 0.5);
    const gw = Math.min(560, Math.floor((W - 48) / 3) - 16);
    const gh = small ? 214 : 222;
    const cols = [W / 6, W / 2, (5 * W) / 6];
    // Participants: Nucleus at the left, You in the middle, Landing at the right.
    const P = {
      nucleus: { x: W * 0.16, name: 'Nucleus', icon: 'nucleus' },
      you: { x: W * 0.5, name: 'You', icon: 'user', big: true },
      queue: { x: W * 0.74, name: 'Merge queue', icon: 'merge' },
      main: { x: W * 0.88, name: 'main', icon: 'branch' },
    };
    if (D.resolved) P.merger = { x: W * 0.6, name: "Merger's agent", icon: 'sparkles' };
    const nu = D.nucleus;
    P.nucleus.line = nu.state === 'turn' ? (nu.doing ? `${nu.doing.tool} · ${clock(D.now - t(nu.doing.at))}` : 'in a turn') : 'waits for you';
    P.nucleus.acting = nu.state === 'turn';
    const yours = D.items.filter((w) => w.yours).length + nu.pending.length;
    P.you.line = yours ? `${yours} wait for you` : 'nothing waits';
    P.you.waits = yours > 0;
    P.queue.line = !D.queueKnown ? 'not kept for this day' : D.queue.length ? `${D.queue.length} merging` : 'empty';
    P.queue.acting = D.queue.length > 0;
    P.main.line = D.queueKnown ? `${D.landedCount} landed today` : 'merges not kept';
    if (P.merger) P.merger.line = `resolved ${D.resolved.conflicts?.[0] ?? 'a conflict'}`;

    // Slots: three above the spine, three below, in the order the workspaces started.
    const shown = D.items.filter((w) => w.state !== 'landed').sort((a, b) => t(a.created) - t(b.created));
    const groups = shown.slice(0, 6).map((w, i) => {
      const row = i < 3 ? 0 : 1;
      const cx = cols[i % 3];
      const y = row === 0 ? spineY - 120 - gh : spineY + 128;
      return { ws: w, row, x: Math.round(cx - gw / 2), y: Math.round(y), w: gw, h: gh };
    });

    let html = '';

    // Wires.
    let paths = `<line class="bus" x1="${P.nucleus.x}" y1="${spineY}" x2="${P.main.x}" y2="${spineY}" style="stroke:var(--line-2);stroke-width:1.5"/>`;
    const chips = [];
    const lanes = { 0: 0, 1: 0 };
    const portX = (g, station) => {
      const i = STATIONS.indexOf(station ?? 'work');
      return g.x + 16 + ((g.w - 32) / 4) * (i + 0.5);
    };
    const discR = (k) => (P[k].big ? 28 : 20);
    for (const wire of D.wires) {
      const g = groups.find((x) => x.ws.branch === wire.from || x.ws.branch === wire.to);
      const fromGroup = g && g.ws.branch === wire.from;
      if (g) {
        const k = fromGroup ? wire.to : wire.from;
        const p = P[k];
        if (!p) continue;
        const lane = lanes[g.row]++;
        const px = portX(g, wire.station);
        const gy = g.row === 0 ? g.y + g.h : g.y;
        const dir = g.row === 0 ? 1 : -1;
        const chan = spineY - dir * (64 + lane * 8);
        const arrive = p.x + (px < p.x ? -1 : 1) * Math.min(Math.abs(px - p.x), 10 + lane * 6) * (Math.abs(px - p.x) < 4 ? 0 : 1);
        const py = spineY - dir * discR(k);
        const pts = [[px, gy], [px, chan], [arrive, chan], [arrive, py]];
        paths += trace(fromGroup ? pts : pts.slice().reverse(), wire.tone, { old: wire.old });
        chips.push(chipHTML(px, gy + dir * 22, wire, D.now));
      } else if (P[wire.from] && P[wire.to]) {
        const a = P[wire.from];
        const b = P[wire.to];
        const off = wire.from === 'queue' && wire.to === 'main' ? 0 : -1;
        if (off === 0) {
          const pts = [[a.x + discR(wire.from), spineY], [b.x - discR(wire.to), spineY]];
          paths += trace(pts, wire.tone, { old: wire.old });
          chips.push(chipHTML((a.x + b.x) / 2, spineY - 18, wire, D.now));
        } else {
          // Between participants of the spine: an arc over it.
          const y = spineY - 46;
          const pts = [[a.x, spineY - discR(wire.from)], [a.x, y], [b.x, y], [b.x, spineY - discR(wire.to)]];
          paths += trace(pts, wire.tone, { old: wire.old });
          chips.push(chipHTML((a.x + b.x) / 2, y, wire, D.now));
        }
      }
    }
    if (D.resolved && P.merger) {
      const a = P.queue;
      const b = P.merger;
      const y = spineY + 104;
      paths += trace([[a.x + 12, spineY + 70], [a.x + 12, y], [b.x, y], [b.x, spineY + 70]], 'ok', { old: true });
      chips.push(chipHTML((a.x + b.x) / 2, y, { tone: 'ok', old: true, words: `conflict resolved in ${(D.resolved.resolution.ms / 1000).toFixed(1)} s`, at: D.resolved.checkStarted ?? D.resolved.queued }, D.now));
    }
    html += `<svg class="wires" viewBox="0 0 ${W} ${H}">${paths}</svg>`;

    // Participants.
    for (const [k, p] of Object.entries(P)) {
      const cls = ['part', p.big ? 'big' : '', k === 'you' ? 'you' : '', p.waits ? 'waits' : '', p.acting ? 'acting' : ''].join(' ');
      const r = p.big ? 28 : 20;
      html += `<div class="${cls}" style="left:${p.x}px;top:${spineY - r}px"><span class="disc">${svg(p.icon, p.big ? '' : 's18')}</span><span class="name">${p.name}</span><span class="line">${esc(p.line)}</span></div>`;
    }
    html += groups.map((g) => groupHTML(g.ws, g, D)).join('');
    html += chips.join('');
    if (!groups.length) html += `<div class="shelf" style="left:${W / 2 - 160}px;top:${spineY - 200}px">No workspace open: <span class="button secondary">New workspace</span></div>`;
    html += footHTML(`<span><kbd>j</kbd><kbd>k</kbd>a workspace</span><span><kbd>↵</kbd>its terminal</span><span><kbd>y</kbd>what waits for you</span>`);
    return html;
  };
})();
