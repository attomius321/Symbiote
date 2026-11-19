// Take B · Turns: the agents' turns side by side. Nucleus · You · Landing on a band at the top;
// under it, each open workspace a lane: what started its turn and who said it, its last 15
// minutes as a ribbon of the kinds of work (the Activity tab's colours), its calls newest first,
// the one running now. A lane that waits for you shows what it waits for instead. Wires run from
// a lane's head up to the participant it talks to.
(function () {
  const { svg, esc, clock, t, trace, chipHTML, footHTML, callText, KIND_WORD } = window.LIVE;
  const WINDOW = 15 * 60_000;
  const phase = (k) => `var(--phase-${k in KIND_WORD ? k : 'other'})`;

  function said(w, D) {
    const now = D.now;
    if (w.yours) {
      const head =
        w.state === 'plan'
          ? 'Its plan, for your OK'
          : w.state === 'report'
            ? 'Its report: review its commits'
            : w.state === 'asked'
              ? 'It asks you'
              : 'It asks to run';
      const body = w.state === 'asked' || w.state === 'permission' ? esc(w.what) : esc(w.plain);
      const act =
        w.state === 'plan'
          ? `<span class="button primary">${svg('check', 's14')} OK</span><span class="button secondary">Answer</span>`
          : w.state === 'report'
            ? `<span class="button primary">${svg('eye', 's14')} Review</span>`
            : `<span class="button secondary">Open its terminal</span>`;
      return `<div class="said you"><div class="who">${svg('hand', 's14 t-you')}<b class="t-you">${head}</b><span>· ${clock(w.age)}</span></div><div class="q">${body}</div><div class="act">${act}</div></div>`;
    }
    const p = w.prompt;
    if (!p) return '';
    const who =
      p.by === 'start'
        ? `Brief · started by ${w.by === 'Nucleus' ? 'Nucleus' : 'you'}`
        : p.by === 'task'
          ? 'A background task ended'
          : p.by === 'nucleus'
            ? 'Nucleus said'
            : p.by === 'merger'
              ? 'The merge queue said'
              : 'You said';
    const summary = /<summary>([\s\S]*?)<\/summary>/.exec(p.text)?.[1];
    const text = p.by === 'start' ? esc(w.title) : p.by === 'task' ? esc(summary ?? 'its output is in the terminal') : esc(p.text);
    const icon = p.by === 'nucleus' || (p.by === 'start' && w.by === 'Nucleus') ? 'nucleus' : p.by === 'task' ? 'terminal' : 'user';
    return `<div class="said"><div class="who">${svg(icon, 's14')}<b>${who}</b><span>· ${clock(now - t(p.at))}</span></div><div class="q">${text}</div></div>`;
  }

  function ribbon(w, D) {
    const now = D.now;
    const from = now - WINDOW;
    const calls = (w.calls ?? [])
      .filter((c) => t(c.at) >= from)
      .map((c, i, a) => ({ ...c, running: w.state === 'turn' && i === a.length - 1 && c.running }));
    const bars = calls
      .map((c, i) => {
        const a = (t(c.at) - from) / WINDOW;
        const next = calls[i + 1];
        const end = c.running ? now : Math.min(now, next ? t(next.at) : t(c.at) + (c.ms ?? 4000));
        const b = Math.max((end - t(c.at)) / WINDOW, 0.004);
        return `<i style="left:${(a * 100).toFixed(2)}%;width:${(b * 100).toFixed(2)}%;background:${phase(c.kind)}"></i>`;
      })
      .join('');
    return `<div class="ribbon"><div class="bar">${bars}</div><div class="axis"><span>−15 min</span><span>−10</span><span>−5</span><span>now</span></div></div>`;
  }

  function trail(w, D, rows) {
    const now = D.now;
    const all = w.calls ?? [];
    // Only the newest call of a turn under way runs; one with no recorded end before is over.
    const calls = all.slice(-rows).reverse().map((c) => ({ ...c, running: w.state === 'turn' && c === all.at(-1) && c.running }));
    return `<div class="trail">${calls
      .map(
        (c) =>
          `<div class="call ${c.running ? 'running' : ''}"><span class="k" style="background:${phase(c.kind)}"></span><span class="tool ell">${esc(c.tool)}</span><span class="ell">${esc(callText(c))}</span><span class="when">${c.running ? `${svg('spin', 's12 t-run')} ${clock(now - t(c.at))}` : c.ms != null ? clock(c.ms) : ''}</span></div>`,
      )
      .join('')}</div>`;
  }

  function foot(w, D) {
    const calls = w.turnCalls;
    const kinds = {};
    for (const c of (w.calls ?? []).filter((c) => t(c.at) >= D.now - WINDOW)) kinds[c.kind] = (kinds[c.kind] ?? 0) + 1;
    const top = Object.entries(kinds)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k, n]) => `<span class="legend"><span class="swatch" style="background:${phase(k)}"></span>${KIND_WORD[k] ?? k} ${n}</span>`)
      .join('');
    const turn = w.state === 'turn' ? `turn ${clock(w.age)} · ${calls.length} calls` : `${w.prompts} prompt${w.prompts === 1 ? '' : 's'} · ${w.reports} report${w.reports === 1 ? '' : 's'}`;
    return `<div class="lane-foot"><span>${turn}</span>${top}</div>`;
  }

  function mergeSteps(w, D) {
    const m = w.merge;
    if (!m) return '';
    let at = t(m.checkStarted ?? m.queued);
    const rows = (m.steps ?? []).map((s) => {
      const start = at;
      at += s.ms;
      const state = m.state !== 'checking' ? 'todo' : D.now >= at ? 'done' : D.now >= start ? 'now' : 'todo';
      const icon = state === 'done' ? svg('circle-check', 's14 t-ok') : state === 'now' ? svg('spin', 's14 t-run') : svg('dot', 's14 t-faint');
      const when = state === 'done' ? clock(s.ms) : state === 'now' ? clock(D.now - start) : '';
      return `<div class="st ${state}">${icon}<span class="mono ell">${esc(s.command)}</span><span class="when">${when}</span></div>`;
    });
    const head =
      m.state === 'checking'
        ? `The merge check, in a worktree of main · ${clock(D.now - t(m.checkStarted))}`
        : `Queued ${w.place + 1}${['st', 'nd', 'rd'][w.place] ?? 'th'}: waits for ${esc(D.queue[0]?.branch)}`;
    return `<div class="said"><div class="who">${svg('merge', 's14')}<b>${head}</b></div></div><div class="steps">${rows.join('')}</div>`;
  }

  function laneHTML(w, box, D) {
    const rowsFit = Math.max(0, Math.floor((box.h - (w.yours ? 330 : 236)) / 26));
    const body =
      w.state === 'merging'
        ? `${mergeSteps(w, D)}<div class="ribbon" style="margin-top:16px;color:var(--muted);font-size:var(--size-caption)">Its last turn</div>${ribbon(w, D)}${trail(w, D, Math.max(0, rowsFit - 7))}`
        : `${said(w, D)}${ribbon(w, D)}${trail(w, D, rowsFit)}`;
    return `<div class="lane ${w.yours ? 'you' : ''} ${w.state === 'merging' ? 'merging' : ''} ${box.h < 420 ? 'short' : ''}" style="left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px">
      <div class="lane-head">
        <div class="row1">${svg(window.LIVE.KIND_ICON[w.kind] ?? 'branch', 's14 t-muted')}<span class="title ell">${esc(w.title)}</span><span class="status-label t-${w.tone}">${svg(w.icon, 's14')}${esc(w.word)}</span></div>
        <div class="sub"><span class="mono ell">${esc(w.branch)}</span><span>·</span><span style="white-space:nowrap">${esc(w.modelWords)}</span></div>
      </div>
      ${body}
      ${foot(w, D)}
    </div>`;
  }

  window.takeB = function (D, { W, H }) {
    const small = W < 1500;
    const bandH = 112;
    const discY = 44;
    // The band: Nucleus at the left, You in the middle, Landing at the right.
    const P = {
      nucleus: { x: small ? 40 : W * 0.12, name: 'Nucleus', icon: 'nucleus' },
      you: { x: W * (small ? 0.4 : 0.5), name: 'You', icon: 'user' },
      queue: { x: W * (small ? 0.64 : 0.76), name: 'Merge queue', icon: 'merge' },
      main: { x: W * (small ? 0.86 : 0.9), name: 'main', icon: 'branch' },
    };
    const nu = D.nucleus;
    P.nucleus.line = nu.state === 'turn' ? (nu.doing ? `${nu.doing.tool} · ${clock(D.now - t(nu.doing.at))}` : 'in a turn') : 'waits for you';
    P.nucleus.acting = nu.state === 'turn';
    const yours = D.items.filter((w) => w.yours).length + nu.pending.length;
    P.you.line = yours ? `${yours} wait for you` : 'nothing waits';
    P.you.waits = yours > 0;
    P.queue.line = !D.queueKnown ? 'not kept for this day' : D.queue.length ? `${D.queue.length} merging` : 'empty';
    P.queue.acting = D.queue.length > 0;
    P.main.line = D.queueKnown ? `${D.landedCount} landed today` : 'merges not kept';

    // Lanes: the workspaces not landed, in the order they started; as many columns as fit.
    const shown = D.items.filter((w) => w.state !== 'landed').sort((a, b) => t(a.created) - t(b.created));
    const gap = 12;
    const top = bandH + 52;
    const bottom = H - 44;
    const cols = Math.max(1, Math.min(shown.length, Math.floor((W - 24 + gap) / (small ? 320 : 380))));
    const rows = Math.max(1, Math.ceil(shown.length / cols));
    const lw = Math.floor((W - 24 - (cols - 1) * gap) / cols);
    const lh = Math.floor((bottom - top - (rows - 1) * (gap + 40)) / rows);
    const lanes = shown.map((w, i) => ({
      w,
      row: Math.floor(i / cols),
      x: 12 + (i % cols) * (lw + gap),
      y: top + Math.floor(i / cols) * (lh + gap + 40),
      w_: lw,
      h: lh,
    }));

    let paths = '';
    const chips = [];
    let lane = 0;
    for (const wire of D.wires) {
      const L = lanes.find((x) => x.w.branch === wire.from || x.w.branch === wire.to);
      if (L) {
        const fromLane = L.w.branch === wire.from;
        const k = fromLane ? wire.to : wire.from;
        const p = P[k];
        if (!p) continue;
        const n = lane++;
        const px = L.x + L.w_ / 2 + (wire.tone === 'you' && !fromLane ? -40 : 0);
        const chan = bandH + 14 + (n % 4) * 7;
        const pts =
          L.row === 0
            ? [[px, L.y], [px, chan], [p.x + (px < p.x ? -12 : 12) * (n % 3), chan], [p.x + (px < p.x ? -12 : 12) * (n % 3), discY + 21]]
            : [[L.x + 20, L.y], [L.x + 20, L.y - 20], [L.x - gap / 2, L.y - 20], [L.x - gap / 2, chan], [p.x + (L.x < p.x ? -12 : 12) * (n % 3), chan], [p.x + (L.x < p.x ? -12 : 12) * (n % 3), discY + 21]];
        paths += trace(fromLane ? pts : pts.slice().reverse(), wire.tone, { old: wire.old });
        chips.push(L.row === 0 ? chipHTML(px, L.y - 18, wire, D.now) : chipHTML(L.x + 20 + 70, L.y - 20, wire, D.now));
      } else if (P[wire.from] && P[wire.to]) {
        const a = P[wire.from];
        const b = P[wire.to];
        // The queue's landing in main is the queue's line ("1 merging", "2 landed today").
        if (wire.from === 'queue' && wire.to === 'main') continue;
        {
          const y = bandH - 14;
          paths += trace([[a.x, discY + 21], [a.x + 20, y], [b.x - 20, y], [b.x, discY + 21]], wire.tone, { old: wire.old });
          chips.push(chipHTML((a.x + b.x) / 2, y, wire, D.now));
        }
      }
    }

    let html = `<div class="topband" style="height:${bandH}px"></div><svg class="wires" viewBox="0 0 ${W} ${H}">${paths}</svg>`;
    for (const [k, p] of Object.entries(P)) {
      const cls = ['part', k === 'you' ? 'you' : '', p.waits ? 'waits' : '', p.acting ? 'acting' : ''].join(' ');
      html += `<div class="${cls}" style="left:${p.x}px;top:${discY - 20}px;flex-direction:row;transform:translateX(-20px);gap:10px;text-align:left"><span class="disc">${svg(p.icon, 's18')}</span><span style="display:flex;flex-direction:column"><span class="name" style="margin:0">${p.name}</span><span class="line">${esc(p.line)}</span></span></div>`;
    }
    html += lanes.map((L) => laneHTML(L.w, { x: L.x, y: L.y, w: L.w_, h: L.h }, D)).join('');
    html += chips.join('');
    if (!lanes.length) html += `<div class="shelf" style="left:${W / 2 - 160}px;top:${top + 80}px">No agent at work: <span class="button secondary">New workspace</span></div>`;
    const legend = ['explore', 'implement', 'test', 'docs', 'git', 'visual']
      .map((k) => `<span class="legend"><span class="swatch" style="background:${phase(k)}"></span>${KIND_WORD[k]}</span>`)
      .join('');
    html += footHTML(`${small ? '' : legend}<span><kbd>↵</kbd>its terminal</span><span><kbd>y</kbd>what waits for you</span>`);
    return html;
  };
})();
