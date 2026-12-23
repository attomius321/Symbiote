# Journal: Fix — six unit tests that failed only on macOS

[Index](../JOURNAL.md)

## Fix — a folder named as a file, a race and a `sed` option (2026-12-23, branch `fix/macos-unit-tests`)

CI run 51294934569, the first with V119 on `main`, failed six of 4,818 unit tests on macOS and none
on Ubuntu. V119 changed none of the code at fault.

**Learned**:
- **`events.test.ts` (1 test): the product's fault, on Linux too.** The stream's `touched` event
  names the files a page reads beside the parts. It also named a folder under `symbiote/activity/`,
  `threads/` or `hive/`. macOS reports a folder when a file in it changes, and Linux reports a
  folder when it is made. No page reads a folder, so nobody saw a wrong page. `touched` now names
  `.json` and `.jsonl` files only.
- **`issue-classifier.test.ts` (1 test): a race in the test.** It expected 0 of the 37 hostile
  issues done when the run had just started. The run goes on beside that read, and 12 were done on
  CI's Mac. The test now holds the answers until it has read the start.
- **`mark-merged.test.ts` (4 tests): the test's own command.** `sed -i 's/…/'` works with GNU's
  `sed`. macOS's takes the word after `-i` as the backup's ending. `-i.bak` is one word to both.

**Verification**:
- `events.test.ts`: a new test makes a folder and then a file in it. Before the fix it failed on
  Linux with the folder named beside the file, as on the Mac.
- `issue-classifier.test.ts`: with the start's read slowed by 200 ms, the old test failed (37 done)
  and the new one passed.
- macOS: CI's run on this branch.

Merged into main (2026-12-23).
