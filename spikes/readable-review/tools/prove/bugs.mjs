// bugs.mjs [fix…]: would the breaks have shown bugs that were really there? Without a fix it lists the bugs.
// With one it goes back to the change that brought the bug in, and breaks only the lines that were
// wrong, with the tests of that day (one.sh, in $WORK/<fix>).
//
// The rule for the list: a commit "Fix: …" since 20 October 2026 that changes 1 to 6 lines of code in
// the CLI, core or forge, all brought in by one merge at most 12 days before. Moved code is left out.
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const TIP = process.env.TIP ?? '8941f082';
const git = (...a) =>
  execFileSync('git', ['-C', HERE, ...a], {
    encoding: 'utf8',
    maxBuffer: 1 << 28,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
const rows = (text) => text.trim().split('\n').filter(Boolean);
const top = git('rev-parse', '--show-toplevel').trim();
const inRepo = (...a) => git('-C', top, ...a);
const days = (from, to) => (Date.parse(to) - Date.parse(from)) / 864e5;
const LOG = '--format=%H\t%s\t%ad';

/** Which merge on main brought each commit in: the first one that holds it. */
const merges = rows(git('log', '--first-parent', '--merges', LOG, '--date=short', TIP))
  .slice(0, 400)
  .map((l) => l.split('\t'));
const into = new Map();
for (const [m, subject, date] of [...merges].reverse())
  for (const c of rows(git('rev-list', `${m}^1..${m}^2`)))
    if (!into.has(c)) into.set(c, { m, subject, date });

/** Each line as git blame has it: the commit, the file's name and the line's number there, its number here. */
const blame = (rev, path, ...range) => {
  let text;
  try {
    text = inRepo('blame', '--porcelain', '-w', ...range, rev, '--', path);
  } catch {
    return []; // no such file at that commit
  }
  const names = new Map(); // git gives a commit's file name once, or when it changes
  return [
    ...text.matchAll(/^([0-9a-f]{40}) (\d+) (\d+)(?: \d+)?\n((?:[^\t].*\n)*)\t(.*)$/gm),
  ].map(([, commit, there, here, head, code]) => {
    const name = /^filename (.+)$/m.exec(head)?.[1];
    if (name) names.set(commit, name);
    return { commit, path: names.get(commit) ?? path, there: +there, here: +here, code };
  });
};

const bugs = [];
for (const row of rows(git('log', '--no-merges', '--since=2026-10-20', LOG, '--date=short', TIP))) {
  const [fix, subject, date] = row.split('\t');
  if (!/^Fix\b/.test(subject)) continue;
  const wrong = [];
  let path = '';
  for (const l of inRepo('diff', '-U0', `${fix}^`, fix, '--', 'packages').split('\n')) {
    if (l.startsWith('--- ')) path = l.slice(6);
    const h = /^@@ -(\d+)(?:,(\d+))? \+/.exec(l);
    const n = Number(h?.[2] ?? 1);
    if (!h || !n || n > 12 || !/^packages\/[^/]+\/src\/.*\.tsx?$/.test(path)) continue;
    for (const b of blame(`${fix}^`, path, '-L', `${h[1]},+${n}`)) {
      const code = b.code.trim();
      if (!code || /^(\/\/|\*|\/\*|import\b|\}|\)|\]|<\/)/.test(code)) continue;
      const from = into.get(b.commit);
      if (from && into.get(fix)?.m !== from.m) wrong.push({ ...b, from });
    }
  }
  const near = wrong.filter(
    (w) =>
      days(w.from.date, date) <= 12 &&
      !/refactor|rename|Codebase|simpler-symbiote/i.test(w.from.subject),
  );
  const [first] = near;
  if (!first || near.some((w) => w.from.m !== first.from.m) || near.length > 6) continue;
  if (near.some((w) => !/^packages\/(cli|core|forge)\/src\//.test(w.path))) continue;
  // The same lines where the change stood when it was ready for review.
  const lines = [...new Set(near.map((w) => w.path))].flatMap((p) =>
    blame(`${first.from.m}^2`, p)
      .filter((b) => near.some((w) => w.path === p && w.commit === b.commit && w.there === b.there))
      .map((b) => ({ path: p, line: b.here })),
  );
  if (lines.length) bugs.push({ fix: fix.slice(0, 8), date, subject, m: first.from.m, lines });
}
bugs.sort((a, b) => (a.date < b.date ? 1 : -1));

const asked = process.argv.slice(2);
for (const b of bugs.filter((b) => !asked.length || asked.includes(b.fix))) {
  const at = b.lines.map((l) => `${l.path.split('/').pop()}:${l.line}`).join(' ');
  console.log(`${b.fix} ${b.date} ${b.subject.slice(5)}\n         from ${b.m.slice(0, 8)}: ${at}`);
  if (!asked.length) continue;
  spawnSync(join(HERE, 'one.sh'), [b.m.slice(0, 8), process.env.WORKERS ?? '6'], {
    stdio: 'inherit',
    env: { ...process.env, WORK: join(process.env.WORK, b.fix), LINES: JSON.stringify(b.lines) },
  });
}
if (!asked.length) console.log(`${bugs.length} bugs`);
