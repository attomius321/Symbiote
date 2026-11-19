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

Named the purpose of each change in q1, read by hand: the small fix (the sidenav's cards slide
oddly), the feature (as above), the large change (the Hive reviewer's work shown in the Run and
Thread tabs). Today 0 of 9, A 0 of 9, B 2 of 9, C 3 of 9; every one named a symbol's change
("moves changed its signature", "ActivityEvent had its shape changed"), not what it was for.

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

## Direction D (added after the first round)

D was rendered after the person asked how to solve the first round's problems. Its readers saw
`shots/d-v1/` (round 1), then, after three fixes, `shots/d-*.png` (round 2). Each round had three
fresh readers. The key is the same; D's own words were added to it.

| Reader | 1: q1 q2 q3 | 2: q1 q2 q3 | 3: q1 q2 q3 | Sum |
|---|---|---|---|---|
| d-1 | 2 2 2 | 2 1 2 | 2 2 2 | 17 |
| d-2 | 2 2 2 | 2 1 2 | 2 2 2 | 17 |
| d-3 | 2 2 2 | 2 1 2 | 2 2 2 | 17 |
| d2-1 | 2 2 2 | 2 2 2 | 2 2 2 | 18 |
| d2-2 | 2 2 2 | 2 2 2 | 2 2 2 | 18 |
| d2-3 | 2 2 2 | 2 2 2 | 2 2 2 | 18 |

Round 1, 51 of 54 (94 %); round 2, 54 of 54 (100 %).

- **Round 1, the feature, q2.** All three gave the count from the summary ("35 unchanged places
  call or use the changed code") and the symbol's own neighbours, not the places the change is
  entered from. Fix: past three places, the summary names the stories' entries ("it is entered
  from workspaces, WorkspaceHistory, liveService, mergeTargets and 5 more"). In round 2, 3 of 3
  named them.
- **The purpose** of every change was named by every reader in both rounds: 9 of 9 and 9 of 9.
  Today's readers named the feature's purpose 0 of 3 times.

Words: round 1, 17 words, 51 of 51; round 2, 17 words, 51 of 51.

Ease: round 1, 4, 4, 4; round 2, 3, 4, 3.

What confused them most:
- round 1: the headings "Calls moves" and "moves calls or uses" (2 of 3); how the Stories list
  relates to the symbol on the right (2 of 3); "35 unchanged places" against the few cards shown.
  Fixes: "What calls moves →" and "→ What moves calls or uses"; "shown on the right →" on the
  story that is drawn; the entries named in the summary.
- round 2: the headings' arrows "dense" (2 of 3), and still "which column is callers without
  careful reading" (2 of 3), although all three explained both headings right; the counts
  ("+N", "N changed") on the story rows.
