// WCAG 2 contrast of the page's own surfaces and words, both themes.
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, p) => a.map((v, i) => Math.round(v * p + b[i] * (1 - p)));
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return ((x + 0.05) / (y + 0.05)).toFixed(2); };
const T = {
  dark: { panel: '#0f0f12', bg: '#09090b', raised: '#18181d', text: '#f3f2f5', muted: '#a6a4ae', faint: '#7b7983', you: '#9886ff', run: '#f2b33d', ok: '#3fcf8e', error: '#ff6166', info: '#5cc8d8', hiveText: '#ff8090' },
  light: { panel: '#ffffff', bg: '#f3f3f5', raised: '#f0f0f3', text: '#121216', muted: '#595762', faint: '#7c7a85', you: '#5b3fd9', run: '#8f5b00', ok: '#137a4a', error: '#cf2330', info: '#0a7383', hiveText: '#b30f2a' },
};
for (const [name, t] of Object.entries(T)) {
  const c = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, hex(v)]));
  const yours = mix(c.you, c.panel, 0.08);
  const yoursPicked = mix(c.you, yours, 0.10);
  const picked = mix(c.text, c.panel, name === 'dark' ? 0.09 : 0.08);
  const rows = [
    ['Your turn ground (you 8 % on panel)', yours, ['text', 'muted', 'you']],
    ['Your turn, picked lane (you 10 % more)', yoursPicked, ['text', 'muted', 'you']],
    ['A picked lane or line (text 9/8 % on panel)', picked, ['text', 'muted', 'run', 'ok', 'error', 'info', 'you']],
    ['A card (panel)', c.panel, ['muted', 'run', 'ok', 'error', 'info', 'you', 'faint']],
  ];
  console.log(`== ${name}`);
  for (const [label, ground, keys] of rows) console.log(label.padEnd(44), keys.map((k) => `${k} ${ratio(c[k], ground)}`).join(' · '));
}
const tty = hex('#050608');
console.log('== terminal (both themes)');
for (const [k, v] of Object.entries({ fg: '#e6e9ef', dim: '#8a909c', faint: '#6d7383', green: '#56d364', red: '#ff7b72', amber: '#e3b341', blue: '#9dbaf5', violet: '#bc8cff', cyan: '#56d4dd', coral: '#d97757' })) console.log(`tty ${k}`.padEnd(14), ratio(hex(v), tty));
