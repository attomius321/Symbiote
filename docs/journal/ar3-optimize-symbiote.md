# Journal: AR3 — How to make Symbiote's agents better, faster and cheaper (spike)

[Index](../JOURNAL.md) · [Plan](../plan/ar3-optimize-symbiote.md)

## AR3 plan — research, the records since AR1, trials (2026-11-17, branch `spike/ar3-optimize-symbiote`)

The brief asked for three steps in order: published practice first, then the records since AR1,
then trials on the top hypotheses. The plan named the trials' cost before any run: about $160 at
list prices and 6–10 hours of Opus. The person agreed to it, to reading TestCase's records, and
left the trial agents' confinement to me.

- The records since 1 November turned out to be larger than AR1's in two ways:
  - 46 xhigh and 43 high workspaces in this repository, the first sample large enough to compare
    efforts;
  - TestCase's 23 autonomous Hive workspaces with 53 running reviews, where Symbiote's own Hive
    use stopped on 2 November.
- ID and decisions: AR3 is free on every branch. The highest decision on `main` and on
  `feature/v112e-live-page` is 1177. V112e is planning beside this spike, so AR3 takes 1190–1193
  and leaves room.

## AR3 spike — where the money and the time go, and what to change (2026-11-17)

What was learned, in the order the brief asked.

- **The research.**
  - The published evidence agrees with Symbiote's shape: one writer per goal, a reviewer that runs
    code, deterministic checks.
  - It disagrees with its settings:
    - Opus 5.5's default effort is medium;
    - escalating effort after a verified failure matched fixed top effort at lower cost;
    - teams cost 1.8–5.1× for one significant gain in four.
  - The readers were Sonnet subagents. Every number the ranking uses was fetched again and quoted.
- **The records.**
  - The writers' main conversations took 82 % of $2,546.
  - Half of a writer's dollars is context it carries forward: its own earlier output (32 %) and
    code it read (18 %). Test output is under 1 %.
  - So the brief's first hypothesis was half right. Shell output does fill the conversation, but
    it is the reading, not the checks' output, that costs. The checks cost time: 29 h of the
    writers' own runs, and 21 of 73 merge checks failed, mostly on tests the branch could not
    reach.
- **The effort question AR1 could not answer.**
  - The records: xhigh is 1.69–1.73× high at the same size (n = 59).
  - The trials: 1.76× and 2.0× on the same tasks, the same checks passed, the same defects proven.
- **The trials changed two conclusions the records suggested:**
  - a fresh build session after the plan saved nothing (+4 %) and failed its check;
  - the explorer subagent was not used.

  What did save was the plainest instruction: scoped tests while working and one whole check at
  the end, through a Haiku checker (−22 % and −27 %).
- **The reviewer** proved the defect every clean B1 replay missed, in 3 of 4. On one TestCase
  commit, five reviews agreed on the verdict and proved 8 different defects.
- **Traps:**
  - A clone of the person's repository keeps `main`, which holds the original's answer. One
    replay read its subjects, and is excluded.
  - A `--resume --fork-session` transcript repeats its parent's requests, so Claude Code's own
    total counts the plan twice.
  - Reboots wipe `/tmp`: trials belong under the home folder.
  - Symbiote's logs keep 14 days.

How it was verified:

- transcripts against Claude Code's own `cost-state` (3.1 % apart);
- 91 of 91 and 23 of 23 workspaces matched to their transcripts;
- the 13 failed merges read with each agent's answer;
- every judged result put through the same merge check, the original's tests and Hive's own
  reviewer code, the originals included.

Not done:

- B3 at high and five of six review reruns. They wait for the usage window, which the trials took
  to 95 % on 18 November.
- One review lost to a restart.
