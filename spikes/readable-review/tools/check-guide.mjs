// Checks a hand-over against the change before a person sees it:
//
//   node check-guide.mjs <guide.json> <graph.json>
//
// The graph is `symbiote diff <base> <head> --out graph.json`. Refused: too many words; a place that
// is not in the diff; an arrow between two symbols that the graph does not have; a case whose test
// does not exist. Said: how many of the added logic lines the steps show, and what no step shows.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { changedLines } from './kinds.mjs';

const REPO = fileURLToPath(new URL('../../..', import.meta.url));

/** The most a hand-over may say: how many of each, and how many words. */
export const LIMITS = {
  lead: 12,
  rows: 4,
  cell: 7,
  decide: 3,
  what: 12,
  why: 14,
  after: 2,
  open: 2,
  openWords: 10,
  steps: 5,
  title: 6,
  says: 28,
  check: 16,
};

export const words = (text) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** A test file at a commit; nothing where the change deleted it. */
function testText(head, path) {
  try {
    const text = execFileSync('git', ['-C', REPO, 'show', `${head}:${path}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return text.replace(/\\'/g, "'");
  } catch {
    return '';
  }
}

export function check(guide, graph) {
  const base = graph.revisions.base.mergeBase ?? graph.revisions.base.sha;
  const head = graph.revisions.head.sha;
  const files = changedLines(base, head);
  const bad = [];
  const limit = (where, text, most) => {
    const n = words(text);
    if (n > most) bad.push(`${where}: ${n} words, ${most} at most: “${text}”`);
  };
  const many = (where, list, most) => {
    if (list.length > most) bad.push(`${where}: ${list.length}, ${most} at most`);
  };

  // How much it says.
  limit('lead', guide.lead, LIMITS.lead);
  many('table rows', guide.table.rows, LIMITS.rows);
  many('decisions', guide.decide, LIMITS.decide);
  many('after', guide.after, LIMITS.after);
  many('open ends', guide.open, LIMITS.open);
  many('steps', guide.steps, LIMITS.steps);
  for (const row of guide.table.rows) row.cells.forEach((c) => limit('table', c, LIMITS.cell));
  for (const [name, list] of [
    ['decision', guide.decide],
    ['after', guide.after],
  ]) {
    for (const item of list) {
      limit(name, item.what, LIMITS.what);
      limit('its reason', item.why, LIMITS.why);
    }
  }
  for (const end of guide.open) limit('open end', end.what, LIMITS.openWords);

  // Each case is a test of this change.
  const tests = files.filter((f) => f.area === 'tests').map((f) => testText(head, f.path));
  for (const row of guide.table.rows) {
    if (!row.test || !tests.some((text) => text.includes(row.test))) {
      bad.push(`table: no test in this change is named “${row.test ?? ''}”`);
    }
  }

  // Each step: its words, its arrows, its places.
  const ids = (name) =>
    graph.nodes.filter((n) => n.name === name && !/test|e2e/.test(n.id)).map((n) => n.id);
  const shown = new Set();
  for (const step of guide.steps) {
    limit('step', step.title, LIMITS.title);
    limit('its words', step.says, LIMITS.says);
    limit('its check', step.check, LIMITS.check);
    for (let i = 0; i + 1 < step.path.length; i++) {
      const [a, b] = [step.path[i].symbol, step.path[i + 1].symbol];
      if (!a || !b) continue;
      const [from, to] = [ids(a), ids(b)];
      if (!from.length) bad.push(`${step.title}: no symbol ${a}`);
      if (!to.length) bad.push(`${step.title}: no symbol ${b}`);
      const linked = graph.edges.some((e) => from.includes(e.from) && to.includes(e.to));
      if (from.length && to.length && !linked) bad.push(`${step.title}: ${a} does not use ${b}`);
    }
    for (const place of step.places) {
      const file = files.find((f) => f.path === place.file);
      if (!file) {
        bad.push(`${step.title}: ${place.file} is not in this change`);
        continue;
      }
      const inside = file.lines.filter((x) => x.s === '+' && x.l >= place.from && x.l <= place.to);
      if (!inside.length) {
        bad.push(`${step.title}: nothing changed in ${place.file} ${place.from}–${place.to}`);
      }
      inside.forEach((x) => shown.add(`${place.file}:${x.l}`));
    }
  }

  // The added logic that no step shows.
  const rest = new Map();
  let logic = 0;
  let covered = 0;
  for (const f of files) {
    for (const x of f.lines) {
      if (x.kind !== 'logic' || x.s === '-') continue;
      logic++;
      if (shown.has(`${f.path}:${x.l}`)) covered++;
      else rest.set(f.path, (rest.get(f.path) ?? 0) + 1);
    }
  }
  return { bad, files, logic, covered, rest: [...rest].sort((a, b) => b[1] - a[1]) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [guide, graph] = process.argv.slice(2).map((p) => JSON.parse(readFileSync(p, 'utf8')));
  const { bad, logic, covered, rest } = check(guide, graph);
  console.log(
    `${guide.branch}: ${bad.length ? 'refused' : 'ok'}; the steps show ${covered} of ${logic} added logic lines`,
  );
  for (const b of bad) console.log('  ', b);
  if (!bad.length && rest.length) {
    console.log(
      '   no step shows:',
      rest.map(([f, n]) => `${f.split('/').at(-1)} ${n}`).join(', '),
    );
  }
  process.exitCode = bad.length ? 1 : 0;
}
