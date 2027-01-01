# @symbiote/viewer

React 19 + `@xyflow/react` 12 + dagre, bundled by Vite into `dist/`. `symbiote view`/`symbiote pr`
serve it with `/api/graph`, `/api/source`, `/api/files`, `/api/file` (V60), `/api/state/<name>`
and `/api/review` (`packages/cli/src/server.ts`); `?graph=<url>` loads any graph JSON instead
(used by `scripts/viewer/measure.mjs`). Both commands serve `dist/` as it was when they
started, read into memory (fix/suggest-settings-models): restart a running `symbiote view` after `pnpm build`
to see a viewer change. Under `symbiote view` the pages live in a shell (V29a,
`src/shell/Shell.tsx`): a sidenav with the Overview first (`/overview`, V91; `/` alone opens
it), Git (`/git`, History until V66: `/api/history…`, `/api/git…`, `POST /api/diffs`), the
workspaces (`/api/workspaces…`) and, at its bottom, Settings, each opened in place; `/history` is
Git. Each diff is served under
`/diff/<base>..<head>/`: the viewer must keep calling its own API with **relative** URLs
(`./api/…`) and loading files relative to the page (`base: './'`), so every call reaches that diff. Only the two pages' endpoints are absolute (`/api/history…`,
`/api/git…`, `/api/workspaces…`, `/api/diffs`).
Pages and their addresses, and a diff's way back: `src/shell/pages.ts`. In code a workspace is a
"workspace": "feature" is only the kind of work (a guard test, `packages/cli/test/naming.test.ts`).

## Where things are

`src/` has `main.tsx` and `styles.css`, and a folder per area; each pure module sits beside the
component that uses it, and each component's CSS beside it (`HistoryPage.tsx`, `HistoryPage.css`):

| Folder | What |
|---|---|
| `graph/` | The layout (`flow.ts`, the worker), the nodes, the ways of the picked symbol's lines (`routes.ts`), the canvas and the map |
| `diff/` | A diff's page: `App.tsx`, its pages (To Check on a branch's review, Files, Graph), their list in the sidebar's place, their inspectors, Finish Review, opening a line |
| `history/` | Git (History until V66): rows, lanes, branches, checkout, the row menu, branch reviews; a commit's details, the uncommitted changes, branch and tag dialogs, fetch/pull/push, search (V66); a file shown in the rows' place (V70) |
| `overview/` | The Overview (V91), both modes: its pure derivations, the day read, the two bodies |
| `workspaces/` | A workspace, its agent's terminal, its changes, merges, New Workspace, finished workspaces |
| `shell/` | The shell: the sidebar and the list a page puts in its place (`PageSidebar.tsx`), the window's frame and buttons, notifications, what Nucleus asks (`AskCapsule.tsx`), usage, pages, theme, the look this machine keeps (`appearance.ts`), the desktop window |
| `find/` | ⌘K (V119, decision 1265): what the words find (`find-rows.ts`, pure), its panel, its key, what is read as it opens. A page offers its commands with `useCommands` (`ui/commands.ts`), its ⋯ menu's by itself |
| `ui/` | Shared: the tokens (`base.css`), the glass over them (`glass.css`), the toolbar (`PageHead`), its middle (`Capsule`), the inspector, controls, `Help`, `Tooltips`, `Resizer`, icons, menus, Markdown, HTTP; a choice kept in this browser (`stored.ts`: storage may be blocked or absent); a count and its word (`plural.ts`); a date and a clock in words (`when-words.ts`, `clock-words.ts`, over `day.ts`, the browser's local calendar day), one form in every browser's language; `Loading` (anything under way: the turning wheel and its words, never words alone, `test/loading.test.ts`) |
| `nucleus/`, `settings/` | Nucleus (Scout until NU1), Settings; `nucleus/Conversation.tsx` is a page agent's conversation, Nucleus's page and Scribe's pane (V41); Settings' list, in the sidebar's place, is `settingsNav` (`settings.ts`, pure: sections, folding prompt groups, the filter), a page of it `SettingsSection` > `Group` > `Row`; Appearance's background is `BackgroundPart.tsx`, one's own picture made ready in the page (`own-background.ts`); its Checks page `ChecksPage.tsx` (`checks.ts`, pure; `/api/settings/checks`) |
| `skills/` | Skills (V41): the checkout's skills, their checks (`skills.ts`, pure), Scribe's pane |
| `monitor/` | The Monitor (RM1, RM2): the folder tree, concentration and heat (`codemap.ts`), the treemap layout (`treemap.ts`), both pure; the picture `TreemapView.tsx` |
| `setup/` | Set Up Project (NU11), at `/setup`: what its button does and says from the folder's state and the form (`setup.ts`, pure), the page; what a page shows of a repository without a commit (`NoCommits.tsx`, `SetUpLink`), known by `/api/status`'s `empty` (`useUnborn.ts`). Not in ⌘K: only a repository that needs it leads there |
| `issues/` | Issues (IS1): origin's GitHub or GitLab issues, read only; the words and addresses (`issues.ts`) and an issue's HTML made safe (`issue-text.ts`), both pure |
| `live/` | Live (V112, V119), the workspaces at work as a graph, in two parts (V117a). **The engine** draws whatever a mode's `LiveSpec` passes (`live-spec.ts`, its type and the shapes it draws from): where everything goes (`live-layout.ts`), a wire's age (`live-age.ts`), what is said on the lines (`live-chips.ts`), the layout as React Flow's nodes and edges (`live-flow.ts`), the first view and `kept` (`live-view.ts`), what a click picks and the marks (`live-pick.ts`), what each key picks (`live-keys.ts`), and both modes' words for a card's last steps and calls (`live-last.ts`), the hand-offs (`live-hand-offs.ts`) and the merge queue (`live-shared-words.ts`), all pure; the page around the canvas (`LiveFrame.tsx`: the toolbar, the pane, the details beside it or over it), the toolbar's zoom and "?" (`LiveTools.tsx`), the canvas (`LiveCanvas.tsx`, `LiveNodes.tsx`, `LiveWire.tsx`, `useLiveKeys.ts`, `useSecond.ts`, `usePhaseNow.ts`), the hover card (`LiveHover.tsx`), the details as drawn (`LivePicked.tsx`) and a said line (`LiveSaid.tsx`). **Hive's**: its spec (`hive-live-spec.ts`), which groups (`live-groups.ts`), the nodes' words (`live-words.ts`), the details' and the hover card's (`live-card.ts`, `live-hover.ts`), the toolbar's line and how Hive is set (`live-figures.ts`), all pure; what the details read (`LiveDetails.tsx`), the `hive` part (`useLive.ts`) and the page (`LivePage.tsx`, `/live`, key `l`, second in the sidenav); `LiveRoute.tsx` picks Hive's page or normal mode's (V117c) |
| `normal-live/` | Live in normal mode (V117c): its spec (`normal-live-spec.ts`), the groups, stations, lines, participants and the toolbar's line (`normal-groups.ts`), the wires' and hover's words (`normal-live-words.ts`), the details' words (`normal-card.ts`), all pure; what the details read (`NormalLiveDetails.tsx`), the `normal` part (`useNormalLive.ts`) and the page (`NormalLivePage.tsx`). Its look is the engine's, `live/Live.css` |

- `src/graph/flow.ts` — **pure** layout: `layoutFlow` (what is drawn and where: summaries for big
  neighbourhoods, file boxes, cluster packing, project frames) and `decorate`/`decorateEdges`
  (selection, reviewed marks, `--since` dimming). Unit-tested in `test/flow.test.ts`. **Every node
  says its size and where its edges end** (`sized`, V119): left to React Flow to measure, a card
  whose object changed twice in a row lost them, and the pick stood without its lines.
- `src/graph/routes.ts` (V119) — **pure**: the ways of the picked symbol's lines, around the cards
  between. `placesOf` sorts a layout's cards once, `routeEdges` asks only along a line's stretch
  (`Canvas.tsx`'s `RoutedEdge` draws them); no other edge goes through it.
- `src/graph/projects.ts` — a path's project by the graph's `projects` (the longest folder
  holding it).
- `src/graph/layouts.ts`, `layout-worker.ts`, `useLayout.ts` — layouts made in a worker
  (V8e), started while its graph is on its way (V119): view keys, the cache of recent layouts,
  numbered requests, the main-thread fallback.
  The worker is `new URL('./layout-worker.ts', import.meta.url)`: the two files move together.
  Both make a view's layout with `layoutOf`: `layoutFlow`, then `mapLabels` (V96).
- `src/graph/map-labels.ts` (V96) — **pure**: the map's labels placed once a layout is made,
  moving nothing. Each file box gets `cover`, the zoom below which a project's name is over its
  name (map.css draws it faint below that once the zoom rests); each frame gets its files'
  findings counts, drawn above its name. It models the boxes map.css draws: `PROJECT_NAME`,
  `FILE_NAME` and `nameWidth` (Inter's advances, measured): change map.css's sizes and these
  together (`test/map-labels.test.ts` reads map.css).
- `src/diff/App.tsx` — state, the page shown (To Check where a branch's check is done, else Files;
  `?view=`, `diffPage` in `shell/pages.ts`; `g` between Files and Graph, `1` `2` `3` with To Check;
  V60, V120; `g` and the page switch follow the pick, `follow`, V104), the view to lay out,
  toolbar; the Graph page's first view (V109): the riskiest finding's symbol, focused, set while
  App renders (`useFirstView.ts`, which binds `F`; `first-view.ts` pure); `Canvas.tsx` the canvas
  (map mode, reveal/fit; a pick's move, `pickView`, and every fit's cap, the reading zoom from
  Settings' text size, `readingZoom` in `graph/mapzoom.ts`, V99; the first view's and Focus's
  pick at the reading zoom when their fit would draw it under 11 px, and `framing`, F's new first
  view, V109),
  `CanvasCard.tsx` its pane (the band over it, the zoom's track, the Show menu: the view's toggles,
  the small map, the legend), `DiffHead.tsx` the toolbar;
  `useDiffGraph.ts` the graph's loading and polling, `useReview.ts` marks and drafts (V108: it
  stores the person's own marks and gives both pages `derivedMarks`, a file viewed and its
  symbols reviewed read together, against the files' blobs it reads with `readChangeFiles`),
  `useDiffKeys.ts` the keys.
- `src/diff/FilesPage.tsx` (V60) — the Files page: the open file's diff (`./api/file`: git's, the
  whole file as context) on the page's ground, its findings at their lines' ends and the comments
  under their lines; `useReviewFiles` reads the change's files (`./api/files`, git's lines). Its
  pure part is `file-diff.ts` (reading git's diff, folding it to 3 lines of context as git's hunks,
  where a line's comment goes); a line's comment names the innermost symbol holding it
  (`comments.ts`'s `symbolAt`, `newLineDraft`), none outside every symbol. A picked symbol's
  lines there (V104) are `symbolFocus` (its file and lines) and `firstChangedRow` (the row, once
  the file's rows are read), in `file-diff.ts`. Its order (V102) is
  `file-order.ts` (pure: files with listed findings, code, tests, the rest), applied in
  `useReviewFiles` so `j`/`k` walk it. Never `files.ts`: `test/files.test.ts` is the file
  names' guard.
- `src/diff/CheckPage.tsx` (V120) — To Check, a branch review's first page: the code that no test
  holds, a place at a time (`CheckPlace.tsx`), what older tests expect now and the new tests
  (`CheckTests.tsx`), the person's answer (`CheckAnswers.tsx`), its list (`CheckList.tsx`), what
  Symbiote checked (`CheckFacts.tsx`). Pure: `to-check.ts` (the items, the answers as marks
  `place:<id>`, the counts, which lines are shown) and `check-facts.ts` (the facts in words).
  `useToCheck.ts` reads `./api/check`, `useCheckReview.ts` holds the item shown and answers it. The
  engine counts the lines; the page only sums its places' (`docs/area/reviews.md`, To Check).
- `src/diff/Sidebar.tsx` (V119, decision 1254) — a review's own list in the sidebar's place
  (`PageSidebar`), the same on both pages: Files (`FileList.tsx`: a workspace's `FileRow`, under each
  file its findings and its comments, `review-list.ts`, pure) or Changes (`ChangeList.tsx`, with its
  search), and at its foot how far the review is. The two inspectors: `DetailPanel.tsx`, a picked
  symbol (what was found under its name, its code, the comment, what calls it and what it calls;
  decision 1252), and `ChangeFacts.tsx`, the change's facts. `FinishReview.tsx` and `ReviewMerge.tsx`:
  what opens from the toolbar's filled button, the summary, the verdict, how it merges, what follows.
  `SummaryCard.tsx`: the band over the canvas (what the branch does, what it touches, what to check
  first; its words `summary.ts`, pure; V118, decision 1247).
- `src/ui/Resizer.tsx` — the one drag handle for panels (the diff's sidebar and detail panel, the
  shell's sidenav, a workspace's changes; V34): keys, limits, double-click for the default.
  Widths are kept in the browser through `src/ui/widths.ts`, each panel merged into one entry.
- `src/diff/review.ts` (change list — by project when it spans several —, search, j/k order, one
  project and its neighbourhood, marks; V105: a stylesheet of changed rules is one item,
  `reviewItems`, for the progress, j/k and one mark), `detail.ts` (excerpts, diff rows; V103: a signature's
  word diff and its fold, a wrapped line's indent; the panel's code wraps under `.symbol-code`,
  because `.code` and `.row` are the Files page's and Git's too),
  `comments.ts` (draft comments and anchors), `store.ts` (server or browser state).
- `src/history/commits.ts` (**pure**: picking, which end is the base, diverged picks' fork point found from
  the shape (V10c; checked against git by `scripts/viewer/compare-check.mjs`), the label, reading `api/graph`'s
  202/502/404 while a diff is analyzed), `HistoryPage.tsx` (the Git page; never `Commits.tsx` beside `commits.ts`: macOS file systems ignore case; its sections `GitHead`, `CommitsHead`, `CommitList`, `GitDetailsPane`, its menus and dialogs `GitMenus.tsx`, a hook per unit of its state, `use*.ts`), its calls in `api.ts` (the diff's page imports `startDiff` and `fetchGraph` from there), `CommitRow.tsx`, `CompareBar.tsx`. A diff's progress is `diff/DiffProgress.tsx` (V90: the steps as a timeline with their times as the page saw them, `analysis-steps.ts`, pure, the clock kept by `useDiffGraph`; the files from the pair and a workspace's report, commits and brief beside them).
- `src/history/` since V66 (the Git page): `git-api.ts` (`/api/git/…`: a commit, the changes, the
  upstream, a search, git's writes), `details.ts` (**pure** but for the pane's place, kept in the
  browser as the theme is: lines, the changes' words, why Commit is off, the upstream in words, a
  search's next match; `test/details.test.ts`), `CommitDetails.tsx` and `ChangesDetails.tsx` (the
  pane), `GitDiff.tsx` (a file's diff with the Files page's `parseFileDiff`/`foldRows`),
  `RefDialog.tsx`, `SyncBar.tsx`, `FindBox.tsx`. The uncommitted row is row −1, above the list: the
  rows' math (`list.offsetTop`) already places the list under whatever is above it. A file clicked
  in the pane shows in the rows' place (V70, `GitFile.tsx`, `.git-shown`): a layer over the rows'
  pane, the rows mounted and `inert` under it, so their scroll and cursor are kept; the commit's
  read and the uncommitted lines are the page's (`useCommitRead`, `useChangesRead`), shared by the
  pane and the layer. Its Open in VS Code is `POST /api/git/open` (VS Code's diff editor).
- `src/graph/ProjectNode.tsx`, `FileNode.tsx`, `SymbolNode.tsx`, `SummaryNode.tsx`,
  `StylesheetNode.tsx` (V105: a stylesheet's changed rules as one card).
- `src/skills/skills.ts` — **pure**: a small reader of a `SKILL.md`'s frontmatter (plain, quoted
  and block text; a value YAML refuses is `invalid`, an anchor or a tag `unknown`) and the checks
  the page shows as one types (V41, decision 274): only what the open standard, Anthropic's API or
  an agent refuses, or a limit passed. `test/skills.test.ts` runs them on this repository's own
  skills: no error. `SkillsPage.tsx` is a list, the picked one's text and an inspector (V119), by its own rules
  (`SkillsPage.css`).
  `SkillText.tsx` is a skill's text: the text area, its words transparent, over a drawn copy with
  line numbers and Markdown's colours from `markdown-lines.ts` (**pure**, its pieces joining back
  into each line). The two layers share one font, line height, padding and wrap: change one,
  change both; `skills.spec.ts` compares their heights.
- `src/skills/library.ts` — **pure**: the skill library (SK1) in words — its name, a library
  skill's full path, its git, a commit's first message, what is at a folder before it is set
  (`test/library.test.ts`). `LibraryPane.tsx` is its pane on the Skills page;
  `settings/LibraryPage.tsx` its entry in Settings (This machine), which asks
  `/api/skills/library?folder=` as the person types.
- `src/workspaces/AgentTerminal.tsx` — an agent's terminal (xterm.js and its fit add-on): a
  workspace's agent and shells, Nucleus, Scribe; `LogPane.tsx` a merge's and a Hive run's log. xterm opens in a
  box with no padding (`.agent-terminal-fit`, `.log-fit`), the padding on the box
  around it: the fit add-on counts the rows from the height of the box xterm is in, padding
  included (border-box), and drew up to 8 px more than the box held, which made the scrolling
  Scribe pane's scrollbars come and go every frame. `e2e/terminal-fit.spec.ts` checks it with
  real scrollbars: the loop needs one that takes room. A terminal is dark in both themes (`--term`,
  `--term-text`): the page's own light tokens are not seen on it. `xterm.css` is loaded after the
  viewer's sheets: a rule of ours needs three classes to win.
- A workspace's page (`src/workspaces/Workspace.tsx`, V89, V119): its toolbar `WorkspaceHead.tsx`, whose
  middle is `AgentCapsule.tsx`; its terminals `TermPanes.tsx`; its inspector `WorkspaceInspector.tsx`
  (Progress, Changes, Brief, Agent, a Hive run's Spend); its shells, answers and actions the hooks
  `useShells`, `useRespond`, `useWorkspaceActions`. What the middle and the steps say is derived by
  pure modules, `capsule-words.ts` and `workspace-steps.ts` (tested per state, both modes): what
  Symbiote records, never guessed. The middle shows only keys measured on a real session (Enter and
  Esc for Claude Code's permission prompt) and never a button that answers the agent's prompt (828).
  The toolbar has the one next step (`workspace-next.ts`); the rest is in ⋯ (`workspace-menu.ts`,
  pure). The terminals sit in `.term-halves`, the agent's first at one place in the tree, so Split
  (`&split=<n>`) and Focus only resize it: a remount would attach the agent again (a Claude Code
  process each). Focus hides the sidebar through the shell's `setFocused`, the person's choice
  untouched; it is kept in the browser. Approve Plan and Send Reply with a terminal go through
  `OpenedTerminal.submit` (typed once its input is drawn, Enter its own write): typed before, the
  Enter is lost.
- The shell's state (`src/workspaces/useWorkspaces.ts`): the workspaces, reviews, merges, Nucleus
  and Scribe, one reader for the page, pushed by the stream (V94a) or polled without it. A page's
  own read is kept only if no push came after it began (`newer`); a 404 reads as null (no
  Nucleus), any other refusal is a failed read, never an emptied part (V115). The sidenav's
  Refresh (`shell/RefreshButton.tsx`, V115) calls `refreshWorkspaces`: streamed, `POST
  /api/events/refresh` (the server reads Claude Code's list anew, then the five, and answers each
  in full, put in as a push); polled, the page's own read. Its states are `data-state` (`idle`,
  `reading` with `SpinIcon`, `done` for 1.5 s, `failed` with a line under the heading).
- `src/overview/` — the Overview (V91, decisions 848–859; V119, 1267, 1268), at `/overview`, the page
  `/` opens, key `t`: `OverviewPage.tsx` draws `NormalOverview.tsx` (what waits, each with what it
  takes to decide it; beside it, in the inspector, what works, what merges, the feed) or
  `HiveOverview.tsx` (what is in flight and what stopped, as two tables) by `useHive()`. Everything
  shown is derived by **pure** modules from what is recorded, tested per state: `ui/day.ts` (today is
  the browser's local calendar day; a week's days stepped by the calendar, never 24 hours: tested in
  two time zones and over a 25-hour day), `normal-overview.ts` (the inbox and its one action a
  workspace, what merged today), `hive-overview.ts` (in flight, stopped, landed today, Hive's figures,
  spend since midnight), `finding-words.ts` (a change's first errors), `checkout-words.ts` (the
  toolbar's line), `feed.ts` (today's events). The list's read is `useWorkspaces`' as everywhere;
  `useDay.ts` reads `/api/workspaces/day?since=` (local midnight six days back) on mount, when the
  list's read shows something moved, and at midnight, never on a timer of its own. An item's button is
  the existing one: `respondTo`, `openReview` (`workspaces/review-open.ts`, the toolbar's too),
  `MergeButton`; Approve Plan is pressed on the workspace's page, which opens. The usage is one
  reader for the page and the sidebar's foot (`shell/useUsage.ts`). `e2e/overview-data.ts` holds the
  proofs' records for `page.route` (`manyRows`: more than a window holds), used by
  `overview.spec.ts`, `page-frame.spec.ts` and `legible.spec.ts`.
- Hive's running reviewer in a workspace's Thread and Run tab (V114, decisions 1203–1210):
  `workspaces/activity/reviewer.ts` (pure) turns a review's log into Activity's events (its words a
  message from "Running review · round N", each call paired with its result first in, first out,
  its thinking on the call after it as `ToolCall.thought`, the install and reruns as Symbiote's
  calls, the review's start and end standing on the spine) and `withReviewers` merges them in time
  order with the writer's. `useReviewerLogs.ts` reads each ended log once (`/api/workspaces/hive/said`,
  kept by the page: the log stream never ends a finished log) and streams the running one
  (`useReviewLines`). The Thread's rows are `activity/SpineList.tsx`, drawn by the Thread and by the
  Run tab's review item (`ReviewActivity.tsx`: live under the running review, "What it did" under an
  ended one, read when first opened). e2e: `e2e/hive-reviewer.spec.ts` on HV4's real logs.
- Hive mode's own pages (V92, decisions 860–874), each from what Hive records, the derivations
  pure and tested: a Hive workspace's **Run** tab (`workspaces/HiveRunTab.tsx`, `View` `'run'`,
  `&run`; `&review` still opens it, `tab-address.ts`) draws `run-timeline.ts`'s rounds (the
  writer's commits split at each check's commit, from the changes read the inspector shares) and
  puts Spend after Progress in the inspector; the sidebar's In Flight, Stopped, Landed Today, Earlier
  (`shell/HiveSidenav.tsx`, `hiveGroups`/`hiveRowWords` in `workspace-groups.ts`); Settings' Hive mode
  page as grouped rows (`settings/HivePage.tsx`; the reviewer's model and effort are set there, not
  on its Reviewer page); Start's New goal (`workspaces/StartHive.tsx`); the question
  (`settings/HiveQuestion.tsx`, its readiness `hiveReadiness` in `hive-switch.ts`). The arrival
  (`shell/hive-arrival.ts`, `ui/hive.css`) is one View Transition: the new root revealed through
  one clip-path, the question, its dim, the Mind, its glow and the ring layers of their own moved by
  opacity and transform only; `e2e/hive-pages.spec.ts` refuses a `filter` or `width` among its
  keyframes. The transition and its layers end at 1.18 s, the arrival at 1.54 s: each live
  element goes out where its layer ends (`hive-folded`), or it is drawn again until `close()`
  (fix/hive-question-reappears; the same spec samples every 50 ms from 550 to 1700 ms). Keep the ring a small layer scaled up (480 px): one the window's size dropped 3–5
  frames of the reveal in the app's software compositing.
- `src/monitor/` — the Monitor (RM1), at `/monitor` (absolute `/api/monitor`, the `CodeMap` of
  `@symbiote/monitor`, whose **types** only it imports). `codemap.ts` builds the folder tree of the
  kinds turned on, says the concentration in words and gives a file's heat step by its lines
  (`HEAT`, `heatOf`, RM2); `treemap.ts` lays a folder out (squarified, frames nested while they
  have room, six levels at most, small files merged, each tile's level-1 `section` and the place it
  is drawn, `at`). Its colour is one hue in three steps (V119): red means an error. Both pure,
  tested in `test/codemap.test.ts` and `test/treemap.test.ts`; a layout costs 0.4–2.4 ms on real
  repositories, so it runs on the main thread (unlike the graph's), again on resize, never on
  hover, selection or colour (those are classes). The component is `TreemapView.tsx`: never
  `Treemap.tsx` beside `treemap.ts` (one name on macOS; `test/files.test.ts`).
- `src/live/` — Live's layout (V112b, decisions 1159–1161; the drawing's since V119):
  `liveLayout(spec, input, kept)` places the spine across the middle, a card for each group, its
  stations, and one route for each pair of ends that talk (a card and a participant, or two
  participants), its corners rounded. **The map fills the canvas**: the width gives the columns (four
  from 1,300 px), the height the spine's place and whether a card has its last steps (from 1,000 px,
  where every row fits with them); it is larger, and pans, where the cards need more. **What waits
  for the person stands under the spine, all else over it** (`LiveGroupIn.waits`; a stop waits too),
  a row's room kept on each side. Nothing drawn moves when a group or a wire comes or goes: places,
  ports and lines are kept by key in `kept`, which the next call takes back (a forming group's
  `#<issue>` hands its place and ports to its workspace). A card changes sides when its turn does:
  it glides there and its line comes in after (`.live-glides`, `.live-wire-came`). A side's lines to
  one participant are one line there, drawn once (`ownPath`: over itself it is heavier than the
  others). The layout's input never holds a pick or a hover. It runs on the main thread. Its lines'
  heights are `Live.css`'s: change one with the other. Tested in `test/live-layout.test.ts` against
  the drawing's numbers and V112a's real records (`test/fixtures/live/`, written by
  `packages/cli/test/live-wires-real.test.ts`); `test/live-groups.test.ts`.
  The canvas (V112c, decisions 1165–1172) is React Flow at those positions: groups as parent nodes
  and their stations children, the participants, a node for the line through them, and one
  `live-wire` edge drawing each route's own path. Its modifiers are **data attributes**
  (`data-state`, `data-tone`, `data-phase`): class names are global, and `.check`, `.review`,
  `.hive`, `.main` are other pages'. `.live-flow` inherits the page's type scale back from
  `.react-flow`'s (438). A wire is bright 30 s, faded to 60 s, gone after unless it holds, by the
  page's clock (a timer at the next phase; only the ages and running clocks tick each second, in
  their own components); a wire told after the first paint pulses once (`stroke-dashoffset`, none
  under reduced motion). **What was just said stands at its participant** (V119, refining 1167), in
  one row for each side of the spine and one between two participants: the newest's words and age, no
  pill, no icon (`live-chips.ts`, whose widths are Inter's advances measured at the page's caption
  sizes). A line over the discs goes over that row (`OVER`), so no words stand on others' words
  (`test/live-golden.test.ts`, at two canvases); words that do not fit fold to an icon, the faded
  first, and alone in their row they are whole or not there. What holds says nothing on its line:
  its card does. The first view is 100 % (scaled, the letters set unevenly). The page lays out only
  once its parts are read: a layout of no group gives the tab's kept places away. **Nothing on the
  canvas is blurred, shaded or fading** (its `box-shadow`s are rings), and the turning wheel steps:
  idle, it draws 11 frames a second.
  e2e: `e2e/live.spec.ts` over `e2e/live-data.ts`'s real moments, served by a stand-in `EventSource`
  (a routed `/api/events` ends, and the sidenav says the stream was lost).
  V112d (decisions 1173–1177): a click picks a group, a station, a participant, or the core on the
  ground; the pick and the view are kept in the tab's session (`live-pick.ts`). A pick and a hover
  change only the picked nodes' and the lit edge's objects (`decorateLive`; the lit mark rides in
  the edge's data too, its words being outside the edge's element) and lay nothing out: the canvas's
  box counts its layouts (`data-layouts` on `.live-stage`), since Playwright's clock fakes
  `performance`. The words' layer is over every edge: React Flow draws a lit route that ends at a
  station at z-index 3, and words under their own lit line lost the pointer, their card coming and
  going (fix/small-fixes).
  **The details** (`LiveFrame.tsx`, V119) are the page's inspector: beside the canvas in a window
  2,000 px or wider until the person hides them (`]`), else over it for a pick, on the side the pick
  is not (`pickSide`), in the inspector's own body (`.inspector-body`), which keeps its scrollbar's
  room; beside or over, the canvas keeps its size at a pick. With nothing picked they are the core's,
  and the core has no mark. **They say a state once**: the head has it only where no section under it
  does (`state` absent), and rows that are none have no section. A group's read its activity
  (`useTools`' `on`), Hive's detail and its review's log (`useReviewLines` in `RunLog.tsx`), or its
  thread in normal mode, while they show, mounted afresh per group. A hover reads nothing. The jumps
  open a workspace with `from=live` (`tab-address.ts`), kept across its tabs, and its head then has
  "Back to Live". e2e:
  `e2e/live-card.spec.ts`, the details' reads answered from `test/fixtures/live/records/` cut at the
  moment (`test/live-records.ts`); the stand-in stream serves the review logs too, and keeps in the
  tab what `sendChange` sent it. Its clock is pinned once the canvas is drawn: a wire aging out lays
  the canvas out (1165), and d3 swallows the click after a pan until a 0 ms timer runs.
  V112e (decisions 1178–1184): Live is second in the sidenav (in both modes since V117c;
  `liveListed`, Hive mode or a Hive workspace open, picks Hive's page) and on `l`; its own keys
  (`useLiveKeys.ts`, never Tab: the browser's) pick, pan to what they pick and open the details'
  jumps, each of which shows its key; `?` opens the list behind the "?" by the title. The toolbar's
  line is `hiveLine` over `hiveFigures` (the Overview's day read), or `normalLine`. A group's look is
  `data-look` (forming, landed, stopped, you, off), nothing laid out; a landed group leaves at its
  30 s by the page's clock (`nextChangeIn`). Hive off keeps the page: the toolbar's line says so, the
  discs are quiet, and its button is Turn On Hive (`settings/TurnOnHive.tsx`, Settings' too). **Every
  node carries `measured`**: a node object without it loses its handles in React Flow until measured
  again, its edges are mounted anew and a running pulse starts over (found by a real Hive run, up to
  six times a pulse). e2e: `e2e/live-page.spec.ts` (stand-in moments, including the idle and Hive-off
  ones), `e2e/live-run.spec.ts` (the fake agent on the real stream).
  V117a (decisions 1226–1229): **the engine and Hive's Live are apart.** The engine's files take a
  mode's `LiveSpec` (`live-spec.ts`): the spine's participants, each at its share of the map, the
  stations and the one drawn only when asked, the core (the larger disc, the pick when nothing is),
  the tether, the participants drawn only while wired (hidden in their kept place), the names, icons
  and keys. Its functions take the spec first, generic in the participant, station and core names;
  the nodes and the hover card read it from `LiveSpecContext`; the hover card's words are the page's
  `hover` prop. Hive's values are `hive-live-spec.ts` (`HIVE_LIVE`), which also exports the engine
  bound to them under the names Hive's modules and tests call (`liveLayout`, `pickOfNode`,
  `HIVE_PICK`, Hive's `LivePick`…). The core's pick is `{ kind: 'core' }` in memory and the spec's
  `storedCore` in the tab (Hive's `hive`, as since V112d). `test/live-modes.test.ts` lists every file
  of `src/live/` as the engine's or Hive's, and fails on an engine file that imports a Hive module
  (types included) or holds a Hive name (core's `LIVE_SHARED`, `LIVE_STATIONS`) as a string literal:
  a new file joins a list. `test/live-golden.test.ts` pins Hive's layout, nodes and edges at V112a's
  8 moments (`test/__snapshots__/live/`); `test/live-spec.test.ts` the switches Hive does not use.
  V117c (decisions 1238–1246): **Live in normal mode**, take A, `src/normal-live/`. `/live` is
  `live/LiveRoute.tsx`: Hive's `LivePage` in Hive mode (the page's or the `hive` part's) or while
  a Hive workspace is open (`liveListed`, 1178), else `NormalLivePage`; nothing until the list and
  the `hive` part are read (Hive's e2e moments run in normal page mode with the part on). The spec
  says the tab's keys (`stored`): Hive's `symbiote-live-view` and `symbiote-live-kept` as they
  were, normal mode's `symbiote-normal-live-*`. The page reads V117b's `normal` part and writes its
  words; a report without commits waits for the person as in the sidenav and on the Overview (V119,
  replacing 1243), and an agent the list says works is at work though its turn is quiet (V119,
  refining 1233). A step not taken, Plan without plan first, is the engine's `off` state, pale.
  `r` is the page's own key: a review (`/review/<branch>/`) loads outside the shell, whose `open`
  would draw the Overview. `test/live-modes.test.ts` also fails on a `src/normal-live/` file that
  imports from `src/live/` anything but the engine's files, or anything `hive…`, and on a file of
  `src/live/` but `LiveRoute.tsx` that imports `src/normal-live/`. Tests: `test/normal-groups.test.ts`
  over `test/fixtures/normal-live/` (the five moments, made by its `make.mjs` from V117b's reader);
  e2e `e2e/normal-live.spec.ts` over `e2e/normal-live-data.ts` (a stand-in stream, as
  `live-data.ts`); shots beside the proofs with `NORMAL_LIVE_SHOTS=<folder>`.
- `src/issues/` — Issues (IS1, decisions 944–952), at `/issues` (absolute `/api/issues`,
  `/api/issues/<n>`; the issue read in `?number=`), key `u`. The types are core's (`IssueSummary`,
  `IssueListAnswer`…); the forge package reads them. An issue's text is anyone's: `issue-text.ts`
  turns the HTML marked finds into text, links and breaks before `ui/markdown.ts` draws it (no
  HTML string, images never loaded); `test/issue-text.test.ts` and `e2e/issues.spec.ts` feed it
  hostile text. The e2e serves the fake forge of `packages/forge/test/fake-forge.ts`, with issues.
- The stylesheet: plain CSS in parts beside what they draw, **listed in cascade order by
  `src/styles.css`**, which `main.tsx` imports after React Flow's stylesheet. At equal
  specificity a later part wins, so a part is added to that list, never imported by its
  component: Vite would place it by the module graph and rules could swap order unseen
  (`test/styles.test.ts` refuses it). Two orders matter today: `ui/markdown.css` after
  `workspaces/Workspace.css`, `shell/Shell.css` after `shell/Sidenav.css` (the comments in
  `styles.css` say why). Class names are global: check a new one is not taken
  (`grep -rn '^\.name' src --include='*.css'`; the sidebar's review bar is `.progress`). Shared
  controls are in `src/ui/controls.css`.
- The page frame (V72, V119; decisions 1254, 1255): `ui/PageHead.tsx` is every page's toolbar (the
  way back, over the page's own list where that has the sidebar's place, decision 1292; its title
  and the line under it, its middle, its views and commands, `end`) and `ui/page.css` its rules,
  its panes' and what a narrow page says less of. There is no title bar, no status bar and no card
  on a ground: `.page` > `PageHead` + `.panes` > `.pane`s, then `Inspector`. `.under` on the page
  lets its one scroller go under the toolbar (`--under-bar`). A page that has not read its content
  draws its frame and `Reading`, one that cannot read it `Unread`, and one that found nothing
  `Nothing` (`ui/Nothing.tsx`; `e2e/unread.spec.ts`). `e2e/page-frame.spec.ts` measures every page:
  a new one joins it. How to build with these parts: the `symbiote-style` skill.
- **Glass** (V119, decision 1253; `ui/glass.css`) lies over the solid tokens under `:root[data-glass]`,
  set by `public/look.js` before the first paint with the background, the accent and the window's side
  for buttons (`appearance.ts` shows and keeps a change, and leaves it for a page opened right after it,
  which can reach the server first). The picture behind the window is soft already, so only a toolbar
  over a page that scrolls and what opens (`.over`) blur live; `test/tokens.test.ts` refuses another
  `backdrop-filter`. A `backdrop-filter`, an opacity under 1 or a transform on an ancestor of what opens
  takes the blur's backdrop away. `Capsule`, `MoreActions`, `Help` and the dialogs take the rim from
  `glass-rim.ts`.
- **What a state looks like** (V88, V119, decision 1257): `ui/StatusLabel.tsx`, a sign of its own shape
  and a word, never a pill, never colour alone; a workspace's steps `ui/StepList.tsx`, on a Hive table's
  row `ui/StageTrack.tsx`. `--you` is the person's turn, work in progress is grey (`--run`), `--warning` a
  real warning only (guards in `test/tokens.test.ts`).
- Tooltips (V54): never a `title` (the window system draws it: square, its own font, no theme);
  an element gets `{...tip(text, { keys, side, tone, code })}` (`src/ui/tip.ts`) and the one
  `Tooltips` (`src/ui/Tooltip.tsx`, mounted in `main.tsx`) draws it: one listener on the window,
  never one per element. `test/tooltips.test.ts` fails on a `title` or an SVG `<title>`; a third
  party's (React Flow's `Controls`) is replaced (`diff/Canvas.tsx`). Explanation stays `Help`.
- Colours are tokens on `:root` (dark) and `:root[data-theme='light']` in `src/ui/base.css`, the
  glass's over them in `ui/glass.css`; `test/tokens.test.ts` (which reads every `.css` under `src/`)
  holds every pair of ink and ground in both materials, both themes and the seven accents, over the
  lightest and the darkest a background can be, and `e2e/legible.spec.ts` the words of the app against
  the pixels behind them. `src/shell/theme.ts` and `public/look.js` set the theme. Text sizes are the
  `--size-*` scale on `:root` (decision 1352: 15 px for what is read or pressed, 13 for what stands beside
  it, none between, nothing under 12), never a px value. A line height is
  `--leading`, inherited, or its size and a leading, never px alone and never a factor (decision 1291:
  `e2e/rows.ts` reads every row's words on one line). The same test fails on either. Settings' text size
  (`src/shell/text-size.ts`, `data-text-size` set by the same script) moves the scale a step. Targets
  are 24 px or spaced (WCAG 2.2's 2.5.8) and their focus rings whole: `e2e/targets.spec.ts` checks
  every page.

## Fonts (V29b)

Inter and Geist Mono from `@fontsource-variable`, preloaded in `index.html`; on a Mac the system's own
font, by `data-platform` (`public/look.js`, decision 1258). **Name no other family**, not even
`sans-serif` after Inter: on Linux each name is a fontconfig match (V29a: 850–900 ms before History's
first rows; V29b: `sans-serif` after a web font, 283 ms a time). `monospace` closes both stacks: it
matches in ~1 ms and has the symbols Inter lacks (⚙ ↻); a glyph found in no family of the stack costs
~100 ms. Prefer an icon (`src/ui/icons.tsx`) to a new symbol glyph. Measure first paint (`/git`) and
Bitwarden's graph after any font change.

## Rules

- **In the app, the page is the browser's.** Symbiote's window has no title bar of its own (V119,
  decision 1254): the sidebar's 52 px top and the toolbar move it, and on Linux its buttons stand on
  them (`shell/WindowButtons.tsx`, `shell/frame.css`), at the left or the right as Settings says. Nothing
  else of a page moves or hides for it (`e2e/title-bar.spec.ts` compares the two page by page). What can be
  pressed there needs `-webkit-app-region: no-drag`, and what opens over it too: a drag region ignores
  the z-order.
- **A choice kept in the browser is named for the window too** (V119). Each run has a port of its own, so
  its storage starts empty, and the app puts back only the keys in `CHOICES`
  (`packages/desktop/src/state.ts`): what a page shows, not a list's folds or Focus (decision 941).
  `packages/desktop/test/state.test.ts` reads this package for a key that is in neither list.
- **A page that is left hears its requests fail, though the server has them** (fix/random-browser-tests).
  What a failed save takes back waits for the next task, which such a page never gets to
  (`setAppearance`).
- **Every page fills the main area** (V72, decision 507): no `max-width` or centring of a page,
  nothing added above it on a tall window. A text that would read too wide fills its pane.
- **A page in parts** (refactor/viewer-pages, decisions 955–957): the page's component keeps the
  state its parts share and draws them; a section is a component named after what it draws, a unit
  of state with the effects only it uses a hook (`use*.ts`) called where its code was, so effects
  keep their order; pure derivations go to pure modules by topic, with a test. Pure modules import
  one way, types included: no cycle (`workspaces.ts`' names at the bottom).
- **Layout never depends on selection or review state.** Only `decorate` does; the view to lay
  out depends on the graph and the view toggles. Clicking or marking must not move anything (V6:
  this took marking from 1.2 s to 72 ms on a 1,288-symbol graph).
- Layouts are made off the main thread (V8e, `useLayout`): never call `layoutFlow` from a
  component. A layout arrives later: the last one stays drawn (`pending`), and anything that
  moves the view for a new layout (fitting a project, the focus, a group) waits until it is
  drawn. What crosses to the worker is structured-cloned: options and layouts stay plain data
  (Maps, Sets, no functions).
- Stylesheets (V105, decisions 979–980): a file whose changed symbols are all stylesheet symbols,
  two or more (`stylesheetFiles`), is one card, `rules:<file>`, unless `expanded` holds it. A test
  file with two or more changed symbols is one too, `tests:<file>`, its top-level code in it (V118,
  decision 1250): `cardFiles` lists both kinds, `cardId` names the card. Only the repository's
  own code is laid out: `unknown` and `external` nodes never are (1249). Its
  symbols leave the layout before anything else is decided (`foldStylesheets`): their links
  become the card's, one per neighbour and direction with the `count` they stand for, and its
  neighbours are grouped as a changed symbol's. Opened, the card stays beside its rules to close
  them. A pick inside a closed card rings it (`decorate`) and the canvas brings the card into view
  (`drawnAs`); it never opens it (no `hidden` entry), but Focus on it does (`layoutView`). With no
  such file the layout is exactly main's: `test/__snapshots__/layouts-without-stylesheets.json`,
  and `scripts/viewer/layout-compare.mjs` on real graphs against another build.
- Big graphs: neighbourhoods over `NEIGHBOUR_LIMIT` (8) become summary nodes; below zoom 0.45
  (`MAP_ZOOM`, `src/graph/mapzoom.ts`) the canvas is a map (CSS class `map`), React Flow draws only
  on-screen nodes (`onlyRenderVisibleElements`).
- Map labels keep fixed sizes and are scaled by `transform: scale(1 / var(--symbiote-zoom))`; the
  variable is written by `mapZoomStyle` into a one-rule stylesheet for the labels only, and only
  on the map (V8a). Never set it on the page root or change a font size with the zoom: either
  restyles or re-lays out thousands of elements on every zoom frame. A file name is cut to its
  box at `--symbiote-cut`, the zoom once it rests (`CUT_REST_MS`): a cut is laid out, so never
  on every frame (1.1 ms a frame on Bitwarden's map; fix/hive-turn-end-flaky-tests-verdict).
  A project's name (V96, decisions 938–939) is a tab on its frame's top edge, half outside,
  inside the frame's width (a fit, then a cut at rest). A file name it is over is faint once the
  zoom rests below the file's `cover` (`--cover-zoom`, compared with `--symbiote-cut` in CSS):
  decided per layout in the worker, nothing on a zoom frame, no class written.
- Frames (V7b): only when the files drawn span two or more projects; otherwise the layout must
  equal one without `projects` (a unit test compares them). Nodes nest three deep — frame → file
  box → symbol — and parents come first in `nodes`. A frame takes the pointer only on its name
  band, and not at all on the map (V8b): there its name may be over a file's, and files must get
  their clicks; a canvas click inside a frame zooms into it (`projectAt`). On the map a frame's
  node is above its files' (z-index 2001 over 2000), so it draws their findings counts, above its
  name (V96, decision 998); a box in no frame draws its own. Where a file's name, as large at every
  zoom, would run past a count's card, the count stands under the name (V119, decision 1290):
  `clearOfName` in `map-labels.ts` says from which zoom, map.css moves it by transform. Frames are placed in
  rows in dagre's rank order (`packFrames`): dagre's own columns ran 3–8× wider than high. A
  box in no project is drawn in the frame it has most links with (`placedInFrames`; packages and
  the dynamic calls box were, until V118 stopped drawing them: decision 1249): beside the frames,
  a package with hundreds of users made long fans of edges, and React Flow draws every edge whose
  bounding box meets the view (Qwik panned at 3 fps). Measure edges in view, not only canvas
  size, when changing placement.
- Edges (V8c): React Flow checks every edge it is given on every frame of a move. `edgesToDraw`
  decides what it gets: on the map one edge per pair of linked file boxes (`fileEdges`; file
  boxes carry unseen handles for them), while the view of a large graph moves (over
  `MOVING_EDGE_LIMIT` edges) only the selected symbol's. A move starts at `onMove`, not
  `onMoveStart` (which comes with every click). The selected symbol's edges are drawn above every
  other (V90, `decorateEdges`: `RAISED_EDGE_Z`, `.edge-raised` with no pointer), under the nodes
  (V119, `canvas.css`: a name they pass keeps its words), each a layer of its own (`will-change`,
  V101: a dotted path was painted again on every frame of a move, 0.67 → 1.54 s for a drag); only
  they change identity on a selection.
  The type references the toggle hides are carried between drawn symbols in a list of their own
  (V101, `hiddenEdges`), made after placement so they move nothing; only the selected symbol's
  reach React Flow, as its own edges (never React Flow's `hidden: true`: it still checks those
  every frame). Since V119 those lines go around the cards between (`routes.ts`), from the layout as
  it stands. Focus lays out type references whatever the toggle (`layoutView` in
  `diff/review.ts`); the panel's "not on the canvas" is `onCanvas`: drawn, or in the pick's own
  summary.
- A graph node (V90, V119, `SymbolNode`) is a neutral card of two lines: its name and, at the line's
  end, one sign for its findings (`SeveritySign`, `findingCount`) and how it changed in a word of its
  colour (`ChangeWord`, `kindMark`); its signature under it. Never a tinted ground or a coloured
  name; `--tone` stays for the map's blocks and the words. Its width is estimated from its characters
  (`nodeWidth`): change a font size or a padding there with its number. No blur, shadow or transition
  on a node or an edge. A changed symbol's name is the strongest text on the canvas
  (V106, decision 981): no text of a summary or an unchanged card is larger or bolder
  (`e2e/context.spec.ts`).
- Anything `<ReactFlow>` hands to every node (`onNodeClick`, the minimap's `nodeClassName`) keeps
  its identity across renders (`useCallback`, module-level): a new function re-renders every node.
- Import only **types** from `@symbiote/core`; anything else must work in a browser. The one
  runtime import is Hive's words, `@symbiote/core/hive-words` (decision 1147): a file that imports
  nothing, aliased to its source in `vite.config.ts`.
- Graphs from older Symbiote versions must still open: treat new graph fields as optional.

## Tests

- Unit: `test/flow.test.ts`, `layouts.test.ts`, `review.test.ts`, `detail.test.ts`,
  `comments.test.ts`, `file-diff.test.ts`, `commits.test.ts` (vitest from the repo root). `test/`
  stays one folder; a test imports its module from `../src/<folder>/`. The stylesheet's guards:
  `tokens.test.ts` (contrast, radii, sizes, fonts) and `styles.test.ts` (every part in
  `styles.css`'s list). `apostrophes.test.ts` reads every word the viewer says: "’", never "'" (V119).
- What holds the look in a browser (V119): `page-frame.spec.ts` (each page's toolbar, panes, insets
  and scrollers, and a floating window's corners, wide and narrow), `legible.spec.ts` (each word
  against the pixels behind it, over the worst picture), `targets.spec.ts` (24 px, whole focus
  rings), `unfold.spec.ts` (what opens comes from its button). A new page or panel goes into them.
- E2E: `e2e/*.spec.ts` (Playwright, after `pnpm build`). `e2e/symbiote.ts` turns a fixture's
  base/head into a repo and serves `symbiote view` (`serveFixture`, which opens `/diff/<pair>/`: its
  Files page; a spec of the graph opens `?view=graph`), a fake forge pull request
  (`servePullRequest`), five commits for History (`serveCommits`), or workspaces with a fake agent
  (`serveWorkspaces`). `serveCheckedBranch` serves a branch with its check done, from
  `e2e/to-check-data.ts` (V120). Every spec checks there were no page errors. The page key reaches
  the servers as Playwright's `extraHTTPHeaders`, which a request sent as the page goes (`pagehide`,
  `keepalive`) does not carry: a spec that reloads or navigates right after a save calls
  `keepPageKey(page)` (`e2e/page-key.ts`), so the page holds the key in storage as Symbiote's pages
  do.
- Count minimap nodes, not DOM nodes: off-screen nodes are not in the DOM. The small map is off until
  the person ticks it (V119): the spec sets `symbiote.viewer.small-map` to `shown`.
- An animation tied to the scroll (`animation-timeline`) is never over: a spec that waits for the
  page's animations waits for good. A sticky head says it is stuck itself
  (`@container scroll-state(stuck: top)`, `.panel-head`; V119).
- For layout or performance work, measure on real graphs with the `viewer-check` skill.
