# AR3 — How to make Symbiote's agents better, faster and cheaper (spike)

[Index](../PLAN.md) · [Journal](../journal/ar3-optimize-symbiote.md)

**Status:** measured (2026-11-17), a spike on branch `spike/ar3-optimize-symbiote` (from `main` at
`e3b479b`). Nothing in `packages/` changed. The counting scripts, the trials' runners and their
README are in `spikes/ar3-optimize-symbiote/`. Copies of the records, the research readers'
reports and every output stay in the ignored `coverage/ar3/`. Each recommended change becomes a
workspace of its own once the person picks it.

The person's answers to the plan (2026-11-17):

- TestCase's records (23 autonomous Hive workspaces, 15–16 November): yes. Starknet stayed out.
- The full trial set (about $160 at list prices): yes.
- How the trial agents run: "as you wish". They ran as `claude -p --permission-mode auto` in
  `/tmp` clones, as a workspace runs, not sandboxed (e2e needs Chromium and local ports).

**Question** (the brief): what changes would make Symbiote's work better, faster and cheaper, end
to end? That covers a workspace's agent, Hive's loop, the merger, Nucleus and Alpha Ceph, the
classifier, the checks, and the docs the agents read and write. The brief asks for three steps:
research first, then the records since AR1, then trials on the top hypotheses. Every improvement
is ranked by what it saves or gains, with its evidence.

## The answer

- **Symbiote's loop shape is right; its settings and habits are what cost.**
  - It matches the measured practice in the large: one writer per goal; a separate reviewer that
    must prove each defect by running code; deterministic checks as the last word. Kim et al.,
    Vals, Anthropic's harness post and HV1 measured all three.
  - Where it differs from the evidence: effort, how often the writer runs the whole check from
    inside a long conversation, and flaky merge checks.
- **Where the money went** (1–17 November): $2,546 at list prices, both repositories.
  - The writers' main conversations took 82 % of it.
  - Within a writer's dollars:
    - the model's own earlier output, carried in every later request: 32 %;
    - reading and searching code: 18 %;
    - the start (system prompt, tools, CLAUDE.md): 11 %;
    - test and check output: under 1 %.
  - 61 % was spent in requests carrying more than 300,000 tokens.
- **Where the time went** (88 workspaces):
  - the model worked 42.5 h and its tools 41.8 h;
  - the writers' own check runs took 29 h, 11.5 h of it the whole e2e suite;
  - merge checks took 6.4 h, and 21 of 73 failed, mostly on tests the branch could not reach;
  - the person answered a plan in a median 11 minutes.
- **Three changes save the most, and each rests on records and trials:**
  1. **Writers at high, not xhigh.**
     - In the records, xhigh costs 1.69–1.73× high at the same size, with no difference in rework,
       failed merges or the person's corrections.
     - On the same tasks it cost 1.76× (B1) and 2.0× (B2), passed the same checks, and the
       reviewer proved the same defects; high passed more of the original's tests. B3 at high is pending.
     - About $200–240 a week here.
  2. **Merge checks that rerun their few failed tests once** before failing, and the named flaky
     specs fixed. That is 11 failed checks a week, each costing the person a click and the branch
     a turn.
  3. **Scoped tests while working, the whole check once at the end, through a Haiku checker.**
     - 22–27 % cheaper at the same effort in two trials (one run each way).
     - The checker cost $0.01 a run.
- **Two things the measurements suggested did not hold when tried:**
  - **A fresh session after the plan's OK.** The records put its saving at up to 18.6 % of
    plan-first dollars; the trial saved nothing (+4 %), and its build failed the merge's check.
  - **An explorer subagent on a cheaper model.** The writer never used it in a finished run.
- **The reviewer.**
  - It earns its cost: it proved the defect every replay of B1 missed, in 3 of 4, for $0.53–1.07.
  - But one review is a sample. Five reviews of one TestCase commit all asked for changes, yet
    proved 8 different defects, with little overlap.
  - xhigh cost 2.2× and took 3.7× as long for one more finding; Sonnet at high found as many for
    29 % less (one commit; five more pending).
- **AR2 held where it changed something:** no journal conflicts, no "commit it" spikes, failed
  merges sent rather than pasted. The flaky tests did not hold.

## The improvements, ranked by what they save

Rates are weekly at this repository's pace since 1 November: the writers spent $1,861 in 16.5
days, about $790 a week, and the merger ran 39 checks a week.

- **Labels.** **Product default** means Symbiote's prompts, settings or code, for every
  repository. **This repository's setup** means its `CLAUDE.md`, `symbiote/config.json` or tests.
- **Confidence.** **High**: measured in the records and tried in the trials. **Medium**: measured
  in one of them, or tried in a single run each way. **Low**: rests on a reading.

| # | Change | Label | Saves or gains, a week | Evidence | Confidence | Its own workspace |
|---|---|---|---|---|---|---|
| 1 | Writers at **high** by default, not xhigh; in Hive, raise the effort only after a failed check or a proven defect | product default + this repository's setup | about **$200–240** (26–31 % of the writers' dollars: the xhigh workspaces' $484 a week at 1/1.73 to 1/2.0), and the plan in a third of the minutes | records: xhigh 1.69–1.73× at the same size (n = 59); trials: xhigh 1.76× on B1 and 2.0× on B2 (B3 pending), with the same checks passed and the same defects proven | high | yes |
| 2 | A merge check reruns only its failed tests once before it fails; this repository fixes the specs the agents named | product default + this repository's setup | **11 failed checks**: each a 5.4-minute re-check, the agent's turn ($1.84) and the person's click | 21 of 73 checks failed; at least 11 of the 13 answered were not the branch's; each had 1–3 failures in 430–524 tests | high | yes |
| 3 | While working, the writer runs only the tests its change touches, and the whole check once at the end, through a checker subagent on Haiku that returns only failures | product default (the start prompt's words) + this repository's `CLAUDE.md` | about **$170–210** (22–27 %, before #1) and **3–4 hours** of whole-suite runs | trials: −22 % on B1, −27 % on B2 at the same effort; records: 245 whole-suite runs by writers (11.5 h) found 6 failures; the checker cost $0.01 a run | medium: one run each way | yes, with #1 |
| 4 | The running reviewer at high, not xhigh, in this repository (Symbiote's default is already high); treat one review as a sample, not a proof of absence | this repository's setup + product docs | half the reviewer's dollars when Hive runs here | T2: xhigh cost 2.2× and took 3.7× as long for 3 findings against 2; five reviews of one commit all asked for changes but proved 8 different defects (one commit; five more pending) | medium | no: a config line |
| 5 | `docs/PLAN.md`'s index rows generated from the plans (or merged as a union), as the journal now is | this repository's setup | **5 merger resolutions** and the person's confirms | 11 of the 17 conflicted merges since 1 November; the journal 0 of 101 | high | yes (a chore) |
| 6 | Less carried in every request: the viewer's 34 KB `CLAUDE.md` cut down; rarely needed parts of `CLAUDE.md` moved into skills | this repository's setup | about **$15** | the start is 11.1 % of the writers' dollars (median 46,600 tokens); nested CLAUDE.md files 1.7 % | medium | with #3 |
| 7 | Claude Code's session recap off in the sessions Symbiote starts (`awaySummaryEnabled: false`) | product default | about **$25** | side requests are 3.1 % of the dollars; in V112d 3 recaps cost $6.50 of $55 | low: an internal setting | with #9 |
| 8 | Nucleus at high | this repository's setup | about **$25** | Nucleus spent $147 at xhigh; as #1 | low: its quality is not measured | no |
| 9 | The merger records its tokens and dollars, as the reviewer does | product default | the one role whose cost is unknown | its `claude -p` runs keep no transcript | high | yes, small |

**Tried and not recommended:**

- **A fresh session for the build after the plan's OK** (B4). The records suggested up to 18.6 % of
  plan-first dollars ($314 of carried plan context). The trial saved nothing: $8.71 against
  $8.40. The fresh session read the code again and peaked higher, at 297,000 tokens against
  285,000. Its result also failed the merge's check (`pr.spec.ts:24`, 4 of 4), where the resumed
  build passed. One run each way, but no sign of a saving.
- **An explorer subagent on a cheaper model** (A2). Offered on every A2 run, the writer called it
  once, in a run cut off by the restart, and never in the two that finished. Reading stays in the
  writer's own conversation.
- **Starting fresh after an idle hour** to avoid the $144 of cache rewrites: B4 says a fresh session
  pays the reads back. Claude Code's own idle compaction (documented; `idleCompaction` in its
  settings) is the better route and is untried here.
- **Splitting a workspace's writing among agents.** Kim et al., Vals, Anthropic's research post and
  HV1 agree: one writer per goal.
- **Dropping plan first.** It costs 1.36–1.40× at the same size. The person's answers decide
  something in most plans (AR1), and Hive OKs its own in 3 seconds.
- **A smaller classifier.** It costs $0.03 a run, and HV9a chose Opus for precision.

## Step 1: how agent loops are built well, and Symbiote against it

Three research subagents (Sonnet 5.5, $0 extra: they ran inside this session) read 61 pages on 17
November 2026; their reports are in the ignored `coverage/ar3/research/`. I fetched again and
checked by hand every number the ranking below rests on (marked ✓). "Measured" is what a page ran
and counted; "claims" is advice without numbers.

### What the sources measured

**One agent or many.**

| Source | Measured | Claims |
|---|---|---|
| Kim et al., "Towards a Science of Scaling Agent Systems" (Google, arXiv 2512.08296, Dec 2025) ✓ | 260 configurations, 9 models. SWE-bench Verified: one agent 0.522; the best multi-agent setup 0.511 (−2.1 %), independent agents 0.444 (−14.9 %). Terminal-Bench: one agent 0.344, centralised 0.278 (−19.2 %). Independent agents amplify errors 17.2×, a centralised orchestrator 4.4×. Past about 45 % single-agent accuracy, more agents give negative returns. Only 20 instances per coding benchmark. | Multi-agent pays only on parallel, decomposable work |
| Vals AI, "Do Agent Teams Pay Off?" (Vibe Code Bench, 9 Oct 2026) ✓ | 50 apps, each setup run once. Opus 5.5 at medium: one agent 91.5 %, a team 91.2 % at 2.2× the cost. Opus 5.5 at max: one agent 89.8 % ($23.77 an app), a team 93.2 % ($122, 5.1×). Only 1 of 4 team gains was significant (GPT 6 Sol at medium, +7.3 points). | – |
| Anthropic, "How we built our multi-agent research system" (Jun 2025) ✓ | Lead Opus 4 with Sonnet 4 subagents beat one Opus 4 by 90.2 % on a research eval; token use alone explains 80 % of BrowseComp variance; agents use ~4× the tokens of chat, multi-agent ~15×. | "Most coding tasks involve fewer truly parallelizable tasks than research" |
| Claude Code docs, costs page ✓ | Agent teams use ~7× the tokens of a standard session (teammates in plan mode). Enterprise average ~$13 a developer a day. | Delegate verbose operations (tests, logs) to subagents; keep CLAUDE.md under 200 lines; a hook that trims test output to its last 100 lines |
| Claude Code docs, subagents and best practices | Explore runs on the Opus alias on a subscription unless a user-defined Explore names another model; subagents' cache lives 5 minutes | "Handing the same task to a subagent doesn't make the answer any better. A fresh reviewer does help." |
| Cognition, "Don't Build Multi-Agents" (Jun 2025) and "Devin can now manage Devins" (Mar 2026) | None | Keep writes single-threaded; share full context; later: managed sub-Devins for separable work and a separate reviewer |
| Symbiote's own HV1 (2026-10-31) | A graph of workspaces cost 1.8–2.2× and took 1.7–2.0× as long as one agent on three small goals, same hidden-test results | – |

**Planner, writer, verifier and reviewer; evaluator-optimizer loops.**

| Source | Measured | Claims |
|---|---|---|
| Anthropic, "Harness design for long-running apps" (24 Mar 2026) ✓ | One app (n = 1): build rounds $71.08, $36.89, $5.88; QA (evaluator) rounds $3.24, $3.09, $4.06. Solo Opus 4.5: 20 min, $9, core feature broken; planner + generator + evaluator: 6 h, $200. | Agents "confidently praise" their own work; a separate, tuned evaluator is the lever |
| Symbiote's own HV1 | A read-only reviewer approved 12 of 12, including 2 results with real defects; a reviewer that must prove each defect with a failing test found 4 of 4, none of its 9 tests wrong | – |
| AgentCoder (2023), Reflexion (2023), Self-Refine (2023) | Tests written by an agent that does not see the code: HumanEval 61.0 → 79.9 (GPT-3.5); Reflexion's reflection alone 0.52 vs base 0.60, with tests 0.68; Self-Refine ≈ 0 on GSM8K | Self-critique without an outside signal does little |
| Factory, ProgramBench (24 tasks, 3 models) | An independent validator raised median scores 17–33 points at 13–14× the credits; the validator was 2 % of spend | – |
| Augment, 7-tool review benchmark (50 PRs) | Review tools' precision 20–68 %, recall 29–55 % | – |
| Agentless (2024); CodeMonkeys (2025) | Reproduction tests as selectors: 25.67 % → 32.00 %; selection recovers about half of the oracle's coverage (69.8 % possible, 57.4 % chosen) | – |

**Context: what the conversation carries.**

| Source | Measured | Claims |
|---|---|---|
| JetBrains, "The Complexity Trap" (arXiv 2508.21433) ✓ | SWE-agent on SWE-bench Verified, 500 instances: masking old tool output cut cost 50–57 % at the same or better solve rate (Qwen3-Coder 480B 53.4 % → 54.8 %, $1.29 → $0.61; Gemini 2.5 Flash 32.8 % → 35.6 %, $0.41 → $0.18); an LLM summary was no better | Open models, providers that do not discount cached input; with a 0.05× cache read, editing history breaks the cached prefix |
| Anthropic, context editing and memory tool (Sep 2025) | +29 % with context editing, +39 % with memory, 84 % fewer tokens on a 100-turn search eval (n not given) | – |
| SWE-agent (2024) | Bounded output helped: summarised search 18.0 vs 12.0; a 100-line file viewer 18.0 vs 12.7; the last 5 observations 18.0 vs 15.0 (GPT-4 Turbo, SWE-bench Lite) | – |
| Laban et al., "LLMs Get Lost in Multi-Turn Conversation" (2025) | The same task given in pieces over turns: −39 % on average; restating the task whole in a fresh conversation recovers part of it | – |
| Salle et al. (arXiv 2610.31778, abstract) | The first compaction summary dropped about a third of standing rules | – |
| Anthropic, "Building a C compiler with a team of parallel Claudes" (Feb 2026) ✓ | 16 agents, ~2,000 sessions, ~$20,000, 2 billion input tokens, 140 million output, ~100,000 lines | Test output should be a few lines (`ERROR` and the reason on one line); a `--fast` run of a deterministic 1 % or 10 % sample, because "Claude can't tell time" and will run tests for hours |
| Claude Code docs, prompt caching | – | On a subscription the main conversation's cache lives an hour; a session idle past it reprocesses the whole context; switching model or adding tools invalidates the cache |

**Model and effort per role.**

| Source | Measured | Claims |
|---|---|---|
| Anthropic, Opus 5.5 launch (22 Sep 2026) ✓ | Default effort is medium. "Opus 5.5 at default effort beats Opus 5 at max effort for about a fifth of the cost" (Terminal-Bench 4.0). CursorBench 4.0: 52.5 % at medium against 57.8 % in the table (max). FrontierCode: 54.6 % at medium, 54.4 % in the table. | Per-effort charts without values in the text |
| Vals AI (above) ✓ | Opus 5.5 alone: medium 91.5 % at $4.08 an app, max 89.8 % at $23.77 | – |
| Sun et al., "What Effort Level Should I Choose?" (arXiv 2610.34491, Oct 2026, abstract) ✓ | On easy tasks the highest effort cost up to 42× the lowest; higher effort "frequently fails on tasks that lower effort solved"; starting at the lowest effort and escalating only after a verified failure matched or beat fixed top effort at lower cost | – |
| Cuadron et al., "The Danger of Overthinking" (2025) | Three low-effort o1 samples with selection 30.3 % vs high effort 29.1 % on SWE-bench | Overthinking hurts agentic tasks |
| Claude Code docs, model configuration | – | max "may show diminishing returns and overthinking"; high for "work where verification matters" |
| Anthropic, April 2026 postmortem | Moving Claude Code's default from high to medium was reverted for quality ("slightly lower intelligence"), no figures | – |
| HV9a (Symbiote's classifier eval) | Haiku low 82 %, Sonnet medium 91 %, Opus high 91 % precision of take on 40 real issues; $0.0007, $0.0115, $0.0302 a classification | – |
| Aider, architect/editor (2024–25) | A strong planner with a cheap editor: R1 + Sonnet 64.0 % at $13.29 vs o1 61.7 % at $186.5 | – |

**Verification and stopping.**

| Source | Measured | Claims |
|---|---|---|
| MAST, "Why Do Multi-Agent LLM Systems Fail?" (2025) | About 23 % of failures were verification failures (9.1 % wrong, 8.2 % missing, 6.2 % stopped early) | – |
| Large Language Monkeys (2024) | Without a verifier, voting plateaus (MATH 40.5 % → 41.4 % from 100 to 10,000 samples) | – |
| "To Run or Not to Run" (ISSTA 2026, via a summary) | Restricting test runs in repair agents: −1.25 points (not significant), 21–68 % fewer tokens, 43–67 % less wall time | – |
| Anthropic, auto mode (Mar 2026) | 0.4 % false positives on 10,000 real actions; 17 % false negatives on 52 overeager ones; stops after 3 refusals in a row or 20 in all | – |

**Not found anywhere:** a measured cost study of an explorer subagent on a cheaper model inside a long
Opus session with a warm cache; a published precision for a reviewer that must prove defects with
failing tests (beyond HV1's); OpenAI's "Harness engineering" (403 to the readers).

### Symbiote held against it

| Practice (evidence) | Symbiote today | Match | What the difference likely costs |
|---|---|---|---|
| One agent writes; split only parallel work (Kim, Vals, HV1, Anthropic) | One workspace a goal; HV1 dropped the graph (decision 811) | **Matches** | – |
| A separate evaluator that runs code, not self-review (harness design, AgentCoder, HV1) | Hive's running reviewer proves defects with failing tests | **Matches** | Reviews are 19 % of TestCase's Hive dollars (below) |
| Deterministic checks as the final word (C compiler, Agentless) | Hive's check, the merge's check | **Matches** | The checks' own flakes (below) |
| Lowest effort that works; escalate after a verified failure (Sun, Vals, Opus 5.5) | Writers at xhigh (46 of 91) or high (43); reviewer and merger at xhigh in this repository; no escalation | **Differs** | xhigh cost 1.73× high at the same size (below) |
| Keep the context small: bounded output, old output dropped, fresh sessions per phase (JetBrains, SWE-agent, Laban, Claude Code docs) | One conversation from plan to merge; median largest request 385,000 tokens; 2 compactions in 114 workspaces | **Differs** | The model's own earlier output and code reads are half of the writers' dollars (below) |
| A cheap model for reading and fan-out (Anthropic research system, Aider, Claude Code docs) | 24 subagent runs in 9 of 91 workspaces; Explore ran on Opus | **Differs** | Reading and searching code is 18 % of the writers' dollars |
| Test output a few lines; sample tests while working (C compiler, Claude Code docs) | Writers tail logs; check output is under 1 % of the dollars; the whole e2e suite run 245 times by writers | **Half**: tokens yes, time no | 11.5 h of writers' whole-suite runs |
| A stop rule with numbers (auto mode, Hive's round cap) | Hive's 3 rounds, budget, usage pause | **Matches** | – |

## Step 2: the records since AR1

**What was read.**

- **The records:** both repositories' `symbiote/` folders, copied at 2026-11-17 13:13 UTC into the
  ignored `coverage/ar3/records/`. Symbiote has 91 workspaces from 1 November on; TestCase has 23
  autonomous Hive workspaces from 15–16 November (the person's yes). Starknet stayed out.
- **Claude Code's transcripts** from 1 November: 255 session files, 24,646 requests
  (`extract.mjs`).
  - Usage is counted once per message id, at list prices (`prices.mjs`).
  - Opus 5.5: $4 input, $20 output, $0.20 cache read, 2× input for a 1-hour write.
  - AR1's table had Sonnet 5.5's cache read at $0.20; it is $0.10.
- **Symbiote's logs** from 4 November (older days were rotated away). They give 73 of this
  repository's merge checks.
- **`git merge-tree`** replayed `main`'s 101 merges since 1 November.

**Checks on the counts.**

- Claude Code's own `cost-state` lines are 3.1 % above the transcripts' sums (139 sessions,
  $2,443 against $2,369). The gap is side requests that write no assistant line, the away
  summaries first: in V112d, 3 summaries rewrote 245,000 tokens each, $6.50 of its $55.11.
- Every workspace record since 1 November has its transcript: 91 of 91, and 23 of 23.

### Where the money goes

**By role**, 1–17 November, both repositories, $2,546 at list prices. Not counted: the merger and
the classifier (their `claude -p` runs keep no transcript), and the ~3 % of side requests.

| Role | $ | Share |
|---|---|---|
| Symbiote's writers, normal mode (91 workspaces less 8 in Hive) | 1,718 | 67.5 % |
| TestCase's writers, Hive (23) | 242 | 9.5 % |
| Symbiote's Nucleus (21 conversations) | 147 | 5.8 % |
| Symbiote's writers, Hive (8, all on 2 November) | 143 | 5.6 % |
| Scratch real runs of HV spikes (/tmp repositories) | 78 | 3.1 % |
| TestCase's running reviewer (53 reviews) | 58 | 2.3 % |
| The person's own sessions in Symbiote's checkout | 55 | 2.1 % |
| Writers' subagents (24 runs in 9 workspaces) | 45 | 1.8 % |
| TestCase's Alpha Ceph (3 conversations) | 39 | 1.5 % |
| Symbiote's running reviewer (11 reviews) | 23 | 0.9 % |

- The classifier costs $0.03 a run (HV9a), about 0.2 % of a writer.
- **Models.** Opus 5.5 ran 20,972 of the writers' 21,162 main requests (99.1 %). Haiku and Sonnet
  appear in a few sessions switched by hand, and in subagents: web-fetch and claude-code-guide on
  Haiku, one general-purpose on Sonnet. The other 22 subagent runs were on Opus, Explore's
  included.

**By kind** (Symbiote; lines changed are the merge's insertions plus deletions):

| Kind | Workspaces | $ | Median $ | Median lines | Median largest request |
|---|---|---|---|---|---|
| feature | 51 | 1,327 | 20.36 | 2,944 | 476,000 |
| fix | 23 | 208 | 4.86 | 297 | 192,000 |
| spike | 8 | 155 | 16.01 | 1,401 | 397,000 |
| chore | 7 | 110 | 7.53 | 1,421 | 233,000 |
| refactor | 2 | 105 | 57.91 | 32,414 | 840,000 |

**By effort.** Symbiote: 46 xhigh, 43 high, 2 medium, read from each request's own effort field.
TestCase: 12 high, 11 medium (the classifier chooses).

| Group | Workspaces | $ | Median $ | Median lines | Median $ per 100 lines |
|---|---|---|---|---|---|
| Symbiote, feature at xhigh | 32 | 805 | 20.36 | 3,091 | 1.11 |
| Symbiote, feature at high | 19 | 522 | 20.43 | 2,647 | 0.79 |
| Symbiote, fix at high | 18 | 156 | 4.86 | 383 | 1.04 |
| Symbiote, fix at xhigh | 4 | 51 | 18.52 | 654 | 2.42 |
| TestCase at high | 12 | 166 | 13.86 | 6,544 | 0.30 |
| TestCase at medium | 11 | 76 | 5.59 | 1,764 | 0.31 |

Per request, in Symbiote's features and fixes: xhigh thought 395 tokens (median) against high's
194, and wrote 942 output tokens against 684.

- **A regression to compare like with like.** Fitted on 59 Symbiote features and fixes:
  log(dollars) on log(lines), effort, plan first and kind.
  - xhigh costs **1.73× high at the same size** (95 % interval 1.27–2.36×; R² 0.74).
  - Plan first costs 1.40× (1.05–1.86×).
  - With TestCase's workspaces added (n = 77), medium costs 0.72× high (0.48–1.10×).
- **What xhigh bought, in the proxies the records hold** (features and fixes):

| | xhigh | high |
|---|---|---|
| Workspaces | 36 | 37 |
| Approved twice or more | 1 | 2 |
| A merge check failed | 5 | 5 |
| Median of the person's messages | 1 | 2 |
| Median minutes to the plan | 12.5 | 3.9 |

- **In TestCase's Hive**, the reviewer proved about the same number of defects whatever the
  writer's effort:
  - medium writers: 18 kept findings in 11 workspaces (1.6 each), 19 rounds;
  - high writers: 22 kept findings in 12 workspaces (1.8 each), 22 rounds.
  - The classifier gave medium to smaller tasks, so this is not like for like.

**What each request carried** (`context.mjs`). Each request's cache reads are charged to
everything already in the context, by size; its cache writes to what was added since the request
before. Writers' main conversations, both repositories, $2,104:

| What the context held | Share of the writers' dollars |
|---|---|
| The model's output, as it was generated | 17.4 % |
| The model's earlier output, carried: its text and commands (most edits go through shell heredocs: 4,058 such commands against 1,255 Edit/Write calls) | 15.9 % |
| The model's earlier thinking, carried (Claude Code keeps all thinking) | 11.6 % |
| The model's earlier file contents written by Edit/Write, carried | 4.3 % |
| The start: system prompt, tools, CLAUDE.md, the start prompt (median 46,600 tokens at the first request) | 11.1 % |
| Source code read (`sed -n`, `cat`, Read) | 10.2 % |
| Searches (`grep`, `find`, `ls`) | 5.2 % |
| Tests read | 2.4 % |
| Claude Code's attachments and reminders | 7.9 % |
| Nested CLAUDE.md files (the viewer's is 34 KB; loaded in 75 sessions) | 1.7 % |
| Docs read: plans, journals, area pages, skills, CLAUDE.md, records | 4.5 % |
| Scripts' output | 2.2 % |
| git | 0.8 % |
| **Tests and checks' output: unit, e2e, `pnpm check`, build, job logs** | **under 1 %** |

- The largest request in a workspace: median 385,000 tokens (Symbiote), p90 685,000, max 967,000.
  59 of 91 went past 300,000 and 28 past 500,000. There were 2 compactions in 114 workspaces.
- **Waits past the cache's hour.** After a wait of more than an hour, the next request reprocesses
  the whole context. That happened 59 times (median gap 10 hours), costing $144 (5.7 % of the
  writers' and Nucleus's dollars). V112d's merge-check answer at 12:27 cost $8.39 in two requests:
  697,000 tokens uncached, then the same written again.
- **The plan's context, carried through the build.** In 81 plan-first workspaces it cost $314
  (18.6 % of their $1,686): everything read before the OK, less a 40,000-token handoff, charged at
  each later request. This is an upper bound on what a fresh session after the OK saves, because
  that session would read some of the same files again.

**By phase** (a request's phase by the thread's times; Symbiote):

| Phase | $ | Share |
|---|---|---|
| Plan (start to the plan's report) | 294 | 15.8 % |
| Build (the OK to approval) | 1,472 | 79.1 % |
| After approval (the merge, its fixes) | 95 | 5.1 % |

**By what each request did next** (its first tool call; Symbiote):

| Next step | $ | Share |
|---|---|---|
| Read or search | 735 | 39.5 % |
| Edit code | 231 | 12.4 % |
| Edit tests | 122 | 6.6 % |
| Edit docs | 79 | 4.2 % |
| Run a check or tests | 148 | 7.9 % |
| git | 129 | 7.0 % |
| End the turn | 58 | 3.1 % |
| Other tools | 359 | 19.3 % |

Docs, read and written, are about 9 % of the writers' dollars.

### Where the time goes

Symbiote, 88 workspaces with Claude Code's counters:

| What | Total | Median a workspace |
|---|---|---|
| The model's own time (API) | 42.5 h | 24 min |
| Its tools in the foreground | 41.8 h | 13 min |
| Sessions open | 568.7 h | 167 min |
| To the plan's report (62 plan-first) | – | 5.7 min |
| The person's answer to a plan | 63.0 h | 11.0 min (p90 168 min) |
| The person's reply to a report (146) | 19.9 h within the hour | 5.5 min |
| Approval to landed (52) | – | 6.3 min |

**The writers' own check runs**, from the transcripts (a background run to its notification):

| Run | Symbiote runs | Median | Total | Failed | TestCase runs |
|---|---|---|---|---|---|
| The whole e2e suite | 245 | 3.1 min | 11.5 h | 6 | 1 |
| Some e2e specs | 494 | 0.4 min | 7.1 h | 8 | 4 |
| `pnpm check` | 204 | 1.8 min | 5.5 h | 3 | 26 (0.2 min) |
| Unit tests | 801 | 0.1 min | 2.9 h | 7 | 180 |
| Build or typecheck | 265 | 0.2 min | 1.9 h | 3 | 38 |

The whole suite failed in 6 of the writers' 245 runs (2.4 %), and the merge's check ran it again.

**Merges.**

| | Symbiote | TestCase |
|---|---|---|
| Merge checks (from 4 November) | 73: 43 ready, **21 failed**, 9 to a resolution | 23: all ready |
| Median check | 5.4 min (6.4 h in all) | 0.1 min |
| Branches checked more than once | 14 of 56 | 0 |
| Merges since 1 November that conflicted (replayed) | 17 of 101: `docs/PLAN.md` 11, `docs/area/reviews.md` 4, `packages/viewer/CLAUDE.md` 2, code 2, `docs/JOURNAL.md` 0 | – |

- **Failed merge checks given to the branch's agent:** 13, through Send to the agent. Each had 1–3
  failures in 430–524 tests.
  - In 11 of the 13, the agent showed it was not its branch. The specs they named:
    - `hermes.spec.ts:29` failed 6 of 6 on `main` itself;
    - `settings.spec.ts:1006` failed 5 of 30 on `main`;
    - `hive-pacing.spec.ts:129` depends on the time of day;
    - `issues-start.spec.ts` and `issues-queue.spec.ts` failed in the check and passed on the branch alone.
  - In 2, the branch caused it: a file name that differed only by case, and a test that reached
    `main` after the branch started.
  - The 13 turns cost $23.90.
- **Hive** (TestCase, 23 workspaces, all landed):
  - 60 checks (54 passed, median 7 s);
  - 53 reviews (27 approved, 26 asked for changes, 40 findings kept, none dropped);
  - reviews cost $57.66 (median $0.82, median 1.7 min);
  - median 2 rounds; Hive OKs a writer's plan within 3 seconds.

### What fails and repeats

- **Merge checks fail on tests the branch cannot reach:** 21 of 73 (29 %); at least 11 of the 13
  answered were not the branch's.
- **The writer's whole e2e suite before review:** 245 runs, 6 failures. The merge's check repeats
  it, and in Hive the check after each turn repeats it as well.
- **Waits past an hour reprocess the whole context:** 59 times, $144.
- **The plan's reading is carried through the build:** $314 of carried reads (upper bound).

### Whether AR2's changes held

| AR2 change | Held? | Evidence |
|---|---|---|
| `docs/JOURNAL.md merge=union` | **Yes** | 0 of 101 merges conflicted in it (53 of 148 before); `docs/PLAN.md` is now the most conflicted file (11) |
| Hive's words: run the touched tests, Symbiote runs the whole check | **Partly** | TestCase's writers ran `pnpm check` 36 times in 60 turns (7 s each there); Symbiote's 8 Hive writers ran the whole e2e suite 23 times in 15 turns: this repository's CLAUDE.md asks for it |
| The spike's answer kept | **Yes** | 0 of 11 spikes needed a "commit it" message (4 of 11 before) |
| Who sent a message | **Yes** | 15 merger, 28 `hive.review`, 24 `hive.plan`, 35 Nucleus sends noted and labelled |
| Send to the agent | **Yes** | 13 failed merge checks sent this way; none pasted by hand (14 before) |
| The flaky e2e tests | **No** | 21 of 73 merge checks failed; new flaky or broken specs since AR2 |

## Step 3: trials

### How they ran

- **Replays (trial 1).** Each run was `claude -p` in a fresh clone under `/tmp/ar3-trials/` (on 18 November `/home/anton/ar3-trials/`). The
  clone was at the original workspace's base, had no remote, and had its own
  `SYMBIOTE_CACHE_DIR`.
  - Model, permission mode and MCP: Opus 5.5, `--permission-mode auto` as workspaces run, no MCP
    servers.
  - Each clone keeps only the base's history. The first run's clone also kept the person's later
    `main`, and it read the original's commit subjects there; it is excluded.
  - The prompt was the start prompt Symbiote gave the original workspace, read from its
    transcript. Only its paths changed, and its last paragraph, which names the person's records,
    was replaced by "a replay in a scratch clone".
  - Nothing waited for a person: the replays are the build without the plan's wait. B4 measures
    the plan step itself.
- **The judge, the same for every result and for the original branch:**
  1. the merge's check in a fresh clone (`pnpm install`, `pnpm check`, `pnpm build`,
     `pnpm test:e2e`);
  2. the original branch's own changed test files, copied in and run against the result;
  3. Hive's running reviewer as Symbiote runs it: main's built `hive-review.js` gives the prompt,
     instructions, schema, settings and sandbox; Opus at high. Symbiote's confined rerun of each
     finding was not done.
- **Reviews (trial 2).** Six of TestCase's round-1 reviews were rerun on a fresh clone of the
  reviewed commit, from a prompt rebuilt from the records. The six are 4 that asked for changes
  and 2 that approved. Each was rerun at four settings: Opus high (the recorded setting, again: the
  noise floor), Opus medium, Opus xhigh, and Sonnet 5.5 high.
- **Load and usage.**
  - At most two writers ran at once.
  - The subscription's windows were read before each run, as Symbiote reads them; the reviews'
    loop stopped at 80 %.
  - No run started while the 5-hour window was past 70 %, so the person's own sessions and
    TestCase's Hive kept their room. That held the last jobs for hours on 18 November.

### The replays at a glance

| Case | Today (xhigh) | High | Scoped tests + checker (xhigh) | The merge's check | What the reviewer proved |
|---|---|---|---|---|---|
| B1, a CLI fix (original $3.18) | $4.39 | $2.25, $2.19 | $3.43 | all pass | the same missed case in every clean replay; caught in 3 of 4 |
| B2, a viewer feature (original $6.76) | $8.73 | $4.38 | $6.41 | all pass | the same edge-case defect as in the original, in every one judged |
| B3, a Hive writer's round (original $19.21) | $14.60 | pending | – | pass | 1 defect |
| B4, the build after the plan (original $11.46) | resumed: $8.40 | – | fresh session: $8.71 | resumed pass, fresh **fail** | 3 and 2 defects in hostile-text handling |

Each cell is one run unless two are listed. The spread between two runs of the same arm was
2–20 % (B1 high: $2.25 and $2.19; B1 xhigh: $4.39 and the excluded $3.79).

### B1: a CLI fix (`fix/classifier-own-answers`; the original: Opus at high, $3.18)

| Run | Effort | $ | Wall min | Model min | Requests | Largest request | Thinking | Whole-suite runs | Merge's check | Original's tests | Reviewer (Opus high) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| The original branch | high | 3.18 | – | 6.6 | 62 | 149k | 11k | 0 | pass | – | 0 defects ($0.92) |
| A0, run 1 (saw the answer: excluded) | xhigh | 3.79 | 13.3 | 9.1 | 61 | 170k | 26k | 0 | pass | 40 of 43 | 0 defects ($1.07) |
| A0, run 2 | xhigh | 4.39 | 17.5 | 9.9 | 79 | 186k | 24k | 2 | pass | 40 of 43 | 1 defect ($0.76) |
| A1, run 1 | high | 2.25 | 10.6 | 4.8 | 57 | 113k | 5k | 0 | pass | 40 of 43 | 1 defect ($0.81) |
| A1, run 2 | high | 2.19 | 5.8 | 4.8 | 50 | 115k | 7k | 0 | pass | 40 of 43 | 1 defect ($0.76) |
| A2, run 1 | xhigh | 3.43 (subagents $0.01) | 13.4 | 8.3 | 63 | 155k | 19k | 0 (1 by its checker) | pass | 39 of 43 | 0 defects ($0.53) |

- **The case every clean replay missed.** Hive's answer on an issue adds a label as well as a
  comment, and labels are in the snapshot's hash, so the issue still read as changed.
  - All four clean replays missed it: xhigh twice, high twice.
  - The reviewer proved it in 3 of the 4 (missed in A2).
  - The original branch handled it, in its second commit.
- **A0 run 1 is excluded.** Its clone kept the person's local `main`, and its `git log main`
  showed the original's commit subject "Symbiote's own labels are not the issue's either". It then
  handled the labels.
  - From then on, every clone kept only the base's history.
  - No other run or review looked at later history: 0 such commands in their streams.
- **The 3 failing original tests** in every replay are the original's own choices: an
  `ownLabels` option and its hashes. They are not defects of the replays.
- **The checker subagent (A2)** ran 4 times on Haiku for $0.01. The writer never called the
  explorer.
- **Effort, on the same task:**
  - xhigh cost $3.91 on average (2 runs), high $2.22: 1.76×.
  - The model's minutes: 9.1 against 4.8.
  - The same result in all four: every clean run missed the same case, and every one passed the
    merge's check.

### B2: a viewer feature (V99, `feature/v99-picks-land-readable`; the original: Opus at xhigh, $6.76)

| Run | Effort | $ | Wall min | Requests | Largest request | Thinking | Merge's check | Original's tests | Reviewer (Opus high) |
|---|---|---|---|---|---|---|---|---|---|
| The original branch | xhigh | 6.76 | – | 113 | 239k | 30k | pass | – | 1 defect ($0.62) |
| A0 | xhigh | 8.73 | 36.9 | 141 | 262k | 48k | pass | unit 6 of 7, e2e 12 of 12 | 1 defect ($1.03) |
| A1 | high | 4.38 | 35.7 | 89 | 180k | 15k | pass | unit 7 of 7, e2e 12 of 12 | lost to the restart |
| A2 | xhigh | 6.41 (subagents $0.01) | 33.0 | 114 | 219k | 36k | pass | unit 7 of 7, e2e 12 of 12 | 1 defect ($1.05) |

- **Every version shares one defect.** Picking the symbol that is already selected, after zooming
  out by hand, does not bring it back to a readable zoom. The reviewer proved it in the original
  and in both replays it judged: the brief's own edge case, missed by every writer.
- **Effort:**
  - xhigh cost 2.0× high on the same task, with 3.2× the thinking.
  - High passed all 7 of the original's unit tests; xhigh passed 6.
  - Wall time was the same (36 min): both ran the viewer-check timing runs the brief asks for.
- **The subagent arm:**
  - The writer called the checker twice ($0.01) and the explorer never.
  - It cost 27 % less than A0 at the same effort. It ran the whole check once, through the
    checker, as its words asked.

### B3: a Hive writer's first round on a typical feature (HV5, `feature/hv5-usage-pacing`; the original: Opus at xhigh, $19.21, then Hive's check and an approving review, $3.30)

| Run | Effort | $ | Wall min | Requests | Largest request | Thinking | Merge's check | Original's tests | Reviewer (Opus high) |
|---|---|---|---|---|---|---|---|---|---|
| The original branch | xhigh | 19.21 | – | 183 | 492k | 65k | pass | – | approved in Hive (Opus xhigh, $3.30) |
| A0 | xhigh | 14.60 | 38.3 | 177 | 385k | 53k | pass (e2e 381 s) | unit 25 of 35; the original's 3 new e2e specs fail | 1 defect ($1.39) |
| A1 | high | pending: held by the usage window until 20:00 UTC | | | | | | | |

- The original's own tests fail where its names and pages differ: its Settings and Review tab
  specs look for its own words.
- The reviewer's defect in A0: the usage service waits for a first read only while its copy is
  empty, so a pause can rest on a stale number.

### B4: the build after the plan's OK, in the same conversation or a fresh one (HV9b, `feature/hv9b-issue-classifier`; the original: Opus at high, plan first, $11.46, of which the plan $1.80)

One plan run, then both builds from the same plan and the original's own OK ("Ok,"). All at high,
as the original ran.

- **Resumed:** the plan's session resumed, a fork of it, so both builds start from the same plan.
- **Fresh:** a new session given the start prompt, the written plan and the OK, in its own clone.

| Run | $ | Wall min | Requests | First request | Largest request | Thinking | Merge's check | Original's tests | Reviewer (Opus high) |
|---|---|---|---|---|---|---|---|---|---|
| The plan (shared) | 1.51 | 3.4 | 26 | 31k | 120k | 10k | – | – | – |
| Build, resumed (today) | 8.40 | 32.8 | 117 | 126k | 285k | 22k | pass | unit 198 of 222, e2e 21 of 22 | 3 defects ($1.35) |
| Build, fresh | 8.71 | 30.0 | 109 | 35k | 297k | 24k | **fail**: `pr.spec.ts:24` (4 of 4 alone; passes on the resumed build) | unit 198 of 222, e2e 21 of 22 | 2 defects ($1.06) |

- **The fresh build saved nothing:** +4 % in dollars, within the spread the repeats show. It
  started at 35,000 tokens instead of 126,000, read the code again, and peaked higher (297,000).
- The records' estimate of $314 for carrying the plan's context was an upper bound. On this task
  the reads it saved came back as the fresh session's own reads.
- **The fresh build was not better, and failed the merge's check.**
  - `pr.spec.ts:24` (a review submitted to GitHub) failed 4 of 4 times alone, in a fresh clone and
    in the writer's own once rebuilt. The resumed build passes it.
  - The fresh writer reported the whole e2e suite green, likely on a build older than its last
    commit.
  - The reviewer proved 3 defects in the resumed build and 2 in the fresh one, all in the
    snapshot's handling of hostile text:
    - Unicode tag characters and bidirectional marks kept;
    - an ask's title not held to 200 characters;
    - a tag rebuilt by removing an inner tag;
    - a four-backtick fence never closed.
  - The original's tests fail where its own names differ (`unit 198 of 222` in both).
- Plan plus resumed build: $9.91, against the original's $11.46.
- **A trap in Claude Code's count:** a `--resume --fork-session` transcript repeats the parent's 26
  requests. Claude Code's `total_cost_usd` for the fork ($9.91) counts the plan again; the build
  alone is $8.40.

### Trial 2: the running reviewer's model and effort

Six of TestCase's round-1 reviews, each rerun at four settings on a fresh clone of the reviewed
commit. The first, `feature/geocoding`, ran on 17 November; the other five wait for the usage window (20:00 UTC on 18 November).

`feature/geocoding` (the recorded review, Opus at high, asked for changes with 2 defects):

| Setting | Verdict | Defects proven | $ | Minutes |
|---|---|---|---|---|
| Recorded (Opus high) | changes | 2: "Principală" dropped as a name; "DN6 km." loses its kilometre | 1.38 | 2.3 |
| Opus high, again | changes | 2: hyphenated names not folded (villages, neighbourhoods) | 1.15 | 1.8 |
| Opus medium | changes | 2: an agency's address on its own line taken as the house's | 1.37 | 2.5 |
| Opus xhigh | changes | 3: rooms named "birou"/"oficiu" read as the agency's office; a shared landmark matched to the nearest store; Nominatim sent three words of a street | 2.56 | 6.6 |
| Sonnet high | changes | 2: "Principală" (the recorded review's first); a seller's other phrasings taken as a location | 0.82 | 3.4 |

- **Every setting asked for changes**, and each review proved real-looking edge cases in the same
  geocoder.
- **The defects barely overlap:** 11 findings, 8 different defects (counting a cause found twice in one review once). One review is a sample from a
  larger set of defects, not a proof that none are left.
- **xhigh** found one more defect for 2.2× the dollars and 3.7× the time of the rerun at high.
- **Sonnet** found as many as Opus at high for 29 % less.


## What the records and trials could not show

- **Quality beyond the proxies.**
  - Quality is measured only by:
    - the person's approvals;
    - the merge's check;
    - the reviewer's proven defects (Hive only);
    - the original's tests run on a replay;
    - the person's corrections, which are counted, not read for severity.
  - Nothing measures a change's design, its docs, or what broke later.
  - The effort comparison in the records is not like for like: the person and the classifier gave
    higher effort to work they judged harder. The regression controls for size, kind and plan
    first only.
- **The merger's tokens and dollars.** Its `claude -p` runs keep no transcript. 9 resolutions since
  4 November.
- **The person's own time.** Not recorded:
  - reading a plan or a graph;
  - testing by hand;
  - deciding.

  The records hold only how long the person took to answer.
- **What the subscription actually charged.** Dollars here are list prices. On 18 November the
  trials, with this session and the person's other sessions beside them, took the 5-hour window
  from 4 % to 95 % in 1.7 hours; the week's window went from 28 % to 35 % over both days.
- **Merges before 4 November.** The logs keep 14 days. Conflicts come from `git merge-tree`; check
  times and failures before 4 November are lost.
- **Why the 59 long waits happened.** Most were the person's nights and workdays, not slow agents.
- **Claude Code's idle compaction.** The docs say an idle session past ~200,000 tokens is compacted
  before its 1-hour cache expires. The records show 2 compactions and 59 full rewrites after waits
  past an hour, so it did not happen for these sessions. Why is not known.
- **Codex.** No workspace since 1 November ran Codex.
- **Starknet**, which stayed out (not asked again).
- **The trials are small:**
  - one or two runs per case and arm;
  - three Symbiote tasks and one plan-first task;
  - six reviews at four settings.

  They show direction and size where the difference is large. A difference under about 30 % is
  within the run-to-run spread that the two A0 runs measure.

## Verification

1. **The counts against Claude Code's own:**
   - the transcripts' dollars are 3.1 % under Claude Code's `cost-state` over 139 sessions
     ($2,369 against $2,443);
   - the gap is side requests;
   - V112d's three away summaries account for its whole gap ($6.50).
2. **Every workspace has its transcript:** 91 of 91 and 23 of 23.
3. **The plan's OK.** Hive's OK, labelled from its opening, takes 3 seconds in all 21 TestCase
   workspaces that have one.
   - The first version of `load.mjs` read Hive's OK as the person's and reported a 25-minute wait.
   - It was caught by reading the thread, and fixed before any number here.
4. **Edits.**
   - Shell edits counted as edits after reading 20 commands by hand.
   - Before that, "edit code" was 3.5 % of the dollars instead of 12.4 %.
5. **Failed merge checks:**
   - all 13 sent to an agent were read with the agent's answer;
   - the failing test's name is not always in the output's last lines, so the specs named here are
     those the agents named.
6. **The trial judge.**
   - The reviewer's prompt, settings and arguments come from main's built `hive-review.js`, as
     Symbiote calls them.
   - The original branches were judged the same way first: B1 and B2 pass the merge's check; the
     reviewer found 0 defects in B1's and 1 in B2's.
   - The machine restarted twice, by the person, during the trials (17 November 15:30 and
     18 November 14:56 UTC). `/tmp` went with the first restart, so the runs moved to
     `/home/anton/ar3-trials`. Every number from the first day comes from the runs' own transcripts
     and the lines the runners printed, kept in `coverage/ar3/trials-day1.json`. One review
     (B2, high) was lost and not rerun: its result's clone was gone.
7. **The research.**
   - Every number the ranking rests on was fetched again and quoted from its page: Kim et al., the
     Complexity Trap, Anthropic's research system, Vals, the Opus 5.5 launch, the costs page, the
     C compiler, harness design and Sun et al.
   - The readers' other numbers are reported as they returned them, marked unverified where the
     reader said so.
8. **`pnpm check`** on the branch: the branch changes only `docs/` and `spikes/`.

**Risks**

| Risk | Mitigation |
|---|---|
| A regression on 59 workspaces reads selection as effect | The replays compare efforts on the same task |
| One run per arm | The A0 repeat measures the spread; results are given as runs, not rates |
| The replays run under `claude -p`, not Symbiote's interactive sessions | Same start prompt, model, effort and permission mode; no plan wait. B4 measures the plan step separately |
| Trials load the machine while other workspaces run | At most two writers at once; usage checked before each run; a failed check rerun alone before it counts |

**Decisions** (1190–1193: V112e, planned beside this spike, took 1178–1185 and merged into `main`
on 18 November; 1186–1189 left free):

| # | Question | Decision | Why |
|---|---|---|---|
| 1190 | Which records, up to when | **Both repositories' `symbiote/`, copied at 2026-11-17 13:13 UTC; Claude Code's transcripts from 1 November; Symbiote's logs from 4 November; TestCase in, Starknet out** | The person's answers; the transcripts hold tokens and time; the logs keep 14 days |
| 1191 | What a dollar is (amends 736) | **API list prices per token as in 736, with Sonnet 5.5's cache read at $0.10 and Fable 5.2 at $8 / $40** | AR1's table had $0.20; the transcripts are within 3.1 % of Claude Code's own count |
| 1192 | How a replay is judged | **The merge's check, the original branch's own tests, and Hive's running reviewer as Symbiote runs it; the original branch judged the same way first; a clone keeps only the base's history** | The person's approval cannot be replayed; one clone that kept `main` saw the original's answer |
| 1193 | How an improvement is ranked | **By what it saves a week at the measured rate (dollars, hours, the person's clicks), labelled product default or this repository's setup, with high confidence only when measured and tried** | AR1's method (737), with the trials' confidence added |

## Workspaces proposed

Each is a brief the person can start; none is started.

1. **Effort per role** (product + this repository's config; #1, #8).
   - The Start page's advisor suggests high for writers, xhigh only when the brief asks for it.
   - Hive starts a writer at the classifier's effort, capped at high, and raises it to xhigh for a
     round that follows a failed check or a proven defect (Sun et al.'s escalation; Hive already
     has the verifier). The raise is recorded on the round.
   - This repository: `advisor.claude.effort`, `scout.effort` and `hive.reviewer.effort` from
     xhigh to high, Nucleus at high.
   - Verification: replay B1 and B2 under Hive with escalation; the records' cost per workspace,
     a week after.
2. **A merge check that reruns its failures once** (product; #2). The failing commands' failed
   tests, rerun once:
   - Playwright's `--last-failed`, or vitest's failed files, where the check is one of those;
   - otherwise the whole command once.

   A pass on the rerun lands, with "flaky: N tests passed on a rerun" in the merge's log; the
   same treatment for Hive's check (HV7 proposed it for Hive). This repository fixes
   `hermes.spec.ts:29`, `settings.spec.ts:1006`, `hive-pacing.spec.ts:129` (time of day) and the
   issues specs.
3. **Scoped tests while working** (product start prompt + this repository's `CLAUDE.md`; #3, #6).
   - Normal mode's start prompt gets A2's sentence: run the tests the change touches while
     working, the whole check once at the end.
   - Symbiote offers a `checker` subagent on Haiku that returns only failures.
   - `CLAUDE.md`'s "Verifying a change" says the same, and that a Hive workspace never runs the
     whole e2e suite.
   - The viewer's `CLAUDE.md` is cut down.
   - Verification: B1–B3 replayed with the words alone and with the checker alone, two runs each,
     to split what the 22–27 % came from.
4. **`docs/PLAN.md` without conflicts** (this repository; #5): the index rows generated from each
   plan's own header line by `consolidate.mjs`, or `merge=union` after reading a few merges.
5. **The merger's cost recorded** (product; #9): its `claude -p` runs keep their usage in the
   merge's record, shown with the merge.
