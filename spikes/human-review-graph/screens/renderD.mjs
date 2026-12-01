// Direction D, "Walk": what the branch does (from its brief), what it touches and what to check
// first (from the graph), the change as stories, and one symbol at a time between what calls it
// and what it calls, each in its own words (its doc comment), with the trail walked so far. Only
// the links that touch the symbol are drawn, so no two lines can cross.
import { CHANGE_WORD, changeKind, kindWord } from './model.mjs';
import { docOf } from './docs.mjs';
import { SEV_ICON, SEVERITIES, badge, codeWords, esc, findingWords, pathRows, sevOf } from './render.mjs';

export const CSS_D = `
.hd-summary{position:absolute;left:16px;right:16px;top:16px;box-sizing:border-box;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:14px 18px 16px;display:grid;gap:10px}
.hd-label{font-size:var(--size-caps);font-weight:500;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);display:flex;gap:8px;align-items:center}
.hd-src{text-transform:none;letter-spacing:0;font-weight:400;color:var(--muted);background:var(--raised);border-radius:4px;padding:0 6px}
.hd-title{font-size:var(--size-title);font-weight:600;line-height:1.3}
.hd-para{font-size:var(--size-body);line-height:1.45;color:var(--text);max-width:150ch}
.hd-row{display:grid;grid-template-columns:1fr 1fr;gap:18px;border-top:1px solid var(--line);padding-top:10px}
.hd-row p{margin:4px 0 0;font-size:var(--size-small);line-height:1.45}
.hd-row .hd-check{display:flex;gap:8px;align-items:flex-start}
.hd-row .hd-check svg{flex:none;width:16px;height:16px;margin-top:2px}
.hd-pane{position:absolute;box-sizing:border-box}
.hd-stories{border:1px solid var(--line);border-radius:10px;background:var(--panel);overflow:hidden}
.hd-stories-head{height:38px;display:flex;align-items:center;gap:8px;padding:0 14px;border-bottom:1px solid var(--line)}
.hd-story{padding:9px 14px;border-bottom:1px solid var(--line);display:grid;gap:3px}
.hd-story.sel{background:var(--selected)}
.hd-story .hd-from{font-size:var(--size-caption);color:var(--muted);display:flex;gap:8px;align-items:center;white-space:nowrap;overflow:hidden}
.hd-story .hd-from b{color:var(--text);font-weight:500}
.hd-story .hd-chain{font:var(--size-small) var(--mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hd-story .hd-chain span{color:var(--muted)}
.hd-trail{position:absolute;left:0;right:0;top:0;height:36px;display:flex;align-items:center;gap:6px;font-size:var(--size-small);color:var(--muted);white-space:nowrap;overflow:hidden}
.hd-trail .hd-step{font-family:var(--mono)}
.hd-trail .hd-step.now{color:var(--text);font-weight:600}
.hd-trail .hd-sep{color:var(--faint)}
.hd-trail .hd-back{margin-left:auto}
.hd-colhead{position:absolute;font-size:var(--size-caps);font-weight:500;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);white-space:nowrap}
.hd-group{position:absolute;font-size:var(--size-caption);color:var(--muted)}
.hd-card{position:absolute;box-sizing:border-box;background:var(--panel);border:1px solid var(--line-2);border-radius:8px;padding:8px 11px;overflow:hidden}
.hd-card.ctx{border-style:dashed}
.hd-card .hg-name{font-size:var(--size-small)}
.hd-verb{font-size:var(--size-caption);color:var(--muted);flex:none}
.hd-doc{font-size:var(--size-caption);line-height:1.4;color:var(--muted);margin-top:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hd-focus{border:1px solid var(--accent);box-shadow:0 0 0 3px var(--selected);padding:14px 16px;display:grid;gap:9px;align-content:start}
.hd-focus .hd-name{font:600 var(--size-title) var(--mono)}
.hd-focus .hd-kind{font-size:var(--size-caps);font-weight:500;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.hd-focus .hd-own{font-size:var(--size-body);line-height:1.45}
.hd-focus .hd-what{font-size:var(--size-small);line-height:1.45;border-top:1px solid var(--line);padding-top:9px}
.hd-quiet{color:var(--muted)}
`;

const FUNCTIONS = new Set(['function', 'method', 'constructor', 'accessor']);
const TYPES = new Set(['interface', 'type', 'enum', 'class']);
const isType = (n) => n.kind === 'interface' || n.kind === 'type';
const isTestId = (id) => /(^|\/)(test|tests|e2e|__tests__)\/|\.test\.|\.spec\./.test(id);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (names, k = 3) =>
  names.length <= k
    ? names.length > 1
      ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
      : names.join('')
    : `${names.slice(0, k).join(', ')} and ${names.length - k} more`;

/** A doc sentence for a card: internal milestone and decision numbers left out. */
function doc(m, node) {
  const d = docOf(m.graph, node);
  return d
    ? d
        .replace(/\s*\((?:[A-Z]{1,3}\d+[a-z]?\b|decisions? \d)[^)]*\)/g, '')
        .replace(/\s+([.,:;])/g, '$1')
    : null;
}

/** What changed, in plain templates (the glossary's): inputs, outputs, fields, code inside. */
export function plainWhat(m, n) {
  const kind = changeKind(n);
  if (kind === 'added') return isType(n) ? 'New type.' : 'New.';
  if (kind === 'removed') return 'Removed.';
  if (kind === 'moved') return `Moved from ${m.base(m.fileOf(n.previousId ?? n.id))}; same code.`;
  const sig = n.delta?.signature;
  const body = n.delta?.body;
  if (isType(n)) return 'Its fields changed.';
  if (sig && body) return 'Its inputs or outputs changed, and its code inside.';
  if (sig) return 'Its inputs or outputs changed; same code inside.';
  return 'Same inputs and outputs, new code inside.';
}

/** Who it affects, in plain templates: callers by name, or the finding's counts. */
export function plainWho(m, n) {
  const f = (m.findings.get(n.id) ?? [])[0];
  const l = m.links(n.id);
  const users = (isType(n) ? [...l.users, ...l.typeUsers] : l.users).filter((r) => r.side !== 'base');
  const unique = users.filter((r, i, a) => a.findIndex((q) => q.node.id === r.node.id) === i);
  const callerWord = isType(n) ? 'place that uses it' : 'caller';
  const callersWord = isType(n) ? 'places that use it' : 'callers';
  if (f?.rule === 'signature-changed') {
    const d = f.data;
    const prod = d.callers - (d.tests ?? 0);
    const untouched = d.untouched - (d.untouchedTests ?? 0);
    if (d.compatibility === 'compatible')
      return `No ${callerWord.replace(/ that uses it$/, '')} needs a change (${plural(prod, 'place')}).`;
    if (prod === 0) return 'Only tests use it.';
    if (untouched === 0)
      return prod === 1 ? `Its one ${callerWord} was edited here.` : `All ${prod} ${callersWord} were edited here.`;
    return `${untouched} of the ${prod} ${callersWord} were not edited here.`;
  }
  if (changeKind(n) === 'removed') {
    const still = unique.filter((r) => r.side === 'both');
    return still.length ? `Still used by ${list(still.map((r) => m.nameOf(r.node)))}.` : 'Nothing uses it any more.';
  }
  if (unique.length === 0) return isType(n) ? 'Nothing uses it yet.' : 'Nothing calls it yet.';
  return `${isType(n) ? 'Used' : 'Called'} by ${list(unique.map((r) => m.nameOf(r.node)))}.`;
}

/** What the branch does: the brief's title and its first paragraph's first sentences. */
function purpose(brief) {
  let text = brief.first.split(/\s\d+\.\s/)[0];
  const sentences = text.match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? [text];
  text = '';
  for (const s of sentences) {
    if (text && (text + s).length > 300) break;
    text += s;
  }
  return text.trim().replace(/`([^`]+)`/g, '<code>$1</code>');
}

/** The settled findings V100 folds: compatible, or every user edited. */
const settled = (f) =>
  f.rule === 'signature-changed' &&
  f.severity === 'info' &&
  (f.data?.compatibility === 'compatible' || f.data?.untouched === 0);

/** What the change touches, counted from the graph. */
function touches(m) {
  const fns = m.prod.filter((n) => FUNCTIONS.has(n.kind)).length;
  const types = m.prod.filter((n) => TYPES.has(n.kind)).length;
  const values = m.prod.length - fns - types;
  const parts = [];
  if (fns) parts.push(plural(fns, 'function'));
  if (types) parts.push(plural(types, 'type'));
  if (values) parts.push(plural(values, 'constant'));
  const projects = [...new Set(m.prod.map((n) => m.projectOf(n.id)?.name).filter(Boolean))];
  const testN = [...m.tests.values()].reduce((a, l) => a + l.length, 0);
  const cssN = [...m.styles.values()].reduce((a, l) => a + l.length, 0);
  const users = new Map();
  for (const n of m.prod) {
    const l = m.links(n.id);
    for (const r of isType(n) ? [...l.users, ...l.typeUsers] : l.users)
      if (r.node.status === 'unchanged' && r.side !== 'base' && !isTestId(r.node.id) && r.node.kind !== 'module')
        users.set(r.node.id, r.node);
  }
  const check = new Set();
  for (const f of m.graph.findings)
    if (!settled(f) && f.severity !== 'info')
      for (const id of f.related) {
        const n = m.byId.get(id);
        if (n && n.status === 'unchanged' && !isTestId(id)) check.add(id);
      }
  const where = projects.length ? ` in ${list(projects.map((p) => `<code>${esc(p)}</code>`), 4)}` : '';
  let s = `It changes ${list(parts)}${where}`;
  const extra = [];
  if (testN) extra.push(`${plural(testN, 'test symbol')} in ${plural(m.tests.size, 'file')}`);
  if (cssN) extra.push(`${plural(cssN, 'CSS rule')} in ${plural(m.styles.size, 'file')}`);
  s += extra.length ? `, plus ${list(extra)}. ` : '. ';
  const userNames = [...users.values()].map((n) => `<code>${esc(m.nameOf(n))}</code>`);
  // Past three, the places the stories start from: where the change is entered.
  const entries = [];
  for (const r of pathRows(m).rows)
    for (const e of r.entries)
      if (r.kind !== 'type' && !entries.includes(m.nameOf(e.node))) entries.push(m.nameOf(e.node));
  s += users.size
    ? `${users.size} unchanged ${users.size === 1 ? 'place calls or uses' : 'places call or use'} them${
        users.size <= 3
          ? `: ${list(userNames)}`
          : entries.length
            ? `; it is entered from ${list(entries.map((e) => `<code>${esc(e)}</code>`), 4)}`
            : ''
      }. `
    : 'Nothing unchanged calls them. ';
  s += check.size
    ? `<b>${check.size} of them may need a change</b>, by the findings below.`
    : 'The checks found nothing they must update.';
  return s;
}

/** What to look at first: the worst finding that is not settled, else the notes in one line. */
function checkFirst(m) {
  const open = m.graph.findings.filter((f) => !settled(f) && f.severity !== 'info');
  open.sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  const worst = open[0];
  if (worst) {
    const n = m.byId.get(worst.symbol);
    const more = open.length - 1;
    return {
      severity: worst.severity,
      html: `<b><code>${esc(m.nameOf(n))}</code>: ${esc(plainWhat(m, n).replace(/\.$/, ''))}.</b> ${esc(findingWords(worst, m))}${more ? ` <span class="hd-quiet">And ${plural(more, `more ${worst.severity}`)}.</span>` : ''}`,
    };
  }
  const notes = m.graph.findings.filter((f) => f.severity === 'info');
  if (notes.length === 1) {
    const n = m.byId.get(notes[0].symbol);
    return {
      severity: 'info',
      html: `<b>No warnings.</b> One note on <code>${esc(m.nameOf(n))}</code>: ${esc(plainWhat(m, n).replace(/\.$/, '').toLowerCase())}, and ${esc(plainWho(m, n).charAt(0).toLowerCase() + plainWho(m, n).slice(1))}`,
    };
  }
  return {
    severity: 'info',
    html: `<b>No warnings.</b> ${notes.length ? `${plural(notes.length, 'note')}: changes that need nothing updated.` : 'No notes.'}`,
  };
}

/** The trail from the story's entry down to the focus, by the story's parents. */
function trail(m, story, focusId) {
  if (story.kind === 'type') return null;
  const steps = [];
  let id = focusId;
  const guard = new Set();
  while (id && !guard.has(id)) {
    guard.add(id);
    steps.unshift(m.byId.get(id));
    id = story.parent.get(id);
  }
  if (!steps.length || steps[0].id !== story.start.id) return null;
  const entry = story.entries[0]?.node;
  return entry ? [entry, ...steps] : steps;
}

export function directionD(m, { brief, focusId, pickId = focusId, area, storyOf = null }) {
  const W = area.w;
  const H = area.h;
  const out = [];
  // --- The summary card.
  const check = checkFirst(m);
  const summaryH = 232;
  out.push(`<div class="hd-summary" style="height:${summaryH}px">
    <div class="hd-label">What this branch does <span class="hd-src">from its brief</span></div>
    <div class="hd-title">${esc(brief.title)}</div>
    <div class="hd-para">${purpose(brief)}</div>
    <div class="hd-row">
      <div><div class="hd-label">What it touches <span class="hd-src">from the graph</span></div><p>${touches(m)}</p></div>
      <div><div class="hd-label">Check first</div><p class="hd-check"><span class="hg-sev hg-sev-${check.severity}">${SEV_ICON[check.severity]}</span><span>${check.html}</span></p></div>
    </div>
  </div>`);
  const top = 16 + summaryH + 14;
  const paneH = H - top - 12;
  // --- Stories: C's rows, one line each.
  const { rows } = pathRows(m);
  const story =
    rows.find((r) => r.start.id === (storyOf ?? focusId)) ??
    rows.find((r) => r.steps.some((n) => n.id === focusId) || [...r.parent.keys()].includes(focusId)) ??
    rows[0];
  const storiesW = 470;
  const storyRows = [];
  let sy = 38;
  const rowH = 62;
  const fits = Math.floor((paneH - 38 - 34) / rowH);
  for (const r of rows.slice(0, fits)) {
    const sevs = SEVERITIES.map((s) => [s, r.steps.filter((n) => sevOf(m, n.id)?.severity === s).length]).filter(([, k]) => k);
    const total = r.steps.length + (r.hidden ?? []).flat().length;
    const from =
      r.kind === 'type'
        ? `<b>${esc(m.nameOf(r.start))}</b> · ${r.entries.length} unchanged places use it`
        : r.entries.length
          ? `From <b>${esc(m.nameOf(r.entries[0].node))}</b>${r.entries.length > 1 ? ` and ${r.entries.length - 1} more` : ''}`
          : 'Nothing unchanged calls it';
    const next = (r.cols[1] ?? []).map((n) => m.nameOf(n));
    const chain =
      r.kind === 'type'
        ? `<span>its fields changed</span>`
        : `${esc(m.nameOf(r.start))}${next.length ? ` <span>→</span> ${esc(next.slice(0, 2).join(', '))}${total - 1 - Math.min(2, next.length) > 0 ? ` <span>+${total - 1 - Math.min(2, next.length)}</span>` : ''}` : ''}`;
    storyRows.push(`<div class="hd-story${r === story ? ' sel' : ''}" style="height:${rowH}px">
      <div class="hd-from">${from}<span style="margin-left:auto">${r === story ? '<span class="hd-src" style="color:var(--accent)">shown on the right →</span> ' : ''}${r.kind === 'type' ? '' : `${total} changed`}</span>${sevs.map(([s, k]) => `<span class="hg-sev hg-sev-${s}">${SEV_ICON[s]}${k}</span>`).join('')}</div>
      <div class="hd-chain">${chain}</div></div>`);
    sy += rowH;
  }
  const folded = [...m.tests].map(([f, l]) => `${m.base(f)} (${l.length} test symbols)`).concat([...m.styles].map(([f, l]) => `${m.base(f)} (${l.length} CSS rules)`));
  const restN = rows.length - Math.min(rows.length, fits);
  const storiesH = Math.min(paneH, 38 + storyRows.length * rowH + 64);
  out.push(`<div class="hd-pane hd-stories" style="left:16px;top:${top}px;width:${storiesW}px;height:${storiesH}px">
    <div class="hd-stories-head"><span class="hd-label">Stories</span><span class="hg-n" style="font:var(--size-caps) var(--mono);background:var(--raised);border-radius:999px;padding:0 6px">${rows.length}</span><span class="hd-quiet" style="font-size:var(--size-caption);margin-left:auto">where each part is entered, riskiest first</span></div>
    ${storyRows.join('')}
    <div style="padding:9px 14px;font-size:var(--size-caption);color:var(--muted)">${restN ? `${restN} more stories · ` : ''}${folded.length ? `Changed with it: ${esc(folded.slice(0, 3).join(', '))}${folded.length > 3 ? ', …' : ''}` : ''}</div>
  </div>`);
  // --- The walk: the trail, what calls it, it, what it calls.
  const wx = 16 + storiesW + 24;
  const ww = W - wx - 16;
  const focus = m.byId.get(focusId);
  const t = trail(m, story, focusId);
  const trailHtml = t
    ? t.map((n, i) => `<span class="hd-step${i === t.length - 1 ? ' now' : ''}">${esc(m.nameOf(n))}</span>`).join('<span class="hd-sep">›</span>')
    : `<span>Check first</span><span class="hd-sep">›</span><span class="hd-step now">${esc(m.nameOf(focus))}</span>`;
  const l = m.links(focusId);
  const incoming = (isType(focus) ? [...l.users, ...l.typeUsers] : l.users)
    .filter((r) => r.side !== 'base' || changeKind(focus) === 'removed')
    .filter((r, i, a) => a.findIndex((q) => q.node.id === r.node.id) === i);
  const outgoing = [...l.uses, ...l.typeUses].filter((r, i, a) => a.findIndex((q) => q.node.id === r.node.id) === i);
  const group = (rows, side) => {
    const tests = rows.filter((r) => isTestId(r.node.id));
    const rest = rows.filter((r) => !isTestId(r.node.id));
    return [
      [side === 'left' ? 'Not edited here' : 'Not changed', rest.filter((r) => r.node.status === 'unchanged')],
      [side === 'left' ? 'Edited in this branch' : 'Changed in this branch', rest.filter((r) => r.node.status !== 'unchanged')],
      ['Tests', tests],
    ].filter(([, g]) => g.length);
  };
  const colW = 330;
  const focusW = Math.min(440, ww - 2 * colW - 2 * 60);
  const gap = (ww - 2 * colW - focusW) / 2;
  const xL = wx;
  const xF = wx + colW + gap;
  const xR = xF + focusW + gap;
  const colTop = top + 36 + 30;
  const colH = paneH - 36 - 30;
  const cardH = 70;
  const cardGap = 10;
  const items = [];
  const edges = [];
  const column = (groups, x, side) => {
    // Rows to show: a group's first few, the rest as one count, within the column's height.
    let budget = Math.floor(colH / (cardH + cardGap)) - groups.length;
    const plan = groups.map(([title, g]) => {
      const show = Math.max(1, Math.min(g.length, title === 'Tests' ? 1 : Math.ceil(budget * (g.length > 6 ? 0.6 : 1))));
      budget -= show + (g.length > show ? 0.5 : 0);
      return { title, g, show: Math.min(show, g.length) };
    });
    const height = plan.reduce((a, p) => a + 22 + p.show * (cardH + cardGap) + (p.g.length > p.show ? 34 : 0), 0);
    let y = colTop;
    for (const p of plan) {
      items.push(`<div class="hd-group" style="left:${x}px;top:${y}px">${p.title} · ${p.g.length}</div>`);
      y += 22;
      for (const r of p.g.slice(0, p.show)) {
        const n = r.node;
        const d = doc(m, n);
        const changed = n.status !== 'unchanged';
        items.push(`<div class="hd-card${changed ? '' : ' ctx'}" style="left:${x}px;top:${y}px;width:${colW}px;height:${cardH}px">
          <div class="hg-line"><span class="hg-name">${esc(m.nameOf(n))}</span><span class="hd-verb">${esc(r.verb)}</span><span class="hg-sp"></span>${changed ? badge(n) : '<span class="hd-verb">not changed</span>'}</div>
          <div class="hd-doc">${esc(d ?? (changed ? plainWhat(m, n) : `${kindWord(n)} in ${m.base(m.fileOf(n.id))}`))}</div></div>`);
        edges.push({ side, y: y + cardH / 2, x: side === 'left' ? x + colW : x, kind: r.kind, link: r.side });
        y += cardH + cardGap;
      }
      if (p.g.length > p.show) {
        const more = p.g.length - p.show;
        items.push(`<div class="hd-card hg-more" style="left:${x}px;top:${y}px;width:${colW}px;height:28px;padding:4px 11px"><b>${more} more</b> · <span class="hg-link">Show all</span></div>`);
        edges.push({ side, y: y + 14, x: side === 'left' ? x + colW : x, kind: 'call', link: 'both', faint: true });
        y += 34;
      }
    }
  };
  column(group(incoming, 'left'), xL, 'left');
  column(group(outgoing, 'right'), xR, 'right');
  for (const [rows, x] of [[incoming, xL], [outgoing, xR]])
    if (!rows.length)
      items.push(`<div class="hd-group" style="left:${x}px;top:${colTop}px">Nothing in the repository's code</div>`);
  const name = esc(m.nameOf(focus));
  items.push(`<div class="hd-colhead" style="left:${xL}px;top:${top + 40}px">What ${isType(focus) ? 'uses' : 'calls'} ${name} → · ${incoming.length}</div>`);
  items.push(`<div class="hd-colhead" style="left:${xR}px;top:${top + 40}px">→ What ${name} calls or uses · ${outgoing.length}</div>`);
  // The focus, in its own words, then what changed.
  const s = m.sentence(focus);
  const own = doc(m, focus);
  const fs = (m.findings.get(focusId) ?? []).filter((f) => !settled(f));
  const focusHtml = `<div><span class="hd-kind">${esc(kindWord(focus))}</span> <span class="hd-quiet" style="font-size:var(--size-caption)">in ${esc(m.base(m.fileOf(focusId)))}</span></div>
    <div class="hg-line"><span class="hd-name">${name}</span><span class="hg-sp"></span>${badge(focus)}</div>
    ${own ? `<div class="hd-own">${esc(own)}</div>` : '<div class="hd-own hd-quiet">No doc comment.</div>'}
    <div class="hd-what"><b>${esc(plainWhat(m, focus))}</b> ${fs.length ? '' : esc(plainWho(m, focus))}${s.code ? `<div class="hg-code" style="margin-top:5px">${codeWords(s.code)}</div>` : ''}</div>
    ${fs.map((f) => `<div class="hg-finding ${f.severity}"><div class="hg-ft hg-sev-${f.severity}">${SEV_ICON[f.severity].replace('<svg', '<svg width="15" height="15"')}<span style="color:var(--text)">${f.severity === 'error' ? 'Error' : f.severity === 'warning' ? 'Warning' : 'Note'}</span></div>${esc(findingWords(f, m))}</div>`).join('')}`;
  const focusH = 140 + (own ? Math.ceil(own.length / 46) * 22 : 22) + (s.code ? 22 : 0) + fs.length * 118 + 24;
  const fy = colTop + 22;
  items.push(`<div class="hd-card hd-focus" style="left:${xF}px;top:${fy}px;width:${focusW}px;height:${focusH}px">${focusHtml}</div>`);
  // Every line ends on the focus: none can cross another.
  const fyMid = fy + Math.min(focusH / 2, 60);
  const paths = edges
    .map((e) => {
      const colour = e.link === 'head' ? 'var(--added)' : e.link === 'base' ? 'var(--removed)' : 'var(--faint)';
      const dash = e.kind === 'type-reference' ? '2 4' : e.link === 'base' ? '6 4' : '';
      const [x1, y1, x2, y2] = e.side === 'left' ? [e.x, e.y, xF - 1, fyMid] : [xF + focusW + 1, fyMid, e.x, e.y];
      const dx = (x2 - x1) / 2;
      return `<path d="M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}" fill="none" stroke="${colour}" stroke-width="1.5" stroke-opacity="${e.faint ? 0.45 : 0.85}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
    })
    .join('');
  out.push(`<div class="hd-trail" style="left:${wx}px;top:${top}px;width:${ww}px">${trailHtml}<span class="hd-back hg-btn" style="padding:1px 10px">Back <span class="hg-kbd">Alt+←</span></span></div>`);
  out.push(`<svg width="${W}" height="${H}" style="position:absolute;left:0;top:0;overflow:visible">${paths}</svg>`);
  out.push(items.join(''));
  const footHtml = `<div class="hg-foot"><span class="hg-key"><svg width="26" height="8"><line x1="1" y1="4" x2="25" y2="4" stroke="var(--faint)" stroke-width="1.5"/></svg>calls, creates or reads</span><span class="hg-key"><svg width="26" height="8"><line x1="1" y1="4" x2="25" y2="4" stroke="var(--faint)" stroke-width="1.5" stroke-dasharray="2 4"/></svg>uses the type</span><span class="hg-key"><svg width="26" height="8"><line x1="1" y1="4" x2="25" y2="4" stroke="var(--added)" stroke-width="1.5"/></svg>added in this branch</span><span>Click a card to walk to it</span><span class="hg-toggles"><span class="hg-btn" style="padding:1px 10px">Whole graph</span></span></div>`;
  return { html: `<div class="hg-canvas">${out.join('')}</div>${footHtml}`, scale: 1, story, trail: t };
}

/** D's words for the panel: the same plain templates as its cards. */
export const D_WORDS = {
  what: plainWhat,
  who: plainWho,
  title: (f) => (f.severity === 'error' ? 'Error' : f.severity === 'warning' ? 'Warning' : 'Note'),
};
