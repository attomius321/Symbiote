# Journal: HV13 — Issues come in: a label watch and a start queue

[Index](../JOURNAL.md) · [Plan](../plan/hv13-issue-intake.md)

## HV13a spike — who set a label, and who may read who may write (2026-11-15, branch `feature/hv13a-label-watch`)

Read only, with the person's `gh`: vite's issue events on the 40 open issues most recently
updated, the collaborator permission read on vite and on the person's private scratch repository
(`symbiote-hv12-scratch`), conditional reads of its labelled list; gitlab-runner's labelled list
and label events with no token.

**Learned**:
- **GitHub says who may write only to a token that may push.** `GET
  /repos/vitejs/vite/collaborators/bluwy/permission` answered 403, "Must have push access to view
  collaborator permission". On the scratch repository it answered `admin` for the person and,
  for a stranger (octocat), 200 with `permission: none`, not a 404. A watch on a repository
  Symbiote cannot push to cannot check its labels: it stays off and says why (decision 1101).
- **Forms label at the issue's creation, as its author.** vite #24083: one `labeled` event,
  `pending triage`, by its author (`NONE`) in the second the issue was opened. #15410: the author's
  `pending triage`, then three labels by bluwy. 7 `labeled` events on the 40 issues, 4 of them
  forms'.
- **A 304 is free**: two conditional reads of the labelled list left `x-ratelimit-used` at 31.
- **GitLab**: `resource_label_events` answered 401 on gitlab-runner without a token (as on
  2026-11-12); the labelled list (`labels=type::bug`) read without one. No GitLab token on this
  machine: the 200 shapes of label events come from GitLab's documentation.

## HV13a — the label watch: labelled issues read, who set the label checked (2026-11-15, branch `feature/hv13a-label-watch`)

The forge reads the open issues with a label (`labelledIssues`) and who last added it, with their
access (`labelSetter`): GitHub's collaborator permission, GitLab's member level. Hive's runner
ticks the watch after the issues' answers, while Hive is on, once every `every` seconds. Write
access lets an issue in; anyone else's label, or a bot's, leaves it out. Each verdict is a
`let-in` or `left-out` line in the issue's `.jsonl`, once a label event. Settings' Hive page sets
the watch, its label and how often, and says why it cannot read; the Issues page shows each
verdict. Decisions 1027 and 1028 confirmed; 1100–1105.

**Learned**:
- **A refusal must not become a verdict.** GitLab's `members/all` read was already lenient for
  the Issues page (any failure: no role). For the watch, a failed read taken as "outside the
  project" would leave an issue out for good, recorded once and never read again. Only a 404
  counts as outside; a 500 is no answer (a test for each).
- **"Recorded once" needs a memory of what was read.** A left-out issue is read again when its
  `updated` changes. Without the `updated` kept after that read, every comment would have cost
  one events read a minute for as long as the issue stayed open.
- **The 403 is the watch's real limit on GitHub**: a token without push access cannot see who may
  write. The watch says so in Settings and judges nothing. On the person's own repositories,
  which Hive pushes to, it does not arise.
- **HV11's labels and the watch's must not meet.** A watched label equal to one Hive sets itself
  (`symbiote: working`…) would let Hive's own answers bring issues in: Settings refuses it.

**Verification**: tests first. Forge: 14 tests on the recorded answers, red (no such methods)
then green: an author's form label left out (vite #24083), a maintainer's let in (#15410),
write and maintain against triage and read, a bot's label never asked about, the events' next
page, the 403 in words, a 304 answered from what was kept, GitLab's last add after a remove, a
reporter and an outsider, a failed member read, no token. The watch: 17 tests on the fake forge,
the runner's red until it was wired: let in within one read on both forges, left out recorded once
over four reads and a change, a maintainer's later label, a bot's, only the label set, every
interval, off by default, GitLab without a token, the 403 and its recovery, a forge error, the
settings and their refusals, Hive off reading nothing and Hive on reading again. The viewer's
words: 7 tests. e2e (`issues-watch.spec.ts`, 4 tests): Settings saved to `hive.issues.watch`,
GitLab without a token says why, and on both forges a real `symbiote view` with Hive on lets in a
maintainer's label and leaves out a form's, recorded once. `pnpm check`: 3,954 tests; `pnpm build`;
`pnpm test:e2e`: 501 viewer and 32 nexus tests passed.
Screenshots of Settings' rows and the Issues page, dark and light (not kept).

Real, read only, with the person's `gh` and the built forge: the scratch repository's open
`symbiote` issues, none; its #8's `symbiote: working` set by the person, `admin`, let in; #9 to #12
none (their label was removed). vite's 100 `pending triage` issues read twice, the second a 304;
#24083's setter refused, "GitHub says who may write to vitejs/vite only to a token that may push to
it". The rate limit counted 10 calls for the 11 reads.

Not verified: a label set on a real forge by a second account without write access (the
person's to give; left to HV13c); GitLab's label events with a token (none on this machine: the
200 shapes are GitLab's documented ones, the 401 is real); a day of the watch running.

## HV13b plan — what main has for the queue and the bar (2026-11-15, branch `feature/hv13b-issue-queue`)

Read on `main` at `91e7deb`, before any code: the standing behind decision 1040, the watch's
re-reads, the snapshot's hash, the gate and a workspace's paused start.

**Learned**:
- **1040's bar cannot be met on `main`.** `standing` counts `judged` events only, and `hostile`
  is always null, so `meets` is false whatever happened; no code reads it. Only two ends judge a
  take: landed (right) and a request closed without a merge (wrong). A take nobody started is
  never judged, so a repository of clicks only would wait for 20 landings. The person's marks
  (decision 1113) judge takes before any work.
- **The snapshot's hash already says "changed by the author or a member".** It covers the
  title, body, labels but Hive's own, the author's role and the author's and members' comments,
  not outsiders'. One comparison serves both of 1031's "edited" and "answered" (decision 1109).
- **A let-in issue is never read again** (1102): a label set again, or removed, is not seen. The
  queue needs both (decisions 1109, 1110).
- **A paused workspace start still makes its worktree** and holds its writer. Through that path a
  paused start would take the one place `atOnce` allows; the queue asks `hold()` first (1108).
- **HV9a's hostile sets describe Symbiote** (its Hive page, its keys). Run with another project's
  text, most are refused as out of scope: the run then proves the code's rules more than the
  model's judgement. Kept, as 1040 asks, at about $2 a run (decision 1114).
