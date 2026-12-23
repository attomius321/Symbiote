# The 18 bugs, one by one

`tools/prove/bugs.mjs` lists them by a rule. In each change only the lines that the fix later changed
were broken, with the unit and browser tests of that day. Then each fix was read, to see which code was
at fault: a fix also changes lines beside it. That part is a judgement, made after the runs.

| Fix | What was wrong | The code at fault |
|---|---|---|
| `e594219b` | A call of Alpha Ceph's own process did not wait for Nucleus to follow a switch of Hive | **Marked**: `server.ts:174` |
| `45dd6fd8` | A closed issue could be started again | **Marked**: `issue-start.ts:233–234`, which read the issue and left its state out |
| `c7278912` | A stopped workspace that went on did not say so on its issue | **Marked**: `hive-round.ts:139`, the condition that left the event out |
| `447db222` | Symbiote's own labels counted as the issue's | **Marked**: `issue-snapshot.ts:152` |
| `42ac79a5` | On macOS a change made before the watch was reported too, or under a wrong path | **Beside it**: the path's line was held, the lines after it were not |
| `65b6c50d` | Nothing could wait for the loop that reads Codex's activity | **Beside it**: the loop was held, `page-agent.ts:491` before it was not |
| `856c19b0` | Hive was turned on for every repository at once | **Beside it**: `hiveOf` was held, one of its callers was not |
| `4d255fee` | A program's last output was lost | **Beside it**: the exit's line was held, the error's lines before it were not |
| `ffe2e2e7` | A writer that had just been resumed was taken for one that asks | Held: the case was missing |
| `464030cb` | A review that quoted the sandbox's error was taken for that error | Held: the case was missing |
| `ec15d903` | A message that starts with "-" was read as an option | Held: the case was missing |
| `4a78995d` | A new file opened as a diff against nothing | Held: the case was missing |
| `7244b517` | A start prompt was not clear that its worktree was ready | Nothing to break: words |
| `c25a74a2` | Git reads took a lock that others wait for | Nothing to break: a variable that was not set |

Four of the 18 were not bugs of the change that the rule names:

| Fix | Why not |
|---|---|
| `c4dd128e` | The fix `42ac79a5` brought this one in |
| `4bb200e7` | Other agents had the gap before. The change's own list was right |
| `ec231263` | The help's words were right when written. A later change made them wrong |
| `d262bdd1` | A new wish, not a bug |

In the runs for `42ac79a5`, `65b6c50d` and `856c19b0` some browser tests failed with nothing broken,
because they need a git identity. They were run again with one, and noticed none of these breaks.
