# Spike: a review graph a person can follow — its words and how it reads

**Question.** A person opens a review's Graph page and asks "who are users? what are these
terms?". What should the graph say, and how should it be drawn, so that a person sees what a
change does at a glance and can follow it from one symbol to the next?

**Branch** `spike/human-review-graph` from `main` at c7b4b55 · 2026-11-19 · no product code
changed. Screens at 1x, 2560 × 1440 (a 27" 1440p screen at 100 %), dark and light, in
[`shots/`](shots/). Today's screens come from a real `symbiote view` of `main`'s build. The
directions are drawn from the same changes' real graph JSON ([`data/`](data/)) by
[`screens/`](screens/), laid over that same page: the sidebar, head and fonts are the app's own.
To compare them side by side, one change at a time, open the
[review page](https://claude.ai/artifact/AoXmyVcHu4txqqhoNyP8dz) (private to you).

## The answer

**The words name the tool's machinery, not what the code does.** Today's Graph page uses about
30 words a reviewer has to learn. "12 users" means 12 functions that call this one. "92 uses",
one letter away, means the opposite direction. "Context", "Focus", "many neighbours, grouped",
"dynamic calls", "top level", `signature-changed`, and "untouched" beside "not updated" for one
idea all have to be decoded. The [glossary](#glossary-todays-words-and-the-proposed-ones)
replaces each one. Links get a verb in their direction: "What calls it", "What it calls or
uses", "uses the type". "Users" disappears. A finding is a sentence, with the reassurance first.

**Half of what the first view draws is not the change.** On the small fix, 12 of the first view's
28 cards are "UNKNOWN… dynamic call" (Playwright calls the type checker cannot trace). 2 more are
"MODULE top level". 9 of its 13 changed symbols are one e2e test file. The four lines that fix
the bug sit in a corner. Every direction draws only the repository's own code, as D2c's proposed
decision 1 says. Each test file folds into one row.

**The page never says what the change is for, and its lines cross.** On today's screens no
reader said what any of the three changes was for: 0 of 9 answers. Today's pick screens have 30 to 71 line crossings each.

**Four ways the graph could read**, each rendered on the same three recent merges:
- **A, Flow.** Three lanes: what calls the change, the change, what it calls.
- **B, Sentences.** Today's layout; each changed symbol says what changed and who it affects.
- **C, Paths.** The change as rows, riskiest first, in the order the code is called.
- **D, Walk.** A summary card says what the branch does (from its brief), what it touches and
  what to check first. Below it, the change as stories, and one symbol at a time: what calls it
  on the left, what it calls on the right, each card in the code's own words (its doc comment).
  A trail records the path walked. Only lines that touch the middle symbol are drawn, so none
  cross.

| | Today | A | B | C | D |
|---|---|---|---|---|---|
| Line crossings (small / feature / large) | 30 / 30 / 71 | 7 / 96 / 35 | 1 / 47 / 30 | 0 / 0 / 0 | 0 / 0 / 0 |
| Smallest name on screen | 7 px | 13 px | 11 px | 14 px | 14 px |
| Readers' answers right | 46 of 54 | 54 of 54 | 53 of 54 | 52 of 54 | 51, then 54 of 54 |
| Purpose named, all three changes | 0 of 9 | 0 of 9 | 2 of 9 | 3 of 9 | 9 of 9, twice |
| Ease (1–5) | 2.7 | 3.0 | 3.0 | 3.0 | 4.0, then 3.3 |

**D is the recommendation.** It is the only option that answers what the change is for, has no
crossing lines, and reads at full size on every change. Its readers named the purpose of every
change, in both rounds. A, which looked best as a graph, makes crossings worse: 96 on the
feature against today's 30. C has no crossings either, but repeats shared functions on several
rows. D keeps C's stories as its index and drops the rows.

**Recommendation** ([details](#recommendation)), in order:
1. The summary card, the glossary's words, only the change's own code, one findings count (one
   milestone, S–M).
2. The one-symbol walk with its trail, and findings in plain sentences (M–L).
3. Each symbol's doc comment on its card, and the stories list (M).

**Language-model readers decode jargon a person does not.** They read "users" right 3 times out
of 3, so they cannot rank the words. Your own read can: [the five-minute check](#your-five-minute-check).

## Words used here

| Word | Meaning |
|---|---|
| the small fix | `fix/card-moves-hidden-frame`, merged as 4dd6caef: 13 changed symbols, 9 of them in one e2e test |
| the feature | `feature/history-hive-cost`, merged as 84dbc159: 22 changed symbols, a Hive workspace's cost in History |
| the large change | `feature/hive-reviewer-words` (V114), merged as c7b4b553: 102 changed symbols (31 in tests, 8 CSS rules), 6 warnings |
| today's screen | The Graph page as `main` draws it, the change's main symbol picked from the change list, its panel open |
| A, B, C, D | The four directions ([below](#four-directions-rendered)) |
| story | In C and D: a changed function no other changed function calls, with the code it is entered from and the changed code it calls in turn |
| trail | In D: the symbols walked so far, from a story's entry to the symbol in the middle |
| reader | A fresh agent (Sonnet) given only one condition's three dark screens: no repository, no glossary |
| crossing | A point where two drawn lines cross inside the canvas, more than 12 px from their ends; counted from the drawn paths ([`data/crossings.json`](data/crossings.json)) |
| link | An edge of the graph: a call, a `new`, a reference, a type reference, `extends`, `implements`, `overrides` |
| context | Unchanged code drawn because it links to a changed symbol |
| scale | How much a direction's drawing is shrunk to fit the canvas; names are 14 px at scale 1 |

## Today's screen, measured

What today's first view draws on the three changes ([`data/today-counts.json`](data/today-counts.json),
`screens/count-words.mjs`; only what is in view is in the page):

| Change | Cards drawn | Changed | Not code | Group cards | First zoom, names at |
|---|---|---|---|---|---|
| small fix | 28 | 13 (9 in a test) | 12 untraced calls, 2 top level | "17 uses in 3 files or packages" | 1.14, 14 px |
| feature | 53 | 22 | 4 package exports, 2 untraced, 4 top level; 25 "unchanged" badges | 4, e.g. "70 uses in 22 files or packages across 2 projects" | 0.58, 7 px |
| large change | 9 | 7 | none | "26 users in 13 files", "10 uses in 5 files or packages across 2 projects" | 1.25 (opens on the warning, V109), 15 px |

| Change | First view | The main symbol picked |
|---|---|---|
| small fix | ![](shots/today-small-first-dark.png) [light](shots/today-small-first-light.png) | ![](shots/today-small-pick-dark.png) [light](shots/today-small-pick-light.png) |
| feature | ![](shots/today-feature-first-dark.png) [light](shots/today-feature-first-light.png) | ![](shots/today-feature-pick-dark.png) [light](shots/today-feature-pick-light.png) |
| large change | ![](shots/today-large-first-dark.png) [light](shots/today-large-first-light.png) | (the first view is the pick) ![](shots/today-large-pick-dark.png) [light](shots/today-large-pick-light.png) |

Three more things the screens show:
- **The counts disagree on the small fix.** The Findings tab says 0, while `moves` carries a "1"
  in the note's colour. V100 folds a settled signature change out of the tab (decision 969), but
  its card still counts it.
- **The panel shows another symbol's finding.** Picking `hiveCostOf` shows "WorkspaceFile changed
  its signature compatibly…", because `hiveCostOf` is in that finding's `related`. The panel does
  not say why a finding about `WorkspaceFile` appears on `hiveCostOf`.
- **Edges hide the summary card.** On the large change, "26 users in 13 files" sits under a
  bundle of dotted type-reference lines.

## Glossary: today's words and the proposed ones

"Reads" is what a reviewer new to Symbiote is likely to take the word to mean. It comes from the
person's own question, the readers' answers
([`data/reader-test/`](data/reader-test/)) and the plain-language sources
([literature](research/literature.md#7-plain-language-for-ui-words)). "Means" was checked against the
code at `main` (c7b4b55); paths are under `packages/`.

| Today (where) | Reads | Means | Proposed | Why |
|---|---|---|---|---|
| "12 **users** in 3 files" (group card, `viewer/src/graph/SummaryNode.tsx:9`) | 12 people who use the feature | 12 unchanged symbols in the repository that call or reference this one, folded into one card | "12 **callers** · 3 files" when all are calls; "12 **places use it** · 3 files" otherwise | Code tools say callers (VS Code "Callers of", IntelliJ "Caller Hierarchy"); C4: "avoid single words like 'Uses'"; the person asked "who are users?" |
| "92 **uses** in 5 files or packages" (`SummaryNode.tsx:9,14`) | used 92 times | 92 symbols this one calls or references | "**It calls 92** · 5 files" | One letter from "users" and the opposite direction; 1 of 3 readers gave both directions |
| "files or packages", "across 2 projects" (`SummaryNode.tsx:12-15`) | a hedge | where those symbols are | "in 5 files" | Packages are no longer drawn (row "EXTERNAL") |
| "show" / "hide" on the card (`SummaryNode.tsx:25`) | — | open the card into its symbols | "Show all 12" | Says what appears |
| "Still used by" (panel, `viewer/src/diff/detail.ts:71`) | clear | symbols still using a removed one (an error) | "Still calls it" | A verb in its direction |
| "Used by" (`detail.ts:73`) | clear to a developer | incoming calls and references | "What calls it" (a function), "What uses it" (a type); in a column's heading with its name and an arrow toward it: "What calls `moves` →" | Calls and type uses kept apart in words (VS Code, Code Maps); 2 of 3 of D's first readers found "Calls `moves`" ambiguous |
| "Used before by" (`detail.ts:77`) | awkward | used it before this change only | "No longer calls it" | |
| "Uses" (`detail.ts:81`) | clear | outgoing links | "What it calls or uses"; in a heading "→ What `moves` calls or uses" | The same |
| "No longer uses" (`detail.ts:82`) | clear | outgoing links removed | "No longer calls" | |
| "+ − ~" marks; "added / removed / modified / moved" (legend, `viewer/src/diff/CanvasCard.tsx:61-71`; `viewer/src/graph/flow.ts:606`) | ~ is "about" | the kind of change | a word on the card: **added, removed, edited, moved**; no legend entry | Label on the node, not in a legend (Tufte; Wickens & Carswell); no study found shows "~" read as "modified" |
| "unchanged" (legend `CanvasCard.tsx:74`; card `viewer/src/graph/SymbolNode.tsx:31`) | why is it here? | context: not changed, linked to a change | "not changed" with the reason, in a lane head ("Calls or uses the change · Not changed in this branch") | CodeSee: say why context is drawn |
| "added call" / "removed call" (`CanvasCard.tsx:75-76`) | a call | any link the change added or removed, references and type uses too | "added in this branch" / "removed in this branch" | All 3 readers took both as calls only |
| "call between projects" (`CanvasCard.tsx:77`) | clear | a link that leaves a project's frame | "crosses projects" | Minor |
| "many neighbours, grouped" (`CanvasCard.tsx:78`) | neighbours? | the group card | no legend entry: the card says "12 more callers" | Labels in place |
| "a stylesheet's rules, as one card" (`CanvasCard.tsx:80`) | clear | V105's card | "CSS rules of one file" | Shorter |
| "project (app or library)" (`CanvasCard.tsx:82`) | clear | a frame | no legend entry: the frame says "app" or "library" | |
| "dynamic calls" box, "UNKNOWN … dynamic call" (`flow.ts:1583,1624`) | `eval`? | calls the type checker could not resolve (`any`, untyped JavaScript) | **not drawn**; in the panel "3 calls Symbiote cannot trace" | 12 of the small fix's 28 first-view cards |
| "EXTERNAL", "package export", "package node:fs" (`flow.ts:1585,1625`) | clear | a dependency's export | **not drawn**; in the panel "Now calls fs.writeFileSync" when the change adds or drops it | D2c's proposed decisions 1–2 |
| "MODULE · top level · code outside declarations" (`flow.ts:1610,1626`) | ? | a file's top-level statements | "tests in transitions.test.ts" (a test file), else "card-moves.spec.ts, top level" | Names the place |
| FUNCTION, VARIABLE, INTERFACE in capitals (`SymbolNode.tsx:25`) | clear, loud | the node's kind | lower case, the code's own word: function, const, let, type, interface | Quieter than the name; C4 asks for the kind on every element |
| "Focus" (toggle, `CanvasCard.tsx:183`) | a focus mode | only the picked symbol and its neighbours | "**Only its links**" | 3 of 3 readers: "probably … unclear exactly" |
| "Context" (toggle, `CanvasCard.tsx:188`) | context of what? | show unchanged neighbours and packages | "**Unchanged code**" | |
| "Type references" (toggle, `CanvasCard.tsx:204`) | clear to a developer | links where a symbol only names another's type | "**Type uses**", and "uses the type" on its line | A verb |
| "· new" on a panel row ("top level call · new", `viewer/src/diff/DetailPanel.tsx:729`) | creates with `new` | the link was added by this change | "added here" | `new` is also an edge kind (a constructor call) and a since badge |
| "reference", "type-reference" on panel rows (`DetailPanel.tsx:727-728`) | jargon | the link's kind | verbs: calls, creates, reads, uses the type, extends, implements, overrides | |
| "Press f to see the one not on the canvas" (`DetailPanel.tsx:326`) | canvas? | it is not drawn now | "1 is not drawn: press f" | Minor |
| `signature-changed`, `removed-still-referenced`, `orphan-added`, `exported-api-changed` (`viewer/src/diff/Sidebar.tsx:650,687`) | machine ids | the finding's rule | "Signature changed" (a type: "**Shape changed**"), "Removed, still used", "New, nothing uses it", "Public API changed" | NDepend and CodeScene show words and keep the id for filters |
| "21 of 31 **users not updated**" (`core/src/detectors.ts:212`) | people; broken | 21 symbols that use it were not edited in this change | "21 of the 31 places that use it were not edited here: EventIcon, EventRow… Check that they still fit." | Says what to do |
| "changed its signature compatibly; existing users keep working (28 users, 24 untouched · 14 test users, 12 not updated)" (`detectors.ts:191`) | "untouched" and "not updated": two states? | a compatible change | "**No caller needs a change** (28 places)", first and never cut | 1 reader read the two words as two states; 2 of 3 read a cut "Nothing that uses it has to change…" as the opposite |
| "1 note" (head, `viewer/src/diff/review.ts:115`), "info", "Findings 0" | three names; the counts disagree | infos | one word, "note", everywhere; the card's count agrees with the tab | |
| "context only" (frame, `viewer/src/graph/ProjectNode.tsx:33`) | ? | a project with no changed symbol | "no changes here" | |

The words kept: "Show its lines", "Open in VS Code", "Its code, added", "Signature", the change
list, the progress line. They say what they do.

## Four directions, rendered

Every screen has the same change's main symbol picked: `moves`, `hiveCostOf`, `ActivityEvent`.
The large change opens on its warning, as V109 does. Every direction shares the glossary's
words, the panel in those words, and the change's own code only. They differ in how the canvas
reads. A, B and C were the first round. D was drawn after you asked how to solve what they left:
the lines, the developer's phrasing and the missing purpose.

### A — Flow: callers, the change, what it calls

Three lanes with heads: "Calls or uses the change · Not changed in this branch", "Changed in this
branch", and "The change calls or uses · Not changed in this branch". Inside the middle lane the
changed symbols keep dagre's left-to-right order. Context sits in its lane in the order of what
it links to. The rest folds into "44 more call or use it · in 24 files · Show all". Around one
symbol (the large change), the middle lane holds only that symbol's own links: what changed and
uses it, the symbol, and what it uses.

| Change | Today | A |
|---|---|---|
| small fix | ![](shots/today-small-pick-dark.png) | ![](shots/a-small-dark.png) [light](shots/a-small-light.png) |
| feature | ![](shots/today-feature-pick-dark.png) | ![](shots/a-feature-dark.png) [light](shots/a-feature-light.png) |
| large change | ![](shots/today-large-pick-dark.png) | ![](shots/a-large-dark.png) [light](shots/a-large-light.png) |

- **Scale** 0.95, 0.95 and 1.14: names at 13–16 px on all three, in one screen.
- **Crossings** 7, 96 and 35, against today's 30, 30 and 71. The lanes make the feature's
  whole view worse: links from context to symbols deep in the middle lane cross everything in
  between.
- **Readers**: 54 of 54 on the questions; words 96 %. They lost points on whether a toggle was on.
  They still found crossing lines on the feature hard to trace (3 of 3).
- **Grounded in**: Reacher (LaToza & Myers 2011), which puts callers left and callees right,
  call order top to bottom. Developers with it were "over 5 times more successful" than with
  Eclipse. Also the Understand butterfly graph, dbt's lineage ("upstream models are to the
  left") and Datadog's service map.
- **Costs**: a layout change in `flow.ts`. The whole-change view still crosses lines where context
  links to symbols deep in the middle lane (the feature).

### B — Sentences: each change says what it did

Today's grammar, unchanged: files as boxes, symbols stacked in them, one layout of files. Each
changed card adds a sentence built from the graph data:
- what changed: its status, its delta and the signature's change word by word;
- who it affects: its links and its finding's data.

Unchanged code is a quiet card "not changed". The rest folds into "48 more call or use it · in 28
files, not changed".

| Change | Today | B |
|---|---|---|
| small fix | ![](shots/today-small-pick-dark.png) | ![](shots/b-small-dark.png) [light](shots/b-small-light.png) |
| feature | ![](shots/today-feature-pick-dark.png) | ![](shots/b-feature-dark.png) [light](shots/b-feature-light.png) |
| large change | ![](shots/today-large-pick-dark.png) | ![](shots/b-large-dark.png) [light](shots/b-large-light.png) |

- **Scale** 1.25, 0.80 and 0.93. On the feature, the sentences draw at 11 px.
- **Crossings** 1, 47 and 30.
- **Readers**: 53 of 54; words 100 %. 2 of 3 named the feature's purpose. They found the lines
  crossing and the arrow direction hard ("who depends on whom").
- **Grounded in**: the plain-language sources (GOV.UK, NN/g's heuristic 2) and CodeScene's
  findings as sentences. The rest is today's layout.
- **Costs**: card heights vary with the sentence, which is a layout change (`nodeWidth` and the
  heights). The sentences cost space on every card.

### C — Paths: the change as stories

A list in the canvas's place, riskiest first:
- **Rows.** A row starts at a changed symbol that no other changed symbol calls. On its left is
  the unchanged code that calls it ("called from workspaces"). The row then follows the changed
  symbols it calls, left to right in call order, at most 6 a column and 5 columns deep.
- **Types.** The types a row uses that changed are chips under it. A warned type gets a row of
  its own: the places that use it and were not edited, then the type.
- **Tests and stylesheets** are one row per file.
- **Open as a graph** goes to the canvas.

| Change | Today | C |
|---|---|---|
| small fix | ![](shots/today-small-pick-dark.png) | ![](shots/c-small-dark.png) [light](shots/c-small-light.png) |
| feature | ![](shots/today-feature-pick-dark.png) | ![](shots/c-feature-dark.png) [light](shots/c-feature-light.png) |
| large change | ![](shots/today-large-pick-dark.png) | ![](shots/c-large-dark.png) [light](shots/c-large-light.png) |

- **No crossings, no zoom.** 0 crossings on all three. Names are 14 px on every screen, and a
  row reads like a sentence.
- **Readers**: 52 of 54; words 88 %. 3 of 3 named the feature's purpose. 2 of 3 misread the
  ellipsis-cut "Nothing that uses it has to change…" on `finishedEntry`. They asked which way the
  arrows point.
- **Repeats.** `writerSpent` and `millionths` are on two rows of the feature. On the large change
  one row holds 40 symbols from `WorkspacePanel`, and `activityGroups` sits on two rows.
- **Grounded in**: sequence diagrams (one direction of time), Reacher's call-order rows, CodeRabbit's
  and Graphite's reading order, and Baum et al. 2017 on the order of reading a change.
- **Costs**: a new view and its path-finding. Repeats grow with shared helpers, and a big
  change's first row can fill the screen.

### D — Walk: what it is for, then one symbol at a time

D answers the first round's three problems: the crossing lines, the developer's phrasing and the
missing purpose. It has three parts, top to bottom.

**A summary card** at the top of the canvas:
- **What this branch does**, from the workspace's brief: its title and the first sentences of its
  first section. The review page already loads the brief (decisions 846–847). A pull request
  would give its description, a pair of commits their subjects.
- **What it touches**, from the graph: "It changes 11 functions, 6 types and 1 constant in
  `@symbiote/cli`, `@symbiote/core` and `@symbiote/viewer`, plus 4 test symbols in 2 files. 35
  unchanged places call or use them; it is entered from `workspaces`, `WorkspaceHistory`,
  `liveService`, `mergeTargets` and 5 more. The checks found nothing they must update."
- **Check first**: the worst finding that is not settled, as a sentence. If there is none, the
  notes in one line ("No warnings. 3 notes: changes that need nothing updated.").

**Stories**, on the left: C's rows, one line each. A story is where a part of the change is
entered and the changed code it calls ("From `workspaces` · `workspaceSummary` → `finishedEntry`,
`hiveCostOf` +2"), riskiest first, with the warned types first. The story drawn on the right
says "shown on the right →". Tests and stylesheets are one line at the end.

**The walk**, on the right: the symbol in the middle, "What calls `hiveCostOf` →" on its left
and "→ What `hiveCostOf` calls or uses" on its right. Each column is grouped: not edited here,
edited in this branch, tests. Each card has:
- the symbol's name, the verb of its link ("calls", "uses the type"), and whether it changed;
- the first sentence of the symbol's own doc comment, with milestone numbers left out.

The middle card says, in this order:
- what the symbol is, in its doc comment's words;
- what changed, in plain templates ("Same inputs and outputs, new code inside", "Its fields
  changed", "Its inputs or outputs changed; same code inside");
- who it affects;
- the signature's change word by word.

Above the walk a trail shows the path: `workspaces › workspaceSummary › hiveCostOf`. Clicking a
card moves it to the middle and lengthens the trail; **Back** (Alt+←) steps back. **Whole graph**
opens today's canvas.

| Change | Today | D |
|---|---|---|
| small fix | ![](shots/today-small-pick-dark.png) | ![](shots/d-small-dark.png) [light](shots/d-small-light.png) |
| feature | ![](shots/today-feature-pick-dark.png) | ![](shots/d-feature-dark.png) [light](shots/d-feature-light.png) |
| large change | ![](shots/today-large-pick-dark.png) | ![](shots/d-large-dark.png) [light](shots/d-large-light.png) |
| feature, one link followed (`hiveCostOf` → `millionths`) | | ![](shots/d-step-feature-dark.png) [light](shots/d-step-feature-light.png) |

- **No crossings, by construction.** Every line ends on the middle card. Two curves that share
  their end and leave a column at different heights never meet before it. Counted: 0, 0 and 0.
- **Names at 14 px or more, no zoom.** The middle card's name is 18 px.
- **The code's own words.** 67 of the 85 changed symbols (79 %) have a doc comment, and 409 of
  677 context symbols (60 %). The rest show their plain "what changed" or their kind and file.
  This repository asks for a doc comment on every exported function (CLAUDE.md). Another
  repository may have fewer.
- **Readers, round 1** (`shots/d-v1/`): 51 of 54; words 100 %; ease 4, 4, 4. All three named
  every change's purpose (9 of 9). All three answered "what outside the change could it affect"
  on the feature with the summary's count, not names. 2 of 3 found the headings "Calls `moves`"
  and "`moves` calls or uses" ambiguous. 2 of 3 did not see how the stories relate to the walk.
- **Round 2**, after three fixes (the entries named in the summary, the headings with arrows,
  "shown on the right →"): 54 of 54; words 100 %; purpose 9 of 9; ease 3, 4, 3. Two still found
  which column is the callers "not clear without careful reading", though all three explained both
  headings right.
- **Grounded in**:
  - VS Code's and IntelliJ's call hierarchies ("Callers of", "Calls from") and the Understand
    butterfly graph: one symbol between its callers and callees.
  - Datadog's and Kiali's pivot: click a neighbour to re-centre.
  - van Ham & Perer: "search, show context, expand on demand".
  - Ware et al. and Huang: crossings on the traced path cost most.
  - C4: every element says what it is.
  - Bederson & Boltman, and Ko et al.: a trail and animated moves keep a person oriented.
- **Costs**:
  - The summary card: the brief and commits are already on the review page; the counts come from
    the graph.
  - The walk: a new view of the picked symbol; the whole graph stays behind **Whole graph**.
  - Doc comments: core reads each symbol's leading comment, a new optional field and a graph
    format version.
  - What D does not show at once is the change as one picture. That is the trade: the summary
    and the stories are the overview, and the whole graph is one click away.

## The reader test

Eighteen fresh agents (Sonnet), three a condition, D twice (before and after its fixes). Each saw
only that condition's three dark screens: no repository, no glossary. For each screen, each
answered:
- what the change did;
- what outside the change it could affect;
- what to look at first.

Each then explained the condition's own 12–17 words and rated the ease. The key was written
before any answer was read ([`key.md`](data/reader-test/key.md)). The scores, with every lost
point, are in [`scores.md`](data/reader-test/scores.md).

| Condition | Questions (of 54) | Words right | Purpose named (of 9) | Ease (1–5) |
|---|---|---|---|---|
| today | 46 (85 %) | 91 % | 0 | 2.7 |
| A | 54 (100 %) | 96 % | 0 | 3.0 |
| B | 53 (98 %) | 100 % | 2 | 3.0 |
| C | 52 (96 %) | 88 % | 3 | 3.0 |
| D, round 1 | 51 (94 %) | 100 % | 9 | 4.0 |
| D, round 2 | 54 (100 %) | 100 % | 9 | 3.3 |

What it shows, and what it does not:
- **Today's screens make a reader describe the pick, not the change.** On the feature, the
  readers explained `hiveCostOf`'s own code. They named no unchanged code outside the change: the
  canvas showed four folded cards ("70 uses in 22 files or packages across 2 projects"). Every
  direction names the context, and readers used those names.
- **The words were not the readers' problem.** "users" was read right 3 times out of 3. These
  readers know code tools' jargon and decode it from the lists beside it. A person on a first
  read does not, as the question that started this spike shows. The test cannot rank the
  glossary; the person's own read can: [the five-minute check](#your-five-minute-check).
- **Only D's screens make a reader say what each change is for.** Every other condition's readers
  described a symbol's change ("moves changed its signature") on the small fix and the large one.
- **Three per condition is a small sample.** The differences are one or two answers. Read them as
  where each design leaks, not as a ranking.

## Sources, and what each teaches Symbiote's graph

Each source's full notes, with the pages read and the quotes, are in [`research/`](research/):
[code tools](research/code-tools.md), [service maps, diagrams and terminals](research/maps-and-diagrams.md),
[the literature](research/literature.md). Web pages were read as data. The SciTools site and
Bloomberg's own pages refused every fetch, so those rows come from documentation mirrors and
university guides, marked unverified there.

### Code-navigation and code-review tools

| Source | What it teaches the review graph |
|---|---|
| [VS Code / Visual Studio call hierarchy](https://learn.microsoft.com/en-us/visualstudio/ide/reference/call-hierarchy), CodeLens "N references" | Name each direction after the symbol, with a verb: "Callers of save" / "Calls from save", "Incoming calls" / "Outgoing calls"; re-root on any neighbour |
| [JetBrains call hierarchy](https://www.jetbrains.com/help/idea/building-call-hierarchy.html), Diagrams, DSM | Callers and callees are two separate views ("Caller Hierarchy", "Callee Hierarchy"); a change drawn as UML colours added, modified, removed; the matrix scales where a node-link graph does not |
| [Sourcegraph code navigation](https://sourcegraph.com/docs/code-navigation/features) | "Find references" as a list grouped by file, "N results in M files": a count with its place, not a noun for the referrers |
| [GitHub code navigation](https://docs.github.com/en/repositories/working-with-files/using-files/navigating-code-on-github) | "Definition" and "References (3)" in a side panel beside the code; "Used by" on GitHub counts repositories, not functions |
| [Understand (SciTools)](https://docs.scitools.com/graphs/Calls_and_Called_By.html), unverified | The butterfly graph: callers left, the symbol in the middle, callees right; "Calls" and "Called By" |
| [NDepend](https://www.ndepend.com/docs/visual-studio-dependency-graph) | Callers and callees, clusters of about 20 folded with a count; rule names kept for filters, shown with plain words |
| [Structure101](https://www.sonarsource.com/structure101/docs/cpa/studio7/content/workspace_sa/Structure%20Map.htm) | Levelized maps: what depends on nothing at the bottom, a fixed direction, "tangles" named as a problem |
| [CodeScene](https://docs.enterprise.codescene.io/latest/guides/technical/code-health.html) | Findings as plain sentences ("declined", "improved"); "change coupling" means files that change together in git, not calls: a word Symbiote must not borrow |
| [CodeSee Review Maps](https://docs.codesee.io/docs/review-map-guide) (defunct) | Unchanged context explained by why it is there: "unchanged files that have a changed file as a dependency"; a map is useful only if it can be followed |
| CodeRabbit, Graphite, Gerrit, Reviewable ([notes](research/code-tools.md#9-code-review-tools-that-show-a-changes-impact-or-order)) | A reading order, foundation first; renames, moves and generated code folded into one group to clear at once |

### Service maps, lineage, diagram conventions, dense terminals

| Source | What it teaches the review graph |
|---|---|
| [Datadog service map](https://docs.datadoghq.com/tracing/services/services_map/) | One reading direction stated on screen (closer to the user on the left); colour for health only; a pick fills a fixed side panel and can pivot to a neighbour |
| [Grafana node graph](https://grafana.com/docs/grafana/latest/panels-visualizations/visualizations/node-graph/) | Hidden nodes shown as a counted marker on the edge, expanded in place |
| [Kiali](https://kiali.io/docs/features/topology/) | A legend in titled sections in the graph's own words; idle edges off by default "to keep graphs cleaner" |
| [dbt lineage and its graph operators](https://docs.getdbt.com/reference/node-selection/graph-operators) | "Upstream to the left"; `+model` / `model+` put the plus on the side where those nodes are drawn: a focus grammar that pictures the layout. Trap: "upstream" means the opposite in dbt and in service maps |
| [The C4 model](https://c4model.com/diagrams) | Every element states its kind; every line has a label that reads as a sentence in its direction, "avoiding single words like 'Uses'"; a title and a key on every diagram |
| [Sequence diagrams (Mermaid)](https://mermaid.js.org/syntax/sequenceDiagram.html) | One axis is time: "what happens when" reads top to bottom, one lifeline a participant; the model for direction C's rows |
| Bloomberg Terminal ([library guide](https://guides.library.illinois.edu/bloomberg_user_guide/the_bloomberg_keyboard), unverified) | What makes density scannable: one grammar of commands, colour that keeps one meaning on every screen, short mnemonics, a fixed place for each thing; not its look |

### Graph readability, labels and program comprehension

| Source | What it teaches the review graph |
|---|---|
| Purchase 1997; Ware et al. 2002; Huang 2008 | Crossings are the aesthetic that matters most, and the crossings on the path being traced count most; keep a call chain continuous |
| Pohl, Schmitt & Diehl 2009 ([pdf](https://www.st.uni-trier.de/diehl/pubs/cae09.pdf)) | On random graphs, a layered layout got 58 % of path tasks right against 91–93 %: dagre helps only if long edges and crossings are kept down |
| LaToza & Myers 2011, "Visualizing call graphs" ([pdf](https://people.cs.gmu.edu/~tlatoza/papers/vlhcc2011.pdf)) | Caller left, callee right, call order top to bottom, the code beside the graph: "over 5 times more successful" than Eclipse in a 12-person study (A's lanes, C's rows) |
| LaToza & Myers 2010; Tao et al. 2012; Bacchelli & Bird 2013 | "What does this change affect?": half of 460 developers ask it twice a day or more, and it was the hardest of 12 questions; lead with it |
| Shneiderman 1996; van Ham & Perer 2009; Furnas 1986 | Overview first, then details on demand, or for large graphs search, show context, expand on demand: a pick and its neighbourhood, folded by interest |
| Tufte 1983/1990; Wickens & Carswell 1995; Cowan 2001 | Label on the thing, not in a legend: each legend lookup is an eye trip, and working memory holds about 4 items. Today's legend has 8–11 entries |
| Palmer 1992; Jianu et al. 2014 | Boxes group more strongly than nearness or lines: file boxes must be true and faint; each group overlay cost about 25 % path-tracing accuracy |
| Holten & van Wijk 2009 | Where many edges meet, arrowheads pile up; position (callers left) and a taper can carry direction instead |
| Nielsen heuristic 2; [GOV.UK clear language](https://www.gov.uk/guidance/content-design/writing-for-gov-uk); Loranger 2017 (NN/g) | Use the reader's words; experts prefer plain language too (80 % in the study NN/g cites) |
| Baum et al. 2017; di Biase et al. 2019; Fregnan et al. 2022 | Order the change: 85 % of reviewers preferred callee before caller in Baum et al.; independent parts reviewed apart; a defect in the last file had 64 % lower odds of being found |
| Legge & Bigelow 2011 | Fluent reading needs about a 17 px font at 60 cm on this screen; 2–7 px names are not text |

## Ranked changes

Ranked by how much each helps a person read a change, for its cost. **S** under a day, **M** a
few days, **L** a milestone ([the improvement audit's sizes](../../docs/journal/chore-improvement-audit.md)).
Each measure runs on the earlier spike's 26 merges with code
([`spikes/graph-usability/walk/`](../graph-usability/walk/)) and on the person. Items 1–5 and 7
help whatever the page draws; 6 and 8 are D.

| # | Change | Cost | What it touches | How its effect is measured |
|---|---|---|---|---|
| 1 | **The summary card**: what the branch does (its brief, a pull request's description, or its commits), what it touches, what to check first | S–M | the Graph page's head; the brief, report and commits the review page already loads (846–847); the counts from the graph, unit-tested | Readers and the person say what the change is for: today 0 of 9, D 9 of 9 |
| 2 | **The glossary's words** for links, group cards, toggles, legend and panel rows | S | strings in `SummaryNode.tsx`, `detail.ts`, `CanvasCard.tsx`, `DetailPanel.tsx`; 9 e2e and unit test files find some of these strings | The person's first read: [five words](#your-five-minute-check) before and after, target 5 of 5. Legend entries 8–11 → 3. |
| 3 | **Draw only the change's own code**: no untraced calls or package exports, a "now calls fs.rmSync" line in the panel; a test file's changed symbols folded into one card | S–M | `flow.ts` (D2c's proposed decisions 1–2, V105's fold) | Cards in the first view that are not repository code: 14 of 28 on the small fix today |
| 4 | **One count for findings**: a card's count agrees with the Findings tab, one word "note" | S | `flow.ts` `findingCount`, `review.ts` | Graphs where the tab and the cards disagree, on the 26 merges (the small fix: 0 and 1) |
| 5 | **Findings as plain sentences**: rule ids become words; "callers" or "places that use it"; one phrase "not edited here"; the reassurance first and never cut | S–M | `core/src/detectors.ts` messages (golden snapshots change, message text only), `Sidebar.tsx` | `regression-check`: only `message` differs. The person reads three findings aloud. |
| 6 | **The walk**: the picked symbol between what calls it and what it calls, links only to it, a trail and Back; the whole graph behind **Whole graph** | M–L | a new view of the pick in the viewer, its layout pure and unit-tested; the e2e specs that pick a symbol | Crossings per view on the 26 merges (D: 0 by construction; today 30–71 on these three); the walk's "follow callers" time (`walk.mjs`, 10.7–15.3 s today); names ≥ 11 px |
| 7 | **Plain templates for what changed** ("Same inputs and outputs, new code inside", "Its fields changed") on the picked symbol and in the panel | S | a pure `plainWhat` beside `detail.ts` | The person's read of three symbols; no ellipsis inside a sentence |
| 8 | **Each symbol in its own words**: the first sentence of its doc comment on its card, and the stories list as the walk's index | M | core reads each symbol's leading comment (an optional field, a graph format version, `regression-check`); the stories from the graph in the viewer | Share of cards with a doc sentence (here 79 % changed, 60 % context); readers' "what did this change do" |

A's lanes and C's view as a whole are not ranked. A draws more crossings than today on the
feature (96 against 30). C's rows repeat shared functions. D keeps C's stories as an index
and replaces the rows with the walk.

## Recommendation

**Choose D.** It is the only option whose readers said what every change was for (9 of 9, in
both rounds; today 0 of 9). It has no crossing lines on any screen, and it reads at full size
without zoom. It keeps the graph: one symbol at a time, with the whole graph one click away.

**Build it in three steps**, each worth having on its own:
1. **Items 1–4, as one milestone.** These are the summary card, the words, the change's own code and
   one count. They change what today's page says, not how it is drawn. On the small fix alone they
   take 14 of the first view's 28 cards away and say what the branch is for.
2. **Items 5–7.** The walk replaces the canvas for the picked symbol, and findings and changes
   are said in plain sentences.
3. **Item 8.** Doc comments and stories. It needs the analysis to read comments, so it waits for
   the rest.

**What to check with you before planning**: [the five-minute check](#your-five-minute-check), on
today's page and on D. If D does not read better to you than today's page, the ranking changes.

## Your five-minute check

The readers in this spike are language models: they decode jargon a person does not. These
questions need your own first read.

1. **Questions, about two minutes.** Open [`today-feature-pick-dark.png`](shots/today-feature-pick-dark.png)
   and answer these three, as fast as you can. Then do the same on
   [`d-feature-dark.png`](shots/d-feature-dark.png).
   - What does this branch do?
   - What code outside the change could it break?
   - What would you look at first?
2. **Words, about two minutes.** Say what each means where it appears:
   - on today's page: "12 users", "92 uses", "Context", "~", `signature-changed`;
   - on D's page: "What calls `hiveCostOf` →", "Not edited here", "Check first", "Same inputs and
     outputs, new code inside", "it is entered from".
3. **One line.** Which page would you rather review with, and why?

Reply in the review, in a comment, or in Symbiote's thread. Slower answers or a word you could not
explain on D's page show where it still fails.

## Method, and what was not measured

- **Changes**: the last three merges into `main` (c7b4b553, 4dd6caef, 84dbc159), each compared from
  its merge base (bade0093 for all three) to the branch tip, as a branch review does. `symbiote diff` made
  [`data/4dd6caef.json`](data/4dd6caef.json), [`84dbc159.json`](data/84dbc159.json) and
  [`c7b4b553.json`](data/c7b4b553.json) in 4.5–5.2 s each.
- **Today's screens**: `symbiote view` from this branch's `dist` (no product code changed: it is
  `main`'s), in a `git clone --shared` scratch copy, with its own `SYMBIOTE_CACHE_DIR` and
  `XDG_CONFIG_HOME` and no `WAYLAND_DISPLAY`. Nothing touched your checkout or its `symbiote/`.
  The scratch tab had no page key, so its read-only notice is hidden in the shots.
- **The directions**: [`screens/model.mjs`](screens/model.mjs) reads the graph JSON:
  - the change's own code;
  - each symbol's links in words;
  - a sentence from its status, delta and finding data, and a word-by-word diff of its signature;
  - the paths.

  [`screens/render.mjs`](screens/render.mjs) draws A, B and C as HTML with the app's tokens (dagre
  for A's middle lane and B's files). [`screens/renderD.mjs`](screens/renderD.mjs) draws D. It uses
  [`screens/docs.mjs`](screens/docs.mjs) for each symbol's doc comment, read from git at its
  commit, and [`data/briefs.json`](data/briefs.json) for each workspace's brief, read from its
  record. [`screens/shoot.mjs`](screens/shoot.mjs) lays each over the real page's canvas and panel
  and takes both themes.
- **Crossings**: [`screens/crossings.mjs`](screens/crossings.mjs) samples every drawn line in the
  canvas into points on screen. Today's lines are React Flow's edges. It counts the points where
  two lines meet more than 12 px from their ends ([`data/crossings.json`](data/crossings.json)).
- **Readers**: [`data/reader-test/`](data/reader-test/), as described [above](#the-reader-test).
- **Research**: three agents read the web sources; their notes and each page they read are in
  [`research/`](research/).
- **Not measured**:
  - A person's first read of the words. The readers are language models.
  - The directions in the product: they are mockups from real data. No pan, zoom, pick or
    "Show all" works in them, and their layouts were not run on the 26 merges.
  - Crossings on the 26 merges: only on these three changes' screens.
  - D's walk past one step: only one link followed (the feature's `hiveCostOf` → `millionths`).
  - Speed: no direction was built.
  - The map (below zoom 0.45) and Files: unchanged by every direction.

To run it again (with `pnpm build` done and a scratch `symbiote view --no-open --port 47411`
whose log prints a `#k=` address):

```sh
node spikes/human-review-graph/screens/today.mjs '<address with #k=…>'
node spikes/human-review-graph/screens/shoot.mjs '<address with #k=…>' a b c d d-step
node spikes/human-review-graph/screens/count-words.mjs '<address with #k=…>'
node spikes/human-review-graph/screens/crossings.mjs '<address with #k=…>'
```
