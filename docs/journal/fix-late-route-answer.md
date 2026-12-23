# Journal: Fix — a browser test's late answer failed the test after it

[Index](../JOURNAL.md)

## Fix — V119's "a long name…" test drops its request handler before it ends (2026-12-23, branch `fix/late-route-answer`)

The first CI run with V119 on `main` (51294934569) failed one of its 675 viewer browser tests, on
Ubuntu with Node 24. It named "a done row's bin cleans it up…", but the error was in the handler of
the test before it, "a long name leaves the toolbar's middle its few words, whole". No product code
changes.

**Learned**:
- **A handler that calls `route.fetch()` on a polled address can outlive its test.** The page reads
  `/api/workspaces` again and again. When the test ends with an answer in flight, Playwright raises
  "route.fetch: Test ended", and the list printer can put it on the test that runs next. Such a test
  ends with `page.unrouteAll({ behavior: 'ignoreErrors' })`.

**Verification**: with 40 requests sent as the test ends, it failed 2 of 2 runs with CI's error
before the fix, and passed 5 of 5 after it. All 54 tests of `workspaces.spec.ts` pass.

**Not fixed here**: the same run failed six unit tests on macOS, in code V119 did not write.
- `mark-merged.test.ts` (4 tests): its command is `sed -i 's/…/'`, which macOS's `sed` reads
  differently.
- `events.test.ts` (1): macOS also reports the changed file's folder.
- `issue-classifier.test.ts` (1): it expects 0 of 37 done, and 12 were done already.

Merged into main (2026-12-23).
