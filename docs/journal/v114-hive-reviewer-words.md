# Journal: V114 — The running reviewer's words, thinking and calls in the Thread and Run tabs

[Index](../JOURNAL.md) · [Plan](../plan/v114-hive-reviewer-words.md)

## V114 spike — what the review logs hold (2026-11-19, branch `feature/hive-reviewer-words`)

Read the 115 review logs on this machine: this repository's `symbiote/hive/`, the Hive spikes'
scratch repositories and the caches' Hive records.

**Learned**:
- **The logs are small where it matters**: up to 70 KB a file, nearly all of it the install's and
  reruns' output; the reviewer's own lines are at most 97 in one log, under Live's 400.
- **Thinking is rare**: 25 thinking lines in 19 of 115 logs, beside 1,732 calls and 228 messages.
  Claude Code often leaves it out.
- **No call ids**: a `result` line follows its `tool` line; calls run at once answer in order.
- **The log stream never ends**: `streamLog` reads a finished log again every 250 ms while the page
  holds it. Reading every round's log through it would hold one connection a round.
