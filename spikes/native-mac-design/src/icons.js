// Symbiote's own icons for the Mac look: drawn on a 20-unit grid at one 1.5 weight, round ends, and
// filled only where a shape carries a state. Not SF Symbols: Apple's licence keeps those for apps
// that run on its systems.
(() => {
  const gear = () => {
    // Eight soft teeth around a ring.
    const p = [];
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const at = (r, d) => `${(10 + r * Math.cos(a + d)).toFixed(2)} ${(10 + r * Math.sin(a + d)).toFixed(2)}`;
      p.push(`${i ? 'L' : 'M'}${at(6.05, -0.27)}L${at(7.75, -0.17)}Q${at(8.1, 0)} ${at(7.75, 0.17)}L${at(6.05, 0.27)}`);
    }
    return `<path d="${p.join('')}Z"/><circle cx="10" cy="10" r="2.5"/>`;
  };
  const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
  const I = {
    sidebar: `<rect x="2.4" y="4" width="15.2" height="12" rx="3"/><path d="M7.6 4v12"/><path d="M4.4 7h1.3M4.4 9.2h1.3M4.4 11.4h1.3" stroke-width="1.1"/>`,
    inspector: `<rect x="2.4" y="4" width="15.2" height="12" rx="3"/><path d="M12.4 4v12"/><path d="M14.3 7h1.3M14.3 9.2h1.3M14.3 11.4h1.3" stroke-width="1.1"/>`,
    inbox: `<path d="M2.7 11.1 5 5.4A2.2 2.2 0 0 1 7.1 4h5.8A2.2 2.2 0 0 1 15 5.4l2.3 5.7v2.7a2.2 2.2 0 0 1-2.2 2.2H4.9a2.2 2.2 0 0 1-2.2-2.2z"/><path d="M2.9 11.1h3.7c.4 1.7 1.7 2.7 3.4 2.7s3-1 3.4-2.7h3.7"/>`,
    live: `${dot(10, 10, 1.8)}<path d="M6.9 13.1a4.4 4.4 0 0 1 0-6.2M13.1 6.9a4.4 4.4 0 0 1 0 6.2M4.4 15.6a7.9 7.9 0 0 1 0-11.2M15.6 4.4a7.9 7.9 0 0 1 0 11.2"/>`,
    nucleus: `${dot(10, 10, 1.7)}<ellipse cx="10" cy="10" rx="7.9" ry="3.3" transform="rotate(38 10 10)"/><ellipse cx="10" cy="10" rx="7.9" ry="3.3" transform="rotate(-38 10 10)"/>`,
    branch: `<circle cx="6" cy="4.7" r="1.9"/><circle cx="6" cy="15.3" r="1.9"/><circle cx="14.3" cy="6.7" r="1.9"/><path d="M6 6.6v6.8M14.3 8.6c0 2.7-2.4 3.1-4.7 3.5-2 .3-3.6.6-3.6 1.6"/>`,
    book: `<path d="M4.4 15.2V5.3a2.4 2.4 0 0 1 2.4-2.4h7.7a1 1 0 0 1 1 1v10H5.9a1.6 1.6 0 0 0 0 3.2h9.6"/><path d="M8 6.2h4.4"/>`,
    treemap: `<rect x="2.6" y="3.4" width="14.8" height="13.2" rx="2.8"/><path d="M10.6 3.4v13.2M10.6 10.4h6.8"/>`,
    issue: `<circle cx="10" cy="10" r="7.2"/>${dot(10, 10, 2.1)}`,
    clock: `<circle cx="10" cy="10" r="7.2"/><path d="M10 5.9V10l2.7 1.8"/>`,
    gear: gear(),
    plus: `<path d="M10 3.6v12.8M3.6 10h12.8"/>`,
    minus: `<path d="M3.6 10h12.8"/>`,
    search: `<circle cx="8.6" cy="8.6" r="5.3"/><path d="m12.6 12.6 4 4"/>`,
    left: `<path d="M12.3 4 6.4 10l5.9 6"/>`,
    right: `<path d="m7.7 4 5.9 6-5.9 6"/>`,
    down: `<path d="m4.4 7.4 5.6 5.4 5.6-5.4"/>`,
    up: `<path d="m4.4 12.6 5.6-5.4 5.6 5.4"/>`,
    updown: `<path d="m6.4 7.7 3.6-3.5 3.6 3.5M6.4 12.3l3.6 3.5 3.6-3.5"/>`,
    more: `${dot(4.6, 10, 1.5)}${dot(10, 10, 1.5)}${dot(15.4, 10, 1.5)}`,
    terminal: `<rect x="2.4" y="3.6" width="15.2" height="12.8" rx="3"/><path d="m5.6 7.4 2.5 2.1-2.5 2.1M9.7 12h3.4"/>`,
    thread: `<path d="M10 3.4c4.3 0 7.5 2.6 7.5 6.1s-3.2 6.1-7.5 6.1c-.8 0-1.6-.1-2.3-.3-1 .8-2.4 1.4-3.9 1.4.7-.8 1.1-1.7 1.2-2.6-1.6-1.1-2.5-2.7-2.5-4.6 0-3.5 3.2-6.1 7.5-6.1z"/>`,
    doc: `<path d="M5 3h6.3L15 6.7V15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M11 3.2V7h3.8M7.8 10.2h4.4M7.8 13h4.4"/>`,
    file: `<path d="M5 3h6.3L15 6.7V15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M11 3.2V7h3.8"/>`,
    folder: `<path d="M2.6 6.2A2.2 2.2 0 0 1 4.8 4h2.6l1.8 1.9h6a2.2 2.2 0 0 1 2.2 2.2v5.7a2.2 2.2 0 0 1-2.2 2.2H4.8a2.2 2.2 0 0 1-2.2-2.2z"/><path d="M2.8 8.6h14.4"/>`,
    split: `<rect x="2.4" y="4" width="15.2" height="12" rx="3"/><path d="M10 4v12"/>`,
    expand: `<path d="M11.8 3.8h4.4v4.4M8.2 16.2H3.8v-4.4M16 4l-4.8 4.8M4 16l4.8-4.8"/>`,
    refresh: `<path d="M16.3 10a6.3 6.3 0 1 1-1.9-4.5l1.9 1.8"/><path d="M16.5 3.6v3.9h-3.9"/>`,
    fetch: `<path d="M3.8 9.2a6.4 6.4 0 0 1 11.3-3.1M16.2 10.8a6.4 6.4 0 0 1-11.3 3.1"/><path d="M15.4 2.9v3.4H12M4.6 17.1v-3.4H8"/>`,
    pull: `<path d="M10 3v9.4M6.2 8.8 10 12.6l3.8-3.8M4 16.4h12"/>`,
    push: `<path d="M10 13V3.4M6.2 7.2 10 3.4l3.8 3.8M4 16.4h12"/>`,
    merge: `<circle cx="5.6" cy="4.7" r="1.9"/><circle cx="5.6" cy="15.3" r="1.9"/><circle cx="14.6" cy="11.2" r="1.9"/><path d="M5.6 6.6v6.8M5.6 6.8c.4 3 3 4.4 7.1 4.4"/>`,
    clip: `<path d="m15.6 9.3-5.8 5.8a3.6 3.6 0 0 1-5.1-5.1l6.3-6.3a2.4 2.4 0 0 1 3.4 3.4l-6.2 6.2a1.2 1.2 0 0 1-1.7-1.7l5.3-5.3"/>`,
    eye: `<path d="M2.2 10S5 4.9 10 4.9 17.8 10 17.8 10 15 15.1 10 15.1 2.2 10 2.2 10z"/><circle cx="10" cy="10" r="2.4"/>`,
    pencil: `<path d="m4 16 .8-3.4 8-8a1.8 1.8 0 0 1 2.6 2.6l-8 8z"/><path d="m11.6 5.8 2.6 2.6"/>`,
    trash: `<path d="M3.8 5.6h12.4M8 5.4V4.2A1.2 1.2 0 0 1 9.2 3h1.6A1.2 1.2 0 0 1 12 4.2v1.2M5.2 5.8l.7 9.4A2 2 0 0 0 7.9 17h4.2a2 2 0 0 0 2-1.8l.7-9.4"/>`,
    check: `<path d="m4.4 10.6 3.8 4 7.4-9"/>`,
    x: `<path d="m5 5 10 10M15 5 5 15"/>`,
    filter: `<path d="M3.4 6h13.2M5.8 10h8.4M8.2 14h3.6"/>`,
    bell: `<path d="M10 3.2a4.5 4.5 0 0 0-4.5 4.5c0 3.6-1.5 4.7-1.5 5.7h12c0-1-1.5-2.1-1.5-5.7A4.5 4.5 0 0 0 10 3.2zM8.4 15.7a1.7 1.7 0 0 0 3.2 0"/>`,
    gauge: `<path d="M4.6 15a7.2 7.2 0 1 1 10.8 0"/><path d="m10 10.4 3-3.4"/>${dot(10, 10.8, 1.3)}`,
    play: `<path d="M6.2 4.3v11.4a.8.8 0 0 0 1.2.7l9-5.7a.8.8 0 0 0 0-1.4l-9-5.7a.8.8 0 0 0-1.2.7z"/>`,
    person: `<circle cx="10" cy="7" r="3.2"/><path d="M3.9 16.4c.7-3 3.1-4.6 6.1-4.6s5.4 1.6 6.1 4.6"/>`,
    code: `<path d="M7 5.6 2.8 10 7 14.4M13 5.6l4.2 4.4-4.2 4.4"/>`,
    out: `<path d="M8.4 5H6.2A2.2 2.2 0 0 0 4 7.2v6.6A2.2 2.2 0 0 0 6.2 16h6.6a2.2 2.2 0 0 0 2.2-2.2v-2.2M11.4 3.8h4.8v4.8M16 4l-6.4 6.4"/>`,
    queue: `<path d="M3.6 5.4h12.8M3.6 10h12.8M3.6 14.6h7.6"/>`,
    tag: `<path d="M3.4 4.9v4.4c0 .5.2 1 .6 1.4l5.9 5.9a1.9 1.9 0 0 0 2.7 0l4-4a1.9 1.9 0 0 0 0-2.7L10.7 4a2 2 0 0 0-1.4-.6H4.9a1.5 1.5 0 0 0-1.5 1.5z"/>${dot(7, 7, 1.2)}`,
    sun: `<circle cx="10" cy="10" r="3.2"/><path d="M10 2.6v1.6M10 15.8v1.6M2.6 10h1.6M15.8 10h1.6M4.8 4.8 5.9 6M14 14l1.2 1.2M15.2 4.8 14 6M6 14l-1.2 1.2"/>`,
    stop: `<rect x="5" y="5" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>`,
    arrowup: `<path d="M10 16V4.4M5 9.2 10 4.2l5 5"/>`,
    flask: `<path d="M7.8 3h4.4M8.6 3v4.6l-4 6.8A1.8 1.8 0 0 0 6.2 17h7.6a1.8 1.8 0 0 0 1.6-2.6l-4-6.8V3"/><path d="M6.2 12.4h7.6"/>`,
    bug: `<rect x="6.5" y="6.8" width="7" height="9.6" rx="3.5"/><path d="M7.7 7a2.3 2.3 0 0 1 4.6 0M10 10v6.2M6.5 11.6H3.4M16.6 11.6h-3.1M7 14.6l-2.6 1.6M13 14.6l2.6 1.6M7 9 4.4 7.2M13 9l2.6-1.8"/>`,
    commit: `<circle cx="10" cy="10" r="3.1"/><path d="M2.6 10h4.3M13.1 10h4.3"/>`,
    fit: `<path d="M3.6 7.4V5.6a2 2 0 0 1 2-2h1.8M12.6 3.6h1.8a2 2 0 0 1 2 2v1.8M16.4 12.6v1.8a2 2 0 0 1-2 2h-1.8M7.4 16.4H5.6a2 2 0 0 1-2-2v-1.8"/>`,
    list: `<path d="M7.6 5.4h8.8M7.6 10h8.8M7.6 14.6h8.8"/>${dot(4.2, 5.4, 1.1)}${dot(4.2, 10, 1.1)}${dot(4.2, 14.6, 1.1)}`,
    graph: `<rect x="2.6" y="7.6" width="5" height="4.8" rx="1.4"/><rect x="12.4" y="3.4" width="5" height="4.8" rx="1.4"/><rect x="12.4" y="11.8" width="5" height="4.8" rx="1.4"/><path d="M7.6 10c2.6 0 2.2-4.2 4.8-4.2M7.6 10c2.6 0 2.2 4.2 4.8 4.2"/>`,
  };
  // States: filled shapes in the system's colours, each a different shape, so none is told by colour alone.
  const S = {
    ok: `<circle cx="10" cy="10" r="8" fill="var(--green-fill)"/><path d="m6.4 10.4 2.6 2.6 4.8-5.8" stroke="#fff" stroke-width="1.8"/>`,
    error: `<circle cx="10" cy="10" r="8" fill="var(--red-fill)"/><path d="m7.2 7.2 5.6 5.6M12.8 7.2l-5.6 5.6" stroke="#fff" stroke-width="1.8"/>`,
    stopped: `<path d="M6.9 2.2h6.2l4.7 4.7v6.2l-4.7 4.7H6.9l-4.7-4.7V6.9z" fill="var(--red-fill)"/><path d="M10 6v4.8" stroke="#fff" stroke-width="1.9"/><circle cx="10" cy="13.7" r="1.15" fill="#fff"/>`,
    warn: `<path d="M8.6 3.1a1.6 1.6 0 0 1 2.8 0l6.4 11.6a1.6 1.6 0 0 1-1.4 2.4H3.6a1.6 1.6 0 0 1-1.4-2.4z" fill="var(--yellow-fill)"/><path d="M10 7.2v4.2" stroke="#1d1d1f" stroke-width="1.8"/><circle cx="10" cy="14" r="1.1" fill="#1d1d1f"/>`,
    ask: `<circle cx="10" cy="10" r="8" fill="var(--accent)"/><path d="M7.9 8a2.2 2.2 0 1 1 3.4 1.9c-.8.5-1.3.9-1.3 1.8" stroke="#fff" stroke-width="1.7"/><circle cx="10" cy="14.1" r="1.1" fill="#fff"/>`,
    dot: `<circle cx="10" cy="10" r="4.6" fill="var(--accent-dot)"/>`,
    ring: `<circle cx="10" cy="10" r="6.6" stroke="var(--text3)" stroke-width="1.5"/>`,
    now: `<circle cx="10" cy="10" r="6.6" stroke="var(--accent-dot)" stroke-width="1.5"/><circle cx="10" cy="10" r="3.3" fill="var(--accent-dot)"/>`,
  };
  const svg = (body, size, cls) =>
    `<svg class="i ${cls ?? ''}" width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  window.icon = (name, size = 18, cls) => {
    if (!I[name]) throw new Error(`no icon ${name}`);
    return svg(I[name], size, cls);
  };
  window.state = (name, size = 16) => {
    if (name === 'spin') return spinner(size);
    if (!S[name]) throw new Error(`no state ${name}`);
    return `<svg class="i st" width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${S[name]}</svg>`;
  };
  // The system's spinner: eight spokes, one step at a time.
  const spinner = (size) =>
    `<svg class="i spin" width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true">${[...Array(8)]
      .map((_, i) => `<path d="M10 2.6v4" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" opacity="${(0.22 + (i / 7) * 0.78).toFixed(2)}" transform="rotate(${i * 45} 10 10)"/>`)
      .join('')}</svg>`;
  window.iconNames = Object.keys(I);
})();
