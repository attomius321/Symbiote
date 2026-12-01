# Journal: Spike — the review graph's words and how it reads

[Index](../JOURNAL.md) · [The answer](../../spikes/human-review-graph/README.md)

## Spike — what the graph says and how it reads, three directions rendered (2026-11-19, branch `spike/human-review-graph`)

The person opened a review's Graph page and asked "who are users? what are these terms?". The
spike asked what the graph should say, and how it should be drawn, so that a person sees what a
change does and can follow it from one symbol to the next.

It did four things:
- It listed every word the Graph page shows, checked against the code at c7b4b55.
- Three agents read the web: code-navigation and code-review tools, service maps and diagram
  conventions, and the literature on graph readability, labels and program comprehension. Their
  notes and sources are in `spikes/human-review-graph/research/`.
- It rendered three directions on the last three merges into `main`. The directions are drawn
  from the merges' real graph JSON and laid over the real page:
  - `fix/card-moves-hidden-frame`;
  - `feature/history-hive-cost`;
  - V114's `feature/hive-reviewer-words`.
- 12 fresh agents read one condition's screens each (today, A, B or C).

No product code changed. The answer, its glossary, eight ranked changes and 30 screenshots (1x,
2560 × 1440, both themes) are in `spikes/human-review-graph/`.

**Learned**:
- **About 30 words on the Graph page name the tool's machinery.** "12 users" means 12
  functions that call this one. "92 uses", one letter away, is the other direction. "Context",
  "Focus", "many neighbours, grouped", "dynamic calls", "top level" and `signature-changed` all
  have to be decoded. "Untouched" and "not updated" name one idea in one message.
- **Half the small fix's first view is not the change.** 12 of its 28 cards are "UNKNOWN …
  dynamic call", Playwright calls the checker cannot trace. 2 more are top-level code. 9 of its 13
  changed symbols are one e2e test.
- **Counts and findings mislead in two places.** On the small fix, the Findings tab says 0 while
  `moves` carries a "1": V100 folds the settled finding out of the tab, not off the card.
  Picking `hiveCostOf` shows `WorkspaceFile`'s finding, because `hiveCostOf` is in its
  `related`, without saying why.
- **Every source agrees on one grammar.** Name each direction with a verb ("Callers of X",
  "Calls from X"). Let position carry the direction: callers left, callees right. Label on the
  node, not in a legend. C4 says "avoid single words like 'Uses'". Reacher (LaToza & Myers 2011)
  drew the caller left of the callee, and developers using it were "over 5 times more
  successful" than with Eclipse.
- **Direction A (lanes) reads best as a graph.** Its names land at 13–16 px on all three
  changes, against 7 px on today's feature, and readers answered 54 of 54 questions. **C (paths)
  tells the story best.** 3 of 3 readers named the feature's purpose, against 0 of 3 on today's
  screens. But C repeats shared symbols, and a large change's first row fills the screen. **B
  (sentences on every card)** costs space: the feature drops to a 0.80 scale, 11 px.
- **Language-model readers do not reproduce the person's confusion.** They read "users" right 3
  of 3 times, so the word test cannot rank the glossary. The person's own read can. What the
  readers did show: on today's screens they described the picked symbol, not the change. 2 of 3
  readers misread a reassurance cut by an ellipsis ("Nothing that uses it has to change…") as a
  warning.

**Ranked**, as briefs in the answer:
1. the glossary's words (S);
2. only the change's own code drawn, tests folded (S–M, D2c's proposed decisions 1–2);
3. words on cards for the kind of change (S);
4. one count for findings (S);
5. findings as plain titles and sentences (S–M, core messages);
6. a sentence on the picked symbol (M);
7. lanes, direction A (M–L);
8. a Paths view, direction C (L).

Recommended: 1–4 as one milestone, then 5–6, then A, measured on the earlier spike's 26 merges.
C later, if the person prefers rows.

**Verified**:
- Every word in the glossary was checked against its file and line.
- Every screenshot is 2560 × 1440. Both themes were looked at.
- `git diff main -- packages` is empty.
- The README averages 11.7 words a sentence, the longest 33.

**Not verified**:
- A person's first read of the words.
- The directions in the product: they are mockups from real data, with no pan, pick or Show.
- Crossings counted per view.
- The directions on the 26 merges.

## Spike, part 2 — direction D, a walk with a summary (2026-11-19, branch `spike/human-review-graph`)

The person asked whether the first round was more human-readable, then how to solve what it
left. Three problems were left:
- **Crossing lines.** Readers' ease barely moved: 2.7 today, 3.0 for A, B and C.
- **A developer tool's phrasing**, in every option.
- **No option said what a change is for.**

Direction D answers them:
- **A summary card**: what the branch does, from the workspace's brief; what it touches, counted
  from the graph; what to check first.
- **The change as stories**, the index on the left.
- **A walk.** The picked symbol sits between what calls it and what it calls. Each card is in the
  code's own words, its doc comment. Plain templates say what changed. A trail records the path,
  and only lines that touch the middle symbol are drawn.

D was rendered on the same three merges, plus one link followed. Crossings were counted on every
screen. Three fresh readers read D, three more after three fixes.

**Learned**:
- **Crossings, counted from the drawn paths, correct round 1.** Today's pick screens have 30, 30
  and 71 crossings. A has 7, 96 and 35: its lanes make the feature's whole view worse. B has 1,
  47 and 30. C and D have 0 on every screen, D by construction: every line ends on the middle
  card.
- **Only D's readers said what each change was for.** They did on all three changes, 9 of 9 in
  both rounds. Today's readers did 0 of 9 times, A's 0, B's 2, C's 3: they described a symbol's
  change ("moves changed its signature"). The brief's first sentences carry it. Symbiote already
  loads the brief on the review page.
- **The code's own words are mostly there.** 79 % of the changed symbols and 60 % of the context
  have a doc comment, because this repository asks for one on every exported function. Their
  milestone numbers have to be left out on a card.
- **Readers name what the screen names.** In round 1, all three answered "what outside the change
  could it affect" with the summary's count. Once the summary named where the change is entered
  ("workspaces, WorkspaceHistory, liveService…"), all three named those.
- **Headings need a direction in words, and still cost a read.** "Calls `moves`" was ambiguous to
  2 of 3 readers. "What calls `moves` →" was explained right by 3 of 3, but 2 still called it
  "not clear without careful reading". Ease went 4.0, then 3.3; three readers a round is too few
  to separate the two.

**Ranked again**, as briefs in the answer:
1. the summary card;
2. the glossary's words;
3. only the change's own code;
4. one findings count;
5. findings as plain sentences;
6. the walk;
7. plain templates for what changed;
8. doc comments and stories.

A's lanes and C's rows are no longer ranked. Recommended: D, in three steps (1–4, 5–7, 8). Before
planning: the person's five-minute check on today's page and D's.

**Verified**:
- Crossings were counted by `screens/crossings.mjs` on all 15 screens.
- D's screens are 2560 × 1440 in both themes, and were looked at.
- Doc-comment coverage was counted from git at each side's commit.
- `git diff main -- packages` is empty.

**Not verified**:
- A person's read of D.
- The walk past one step.
- Crossings on the 26 merges.
- How many doc comments another repository has.
