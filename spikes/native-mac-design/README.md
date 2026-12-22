# Symbiote as a native Mac app: a design for every page

The person asked (22 December 2026) to change the design of the whole app, because it looks
generated, and to make it look like a native Mac app: check how it looks now, read the design
documents, propose. Asked next, the same day: would Apple's new glass improve it, and what else
would? [Glass](#glass) and [Four more improvements](#four-more-improvements) answer that.

Designs only: static HTML, CSS and SVG with the README's `storefront` data, rendered by Chromium at
1×, dark and light, solid and in glass, in five window sizes from 1180 × 760 to 2560 × 1360. Nothing
in `packages/` changed.

Review page: [index.html](index.html), on claude.ai as
<https://claude.ai/artifact/NVvSpXCgkBfQW7q7VqeJBj> (private to its owner until shared). It holds a
clickable prototype of every page, a switch between solid, glass and today's version, both themes
and the accents.

![A workspace's terminal: one toolbar, the sidebar full height, the inspector](proofs/new/workspace-dark.webp)

## The answer

Make the app one Mac window: a sidebar that runs the full height, one toolbar, panes that meet at a
hairline, an inspector at the right. Greys without a tint, one accent, and a sign for each state
instead of a coloured pill.

These choices of the person stay: pages that fill the window (507, 512), 15 px text (V87), the
400 px sidenav and the side panels' widths (1194, 1195), its groups and what they fold (859, 877),
the branch on its row (1217), New Workspace as a page (205), Settings' list without icons, Live as
the spine (1218), the summary over the review graph and the code first in its panel (1247, 1252),
Git's details at the right (478), the Activity's colours (528), the dark terminal in both themes,
and the art of the question that turns Hive on (873).

The terminal gains nine lines, because one bar replaces three above it and two below go.

## What makes today's design look generated

Seen on every page at 1440 × 900 on `main` (`12595c6f`):

1. Violet on blue-black with a lit primary button: 31 violet elements on the Overview.
2. Five figures before the first task. "4 wait for you" stands in five places on that page.
3. A card around every list, on a darker ground.
4. Names cut to make room: 16 texts on the Overview end in "…", 8 of them workspace names.
5. A colour and a shape for each state: bells, eyes, hexagons, rings, pills in four tints.
6. An icon tile and a subtitle at the head of each page, under a title bar and over a tab strip.

## The rules

| | The rule | It replaces |
|---|---|---|
| Window | The sidebar runs the full height with the window's buttons in its corner. One toolbar, 52 px: title and subtitle, what the agent does, a segmented control, commands | Title bar, page head, card head, status bar (194, 204, 509, 511, 712, 879) |
| Panes | Every page fills the window, as today. Panes meet at a hairline; details in an inspector that hides. A wide window puts things side by side: the Overview in two columns, Settings' groups in two, Git's details beside the commits. Under 1,280 px the inspector hides until asked for | Cards on a ground, 16 px apart (508, 812) |
| Colour | Neutral greys; one accent, blue, which Settings changes to purple, pink, red, orange, green or graphite | Violet for the person's turn, amber for the agent's (812, 813). In the Monitor, yellow, orange and red (332) become one hue in three steps, because red now means an error |
| State | A blue dot waits for the person, a grey wheel is at work, a green check is done, a ring is not yet, a yellow triangle warns, a red circle is an error, a red octagon stopped. Always with its word | `StatusLabel`'s tinted pills, `StageTrack`'s hexagons (817, 818, 826) |
| Text | The system's font on a Mac, Inter elsewhere: 15 px, 14 for controls, 13 and 12 for what is secondary, headings up to 22; Geist Mono for code. Sentences, no capitals | Geist (180), uppercase and monospaced labels |
| Controls | Push buttons, pop-ups, switches, segmented controls. One filled button a view, never a destructive one. Keys stand in menus and tooltips. Today's single keys stay; the ⌘ keys come on top, where the browser leaves them free | Keys and icons printed on buttons (819), line tabs (445, 497) |
| Selection | Grey in the sidebar, the accent where the keyboard is, grey when the window is not in front | A violet tint |
| Hive | The same window; red is its accent, on the word Hive, the filled button and links. Progress and page icons are grey, so red means Hive or an error | A second theme, warm and crimson (812). 814's one crimson primary stays |

The tokens are at the top of [src/kit.css](src/kit.css). Keys are shown as on a Mac; on Linux and
Windows they are Ctrl's.

## Where each thing goes

| Today | Proposed |
|---|---|
| The bar under the terminal (V89) | The toolbar's middle says what waits or what happens. A click opens the words in full, the keys that answer and Next Waiting. Still no button that answers for the person (828) |
| Nucleus's Confirm or Decline, a bar over every page (361) | The toolbar's middle, on every page, with Confirm and Decline in what it opens |
| The band on Nucleus's row while it waits (422) | The whole row still says it: its icon and words in the accent, "Waits" and a blue dot |
| The step track in a workspace's head | Progress, first in the inspector |
| The tab strip with one terminal | None. A second terminal brings a tab bar |
| The status bar | Branch and sync in the Overview's and Git's subtitle, the plan's usage at the sidebar's foot |
| The Overview's five figures | What waits, works and merges is on the page; merged this week and time to merge go to History |
| The icon rail in a review | The sidebar lists the files with their findings under them; Back returns |
| A review's Comments, Your review and Merge sections | Comments under their file in the list, with the findings; the summary, the verdict and how it merges in Finish Review |
| The graph's legend, checkboxes and small map | One Show menu |
| A new terminal, an image, Focus, Raw events, Export | The workspace's ⋯ menu (`menu=1`) |
| Git's Compare mode and branch filter | The ⋯ menu; the foot of the branches |
| The S over the sidenav, crimson in Hive (616, 822) | It leaves the window, as a Mac app's icon does, and stays on the app, the browser's tab and the questions. In Hive the word Hive, in red, stands beside the project |
| Settings' own list card | The list takes the sidebar's place |

![The Overview, light: each item shows enough to decide it there](proofs/new/overview-light.webp)

## Glass

The same window in macOS 27's material, drawn for the Terminal and the Overview; every other page
takes it too. macOS 27 runs its bars to the window's edges, as the solid version does. So glass is a
material on this layout, not another layout.

![The terminal in glass, dark: the last light of the picture comes through the sidebar](proofs/new/glass-workspace-dark.webp)

- **Only what floats is glass**: the sidebar, the toolbar, the inspector, and what opens. Never glass
  on glass. The terminal and the pages keep a nearly solid ground.
- **The blur is made ahead of time.** A picture stands behind the window, sharp outside it and soft
  inside. Only the toolbar and what opens blur live what lies under them.
- **What opens bends the page at its rim**, by an SVG displacement filter ([src/glass.js](src/glass.js)).
  Chromium alone draws it, so Electron does; elsewhere the rim is plain frost.
- **One number is Apple's slider**, from clear to tinted: `--g` in [src/glass.css](src/glass.css).
- **Under WSL nothing shows through a window**, so the picture is Symbiote's own. On a Mac the desktop
  can show through. Electron 44 offers Apple's older material there (`vibrancy`), not the new glass;
  an add-on wraps the new one, from macOS 26 on.

The first proposal advised against glass, because the app draws in software under WSL
(`packages/desktop/src/gpu.ts`) and a live blur would slow scrolling. Measured, that is wrong when
the blur is made ahead. [glass-cost.sh](glass-cost.sh) ran the drawings in Symbiote's own Electron
(44.11.5), in software, at 2560 × 1360, on a display of its own; the middle of three rounds, as a
share of one processor core and frames a second:

| | Solid | Glass, as drawn | Glass, all live |
|---|---|---|---|
| Agents work, nothing scrolls | 2 %, 60 | 3 %, 60 | 13 %, 60 |
| A terminal prints 30 times a second | 30 %, 60 | 59 %, 60 | 110 %, 56 |
| The same, with a panel open | 31 %, 60 | 73 %, 60 | 117 %, 51 |
| The terminal scrolls | 36 %, 60 | 71 %, 60 | 131 %, 54 |

Glass has no ground colour to compute a contrast with. [glass-contrast.mjs](glass-contrast.mjs)
draws each state, hides its words, and holds each word against the pixels that were behind it:
42,888 words and icons in 272 states, both themes, clear to tinted, all seven accents, with a plain
white or black screen under the toolbar too. None is too low; the lowest is 4.55:1.

One part needs care in the app: the rows that pass under the toolbar. The terminal has to draw them
from its history, above the rows it tells the agent's program about.

## Four more improvements

1. **⌘K finds anything** (drawn, `find=cart`): a workspace, an issue, a page or a command. Empty, it
   lists what waits, so ⌘K and Return is the next thing to answer. Symbiote has nothing like it today.
   Under WSL it needs a key of its own: in a workspace's terminal every key is the agent's or the
   shell's.
2. **Panels unfold from what was clicked** (drawn), in a quarter of a second; with less motion asked
   for, they just appear.
3. **Live and the review graph take the whole window** (not drawn), their controls floating on glass
   over the canvas.
4. **The Mac's own accent** (not drawn): on a Mac the app starts with the one chosen in System
   Settings.

## Measured

One function, [measure-page.mjs](measure-page.mjs), counted today's app and the drawings at
1440 × 900 in dark, on the same project ([counts.json](counts.json)). Today, then proposed:

| Page | Boxes | State pills | Texts cut short |
|---|---|---|---|
| Overview | 8 → 5 | 8 → 0 | 16 → 0 |
| Terminal | 4 → 1 | 5 → 0 | 2 → 0 |
| Plan (Thread) | 8 → 3 | 7 → 0 | 0 → 0 |
| Review, files | 9 → 0 | 1 → 0 | 0 → 0 |
| Review, graph | 21 → 5 | 4 → 1 | 2 → 0 |
| Git | 10 → 1 | 3 → 0 | 5 → 0 |
| Live | 4 → 10 | 23 → 0 | 10 → 0 |
| New Workspace | 15 → 13 | 3 → 0 | 0 → 0 |
| Settings, Checks | 7 → 4 | 4 → 0 | 0 → 0 |
| Monitor | 30 → 13 | 3 → 0 | 0 → 0 |
| Hive, Overview | 8 → 2 | 6 → 0 | 17 → 0 |
| Hive, a run | 6 → 2 | 7 → 0 | 3 → 3 |

Live gains boxes: each workspace is a plain panel now, not an outline. The terminal in the app's
window, its title bar counted: 37 → 46 lines at 1440 × 900, 62 → 71 at 2560 × 1360. The new rows are
computed from the drawn pane with today's 8 × 18 px cell. Its first line starts at 62 px, not 159.

Contrast ([contrast.mjs](contrast.mjs)): 738 pairs in both themes and all seven accents, words at
4.5:1 or more (the lowest 4.56), signs at 3:1 or more. Every screen draws without a page error and
with no text out of its box, with letters on whole pixels (Linux) and between them (Mac, Windows).
The command field works by keyboard in both materials ([keys.mjs](keys.mjs), 28 of 28).

## Five decisions for the person

Recommended first, and drawn that way.

1. **Window buttons at the left under WSL and Linux too**, with a Left / Right setting. Symbiote
   draws them itself there. Otherwise: at the right, as the rest of a Windows desktop.
2. **Blue instead of violet.** Purple stays an accent. Otherwise: violet stays the default; the rest
   of the design holds.
3. **Glass as a choice, solid first.** Glass lands last, in Settings' Appearance, with its slider. It
   takes about twice the processor while a terminal prints, so solid stays the default. Otherwise:
   glass as the default, tested first with light and busy pictures.
4. **The Overview's five figures go.** Otherwise: the two that nothing repeats become a line under
   the title.
5. **Settings stays a page in the window**, because Symbiote also runs in a browser tab.
   Otherwise: a window of its own in the app.

## Building it

Not started. In this order, each part a merge of its own except the first two, which land together:

1. Tokens, type, icons and controls; `tokens.test.ts` and `styles.test.ts` get the new values first.
2. The window: sidebar, toolbar, inspector; the desktop app's frame. The title bar, `PageHead` and
   the status bar go. `page-frame`, `look`, `title-bar` and `targets` specs change with them.
3. A workspace (terminal, thread, merge), New Workspace, the Overview.
4. Reviews: Files, Graph, Finish Review. The graph's layout stays.
5. Git, Live, Issues, History, Skills, Monitor, Settings: one page a merge.
6. Hive and the projects window; then the old styles go, the `symbiote-style` skill is rewritten and
   the README gets new pictures.
7. If wanted: glass (a stylesheet, a picture, a slider, the terminal's extra lines), and ⌘K.

The viewer has 67 stylesheets (21,851 lines); 40 of them name the violet, the accent or the cards'
radius. Between part 2 and the end, a page not yet rebuilt keeps today's layout in the new colours.

## Not checked

- These are drawings, not the app: typing, dragging, hovering and long lists are untested.
- Nobody has seen it on a real Mac, where the font is SF Pro. Apple licenses SF Pro only for
  software on its own systems, so elsewhere the page uses Inter, and the icons are drawn here.
- Glass on a real Mac, over a person's own desktop; and its cost in WSL's own window: it was measured
  on a display without a screen.
- macOS 27's details come from Apple's guidelines and from press reports of the June betas.
- Not drawn: Hive's settings and the question that turns it on, resolving a merge conflict,
  Nucleus's Activity, Live in Hive mode and its details card (1245), a batch of asks (987), Git's
  uncommitted changes and a comparison, a review's comments. Issues has no picture of today's page:
  the sample project has no forge.
- Monitor's file sizes are invented, to show every step. Its lightest step is under 2:1 against
  the page; each tile also has a name, a count and a hairline.

## Files

- `src/`: the screens. Open `src/index.html?screen=overview&theme=light&accent=purple`; `side=0`,
  `insp=0`, `pop=1`, `menu=1` and `inactive=1` show the other states, `glass=0` to `glass=100` the
  glass, `find=` the command field.
- `src/glass.css` and `src/glass.js`: the glass; without `glass=` neither changes a pixel.
  `src/find.js`: the command field. `python3 wall.py` draws the pictures behind the window (numpy,
  ffmpeg); they are Symbiote's own.
- `proofs/new/`, `proofs/now/`: the drawings, and today's pages from a real `symbiote view` on
  `main`. History, Skills, Projects and a merge are the README's pictures of November.
- `node shoot.mjs [name…]` renders the screens into `coverage/native-mac-design/`, and reports page
  errors and cut text. `HINT=1` puts letters on whole pixels, `MEASURE=1` writes the counts,
  `SIZE=1920x1080` draws every page once at that size, `MORE='&glass=30&theme=light'` in glass.
- `node contrast.mjs` checks the pairs, `node glass-contrast.mjs` the words over glass (`THEME=dark`
  and `THEME=light` side by side), `node keys.mjs` the command field, `./glass-cost.sh` the cost
  (about a minute; needs Xvfb and nothing else at work).

## Sources

Apple's Human Interface Guidelines on
[sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars),
[toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars),
[buttons](https://developer.apple.com/design/human-interface-guidelines/buttons),
[settings](https://developer.apple.com/design/human-interface-guidelines/settings),
[typography](https://developer.apple.com/design/human-interface-guidelines/typography) and
[materials](https://developer.apple.com/design/human-interface-guidelines/materials);
[Build an AppKit app with the new design](https://developer.apple.com/videos/play/wwdc2025/310/);
[Apple's fonts and their licence](https://developer.apple.com/fonts/); macOS 27 in
[MacRumors](https://www.macrumors.com/2026/06/09/macos-golden-gate-liquid-glass/) and
[Cult of Mac](https://www.cultofmac.com/news/liquid-glass-changes-ios-27-macos-27); Electron's
[window materials](https://www.electronjs.org/docs/latest/api/browser-window) and an
[add-on for Apple's new glass](https://github.com/Meridius-Labs/electron-liquid-glass).
