# V119 — One Mac window in glass, over a background you choose

[Index](../PLAN.md) · [Journal](../journal/v119-mac-glass.md)

**Status:** planned (2026-12-22), on branch `milestone/v119-mac-glass` from `main` at `12595c6f`;
building.

**Problem** (asked: "I want to change the design of the entire application. It looks now like an AI
slop. I want to look like a native mac application"; then, of the glass drawings: "Let's do directly
the glass version. I really like it as it is. Whould be nice if the background would be easy to
change"). The design is drawn and measured in `spikes/native-mac-design` (branch
`spike/native-mac-design`, commit `ca6e1ccd`): every page, both themes, solid and glass. Counted at
1440 × 900 in dark on the same project, today then drawn:

| Page | Boxes | State pills | Texts cut short |
|---|---|---|---|
| Overview | 8 → 5 | 8 → 0 | 16 → 0 |
| Terminal | 4 → 1 | 5 → 0 | 2 → 0 |
| Plan (Thread) | 8 → 3 | 7 → 0 | 0 → 0 |
| Review, files | 9 → 0 | 1 → 0 | 0 → 0 |
| Git | 10 → 1 | 3 → 0 | 5 → 0 |
| Live | 4 → 10 | 23 → 0 | 10 → 0 |

The terminal's first row starts 159 px down, under a title bar, a page head and a tab strip, and two
bars stand under it: 37 rows at 1440 × 900, 62 at 2560 × 1360. Drawn: 62 px, 46 and 71 rows.

**Goal**: the app looks as the glass drawings do, on every page and state, in both modes, both themes
and in the projects window: one full-height sidebar, one toolbar, panes that meet at a hairline, an
inspector that hides. The background behind the glass is the person's: a set of pictures, one of
their own, or none, changed in Settings in one click and kept on this machine. What must not change:
what each page can do, its addresses, its keys, its names for a screen reader, 15 px text with its
three sizes (V87), pages that fill the window (507, 512), 24 px targets (V87), and that no button
answers the agent for the person (828).

## The material

- **Two layers of tokens.** `ui/base.css` keeps today's token names as roles, with the drawn solid
  values: neutral greys, one accent. `ui/glass.css` lays the glass over them under
  `:root[data-glass]`. Solid stands when the background is None, and when the system asks for less
  transparency (`prefers-reduced-transparency`). Every page moves at once, because all of them read
  the tokens.
- **Glass only for what floats**: the sidebar, the toolbar, the inspector, and what opens. Never
  glass on glass. The terminal and the pages keep a nearly solid ground.
- **The blur is made ahead of time.** The picture behind the window is already soft, so the sidebar
  and the inspector cost no blur. Only the toolbar over scrolling content, and what opens, blur live.
  Measured on the drawings in Symbiote's Electron, in software at 2560 × 1360: a terminal that prints
  30 times a second takes 59 % of a core against 30 % solid, at 60 frames a second; all live takes
  110 % and drops to 56.
- **A rim that bends** what lies behind a pop-over or a menu: an SVG displacement filter, made once a
  size. Chromium alone draws it; elsewhere it is plain frost.
- **Type**: Inter in place of Geist, the system's own font on a Mac. The stack is chosen by platform
  before the first paint, because a family Linux lacks costs 283–900 ms (V29a).

## The background

- **Where it is set**: Settings › Appearance, first. Tiles of the pictures, each drawn as the window
  would look; one click sets it. A tile for the person's own picture: choose a file, drop one, or
  paste one. None gives the solid look. Under the tiles, the slider from clear to tinted, and the
  accent. ⌘K has "Background" too: the arrows show each, Return keeps it, Esc puts the old one back.
- **The pictures** are Symbiote's own, made by `scripts/viewer/backgrounds.py` (from the spike's
  `wall.py`), each for dark and for light: a soft copy (480 px, about 5 KB) and a small sharp one for
  its tile.
- **One's own picture** is made ready in the page: a canvas draws it at 480 px, blurs it, and keeps
  its light in a band, one copy a theme, so words stay readable over any picture, a white one or a
  black one too. Only those copies and a small sharp one are sent to Symbiote's own server and kept;
  the picture itself never leaves the page.
- **Where it is kept**: Symbiote's settings folder (`appearance.json`, `backgrounds/`), beside the
  skill library's record. Each `symbiote view` has a new port, so what a browser keeps for a page is
  lost with it, and the app's windows and the projects window must agree. The server writes the
  choice into the page before it is sent, as it does for Hive (612), so the first frame has it.
- **Every open window follows**: a page reads the choice again when it gets the focus.

## The window

- **The sidebar** runs the full height: the window's buttons and the project in its 52 px top, the
  pages, the workspaces by whose turn it is, the plan's usage and Settings at its foot. It hides
  whole (`[`); the toolbar then has the button that shows it. No icon rail.
- **`PageHead` becomes the toolbar**, on every page: Back where the page has one, the title and its
  line, what is going on in the middle, views, commands. The title bar and the status bar go.
- **The middle says what waits or what happens**: the terminal bar's words (V89), and Nucleus's
  Confirm on every page (361). A click opens the words in full, the keys that answer, and the way to
  the next that waits. Confirm and Decline stand in it; for the agent's own question there is still no
  button (828).
- **Notices** (the status bar's line) come as a notification at the top right, gone after 6 seconds,
  an error until it is closed.
- **The window's buttons** stand at the left on Linux too, or at the right: a setting.

## The pages

As drawn, with `spikes/native-mac-design`'s "Where each thing goes" as the list to check: panes in
place of cards, a sign and a word in place of a tinted pill, one filled button a view. What the
spike did not draw (Hive's settings and its question, a merge conflict, Nucleus's Activity, Live in
Hive mode, a batch of asks, Git's uncommitted changes, a review's comments) takes the same parts.

## Verification

1. **Tests first**: `tokens.test.ts` gets the new values and its rules (4.5:1 for words, 3:1 for
   signs, in both materials, both themes and all seven accents); unit tests for the own picture's
   band, the appearance record and its route; `look`, `page-frame`, `title-bar`, `targets` and
   `shell` specs say the new frame.
2. **Nothing lost**: every spec that is about what a page does passes, its selectors changed only
   where the element moved. Each control of "Where each thing goes" is found by a test at its new
   place.
3. **Legibility**: the spike's pixel check run on the app itself: each word against the pixels behind
   it, every page, both themes, every background and a white and a black picture of one's own.
4. **Looked at**: every page and state at 1×, dark and light, 1440 × 900 and 2560 × 1360, against the
   drawings.
5. **Cost**: a terminal that prints and one that scrolls, in software, against `main`; the first
   paint against today's.

**Risks**

| Risk | Mitigation |
|---|---|
| 21,851 lines of CSS and 31,800 of browser tests: a page half in the old look | The tokens move first, so every page changes colour at once; then page by page, the old rules removed with each |
| Words hard to read over a person's own picture | The band, checked with a white, a black and a loud picture |
| The live blur slows scrolling under WSL | Only the toolbar and what opens blur live; measured again in the app |
| Rows under the toolbar need lines the agent's program does not know | Drawn from the terminal's history, above the rows it was told; left out if it costs |
| A new runtime dependency | `@fontsource-variable/inter` (OFL-1.1) in place of `@fontsource-variable/geist`: the same package family, one Latin file of 48 KB instead of 29 |

**Order**: the material and the background, the window, the terminal view; then the pages in
parallel, each its own branch into this one; then ⌘K, the last polish, the checks and the docs.

## Milestones

| # | Milestone | Output |
|---|---|---|
| V119a | The material and the background | Tokens, type, controls, glass, pictures, Settings › Appearance, the record and its route |
| V119b | The window | Sidebar, toolbar and its middle, notifications, the app's frame; title bar and status bar gone |
| V119c | A workspace | Terminal, thread, brief, merge, New Workspace, the Overview |
| V119d | A review | Files, Graph, Finish Review |
| V119e | The other pages | Git, Live, Issues, History, Skills, Monitor, Settings, Nucleus |
| V119f | Hive and the projects window | Hive's Overview, run, settings and question; the nexus, the app's start page |
| V119g | ⌘K and the finish | Find anything, panels that unfold, rows under the toolbar, legibility and cost, docs, pictures |

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1253 | What does the app look like? | **One Mac window in glass, as `spikes/native-mac-design` draws it, in every page, both modes and both themes; solid when there is no background or the system asks for less transparency** (supersedes 812) | The person: "Let's do directly the glass version. I really like it as it is" |
| 1254 | What frames a page? | **A full-height sidebar and one 52 px toolbar, `PageHead`; the title bar and the status bar go** (supersedes 194, 204, 509, 511, 712, 879) | The terminal starts 97 px higher and gains 9 rows |
| 1255 | What holds a page's parts? | **Panes that meet at a hairline, edge to edge; details in an inspector that hides; under 1,280 px it hides until asked for** (supersedes 508) | Boxes: 8 → 5 on the Overview, 10 → 1 in Git |
| 1256 | Which colours? | **Neutral greys and one accent, blue, or purple, pink, red, orange, green, graphite; the person's turn is the accent, work in progress grey** (supersedes 813) | Seven accents, each with white words at 4.5:1 |
| 1257 | How is a state said? | **A sign of its own shape and its word: a dot waits, a wheel works, a check is done, a ring is not yet, a triangle warns, a circle is an error, an octagon stopped** (supersedes 817, 818, 826) | Pills on the Overview: 8 → 0 |
| 1258 | Which fonts? | **The system's on a Mac, Inter elsewhere, Geist Mono for code; the stack chosen by platform before the first paint** (supersedes 180) | Apple licenses its font for its own systems only; a missing family costs 283–900 ms on Linux |
| 1259 | Whose is the background? | **The person's: Symbiote's pictures, one of their own, or none; kept in Symbiote's settings folder for every window and project on this machine, and written into the page before it is sent** | "Would be nice if the background would be easy to change"; a page's own storage goes with its port |
| 1260 | Can any picture stand behind words? | **Yes: its light is kept in a band, one soft copy for dark and one for light, made in the page; only the copies are kept** | Words stay at 4.5:1 or more over white and over black |
| 1261 | How is it changed? | **Settings › Appearance: tiles, one's own by file, drop or paste, a slider clear to tinted; ⌘K's Background shows each as the arrows pass it** | One click, and seen before it is kept |
| 1262 | Where are the window's buttons? | **At the left, Symbiote's own on Linux too; a setting puts them at the right** | The person took it with the glass; the rest of a Windows desktop has them at the right |
| 1263 | Where does what waits stand? | **In the toolbar's middle, on every page: the agent's prompt with the keys that answer, Nucleus's Confirm with its buttons, the next that waits** (supersedes 361, 422; replaces V89's bar) | One place on every page; two bars fewer under the terminal |
| 1264 | Where do notices go? | **A notification at the top right: 6 seconds, an error until closed** (replaces 204's line) | The status bar is gone |
| 1265 | How is anything found? | **⌘K (Ctrl+K): workspaces, pages, issues, commands; empty, it lists what waits** | Nothing like it today |
| 1266 | What marks Hive? | **The word Hive by the project, in red; red is its accent, its progress and page icons grey** (supersedes 616, 822) | Red then means Hive or an error |
| 1267 | Do the Overview's five figures stay? | **No: what waits, works and merges is on the page; merged this week and time to merge are in History** | "4 wait for you" stood in five places |
| 1268 | What does an item that waits say on the Overview? | **What it takes to decide it there: the report's or the plan's first words, the question with its answers, the command a permission is for, a change's first errors; its button is still the workspace's own, and Approve Plan is pressed on the workspace's page, which opens** (keeps 834, 854) | "Plan ready, 4m" sends the person to the workspace to learn what the plan is; every one of 231 recorded reports starts with words that say it |
| 1269 | How is New Workspace laid out? | **A form: the brief in a pane, its goal as tall as the window lets it; how it runs beside it, in groups of rows, each choice a pop-up; what happens next in two sentences under Plan first** (supersedes 883; replaces 871's layout) | At 1440×900: boxes 6 → 3, the goal's field 210 → 409 px high; the same choices, one kind of control |

**Not in V119 (later)**: the desktop showing through on a Mac (`vibrancy` or an add-on for the new
glass); the Mac's own accent; ⌘K over the content of files.
