# Live in normal mode: a design, kept apart from Hive's

What a Live page for normal mode should look like, and how to build it so that it stays apart from
Hive's Live and adds no bug to it. The person's question (workspace `spike/normal-live-design`,
19 November 2026): Live today draws only Hive's working groups. In normal mode the person is the one
in the loop, not Hive.

Designs only: static HTML, CSS and SVG in normal mode's theme as it is on `main` (`0b61c0c`),
rendered by Chromium at 1×, 2560 × 1360 and 1440 × 900, dark and light. Nothing in `packages/`
changed. Every screen is drawn from a real moment of this repository's records, replayed by
[measure.mjs](measure.mjs).

Review page: [index.html](index.html), published as <https://claude.ai/artifact/Prze1d6T74JwyUbRiK8Q4k>
(private to its owner until shared).

![Take B, Turns, on 3 November at 18:30](proofs/b-2-day.webp)

## The answer

**Take B, Turns.** The participants (Nucleus, You, the merge queue, `main`) sit on a band at the
top. Under the band, each open workspace is a lane:

- what started its turn, and who: you, Nucleus, the brief, or a background task;
- its last 15 minutes as a ribbon, coloured by kind of work (the Activity tab's colours);
- its calls, newest first, with the one running now.

A lane that waits for you shows what it waits for, with its one action. Wires run from a lane up
to the participant it talks to.

It is the one take that shows what the records say matters: in 27 % of the time an agent was
working, two or more were, and in 38 % one worked while another waited for you. It is not the
Overview drawn again (see [Why not just the Overview?](#why-not-just-the-overview)).

Build it in three steps (V117a–c, [below](#the-build-plan)). Each step lands only with its proof,
and a test fails if the normal-mode code and Hive's import each other.

## What the records hold

Measured with `node spikes/normal-live-design/measure.mjs` on this repository's records
(`symbiote/`, read only) and the merge queue's file in the cache. The records run from
20 October to 19 November 2026.

| Record | What it holds |
|---|---|
| `symbiote/workspaces/` | 228 workspaces: 9 open, 103 started by Nucleus, 6 through `symbiote mcp`, 187 plan first, 13 Hive's, 118 merged |
| `symbiote/threads/` (225 files) | 1,766 prompts, 842 reports, 525 notices, 360 starts, 227 ends, 99 asks, 52 sends |
| `symbiote/activity/` (171 files, 59 MB) | 35,221 tool calls |
| `symbiote/reviews/` | 226 verdicts, every one an Approve (no Request changes, no Comment) |
| `symbiote/nucleus-activity*.jsonl` | Nucleus's conversation (573 prompts, 545 reports), 1,939 tool calls, 107 Confirms |
| `<cache>/state/<repo>/merges.json` | the merge queue's last 6 merges only, from 19 November 08:43 |

**Several agents at once.** The script replays every workspace's state every 30 s from
20 October to 19 November:

- An agent was in a turn for 107 hours in all.
- 27 % of that time, two or more agents were in a turn; 7 %, three or more. The most at once was
  five (31 October, 09:42).
- 38 % of that time, an agent was in a turn while another waited for you.

### Five things the replay had to learn

These are the build's traps. Each becomes a test in step 2.

- **Most prompts are not yours.** Of the threads' 1,766 prompts:
  - 1,005 are Claude Code's background-task notifications (`<task-notification>`);
  - 226 are briefs;
  - 50 are messages from Symbiote's agents (`<agent-message>`);
  - only 485 were typed by you.

  Nucleus's 573 prompts split the same way: 408 yours, 165 task notifications. A wire "you said"
  must check the prompt's origin.
- **Nucleus's Symbiote calls are written twice:** once by Claude Code's hook
  (`mcp__symbiote__start_workspace`) and once by Symbiote's MCP server (`start_workspace`), with
  different ids. Counting both doubles the 113 starts.
- **A turn can end unrecorded.** There are 360 session starts but only 227 ends. On 19 November,
  `feature/v112e-live-page` still read as "in a turn" since 17 November. The replay calls a turn
  quiet after 20 minutes with no prompt or call; the page should read Claude Code's state, as the
  sidenav does.
- **Each Nucleus start goes through your Confirm.** There were 107 asks: 88 confirmed, 10
  declined, 9 expired and 3 confirmed late. At 09:36 on 19 November you declined a start and
  Nucleus asked again 33 s later. "Nucleus asks you to confirm" is a real wire.
- **The merge queue forgets.** `merges.json` keeps the last 6 merges, so before 19 November 08:43
  no merge can be drawn. The proofs of earlier moments say "not kept for this day", not "empty".

## The moments

All times UTC. The workspace records, threads, activity, reviews and Nucleus's records are as they
were at that second. [src/moments.js](src/moments.js) is written by
[moments.sh](moments.sh).

| # | Moment | What holds |
|---|---|---|
| 1 | `several`, 31 Oct 09:42:00 | Five agents in a turn at once, the most in the records |
| 2 | `day`, 3 Nov 18:30:30 | Three agents in a turn. `fix/overview-fits-the-page`'s plan waits for your OK; Nucleus started it 4 min before. `fix/failed-merge-hides-workspace`'s report waits for your review |
| 3 | `nucleus`, 19 Nov 09:37:05 | Nucleus in a turn, just after starting `feature/hive-reviewer-words` (you confirmed at 09:37:01, its agent started at 09:37:02); two other agents at work |
| 4 | `merge`, 19 Nov 09:41:00 | `feature/hive-reviewer-words`'s plan waits for your OK; `feature/history-hive-cost` is merging (`pnpm check`, 1:09 in); `fix/card-moves-hidden-frame` at work |
| 5 | `queue`, 19 Nov 12:36:00 | Two merges queued: `fix/card-moves-hidden-frame` checking after the merger's agent resolved a conflict in `docs/PLAN.md` (5.5 s); `feature/hive-reviewer-words` 2nd |

## Three takes

| Take | What it is | For | Against |
|---|---|---|---|
| [A · The spine](proofs/a-4-merge.webp) | Hive's Live with normal mode's participants: Nucleus · You · Landing on one line. Each workspace is a group in a fixed slot, its loop Plan · Work · Review · Merge as the stage track | One page language in both modes: learn it once. Every wire is one channel from the spine | It is the Overview's inbox drawn as a star: every violet wire ends at You. The loop's four stations are mostly idle (a workspace sits at Work for hours), and an agent's turn is one line. With three groups the canvas is mostly empty (proof 3) |
| **[B · Turns](proofs/b-2-day.webp)** (recommended) | The band of participants on top; each workspace a lane under it, its turn as it moves: who started it, a 15-minute ribbon of kinds of work, the calls, the one running. A lane waiting for you shows the plan, question or report and its one action | Several agents' turns side by side, as they happen: the 27 % of agent time with two or more. Who started each turn, so a background task is not mistaken for you. Wires only where a lane talks to someone. Uses records already written | A lane is tall: at 1440 × 900, five lanes take two rows of three and show 1–3 calls each (proof `b-1440-several`). A workspace no agent works in takes a lane too |
| [C · The hour](proofs/c-2-day.webp) | Time left to right over the last 60 minutes, now at the right edge. Nucleus, each workspace and the merge queue are rows: turns amber with a tick a call, waits for you violet, merges striped. Your messages and Approves are marks; Nucleus's starts and the Approves are wires down to the row they reached | How long each waited for you, at a glance. On 3 November, Settings page's plan waited 14 minutes for your OK while two others worked (proof `c-2-day`). Overlaps and hand-offs | Who acts now is a sliver at the right edge, the same weakness as Hive's take C. Nothing to act on in place |

Every proof is in [proofs/](proofs): `<take>-<n>-<moment>[-light].webp` at 2560 × 1360, and
`<take>-1440-<moment>[-light].webp` at 1440 × 900 for `several` and `merge`. Each take is drawn on
all five moments, dark and light: 42 screens.

## Why not just the Overview?

The normal Overview (V91) answers "how is the day going, and what do I do next". It shows:

- the figures;
- the inbox, with one action a workspace;
- *Agents at work*, one row an agent: its newest call (`activity.doing`) and its time;
- the merges under way, the merges of today, usage, and today's events.

That suits the 73 % of agent time when one agent works alone.

Take B answers "what are my agents doing right now, together". Each lane shows:

- the last 15 minutes of its turn;
- what started it, and who;
- which calls ran long: in proof `b-2-day`, `fix/static-loadings` has run `pnpm check` for 2:19,
  and `fix/settings-page` spent 6:46 in one Playwright run;
- whether it is exploring, testing or editing, by colour.

What waits for you sits inside the lane that waits, with its action, next to the lanes still
working. The Overview cannot show this without becoming Live. Take A is the honest test of the
other way round: it draws the Overview's inbox as a graph, and the graph adds nothing to it.

## Wires and their sources

Every wire a take draws: its record, the event kind, how many the records hold, and whether
`/api/events` sends it today (checked in `packages/cli/src/events.ts`, the parts' readers and
`WorkspaceActivity` in `packages/core/src/workspace-activity.ts`). "Touched only" means the stream
names the file that changed (V94c's `touched` event) but sends none of its content.

| Wire (from → to) | Record | Event kind | In the records | On the stream today | Takes |
|---|---|---|---|---|---|
| Nucleus → a workspace: started it | `nucleus-activity.jsonl`; the workspace's record | `start_workspace` call; `confirm` answered `confirmed`; record `via: nucleus`, `created` | 113 calls, 103 workspaces | Partly: the `workspaces` part has `via` and `created`. The call is touched only | A B C |
| Nucleus → You: confirm a start | `nucleus-activity.jsonl` | `kind: confirm`, `stage: asked`, then `ended` with an `answer` | 107 asks (88 confirmed, 10 declined, 9 expired, 3 late) | Yes, while it waits: the `asks` part (`McpAsk`: `words`, `by`, `at`, `until`) | A B |
| You → Nucleus: your message | `nucleus-activity.jsonl` | `kind: prompt`, not `<task-notification>` | 408 (and 165 task notifications) | State only: the `nucleus` part's conversation `state`. The text is touched only | A B C |
| Nucleus → You: its report | `nucleus-activity.jsonl` | `kind: report` | 545 | State only, as above | B (its line) |
| Nucleus → a workspace: a message | `threads/<branch>.jsonl` | `kind: sent`, `by: nucleus`, then a `prompt` `<agent-message>` | 25 | Touched only | B (who started the turn) |
| The brief → a workspace | `threads/<branch>.jsonl` | the first `prompt` ("You are starting…") | 226 | `workspaces`: `activity.since`, `agent.state` | B C |
| You → a workspace: your message, your OK | `threads/<branch>.jsonl` | `prompt`, typed (no `<task-notification>` or `<agent-message>`) | 485 | State only: `agent.state` working, `activity.since`. The text is touched only | A B C |
| A background task → its agent | `threads/<branch>.jsonl` | `prompt` `<task-notification>` | 1,005 | As above | B (not a wire: "a background task ended") |
| A workspace → You: plan ready | `threads/<branch>.jsonl` | the first `report` of a plan-first workspace | 185 plans | Yes: `workspaces` (`planFirst`, `ahead`, `activity.report`'s first 200 characters), which `workspaceNext` reads as Plan ready | A B C |
| A workspace → You: a question | `threads/<branch>.jsonl` | `asks`, tool `AskUserQuestion` | 42 | Yes: `workspaces`, `activity.asks` | A B C |
| A workspace → You: a permission | `threads/<branch>.jsonl` | `asks` with another tool; `notice` `permission_prompt` | 57; 71 | Yes: `activity.asks`, `agent.waitingFor` | A B C |
| A workspace → You: its report, to review | `threads/<branch>.jsonl` | `report` | 842 (plans included) | Yes: `activity.report`, 200 characters | A B C |
| An agent's own calls (a lane's trail, not a wire) | `activity/<branch>.jsonl` | `phase: start` / `end`, `tool`, `subject`, `about`, `ms` | 35,221 | Newest only: `activity.doing` and the count `activity.tools`. The trail is read per workspace by the Activity tab | A (newest), B (15 min), C (the hour, as ticks) |
| You → the merge queue: Approve | `reviews/<branch>/<you>.json` | a verdict with `event: approve` | 226 | Yes: `reviews` | A B C |
| The merge queue: its check running | `merges.json` | an entry: `queued`, `check.started`, `check.steps` | 6 kept | Yes: `merges` | A B C |
| The merge queue → the merger's agent: a conflict | `merges.json` | `conflicts`, `resolution` (`agent`, `ms`) | 1 of 6 | Yes: `merges` | A |
| The merge queue → a workspace: a failed check | `threads/<branch>.jsonl` | `sent`, `by: merger` | 16 | Touched only | B (who started the turn) |
| The merge queue → `main`: landed | `merges.json` | `state: landed`, `landed`, `pushed` | 6 | Yes: `merges` | A C |
| Not drawn | `threads/` | `notice` `idle_prompt` (452) repeats a report; `start`/`end` (360/227) are sessions, not messages | | | |

So take A could be built on today's parts. B needs three things the stream does not send: each
open workspace's recent calls, the origin and first words of what started its turn, and
Nucleus's starts. C needs an hour of each, which no part keeps. That is step 2's new part.

## The build plan

The next free numbers on 19 November: milestone **V117** and decision **1218**, on `main` and on
every branch and worktree (`spike/human-review-graph` and `feature/hive-reviewer-words` stop at
V114 and 1210; `main` at V116 and 1217). Recheck both when V117 is planned. Each step is a
workspace of its own and lands only with its proof.

The brief counted Hive's names in Live's engine as 5 in `live-layout.ts`, 12 in `live-card.ts` and
2 in `LiveNodes.tsx`. The engine has more:

- `live-flow.ts:254`: the stations' names;
- `live-pick.ts`: `HIVE_PICK`, `kind: 'hive'`;
- `live-keys.ts:16,69`;
- `useLiveKeys.ts:104–125`: `LIVE_SHARED`, `'hive'`;
- `LiveCanvas.tsx:59,260,273`: `HIVE_PICK`.

Two engine files also import Hive's modules: `live-age.ts` and `LiveNodes.tsx` take `clockWords`
from `workspaces/hive-live.ts`, and `LiveHover.tsx` takes `SaidLine` from `LiveDetails.tsx`.

### V117a · A refactor: Live's engine takes its mode

The engine draws whatever participants and stations the mode using it passes, and holds no
normal-mode code.

- **New**
  - `packages/viewer/src/live/live-spec.ts`: the engine's `LiveSpec` type: the spine's regions and
    participants, the stations in order, the station shown only when a group asks for it (Hive's
    request), the core participant (larger disc, tether target, the pick when nothing is picked),
    the round's arc (from, to), the icons, and the groups' sides and size per scale.
  - `packages/viewer/src/live/hive-live-spec.ts`: Hive's values, moved out of
    `live-layout.ts:28–41,241,374,486,521–531,590`, `live-flow.ts:254`, `LiveNodes.tsx:71,154`,
    `live-pick.ts` and `live-keys.ts:69`.
  - `packages/viewer/src/ui/clock-words.ts`: `clockWords`, re-exported by `hive-live.ts`.
  - `packages/viewer/src/live/LiveSaid.tsx`: `SaidLine`, imported back by `LiveDetails.tsx`.
- **Changed to read the spec:** `live-layout.ts`, `live-flow.ts`, `live-pick.ts`, `live-keys.ts`,
  `useLiveKeys.ts`, `LiveCanvas.tsx`, `LiveNodes.tsx`, `live-age.ts`, `LiveHover.tsx`.
  `LivePage.tsx` passes `HIVE_LIVE`.
- **Kept as it is:** Hive's pick keeps `kind: 'hive'`, because `writeLiveView` stores the pick in
  the browser and a renamed kind would drop every stored view.
- **Left alone**
  - `packages/core/src/live.ts`: `LiveShared` and `LiveStation` stay Hive's wire types.
  - `packages/cli/src/live-wires.ts`, `live-read.ts`, `events.ts`.
  - Hive's own modules: `live-card.ts`, `live-words.ts`, `live-groups.ts`, `live-hover.ts`,
    `live-figures.ts`, `LiveDetails.tsx`, `useLive.ts`.
- **Proof**
  - The first commit adds `packages/viewer/test/live-golden.test.ts`, on `main`'s code. For each
    of V112a's real records in `test/fixtures/live/` (the 8 moments and `records/`) it writes
    `liveLayout` at 1,828 and 1,016 px, and `liveNodes` and `liveEdges`, with
    `toMatchFileSnapshot` to `test/__snapshots__/live/`. It passes before the refactor and must
    pass after it with no `-u`.
  - `live-layout.test.ts` and every `live-*.test.ts` pass. Their diff against `main` is import
    lines only.
  - The e2e specs `live`, `live-card`, `live-page` and `live-run` pass with no change.
    `git diff main -- packages/viewer/e2e` is empty.
  - `pnpm check`, `pnpm build`, `pnpm test:e2e`.
- **Guard:** `packages/viewer/test/live-modes.test.ts` reads the engine's files, listed by name in
  the test. It fails when one of them:
  - imports a Hive module (`hive-live-spec`, `live-words`, `live-card`, `live-groups`,
    `live-hover`, `LiveDetails`, `LivePage`, `useLive`, `../workspaces/hive-*`,
    `../settings/hive-*`, `../overview/hive-*`);
  - holds one of Hive's names as a string literal (`'hive'`, `'alpha'`, `'write'`, `'request'`,
    the rest of `LIVE_SHARED` and `LIVE_STATIONS`).

  A new engine file must be added to the list. A second check fails on any file in `src/live/`
  missing from both the engine list and Hive's list.

### V117b · Normal mode's wires: a stream part of its own

New files only. The only shared files that change register the part.

- **New**
  - `packages/core/src/normal-live.ts`: types only. The part `NormalLive` holds:
    - Nucleus: its `state`, its newest call, its starts of the last 2 minutes and its pending
      Confirms' ids;
    - each open workspace that is not Hive's:
      - its turn: since when, and who started it (`start`, `you`, `task`, `nucleus`, `merger`),
        with the first 200 characters;
      - its calls of the last 15 minutes, at most 60 (`at`, `tool`, `subject`, `about`, `ms`), raw:
        the viewer classifies them with `workspaces/activity/classify.ts`, as the Activity tab does;
      - what it waits for (plan, question, permission, report) and since when;
    - the wires that hold or were sent in the last 2 minutes.

    Exported from `index.ts` as types (one line).
  - `packages/cli/src/normal-live-read.ts`: reads the open workspaces' thread and activity tails
    (256 KB a file), the tail of `nucleus-activity.jsonl`, the merge queue and the reviews. On this
    repository's records (9 open workspaces), the tails take 8 ms.
  - `packages/cli/src/normal-live-wires.ts`: pure; records in, the part out.
  - Tests: `packages/cli/test/normal-live-wires.test.ts` on the records of this spike's five
    moments, copied into `test/fixtures/normal-live/`.
- **Registered**
  - `events.ts`: `turns` in `EVENT_PARTS` and in `ALONE`. In `partsOfRecord`, `turns` beside
    `workspaces` for `threads/`, `activity/`, `reviews/` and `workspaces/`, and for `nucleus*` and
    `merges.json`. In `partsOfWrite`, `turns` for `/api/workspaces`, `/api/merges`,
    `/api/nucleus` and `/api/mcp`.
  - `server-context.ts`, `command-view.ts`: the service, `read.turns`.
- **Left alone:** `live-wires.ts`, `live-read.ts`, `core/live.ts`, `core/hive-words.ts`, every
  `hive-*.ts`. The viewer is not touched.
- **Proof**
  - The part at each of the five moments equals a golden reviewed against the proofs here.
  - The five traps above are tests: task notifications are not yours; Nucleus's MCP calls are
    counted once; a turn with no prompt or call for 20 minutes is quiet; Confirms pair asked with
    answered; merges before the file's first are unknown.
  - `events.test.ts`' assertions are unchanged, with new cases for `turns`. A thread or activity
    write never yields `hive`.
  - `live-wires-real.test.ts` and `hive-live.test.ts` pass with no change.
  - A read of this repository's records stays under 20 ms.
- **Guard:** `packages/cli/test/live-modes.test.ts` fails when:
  - `normal-live-*.ts` imports `live-wires`, `live-read` or any `hive-*`;
  - `live-wires.ts` or `live-read.ts` imports `normal-live-*`;
  - `core/normal-live.ts` imports `live.ts` or `hive*.ts`.

### V117c · The normal-mode page

New files, plus the sidenav's entry.

- **New** in `packages/viewer/src/normal-live/`:
  - `NormalLivePage.tsx`;
  - `normal-live-spec.ts`: the engine's spec. Nucleus, You, the merge queue and `main` on the band.
    One station a lane, its turn. Lanes below the band only, as many columns as fit (380 px at
    least, 320 under 1,500 px);
  - `normal-lanes.ts`: pure. The part and the workspace list give the lanes, the ribbon's segments,
    the trail and what each lane waits for;
  - `normal-live-words.ts`, `useNormalLive.ts`, `NormalLane.tsx`;
  - `NormalLive.css`, added to `styles.css`'s list;
  - `live/LiveRoute.tsx`: picks the page, as `OverviewPage.tsx` picks `NormalOverview` or
    `HiveOverview`. Hive mode, or a Hive workspace open while Hive is off (decision 1178's case),
    gets Hive's `LivePage`; otherwise `NormalLivePage`.
  - Tests: `test/normal-lanes.test.ts`; `e2e/normal-live.spec.ts` with `e2e/normal-live-data.ts`
    (records mocked with `page.route`, as `overview-data.ts` does).
- **Changed:** the router's `/live` entry goes to `LiveRoute`. The sidenav lists Live in normal mode
  too: its condition now reads "normal mode, or `liveListed`", and `liveListed` itself does not
  change.
- **Left alone:** every file of `src/live/` but the new `LiveRoute.tsx`; Hive's data and words.
- **Proof**
  - `normal-live.spec.ts` on the five moments, screenshots compared with these proofs.
  - The four Live e2e specs pass with no change.
  - `targets.spec.ts` and `page-frame` include the new page.
  - The `viewer-check` skill: first paint, and a lane's update time on a real stream.
  - `pnpm check`, `pnpm build`, `pnpm test:e2e`.
- **Guard:** `packages/viewer/test/live-modes.test.ts` grows two checks:
  - `src/normal-live/**` imports from `src/live/` only the engine's listed files, and none of
    Hive's;
  - no file in `src/live/` imports `src/normal-live/`, `LiveRoute.tsx` excepted.

## Decisions taken

The person was not asked: this is a design workspace, and these are the designer's calls. They get
numbers (from 1218) when V117 is planned.

- **B, Turns, recommended**, for the reasons in the takes' table and the measured overlap.
- **The same page, Live, key `l`**, picked by mode as the Overview is. Hive keeps its page
  untouched.
- **A lane is a workspace with something open**: a turn, a wait for you, a merge. A landed one
  leaves its lane and counts in `main`'s line.
- **What started a turn is said, with who said it.** A background task's notification is never
  drawn as you.
- **What waits for you stays in its lane**, violet, with its one action (OK, Answer, Review). It is
  not moved to a list of its own: the Overview has that.
- **The kinds of work use the Activity tab's colours**, with names in the foot and on each lane.
  Colour is never alone: each call has its tool and words beside its square.
- **Wires only for what crosses**: a start, a message, a wait, a merge. An agent working on its
  own has no wire; its spinner and trail show it.
- **The merge queue's forgotten days are said**: "not kept for this day", never "empty".

## Contrast

Every ground is a mix of normal mode's tokens on `main`; no new token. Checked by
[contrast.mjs](contrast.mjs) (WCAG 2: words ≥ 4.5:1, marks and wires ≥ 3:1, region lines ≥ 1.2:1),
the full tables in [contrast.txt](contrast.txt). Every pair passes in both themes. The
lowest:

- muted words on your violet line in light: 5.86;
- the kinds of work on the ribbon in light, from explore at 4.31 to git at 4.96 (as marks: ≥ 3);
- the hour's bars' edges in light: amber 5.21 and violet 6.05, after the first draft's 2.27 and
  2.75 failed and took the full state colour.

## Files

| File | What it is |
|---|---|
| `src/live.html` | The page: `?take=a\|b\|c&moment=several\|day\|nucleus\|merge\|queue&theme=light` |
| `src/live.js` | A moment's model (states, words, wires) and the app's shell |
| `src/take-a.js`, `take-b.js`, `take-c.js` | The three takes |
| `src/live.css` | Normal mode's tokens on `main`, the shell and the takes |
| `src/moments.js` | The five moments, by `moments.sh` |
| `src/icons.js` | Lucide's icons (ISC) from `spikes/hive-constellation`, and Symbiote's Nucleus, bell and question |
| `measure.mjs` | The replay: counts (no option), a day's moments (`--scan=<day>`), every day (`--days=<from>..<to>`), a moment (`--at=<ISO>`), the export (`--export=`) |
| `counts.json`, `concurrency.txt` | Its output for the tables above |
| `shoot.mjs` | Renders every proof: `env -u WAYLAND_DISPLAY node spikes/normal-live-design/shoot.mjs` from the repository's root, after `pnpm install` |
| `contrast.mjs`, `contrast.txt` | The contrast check and its tables |
| `index.html` | The review page |
| `proofs/*.webp` | 42 proofs, 1×, lossless |
