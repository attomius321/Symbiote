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
