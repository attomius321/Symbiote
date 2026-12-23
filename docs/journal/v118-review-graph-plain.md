# Journal: V118 — The review graph says what a change is for

[Index](../JOURNAL.md) · [Plan](../plan/v118-review-graph-plain.md)

## V118 spike — today's first view, counts and legend on 3 + 26 merges (2026-12-01, branch `feature/review-graph-plain`)

The Graph page's first view was laid out as `main` (8cf050a) opens it, with the viewer's own
`layoutFlow`, `foldFindings` and `riskiest` run in Node over graph JSON
(`packages/viewer/coverage/rgp-measure/`, a resolve hook mapping `.js` imports to the sources). The
graphs: the human-review-graph spike's three merges, and the graph-usability spike's 30 merges
(26 with code) made again from their commits with `main`'s CLI.

**Learned**:
- **The layout reproduces the spike's DOM counts**: the small fix draws 28 symbol cards, 12 of
  them untraced calls and 2 top-level code; the feature 53, with 4 package exports, 2 untraced and
  4 top level. On the 26 merges, 216 of 1,557 cards (14 %) are untraced calls or packages, on 12
  merges.
- **The count disagrees on 18 of 26 merges**: every merge with a settled signature change. The
  map and the head already leave them out; only `countFindings` counts them.
- **Tests are a large share of a change**: 575 changed symbols in 92 test files of two or more,
  on 22 of 29 changes with code.
- **A long code diff is common enough to matter**: 639 of 7,120 symbol sides are over 60 lines
  (the 90th percentile is 51), 151 over 300, today's cut.

## V118 — the summary card, the glossary's words, own code only, one count, code first (2026-12-01, branch `feature/review-graph-plain`)

Step 1 of the human-review-graph spike and the panel's order, decisions 1247–1252, in six
commits: one findings count; only the repository's code drawn and test files as cards; the words;
the panel's code first; the summary card and `./api/about`; the first fit made again on a resize.

**Learned**:
- **The cards' count and the tab disagreed on more merges than the head showed.** 18 of the 26
  merges hold a settled signature change; on 10 of them a first-view card counted it (92 cards).
  `countFindings` was the one count V100 had not reached: the map's and the head's already left
  settled changes out.
- **A test file's card is V105's card with a kind.** V105 folds all of a file's symbols in view,
  changed or not, so the card also takes in the file's unchanged top-level code (where `test(…)`
  calls the helpers), and those links become links inside the card, gone from the canvas. The
  small fix's first view went from 29 cards to 9.
- **The first fit lands before the card's words.** The brief comes from the workspaces list and the
  commits from `./api/about`, both after the first layout; the card grew and the feature's lower
  frame was cut off under it. The canvas now fits its first view again when its size changes
  before the person touched it. A panel resized before any pan refits too, as it should.
- **A brief's first paragraph is not always prose.** The large change's brief continues its first
  sentence with "1. Thread tab:"; the excerpt stops at a list after the first sentences, and a list
  number run into a line ends no sentence.
- **A spec routing `/api/workspaces` must answer `/api/events` 404, not abort it** (`noStream`):
  aborted, the page waited on the stream and never read the routed list; the first screenshots
  said "from its commits".
- **The comment box's anchor line pushed "Add comment" out of the panel** on a long path, on
  `main` too; it breaks now.

**Verification**: tests first, red for the right reason (the missing exports, the settled count,
the old titles):
- unit: `summary.test.ts` (11: the sources, the excerpt, touches on the feature, check first on
  the three merges), `flow.test.ts` (no untraced or package card in any view, the test card, the
  top-level names, the group card's words, counts without settled changes), `detail.test.ts`
  (titles by kind, verbs, `outsideCode`), `review-progress.test.ts` (19 symbols, 5 in one test
  file: 15 items), `server.test.ts` (`/api/about`), `forges.test.ts` (descriptions). The layout
  golden changed only where intended: the settled counts (16 lines), `calls` on group cards (3).
- e2e: `panel-order.spec.ts` (3: the blocks' order with code and without, the head's line
  reaching a finding out of view in a 400 px window), `summary-card.spec.ts` (4: commits, a
  brief, a pull request and Check first's click, the fold kept), `findings.spec.ts` (the cards'
  counts add up to the tab's on two fixtures); 12 specs' strings changed where the words did.
- `pnpm check` (4,500 tests) and `pnpm build` pass. `pnpm test:e2e` 585 of 586; the one left,
  `nucleus.spec.ts:390`, passes 3 of 3 alone. Earlier full runs on this branch failed only timing
  specs that pass alone: `title-bar.spec.ts:171`, `hive-pages.spec.ts:460` (2 of 3 alone, the Hive
  question's animation, untouched here).
- Measures before and after on the spike's three merges and the 26: the plan's Results. Bitwarden
  737ee3f, 3 rounds alternated with `main`'s build: first paint, select, mark and pan unchanged.
- Screenshots at 2560 × 1440, both themes, of the three merges served as branch reviews by a
  scratch `symbiote view` of this build (their briefs from the spike's `briefs.json`): the first
  view, the main symbol picked, the large change whole, the small fix's Files page, the feature's
  card folded. Looked at in both themes.

Not verified: a person's first read of the words (the spike's five-minute check); the walk and
plain sentences (step 2); a real pull request's description on GitHub or GitLab (the fakes'
only).

Merged into main (2026-12-01).
