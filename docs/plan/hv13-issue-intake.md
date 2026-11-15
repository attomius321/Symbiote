# HV13 — Issues come in: a label watch and a start queue

[Index](../PLAN.md) · [Journal](../journal/hv13-issue-intake.md); first measured in
[the chore's journal](../journal/chore-hive-issue-loop-gaps.md)

**Status:** planned (2026-11-12) by the chore `chore/hive-issue-loop-gaps` (from `main` at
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
| 1029 | In what order, and how many? | **The order of the labels; one classification at a time; `hive.issues.atOnce` workspaces from issues, 1 by default; 5 starts and 20 classifications a day by default** | Four workspaces at once made checks 13 to 21 % slower and failed 3 of 5 on timing tests (HV7) |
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

**Not in HV13 (later)**: webhooks in place of polling (Symbiote runs on the person's machine, with
no address a forge can reach); several repositories in one queue; priorities from labels; issues
from projects other than `origin`'s.
