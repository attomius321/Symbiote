# V118 — The review graph says what a change is for

[Index](../PLAN.md) · [Journal](../journal/v118-review-graph-plain.md)

**Status:** merged into `main` on 2026-12-01; built (2026-12-01), on branch `feature/review-graph-plain` (the workspace's, from
`main` at 8cf050a). Plan approved by the person on 2026-12-01, with the first option of each open
choice.

**Problem** (the person's question that started the spike: "who are users? what are these
terms?"). Step 1 of [the human-review-graph spike](../../spikes/human-review-graph/README.md)
("Recommendation" and "Ranked changes" 1–4), and the detail panel's order. Measured on `main`
(8cf050a) with the built viewer's own `layoutFlow`, `foldFindings` and `riskiest`, laid out as the
Graph page opens (`packages/viewer/coverage/rgp-measure/measure.mjs`, ignored by git). The 26
merges are the earlier spike's (`spikes/graph-usability/`), their graphs made again from their
commits; "cards" are those in the first view's layout, not only the ones on screen.

| | small fix (4dd6caef) | feature (84dbc159) | large change (c7b4b553) | 26 merges |
|---|---|---|---|---|
| Symbol cards in the first view | 28 | 53 | 29 (opens on its warning) | 1,557 |
| Untraced or package cards | 12 | 6 | 0 | 216 (14 %), on 12 merges |
| "top level" cards | 2 | 4 | 2 | 70, on 13 merges |
| Changed test symbols, each a card | 9 in 1 file | 4 in 2 files | 31 in 3 files | 575 in 92 test files of two or more |
| A card counts a finding the Findings tab does not list | tab 0, cards 1 | tab 0, cards 3 | tab 7, cards 10 | **18 of 26** |
| Legend entries | 8 | 10 | 10 | 8–11 |
| What the branch is for, said | no | no | no | never |

What causes it:
- The words name the tool's machinery: "12 users" (callers), "92 uses" (the other direction),
  "Context", "Focus", "many neighbours, grouped", "dynamic calls", "top level" (the spike's
  glossary).
- `layoutFlow` draws untraced calls (`unknown`) and package exports (`external`) as cards, and a
  test file's changed symbols one card each.
- `countFindings` in `graph/flow.ts` counts every finding; the tab, the head and the map leave out
  the settled signature changes V100 folds (decision 969).
- The panel (decision 841) puts the code last: under the findings, the neighbours, the signature
  and the members. A changed symbol's code is 6 lines at the median, 51 at the 90th percentile;
  639 of 7,120 are over 60 lines, 151 over 300.

**Goal**: on the Graph page, a summary card says what the branch does, what it touches and what to
check first; the glossary's words; only the change's own code drawn; one findings count that
matches the tab; the picked symbol's code first in its panel. The canvas is laid out as today
otherwise. No graph JSON change; core's analysis untouched.

## The summary card (1247)

- A card above the canvas, in the canvas column (`diff/SummaryCard.tsx`, its words in a pure
  `diff/summary.ts`, unit-tested). It folds to one line, "What this branch does: <title>", the
  choice kept in the browser (`ui/stored.ts`). Open, at most about 150 px tall.
- **What this branch does**, from the first that exists:
  1. a workspace's brief: its title and the first sentences of its first section, three lines at
     most, **Show the brief** for the whole of it in place. The brief is read as the review page
     reads it (`useFromWorkspace` in `DiffProgress.tsx`, decisions 846–847), moved to a hook of
     its own;
  2. under `symbiote pr`, the pull request's title and description: forge's `ChangeRequest` gains
     an optional `description` (GitHub's `body`, GitLab's `description`);
  3. otherwise the commits' subjects, from a relative `./api/about` (`git log base..head`, 20 at
     most).
  A graph opened from a file has none: the card shows its other two parts.
- **What it touches**, `touches(graph)`: the changed symbols by kind in words, their projects, the
  tests apart; how many unchanged places call or use them, and the unchanged code it is entered
  from (named, the most linked first, four and "N more"). Packages and untraced calls are not
  counted.
- **Check first**: the worst finding the tab lists, its symbol and its message as core writes it
  (plain sentences are step 2); a click picks it, as the tab does. Without an error or a warning,
  one line: "No errors or warnings." and the notes and settled changes counted.

## The glossary's words (1248)

| Where | Today | V118 |
|---|---|---|
| Group card (`SummaryNode.tsx`) | "12 users in 3 files"; "92 uses in 5 files or packages across 2 projects"; show / hide | "12 callers · 3 files" when all are calls, else "12 places use it"; "It calls 92" / "It calls or uses 92"; "· 2 projects"; **Show all 12** / **Hide** |
| Panel groups (`detail.ts`) | Still used by, Used by, Used before by, Uses, No longer uses | Still calls it, What calls it (a type: What uses it), No longer calls it, What it calls or uses, No longer calls |
| Panel rows (`DetailPanel.tsx`) | `file:line · reference`, `· type-reference`, `· new`; "not on the canvas"; "Press f to see the one not on the canvas" | `file:line · reads`, `· uses the type`, creates, extends, implements, overrides; `· added here`; "not drawn"; "1 is not drawn: press f" |
| Cards (`SymbolNode.tsx`, `ProjectNode.tsx`) | `+ − ~` and an icon; "unchanged"; FUNCTION; "context only" | the word added, removed, edited, moved; "not changed"; function (lower case); "no changes here" |
| Panel pill | Modified, Unchanged | Edited, Not changed |
| Toggles (`CanvasCard.tsx`) | Focus, Context, Type references | Only its links, Unchanged code, Type uses |
| Legend | 8–11 entries | "added in this branch", "removed in this branch", and "crosses projects" with frames: 2–3 |
| A count's tip | "1 info" | "1 note" |

## Only the change's own code (1249, 1250)

- **1249**: `layoutFlow` never draws an `unknown` (untraced call) or `external` (package export)
  node, whatever Context says (D2c's proposed decision 1). The graph JSON keeps them. The panel says
  them in two quiet lines (D2c's proposed decision 2): "Now calls `fs.rmSync` · No longer calls
  `takeUntil`", from links into packages this branch added or removed; "3 calls Symbiote cannot
  trace", their names in its tip.
- **1250**: a test file (`fileKind` in `diff/file-order.ts`) with two or more changed symbols is
  one card, `tests:<file>`, "tests in card-moves.spec.ts", folded as V105 folds a stylesheet
  (decisions 979–980): its counts, its links merged onto it, opened like a group, one row of the
  change list, one item of the progress and of `j`/`k`, one mark for all its symbols. Its
  unchanged top-level code joins the card. Any other file's top-level code reads "tests in X" (a
  test file) or "X, top level" on the canvas; the change list keeps "top level" under its file.

## One findings count (1251)

A symbol's card, a stylesheet's and a test file's count only what the Findings tab lists; a
settled signature change is counted in the tab's fold only, and the panel still shows it as a note.
The tab, the head, the cards, the map and the Files page's rows then agree.

## Code first in the panel (1252, supersedes 841)

1. The head, and when the symbol has listed findings one line more: "⚠ 1 warning ↓", which goes to
   them.
2. Its code. With no code shown (a class, a namespace, a graph without sources), the signature and
   the changed members take its place, and "Source is available…" is one muted line under them.
3. Findings: about it, then those that only mention it.
4. Comments and Mark reviewed.
5. What calls it, what it calls or uses; the package and untraced lines.
6. Signature, when the code is shown.
7. Changed members, when the code is shown.

Why: the code is the change, which is what the person reads first. The findings are what that
code is checked against. The comment box anchors on a code row, so it stays a short scroll from
it, and the two acts a verdict needs come before the lists one navigates with. The links are where
to go next. The code's first lines already show a signature's change; its word diff stays for a
long or folded one.

A long diff does not put the findings out of reach: the head's line goes to them in one click,
and the code draws 80 rows before **Show all N lines** (was 300), whole for about 93 % of
changed symbols.

## Verification

1. **Tests first**: `test/summary.test.ts` (the sources' order, the brief's excerpt, touches,
   check first); `flow.test.ts` (no untraced or package card, the test card, counts without
   settled findings); `detail.test.ts` (groups and verbs); `review.test.ts` (a test card is one
   item). e2e: the panel's order (the code right after the head, the findings before the links);
   the summary card (a brief, commit subjects, Check first's click); a card's count equal to the
   tab's on a fixture with a settled finding. Existing assertions change only where the words do.
2. **Layout**: the layout goldens change where packages and untraced calls were drawn; each diff
   read before `-u`. `scripts/viewer/layout-compare.mjs` and `viewer-check` on Bitwarden: first
   paint and select time no worse.
3. **Measures before and after** on the three merges and the 26, with the same script: untraced
   and package cards (216 → 0), top-level and test cards, merges whose cards and tab disagree
   (18 → 0), legend entries (8–11 → 3 at most).
4. `pnpm check`, `pnpm build`, `pnpm test:e2e`; `symbiote-style` for the summary card and the
   words on cards; screenshots at 1x, 2560 × 1440, both themes, of the three merges, every page the
   change touches audited (Graph, the panel, Files rows, the map).

**Risks**

| Risk | Mitigation |
|---|---|
| The summary card takes canvas height | Folds to one line, kept; at most ~150 px open |
| Folding tests changes the change list on 22 of 29 changes with code (575 symbols into 92 rows) | V105's rules, one mark per file, the rows' caret shows the symbols |
| A package call a reviewer wants to see is gone | Added and removed ones are named in the panel |
| `./api/about` and the forge's `description` | Small reads, absent fields left absent; a graph from a file shows the card without them |

## Milestones

| # | Milestone | Output |
|---|---|---|
| V118 | Summary card, the glossary's words, own code only, one findings count, code first in the panel | this plan |

**Decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1247 | Where does the Graph page say what a change is for? | **A summary card above the canvas: what this branch does (a workspace's brief, else a pull request's description, else the commits' subjects), what it touches (counted from the graph), what to check first (the worst listed finding, or the notes in one line); folded to a line on demand, the choice kept in the browser** | The spike: readers named the purpose 0 of 9 times on today's screens, 9 of 9 with D's summary |
| 1248 | Which words? | **The spike's glossary for group cards, panel groups and rows, cards, toggles and the legend: a verb in each direction, "users" and "uses" gone, "note" for an info; the legend at most 3 entries** | The person's "who are users?"; labels on the thing, not in a legend (Tufte; Wickens & Carswell) |
| 1249 | Are untraced calls and package exports drawn? | **Never on the canvas; in the panel, the package calls added or removed by the branch and the count of untraced calls** | D2c's proposed decisions 1–2; 216 of 1,557 cards on the 26 merges, 12 of the small fix's 28 |
| 1250 | A test file's changed symbols | **A test file with two or more changed symbols is one card with its top-level code, folded as V105's stylesheet (979–980); other top-level code reads "tests in X" or "X, top level"** | 575 test symbols in 92 files on the 26 merges; the small fix's 9 of 13 |
| 1251 | What does a card's findings count count? | **What the Findings tab lists: a settled signature change only in the tab's fold** (amends 835's count) | 18 of 26 merges disagreed |
| 1252 | The detail panel's order (supersedes 841) | **Head (with a line to its findings), its code (or signature and members when none is shown), findings, comments and Mark reviewed, links, signature, members; 80 rows before Show all** | The person: the code first; findings within one click whatever the code's length |
| 1339 | Which test files does the band count (fix/pull-request-trial)? | **Those that git lists as changed, where they are code; not those with a changed symbol** (refines 1247) | A `test(…)` is no symbol. On the spike's three merges the band said 1, 2 and 3 files of 2, 4 and 5, and a change to tests alone read "It changes no code Symbiote reads." |

**Not in V118 (later)**: the walk and its trail, plain templates for what changed, findings as
plain sentences in core's messages, doc comments on cards, the stories list (the spike's steps 2
and 3).

## As built (V118)

- **The summary card is a band at the canvas card's top**, as the legend is at its foot, not a card
  of its own beside it: the canvas keeps its one card. Its parts sit side by side, one column
  below 720 px of card (a container query).
- **Check first is core's message as it is**, its symbol named by it; the plain sentences are step
  2's. A brief's excerpt is its first section's first paragraph, two sentences, stopping at a list
  after them (a list's number run into a line ends no sentence); Markdown is drawn inline.
- **The commits' subjects come from `ChangeFiles.subjects`** (core's `commitsBetween` and
  `commitDetails`, merges left out, 20 at most), served with the pull request by one relative
  `./api/about`. The brief is read in the viewer from the workspaces list, as the head reads the
  workspace's name; a pull request's description from the forge (`ChangeRequest.description`, new
  and optional).
- **The first fit is made again when the canvas resizes before the person moved it** (not
  planned): the brief arrived after the first layout, the card grew, and on the feature the lower
  frame was cut off. `Canvas.tsx` remembers the size and the view the first fit was made for; a
  drag or a wheel (`onMove` with an event), another pick, Focus or project ends it.
- **A test file's card is V105's card with a kind** (`CardKind`: `stylesheet` or `tests`; `cardId`
  gives `tests:<file>` to a test file that is no stylesheet). Its head says "tests", its line
  "9 test symbols · 9 added · Show all 9"; the change list's row "9 test symbols". The progress
  line's tip counts stylesheets and test files apart.
- **The panel's group titles take the symbol's kind**: "calls" for a function, method or
  constructor, "uses" for anything else ("What uses it", "Still uses it"); "No longer calls or
  uses" for what it no longer reaches (the glossary's "No longer calls" left out type uses).
- **The change list keeps its glyphs** (`+ − ~`), their word as their name and tip: a row has no
  room for words. Cards and the stylesheet card say the word.
- **The comment box's anchor line breaks** a long path: "Add comment" was pushed out of the
  panel's right edge (on `main` too, seen in the screenshots).

**Results.** Measured with the same script before (`main` 8cf050a's viewer sources) and after
(`packages/viewer/coverage/rgp-measure/measure2.mjs`), the first view as the page opens:

| | small fix | feature | large change | 26 merges |
|---|---|---|---|---|
| Cards in the first view (symbols, groups, card files) | 29 → 9 | 57 → 47 | 31 → 30 | 1,703 → 1,452 |
| Untraced or package cards | 12 → 0 | 6 → 0 | 0 → 0 | 216 → 0 (on 12 merges → 0) |
| "top level" cards | 2 → 1 ("tests in transitions.test.ts") | 4 → 3 | 2 → 2 | 70 → 43 |
| Changed test symbols drawn one card each | 9 → 0 (1 card) | 4 → 1 (1 card) | 2 → 0 (1 card) | 114 → 13 (22 cards) |
| Cards whose count differs from the tab's | 1 → 0 | 3 → 0 | 1 → 0 | 92 on 10 merges → 0 (18 merges hold a settled change a card counted) |
| Legend entries | 8 → 2 | 10 → 3 | 10 → 3 | 8–11 → 2–3 |
| What the branch is for, said | no → its brief | no → its brief | no → its brief | never → on every review |

- The change list: the small fix's 13 items are 5, the feature's 22 are 20, the large change's
  96 are 68 (its 31 test symbols in 3 files, each two or more: 3 items; its CSS rules one item
  already, V105).
- Bitwarden 737ee3f with the Angular plugin, 3 rounds each, alternated against `main`'s build:
  first paint 208–228 ms against 209–227, select 81–85 ms both, mark reviewed 33–35 both, pan
  62–63 fps both; 371 page elements against 389.
- `pnpm check` (4,500 tests) and `pnpm build` pass; `pnpm test:e2e` 585 of 586, the one left
  (`nucleus.spec.ts:390`) passing 3 of 3 alone.
- Screenshots, 2560 × 1440 at 1x, both themes, in `docs/images/v118-review-graph-plain/`.
