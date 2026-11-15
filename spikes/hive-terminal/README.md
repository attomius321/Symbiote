# Hive's terminal: every agent and its loop, every participant, live

A design for a Hive mode page that reads like a terminal. The person asked: "I need something
special for Hive mode, like a Terminal where I can see every agent with his loop, every
participant" (workspace `feature/hive-terminal-design`, 15 November 2026). Designs only: static
HTML and CSS in Symbiote's theme as it is on `main` (`b3f2e8e`), rendered by Chromium at 1×.
Nothing in `packages/` changed.

Review page: [index.html](index.html), published as
<https://claude.ai/artifact/26kXju9cFBzGG4X7uHNcTu> (private to its owner until shared).

## The page

**Terminal**, a new page in Hive mode's sidenav under Overview (key `` ` ``). Three parts on the
person's screen (2560 × 1360 px: a 27" 1440p at 100 %, the window maximized):

- **Now**, a card of lanes. What waits for the person comes first, in violet. Then one lane per
  workspace in flight: its title and branch, its loop (Write · Check · Review · Land as today's
  stage track, the round), who acts in it now and their last line, the time in that step, and the
  spend against the budget. Then the issues' participants (the label watch, the issue queue, the
  classifier), one line each, and the limits (usage, budget, rounds, and one setting the moment
  needs).
- **Stream**, every participant's lines in time order, as a terminal shows them: the time, a state
  mark, the participant, the lane, and the words. Filters by participant, lane and words. It follows
  the newest line until you scroll up. Quiet repeated lines fold into one ("304: nothing new ×4").
- **The pane**, beside the stream: the picked lane's live output, whoever acts now. The writer's
  Claude Code while it writes, the check's log while it checks, the reviewer's commands and its
  sentences while it reviews, the landing or the request while it lands. `1`–`4` pins one, `0`
  follows the loop again.

![Several at once](proofs/03-several.webp)

## Three directions, one recommended

All three are drawn on the same moment (four workspaces: one in its check, one in review, one
waiting in the merge queue, one writing).

| Direction | What it is | For | Against |
|---|---|---|---|
| [A · Panes](proofs/a-panes.webp) | A terminal multiplexer: one pane a workspace, each showing whoever acts in it; Hive's own participants in a status line | Every agent's own output at once, like tmux | Hive's messages, the check's verdicts and the order across workspaces are nowhere; a pane is mostly empty while its check runs; past four workspaces the panes get too small to read; spend and waits are scattered |
| [B · Lanes](proofs/b-lanes.webp) | Time left to right; each workspace a lane, its participants rows in it, what each did a bar or a mark | Concurrency, durations and rounds at a glance | The words are behind marks: "what each participant said" takes a click each; a 0.16 s check is invisible beside a 35-minute writer turn; not a terminal |
| **C · Stream** (recommended) | One merged stream, filtered, under a board of one-line lanes, with the picked lane's live pane beside it | The words and their order, which is what a person reads to know what happened; who does what now, in Now; one agent's live output, at full width | A long stream needs filters and folding to stay readable (both drawn) |

C takes the best of the other two: B's lanes, each cut to one line (Now), and A's pane, one at a
time and following the loop.

## The states

Each is drawn dark and light (`proofs/<name>-light.webp`). The moments are real records: `loc` is
the scratch repository of HV12 (14 November) and HV13b (15 November), `durations` with `npm test`;
`Symbiote` is this repository's own Hive runs of 2 November. Times are the records' (UTC). Where a
moment is put together from several records, the table says so.

| Proof | State | From |
|---|---|---|
| [01-idle](proofs/01-idle.webp) | Hive on with nothing to do: the label watch reads every 30 s, the queue is empty, a prompt says what Hive waits for | HV13b, 15:13:29–15:15:31, before the labels |
| [02-writing](proofs/02-writing.webp) | One workspace writing: its writer's commands and sentences in the stream, its Claude Code in the pane, its spend read from its transcript | HV5's own writer, 2 Nov 13:30, its transcript |
| [03-several](proofs/03-several.webp) | Several at once: one in its check (`pnpm check` 1:15 of ~7:22), one in review (round 2, the reviewer's own words), one queued to land, one writing | Four workspaces of 2 Nov, each with its records' lines, times and costs, put at one moment (19:48:10) |
| [04-issue](proofs/04-issue.webp) | An issue coming in: #13 and #14 let in by the label watch, #13 classified (7.9 s, $0.047), started, written, checked and in review; #14 taken and waiting for its place (1 at once); the pane shows #14's classification and brief | HV13b, 15:16:35–15:17:24, its records and view log |
| [05-paused](proofs/05-paused.webp) | A usage pause: #8's writer start held until the window resets; the requests' reads go on (they start no agent); #3's start paused in the queue | HV12's real pause, 13:02:26, the threshold lowered to 30 % to force it |
| [06-stopped](proofs/06-stopped.webp) | Stopped: one after 3 rounds of proven defects (each round's review, the defect, its test and Symbiote's rerun), one by its budget during its turn; the stream filtered to the two stopped lanes | HV4's real 3-round stop (08:48:19); the redesign's writer passing $25 at 20:24:44 by its transcript (a $25 budget set for the screen) |
| [07-your-merge](proofs/07-your-merge.webp) | Four requests waiting for the person's merge, each a lane in Your turn with Open on GitHub; the forge read every 60 s | HV12, 13:04:40, requests #9 to #12 |
| [08-your-turn](proofs/08-your-turn.webp) | The person's other turns: a host to allow (two writers stopped by the sandbox), an issue asked of its author, a take held for Start in Hive | HV12, 12:55 |
| [09-trust](proofs/09-trust.webp) | A folder to trust: #13's writer start held until Claude Code trusts the clone; Your turn says how, the pane gives the command and the brief it will start with | HV13b's moment with the clone not trusted; the wait itself is HV7a's (an untrusted clone said and held, then started by itself once trusted) |
| [10-hive-off](proofs/10-hive-off.webp) | Hive off: normal mode's look; what stopped (the check at `[69/394]`, SIGTERM; two writers and what they left running); each workspace keeps its step; Turn on Hive | 2 Nov 19:49:22, the real Hive off |
| [11-keys](proofs/11-keys.webp) | The keys sheet (`?`) | |
| [03-several-1440](proofs/03-several-1440.webp) | A narrower window (1440 × 900): the pane folds away, the participants fold into one menu | |

## Who takes part, and where they speak

| Participant | Its lines come from | On the page |
|---|---|---|
| Writer (Claude Code) | Its hooks' records and transcript: each tool call, its sentences, its turn's end | Stream; its lane's Now line; the pane (its terminal) |
| Hive | `symbiote/hive/<branch>.jsonl`: started, `hive.check` / `hive.review` / `hive.plan` / `hive.decide` / `hive.land` sent, pushed, stuck, off, rounds again | Stream, its hexagon |
| Check | `check-started`, `check`, and its log (`hive/<branch>/logs/`) | Stream; Now's time against the last passing run; the pane (its log) |
| Reviewer (`claude -p`) | `review-started`, `review`, its log: each command, `say` and `think`, Symbiote's rerun | Stream; the pane |
| Merge queue | `land-queued`, `landed`, `land-failed` (a conflict goes back to the writer as `hive.land`: Hive's merges get no merger agent) | Stream; Now |
| GitHub (the forge) | `request-opened`, `request-reviewed`, each 60 s read, `request-merged` / `closed` | Stream; Your turn |
| Label watch | `symbiote/issues/watch.json`, each issue's `let-in` / `left-out` | Now's Issues; stream |
| Issue queue | `queue.json`, each issue's place and why it waits (`at-once`, `pause`, `bar`, `turn`, `hive-off`) | Now's Issues; stream |
| Classifier | `classified` (decision, cost), the issue's `answer` (reasons, the brief) | Now's Issues; stream; the pane for an issue |
| Usage, Budget | The usage read (5 min), `paused` / `goes-on`; the spend read from the transcript at each look | Limits; Now's spend; stream |
| You | What you did (Hive on/off, a message, a host allowed, Start in Hive) and what waits for you | Your turn; stream, in violet |

## Keys

None of them types into a writer: its own terminal has the keys once you open it.

| Key | What it does |
|---|---|
| `` ` `` | Hive's terminal, from any page (as `t` opens the Overview, `u` Issues; the letters left free by the shell's keys) |
| `[` | Focus: fold the sidenav (today's key) |
| `Tab` | Now, then the stream, then the pane |
| `j` `k` (or the arrows) | The next or previous lane in Now, line in the stream |
| `y` | The next thing that waits for you |
| `End` | The newest line, following again (scrolling up pauses following) |
| `↵` | The line's or lane's workspace terminal (its Writer tab) |
| `r` | Its Run tab |
| `o` | Its issue on the Issues page; `⇧O` its request or issue on GitHub |
| `l` | The full log of the check, review or merge the line is about |
| `/` | Filter the lines by words: a branch, a command, a commit, a test's name |
| `p` | The participants menu (`1`–`9` in it) |
| `f` | The picked lane only; again for every lane |
| `Esc` | Every filter off |
| `v` | Split: the pane beside the stream, or not |
| `1`–`4`, `0` | Pin the pane to the writer, the check, the reviewer, the landing; follow the loop again |
| `z` | Zoom the pane over the page; `Esc` back |

## Decisions taken

The person was not asked: this is a design workspace, and these are the designer's calls.

- **C, the stream, recommended**, for the reasons in the table above. It is the one layout that
  answers "what did each participant say, and in what order"; Now answers "who does what now", and
  the pane gives one agent's live output at full width.
- **A page of its own, Terminal**, second in the sidenav, key `` ` ``. The Overview stays the
  page `/` opens: it answers "how is the day going", this one "what happens now".
- **Participants by icon and name, never by colour.** Colour stays for state, as settled: amber
  the agent's turn and in progress, violet the person's turn, green done, red failed, cyan paused.
- **Hive's mark in the stream is its hexagon in the participants' grey.** At 12 px a crimson
  hexagon read as a red failure dot beside the green and amber marks. Crimson stays Hive's
  identity: the S, the Hive pill, and one crimson action a page (New goal; Turn on Hive when off).
- **Your turn first, in violet, each workspace once.** It holds what is not a lane (a host to
  allow, a folder to trust, a question on an issue, a take held for your click) and the lanes that
  wait on you (a request to merge), with the button that answers each. Those lanes are not repeated
  under In flight.
- **The stream is Symbiote's words, in the theme.** Geist Mono 14 px (the terminal's size) on
  24 px rows (V87's). It is light in the light theme; what an agent draws (the writer's Claude
  Code, a check's output) stays on the terminal's dark ground in both themes, as today.
- **Stopped lanes say why and offer the way on**: the reason's label in red, the rest in text,
  **Message the writer** and **Raise the budget** as secondary buttons.
- **The pane follows the loop.** It shows whoever acts now in the picked lane, so one place shows
  a workspace's whole round as it happens; `1`–`4` pins one participant.
- **Spend is per lane against the budget** (amber from 85 %, red at it), the day's total in the
  head. The classifier's cost is its own line: the budget counts a workspace's writer and reviews.
- **Words in `--muted`, marks in `--faint`.** The app keeps `--faint` for icons, separators and
  what is off (V87): 4.1 and 3.7:1 are under the 4.5:1 text needs.
- **Hive off keeps the page** in normal mode's look: what Hive stopped, what goes on (a landing
  already queued), each workspace's step, and Turn on Hive.
- **Under 1800 px** the pane folds (`v` brings it back over the stream) and the participant chips
  fold into one menu.

## Tokens

All are today's (`packages/viewer/src/ui/base.css`): Hive dark and light, normal mode's for Hive
off, the terminal's theme (`workspaces/terminal.ts`). No new token. The page's own grounds are
mixes of them; their contrast, by `contrast.mjs` (WCAG 2):

| Ground | Words on it, dark | Light |
|---|---|---|
| A card, `--panel` | muted 7.78 · run 10.29 · ok 9.59 · error 6.52 · info 9.76 · you 6.55 (faint 4.47, marks only) | muted 7.08 · run 5.73 · ok 5.37 · error 5.34 · info 5.54 · you 6.65 (faint 4.22) |
| A picked lane or line, `--selected` (text 9 % / 8 %) | text 14.02 · muted 6.36 · run 8.40 · ok 7.84 · error 5.33 · info 7.97 · you 5.35 | text 15.82 · muted 6.00 · run 4.85 · ok 4.55 · error 4.52 · info 4.69 · you 5.63 |
| Your turn, `--you` 8 % over `--panel` | text 15.57 · muted 7.06 · you 5.94 | text 16.59 · muted 6.29 · you 5.90 |
| Your turn's picked lane (`--you` 10 % more) | text 13.43 · muted 6.09 · you 5.13 | text 14.31 · muted 5.43 · you 5.09 |
| The terminal, `#050608` (both themes) | fg 16.67 · dim 6.32 · green 10.52 · red 8.04 · amber 10.42 · blue 10.40 · violet 8.04 · cyan 11.45 · coral 6.49 (faint 4.28, rules only) | the same |

Type is V87's scale (15 px body, 14 secondary and code, 13 captions, 12 uppercase labels, 18
titles); rows 24 px, a lane 48 px, card heads 44 px; letter-spacing 0 but the uppercase labels.

## What it would take to build

In parts, each a workspace Nucleus can brief, in this order:

1. **The lines** (core and CLI): one derivation, pure and tested per kind, that turns what Hive
   already records into a participant's line: Hive's events, issue records, the merge queue, the
   requests, usage and budget reads, the check's and review's logs, the writer's tool calls (its
   activity records). `GET /api/hive/lines?since=` and the server's events to follow it. Folding of
   repeated quiet lines. The Overview's `feed.ts` has the words for Hive's events to start from.
2. **The page and Now** (viewer): `/terminal`, its sidenav entry and key, the head's figures, the
   lanes from `hiveGroups` and `hiveRowWords` (which exist), Your turn's derivation (asks and lanes
   that wait on the person), the issues' rows from `/api/issues/queue` and the watch, the limits.
3. **The stream** (viewer): a list that draws only the lines in view (a day is thousands), the
   filters, following and `End`, a line opened to its whole message, the keys.
4. **The pane** (viewer, the risk): the check's, review's and landing's output exist as logs (the
   Run tab's `RunLog`). The writer's terminal does not: a second view of a writer's session must
   not attach it again (a remount starts a Claude Code process each, viewer `CLAUDE.md`). It needs a
   read-only copy of the session's output, measured first.
5. **The rest**: the keys sheet, the narrow window, the light theme, e2e specs per state with the
   fake agent (and `page-frame`, `targets`), screenshots against these proofs.

## Files

| File | What it is |
|---|---|
| `src/terminal.html` | The recommended page; `?state=<name>`, `&theme=light`, `&keys=1` |
| `src/states.js` | The ten states' data, from the records named above |
| `src/ht.js`, `src/ht.css` | The page's renderer and styles, over Hive Control's kit (`../hive-redesign/src/kit.css`, `kit.js`) |
| `src/a-panes.html`, `src/b-lanes.html` | Directions A and B |
| `index.html` | The review page |
| `shoot.mjs` | Renders every proof: `env -u WAYLAND_DISPLAY node spikes/hive-terminal/shoot.mjs` from the repository's root |
| `crop.mjs` | A 1× crop of one shot, to check letters and spacing |
| `contrast.mjs` | The contrast table above |
| `proofs/*.webp` | The proofs, 1×, lossless |
