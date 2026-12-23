# Spike: a review that asks less of the person

**Question** (the person, 23 December 2026): "I need a better way to review the agentic code changed
… At the moment, I see so much text there that it is confusing."

This is research and a design. No product code changed.

- **The prototype**: open [prototype/index.html](prototype/index.html) in a browser. It works, on
  three real changes: `#change=small`, `feature` or `large`, and `&theme=light`.
- **The page around it**, with today's review beside it:
  <https://claude.ai/artifact/HKwH5bCHn8Yq8xT4Gx7Uqb> (private to its owner until shared).

## The answer

Open a review on what needs the person: what changed, what to decide, what to do after the merge.
Then show the few lines that matter, one step at a time. List the rest, one click away. Files and
Graph stay as the second and third side.

| Change | Its lines | In the steps | Words on the first screen, today | Proposed |
|---|---|---|---|---|
| Small fix, `fix/card-moves-hidden-frame` | 320 | 31 in 2 steps | 378 | 122 |
| Feature, `feature/history-hive-cost` (V113) | 884 | 92 in 3 steps | 407 | 180 |
| Large, `feature/hive-reviewer-words` (V114) | 2,156 | 119 in 4 steps | 508 | 193 |

The words are those visible in a window of 2560 × 1392 at text size Large, code included. Today is
the Files side, which opens first ([small](today/today-small-2200-dark.webp),
[feature](today/today-feature-2200-dark.webp), [large](today/today-large-2200-dark.webp)). The Graph
side has 277, 643 and 676.

## What is wrong today

1. **Most of a change is not logic, and it all looks the same.** 63 of the last 80 merges touch
   product code. Half of those change 1,457 lines or more, and half touch 37 files or more. On
   average 15 % is logic. V113's review opens on 13 import lines.
2. **One finding is said three times.** On V114's Graph, "21 of 31 users not updated" stands in the
   list, in the band over the graph and in the inspector.
3. **The agent's result is not on the page.** Its report shows only while the analysis runs
   (`DiffProgress.tsx`). After that the page has the brief, on the Graph side (`SummaryCard.tsx`):
   what was asked, not what was done.
4. **So a step after the merge gets lost.** V113's report opened with one: open History before 30
   November, or the older workspaces' costs are gone. The review page does not keep that sentence.
   History was opened too late, and 13 costs were lost.

| Part of a merge | Average share |
|---|---|
| Tests | 34 % |
| Docs | 19 % |
| **Logic** | **15 %** |
| Snapshots, fixtures, the lockfile | 10 % |
| Comments | 5 % |
| Markup and styles | 5 % |
| Moved lines, brackets, imports, types, blank lines, the rest | 12 % |

`node tools/kinds.mjs --merges 80` measures this again. It reads each side with TypeScript's parser.

## The design

**In short** is the first screen. On the left:

- One sentence on the result.
- A picture before and after, where one helps.
- A table of cases: when this happens, it shows that. Each case is one of the change's tests, and a
  click opens it.

On the right:

- **For you to decide**: at most three choices, each with Keep and Change…. Change… opens a comment
  that is already written.
- **After you approve**: a step that is the person's, with its date. It stays on the workspace after
  the merge, until it is done. Better still, Symbiote does it.
- **Open ends**: what the agent did not try or left out.
- **Symbiote checked**: what Symbiote saw itself. Tests that passed on this code, older tests that
  changed, new dependencies.

**A step** says one thing in two sentences. It has a small path of what calls what, and one
statement to confirm under "Is this right?". Beside it stand only its own lines of code, with the
comments folded.

**The rest** counts what no step shows, by kind, with the logic first. Nothing is hidden in silence.

**Finish Review** is filled in from the answers. All kept means Approve, a change means Request
Changes, a comment means Comment. It says which choices were not answered.

## Where the words come from

The agent hands over a small block with its last message ([an example](guides/feature.json)).
Symbiote already stores that message as the report, for Claude Code (`thread.ts`, at `Stop`) and for
Codex (`codex.ts`). A tool call would not do: in normal mode a workspace's agent does not have
Symbiote's MCP tools.

Symbiote checks the block before the person sees it ([check-guide.mjs](tools/check-guide.mjs)):

| Part | At most | Checked |
|---|---|---|
| The sentence | 12 words | |
| Cases | 4, of 7 words a cell | Each names a test in the change |
| Choices | 3, of 12 words, and 14 for why | |
| After you approve | 2, as long as a choice | |
| Open ends | 2, of 10 words | |
| Steps | 5, of 28 words, and 16 for what to confirm | Their lines are in the diff, and their arrows are in the graph |

The checker passed the three hand-overs here and refused five that were wrong on purpose. It cannot
check that a sentence is true. So the agent's words and what Symbiote saw stand apart.

A branch without a hand-over, or a pull request, gets steps from the graph, with no reasons.

### Traps

- **A recorded exit code can lie.** Agents pipe their checks through `tail` or `grep`, and the pipe
  ends with 0 when a test failed. Read the line that counts the tests, or let Symbiote run
  `merge.checks`, as its merger does before it lands.
- **The hook decides nothing today** (`agent-hook.ts`). A block that is refused goes back as
  Symbiote's next message, once. If the second fails too, the page uses the graph.
- **"Not updated" is not "broken".** V114 passed `pnpm check`, the typecheck included, with 21 of 31
  users not updated. When the typecheck passed on this commit, that warning could be one quiet line.
  This was not measured.

## Build it in three steps

| | What | Size | Where |
|---|---|---|---|
| 1 | Less text today. A finding once; imports, comments, tests and docs folded; the review opens on the first logic; the report's result stays on the page | Small | `FileList.tsx`, `file-diff.ts`, `SummaryCard.tsx`, `DiffProgress.tsx` |
| 2 | The first screen, from the checked hand-over, with Keep, Change… and After you approve | Medium | `prompt-text.ts`, `thread.ts`, a checker in the CLI, a new side in `diff/App.tsx`, `FinishReview.tsx` |
| 3 | The steps, The rest, pictures, and steps from the graph where there is no hand-over | Medium | `packages/viewer/src/diff` |

Build 1 and 2 together: 1 removes text, and 2 puts the result in its place.

## What others found

| Finding | So here |
|---|---|
| Explanations reduce blind trust in an AI only when they make checking cheaper ([731 people](https://arxiv.org/abs/2212.06823)) | Each sentence stands beside its lines or its test |
| Full explanations won the most trust, moderate ones the most right decisions; the AI was always right ([34 people](https://arxiv.org/abs/2607.24601)) | Word limits |
| Reviewers need what the agent claims kept apart from what its tools show ([information needs](https://arxiv.org/abs/2611.40622), read to its first table) | "Symbiote checked" is a block of its own |
| With practice, reviewers of agents' pull requests approve more, 28 to 42 %, and write less ([400 reviewers](https://arxiv.org/abs/2606.22721)); no cause is claimed | A few choices, not everything to read |
| A defect in the last file has 64 % lower odds of being found ([file position](https://arxiv.org/abs/2208.04259)) | What matters most comes first |
| 1.7 % of agents' pull requests say something quite different from their code ([23,247 of them](https://arxiv.org/abs/2601.04886)) | What can be checked is checked |
| Reviewing an agent's change is "a trust-calibration problem rather than a diffing problem" ([17 developers](https://arxiv.org/abs/2606.01969)) | The first screen says what was checked and what was not |
| Half of the changes at Google have 24 lines or fewer ([2018](https://sback.it/publications/icse2018seip.pdf)) | Few lines on each step |
| [Devin Review](https://cognition.com/blog/devin-review), [CodeRabbit](https://www.coderabbit.ai/blog/introducing-change-stack-the-first-ai-native-code-review-interface) and [Guided Review](https://guidedreview.dev/) group a diff and put it in order (their own pages; not tried) | Symbiote also has the brief, the plan and what the agent ran |

This continues [the review graph spike](../human-review-graph/README.md), which proposed a walk.
V118 built its summary band. The walk, the stories and the plain sentences were not built.

## What is not known

- Whether it is easier for the person. Nobody has read a real change with it or timed it.
- How good the block is when the agent that wrote the code writes it. These three were written
  afterwards, by another agent that read the code.
- Large changes stay hard. In V114 no step shows 407 lines of logic. It is better reviewed in parts.
- Clear words can make wrong code look right.

## Run the tools

After `pnpm install` and `pnpm build`, from the repository's root. V113 is `bade0093` to `b52675e4`:

```sh
node packages/cli/dist/bin.js diff bade0093 b52675e4 --out /tmp/graph-feature.json
cd spikes/readable-review
node tools/check-guide.mjs guides/feature.json /tmp/graph-feature.json
node tools/build-data.mjs feature /tmp/graph-feature.json   # the prototype's data again
node tools/flow.mjs                                         # uses the prototype as a person would
```

The small fix ends at `1b19b6f9` and the large change at `483f87b9`, from the same base.
`prototype/app.css` is the app's own stylesheet, built from `main` at `8941f082`.