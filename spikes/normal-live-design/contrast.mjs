// The takes' contrast (WCAG 2), by the rules of packages/viewer/test/tokens.test.ts: words
// ≥ 4.5:1, state marks and wires ≥ 3:1, region lines ≥ 1.2:1. Every ground the takes add is a mix
// of normal mode's tokens on main (src/live.css); this computes each mix as color-mix(in srgb) does.
// `node spikes/normal-live-design/contrast.mjs` prints the tables the README quotes.
const T = {
  dark: {
    bg: '#090a0d', panel: '#0e1015', raised: '#171a21', line: '#23262e', line2: '#2e323b', edge: '#5c6373',
    text: '#eef0f5', muted: '#a3aabb', faint: '#767d8d', you: '#9886ff', run: '#f2b33d', ok: '#3fcf8e',
    error: '#ff6166', info: '#5cc8d8',
    explore: '#40b0a6', implement: '#6aa8ff', docs: '#e0a548', test: '#8ccf3e', visual: '#ec6fae', git: '#c08cff', other: '#5c6373',
  },
  light: {
    bg: '#f3f4f7', panel: '#ffffff', raised: '#eef0f5', line: '#dadee7', line2: '#d0d4de', edge: '#7f8aa3',
    text: '#0f1320', muted: '#525c71', faint: '#747e95', you: '#5b3fd9', run: '#8f5b00', ok: '#137a4a',
    error: '#cf2330', info: '#0a7383',
    explore: '#0a7f6f', implement: '#2f62cc', docs: '#9a5b00', test: '#4d7a00', visual: '#bf3989', git: '#8a3fd1', other: '#7f8aa3',
  },
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, pct, b) => hex(rgb(a).map((v, i) => (v * pct) / 100 + rgb(b)[i] * (1 - pct / 100)));
const lum = (h) => {
  const [r, g, b] = rgb(h).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const f = (n) => n.toFixed(2);
let fails = 0;
const check = (label, value, min) => {
  const ok = value >= min;
  if (!ok) fails++;
  return `${label} ${f(value)}${ok ? '' : ` (under ${min})`}`;
};
for (const [name, c] of Object.entries(T)) {
  const grounds = {
    'the canvas (--bg)': c.bg,
    'a group, a lane (--panel)': c.panel,
    'a chip, a tab (--raised)': c.raised,
    "what started the turn (--bg in a lane)": c.bg,
    'your line, what waits for you (you 9 % over --panel)': mix(c.you, 9, c.panel),
    'your chip (you 12 % over --panel)': mix(c.you, 12, c.panel),
    'the running call (text 5 % over --panel)': mix(c.text, 5, c.panel),
  };
  console.log(`\n## ${name}\n\n| Ground | Words on it |\n|---|---|`);
  for (const [g, bg] of Object.entries(grounds)) {
    // A violet ground carries only text, muted and violet words (a chip of a wire to you).
    const keys = g.startsWith('your') ? ['text', 'muted', 'you'] : ['text', 'muted', 'run', 'ok', 'you'];
    const words = keys.map((k) => check(k, ratio(c[k], bg), 4.5));
    console.log(`| ${g} \`${bg}\` | ${words.join(' · ')} |`);
  }
  const marks = ['run', 'ok', 'you', 'edge'].map((k) => check(k, ratio(c[k], c.panel), 3));
  const wires = ['run', 'ok', 'you', 'edge'].map((k) => check(k, ratio(c[k], c.bg), 3));
  // The kinds of work: a call's square and the ribbon on --panel and --raised (not the only mark:
  // the tool and its words are beside each square; the foot names the kinds in words).
  const kinds = ['explore', 'implement', 'docs', 'test', 'visual', 'git'].map((k) => check(k, ratio(c[k], c.raised), 3));
  console.log(`\nStation marks on a group (--panel): ${marks.join(' · ')}`);
  console.log(`Wires on the canvas (--bg): ${wires.join(' · ')}`);
  console.log(`Kinds of work on the ribbon (--raised): ${kinds.join(' · ')}`);
  console.log(`The hour's bars, their edges on --bg: ${['run', 'you'].map((k) => check(k, ratio(c[k], c.bg), 3)).join(' · ')}`);
  console.log(`Region lines: a lane's edge (--line on --bg) ${f(ratio(c.line, c.bg))} · the track (--line-2 on --panel) ${f(ratio(c.line2, c.panel))}`);
  console.log(`An icon on the now station (--panel on run): ${check('', ratio(c.panel, c.run), 3)}`);
}
console.log(fails ? `\n${fails} under their minimum` : '\nevery pair meets its minimum');
