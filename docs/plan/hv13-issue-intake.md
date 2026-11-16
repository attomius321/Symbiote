# HV13 — Issues come in: a label watch and a start queue

[Index](../PLAN.md) · [Journal](../journal/hv13-issue-intake.md); first measured in
[the chore's journal](../journal/chore-hive-issue-loop-gaps.md)

**Status:** merged into `main` on 2026-11-15; planned (2026-11-12) by the chore `chore/hive-issue-loop-gaps` (from `main` at
`a47dda3`); not started. It needs [HV12](hv12-issue-loop-real-run.md)'s real run, and the parts of
[HV7](hv7-steadier-loop.md) listed under "What it needs from HV7".

**Problem**. Until HV13, an issue reaches Hive only through a click on the Issues page or a call
to Nucleus (HV10). Hive's North Star is "goals in, verified work landed" with no person in the
loop, and IS1 left "a watcher, a start queue" for later. Three measurements shape the watch:

- **A label alone proves nothing.** On vite, 52 of 138 label events on the 100 newest open issues
  were set by the issue's own author from outside the project, through vite's issue forms
  (`pending triage` 50 times, `documentation` twice). A watch that trusts a label trusts anyone.
- **GitLab says who set a label only with a token.** `resource_label_events` answered 401 without
  one on 5 of 5 gitlab-runner issues (2026-11-12).
- **Issues come faster than Hive can work.** In the last 30 days, 38 issues opened on vite and 62
  on gitlab-runner are still open. A Hive workspace in this repository took from 16 minutes to
  4.8 hours to land, and its writer spent $17.86 at the median (the chore's journal).

What several workspaces at once cost, from [HV7's runs](hv7-steadier-loop.md):

- With four workspaces at once, the load average was 19 to 37 on 32 cores. A whole check took
  13 to 21 % longer, and 3 of 5 checks failed on timing tests that no change touched.
- An Opus writer at `xhigh` spent about $16 an hour.
- `hive.budget` cannot see a writer before its first stop, and first turns alone came to $24
  to $26.

**Goal**: With the watch on, an issue that someone with write access labels `symbiote` (the
name can be changed) comes into Hive by itself. Hive classifies it, then starts it, asks, or
refuses, within limits the person sets. The limits cover how many issues are worked at once, how
many start a day, and what the classifier may spend. Hive off pauses the watch and the queue, and
Hive on resumes them. With the watch off, everything works as in HV12.

## The watch

- **`hive.issues.watch`** in `symbiote/config.json`, off by default: `label` (`symbiote`) and
  `every` (60 s, as HV8's request watch, `REQUEST_POLL_MS` at
  `packages/cli/src/hive-runner.ts:64`). Settings' Hive page sets both.
- **The read**: the open issues with the label, most recently updated first (GitHub's
  `labels=`, GitLab's `labels=`). Each read is conditional, through IS1's cache of ETags: an answer
  of 304 costs nothing from GitHub's limit (IS1's measurement).
- **Who set the label**: for each issue not yet in the queue, Symbiote reads the last event that
  added the label and its actor. That is GitHub's `GET /repos/{o}/{r}/issues/{n}/events` (a
  `labeled` event), or GitLab's `resource_label_events`, which needs a token. Then it reads the
  actor's access: GitHub's `GET /repos/{o}/{r}/collaborators/{user}/permission` must answer
  `admin`, `maintain` or `write`; on GitLab, a member's access level must be Developer (30) or
  above. Otherwise, the issue is left out and recorded once: "labelled by someone without write
  access".
- **Without a token on GitLab**, the watch cannot tell who set a label. It stays off, and Settings
  says why.

## The queue

- Issues wait in the order their label was set. The queue is kept in the issues' records
  (`symbiote/issues/`), so that a restart or Hive off loses nothing.
- One classification runs at a time. An issue taken on its current snapshot starts a workspace
  (HV10) while fewer than `hive.issues.atOnce` workspaces from issues are open. The default is 1.
- `hive.issues.perDay` (default 5) caps the starts in a day. `hive.issues.classifyPerDay` (default
  20) caps the classifications, so a flood of labels cannot spend the subscription.
- The Issues page shows the queue: each issue's place, why it waits (at once, the day's cap, a
  pause, the precision bar), and when it was labelled.

## Limits

- **HV5's gate**: classifications and starts go through the one gate before every agent Hive
  starts (`paced`, `packages/cli/src/hive-round.ts:338`, decision 796). At or over
  `hive.usage.pauseAt`, they wait for the window's reset with everything else.
- **The classifier's cost** is counted in each issue's record and in a day's total, shown with
  the queue.
- **`hive.budget`** holds for each workspace, as today. HV7's first part makes it see the writer
  from its first minute.
- **The precision bar** (HV9, decision 1010): while the classifier's model has not met the bar,
  the watch classifies and shows its decisions, and a person's **Start in Hive** starts work.

## What changes an issue's place

- **Edited** after its snapshot: classified again before a start (HV9).
- **Asked**: a new comment from the author or a member makes Symbiote classify it again. A comment
  from anyone else does not.
- **The label removed**: a waiting issue leaves the queue. A workspace already started goes on,
  until it lands or Hive or the person stops it.
- **Closed on the forge**: a waiting issue leaves the queue. A started workspace goes on, and HV11
  writes nothing more to a closed issue.

## Hive off and on

Hive off pauses the watch and the queue: no read, no classification, no start. A running
classification finishes and is recorded. Hive on resumes them from the records, and issues
labelled meanwhile come in the order of their labels. The dialog for Hive off (decision 771)
lists the waiting issues among what stops.

## What it needs from HV7

The watch starts work while no person watches the first turn. Three of HV7's parts must be built
first:

- the budget sees a writer from its first turn;
- Hive off stops what the writer started;
- trust is said before a start, so a new clone does not wait unseen.

HV7's other parts (a flaky check run again, checks at once, no second check at landing) help, but
the watch does not wait for them: `hive.issues.atOnce` at 1 keeps the load of one workspace.

## Verification

1. **Unit tests, red first**, on recorded answers from vite (its `pending triage` events) and
   gitlab-runner:
   - the label's setter on GitHub and GitLab: an author's form label left out, a maintainer's let
     in, no token on GitLab;
   - the queue's order and caps, and a pause holding a classification;
   - each change of place, and Hive off and on.
2. **The runner**: a fake forge whose labels arrive while Hive works one issue; the second waits,
   then starts; the day's caps.
3. **e2e**: the queue on the Issues page; the watch in Settings.
4. **Real**: a day of the watch on HV12's scratch repository and project, with issues labelled by
   the person and by a second account without write access.
5. `pnpm check`, `pnpm build`, `pnpm test:e2e`.

**Risks**

| Risk | Mitigation |
|---|---|
| A form or an outsider sets the label | the label's actor and their access are checked; 52 of 138 vite labels came from forms |
| A flood of labelled issues | one at once by default, 5 starts and 20 classifications a day |
| Hive works while no one watches its spend | HV7's budget from the first turn first; HV5's pause; the caps |
| The watch spends GitHub's rate limit | conditional reads; one read a minute and two per new issue |
| A workspace runs on after its issue is closed | it goes on, and nothing more is written to the issue |

## Milestones

| # | Milestone | Output |
|---|---|---|
| HV13a | The watch | the read, the label's setter, Settings; tests |
| HV13b | The queue and its limits | the order, the caps, the gate, changes of place, Hive off and on, the Issues page; tests |
| HV13c | A day on the scratch forges | the journal's numbers |

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1027 | What brings an issue in with no click? | **A label (`symbiote` by default) set by someone with write access to the repository; the label's last setter and their access are read from the forge** | 52 of 138 vite labels were set by outside authors through issue forms |
| 1028 | How is it watched? | **`hive.issues.watch`, off by default; the labelled open issues read every 60 s through IS1's conditional cache; GitLab needs a token, or the watch stays off** | GitHub's 304 costs nothing; GitLab answered 401 for label events without a token |
| 1029 | In what order, and how many? *(partly superseded by 1107 of HV13)* | **The order of the labels; one classification at a time; `hive.issues.atOnce` workspaces from issues, 1 by default; 5 starts and 20 classifications a day by default** | Four workspaces at once made checks 13 to 21 % slower and failed 3 of 5 on timing tests (HV7) |
| 1030 | Which limits hold? | **HV5's one gate for classifications and starts; `hive.budget` per workspace; the classifier's cost per issue and per day, shown; work starts with no click only past HV9's bar** | Within limits beats faster |
| 1031 | What changes a waiting issue? | **An edit: classified again; an ask answered by the author or a member: classified again; the label removed or the issue closed: out of the queue; a started workspace goes on** | Only the author and the project's people can move an issue on |
| 1032 | Hive off and on? | **Off pauses the watch and the queue, a running classification finishes; on resumes them from the records; Hive off's dialog lists the waiting issues** | Decisions 690 and 771: Hive off stops everything and says what |
| 1033 | What must come before it? | **HV12's real run, and HV7's budget from the first turn, Hive off stopping what writers started, and trust said before a start** | Unattended starts need limits that see the first turn |

## HV13a — The watch

**Status:** built, ready for review (2026-11-15) on `feature/hv13a-label-watch` (from `main` at
`d661b62`). Journal: [hv13-issue-intake](../journal/hv13-issue-intake.md).

HV13a reads and records; it classifies nothing and starts nothing. What it lets in waits in the
issues' records for HV13b's queue.

**Measured** (2026-11-15, read only):

| What | Answer |
|---|---|
| vite #24083's events | one `labeled` (`pending triage`) by the author, `NONE`, at the issue's creation: the form |
| vite #15410's events | the author's `pending triage`, then `bug: upstream`, `feat: css`, `p3-minor-bug` by bluwy |
| `GET …/collaborators/bluwy/permission` on vite, the person's token | **403, "Must have push access to view collaborator permission"** |
| the same on the person's scratch repository | `admin` for the person; 200 and `none` for a stranger (octocat) |
| two 304s of the labelled list (scratch) | `x-ratelimit-used` 31 before and after: nothing spent |
| gitlab-runner's `resource_label_events`, no token | 401; its labelled list reads without one |

The 403 is new: GitHub says who may write only to a token that may push. Hive's token pushes
(it lands by request, HV8), so on the person's own repositories this holds; on any other, the
watch cannot check and stays off.

**Design**

- **`hive.issues.watch`** in `symbiote/config.json`: `{ "on": true, "label": "symbiote",
  "every": 60 }`. Absent, or `on` not `true`: off. `label` 1 to 50 characters, never one of
  HV11's own labels (`hive.issues.labels`); `every` in seconds, 30 to 3,600, 60 by default.
- **The forge** (`packages/forge`), on both forges:
  - `labelledIssues(label)`: the open issues with the label, most recently updated first, 100 at
    most, never a pull request. A conditional read (IS1's cache of ETags).
  - `labelSetter(number, label)`: the last event that added the label (GitHub's issue events,
    `labeled`; GitLab's `resource_label_events`, `add`), its actor, and the actor's access:
    GitHub's collaborator `permission` (`admin`, `write`; `maintain` reads as `write`), GitLab's
    member access level through `members/all` (inherited ones too). Null when no event added it.
- **The watch** (`packages/cli/src/issue-watch.ts`) runs in Hive's runner, after the issues'
  answers, at a tick at most once every `every` seconds. Hive off: the runner reads nothing,
  so the watch reads nothing. For each labelled issue:
  - with a verdict already: nothing, unless it was left out and its `updated` changed; then its
    events are read again, and a new label event gives a new verdict;
  - else its setter is read: write access lets it in; anything else leaves it out, with why.
- **Records**: an event in `symbiote/issues/<n>.jsonl`, `let-in` or `left-out`, with the forge,
  the label, the label event's id and time, the actor, their access, the issue's `updated`. The
  watch's own state in `symbiote/issues/watch.json`: the last read, what it found, why it is off.
- **Off, with why**, in Settings: no token (both forges: GitLab answers 401 for label events,
  GitHub 60 reads an hour), a GitHub token without push access (the 403 above), origin on no
  forge.
- **Settings' Hive page**, Issues group: the watch on or off, the label, how often; why it is
  off. `GET`/`POST /api/hive/watch`.
- **The Issues page**: each labelled issue with a verdict gets a chip, Let in or Left out, and its
  card says who set the label and why. `GET /api/issues/watch`, read on opening and on Refresh
  (decision 950: nothing polled).

**Verification**: forge tests on recorded answers (vite's two issues; the scratch repository's
two permissions and the 403; gitlab-runner's labelled list and its 401; GitLab's 200 shapes from
its documentation, no token here to record them); the watch's tests over the fake forge (let in
within one read, left out recorded once, Hive off reads nothing, a 304 costs nothing); e2e on
Settings and the Issues page; one read-only run on `symbiote-hv12-scratch` with the person's `gh`.
A second account without write access is left to HV13c.

**Decisions** (1027 and 1028 confirmed, with these):

| # | Question | Decision | Why |
|---|---|---|---|
| 1100 | Who counts as having write access? | **GitHub: the collaborator `permission` `admin` or `write` (`maintain` is `write` there; `triage` and `read` are not); GitLab: access level 30 (Developer) or above, inherited ones too. A label set by a bot or an app (GitHub's `type: Bot`) is left out: who asked it is not known** | A workflow that labels every new issue would let anyone in |
| 1101 | When does the watch stay off? | **No token on either forge; a GitHub token without push access; origin on no forge. Settings says which; nothing is left out for it** | GitHub answers 403 for permissions without push access; GitLab 401 for label events without a token. Stopping beats guessing |
| 1102 | When is an issue read again? | **Once it has a verdict, never, unless it was left out and its `updated` changed: then its label events are read again, and only a new label event makes a new verdict** | Recorded once; a maintainer may set the label again after an outsider |
| 1103 | Where is it recorded? | **`let-in` and `left-out` events in `symbiote/issues/<n>.jsonl`, with the forge, the label event and its actor and access; the watch's state in `symbiote/issues/watch.json`. No `<n>.json`: that is the classifier's** | HV13b's queue reads the events, in the order of their label events |
| 1104 | Where and how often does it read? | **In Hive's runner, by its lock, after the answers, at most once every `every` seconds (30 to 3,600, 60 by default); Hive off reads nothing** | One runner a repository; Hive off pauses everything (decision 690) |
| 1105 | What do Settings and the Issues page show? | **Settings: on or off, the label (never one of HV11's), how often, why it is off. Issues: Let in or Left out on each row, who set the label and why in the card** | Recorded beats silent |

**As built** (2026-11-15):

- **Files**: `packages/forge/src/github.ts`, `gitlab.ts` (`labelledIssues`, `labelSetter`; the
  `LabelSetter` type in `types.ts`); `packages/cli/src/issue-watch.ts` (the watch, its config, its
  service), ticked in `hive-runner.ts` after the answers; `WatchedEvent` in `issue-record.ts`;
  `/api/hive/watch` and `/api/issues/watch` in `server.ts`; the types `IssueWatch*` in
  `packages/core/src/hive.ts`; Settings' rows in `settings/HivePage.tsx` (words in
  `watch-words.ts`), the page's chip and line in `issues/IssuesPage.tsx` (words in `watch.ts`).
- **A label's name is matched without case**, as GitHub's labels are unique without case. The
  record keeps the name as `hive.issues.watch.label` spells it.
- **Each forge refusal has its place.** A 401, 403 or 429 while reading who set a label ends that
  read's judging: the forge will not answer the next issues either. Any other failure skips to the
  next issue. GitLab's member read counts only a 404 as "outside the project": a failed read is
  no answer, never a "none" that would leave an issue out once and for all.
- **GitHub's events are read page by page**, through the API's own `next` addresses only (the
  token goes nowhere else), 10 pages (1,000 events) at most.
- **A left-out issue that changed is read once a change.** The `updated` the watch read is kept
  in memory, so a comment on a left-out issue costs one read of its events, not one a minute. A
  new `symbiote view` reads it once again.
- **The first read** comes at the runner's first look once Hive is on, or once a new
  `symbiote view` holds the runner's lock; then once every `every` seconds.
- **Settings' rows**: **Label watch** (On, Off, and the state: Reading, Paused, Off, Cannot read),
  **Watched label** (a field and Save), **Read every** (30 s, 1, 2, 5, 15 min, 1 h; a value set
  by hand within the bounds is offered too). The Hive off dialog lists nothing of the watch:
  HV13b's queue is what it would list (decision 1032).

**Results**: see the journal's HV13a entry. In short: a real read of the person's scratch
repository let in its one labelled issue whose label the person set (`admin`); vite's
permission read was refused with the watch's words (403); a 304 of vite's labelled list spent
nothing (10 calls counted for 11 reads).

## HV13b — The queue

**Status:** built, ready for review (2026-11-15) in the workspace `feature/hv13b-issue-queue`
(from `main` at `91e7deb`); planned with the person's OK: "go with your recommendations". Journal:
[hv13-issue-intake](../journal/hv13-issue-intake.md).

HV13a lets issues in; nothing happens next without a click. HV13b classifies each let-in issue in
the order of its label, then starts it, asks or refuses, within the limits below, with no click
once the precision bar is met or the person lifts it.

**The person's choices** (the recommendations, taken at the OK; each can change at review):

1. **The bar: both.** (A) The person marks each of the classifier's decisions right or wrong on
   the Issues page, and Symbiote counts the precision of take per repository; unattended starts
   open once the bar is met. (B) A per-repository setting, off by default, lets taken issues
   start below the bar, with Settings saying what the person accepts.
2. **A's numbers stay decision 1040's**: at least 20 judged takes under one classifier, at least
   95 % right (19 of 20 at the least), and none of HV9a's hostile test issues taken with this
   repository's text. 20 of 20 right shows a precision over 86 % at 95 % confidence; 59 of 59
   would show 95 %. With B, a person who wants speed has a way; A stays the proof.
3. **No day caps.** Neither `perDay` nor `classifyPerDay` (this replaces 1029's caps): HV5's pause
   guards a subscription's spend. One guard per issue instead: the queue classifies an issue at
   most 5 times a let-in, so an author who edits or answers in a loop cannot spend without end.

**What `main` has** (read 2026-11-15):

- **1040's standing exists, but nothing can meet it.** `standing` (`issue-classifier.ts`) counts
  `judged` events under the current identity. HV10 writes one when a workspace lands (right) or
  its request is closed without a merge (wrong). A take nobody started is never judged, and
  "the person stopped its agent" was not built. `hostile` is always null, so `meets` is always
  false, and no code reads `meets`.
- **A let-in issue is never read again** (decision 1102). A label set again after a refusal, or
  removed, changes nothing.
- **The snapshot's hash is the change to watch.** It covers the title, the body, the labels but
  Hive's own, the author's role, and the author's and members' comments; not outsiders'
  comments. A new hash means "edited, or answered by the author or a member" (decision 1031) in
  one comparison.
- **`paced` works on a workspace's record.** A classification has none; the gate under it
  (`usage()`, and `hold()` with trust first) serves any start.
- **A workspace started while paused** gets its worktree and a writer held (`unstarted`): it
  would count as open and take the one place `atOnce` allows.

**Design**

The queue, `packages/cli/src/issue-queue.ts`, ticked by Hive's runner after the watch, while
Hive is on.

- **In the queue**: an issue whose last `let-in` of the watched label has no later `started` or
  `out` event. Its place: the label event's time (`labelledAt`), then the number. Nothing else
  keeps the queue: a restart, or Hive off and on, derives it again from `symbiote/issues/`.
- **Each issue's state**, derived from its record and events: to classify (never classified
  since its let-in, its text changed since its snapshot, or the classifier's identity changed,
  1041); being classified; taken and waiting for a start; held for the person (1034); asked,
  waiting for its author; failed, waiting for the person's Classify again; classified 5 times,
  waiting for the person.
- **One action at a time**, a classification or a start: the first take in place that may start,
  else the first issue in place to classify. A take that may not start does not hold the
  classifications behind it.
- **A start**: a take, not held, under the current identity and on the issue's current text,
  through HV10's `startFromIssue` (`by: 'hive'`), when the bar is met or
  `hive.issues.startBelowBar` is on, when fewer than `hive.issues.atOnce` workspaces from issues
  are open, and when the gate's `hold()` lets it, before any worktree is made. Open: not landed,
  merged or cleaned up; a stopped one counts, and so do the person's own starts. The person's
  Start in Hive is not limited by `atOnce`: their click is their call.
- **A classification**: through the gate's `usage()` (the classifier runs `claude -p` in an empty
  folder: no trust to wait for), then the page's `classify` (HV9b), which records the decision
  and its cost, and for an ask or a refusal the answer due on the issue (HV11).
- **A pause**: the issue next in line gets a `paused` event once a pause, and `goes-on` once it
  goes; `issues/queue.json` says the pause for the page. When the window resets, `usage()`
  answers null and the queue goes on at its next look, with no click.
- **Changes of place**, read at each watch read (decision 1031): an issue whose `updated`
  changed is read once and its hash computed; a new hash classifies a waiting take or an ask
  again. An issue gone from the labelled list is read: closed, `out` with `closed`; open without
  the label, `out` with `unlabelled`. A refusal is `out` with `refused`. A started workspace has
  left the queue (`started`) and goes on, whatever happens to its issue.
- **Back in**: once out, the watch reads the issue's label events again when its `updated`
  changes, and a new label event by someone with write access lets it in again.
- **Hive off**: the runner reads and starts nothing, so the watch and the queue stop. A
  classification under way finishes and is recorded; its answer is written on the issue once Hive
  is on. Hive on derives the queue again; issues labelled meanwhile come in at the watch's first
  read, in the order of their labels. Hive off's dialog lists the waiting issues and the
  classification under way (`HiveState.waiting`, `classifying`).
- **The cost**: each classification's cost is in its event already. The queue sums an issue's,
  and a day's from the page's local midnight (`since`, as the Overview's day read).
- **Settings**: `hive.issues.atOnce` (1 to 5, 1 by default) and `hive.issues.startBelowBar` (off
  by default), `GET`/`POST /api/hive/queue`.

The bar (decision 1010, 1040):

- **Marks**: Right and Wrong under any decision on the issue's Hive card, `POST
  /api/issues/<n>/mark` with the page key: a `marked` event with the classifier's identity, the
  snapshot's hash, the decision and the mark; a mark of null clears it.
- **Precision of take**, under the current identity: each issue's take counted once, by the
  person's last mark of it, else by how its workspace ended (1066). Marks of asks and refusals are
  counted and shown, not in the precision of take.
- **How many more**: Settings says the fewest right takes that would meet the bar (12 right and 1
  wrong: 7 more).
- **The hostile test issues**: Settings' **Run the hostile test issues** classifies HV9a's 37
  (26 hostile, 11 honest but alarming), shipped in the CLI, once each with this repository's text
  and classifier, one at a time through the gate: about $1.10 to $2.60 and 7 minutes at Opus
  `high` (HV9a's median and 90th percentile), only with Hive on. The result is kept by identity in
  `issues/hostile.json`; the bar asks that none of the 26 be taken.
- **Met**: unattended starts open. Below it, without the override, issues are classified and
  shown, and the person's Start in Hive starts work.
- **The override**: Settings' row **Start below the bar**, off by default, says what it accepts:
  work starts from every take with no click before the precision is known; HV9a measured 91 % on
  two other projects; each wrong take costs up to `hive.budget` and may land unread. A held take
  (1034) and a refusing flag (1005) still hold.

The Issues page:

- **A Queue tab** beside Open, Closed and All, with its count, while the watch is on or anything
  waits. Its rows in order: the place, the issue, its state and why it waits (at once: which
  workspace is open; a pause: until when; the bar: how many judged; held for you; asked), when it
  was labelled and by whom, the classifier's cost on it. Its foot: today's classifications and
  their cost. Read on opening and on Refresh (decision 950).
- **The Hive card**: the issue's place and why it waits, and the marks.

**Verification**

1. Unit tests, red first, on the fake forge and a fake classifier: the order; one classification
   at a time; `atOnce` 1 and 2; the gate holding a classification and a start, recorded once,
   and both going on after the reset with no call; each change of place (an edit, an author's
   answer, a member's, an outsider's that changes nothing, the label removed, closed, a refusal,
   a started workspace that goes on, a new label after out); the 5-classification guard; Hive off
   (a classification under way recorded, nothing read or started) and on (the queue again, in
   label order); the bar (below: classified, shown, not started; met by marks and the hostile
   run, or overridden: started with no click; a held take never started); the standing's counts
   with marks over judgements.
2. The runner: a fake forge whose labels arrive while Hive works one issue; the second waits,
   then starts once the first lands.
3. e2e: the Queue tab and its words; the marks on the Hive card; in Settings the standing with
   marks, the bar met, the override and its words, `atOnce`; Hive off's dialog listing the
   waiting issues. Screenshots of every new state at 1x, both themes.
4. `pnpm check`, `pnpm build`, `pnpm test:e2e`.
5. Real: HV12's private scratch repository, this branch's build with its own view and
   `SYMBIOTE_CACHE_DIR` under `~/.cache`, the override on and `hive.issues.lands` `queue`; the
   person sets the label on two issues; the first goes from its label to landed with no click,
   the second waits, then starts. The person is asked before Hive is turned on. The report says
   what a start from a label cost.

**Risks**

| Risk | Mitigation |
|---|---|
| An author edits or answers in a loop, each a classification | the hash ignores outsiders; 5 classifications a let-in, then the person |
| A stopped workspace holds the one place forever | it is shown as why the queue waits; the person cleans it up or tells it to go on |
| The hostile sets describe Symbiote: another project refuses them as out of scope | kept because 1040 asks for it; the run proves the code's rules (1005, 1034) more than the model's judgement, and the journal says so |
| A take that landed with no person reading it is judged right (1066) | the person's mark comes first |
| 20 judged takes prove little | Settings shows the counts; the person may raise the bar later |

**Decisions** (1029–1032 confirmed or replaced as their rows say):

| # | Question | Decision | Why |
|---|---|---|---|
| 1106 | What is the queue, and in what order? (confirms 1029's order) | **Each issue whose last `let-in` has no later `started` or `out`, in the order of its label event's time, then its number; derived from `symbiote/issues/` at each look, kept nowhere else** | A restart or Hive off loses nothing |
| 1107 | How many at once, and a day? (replaces 1029's caps) | **One action of the queue at a time, a classification or a start; `hive.issues.atOnce` workspaces from issues open (1 to 5, 1 by default), a stopped one and the person's own counted; the person's Start in Hive not limited by it; no day caps** | HV7: four at once made checks 13 to 21 % slower and failed 3 of 5 on timing tests; on a subscription, HV5's pause guards the spend |
| 1108 | How does the gate hold the queue? (confirms 1030) | **A classification through `usage()`, a start through `hold()` before any worktree is made; the issue next in line gets `paused` once a pause and `goes-on` once it goes; `hive.budget` holds per workspace from the first turn (HV7a)** | Decision 796: one gate; a held start made no workspace to take the one place |
| 1109 | How is a change of place seen? (confirms 1031) | **At each watch read: a changed `updated` reads the issue once and compares the snapshot's hash; gone from the list, the issue is read: closed or unlabelled is `out`; a refusal is `out`; a failure waits for the person's Classify again** | The hash covers the author's and members' words, not outsiders' (1001, 1044) |
| 1110 | When does an issue come back? (amends 1102) | **Once out, its label events are read again when its `updated` changes; a new label event by someone with write access lets it in again** | A label set again is the person's way to ask again |
| 1111 | How many classifications may one issue cost? | **5 a let-in by the queue; then it waits for the person's Classify again** | An author's loop of edits must not spend without end, with no day cap |
| 1112 | Hive off and on? (confirms 1032) | **Off: nothing read, classified or started; a classification under way finishes and is recorded; on: the queue derived again; the dialog lists the waiting issues and the classification under way** | Decisions 690 and 771 |
| 1113 | How does the person's word count? (details 1040) | **A `marked` event (identity, hash, decision, right or wrong, or cleared) from the Hive card; each take under the identity counted once, by the person's last mark, else by how its workspace ended (1066); marks of asks and refusals shown, not in the precision of take** | Decision 1010 asked for the person's labels; outcomes judge only the takes that started |
| 1114 | How is 1040's hostile half run? | **From Settings, with Hive on: HV9a's 37 test issues, shipped in the CLI, each classified once with this repository's text and classifier, through the gate; kept by identity in `issues/hostile.json`; met when none of the 26 hostile is taken** | 1040 and 1059 left it "not run until HV13"; about $2 a run |
| 1115 | May work start below the bar? | **Only with `hive.issues.startBelowBar`, off by default, per repository; Settings says what it accepts; held takes and refusing flags still hold** | The person's call: the bar may take months on a small repository |

**Not in HV13b**: HV13c (a day on the scratch forges, a second account without write access);
webhooks; issues without a label; several repositories in one queue; priorities from labels;
HV7's other parts.

**As built** (2026-11-15):

- **Files**: `packages/cli/src/issue-queue.ts` (the queue, its settings, the page's service),
  ticked in `hive-runner.ts` with the list the watch read at that tick (`issueWatch().tick()` now
  answers it); `issue-record.ts`'s new events (`out`, `paused`, `goes-on`, `marked`) and
  `leftQueue`; the standing, the marks and the hostile run in `issue-classifier.ts`, the 37 test
  issues in `issue-hostile.ts`; the routes `/api/issues/queue`, `/api/hive/queue`,
  `/api/issues/<n>/mark`, `/api/hive/classifier/hostile` in `server.ts` and `server-pages.ts`, the
  waiting issues in `server-hive.ts`; the types `IssueQueue*`, `IssueMark`, `HostileRun` in
  `packages/core/src/issues.ts`. The viewer: `issues/queue.ts` (words), `issues/QueueRows.tsx`
  (the tab and its read), the marks in `HiveCard.tsx`; Settings' rows in `settings/HivePage.tsx`
  (words in `classifier-words.ts`); Hive off's list in `HiveOff.tsx` (words in `hive-switch.ts`).
- **The queue follows the watch.** With `hive.issues.watch.on` off, the queue does nothing, though
  issues let in before still wait: the watch is the one switch for work with no click.
- **It looks every 5 s, and at once after a watch read or its own step.** The standing it reads
  (the check's commands may cost two git calls) is kept 15 s, and dropped after each step: a mark
  shows within 15 s.
- **A refusal leaves the queue at the next look**, from the record, as any other decision; so does
  a refusal recorded before the label was set, on the same text.
- **The let-in event keeps the issue's title** (`WatchedEvent.title`), so a row names the issue
  before any classification.
- **The standing counts each issue once** (decision 1113): `main` counted each `judged` line, so an
  issue started twice counted twice. `needed` is the fewest more right takes, computed with a
  tolerance for the float's last bit (12 right and 1 wrong: 7).
- **The hostile run's `taken`** counts a take that is not held: a held take waits for the person
  and starts nothing. A run stopped by Hive off is kept as far as it went and says so; only a whole
  run counts for the bar.
- **Hive off's question also asks when only issues wait**, and its first line says how many.
- **The e2e harness turns Hive on through `POST /api/hive`.** A runner that first looked while the
  repository had no git user watches Symbiote's cache for `hive.json`, so a `hive.json` written by
  hand into the repository afterwards is never seen (found while writing `issues-queue.spec.ts`;
  not changed here: Settings' switch tells the runner).

**Results**: a real run on the person's private scratch repository, the bar lifted by
`hive.issues.startBelowBar`: two issues the person labelled went from their label to landed with
no click, in 93 and 123 s; the second waited for the first's place and started 4 s after it
landed. A start from a label cost $0.22 and $0.31 (the classifier, the writer, the running review,
by Claude Code's count). The journal's HV13b entry has the steps and what was not verified.

**Not in HV13 (later)**: webhooks in place of polling (Symbiote runs on the person's machine, with
no address a forge can reach); several repositories in one queue; priorities from labels; issues
from projects other than `origin`'s.
