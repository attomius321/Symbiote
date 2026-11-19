// Live in normal mode: what the three takes share. `modelOf` turns a real moment (moments.js, by
// measure.mjs) into what a take draws: each workspace's state in words and its tone, Nucleus's,
// the merge queue's, and the wires that hold or were just sent. `renderPage` draws the app's shell
// round a take's canvas. Static HTML and SVG: no behaviour but what a proof needs.
(function () {
  const I = window.ICONS;
  const svg = (name, cls = '') =>
    `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[name] ?? ''}</svg>`;
  const t = (iso) => Date.parse(iso);
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /** A duration as the app writes one: 0:27, 4:12, 1 h 05. */
  function clock(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s >= 3600) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  const hhmm = (iso) => new Date(iso).toISOString().slice(11, 16);

  const STATE = {
    turn: { tone: 'run', word: 'Working', icon: 'spin' },
    plan: { tone: 'you', word: 'Plan ready', icon: 'bell' },
    asked: { tone: 'you', word: 'Asked a question', icon: 'question' },
    permission: { tone: 'you', word: 'Asks to run a command', icon: 'hand' },
    report: { tone: 'you', word: 'To review', icon: 'eye' },
    approved: { tone: 'ok', word: 'Approved', icon: 'circle-check' },
    merging: { tone: 'run', word: 'Merging', icon: 'merge' },
    landed: { tone: 'ok', word: 'Landed', icon: 'circle-check' },
    idle: { tone: 'muted', word: 'Idle', icon: 'circle-pause' },
  };
  const YOURS = new Set(['plan', 'asked', 'permission', 'report']);
  const KIND_ICON = { feature: 'feature', fix: 'fix', spike: 'spike', refactor: 'refactor', chore: 'chore' };
  const MODEL = { opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', fable: 'Fable' };
  const EFFORT = { xhigh: 'xHigh', high: 'High', medium: 'Medium', low: 'Low', max: 'Max' };
  const KIND_WORD = {
    explore: 'Explore',
    implement: 'Implement',
    docs: 'Docs',
    test: 'Test',
    visual: 'Visual',
    git: 'Git',
    web: 'Web',
    symbiote: 'Symbiote',
    other: 'Other',
  };

  /** A report's or a plan's first words, its Markdown dropped. */
  const plain = (text) =>
    String(text ?? '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_`#>]/g, '')
      .replace(/\[(.*?)\]\(.*?\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();

  function modelOf(M) {
    const now = t(M.at);
    const queue = M.merges.filter((m) => t(m.queued) <= now && t(m.ended) > now);
    const landedToday = M.merges.filter((m) => m.state === 'landed' && t(m.ended) <= now);
    // Landed since the day's start (UTC), from the whole queue file, not only the hour.
    const landedCount = M.landedToday ?? landedToday.length;
    const items = M.workspaces.map((w) => {
      const state = w.state.startsWith('verdict:') ? 'approved' : w.state;
      const S = STATE[state] ?? STATE.idle;
      const q = queue.find((m) => m.branch === w.branch);
      const place = q ? queue.indexOf(q) : -1;
      let word = S.word;
      if (state === 'merging' && q?.state === 'queued') word = place === 1 ? 'Queued 2nd' : 'Queued';
      if (state === 'permission' && w.what) word = `Asks to run ${w.what.split(':')[0]}`;
      const calls = w.calls ?? [];
      const turnCalls = state === 'turn' ? calls.filter((c) => t(c.at) >= t(w.since)) : calls;
      const doing = state === 'turn' ? calls.at(-1) : undefined;
      return {
        ...w,
        state,
        tone: S.tone,
        icon: S.icon,
        word,
        yours: YOURS.has(state),
        by: w.via === 'nucleus' ? 'Nucleus' : 'you',
        age: now - t(w.since),
        modelWords: [MODEL[w.model] ?? (w.model ? w.model : 'default'), EFFORT[w.effort]].filter(Boolean).join(' · '),
        merge: q,
        place,
        doing,
        turnCalls,
        plain: plain(w.text),
      };
    });
    // Nucleus: in a turn or waiting; its starts confirmed in the last ten minutes; a Confirm pending.
    const nu = M.nucleus;
    const confirms = nu.confirms ?? [];
    const starts = confirms
      .filter((c) => c.tool === 'start_workspace' && c.answer === 'confirmed' && now - t(c.at) < 10 * 60_000)
      .map((c) => ({ at: c.at, branch: /^Start (\S+),/.exec(c.words)?.[1] }));
    const asked = confirms.filter((c) => c.stage === 'asked');
    const pending = asked.filter(
      (a) => !confirms.some((c) => c.stage === 'ended' && c.words === a.words && t(c.at) >= t(a.at)),
    );
    const yourPrompts = (nu.hour ?? []).filter((h) => h.kind === 'prompt' && !h.text.startsWith('<'));
    const lastPrompt = yourPrompts.at(-1);
    const lastReport = (nu.hour ?? []).filter((h) => h.kind === 'report').at(-1);
    const nucleus = {
      state: nu.state,
      starts,
      pending,
      lastPrompt,
      lastReport,
      calls: nu.calls ?? [],
      doing: nu.state === 'turn' ? (nu.calls ?? []).at(-1) : undefined,
    };

    // The wires: a relation that holds (waits for you, queued, merging) or a message of the last
    // two minutes (a start, your message, a landing), bright for 30 s then faded.
    const wires = [];
    const fresh = (at) => now - t(at) < 120_000;
    const old = (at) => now - t(at) > 30_000;
    for (const w of items) {
      if (w.yours)
        wires.push({ from: w.branch, to: 'you', tone: 'you', holds: true, words: w.word.toLowerCase(), at: w.since, station: w.state === 'report' ? 'review' : w.state === 'plan' ? 'plan' : 'work' });
      if (w.state === 'merging')
        wires.push({ from: w.branch, to: 'queue', tone: 'run', holds: true, words: w.merge?.state === 'checking' ? (w.merge.step?.command ?? 'checking') : `queued ${w.place + 1}${['st', 'nd', 'rd'][w.place] ?? 'th'}`, at: w.merge?.state === 'checking' ? (w.merge.step ? w.merge.checkStarted : w.since) : w.since, station: 'merge' });
      const youSaid = (w.marks ?? []).filter((m) => m.kind === 'prompt' && m.by === 'you' && fresh(m.at)).at(-1);
      if (youSaid && w.state === 'turn')
        wires.push({ from: 'you', to: w.branch, tone: 'you', words: w.prompts === 2 && w.planFirst ? 'your OK' : 'your message', at: youSaid.at, old: old(youSaid.at), station: 'work' });
    }
    for (const s of starts) {
      const w = items.find((x) => x.branch === s.branch);
      if (w && now - t(w.created) < 120_000)
        wires.push({ from: 'nucleus', to: w.branch, tone: 'run', words: 'started it', at: w.created, old: old(w.created), station: w.planFirst ? 'plan' : 'work' });
    }
    for (const p of pending) wires.push({ from: 'nucleus', to: 'you', tone: 'you', holds: true, words: 'confirm a start', at: p.at });
    if (lastPrompt && fresh(lastPrompt.at) && nu.state === 'turn')
      wires.push({ from: 'you', to: 'nucleus', tone: 'you', words: 'your message', at: lastPrompt.at, old: old(lastPrompt.at) });
    const lastLanded = landedToday.at(-1);
    if (lastLanded && now - t(lastLanded.ended) < 10 * 60_000)
      wires.push({ from: 'queue', to: 'main', tone: 'ok', words: 'landed', at: lastLanded.ended, old: true });
    if (queue.length) wires.push({ from: 'queue', to: 'main', tone: 'run', holds: true, words: 'merging', at: queue[0].checkStarted ?? queue[0].queued });
    const resolved = M.merges.find((m) => m.resolution && t(m.queued) <= now && now - t(m.queued) < 10 * 60_000);
    const queueKnown = !!M.mergesKeptFrom && now >= t(M.mergesKeptFrom);
    return { M, now, items, nucleus, queue, landedToday, landedCount, wires, resolved, queueKnown };
  }

  // ---------- The shell ----------

  function navHTML(D) {
    const nav = [
      ['overview', 'Overview'],
      ['orbit', 'Live'],
      ['nucleus', 'Nucleus'],
      ['git', 'Git'],
      ['skills', 'Skills'],
      ['monitor', 'Monitor'],
      ['history', 'History'],
    ]
      .map(([icon, name]) => `<div class="nav-item${name === 'Live' ? ' on' : ''}">${svg(icon)}<span>${name}</span></div>`)
      .join('');
    const rows = (list) =>
      list
        .map((w) => {
          const line =
            w.state === 'turn' && w.doing
              ? `${w.word} · ${esc(w.doing.tool)} · ${clock(w.age)}`
              : `${w.word} · ${clock(w.age)}`;
          return `<div class="ws">${svg(w.icon, `s14 t-${w.tone}`)}<div class="t ell">${esc(w.title)}</div><div class="b ell">${esc(w.branch)}</div><div class="m ell">${line}</div></div>`;
        })
        .join('');
    const groups = [
      ['Waiting for you', D.items.filter((w) => ['plan', 'asked', 'permission'].includes(w.state))],
      ['To review', D.items.filter((w) => w.state === 'report')],
      ['Merging', D.items.filter((w) => w.state === 'merging' || w.state === 'approved')],
      ['Working', D.items.filter((w) => w.state === 'turn')],
    ]
      .filter(([, l]) => l.length)
      .map(([name, l]) => `<div class="nav-group">${name} <span class="count">${l.length}</span></div>${rows(l)}`)
      .join('');
    const done = D.items.filter((w) => w.state === 'landed').length;
    return `<nav class="nav">
      <div class="nav-top"><span class="mark">S</span><span class="repo">Symbiote</span><span class="fold">${svg('panel')}</span></div>
      <div class="nav-list">${nav}</div>
      <div class="nav-sep"></div>
      <div class="nav-head">Workspaces ${svg('repeat')}${svg('plus')}</div>
      <div class="nav-scroll">${groups}${done ? `<div class="nav-group">${svg('chevron-right', 's14')} Done today <span class="count">${done}</span></div>` : ''}</div>
      <div class="nav-foot"><div class="nav-item">${svg('settings')}<span>Settings</span></div></div>
    </nav>`;
  }

  function headHTML(D) {
    const working = D.items.filter((w) => w.state === 'turn').length;
    const yours = D.items.filter((w) => w.yours).length + D.nucleus.pending.length;
    const merging = D.queue.length;
    return `<header class="head">
      <span class="icon">${svg('orbit', 's18')}</span>
      <div class="titles"><h1>Live</h1><div class="sub ell">attomius321/Symbiote · you start, answer and approve; the merge queue lands in <span class="mono">main</span></div></div>
      <div class="figs"><div>Working <b>${working}</b></div><div>Your turn <b class="${yours ? 't-you' : ''}">${yours}</b></div><div>Merging <b>${D.queueKnown ? merging : '–'}</b></div></div>
      <span class="button primary">${svg('plus', 's14')} New workspace</span>
    </header>`;
  }

  function statusHTML(D) {
    const yours = D.items.filter((w) => w.yours).length;
    const working = D.items.filter((w) => w.state === 'turn').length;
    return `<footer class="status">
      <span class="seg">${svg('branch', 's12')} main</span>
      ${yours ? `<span class="seg t-you">${svg('bell', 's12')} ${yours} wait for you</span>` : ''}
      ${working ? `<span class="seg">${svg('spin', 's12 t-run')} ${working} agent${working > 1 ? 's' : ''} working</span>` : ''}
      <span class="right"><span class="seg">${hhmm(D.M.at)} UTC · a real moment</span></span>
    </footer>`;
  }

  function footHTML(keys) {
    return `<div class="canvas-foot">
      <span class="legend">${svg('spin', 's14 t-run')} the agent's turn</span>
      <span class="legend">${svg('hand', 's14 t-you')} your turn</span>
      <span class="legend">${svg('circle-check', 's14 t-ok')} approved, landed</span>
      <span class="keys">${keys}</span>
    </div>`;
  }

  /** Draws the page: the shell, and the take's canvas (`take(D, box)` gives its HTML). */
  function renderPage(D, take, { theme, width, height }) {
    document.documentElement.dataset.theme = theme;
    document.body.innerHTML = `<div class="app">${navHTML(D)}<main class="main">${headHTML(D)}<div class="canvas" id="canvas"></div></main>${statusHTML(D)}</div>`;
    const canvas = document.getElementById('canvas');
    const box = canvas.getBoundingClientRect();
    canvas.innerHTML = take(D, { W: box.width, H: box.height, width, height });
  }

  // ---------- Wires: circuit traces with their corners cut at 45° ----------

  function chamfer(points, cut = 10) {
    let d = `M${points[0][0]},${points[0][1]}`;
    for (let i = 1; i < points.length - 1; i++) {
      const [px, py] = points[i - 1];
      const [x, y] = points[i];
      const [nx, ny] = points[i + 1];
      const l1 = Math.hypot(x - px, y - py);
      const l2 = Math.hypot(nx - x, ny - y);
      const c = Math.min(cut, l1 / 2, l2 / 2);
      d += ` L${x - ((x - px) / l1) * c},${y - ((y - py) / l1) * c} L${x + ((nx - x) / l2) * c},${y + ((ny - y) / l2) * c}`;
    }
    const last = points.at(-1);
    return `${d} L${last[0]},${last[1]}`;
  }
  /** An arrowhead at `p`, pointing along the last segment `from → p`. */
  function arrow(from, p, cls) {
    const a = Math.atan2(p[1] - from[1], p[0] - from[0]);
    const l = 8;
    const w = 4.5;
    const bx = p[0] - Math.cos(a) * l;
    const by = p[1] - Math.sin(a) * l;
    const q = (s) => `${bx + Math.cos(a + Math.PI / 2) * w * s},${by + Math.sin(a + Math.PI / 2) * w * s}`;
    return `<polygon class="arrow-${cls}" points="${p[0]},${p[1]} ${q(1)} ${q(-1)}"/>`;
  }
  /** A wire's trace and its arrow at the receiver (`toEnd`: the last point; else the first). */
  function trace(points, tone, { old, toEnd = true } = {}) {
    const ends = toEnd ? [points.at(-2), points.at(-1)] : [points[1], points[0]];
    return `<g class="${old ? 'old' : ''}"><path class="w-${tone}" d="${chamfer(points)}"/>${arrow(ends[0], ends[1], tone)}</g>`;
  }
  function chipHTML(x, y, w, now) {
    const age = clock(now - t(w.at));
    return `<span class="chip ${w.tone === 'you' ? 'you' : ''} ${w.old ? 'old' : ''}" style="left:${x}px;top:${y}px">${esc(w.words)} <span class="age">${age}</span></span>`;
  }

  /** What a call did, as the timeline writes it: its description, else its subject without a `cd`. */
  const callText = (c) =>
    c.about || String(c.subject ?? '').replace(/^cd\s+\S+\s*(&&|;)\s*/, '').replace(/^~\/projects\/Symbiote(\.worktrees\/[^/ ]+)?\//, '');

  window.LIVE = { callText, svg, esc, clock, hhmm, t, modelOf, renderPage, footHTML, chamfer, arrow, trace, chipHTML, KIND_ICON, KIND_WORD, plain };
})();
