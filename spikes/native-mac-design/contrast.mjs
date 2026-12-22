// Contrast of the kit's tokens, both themes and every accent: node contrast.mjs
// Words 4.5:1, signs and focus 3:1. Disabled words are exempt (WCAG 1.4.3).
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('./src/kit.css', import.meta.url), 'utf8') + readFileSync(new URL('./src/app.css', import.meta.url), 'utf8');
const blocks = [...css.matchAll(/(?:^|[}\s])((?:\:root|\[data-[^{]+)[^{]*)\{([^}]*)\}/g)].map((m) => [m[1].trim(), Object.fromEntries([...m[2].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((x) => [x[1], x[2].trim()]))]);
const tokens = (theme, accent) => {
  const out = {};
  for (const [sel, vars] of blocks)
    for (const s of sel.split(',').map((x) => x.trim())) {
      const t = /data-theme='(\w+)'/.exec(s)?.[1];
      const a = /data-accent='(\w+)'/.exec(s)?.[1];
      if (/data-mode/.test(s) || (t && t !== theme) || (a && a !== accent)) continue;
      Object.assign(out, vars);
    }
  return out;
};
const rgb = (v) => { let h = v.replace('#', ''); if (h.length < 5) h = [...h].map((c) => c + c).join(''); return [0, 2, 4, 6].map((i) => (h.length > i ? parseInt(h.slice(i, i + 2), 16) : 255)); };
const over = (f, b) => { const a = f[3] / 255; return [0, 1, 2].map((i) => f[i] * a + b[i] * (1 - a)).concat(255); };
const lum = (c) => c.slice(0, 3).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (f, b) => { const [x, y] = [lum(over(f, b)), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
let bad = 0, checked = 0, low = [99, ''];
const need = (n, f, b, min) => { const r = ratio(f, b); checked++; if (min === 4.5 && r >= min && r < low[0]) low = [r, n]; if (r < min) { bad++; console.log(`${r.toFixed(2)} < ${min}  ${n}`); } };
for (const theme of ['dark', 'light'])
  for (const accent of ['blue', 'purple', 'pink', 'red', 'orange', 'green', 'graphite']) {
    const t = tokens(theme, accent);
    const c = (n, on) => (on ? over(rgb(t[n]), on) : rgb(t[n]));
    const at = `${theme} ${accent}`;
    const grounds = ['--content', '--side', '--toolbar', '--inspector', '--group', '--menu', '--field'].map((g) => [g, c(g)]);
    for (const [g, b] of grounds) {
      const picked = c('--fill-2', b);
      for (const w of ['--text', '--text2', '--accent-text', ...(accent === 'blue' ? ['--green', '--red', '--orange', '--yellow'] : [])]) need(`${at}: ${w} on ${g}`, c(w), b, 4.5);
      // A menu's picked row takes the accent, and a field is never picked.
      if (!['--menu', '--field'].includes(g)) for (const w of ['--text', '--text2']) need(`${at}: ${w} on ${g}, picked`, c(w), picked, 4.5);
      need(`${at}: dot on ${g}`, c('--accent-dot'), b, 3);
      if (accent === 'blue') for (const w of ['--green-fill', '--red-fill', '--text3']) need(`${at}: ${w} on ${g}`, c(w), b, 3);
    }
    need(`${at}: white on the accent`, rgb('#ffffff'), c('--accent'), 4.5);
    need(`${at}: accent on its soft fill`, c('--accent-text'), c('--accent-soft', c('--content')), 4.5);
    if (accent === 'blue') {
      need(`${at}: button words`, c('--text'), c('--control-bg'), 4.5);
      for (const [f, bg] of [['--text', '--add'], ['--text', '--del'], ['--text', '--add-word'], ['--text', '--del-word'], ['--text2', '--add-gutter'], ['--text2', '--del-gutter'], ['--term-text', '--term'], ['--term-dim', '--term'], ...['--m0', '--m1', '--m2'].map((m) => ['--text', m])]) need(`${at}: ${f} on ${bg}`, c(f), c(bg), 4.5);
      for (const k of ['--k-key', '--k-fn', '--k-str', '--k-num', '--k-type', '--k-com']) for (const bg of ['--content', '--add', '--del']) need(`${at}: ${k} on ${bg}`, c(k), c(bg), 4.5);
      need(`${at}: black on --m3`, rgb('#1d1d1f'), c('--m3'), 4.5);
      need(`${at}: white on the error line`, rgb('#ffffff'), c('--error-line'), 4.5);
      for (const l of ['--ph-explore', '--ph-implement', '--ph-test', '--ph-debug', '--ph-git']) need(`${at}: ${l}`, c(l), c('--content'), 3);
      for (const l of ['--lane0', '--lane1', '--lane2']) need(`${at}: ${l}`, c(l), c('--content'), 3);
    }
  }
console.log(`${checked} pairs, ${bad} too low; the lowest that passes for words: ${low[0].toFixed(2)} (${low[1]})`);
process.exitCode = bad ? 1 : 0;
