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
