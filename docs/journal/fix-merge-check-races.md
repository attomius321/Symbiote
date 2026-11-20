# Journal: Fix — the merge check's two e2e failures

[Index](../JOURNAL.md)

## Fix — two e2e failures of a merge check, two product races (2026-11-19, branch `spike/normal-live-design`)

The merge check of `cca488a` (the normal-mode Live spike: `spikes/` and `docs/` only) failed two
e2e tests out of 559. Both passed 5 times of 5 alone on the branch, and 10 of 10 under 40 CPU
burners: neither the branch nor plain load caused them. The person asked for them fixed. Each was
a race in the product, not in the test.

**Learned**:
- **A clean-up said "stopped".** `workspaces.spec.ts:1197`: the status bar read "Add a half
  function stopped: Its branch is gone" instead of "Cleaned up …". `clean` deleted the branch,
  removed the documents, and only then wrote the record finished. A workspaces read in between
  (the stream reads on any trigger) found an open workspace with no tip, which `workspaceNext`
  calls "Its branch is gone", and the page's transition notice said so after the clean-up's own
  message. A person sees the same. Now the record is written finished before the branch is deleted
  (and written open again if the delete fails, as before). The list reads the records before the
  refs, so a clean-up between the two could still show it: a branch missing from the refs has its
  record read again, and is left out once finished.
- **A file viewed early was unmarked.** `review-progress.spec.ts:187`: after a click on
  `src/shapes.ts` and `v`, "0 of 3 files viewed" for 15 s. `useReview` sets the marks to none when
  the graph is ready and loads the saved review; `v` pressed before it arrived was overwritten by
  it. Worse, the person's save held only their mark and replaced the saved marks on the server.
  Drafts already had the guard (`withEarlyEdits`, fix-ci-green); marks now have
  `withEarlyMarks`: the saved marks with the early ones, saved again with both. A late graph or an
  answer of "analyzing" did not reproduce it (the file row is not clickable before the graph);
  holding the saved review's `GET` did, every time.
- **A test's hook between two git calls must be reset** in `afterEach`: the hook that made a
  branch delete fail reached the next test in the file.

**Verified**: three CLI tests (the record finished before the branch is deleted; open again when
the delete fails; a clean-up between the list's two reads lists nothing), two failing before the
fix; `withEarlyMarks` unit tests; an e2e test that holds the saved review's load while `v` is
pressed, with an older mark saved (it showed "1 of 5" after the load before the fix, "4 of 5"
after); `workspaces.spec.ts` and `review-progress.spec.ts` in full (57 passed); `pnpm check`,
`pnpm build`, and `pnpm test:e2e` in full (560 viewer and 32 nexus tests passed).

Merged into main (2026-11-19).
