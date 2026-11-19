// What the directions draw, from a real graph JSON: the change's own code (tests and stylesheet
// rules folded per file, packages and untraced calls left out), each changed symbol's links in
// plain words, a sentence on what changed and who it affects, and the change as paths.
import { readFileSync } from 'node:fs';

export const isTest = (id) => /(^|\/)(test|tests|e2e|__tests__)\/|\.test\.|\.spec\./.test(id);
const fileOf = (id) => id.slice(0, id.indexOf('#'));
const local = (id) => id.slice(id.indexOf('#') + 1);
const base = (path) => path.slice(path.lastIndexOf('/') + 1);
const STYLE_KINDS = new Set(['rule', 'mixin', 'keyframes']);
/** A link a person reads as "uses": calls, creates, reads a value; not a type's mention. */
const USE_KINDS = new Set(['call', 'new', 'reference', 'extends', 'implements', 'overrides']);
const VERB = {
  call: 'calls',
  new: 'creates',
  reference: 'reads',
  'type-reference': 'uses the type',
  extends: 'extends',
  implements: 'implements',
  overrides: 'overrides',
};

export function load(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** The name a person reads: `Class.method`, a file's top-level code, a test file's tests. */
export function nameOf(node) {
  if (node.kind === 'module') {
    const file = base(fileOf(node.id));
    return isTest(node.id) ? `tests in ${file}` : `${file}, top level`;
  }
  return local(node.id);
}

/** The kind as the code says it. */
export function kindWord(node) {
  if (node.kind === 'variable') {
    const sig = (node.head ?? node.base)?.signature ?? '';
    return /^let\b/.test(sig) ? 'let' : 'const';
  }
  if (node.kind === 'module') return 'file';
  return node.kind;
}

export const CHANGE_WORD = { added: 'added', removed: 'removed', modified: 'edited', moved: 'moved' };

export function changeKind(node) {
  if (node.status === 'unchanged') return null;
  if (node.status === 'modified' && node.delta?.moved && !node.delta.signature && !node.delta.body)
    return 'moved';
  return node.status;
}

/** Word tokens of a signature, for a short "was → now". */
const tokens = (s) => s.match(/[A-Za-z_$][\w$]*\??|\S/g) ?? [];

const join = (t) =>
  t
    .join(' ')
    .replace(/ ([,:;)\]}>?|.]) ?/g, '$1 ')
    .replace(/([(<[{.]) /g, '$1')
    .trim();

/**
 * What a signature's change replaced, word by word (an LCS of its tokens): { was, now, times }
 * when every replaced run is the same (`number` → `Place`, twice), else the one run, or null.
 */
export function signatureChange(before, after) {
  const a = tokens(before);
  const b = tokens(after);
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const runs = [];
  let run = null;
  let i = 0;
  let j = 0;
  const flush = () => {
    if (run) runs.push({ was: join(run.was), now: join(run.now) });
    run = null;
  };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      flush();
      i++;
      j++;
    } else if (j < b.length && (i === a.length || L[i][j + 1] >= L[i + 1][j])) {
      run ??= { was: [], now: [] };
      run.now.push(b[j++]);
    } else {
      run ??= { was: [], now: [] };
      run.was.push(a[i++]);
    }
  }
  flush();
  if (runs.length === 0) return null;
  const same = runs.every((r) => r.was === runs[0].was && r.now === runs[0].now);
  if (same) return { ...runs[0], times: runs.length };
  if (runs.length === 1) return { ...runs[0], times: 1 };
  return null;
}

export function build(graph) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const code = (n) => n && n.kind !== 'external' && n.kind !== 'unknown';
  const into = new Map();
  const out = new Map();
  for (const e of graph.edges) {
    if (!into.has(e.to)) into.set(e.to, []);
    if (!out.has(e.from)) out.set(e.from, []);
    into.get(e.to).push(e);
    out.get(e.from).push(e);
  }
  const changed = graph.nodes.filter((n) => n.status !== 'unchanged' && code(n));
  const isStyle = (n) => STYLE_KINDS.has(n.kind);
  const prod = changed.filter((n) => !isTest(n.id) && !isStyle(n) && n.kind !== 'module');
  const fold = (list) => {
    const m = new Map();
    for (const n of list) {
      const f = fileOf(n.id);
      if (!m.has(f)) m.set(f, []);
      m.get(f).push(n);
    }
    return m;
  };
  const tests = fold(changed.filter((n) => isTest(n.id) && !isStyle(n)));
  const styles = fold(changed.filter(isStyle));
  const findings = new Map();
  for (const f of graph.findings) {
    if (!findings.has(f.symbol)) findings.set(f.symbol, []);
    findings.get(f.symbol).push(f);
  }
  const projectOf = (id) => {
    const file = fileOf(id);
    let best = null;
    for (const p of graph.projects ?? [])
      if (p.folder === '' || file.startsWith(`${p.folder}/`))
        if (!best || p.folder.length > best.folder.length) best = p;
    return best;
  };

  /** A symbol's links, both ways, in words: who uses it, what it uses, packages it now calls. */
  function links(id) {
    const users = [];
    const uses = [];
    const typeUsers = [];
    const typeUses = [];
    const packagesAdded = [];
    const packagesRemoved = [];
    let untraced = 0;
    for (const e of into.get(id) ?? []) {
      const from = byId.get(e.from);
      if (!code(from) || e.from === id) continue;
      const row = { node: from, kind: e.kind, side: e.side, verb: VERB[e.kind] };
      (e.kind === 'type-reference' ? typeUsers : users).push(row);
    }
    for (const e of out.get(id) ?? []) {
      const to = byId.get(e.to);
      if (!to || e.to === id) continue;
      if (to.kind === 'unknown') {
        untraced++;
        continue;
      }
      if (to.kind === 'external') {
        // A call into a package the change added or dropped (D2c's proposed decision 2).
        if (e.kind === 'call' || e.kind === 'new') {
          if (e.side === 'head') packagesAdded.push(to);
          if (e.side === 'base') packagesRemoved.push(to);
        }
        continue;
      }
      const row = { node: to, kind: e.kind, side: e.side, verb: VERB[e.kind] };
      (e.kind === 'type-reference' ? typeUses : uses).push(row);
    }
    const dedupe = (rows) => {
      const seen = new Map();
      for (const r of rows) {
        const was = seen.get(r.node.id);
        if (!was || (was.side === 'both' && r.side !== 'both')) seen.set(r.node.id, r);
      }
      return [...seen.values()];
    };
    return {
      users: dedupe(users),
      uses: dedupe(uses),
      typeUsers: dedupe(typeUsers),
      typeUses: dedupe(typeUses),
      packagesAdded,
      packagesRemoved,
      untraced,
    };
  }

  const isType = (n) => n.kind === 'interface' || n.kind === 'type';
  const names = (rows, k = 3) => {
    const list = rows.slice(0, k).map((r) => nameOf(r.node));
    return rows.length > k ? `${list.join(', ')} and ${rows.length - k} more` : list.join(', ');
  };

  /**
   * What changed and who it affects, in one or two short sentences: `what` and `who`, each
   * plain words, plus the code of a signature's change when it is short.
   */
  function sentence(node) {
    const kind = changeKind(node);
    const l = links(node.id);
    const usersNow = (isType(node) ? [...l.users, ...l.typeUsers] : l.users).filter(
      (r) => r.side !== 'base',
    );
    const usersBefore = (isType(node) ? [...l.users, ...l.typeUsers] : l.users).filter(
      (r) => r.side === 'base',
    );
    const f = (findings.get(node.id) ?? [])[0];
    let what;
    let who;
    let code = null;
    if (kind === 'added') {
      what = isType(node) ? 'New type.' : 'New.';
      const edited = usersNow.filter((r) => r.node.status !== 'unchanged');
      who =
        usersNow.length === 0
          ? 'Nothing uses it yet.'
          : `${isType(node) ? 'Used' : 'Called'} by ${names(usersNow)}${edited.length === usersNow.length ? ', all edited here' : ''}.`;
    } else if (kind === 'removed') {
      what = 'Removed.';
      const still = usersNow.filter((r) => r.side === 'both');
      who = still.length
        ? `Still used by ${names(still)}.`
        : usersBefore.length
          ? `${usersBefore.length === 1 ? 'Its user' : `All ${usersBefore.length} users`} stopped using it.`
          : 'Nothing used it.';
    } else if (kind === 'moved') {
      what = `Moved from ${base(fileOf(node.previousId ?? node.id))}; its code is the same.`;
      who = usersNow.length ? `Used by ${names(usersNow)}.` : 'Nothing uses it.';
    } else {
      const sig = node.delta?.signature;
      const body = node.delta?.body;
      if (sig && node.base && node.head) {
        const c = signatureChange(node.base.signature, node.head.signature);
        if (c && (c.was || c.now) && c.was.length + c.now.length < 60) code = c;
        what = isType(node)
          ? 'Its shape changed.'
          : body
            ? 'Its signature and its code changed.'
            : 'Its signature changed.';
      } else {
        what = 'Its code changed; its signature did not.';
      }
      if (f?.rule === 'signature-changed') {
        const d = f.data;
        const prodUsers = d.callers - (d.tests ?? 0);
        const untouched = d.untouched - (d.untouchedTests ?? 0);
        const testNote = d.tests ? ` ${d.tests} ${d.tests === 1 ? 'test uses' : 'tests use'} it.` : '';
        const one = isType(node) ? 'place that uses it' : 'caller';
        const many = isType(node) ? 'places that use it' : 'callers';
        if (d.compatibility === 'compatible')
          who = `Nothing that uses it has to change (${prodUsers} ${prodUsers === 1 ? 'place' : 'places'}).`;
        else if (prodUsers === 0) who = `Only tests use it.`;
        else if (untouched === 0)
          who = `${prodUsers === 1 ? `Its one ${one} was` : `All ${prodUsers} ${many} were`} edited here.${testNote}`;
        else who = `${untouched} of ${prodUsers} ${many} were not edited here.${testNote}`;
      } else {
        who =
          usersNow.length === 0
            ? 'Nothing uses it.'
            : `${isType(node) ? 'Used' : 'Called'} by ${names(usersNow)}.`;
      }
    }
    return { what, who, code, extra: [], finding: f ?? null };
  }

  /**
   * The change as paths: from each changed symbol no other changed symbol uses (a start), down
   * the changed symbols it uses, to the last. Each path starts at its nearest unchanged user, when
   * it has one: where the change is entered from.
   */
  function paths() {
    const prodIds = new Set(prod.map((n) => n.id));
    const next = new Map();
    const hasChangedUser = new Set();
    for (const n of prod) {
      const l = links(n.id);
      const to = [...l.uses, ...l.typeUses]
        .filter((r) => prodIds.has(r.node.id) && r.side !== 'base')
        .map((r) => r.node);
      next.set(n.id, to);
      for (const t of to) hasChangedUser.add(t.id);
    }
    const starts = prod.filter((n) => !hasChangedUser.has(n.id));
    const out = [];
    const walk = (id, path, seen) => {
      const to = (next.get(id) ?? []).filter((t) => !seen.has(t.id));
      if (to.length === 0 || path.length >= 6) {
        out.push(path);
        return;
      }
      for (const t of to) walk(t.id, [...path, t], new Set([...seen, t.id]));
    };
    for (const s of starts) walk(s.id, [s], new Set([s.id]));
    return out.map((steps) => {
      const l = links(steps[0].id);
      const entries = [...l.users, ...l.typeUsers].filter(
        (r) => r.node.status === 'unchanged' && r.side !== 'base',
      );
      return { entries, steps };
    });
  }

  return {
    graph,
    byId,
    prod,
    tests,
    styles,
    findings,
    links,
    sentence,
    paths,
    projectOf,
    fileOf,
    base,
    nameOf,
  };
}
