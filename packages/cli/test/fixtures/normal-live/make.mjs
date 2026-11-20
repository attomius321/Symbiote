// Writes the five moments' records (V117b) from this repository's real records, read only:
// `node packages/cli/test/fixtures/normal-live/make.mjs`. Each moment's folder holds the records as
// they were at its second (README.md says what was rewound and what was stripped).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.SYMBIOTE_RECORDS ?? join(homedir(), 'projects/Symbiote/symbiote');
const STATE =
  process.env.SYMBIOTE_STATE ?? `${homedir()}/.cache/symbiote/state/Symbiote-e8cf43a060b0`;
const HERE = dirname(fileURLToPath(import.meta.url));
const MOMENTS = {
  several: '2026-10-31T09:42:00Z',
  day: '2026-11-03T18:30:30Z',
  nucleus: '2026-11-19T09:37:05Z',
  merge: '2026-11-19T09:41:00Z',
  queue: '2026-11-19T12:36:00Z',
};
/** Lines of a thread kept before the moment, from a session's start. */
const THREAD_LINES = 120;
const TEXT = 300;

const t = (iso) => Date.parse(iso);
const HOME = homedir();
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
/** No home folder, no email address. */
const clean = (s) =>
  String(s)
    .split(HOME)
    .join('~')
    .split(HOME.replaceAll('/', '-'))
    .join('-home')
    .replace(EMAIL, 'person');
/** Every string in a value cleaned. */
const deep = (v) =>
  typeof v === 'string'
    ? clean(v)
    : Array.isArray(v)
      ? v.map(deep)
      : v && typeof v === 'object'
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)]))
        : v;
const cut = (s, n = TEXT) => clean(s).slice(0, n);
const digestOf = (text) =>
  createHash('sha256').update(text.replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 16);
const jsonl = (file) =>
  existsSync(file)
    ? readFileSync(file, 'utf8')
        .split('\n')
        .filter(Boolean)
        .flatMap((l) => {
          try {
            return [JSON.parse(l)];
          } catch {
            return [];
          }
        })
    : [];
const walk = (dir, ext) =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true })
        .filter((f) => f.endsWith(ext))
        .map((f) => join(dir, f))
    : [];
const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
const lines = (rows) => rows.map((r) => `${JSON.stringify(deep(r))}\n`).join('');

const workspaces = walk(join(ROOT, 'workspaces'), '.json').map((f) =>
  JSON.parse(readFileSync(f, 'utf8')),
);
const nucleus = [
  ...jsonl(join(ROOT, 'nucleus-activity.1.jsonl')),
  ...jsonl(join(ROOT, 'nucleus-activity.jsonl')),
];
const merges = JSON.parse(readFileSync(join(STATE, 'merges.json'), 'utf8')).merges;

/** A thread's lines at `T`: from a session's start, its texts cut, its notes' digests kept true. */
function threadAt(branch, T) {
  const all = jsonl(join(ROOT, 'threads', `${branch}.jsonl`)).filter((l) => t(l.at) <= T);
  let from = Math.max(0, all.length - THREAD_LINES);
  while (from > 0 && all[from].kind !== 'start') from -= 1;
  const kept = all.slice(from);
  // A note's digest is its message's: cut the message, and the note follows it.
  const notes = kept.filter((l) => l.kind === 'sent');
  return kept.map((l) => {
    const { transcript: _transcript, ...rest } = l;
    if (l.kind === 'prompt' || l.kind === 'report') {
      const text = cut(l.text);
      if (l.kind === 'prompt') {
        const note = notes.find((n) => n.digest === digestOf(l.text));
        if (note) note.digest = digestOf(text);
      }
      return { ...rest, text };
    }
    if (l.kind === 'asks') {
      const { input, questions, ...ask } = rest;
      return {
        ...ask,
        ...(input ? { input: cut(input, 120) } : {}),
        ...(questions
          ? { questions: questions.map((q) => ({ question: cut(q.question, 120), options: [] })) }
          : {}),
      };
    }
    if (l.kind === 'notice') return { ...rest, ...(l.message ? { message: cut(l.message, 120) } : {}) };
    return rest;
  });
}

/** A merge entry as the queue's file held it at `T`, or null when it was not queued yet. */
function mergeAt(m, all, T) {
  if (t(m.queued) > T) return null;
  if (t(m.updated) <= T) return m;
  const { landed: _l, pushed: _p, merge: _m, mergeMs: _ms, ...entry } = m;
  const check = m.check && t(m.check.started) <= T ? { started: m.check.started, commands: m.check.commands } : undefined;
  if (check) return { ...entry, state: 'checking', updated: check.started, check };
  const { check: _c, resolution: _r, conflicts: _x, ...waiting } = entry;
  // One merge at a time: before an earlier one ends, it waits.
  const before = all.find((o) => o !== m && t(o.queued) < t(m.queued) && t(o.updated) > T);
  if (before) return { ...waiting, state: 'queued', updated: m.queued };
  return m.resolution
    ? { ...entry, state: 'resolving', updated: m.queued, check: undefined }
    : { ...waiting, state: 'merging', updated: m.queued };
}

for (const [name, at] of Object.entries(MOMENTS)) {
  const T = t(at);
  const dir = join(HERE, name);
  rmSync(dir, { recursive: true, force: true });
  const open = workspaces.filter(
    (w) => !w.hive && t(w.created) <= T && !(w.finished && t(w.finished) <= T),
  );
  for (const w of open) {
    const record = {
      agent: { kind: w.agent?.kind ?? 'claude' },
      base: w.base,
      branch: w.branch,
      created: w.created,
      ...(w.kind ? { kind: w.kind } : {}),
      planFirst: w.planFirst === true,
      ...(w.title ? { title: cut(w.title, 120) } : {}),
      ...(w.via ? { via: w.via } : {}),
      worktree: clean(w.worktree),
    };
    write(join(dir, 'symbiote', 'workspaces', `${w.branch}.json`), `${JSON.stringify(record, null, 2)}\n`);
    write(join(dir, 'symbiote', 'threads', `${w.branch}.jsonl`), lines(threadAt(w.branch, T)));
    // The activity's newest line only: the read takes the file's time, never its lines.
    const call = jsonl(join(ROOT, 'activity', `${w.branch}.jsonl`))
      .filter((l) => t(l.at) <= T)
      .at(-1);
    if (call) {
      const { at: callAt, session, id, tool, phase } = call;
      write(
        join(dir, 'symbiote', 'activity', `${w.branch}.jsonl`),
        lines([{ at: callAt, session, id, tool, phase }]),
      );
    }
    const verdicts = walk(join(ROOT, 'reviews', w.branch), '.json')
      .filter((f) => relative(join(ROOT, 'reviews', w.branch), f).split('/').length === 1)
      .flatMap((f) => JSON.parse(readFileSync(f, 'utf8')).verdicts ?? [])
      .filter((v) => t(v.at) <= T)
      .map((v) => ({
        at: v.at,
        comments: [],
        event: v.event,
        head: v.head,
        ...(v.into ? { into: v.into } : {}),
        summary: '',
        ...(v.via ? { via: v.via } : {}),
      }));
    if (verdicts.length) {
      write(
        join(dir, 'symbiote', 'reviews', w.branch, 'person.json'),
        `${JSON.stringify(
          {
            base: w.base,
            branch: w.branch,
            drafts: [],
            head: verdicts.at(-1).head,
            marks: {},
            reviewer: 'person',
            summary: '',
            updated: verdicts.at(-1).at,
            verdicts,
          },
          null,
          2,
        )}\n`,
      );
    }
  }
  // Nucleus's hour before the moment: its conversation, its Confirms, its calls (both copies).
  const hour = nucleus
    .filter((l) => t(l.at) <= T && t(l.at) > T - 60 * 60_000)
    .map((l) => {
      const out = { ...l };
      for (const key of ['text', 'input', 'output', 'subject', 'about', 'details', 'summary'])
        if (typeof out[key] === 'string') out[key] = cut(out[key]);
      if (typeof out.words === 'string') out.words = clean(out.words);
      delete out.transcript;
      return out;
    });
  write(join(dir, 'symbiote', 'nucleus-activity.jsonl'), lines(hour));
  const queue = merges
    .map((m) => mergeAt(m, merges, T))
    .filter(Boolean)
    .map(({ check, ...m }) => ({
      ...m,
      title: cut(m.title, 120),
      ...(check ? { check: { started: check.started, commands: check.commands } } : {}),
      ...(m.resolution ? { resolution: { agent: m.resolution.agent, regions: [], ms: m.resolution.ms } } : {}),
    }));
  write(join(dir, 'state', 'merges.json'), `${JSON.stringify({ merges: queue }, null, 2)}\n`);
  console.log(`${name} ${at}: ${open.length} open workspaces, ${hour.length} Nucleus lines, ${queue.length} merges`);
}
