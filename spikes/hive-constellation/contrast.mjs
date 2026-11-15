// The constellation's contrast (WCAG 2), by the rules of packages/viewer/test/tokens.test.ts: words
// ≥ 4.5:1, state marks and wires ≥ 3:1, region lines ≥ 1.2:1. Every ground the design adds is a mix
// of today's tokens (src/cons.css); this computes each mix as color-mix(in srgb) does.
// `node spikes/hive-constellation/contrast.mjs` prints the tables the README quotes.
const T = {
  dark: {
    bg: '#09090b', panel: '#0f0f12', raised: '#18181d', line: '#24242b', line2: '#2f2f37', edge: '#64626c',
    text: '#f3f2f5', muted: '#a6a4ae', faint: '#7b7983', hive: '#e5243f', hiveText: '#ff8090',
    you: '#9886ff', run: '#f2b33d', ok: '#3fcf8e', error: '#ff6166', info: '#5cc8d8',
  },
  light: {
    bg: '#f3f3f5', panel: '#ffffff', raised: '#f0f0f3', line: '#dcdce2', line2: '#d3d3da', edge: '#85838d',
    text: '#121216', muted: '#595762', faint: '#7c7a85', hive: '#c8102e', hiveText: '#b30f2a',
    you: '#5b3fd9', run: '#8f5b00', ok: '#137a4a', error: '#cf2330', info: '#0a7383',
  },
  'off, dark': {
    bg: '#090a0d', panel: '#0e1015', raised: '#171a21', line: '#23262e', line2: '#2e323b', edge: '#5c6373',
    text: '#eef0f5', muted: '#a3aabb', faint: '#767d8d', hive: '#e5243f', hiveText: '#ff8090',
    you: '#9886ff', run: '#f2b33d', ok: '#3fcf8e', error: '#ff6166', info: '#5cc8d8',
  },
  'off, light': {
    bg: '#f3f4f7', panel: '#ffffff', raised: '#eef0f5', line: '#dadee7', line2: '#d0d4de', edge: '#7f8aa3',
    text: '#0f1320', muted: '#525c71', faint: '#747e95', hive: '#c8102e', hiveText: '#b30f2a',
    you: '#5b3fd9', run: '#8f5b00', ok: '#137a4a', error: '#cf2330', info: '#0a7383',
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
    'a group, the details card (--panel)': c.panel,
    'a branch tab, a chip (--raised)': c.raised,
    'a live line (--bg in a group)': c.bg,
    'a stopped line (error 8 % over --panel)': mix(c.error, 8, c.panel),
    'your line (you 9 % over --panel)': mix(c.you, 9, c.panel),
    'a paused line (info 8 % over --panel)': mix(c.info, 8, c.panel),
    'a landed line (ok 8 % over --panel)': mix(c.ok, 8, c.panel),
    'a why box (state 8 % over --panel)': mix(c.error, 8, c.panel),
    'your row (you 8 % over --panel)': mix(c.you, 8, c.panel),
    'a picked row (text 9 % over --panel)': mix(c.text, name.includes('light') ? 8 : 9, c.panel),
  };
  console.log(`\n## ${name}\n\n| Ground | Words on it |\n|---|---|`);
  for (const [g, bg] of Object.entries(grounds)) {
    const words = ['text', 'muted', 'run', 'ok', 'error', 'you', 'info'].map((k) => check(k, ratio(c[k], bg), 4.5));
    console.log(`| ${g} \`${bg}\` | ${words.join(' · ')} |`);
  }
  // Marks: a station's hexagon stroke, a wire, on the ground it sits on.
  const marks = ['run', 'ok', 'error', 'you', 'info', 'edge'].map((k) => check(k, ratio(c[k], c.panel), 3));
  const wires = ['run', 'ok', 'error', 'you', 'info', 'edge'].map((k) => check(k, ratio(c[k], c.bg), 3));
  // A faded wire (an older message, 45 % opacity over the canvas): not the only mark of anything.
  const old = ['run', 'ok', 'you'].map((k) => `${k} ${f(ratio(mix(c[k], 45, c.bg), c.bg))}`);
  console.log(`\nStation marks on a group (--panel): ${marks.join(' · ')}`);
  console.log(`Wires on the canvas (--bg): ${wires.join(' · ')}`);
  console.log(`Faded wires (45 %, an older message; its chip says so in words): ${old.join(' · ')}`);
  console.log(`Region lines: a group's edge (--line on --bg) ${f(ratio(c.line, c.bg))} · a tether (--line-2 on --bg) ${f(ratio(c.line2, c.bg))} · the track (--line-2 on --panel) ${f(ratio(c.line2, c.panel))}`);
  console.log(`Hive's mark (--hive on --bg): ${f(ratio(c.hive, c.bg))} · white on the primary (#c8102e): ${f(ratio('#ffffff', '#c8102e'))}`);
}
console.log(fails ? `\n${fails} under their minimum` : '\nevery pair meets its minimum');
