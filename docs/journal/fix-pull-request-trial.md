# Journal: Fix — what the first real pull request showed

[Index](../JOURNAL.md)

## Fix — a request of one's own, a refusal in words, test files counted (2026-12-30, branch `fix/pull-request-trial`)

The person: "i never checked how it works with a github PR hook. Can you set up a repository on my
git, private repo, and let me review one PR made with the review?" Until then `symbiote pr` and the
Action had met only the tests' fake GitHub (finding R5). The trial is a small shop in a private
repository, with the Action on `pull_request` as the guide has it, and a change that adds coupon
codes with mistakes put in on purpose. Reviews were sent to it from Symbiote's page.

**Learned**:
- **GitHub takes only comments from a request's author.** The panel offered **Approve** and
  **Request changes** too, and GitHub answered 422. An agent opens its requests with the person's
  account, so whoever works alone reviews mostly their own. The two are now off there, and a line
  says why (decision 1338, in [V119's plan](../plan/v119-mac-glass.md)).
- **The refusal was shown as GitHub's JSON**, five lines of it. A forge's refusal is now in its own
  words: "Review Can not request changes on your own pull request". What has no words is shown as it
  came.
- **To ask one thing more costs time where it stands in the way.** Asked after the change was read,
  whose the token is made the page open in 3.9 s, not 3.5. Asked meanwhile, it costs nothing.
- **A `test(…)` is no symbol.** The band over the graph counted the test files with a changed symbol:
  1 of 2 on the trial, and 1, 2 and 3 of 2, 4 and 5 on the three merges kept with V118's spike. A
  change to tests alone read "It changes no code Symbiote reads." It now counts the files git lists
  (decision 1339, in [V118's plan](../plan/v118-review-graph-plain.md)).
- **A request that a workflow opens is the bot's**, by GitHub's docs, so the person may approve it. The
  repository has to let Actions open requests, and what the bot does starts no other workflow: the
  Action first runs at the next push. Not seen yet: see Not done.

**Verification**:
- Each test failed first: the refusals and the owner in `forges.test.ts` and `pr.test.ts`, the count
  in `summary.test.ts`, the panel in `pr.spec.ts` on `main`'s build.
- Opening the trial's request, three times each: 3.60 s on `main`, 3.52 s with the fix.
- `pnpm check`'s parts pass, all 5,340 unit tests among them. In a run before, one failed:
  `hive-request-merged-mid-rounds.test.ts` read its stand-in's log while a line was being written.
  Alone it passed 4 of 4.
- `pnpm build`, and the browser tests, the viewer's 707 and the nexus's 41, on the Chromium this
  machine has (1248, not Playwright's own 1255). The panel was looked at in dark and light.

**Not done**:
- The Action has not run on GitHub. From 16:32 UTC that day its jobs waited there and none began, this
  repository's CI among them, while seven other projects' began within 18 s. The Action's script, run
  here on the trial's request without posting, failed as it should on the error it found, and wrote the
  summary and the graph.
- So nobody has yet reviewed a request that the bot opened, with the Action's comments on it.
- Seen, not changed: the Action's comment on a removed function does not say where it is still used,
  and its review does not say that `symbiote pr <n>` opens the change.

Merged into main (2026-12-30).
