/** Runs in the page: what a screen is made of. The same function measures today's app and this kit. */
export function measurePage() {
  const seen = (e) => {
    const r = e.getBoundingClientRect();
    const c = getComputedStyle(e);
    if (!(r.width > 3 && r.height > 3 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth) || c.visibility === 'hidden' || c.opacity === '0' || c.display === 'none') return null;
    // Scrolled out of its pane is not on screen either.
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflowY === 'visible') continue;
      const q = p.getBoundingClientRect();
      if (r.top >= q.bottom - 1 || r.bottom <= q.top + 1) return null;
    }
    return r;
  };
  const hue = (v) => {
    const m = /rgba?\(([^)]+)\)/.exec(v);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).map(Number);
    if (a < 0.05) return null;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx - mn < 24) return null;
    const h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4;
    return (h * 60 + 360) % 360;
  };
  /** A line all round: four borders, or a shadow drawn as a ring (no blur, some spread). */
  const ringed = (c) => {
    if ([c.borderTopWidth, c.borderRightWidth, c.borderBottomWidth, c.borderLeftWidth].every((w) => parseFloat(w) >= 0.5) && !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(c.borderTopColor)) return true;
    return /rgba?\([^)]*\) 0px 0px 0px [\d.]*[1-9]/.test(c.boxShadow);
  };
  const out = { boxes: 0, pills: 0, statePills: 0, coloured: 0, hues: {}, uppercase: 0, keycaps: 0, cut: 0, cutTexts: [], sizes: {}, elements: 0 };
  const terminal = '.xterm,.term';
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest(terminal) && !e.matches(terminal)) continue;
    const r = seen(e);
    if (!r) continue;
    out.elements++;
    const c = getComputedStyle(e);
    const rad = parseFloat(c.borderTopLeftRadius) || 0;
    const filled = !/rgba\(0, 0, 0, 0\)|transparent/.test(c.backgroundColor);
    const ring = ringed(c);
    if (ring && rad >= 4 && r.width > 60 && r.height > 24) out.boxes++;
    const words = e.textContent.trim();
    if ((filled || ring) && rad >= r.height / 2 - 1 && r.height >= 12 && r.height <= 34 && r.width > r.height * 0.9 && words) {
      out.pills++;
      if (!e.closest('button,a,input,select,[role=tab],[role=button],[role=tablist],.seg,.tools,.in')) out.statePills++;
    }
    if (e.tagName === 'KBD') out.keycaps++;
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const borders = [c.borderTopWidth, c.borderRightWidth, c.borderBottomWidth, c.borderLeftWidth].some((w) => parseFloat(w) > 0.4);
    const hues = [own ? c.color : '', filled ? c.backgroundColor : '', borders ? c.borderTopColor : '', e instanceof SVGElement && e.tagName !== 'svg' ? (c.stroke !== 'none' ? c.stroke : c.fill) : ''].map((v) => (v ? hue(v) : null)).filter((h) => h !== null);
    if (hues.length) {
      out.coloured++;
      for (const n of new Set(hues.map((h) => (h < 20 || h >= 330 ? 'red' : h < 70 ? 'orange' : h < 170 ? 'green' : h < 235 ? 'blue' : 'violet')))) out.hues[n] = (out.hues[n] ?? 0) + 1;
    }
    if (own) {
      out.sizes[c.fontSize] = (out.sizes[c.fontSize] ?? 0) + 1;
      if (c.textTransform === 'uppercase') out.uppercase++;
      if (c.overflowX !== 'visible' && c.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) { out.cut++; out.cutTexts.push(words.slice(0, 60)); }
    }
  }
  return out;
}
