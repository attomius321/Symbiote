// Take C · The hour: who talked to whom over the last 60 minutes, now at the right edge. Nucleus
// on the first row, then each workspace, the merge queue last. A row's bars are its states (the
// agent's turn amber with a tick for each call in its kind of work's colour, waiting for you
// violet, merging striped amber, approved and landed thin lines); its marks are the messages (your
// prompts, Nucleus's starts, your Approve, a landing), joined to the row they reached by a wire.
(function () {
  const { svg, esc, clock, t, hhmm, footHTML, KIND_WORD } = window.LIVE;
  const HOUR = 60 * 60_000;
  const phase = (k) => `var(--phase-${k in KIND_WORD ? k : 'other'})`;
  const CLS = { turn: 'turn', plan: 'wait', asked: 'wait', permission: 'wait', report: 'wait', merging: 'merge', approved: 'approved', landed: 'landed' };

  window.takeC = function (D, { W, H }) {
    const small = W < 1500;
    const now = D.now;
    const from = now - HOUR;
    const labelW = small ? 220 : 320;
    const nowW = small ? 150 : 270;
    const x0 = labelW + 8;
    const x1 = W - nowW - 16;
    const X = (iso) => x0 + ((t(iso) - from) / HOUR) * (x1 - x0);
    const top = 48;
    const rowsShown = D.items.filter((w) => w.segments?.some((s) => s.state !== 'none' && s.state !== 'idle'));
    rowsShown.sort((a, b) => t(a.created) - t(b.created));
    const rowH = Math.min(small ? 78 : 96, Math.floor((H - top - 60) / (rowsShown.length + 2)));
    const rowY = (i) => top + i * rowH + rowH / 2;

    let html = '';
    // The axis: every ten minutes, and now.
    for (let m = 60; m >= 0; m -= 10) {
      const x = x0 + ((HOUR - m * 60_000) / HOUR) * (x1 - x0);
      html += `<div class="gridline" style="left:${x}px;top:${top - 8}px;height:${H - top - 40}px"></div>`;
      html += `<div class="axis-t" style="left:${x}px;top:${top - 32}px">${m ? `−${m} min` : hhmm(D.M.at)}</div>`;
    }

    const wires = [];
    const marks = [];
    // Row 0: Nucleus. Its turns run from your message to its report.
    const nuY = rowY(0);
    html += `<div class="hrow" style="top:${nuY - rowH / 2}px;height:${rowH}px"><div class="label">${'<div class="t" style="display:flex;gap:8px;align-items:center">' + svg('nucleus', 's14 t-muted') + 'Nucleus</div>'}<div class="b">your conversation</div></div></div>`;
    const hour = D.M.nucleus.hour ?? [];
    for (let i = 0; i < hour.length; i++) {
      const h = hour[i];
      if (h.kind !== 'prompt') continue;
      const end = hour.slice(i + 1).find((x) => x.kind === 'report');
      const a = Math.max(X(h.at), x0);
      const b = end ? X(end.at) : x1;
      html += `<div class="hseg turn" style="left:${a}px;width:${Math.max(3, b - a)}px;top:${nuY - 11}px"></div>`;
      if (!h.text.startsWith('<')) marks.push({ x: X(h.at), y: nuY - 18, cls: 'you', icon: 'user', small: true });
    }
    for (const c of D.nucleus.calls) html += `<div class="tick" style="left:${X(c.at)}px;top:${nuY - 6}px;background:${phase(c.kind)}"></div>`;

    // The workspaces.
    rowsShown.forEach((w, i) => {
      const y = rowY(i + 1);
      html += `<div class="hrow sep" style="top:${y - rowH / 2}px;height:${rowH}px"><div class="label" style="width:${labelW - 16}px"><div class="t">${esc(w.title)}</div><div class="b">${esc(w.branch)}</div></div></div>`;
      for (const s of w.segments) {
        const cls = CLS[s.state];
        if (!cls) continue;
        const a = X(s.from);
        const b = Math.max(a + 3, X(s.to) + (x1 - x0) / 120);
        const thin = cls === 'landed' || cls === 'approved';
        html += `<div class="hseg ${cls}" style="left:${a}px;width:${Math.min(b, x1) - a}px;top:${thin ? y - 2 : y - 11}px"></div>`;
      }
      for (const c of w.calls ?? []) if (t(c.at) >= from) html += `<div class="tick" style="left:${X(c.at)}px;top:${y - 6}px;background:${phase(c.kind)}"></div>`;
      for (const m of w.marks ?? []) {
        if (t(m.at) < from) continue;
        if (m.kind === 'prompt' && m.by === 'you') marks.push({ x: X(m.at), y: y - 20, cls: 'you', icon: 'user' });
        if (m.kind === 'prompt' && m.by === 'start') {
          if (w.by === 'Nucleus') wires.push({ x: X(m.at), y1: nuY + 11, y2: y - 11, tone: 'run' });
          marks.push({ x: X(m.at), y: y - 20, cls: w.by === 'Nucleus' ? 'run' : 'you', icon: w.by === 'Nucleus' ? 'nucleus' : 'user' });
        }
        if (m.kind === 'verdict') marks.push({ x: X(m.at), y: y - 20, cls: 'you', icon: 'check' });
      }
      // Now: its state in words at the right edge.
      html += `<div class="nowlabel" style="left:${x1 + 14}px;top:${y - 11}px;width:${nowW}px"><span class="status-label t-${w.tone}">${svg(w.icon, 's14')}<span class="ell">${esc(w.word)}</span></span><span class="muted num">${clock(w.age)}</span></div>`;
    });

    // The merge queue, last: a merge from queued to landed; the Approve that queued it.
    const qY = rowY(rowsShown.length + 1);
    html += `<div class="hrow sep" style="top:${qY - rowH / 2}px;height:${rowH}px"><div class="label"><div class="t" style="display:flex;gap:8px;align-items:center">${svg('merge', 's14 t-muted')}Merge queue</div><div class="b">into main</div></div></div>`;
    D.M.merges.forEach((m, k) => {
      if (t(m.ended) < from) return;
      const lane = k % 2 ? 7 : -7;
      const a = Math.max(x0, X(m.queued));
      const c = m.checkStarted ? X(m.checkStarted) : a;
      const b = Math.min(x1, X(m.ended < D.M.at ? m.ended : D.M.at));
      if (c > a) html += `<div class="hseg approved" style="left:${a}px;width:${c - a}px;top:${qY + lane - 2}px;background:color-mix(in srgb, var(--run) 45%, transparent)"></div>`;
      html += `<div class="hseg merge" style="left:${c}px;width:${Math.max(3, b - c)}px;top:${qY + lane - 7}px;height:14px"></div>`;
      if (m.state === 'landed' && t(m.ended) <= now) marks.push({ x: X(m.ended), y: qY + lane, cls: 'ok', icon: 'check' });
      const row = rowsShown.findIndex((w) => w.branch === m.branch);
      if (row >= 0 && t(m.queued) >= from) wires.push({ x: X(m.queued), y1: rowY(row + 1) + 11, y2: qY + lane - 7, tone: 'you' });
    });
    html += `<div class="nowlabel" style="left:${x1 + 14}px;top:${qY - 11}px"><span class="muted">${!D.queueKnown ? 'not kept for this day' : `${D.queue.length ? `${D.queue.length} merging` : 'empty'} · ${D.landedCount} landed today`}</span></div>`;

    // Wires: straight down at the moment a message passed between rows.
    let svgs = '';
    for (const w of wires)
      svgs += `<line x1="${w.x}" y1="${w.y1}" x2="${w.x}" y2="${w.y2}" style="stroke:var(--${w.tone});stroke-width:1.5;stroke-dasharray:3 3"/><polygon points="${w.x},${w.y2} ${w.x - 4},${w.y2 - 7} ${w.x + 4},${w.y2 - 7}" style="fill:var(--${w.tone})"/>`;
    html += `<svg class="wires" viewBox="0 0 ${W} ${H}">${svgs}</svg>`;
    html += marks.map((m) => `<span class="hmark ${m.cls}" style="left:${m.x}px;top:${m.y}px">${svg(m.icon, 's12')}</span>`).join('');
    html += `<div class="nowline" style="left:${x1}px;top:${top - 8}px;height:${H - top - 40}px"></div>`;
    const legend = `<span class="legend"><span class="swatch" style="background:color-mix(in srgb, var(--run) 30%, var(--panel));box-shadow:inset 0 0 0 1px var(--run)"></span>a turn</span><span class="legend"><span class="swatch" style="background:color-mix(in srgb, var(--you) 26%, var(--panel));box-shadow:inset 0 0 0 1px var(--you)"></span>waits for you</span><span class="legend">${svg('user', 's14 t-you')}you said, approved</span>`;
    html += footHTML(`${small ? '' : legend}<span><kbd>←</kbd><kbd>→</kbd>earlier, later</span>`);
    return html;
  };
})();
