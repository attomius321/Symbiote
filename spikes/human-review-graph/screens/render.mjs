// The three directions as HTML, drawn over the real page's canvas and panel (shoot.mjs): the
// app's own tokens and fonts, so only what a direction changes differs from today's screen.
//   A  Flow: three lanes read left to right, "Uses the change" → "The change" → "Used by it".
//   B  Sentences: today's grammar (files as boxes, one layout), each changed symbol saying what
//      changed and who it affects.
//   C  Paths: the change as rows, each a path from where it is entered through what changed,
//      riskiest first.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { CHANGE_WORD, changeKind, kindWord } from './model.mjs';
import { root } from './lib.mjs';

const dagre = createRequire(`${root}/packages/viewer/package.json`)('@dagrejs/dagre');

export const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const CSS = `
.hg-root{position:fixed;z-index:2147483000;box-sizing:border-box;background:var(--panel);border-radius:10px;outline:1px solid var(--line);outline-offset:-1px;overflow:hidden;color:var(--text);font-size:var(--size-body)}
.hg-canvas{position:absolute;left:1px;right:1px;top:1px;bottom:46px;background:var(--bg);overflow:hidden;border-radius:9px 9px 0 0}
.hg-world{position:absolute;left:0;top:0;transform-origin:0 0}
.hg-lane{position:absolute;top:0;box-sizing:border-box}
.hg-lane-mid{background:color-mix(in srgb,var(--text) 3%,transparent);border-left:1px solid var(--line);border-right:1px solid var(--line)}
.hg-lane-head{position:absolute;top:18px;left:16px;right:16px}
.hg-lane-title{font-size:var(--size-caps);font-weight:500;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.hg-lane-sub{font-size:var(--size-caption);color:var(--muted);margin-top:2px}
.hg-card{position:absolute;box-sizing:border-box;background:var(--panel);border:1px solid var(--line-2);border-radius:8px;padding:7px 10px;overflow:hidden}
.hg-card.sel{border-color:var(--accent);box-shadow:0 0 0 3px var(--selected)}
.hg-line{display:flex;align-items:center;gap:8px;min-width:0}
.hg-name{font:600 var(--size-small) var(--mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}
.hg-meta{font-size:var(--size-caption);color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.hg-sp{flex:1 1 auto}
.hg-ctx{background:var(--panel);border:1px dashed var(--line-2)}
.hg-ctx .hg-name{font-weight:400;color:var(--muted)}
.hg-more{background:transparent;border:1px dashed var(--line-2);color:var(--muted);font-size:var(--size-caption)}
.hg-more b{color:var(--text);font-weight:500}
.hg-link{color:var(--text);text-decoration:underline;text-decoration-color:var(--line-2);text-underline-offset:3px}
.hg-badge{flex:none;font-size:var(--size-caps);font-weight:500;line-height:1.5;padding:0 7px;border-radius:999px}
.hg-added{color:var(--added);background:color-mix(in srgb,var(--added) 14%,transparent)}
.hg-removed{color:var(--removed);background:color-mix(in srgb,var(--removed) 14%,transparent)}
.hg-modified,.hg-edited{color:var(--modified);background:color-mix(in srgb,var(--modified) 14%,transparent)}
.hg-moved{color:var(--moved);background:color-mix(in srgb,var(--moved) 14%,transparent)}
.hg-sev{flex:none;display:inline-flex;align-items:center;gap:4px;font-size:var(--size-caption);font-weight:600}
.hg-sev svg{width:14px;height:14px}
.hg-sev-warning{color:var(--warning)}.hg-sev-info{color:var(--info)}.hg-sev-error{color:var(--error)}
.hg-say{font-size:var(--size-small);line-height:1.35;color:var(--text);margin-top:3px;white-space:normal}
.hg-say .hg-who{color:var(--muted)}
.hg-code{font:var(--size-caption) var(--mono);color:var(--muted)}
.hg-code ins{text-decoration:none;color:var(--added)}.hg-code del{color:var(--removed)}
.hg-file{position:absolute;box-sizing:border-box;border:1px solid var(--line);border-radius:10px;background:color-mix(in srgb,var(--text) 2%,transparent)}
.hg-file-label{position:absolute;left:10px;top:7px;font:var(--size-caption) var(--mono);color:var(--muted);white-space:nowrap}
.hg-foot{position:absolute;left:0;right:0;bottom:0;height:45px;border-top:1px solid var(--line);display:flex;align-items:center;gap:18px;padding:0 14px;font-size:var(--size-caption);color:var(--muted);background:var(--panel);white-space:nowrap}
.hg-key{display:inline-flex;align-items:center;gap:6px}
.hg-key svg{flex:none}
.hg-toggles{margin-left:auto;display:flex;gap:16px}
.hg-toggle{display:inline-flex;align-items:center;gap:6px;color:var(--text)}
.hg-box{width:14px;height:14px;border-radius:4px;border:1px solid var(--edge);box-sizing:border-box;display:inline-grid;place-items:center}
.hg-box.on{background:var(--primary);border-color:var(--primary)}
.hg-kbd{font:var(--size-caps) var(--mono);color:var(--muted);background:var(--raised);border-radius:4px;padding:0 5px}
.hg-row{position:absolute;box-sizing:border-box;border-bottom:1px solid var(--line)}
.hg-row.sel{background:var(--selected)}
.hg-row-head{position:absolute;left:20px;top:12px;display:flex;align-items:center;gap:10px;font-size:var(--size-small);color:var(--muted);white-space:nowrap}
.hg-row-head b{color:var(--text);font-weight:600}
.hg-chips{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.hg-chip{font:var(--size-caption) var(--mono);color:var(--muted);background:var(--raised);border-radius:4px;padding:1px 6px;white-space:nowrap}
.hg-panel{position:fixed;z-index:2147483000;box-sizing:border-box;background:var(--panel);border-radius:10px;outline:1px solid var(--line);outline-offset:-1px;overflow:hidden;color:var(--text);font-size:var(--size-body)}
.hg-p-head{padding:12px 14px 10px;border-bottom:1px solid var(--line)}
.hg-p-title{display:flex;align-items:center;gap:8px}
.hg-p-title .hg-kind{font-size:var(--size-caps);font-weight:500;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
.hg-p-title .hg-pname{font:600 var(--size-body) var(--mono)}
.hg-p-where{font-size:var(--size-caption);color:var(--muted);margin-top:4px}
.hg-p-actions{display:flex;gap:8px;margin-top:10px}
.hg-btn{display:inline-flex;align-items:center;gap:6px;font-size:var(--size-small);font-weight:500;border:1px solid var(--line-2);background:var(--raised);border-radius:8px;padding:3px 10px}
.hg-sec{padding:12px 14px;border-bottom:1px solid var(--line)}
.hg-sec h4{margin:0 0 8px;font-size:var(--size-caps);font-weight:500;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);display:flex;gap:8px;align-items:center}
.hg-sec h4 .hg-n{font-family:var(--mono);background:var(--raised);border-radius:999px;padding:0 6px;text-transform:none;letter-spacing:0}
.hg-sub{font-size:var(--size-caption);color:var(--muted);margin:8px 0 4px}
.hg-li{display:flex;align-items:baseline;gap:8px;padding:3px 0;min-width:0}
.hg-li .hg-name{font-weight:500;flex:none;max-width:62%}
.hg-li .hg-verb{font-size:var(--size-caption);color:var(--muted);flex:none}
.hg-li .hg-meta{flex:1 1 auto}
.hg-finding{border-radius:8px;padding:9px 11px;font-size:var(--size-small);line-height:1.4}
.hg-finding.warning{background:color-mix(in srgb,var(--warning) 10%,transparent);border:1px solid color-mix(in srgb,var(--warning) 35%,transparent)}
.hg-finding.info{background:color-mix(in srgb,var(--info) 9%,transparent);border:1px solid color-mix(in srgb,var(--info) 30%,transparent)}
.hg-finding.error{background:color-mix(in srgb,var(--error) 10%,transparent);border:1px solid color-mix(in srgb,var(--error) 35%,transparent)}
.hg-finding .hg-ft{font-weight:600;display:flex;gap:6px;align-items:center;margin-bottom:2px}
.hg-pcode{margin:0;padding:8px 0;background:var(--bg);border-radius:8px;font:var(--size-code)/1.45 var(--mono);overflow:hidden}
.hg-pcode div{display:flex;gap:10px;padding:0 10px;white-space:pre}
.hg-pcode .ln{color:var(--faint);min-width:28px;text-align:right}
.hg-pcode .add{background:var(--added-ground)}
`;

export const SEV_ICON = {
  warning:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  error:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>',
};
export const SEVERITIES = ['error', 'warning', 'info'];

/** A finding's plain title (the glossary's): the rule as a person says it. */
export function findingTitle(f, node) {
  const type = node && (node.kind === 'interface' || node.kind === 'type');
  switch (f.rule) {
    case 'signature-changed':
      if (f.data?.compatibility === 'compatible') return type ? 'Shape changed, nothing to update' : 'Signature changed, nothing to update';
      return type ? 'Shape changed' : 'Signature changed';
    case 'removed-still-referenced':
      return 'Removed, still used';
    case 'orphan-added':
      return 'New, nothing uses it';
    case 'exported-api-changed':
      return 'Public API changed';
    default:
      return f.rule;
  }
}

/** A finding's plain words (the glossary's), from its data; the message's lists kept short. */
export function findingWords(f, m) {
  const d = f.data ?? {};
  const node = m.byId.get(f.symbol);
  const isType = node && (node.kind === 'interface' || node.kind === 'type');
  if (f.rule === 'signature-changed') {
    const prod = d.callers - (d.tests ?? 0);
    const untouched = d.untouched - (d.untouchedTests ?? 0);
    const place = isType ? 'places that use it' : 'callers';
    if (d.compatibility === 'compatible')
      return `The change is compatible: none of the ${prod} ${place} has to change.`;
    if (d.compatibility === 'additive')
      return `It gained required parts: code that creates one must add them (${prod} ${place}).`;
    if (untouched === 0)
      return prod === 1 ? `Its one ${isType ? 'user' : 'caller'} was edited here.` : `All ${prod} ${place} were edited here.`;
    const names = f.related
      .slice(0, untouched)
      .slice(0, 5)
      .map((id) => m.nameOf(m.byId.get(id) ?? { id, kind: 'x' }));
    return `${untouched} of the ${prod} ${place} were not edited here: ${names.join(', ')}${untouched > 5 ? ` and ${untouched - 5} more` : ''}. Check that they still fit.`;
  }
  return f.message;
}

export const sevOf = (m, id) => {
  const fs = m.findings.get(id) ?? [];
  for (const s of SEVERITIES) {
    const n = fs.filter((f) => f.severity === s).length;
    if (n) return { severity: s, count: fs.length, f: fs.find((f) => f.severity === s) };
  }
  return null;
};

const sevMark = (m, id) => {
  const s = sevOf(m, id);
  return s
    ? `<span class="hg-sev hg-sev-${s.severity}">${SEV_ICON[s.severity]}${s.count}</span>`
    : '';
};

export const badge = (node) => {
  const k = changeKind(node);
  return k ? `<span class="hg-badge hg-${k}">${CHANGE_WORD[k]}</span>` : '';
};

const shortFile = (m, id) => m.base(m.fileOf(id));

// ---------------------------------------------------------------- edges

const ARROW = (id, colour) =>
  `<marker id="${id}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L8 4 L0 8 z" fill="${colour}"/></marker>`;

function edgeStyle(e) {
  const colour = e.side === 'head' ? 'var(--added)' : e.side === 'base' ? 'var(--removed)' : 'var(--faint)';
  const dash = e.kind === 'type-reference' ? '2 4' : e.side === 'base' ? '6 4' : '';
  const marker = e.side === 'head' ? 'a-add' : e.side === 'base' ? 'a-rem' : 'a-keep';
  return { colour, dash, marker, opacity: e.side === 'both' ? 0.75 : 0.95 };
}

function svgEdges(edges, w, h) {
  const paths = edges
    .map((e) => {
      const s = edgeStyle(e);
      let d;
      if (e.points && e.points.length > 2) {
        const p = e.points;
        d = `M${p[0].x} ${p[0].y}`;
        for (let i = 1; i < p.length - 1; i++) {
          const mx = (p[i].x + p[i + 1].x) / 2;
          const my = (p[i].y + p[i + 1].y) / 2;
          d += ` Q${p[i].x} ${p[i].y} ${i === p.length - 2 ? `${p[i + 1].x} ${p[i + 1].y}` : `${mx} ${my}`}`;
        }
      } else {
        const dx = Math.max(30, (e.x2 - e.x1) / 2);
        d = `M${e.x1} ${e.y1} C${e.x1 + dx} ${e.y1} ${e.x2 - dx} ${e.y2} ${e.x2} ${e.y2}`;
      }
      return `<path d="${d}" fill="none" stroke="${s.colour}" stroke-width="1.5" stroke-opacity="${s.opacity}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''} marker-end="url(#${s.marker})"/>`;
    })
    .join('');
  return `<svg width="${w}" height="${h}" style="position:absolute;left:0;top:0;overflow:visible"><defs>${ARROW('a-add', 'var(--added)')}${ARROW('a-rem', 'var(--removed)')}${ARROW('a-keep', 'var(--faint)')}</defs>${paths}</svg>`;
}

function foot(keys, toggles) {
  const line = (colour, dash) =>
    `<svg width="26" height="8"><line x1="1" y1="4" x2="25" y2="4" stroke="${colour}" stroke-width="1.5"${dash ? ` stroke-dasharray="${dash}"` : ''}/></svg>`;
  const KEYS = {
    uses: `<span class="hg-key">${line('var(--faint)')}calls, creates or reads →</span>`,
    type: `<span class="hg-key">${line('var(--faint)', '2 4')}uses the type →</span>`,
    added: `<span class="hg-key">${line('var(--added)')}added in this branch</span>`,
    removed: `<span class="hg-key">${line('var(--removed)', '6 4')}removed in this branch</span>`,
  };
  const box = (on) =>
    `<span class="hg-box${on ? ' on' : ''}">${on ? '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--primary-text)" stroke-width="3.5"><path d="M20 6 9 17l-5-5"/></svg>' : ''}</span>`;
  return `<div class="hg-foot">${keys.map((k) => KEYS[k]).join('')}<span class="hg-toggles">${toggles
    .map(([label, on, key]) => `<span class="hg-toggle">${box(on)}${label}${key ? ` <span class="hg-kbd">${key}</span>` : ''}</span>`)
    .join('')}</span></div>`;
}

/** Scales a world into the canvas: no larger than 1, centred, its top-left kept in view. */
function fit(world, area, minScale = 0.5, maxScale = 1) {
  const scale = Math.max(minScale, Math.min(maxScale, (area.w - 32) / world.w, (area.h - 24) / world.h));
  const x = Math.max(16, (area.w - world.w * scale) / 2);
  const y = Math.max(0, (area.h - world.h * scale) / 2);
  return { scale, x, y };
}

// ---------------------------------------------------------------- A: lanes

const A = { cardW: 236, cardH: 58, ctxW: 230, ctxH: 44, lane: 64, top: 74 };

/** Which changed symbols a view draws: all of the change, or one and its changed neighbours. */
function middleSet(m, focusId) {
  if (!focusId) return m.prod;
  const ids = new Set([focusId]);
  const l = m.links(focusId);
  for (const r of [...l.users, ...l.typeUsers, ...l.uses, ...l.typeUses])
    if (r.node.status !== 'unchanged' && m.prod.includes(r.node)) ids.add(r.node.id);
  return m.prod.filter((n) => ids.has(n.id));
}

/** Links between drawn changed symbols (both ways looked up once). */
function middleEdges(m, mid) {
  const ids = new Set(mid.map((n) => n.id));
  const out = [];
  for (const n of mid) {
    const l = m.links(n.id);
    for (const r of [...l.uses, ...l.typeUses])
      if (ids.has(r.node.id)) out.push({ from: n.id, to: r.node.id, kind: r.kind, side: r.side });
  }
  return out;
}

/** Context lanes: unchanged code that uses a drawn change (left), and that it uses (right). */
function contextSides(m, mid, { cap = 10, capRight = cap, focusId = null } = {}) {
  const left = new Map();
  const right = new Map();
  for (const n of mid) {
    const l = m.links(n.id);
    const isType = n.kind === 'interface' || n.kind === 'type';
    const users = isType ? [...l.users, ...l.typeUsers] : l.users;
    for (const r of users)
      if (r.node.status === 'unchanged' && r.side !== 'base') {
        const was = left.get(r.node.id) ?? { node: r.node, to: [] };
        was.to.push({ id: n.id, kind: r.kind, side: r.side });
        left.set(r.node.id, was);
      }
    if (focusId && n.id !== focusId) continue;
    for (const r of l.uses)
      if (r.node.status === 'unchanged' && r.side !== 'base') {
        const was = right.get(r.node.id) ?? { node: r.node, from: [] };
        was.from.push({ id: n.id, kind: r.kind, side: r.side });
        right.set(r.node.id, was);
      }
  }
  // A finding's untouched users first: they are what the reviewer must check.
  const related = new Set(mid.flatMap((n) => (m.findings.get(n.id) ?? []).flatMap((f) => f.related)));
  const rank = (c) => (related.has(c.node.id) ? 0 : 1) + (/(^|\/)(test|e2e)\/|\.test\./.test(c.node.id) ? 2 : 0);
  const sorted = (map) => [...map.values()].sort((a, b) => rank(a) - rank(b));
  const l = sorted(left);
  const r = sorted(right);
  return {
    left: l.slice(0, cap),
    leftMore: l.slice(cap),
    right: r.slice(0, capRight),
    rightMore: r.slice(capRight),
  };
}

export function directionA(m, { focusId = null, pickId = null, area }) {
  const mid = middleSet(m, focusId);
  // Around one symbol, only its own links: what changed and uses it, it, what it uses.
  const edges = middleEdges(m, mid).filter((e) => !focusId || e.from === focusId || e.to === focusId);
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: 'LR', nodesep: 16, ranksep: A.lane, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of mid) g.setNode(n.id, { width: A.cardW, height: A.cardH });
  edges.forEach((e, i) => g.setEdge(e.from, e.to, {}, `e${i}`));
  dagre.layout(g);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of mid) {
    const p = g.node(n.id);
    minX = Math.min(minX, p.x - A.cardW / 2);
    maxX = Math.max(maxX, p.x + A.cardW / 2);
    minY = Math.min(minY, p.y - A.cardH / 2);
    maxY = Math.max(maxY, p.y + A.cardH / 2);
  }
  const ctx = contextSides(m, mid, { focusId, cap: focusId ? 9 : 8, capRight: focusId ? 9 : 5 });
  const laneL = { x: 0, w: A.ctxW + 48 };
  const midX = laneL.w + 48;
  const midW = maxX - minX;
  const laneM = { x: laneL.w, w: midW + 96 };
  const laneR = { x: laneM.x + laneM.w, w: A.ctxW + 48 };
  const pos = new Map();
  for (const n of mid) {
    const p = g.node(n.id);
    pos.set(n.id, { x: p.x - minX + midX - A.cardW / 2, y: p.y - minY + A.top, w: A.cardW, h: A.cardH });
  }
  const midH = maxY - minY;
  // Context in its lane, in the order of what it links to, centred on the middle.
  const place = (list, more, x, key) => {
    const bary = (c) => {
      const ys = c[key].map((t) => pos.get(t.id)?.y ?? 0);
      return ys.reduce((a, b) => a + b, 0) / ys.length;
    };
    list.sort((a, b) => bary(a) - bary(b));
    const n = list.length + (more.length ? 1 : 0);
    const h = n * A.ctxH + (n - 1) * 12;
    let y = A.top + Math.max(0, (midH - h) / 2);
    const out = [];
    for (const c of list) {
      out.push({ ...c, x, y, w: A.ctxW, h: A.ctxH });
      y += A.ctxH + 12;
    }
    const moreBox = more.length ? { x, y, w: A.ctxW, h: A.ctxH + 8, items: more } : null;
    return { out, moreBox, bottom: y + (moreBox ? A.ctxH + 8 : 0) };
  };
  const L = place(ctx.left, ctx.leftMore, laneL.x + 24, 'to');
  const R = place(ctx.right, ctx.rightMore, laneR.x + 24, 'from');
  const worldH = Math.max(A.top + midH, L.bottom, R.bottom) + 40;
  const worldW = laneR.x + laneR.w;
  const lines = [];
  for (const e of edges) {
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    const pts = g.edge({ v: e.from, w: e.to, name: `e${edges.indexOf(e)}` })?.points;
    if (pts && pts.length > 2) {
      const shift = (p) => ({ x: p.x - minX + midX, y: p.y - minY + A.top });
      const p = pts.map(shift);
      p[0] = { x: a.x + a.w, y: a.y + a.h / 2 };
      p[p.length - 1] = { x: b.x - 2, y: b.y + b.h / 2 };
      lines.push({ ...e, points: p });
    } else lines.push({ ...e, x1: a.x + a.w, y1: a.y + a.h / 2, x2: b.x - 2, y2: b.y + b.h / 2 });
  }
  for (const c of L.out)
    for (const t of c.to) {
      const b = pos.get(t.id);
      lines.push({ kind: t.kind, side: t.side, x1: c.x + c.w, y1: c.y + c.h / 2, x2: b.x - 2, y2: b.y + b.h / 2 });
    }
  for (const c of R.out)
    for (const t of c.from) {
      const a = pos.get(t.id);
      lines.push({ kind: t.kind, side: t.side, x1: a.x + a.w, y1: a.y + a.h / 2, x2: c.x - 2, y2: c.y + c.h / 2 });
    }
  const f = fit({ w: worldW, h: worldH }, area, 0.6, 1.25);
  const card = (n) => {
    const p = pos.get(n.id);
    return `<div class="hg-card${n.id === pickId ? ' sel' : ''}" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px">
      <div class="hg-line"><span class="hg-name">${esc(m.nameOf(n))}</span><span class="hg-sp"></span>${sevMark(m, n.id)}${badge(n)}</div>
      <div class="hg-meta" style="margin-top:4px">${esc(kindWord(n))} · ${esc(shortFile(m, n.id))}</div></div>`;
  };
  const ctxCard = (c) =>
    `<div class="hg-card hg-ctx" style="left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px;padding:4px 10px">
      <div class="hg-name">${esc(m.nameOf(c.node))}</div><div class="hg-meta" style="font-size:var(--size-caps)">${esc(kindWord(c.node))}${c.node.kind === 'module' ? '' : ` · ${esc(shortFile(m, c.node.id))}`}</div></div>`;
  const moreCard = (b, side) => {
    if (!b) return '';
    const files = new Set(b.items.map((c) => m.fileOf(c.node.id))).size;
    const calls = b.items.every((c) => (c.to ?? c.from).every((t) => t.kind === 'call' || t.kind === 'new'));
    const word = side === 'left' ? (calls ? 'more callers' : 'more call or use it') : calls ? 'more it calls' : 'more it calls or uses';
    return `<div class="hg-card hg-more" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px">
      <div><b>${b.items.length} ${word}</b></div><div style="margin-top:4px">in ${files} ${files === 1 ? 'file' : 'files'} · <span class="hg-link">Show all</span></div></div>`;
  };
  // The lanes in the canvas's own space: full height, their heads at its top.
  const lane = (l, title, sub, mid) =>
    `<div class="hg-lane${mid ? ' hg-lane-mid' : ''}" style="left:${f.x + l.x * f.scale}px;width:${l.w * f.scale}px;height:100%"><div class="hg-lane-head"><div class="hg-lane-title">${title}</div><div class="hg-lane-sub">${sub}</div></div></div>`;
  const testsLine = testFold(m);
  const focusName = focusId ? esc(m.nameOf(m.byId.get(focusId))) : null;
  const lanes = `${lane(laneL, focusId ? `Calls or uses ${focusName}` : 'Calls or uses the change', 'Not changed in this branch')}
    ${lane(laneM, focusId ? `Changed, around ${focusName}` : 'Changed in this branch', focusId ? `${mid.length} of ${m.prod.length} changed symbols · ${testsLine}` : `${m.prod.length} changed symbols · ${testsLine}`, true)}
    ${lane(laneR, focusId ? `${focusName} calls or uses` : 'The change calls or uses', 'Not changed in this branch')}`;
  const world = `<div class="hg-world" style="width:${worldW}px;height:${worldH}px;transform:translate(${f.x}px,${f.y}px) scale(${f.scale})">
    ${svgEdges(lines, worldW, worldH)}
    ${mid.map(card).join('')}${L.out.map(ctxCard).join('')}${R.out.map(ctxCard).join('')}
    ${moreCard(L.moreBox, 'left')}${moreCard(R.moreBox, 'right')}
  </div>`;
  return {
    html: `<div class="hg-canvas">${lanes}${world}</div>${foot(['uses', 'type', 'added', 'removed'], [['Only its links', !!focusId, 'f'], ['Unchanged code', true], ['Type uses', true]])}`,
    scale: f.scale,
  };
}

/** Tests and stylesheets changed with the code, folded: "tests: 9 in card-moves.spec.ts". */
export function testFold(m) {
  const t = [...m.tests.values()].reduce((a, l) => a + l.length, 0);
  const s = [...m.styles.values()].reduce((a, l) => a + l.length, 0);
  const parts = [];
  if (t) parts.push(`tests: ${t} changed in ${m.tests.size} ${m.tests.size === 1 ? 'file' : 'files'}`);
  if (s) parts.push(`CSS: ${s} rules in ${m.styles.size} ${m.styles.size === 1 ? 'file' : 'files'}`);
  return parts.join(' · ') || 'no tests changed';
}

// ---------------------------------------------------------------- B: sentences

const B = { cardW: 300, ctxW: 220, ctxH: 44 };

/** A signature's change as code: `number` → `Place` (2 places), adds `hive?: …`, drops `…`. */
export function codeWords(c) {
  const times = c.times > 1 ? ` <span style="font-family:var(--sans,inherit)">(${c.times} places)</span>` : '';
  if (!c.was) return `adds <ins>${esc(c.now.replace(/^, /, ''))}</ins>${times}`;
  if (!c.now) return `drops <del>${esc(c.was.replace(/^, /, ''))}</del>${times}`;
  return `<del>${esc(c.was)}</del> → <ins>${esc(c.now)}</ins>${times}`;
}

function sentenceHtml(m, n, { short = false } = {}) {
  const s = m.sentence(n);
  const code = s.code ? `<div class="hg-code" style="margin-top:3px">${codeWords(s.code)}</div>` : '';
  return `<div class="hg-say">${esc(s.what)}${short ? '' : ` <span class="hg-who">${esc(s.who)}</span>`}</div>${short ? '' : code}`;
}

const sentenceHeight = (m, n) => {
  const s = m.sentence(n);
  const chars = s.what.length + 1 + s.who.length;
  const lines = Math.ceil(chars / 36);
  const f = (m.findings.get(n.id) ?? []).length ? 22 : 0;
  return 36 + lines * 19 + (s.code ? 20 : 0) + f + 6;
};

export function directionB(m, { focusId = null, pickId = null, area }) {
  const mid = middleSet(m, focusId);
  const edges = middleEdges(m, mid);
  const ctx = contextSides(m, mid, { focusId, cap: focusId ? 4 : 4, capRight: focusId ? 3 : 0 });
  // Today's grammar: one layout of symbols to order them, then files as boxes, each its symbols
  // in a column (as the viewer nests them), laid out by the links between files.
  const ctxNodes = [...ctx.left, ...ctx.right].filter(
    (c, i, a) => a.findIndex((d) => d.node.id === c.node.id) === i && !mid.includes(c.node),
  );
  const all = [...edges];
  for (const c of ctx.left) for (const t of c.to) all.push({ from: c.node.id, to: t.id, kind: t.kind, side: t.side });
  for (const c of ctx.right) for (const t of c.from) all.push({ from: t.id, to: c.node.id, kind: t.kind, side: t.side });
  const more = [];
  const anchor = focusId ?? mid[0].id;
  if (ctx.leftMore.length) more.push({ id: 'more:left', items: ctx.leftMore, side: 'left' });
  if (ctx.rightMore.length) more.push({ id: 'more:right', items: ctx.rightMore, side: 'right' });
  for (const b of more)
    all.push(b.side === 'left' ? { from: b.id, to: anchor, kind: 'call', side: 'both' } : { from: anchor, to: b.id, kind: 'call', side: 'both' });
  const sizes = new Map();
  for (const n of mid) sizes.set(n.id, { w: B.cardW, h: sentenceHeight(m, n) });
  for (const c of ctxNodes) sizes.set(c.node.id, { w: B.ctxW, h: B.ctxH });
  for (const b of more) sizes.set(b.id, { w: B.ctxW, h: 58 });
  const order = new dagre.graphlib.Graph({ multigraph: true });
  order.setGraph({ rankdir: 'LR', nodesep: 10, ranksep: 40 });
  order.setDefaultEdgeLabel(() => ({}));
  for (const [id, sz] of sizes) order.setNode(id, { width: sz.w, height: sz.h });
  all.forEach((e, i) => order.setEdge(e.from, e.to, {}, `e${i}`));
  dagre.layout(order);
  const fileKey = (id) => (id.startsWith('more:') ? id : m.fileOf(id));
  const files = new Map();
  for (const id of sizes.keys()) {
    const k = fileKey(id);
    if (!files.has(k)) files.set(k, []);
    files.get(k).push(id);
  }
  const PAD = { top: 32, side: 12, bottom: 12, gap: 10 };
  const fg = new dagre.graphlib.Graph({ multigraph: true });
  fg.setGraph({ rankdir: 'LR', nodesep: 24, ranksep: 64, marginx: 16, marginy: 16 });
  fg.setDefaultEdgeLabel(() => ({}));
  const boxSize = new Map();
  for (const [k, ids] of files) {
    ids.sort((a, b) => order.node(a).y - order.node(b).y);
    const boxed = !k.startsWith('more:');
    const w = Math.max(...ids.map((id) => sizes.get(id).w)) + (boxed ? 2 * PAD.side : 0);
    const h = ids.reduce((t, id) => t + sizes.get(id).h, 0) + (ids.length - 1) * PAD.gap + (boxed ? PAD.top + PAD.bottom : 0);
    boxSize.set(k, { w, h, boxed });
    fg.setNode(k, { width: w, height: h });
  }
  const seenPairs = new Set();
  for (const e of all) {
    const a = fileKey(e.from);
    const b = fileKey(e.to);
    if (a === b || seenPairs.has(`${a}>${b}`)) continue;
    seenPairs.add(`${a}>${b}`);
    fg.setEdge(a, b, {}, `${a}>${b}`);
  }
  dagre.layout(fg);
  const pos = new Map();
  const boxes = [];
  for (const [k, ids] of files) {
    const p = fg.node(k);
    const sz = boxSize.get(k);
    const x0 = p.x - sz.w / 2;
    let y = p.y - sz.h / 2 + (sz.boxed ? PAD.top : 0);
    if (sz.boxed)
      boxes.push(`<div class="hg-file" style="left:${x0}px;top:${p.y - sz.h / 2}px;width:${sz.w}px;height:${sz.h}px"><span class="hg-file-label">${esc(k.replace(/^packages\//, ''))}</span></div>`);
    for (const id of ids) {
      const s2 = sizes.get(id);
      pos.set(id, { x: x0 + (sz.boxed ? PAD.side : 0), y, w: s2.w, h: s2.h });
      y += s2.h + PAD.gap;
    }
  }
  const gg = fg.graph();
  const worldW = gg.width;
  const worldH = gg.height;
  const lines = all.map((e) => {
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    return { ...e, x1: a.x + a.w, y1: a.y + a.h / 2, x2: b.x - 2, y2: b.y + b.h / 2 };
  });
  const f = fit({ w: worldW, h: worldH }, area, 0.6, 1.25);
  const cards = mid
    .map((n) => {
      const p = pos.get(n.id);
      const sv = sevOf(m, n.id);
      return `<div class="hg-card${n.id === pickId ? ' sel' : ''}" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px">
        <div class="hg-line"><span class="hg-name">${esc(m.nameOf(n))}</span><span class="hg-meta">${esc(kindWord(n))}</span><span class="hg-sp"></span>${badge(n)}</div>
        ${sentenceHtml(m, n)}${sv ? `<div class="hg-sev hg-sev-${sv.severity}" style="margin-top:4px">${SEV_ICON[sv.severity]}${esc(findingTitle(sv.f, n))}</div>` : ''}</div>`;
    })
    .join('');
  const ctxCards = ctxNodes
    .map((c) => {
      const p = pos.get(c.node.id);
      return `<div class="hg-card hg-ctx" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px;padding:4px 10px"><div class="hg-name">${esc(m.nameOf(c.node))}</div><div class="hg-meta" style="font-size:var(--size-caps)">${esc(kindWord(c.node))} · not changed</div></div>`;
    })
    .join('');
  const moreCards = more
    .map((b) => {
      const p = pos.get(b.id);
      const nf = new Set(b.items.map((c) => m.fileOf(c.node.id))).size;
      const calls = b.items.every((c) => (c.to ?? c.from).every((t) => t.kind === 'call' || t.kind === 'new'));
      const word = b.side === 'left' ? (calls ? 'more callers' : 'more call or use it') : calls ? 'more it calls' : 'more it calls or uses';
      return `<div class="hg-card hg-more" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px"><div><b>${b.items.length} ${word}</b></div><div style="margin-top:4px">in ${nf} ${nf === 1 ? 'file' : 'files'}, not changed · <span class="hg-link">Show</span></div></div>`;
    })
    .join('');
  const world = `<div class="hg-world" style="width:${worldW}px;height:${worldH}px;transform:translate(${f.x}px,${f.y}px) scale(${f.scale})">${boxes.join('')}${svgEdges(lines, worldW, worldH)}${cards}${ctxCards}${moreCards}</div>`;
  return {
    html: `<div class="hg-canvas">${world}</div>${foot(['uses', 'type', 'added', 'removed'], [['Only its links', !!focusId, 'f'], ['Unchanged code', true], ['Type uses', true]])}`,
    scale: f.scale,
  };
}

// ---------------------------------------------------------------- C: paths

const C = { stepW: 236, stepH: 74, gapX: 40, gapY: 12, entryW: 196, head: 44, pad: 18, perCol: 6 };

/** Rows: a path tree from each start, a changed type with a finding, then the folded rest. */
export function pathRows(m) {
  const isType = (n) => n.kind === 'interface' || n.kind === 'type';
  const prodIds = new Set(m.prod.map((n) => n.id));
  const kids = new Map();
  const used = new Set();
  for (const n of m.prod) {
    if (isType(n)) continue;
    const to = m
      .links(n.id)
      .uses.filter((r) => prodIds.has(r.node.id) && !isType(r.node) && r.side !== 'base')
      .map((r) => r.node);
    kids.set(n.id, to);
    for (const t of to) used.add(t.id);
  }
  const starts = m.prod.filter((n) => !isType(n) && !used.has(n.id));
  const rows = [];
  for (const s of starts) {
    // A tree, each symbol once in its row (its first place).
    const seen = new Set([s.id]);
    const cols = [[s]];
    const parent = new Map();
    for (let d = 0; d < 4; d++) {
      const next = [];
      for (const n of cols[d])
        for (const k of kids.get(n.id) ?? [])
          if (!seen.has(k.id)) {
            seen.add(k.id);
            parent.set(k.id, n.id);
            next.push(k);
          }
      if (!next.length) break;
      cols.push(next);
    }
    // A column shows its first few; the rest fold into a count under it.
    const hidden = cols.map((c) => c.slice(C.perCol));
    for (let i = 0; i < cols.length; i++) cols[i] = cols[i].slice(0, C.perCol);
    const steps = cols.flat();
    const types = new Map();
    for (const n of steps)
      for (const r of m.links(n.id).typeUses)
        if (prodIds.has(r.node.id)) types.set(r.node.id, r.node);
    const l = m.links(s.id);
    const entries = l.users.filter((r) => r.node.status === 'unchanged' && r.side !== 'base');
    const risk = Math.min(...steps.map((n) => SEVERITIES.indexOf(sevOf(m, n.id)?.severity ?? 'none')).map((i) => (i < 0 ? 9 : i)));
    rows.push({ kind: 'path', start: s, cols, hidden, parent, steps, types: [...types.values()], entries, risk });
  }
  for (const n of m.prod.filter(isType)) {
    const s = sevOf(m, n.id);
    if (!s || s.f.data?.compatibility === 'compatible' || s.severity === 'info') continue;
    const related = new Set(s.f.related);
    const l = m.links(n.id);
    const entries = [...l.users, ...l.typeUsers].filter(
      (r, i, a) =>
        related.has(r.node.id) &&
        r.node.status === 'unchanged' &&
        !/(^|\/)(test|e2e)\/|\.test\.|\.spec\./.test(r.node.id) &&
        a.findIndex((q) => q.node.id === r.node.id) === i,
    );
    rows.push({ kind: 'type', start: n, cols: [[n]], hidden: [[]], parent: new Map(), steps: [n], types: [], entries, risk: SEVERITIES.indexOf(s.severity) });
  }
    // A finding's own row first at its severity: the view opens on the riskiest finding, as V109.
  const kindRank = (r) => (r.kind === 'type' ? 0 : 1);
  rows.sort((a, b) => a.risk - b.risk || kindRank(a) - kindRank(b) || b.steps.length - a.steps.length);
  const reached = new Set(rows.flatMap((r) => [...r.steps, ...r.types].map((n) => n.id)));
  const restTypes = m.prod.filter((n) => isType(n) && !reached.has(n.id));
  return { rows, restTypes };
}

export function directionC(m, { pickId = null, area }) {
  const { rows, restTypes } = pathRows(m);
  const out = [];
  let y = 0;
  const W = area.w;
  for (const row of rows) {
    const heights = row.cols.map((c, i) => c.length * C.stepH + (c.length - 1) * C.gapY + (row.hidden[i]?.length ? 34 : 0));
    const entryN = Math.min(row.entries.length, 3) + (row.entries.length > 3 ? 1 : 0);
    const entryH = Math.max(1, entryN) * 34 + (Math.max(1, entryN) - 1) * 8;
    const bodyH = Math.max(...heights, entryH);
    const typesH = row.types.length ? 34 : 0;
    const h = C.head + bodyH + typesH + C.pad;
    out.push({ row, y, h, bodyH });
    y += h;
    if (y > area.h + 400) break;
  }
  const html = [];
  for (const { row, y: ry, h, bodyH } of out) {
    const sel = row.steps.some((n) => n.id === pickId);
    const changedN = row.steps.length + row.hidden.flat().length + row.types.length;
    const worst = row.steps.map((n) => sevOf(m, n.id)).filter(Boolean);
    const entryName = row.entries.length ? m.nameOf(row.entries[0].node) : null;
    const title =
      row.kind === 'type'
        ? `<b>${esc(m.nameOf(row.start))}</b> · its shape changed; ${row.entries.length} places that use it were not edited`
        : `<b>${esc(m.nameOf(row.start))}</b> · ${entryName ? `called from ${esc(entryName)}${row.entries.length > 1 ? ` and ${row.entries.length - 1} more` : ''}` : 'nothing unchanged calls it'}`;
    const sevs = SEVERITIES.map((s) => [s, worst.filter((w) => w.severity === s).length]).filter(([, n]) => n);
    const items = [];
    const x0 = 20;
    const bodyTop = ry + C.head;
    // Entries: unchanged code the path is entered from.
    const ents = row.entries.slice(0, 3);
    const entryBlock = ents.length + (row.entries.length > 3 ? 1 : 0);
    let ey = bodyTop + (bodyH - (entryBlock * 34 + (entryBlock - 1) * 8)) / 2;
    const entryPos = [];
    for (const r of ents) {
      items.push(`<div class="hg-card hg-ctx" style="left:${x0}px;top:${ey}px;width:${C.entryW}px;height:34px;padding:6px 10px"><div class="hg-line"><span class="hg-name">${esc(m.nameOf(r.node))}</span><span class="hg-meta" style="font-size:var(--size-caps)">not changed</span></div></div>`);
      entryPos.push(ey + 17);
      ey += 42;
    }
    if (row.entries.length > 3)
      items.push(`<div class="hg-card hg-more" style="left:${x0}px;top:${ey}px;width:${C.entryW}px;height:34px;padding:7px 10px"><b>${row.entries.length - 3} more</b>, not changed · <span class="hg-link">Show</span></div>`);
    if (!ents.length)
      items.push(`<div class="hg-meta" style="position:absolute;left:${x0}px;top:${bodyTop + bodyH / 2 - 10}px;width:${C.entryW}px">nothing unchanged uses it</div>`);
    // Steps by column; a step's parent on its left.
    const pos = new Map();
    row.cols.forEach((col, ci) => {
      const ch = col.length * C.stepH + (col.length - 1) * C.gapY + (row.hidden[ci]?.length ? 34 : 0);
      let sy = bodyTop + (bodyH - ch) / 2;
      const sx = x0 + C.entryW + C.gapX + ci * (C.stepW + C.gapX);
      for (const n of col) {
        pos.set(n.id, { x: sx, y: sy });
        const s = m.sentence(n);
        const sv = sevOf(m, n.id);
        items.push(`<div class="hg-card${n.id === pickId ? ' sel' : ''}" style="left:${sx}px;top:${sy}px;width:${C.stepW}px;height:${C.stepH}px">
          <div class="hg-line"><span class="hg-name">${esc(m.nameOf(n))}</span><span class="hg-sp"></span>${sevMark(m, n.id)}${badge(n)}</div>
          <div class="hg-say" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.what)}</div>
          <div class="hg-meta">${esc(s.who)}</div></div>`);
        sy += C.stepH + C.gapY;
      }
      const more = row.hidden[ci] ?? [];
      if (more.length)
        items.push(`<div class="hg-card hg-more" style="left:${sx}px;top:${sy}px;width:${C.stepW}px;height:30px;padding:5px 10px"><b>${more.length} more</b> called from here · <span class="hg-link">Show</span></div>`);
    });
    const lines = [];
    for (const n of row.steps) {
      const p = pos.get(n.id);
      const par = row.parent.get(n.id);
      if (par && pos.has(par)) {
        const q = pos.get(par);
        lines.push({ kind: 'call', side: 'both', x1: q.x + C.stepW, y1: q.y + C.stepH / 2, x2: p.x - 2, y2: p.y + C.stepH / 2 });
      }
    }
    const s0 = pos.get(row.start.id);
    for (const ey2 of entryPos)
      lines.push({ kind: 'call', side: 'both', x1: x0 + C.entryW, y1: ey2, x2: s0.x - 2, y2: s0.y + C.stepH / 2 });
    const typeLine = row.types.length
      ? `<div class="hg-chips" style="position:absolute;left:${x0 + C.entryW + C.gapX}px;top:${bodyTop + bodyH + 8}px;flex-wrap:nowrap"><span class="hg-meta">Types it uses that changed:</span>${row.types
          .slice(0, 6)
          .map((t) => `<span class="hg-chip">${esc(m.nameOf(t))} · ${CHANGE_WORD[changeKind(t)]}</span>`)
          .join('')}${row.types.length > 6 ? `<span class="hg-meta">and ${row.types.length - 6} more</span>` : ''}</div>`
      : '';
    html.push(`<div class="hg-row${sel ? ' sel' : ''}" style="left:0;top:${ry}px;width:${W}px;height:${h}px"></div>
      <div class="hg-row-head" style="top:${ry + 13}px">${title}${row.kind === 'type' ? '' : `<span>· ${changedN} changed</span>`}${sevs
        .map(([s, n]) => `<span class="hg-sev hg-sev-${s}">${SEV_ICON[s]}${n}</span>`)
        .join('')}</div>
      ${svgEdges(lines, W, ry + h)}${items.join('')}${typeLine}`);
  }
  // Tests and stylesheets changed with the code: a row each, folded to their names.
  const folds = [
    ...[...m.tests].map(([file, list]) => ({ title: `Tests in <b>${esc(m.base(file))}</b>`, list })),
    ...[...m.styles].map(([file, list]) => ({ title: `CSS rules in <b>${esc(m.base(file))}</b>`, list })),
  ];
  for (const fold of folds) {
    if (y > area.h) break;
    const kinds = {};
    for (const n of fold.list) kinds[CHANGE_WORD[changeKind(n)]] = (kinds[CHANGE_WORD[changeKind(n)]] ?? 0) + 1;
    const words = Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(', ');
    html.push(`<div class="hg-row" style="left:0;top:${y}px;width:${W}px;height:84px"></div>
      <div class="hg-row-head" style="top:${y + 13}px">${fold.title}<span>· ${words}</span></div>
      <div class="hg-chips" style="position:absolute;left:20px;right:20px;top:${y + 44}px">${fold.list
        .slice(0, 14)
        .map((n) => `<span class="hg-chip">${esc(m.nameOf(n))}</span>`)
        .join('')}${fold.list.length > 14 ? `<span class="hg-meta">and ${fold.list.length - 14} more</span>` : ''}</div>`);
    y += 84;
  }
  const shown = out.length;
  const tail = [];
  if (rows.length > shown) tail.push(`${rows.length - shown} more paths below`);
  if (restTypes.length) tail.push(`${restTypes.length} types changed on no path: ${restTypes.slice(0, 4).map((t) => m.nameOf(t)).join(', ')}${restTypes.length > 4 ? '…' : ''}`);
  const head = `<div style="position:absolute;left:0;right:0;top:0;height:40px;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:14px;padding:0 20px;font-size:var(--size-small);color:var(--muted);background:var(--panel)"><b style="color:var(--text);font-weight:600">${rows.length} ${rows.length === 1 ? 'path' : 'paths'} through the change</b><span>riskiest first · each read left to right: where it is entered, then what changed, in the order it is called</span></div>`;
  return {
    html: `<div class="hg-canvas">${head}<div style="position:absolute;left:0;right:0;top:41px;bottom:0;overflow:hidden">${html.join('')}</div></div>
      <div class="hg-foot"><span>${esc(tail.join(' · ') || 'Every changed symbol is on a row above')}</span><span class="hg-toggles"><span class="hg-toggle"><span class="hg-btn" style="padding:1px 10px">Open as a graph</span></span></span></div>`,
    scale: 1,
  };
}

// ---------------------------------------------------------------- the panel, in the glossary's words

/** Added line numbers of a file between two commits, from git's own diff. */
function addedLines(base, head, file) {
  try {
    const diff = execFileSync('git', ['diff', '-U0', base, head, '--', file], { cwd: root, encoding: 'utf8' });
    const set = new Set();
    for (const m of diff.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
      const start = Number(m[1]);
      const n = m[2] === undefined ? 1 : Number(m[2]);
      for (let i = 0; i < n; i++) set.add(start + i);
    }
    return set;
  } catch {
    return new Set();
  }
}

export function panel(m, id, change, { maxCode = 14, words = null } = {}) {
  const n = m.byId.get(id);
  // D passes its plainer templates; A, B and C keep the glossary's first round.
  const s = words ? { ...m.sentence(n), what: words.what(m, n), who: words.who(m, n) } : m.sentence(n);
  const titleOf = words?.title ?? findingTitle;
  const l = m.links(id);
  const isType = n.kind === 'interface' || n.kind === 'type';
  const project = m.projectOf(id);
  const fs = m.findings.get(id) ?? [];
  const useRows = (isType ? [...l.users, ...l.typeUsers] : l.users).filter((r) => r.side !== 'base');
  const dedupe = (rows) => rows.filter((r, i, a) => a.findIndex((q) => q.node.id === r.node.id) === i);
  const users = dedupe(useRows);
  const test = (r) => /(^|\/)(test|e2e)\/|\.test\.|\.spec\./.test(r.node.id);
  const notEdited = users.filter((r) => r.node.status === 'unchanged' && !test(r));
  const edited = users.filter((r) => r.node.status !== 'unchanged' && !test(r));
  const tests = users.filter(test);
  const uses = dedupe([...l.uses, ...l.typeUses].filter((r) => r.side !== 'base'));
  const li = (r) =>
    `<div class="hg-li"><span class="hg-name">${esc(m.nameOf(r.node))}</span><span class="hg-verb">${esc(r.verb)}</span><span class="hg-meta">${r.node.kind === 'module' ? '' : esc(shortFile(m, r.node.id))}</span>${badge(r.node)}</div>`;
  const group = (title, rows, k = 6) =>
    rows.length
      ? `<div class="hg-sub">${title} · ${rows.length}</div>${rows.slice(0, k).map(li).join('')}${rows.length > k ? `<div class="hg-meta" style="padding:3px 0"><span class="hg-link">${rows.length - k} more</span></div>` : ''}`
      : '';
  const code = (() => {
    const side = n.head ?? n.base;
    if (!side) return '';
    let text;
    try {
      text = execFileSync('git', ['show', `${n.head ? change.head : change.base}:${side.file}`], { cwd: root, encoding: 'utf8' });
    } catch {
      return '';
    }
    const added = n.head ? addedLines(change.base, change.head, side.file) : new Set();
    const lines = text.split('\n').slice(side.range.start.line - 1, side.range.end.line).slice(0, maxCode);
    return `<pre class="hg-pcode">${lines
      .map((t, i) => {
        const ln = side.range.start.line + i;
        return `<div class="${added.has(ln) ? 'add' : ''}"><span class="ln">${ln}</span><span>${esc(t.replace(/\t/g, '  ').slice(0, 60))}</span></div>`;
      })
      .join('')}</pre>`;
  })();
  const finding = fs
    .map(
      (f) => `<div class="hg-finding ${f.severity}" style="margin-top:10px"><div class="hg-ft hg-sev-${f.severity}">${SEV_ICON[f.severity].replace('<svg', '<svg width="15" height="15"')}<span style="color:var(--text)">${esc(titleOf(f, n))}</span></div>${esc(findingWords(f, m))}</div>`,
    )
    .join('');
  return `<div class="hg-p-head">
      <div class="hg-p-title"><span class="hg-kind">${esc(kindWord(n))}</span><span class="hg-pname">${esc(m.nameOf(n))}</span><span class="hg-sp" style="flex:1"></span>${badge(n)}</div>
      <div class="hg-p-where">${esc(project?.name ?? '')} › ${esc(m.fileOf(id).replace(project?.folder ? `${project.folder}/` : '', ''))} · line ${(n.head ?? n.base).range.start.line}</div>
      <div class="hg-p-actions"><span class="hg-btn">Show its lines <span class="hg-kbd">g</span></span><span class="hg-btn">Open in VS Code <span class="hg-kbd">o</span></span></div>
    </div>
    <div class="hg-sec"><h4>What changed</h4><div style="font-size:var(--size-small);line-height:1.45">${esc(s.what)}${fs.length ? '' : ` ${esc(s.who)}`}</div>${
      s.code ? `<div class="hg-code" style="margin-top:6px">${codeWords(s.code)}</div>` : ''
    }${finding}</div>
    <div class="hg-sec"><h4>${isType ? 'Uses it' : 'Calls it'} <span class="hg-n">${users.length}</span></h4>${group('Not edited in this branch', notEdited)}${group('Edited in this branch', edited, 4)}${group('Tests', tests, 2)}${users.length ? '' : `<div class="hg-meta">Nothing ${isType ? 'uses' : 'calls'} it.</div>`}</div>
    <div class="hg-sec"><h4>It calls or uses <span class="hg-n">${uses.length}</span></h4>${uses.slice(0, 5).map(li).join('')}${uses.length > 5 ? `<div class="hg-meta" style="padding:3px 0"><span class="hg-link">${uses.length - 5} more</span></div>` : ''}${l.packagesAdded.length ? `<div class="hg-sub">Now calls, in packages: ${esc([...new Set(l.packagesAdded.filter((p) => true).map((p) => p.id.slice(p.id.indexOf('#') + 1)))].slice(0, 4).join(', '))}</div>` : ''}</div>
    <div class="hg-sec" style="border-bottom:0"><h4>Its code${changeKind(n) === 'added' ? ', added' : ''}</h4>${code}</div>`;
}
