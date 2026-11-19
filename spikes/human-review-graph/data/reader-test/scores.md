# Reader test: the scores

Scored by hand against [`key.md`](key.md), written before any answer was read. The answers are
`<condition>-<n>.json`; the prompts, `prompts.json`. Screens: 1 = the small fix, 2 = the feature,
3 = the large change.

## Questions (0–2 each; 9 a reader, 27 a condition)

| Reader | 1: q1 q2 q3 | 2: q1 q2 q3 | 3: q1 q2 q3 | Sum |
|---|---|---|---|---|
| today-1 | 2 2 2 | 1 1 2 | 1 2 2 | 15 |
| today-2 | 2 2 2 | 1 1 2 | 1 2 2 | 15 |
| today-3 | 2 2 2 | 2 1 2 | 1 2 2 | 16 |
| a-1 | 2 2 2 | 2 2 2 | 2 2 2 | 18 |
| a-2 | 2 2 2 | 2 2 2 | 2 2 2 | 18 |
| a-3 | 2 2 2 | 2 2 2 | 2 2 2 | 18 |
| b-1 | 2 2 2 | 2 1 2 | 2 2 2 | 17 |
| b-2 | 2 2 2 | 2 2 2 | 2 2 2 | 18 |
| b-3 | 2 2 2 | 2 2 2 | 2 2 2 | 18 |
| c-1 | 2 2 2 | 2 2 1 | 2 2 2 | 17 |
| c-2 | 2 2 2 | 2 2 1 | 2 2 2 | 17 |
| c-3 | 2 2 2 | 2 2 2 | 2 2 2 | 18 |

Today 46 of 54 (85 %), A 54 (100 %), B 53 (98 %), C 52 (96 %).

Where they lost points:
- **Today, the feature, q1 and q2.** The readers described the picked symbol, not the change:
  "A new function hiveCostOf was added… it sums review costs". As code outside the change, they
  named only `workspaceSummary`, which the change edited, and a count. The canvas around the pick
  shows four folded cards ("50 uses in 23 files or packages across 2 projects") and no unchanged
  caller by name.
- **Today, the large change, q1.** "ActivityEvent changed its signature, ToolCall too, ReviewerOf
  added": the type, not the reviewer work around it.
- **b-1, the feature, q2.** Counts ("48 and 161 more unchanged callers/uses"), no names.
- **c-1 and c-2, the feature, q3.** Both chose `finishedEntry` and read its cut line "Nothing that
  uses it has to change…" as "something that uses it has to change". The ellipsis made a
  reassurance read as a warning.

Named the feature's purpose (a Hive workspace's cost, in History or for finished workspaces) in
q1: today 0 of 3, A 0 of 3, B 2 of 3, C 3 of 3.

## Words (right 1, partly 0.5, wrong or "unclear" 0)

| Condition | Words | Score | Where they lost points |
|---|---|---|---|
| today | 17 | 46.5 of 51 (91 %) | "uses" given both directions once; "added call" / "removed call" read as calls only, 6 of 6, while the line also draws references and type uses; "Focus" "probably… unclear exactly", 3 of 3; "untouched" and "not updated" read as two different states once |
| A | 14 | 40.5 of 42 (96 %) | "Only its links", "Unchanged code", "Type uses" each "probably" once (the checkbox state was not clear) |
| B | 13 | 39 of 39 (100 %) | none |
| C | 12 | 31.5 of 36 (88 %) | "N more called from here" not on the first screens, 3 of 3; "Open as a graph" guessed, 3 of 3 |

"users" was read right by 3 of 3 readers on today's screens ("code that refers to or calls this
symbol"). The readers are language models that know code tools' jargon. They do not reproduce a
person who asks "who are users?". The test measures whether the screens carry the answers; it
does not measure whether the words read as plain language.

## Ease (1 very hard – 5 very easy)

Today 3, 2, 3; A 3, 3, 3; B 3, 3, 3; C 3, 3, 3.

What confused them most:
- today: "dense overlapping dotted edges and cropped nodes"; "uses versus users, untouched versus
  not updated"; "users, uses and Context were never defined".
- A: crossing lines on the feature and the large change; whether "Only its links" is on; calls
  against type uses.
- B: crossing lines; "Shape changed, nothing to update" against "Shape changed"; which way the
  arrows point.
- C: whether the arrows mean "calls" or "is called by"; rows cut and repeated; what the warning
  and note counts refer to.
