# Hive's constellation: the working groups as a live graph

A design for Hive mode's live view as a graph. The person, after the terminal design
(`spikes/hive-terminal` on `feature/hive-terminal-design`): "The Hive's terminal is bad. I would like
a graph that represents the current working groups, like a constellation with all the agents
working, and a clear separation by workspace and branch. From there I can see some details and I can
jump to workspaces." (workspace `feature/hive-constellation-design`, 15 November 2026.)

Designs only: static HTML, CSS and SVG in Symbiote's theme as it is on `main` (`4dd173d`), rendered
by Chromium at 1×, 2560 × 1360 (the person's 27" 1440p at 100 %, the window maximized) and
1440 × 900, dark and light. Nothing in `packages/` changed.

Review page: [index.html](index.html), published as <https://claude.ai/artifact/SV9nGfath1JkcBbK2TJfDU>
(private to its owner until shared).

![Several groups at once](proofs/03-several.webp)

## The page

**Constellation**, a page in Hive mode's sidenav under the Overview (key `l`, free in today's
viewer). The canvas, and the details card beside it.

- **Working groups.** One for each workspace Hive drives: a card on the canvas, named by its branch
  in a tab on its top edge (as the review graph names a project's frame), with "from #13" when an
  issue started it. Inside, its loop: **Write · Check · Review · Land** as the stage track's
  hexagons, larger, each with its participant's fact under it (the writer's model, the check's time,
  the review's round, the queue's place). An arc goes back from Review to Write and carries the
  round: three pips, red for a round whose review proved defects, amber for this one, green for a
  round that passed. When the group lands by a pull request, the request is a round star beyond
  Land. One line at the bottom says who acts now and what they said or ran last.
- **What is shared** sits on one line through the middle, the spine, in the order work flows:
  **Issues** (the label watch, the issue queue, the classifier), **Hive** (Alpha Ceph, Hive itself,
  Limits: the usage gate and the budgets), **Landing** (the merge queue, `main`, GitHub). Groups
  take slots 1–3 above it and 4–6 below, so every group is one channel away from the core.
- **Wires show who talks to whom now.** A message just sent (Hive's to a writer, a check's result, a
  review's defects, a landing in the queue) or a relation that holds (queued, held by a pause,
  waiting for your merge) is a wire: a circuit trace from the group's port, under the station it
  concerns, into the participant, an arrow at the receiver. A chip at the group's end says what
  travels and how long ago. In the live page a pulse runs along it. Older messages fade and keep
  their chip. A group with no live wire keeps a dotted tether to Hive. Nothing else is drawn.
- **Alive.** The station that acts now is filled amber and a ring round it breathes (2.4 s); the
  rest are outlines. Violet is the person's turn: a request to merge, a folder to trust, a host to
  allow, a take held for a click. Red is stopped, cyan paused, green passed or landed.
- **Details and jumps.** Picking a group, a station or a shared participant fills the details card:
  what it said last (five lines with their times), the loop, the rounds, the spend against the
  budget, and the jumps: **Terminal** (↵), **Run tab** (`r`), its issue (`o`), its request on GitHub
  (`⇧O`). Hovering a station shows its last output in a small card. Hive itself is picked when
  nothing else is: what waits for you, the limits.
- **Over time.** An issue let in forms a group: a dashed outline in the first free slot, named by its
  issue until its branch is made. A landed group turns green, stays 30 s, then folds into `main`'s
  stars (its count). A stopped group stays in its slot, its edge red and the reason in its line, until
  you message its writer or clean it up. A group keeps its slot while it lives, so nothing moves when
  another comes or goes.

## Three takes, one recommended

| Take | What it is | For | Against |
|---|---|---|---|
| [A · Orbit](proofs/a-orbit.webp) | Hive in the middle, the shared participants on a ring round it, the groups on an outer ring | Reads most like a constellation; every wire is short | The ring gives the shared participants no order, so intake and landing are not read as a flow; wires and their chips cross the ring's labels; a seventh group has no place on the ring |
| **B · Spine** (recommended) | The shared participants on one line, in → Hive → out; groups in fixed slots above and below | The flow reads left to right; every group is one channel from the core; slots never move; the loop reads the same in every group; legible at 1 and at 6 (proofs 01–03b) | Less of a sky; a seventh group needs a third row or the canvas to pan |
| [C · The day's sky](proofs/c-sky.webp) | Time left to right (HV12's real day); each workspace a row of stars, one a step; landings drop to `main` | The day's history: how long each waited, stopped or paused, the reverts | "Who acts now" is a sliver at the right edge; the loop's stations are anonymous dots; nothing to jump from but a row |

B keeps C's best part as the film: a group forming, landing and settling into `main` (proofs 18).

## The states

Each in dark and light (`proofs/<name>-light.webp`), 2560 × 1360. The moments are real records:
`loc` is the scratch repository of HV12 (14 November) and HV13b (15 November), `durations` with
`npm test`; `Symbiote` is this repository's own Hive runs of 2 November. Times are the records' (UTC).

| Proof | State | From |
|---|---|---|
| [01-idle](proofs/01-idle.webp) | Hive on, nothing to do: the label watch reads every 30 s, the first slot says what starts a group | HV13b, 15:15:20, before the labels |
| [02-writing](proofs/02-writing.webp) | One group writing; Limits reads its spend from its transcript | HV5's writer, 2 Nov 13:30, its transcript |
| [03-several](proofs/03-several.webp) | Several at once: one in its check (1:15 of ~7:22), one in review (round 2, its words), one queued 2nd, one writing; HV4 picked | Four workspaces of 2 Nov put at one moment (19:48:10), as the terminal design composed it |
| [03b-six](proofs/03b-six.webp) | Six at once: the same moment with HV6 writing (since 14:17) and docs-merged-hive merging, first in the queue | HV6's Hive record (writing 14:17:58 to 19:49:22, its spend read at 19:49); docs-merged-hive's check and review |
| [04-issue](proofs/04-issue.webp) | An issue coming in: the watch let in #13 and #14, the classifier took #14, #13 in review, #14 a forming group waiting for its place; #14 picked (its classification and brief) | HV13b, 15:17:24 |
| [05-paused](proofs/05-paused.webp) | A usage pause until Sat 21:59: #8's writer start and #3's start held (cyan), the requests' reads go on (violet); Limits picked | HV12's real pause, 13:02:40, the threshold set to 30 % to force it |
| [06-stopped](proofs/06-stopped.webp) | Stopped after 3 rounds (HV4: each round's defect) and by a budget (the redesign, $25.02 of $25.00) | HV4's real 3-round stop (08:48:19); the redesign's writer passing $25 at 20:24:44 by its transcript (a $25 budget set for the screen) |
| [07-your-merge](proofs/07-your-merge.webp) | Four requests waiting for your merge, each group violet, each request a star wired to GitHub | HV12, 13:04:40, requests #9 to #12 |
| [08-your-turn](proofs/08-your-turn.webp) | Your other turns: a host to allow (two writers stopped by the sandbox), an issue asked of its author, a take held for Start in Hive; Hive picked: Your turn first | HV12, 12:55 |
| [09-trust](proofs/09-trust.webp) | A folder to trust: #13's writer start held until Claude Code trusts the clone | HV13b's moment with the clone not trusted (HV7a's wait) |
| [10-landing](proofs/10-landing.webp) | A group landing: #13 landed in main and pushed, 93 s after its label; #14 starts in the next slot | HV13b, 15:17:37 |
| [11-conflict](proofs/11-conflict.webp) | A landing that conflicts: #2 landed; #1's queue merge conflicted, the queue told Hive, Hive sent its writer `hive.land` | HV12, 13:11:45 |
| [12-hive-off](proofs/12-hive-off.webp) | Hive off: normal mode's look, each group paused at its step, what Hive stopped, Turn on Hive | 2 Nov 19:49:30, the real Hive off |
| [13-hover](proofs/13-hover.webp) | Hovering the check: its commands and times | as 03 |
| [14-jump-from](proofs/14-jump-from.webp), [15-jump-to](proofs/15-jump-to.webp) | The jump: the writer's hover card and the picked group's Terminal button; then its workspace's terminal (HV5's real Claude Code output), "← Constellation" in the head | as 02 |
| [16-several-1440](proofs/16-several-1440.webp), [16b-six-1440](proofs/16b-six-1440.webp), [17-picked-1440](proofs/17-picked-1440.webp) | A smaller window (1440 × 900): the details card floats over the canvas when something is picked; one line a shared participant | as 03 |
| [18-film](proofs/18-film.mp4), [18-film-strip](proofs/18-film-strip.webp), [film/f1–f7](proofs/film) | A group forming and landing: let in, classified, formed, written and checked, landed, the next group starts, the first settled into `main` | HV13b, 15:16:37 to 15:18:26: the Hive records of `fix/13-clock-of-a-negative-span` and `fix/14-format-drops-milliseconds` |
| [19-live](proofs/19-live.mp4) | The live page for 6 s: acting stations breathe, pulses travel the wires | as 03 |

## Who takes part, and where

| Participant | On the canvas | Its wires |
|---|---|---|
| Writer (Claude Code) | Write, in its group | Hive's messages in (the brief, `hive.review`, `hive.land`); its spend read by Limits |
| Check | Check, in its group | Hive starts it; its result goes back to Hive |
| Running reviewer (`claude -p`) | Review, in its group | Hive starts it on a commit; its verdict goes back to Hive |
| The pull request | A round star beyond Land, when the group lands by a request | To GitHub: its reads, violet while it waits for your merge |
| The merge queue | The spine, Landing | A group's landing in; `main` out; a conflict back to Hive |
| The merger's agent on a conflict | None in Hive: Hive's merges get no merger agent (decision 769). A conflict goes back to the group's writer (`hive.land`), twice at most | Merge queue → Hive → the writer (proof 11) |
| Hive | The spine's middle: its crimson hexagon | Every message to a writer, check or reviewer; a dotted tether to each quiet group |
| Alpha Ceph | Beside Hive, the Mind's cells | Starts a group from a goal you give it |
| Label watch, issue queue, classifier | The spine, Issues | Let in → queued → classified → a group forms |
| Usage gate and budgets | Limits, beside Hive | Holds a start (cyan), stops a writer over its budget (red), reads spend |
| You | Not a node: what waits for you is violet where it waits, and first in the details card | |

## Keys

None of them types into a writer: its own terminal has the keys once you open it.

| Key | What it does |
|---|---|
| `l` | The constellation, from any page (free in today's viewer: `t g s i m u h a n w` are taken) |
| `j` `k` | The next or previous group, in slot order |
| `Tab` | The picked group's participants, station by station, then the spine |
| `↵` | The picked group's workspace, its terminal |
| `r` | Its Run tab |
| `o` | Its issue on the Issues page; `⇧O` its request or issue on GitHub |
| `y` | The next thing that waits for you |
| `f` | Fit the canvas; `+` `-` zoom |
| `Esc` | Pick Hive again (nothing picked) |
| `?` | Every key |

## Decisions taken

The person was not asked: this is a design workspace, and these are the designer's calls.

- **B, the spine, recommended**, for the reasons in the takes' table: the shared core reads as a
  flow, every group is one channel from it, and slots never move.
- **A page of its own, Constellation**, second in the sidenav. The Overview stays the page `/`
  opens: it answers "how is the day going"; the constellation "who does what now". It replaces the
  rejected terminal page.
- **The loop is the app's stage track.** Write · Check · Review · Land as hexagons on a line, larger,
  as `StageTrack` and the turn-on question draw them, so a group reads like the workspace it opens.
  The round is an arc back from Review to Write, with three pips. A constellation of a few
  hexagons on lines is not a honeycomb.
- **Groups keep their slot.** A new group takes the first free slot, top row first; one that leaves
  frees it. Nothing moves when another comes or goes. Past six, a third row (the canvas pans).
- **Wires only for what is live.** A message stays while what it started runs (a check, a review)
  and a relation while it holds (queued, held, waiting for your merge); it is bright for 30 s after
  the last message on it, then faded. A chip at the group's end says what and when, in words:
  colour is never alone. Wires are circuit traces with 45° corners, the circuit art
  of the turn-on question the person liked, and each group's wires take their own lane in the
  channel.
- **Who acts stands out by fill and a breathing ring**, not by glow or size: the layout never moves
  with state. Reduced motion: the ring stays still.
- **Colour stays for state.** Amber the agent's turn and in progress, violet the person's turn, green
  passed or landed, red failed or stopped, cyan paused. Crimson is Hive's identity only: its
  hexagon on the spine, the Hive pill, and one crimson action a page (New goal; Turn on Hive when
  off). Participants are told apart by icon and name.
- **You are not a node.** What waits for you is violet where it waits (a group, a request, the issue
  queue, Limits), first in the details card when Hive is picked, and `y` walks it.
- **Usage gate and budgets are one participant, Limits**, on the canvas; the details card splits
  them. Both are Hive's gates on starting and spending.
- **No merger's agent is drawn.** Hive's merges get none (decision 769): a conflict goes back to
  the writer, and the canvas shows that path (proof 11).
- **A landed group stays 30 s, then folds into `main`'s stars.** The sidenav's Landed today keeps
  its row. A stopped group stays until you act on it.
- **A forming group has no branch yet**: its tab names its issue until the workspace starts.
- **The details card is the review graph's detail panel**: 440 px beside the canvas at 2560 px; under
  2000 px it floats over the canvas when something is picked, and the shared participants show one
  line each.
- **Hive off keeps the page** in normal mode's look: each group paused at its step, the spine grey,
  what Hive stopped in the card, Turn on Hive in the head.
- **Words in `--muted`, marks in `--faint`** (V87): no text in `--faint`.

## Tokens

All are today's (`packages/viewer/src/ui/base.css` on `main`): Hive dark and light, normal mode's for
Hive off. No new token. The grounds the design adds are mixes of them. Their contrast, by
[contrast.mjs](contrast.mjs) (WCAG 2; words ≥ 4.5:1, marks and wires ≥ 3:1, region lines ≥ 1.2:1):

| Ground | Words on it, dark | Light |
|---|---|---|
| The canvas, `--bg` | text 17.84 · muted 8.09 · run 10.70 · ok 9.97 · error 6.78 · you 6.81 · info 10.15 | text 16.86 · muted 6.39 · run 5.17 · ok 4.85 · error 4.81 · you 6.00 · info 5.00 |
| A group, the details card, `--panel` | text 17.16 · muted 7.78 · run 10.29 · ok 9.59 · error 6.52 · you 6.55 · info 9.76 | text 18.69 · muted 7.08 · run 5.73 · ok 5.37 · error 5.34 · you 6.65 · info 5.54 |
| A branch tab, an edge's chip, `--raised` / `--panel` | text 15.86 · muted 7.20 | text 16.43 · muted 6.23 |
| A stopped line (error 8 % over `--panel`) | text 15.73 · muted 7.14 · error 5.98 | text 16.42 · muted 6.22 · error 4.69 |
| Your line (you 9 % over `--panel`) | text 15.39 · muted 6.98 · you 5.88 | text 16.32 · muted 6.19 · you 5.81 |
| A paused line (info 8 %), a landed line (ok 8 %) | text 15.18, 15.31 · muted 6.89, 6.94 | text 16.72, 16.71 · muted 6.34, 6.33 |
| A picked row (text 9 % / 8 % over `--panel`) | text 14.02 · muted 6.36 · run 8.40 · you 5.35 | text 15.82 · muted 6.00 · run 4.85 · you 5.63 |

| Marks | Dark | Light |
|---|---|---|
| A station's hexagon on its group (`--panel`) | run 10.29 · ok 9.59 · error 6.52 · you 6.55 · info 9.76 · edge 3.19 | run 5.73 · ok 5.37 · error 5.34 · you 6.65 · info 5.54 · edge 3.73 |
| A wire on the canvas (`--bg`) | run 10.70 · ok 9.97 · error 6.78 · you 6.81 · info 10.15 · edge 3.32 | run 5.17 · ok 4.85 · error 4.81 · you 6.00 · info 5.00 · edge 3.37 |
| A faded wire (45 %: an older message, its chip says when) | 2.19–2.91 | 1.90–2.07 |
| A group's edge, a tether, the track (region lines) | 1.29 · 1.50 · 1.44 | 1.23 · 1.34 · 1.49 |
| Hive's crimson hexagon on the canvas | 4.41 | 5.31 |

Hive off (normal mode's ink) passes the same rules: see `node contrast.mjs`. Type is V87's scale
(15 px body, 14 secondary, 13 captions, 12 uppercase labels, 18 titles); letter-spacing 0 but the
uppercase labels. A group is 540 × 240 px at 2560 px (380 × 218 at 1440), a station 30 × 33.

## What it would take to build

In parts, each a workspace Nucleus can brief, in this order:

1. **The wires' words** (core and CLI): one pure derivation, tested per kind, that turns what Hive
   already records into who talked to whom: Hive's events (`symbiote/hive/<branch>.jsonl`:
   started, `hive.*` sent, turn ended, pushed, check, review, queued, landed, stopped, paused), the
   issue records (let in, classified, taken, started), the merge queue's entries, the requests'
   reads, usage and budget reads. Each becomes `{ from, to, tone, words, at }`, with `from`/`to` a
   group's station or a shared participant. A new part of `/api/events` (V94a's stream), `hive`,
   carries the last minute of them, the issue queue and the usage read. The Overview's `feed.ts`
   has the words for Hive's events to start from.
2. **The layout** (viewer, pure): `constellation.ts` places the spine (three regions under three
   columns), the slots (kept per branch while a group lives, first free slot for a new one), the
   stations, the ports and each wire's lane, at any canvas size. Tested like `flow.ts`: same input,
   same picture; a group arriving moves no other.
3. **The canvas** (viewer): React Flow, already in the bundle, with positions from part 2 (no dagre):
   groups as parent nodes as file boxes are, the spine's participants as nodes, wires as one custom
   edge (the chamfered trace, its chip at the group's end, the pulse as an SVG `animateMotion` that
   runs once per message). Pan, zoom and fit come with it. The breathing ring and the pulse stop
   under reduced motion.
4. **The details card and the jumps** (viewer): the picked group's, station's or participant's
   card from the workspace list and the `hive` part (what it said last: the writer's tool calls
   from its activity records, the reviewer's lines from its log), the hover card, the jumps to the
   workspace's terminal and Run tab (`Workspace.tsx` addresses), the issue and the request. The way
   back: "← Constellation" in the workspace head when it was opened from here.
5. **The page and the rest**: the sidenav entry and key, the head's figures (`hiveFigures`), forming,
   landed (30 s) and stopped groups, Hive off, the narrow window, the light theme, e2e specs per
   state with the fake agent and `page.route` records (as `overview-data.ts`), `page-frame` and
   `targets`, screenshots against these proofs.

The risk is part 1's timing: a wire must appear when the message is sent, not at the next read. The
stream reads a part when a file it watches changes (V94c), so Hive's event files need to be among
them; measure the delay from a `hive.review` sent to its wire drawn on a real run.

## Files

| File | What it is |
|---|---|
| `src/constellation.html` | The page: `?state=<name>`, `&theme=light`, `&layout=orbit` (take A), `&pick=<g2 \| limits \| hive>`, `&hover=1`, `&float=1`, `&nopanel`, `&live` (animations on) |
| `src/cons.js`, `src/cons.css` | The renderer (the shell, the spine and orbit layouts, groups, stations, wires, the details and hover cards) and its styles, over today's tokens |
| `src/states.js` | The thirteen states and the film's seven frames, from the records named above |
| `src/panels.js` | Picks what the details card shows |
| `src/sky.html` | Take C, the day's sky (HV12's timeline) |
| `src/jump.html` | The jump's destination: the group's workspace, its terminal |
| `src/icons.js` | Lucide's icons (ISC), from the Hive Control kit and the terminal design |
| `index.html` | The review page |
| `shoot.mjs` | Renders every proof: `env -u WAYLAND_DISPLAY node spikes/hive-constellation/shoot.mjs` from the repository's root, after `pnpm install` |
| `film.mjs` | The film's frames, strip and MP4, and the live recording (needs `ffmpeg`) |
| `contrast.mjs` | The contrast tables above |
| `proofs/*.webp` | The proofs, 1×, lossless |
