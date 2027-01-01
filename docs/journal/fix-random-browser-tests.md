# Journal: two browser tests that failed at random on GitHub

[Index](../JOURNAL.md)

## Fix — two browser tests that failed at random on GitHub (2027-01-01, branch `fix/random-browser-tests`)

Both tests passed here and failed now and then on GitHub. Each one had found a fault of Symbiote's.

| The test | On GitHub since 20 December | The fault |
|---|---|---|
| The projects window's `look.spec.ts`, "a look chosen in a Symbiote is the window’s…" | Hung 3 times in its clean-up | `symbiote view` went on running after Ctrl+C while a browser held a connection it had not used |
| The viewer's `look.spec.ts`, "a background picked as the page is left is on the next page" | Failed 4 times | The next page came with the background from before the pick |

**The server that did not end**:

- **Why**: a browser opens spare connections ahead of what it will ask for. Node 22 and 24 count such a
  connection as busy, and a closing server waits for it as long as the browser holds it. Node 26 does
  not. A connection with half a request on it holds the server on every Node.
- **Now** a closing server drops each connection without a whole request on it. The answers under way get
  2 seconds, and are cut after that.
- **Measured** on Node 24.14: 24 of 60 runs hung before, and 36 of 36 pass now. With Node 26 none of 30 had
  hung. GitHub has Node 22.24 and 24.24, and the source of both counts connections the same way.

**The pick that the next page lacked**:

- **Why**: the pick and the next page leave the browser at the same moment, and the page can reach the server
  first. The server then writes it with the look before the pick.
  [The fix of 23 December](fix-look-kept-on-leave.md) put the server's reads behind its writes, which
  cannot help there. The pick itself was always kept.
- **Now** the page leaves each pick in the tab's storage for 10 seconds, with the look that it replaced. The
  next page makes the pick again before its first paint, where it still has what the pick replaced. Any
  other value was chosen since, and stays.
- **Measured** on two cores: 8 of 18 runs failed before, and 24 of 24 pass now. The test now reads the picture
  that the page shows, where it read what the server had written. A second test has the page always come
  first. It failed 4 of 4 times before, and passes 8 of 8 times now.

**Learned**:

- **A fault that only GitHub shows can be the Node version's.** This machine has Node 26, GitHub 22 and 24. The
  same test had run 180 times here without a hang. On Node 24 the first 60 runs showed it.
- **A page that is left hears its requests fail, though the server has them.** So it was 25 of 25 times in a
  page that listens for its own closing, with `keepalive` and without. The pick's save then took the pick
  back, for the next page too. A page that is left never gets to its next task (0 of 100), so the save now
  waits for that before it takes anything back.
- **A pick can be answered and still be missing on the next page**, which was written before and is on its
  way. The first version cleared a pick once it was answered, and failed as often as `main`. Its unit tests
  had passed, as they held the same wrong idea. Only the browser showed it.
- **One failed clean-up step kept the later ones from running.** Eight servers of the hung runs were still on
  this machine half an hour later. The projects window's specs now run every step. A server that has not
  ended 10 seconds after Ctrl+C is killed, and the test names it.

**Verification**, on Node 24:

- 12 new unit tests and one in the browser. The main case of each fault was red before its fix. Each of 12 new
  lines was taken out in turn, and a test noticed every time.
- `pnpm check`: 5,720 unit tests pass and 14 are skipped, which need a browser that this machine lacks. Lint,
  types and format are clean.
- All 732 browser tests of the viewer pass, and all 41 of the projects window. No server was left running.
- `symbiote view` ends 10 to 16 ms after Ctrl+C, on Node 24 and 26, with a spare connection open and with half a
  request.

Not verified:

- Another browser than Chromium.
- Whether the spare connection also explains a server of the app's that outlived a killed app on GitHub, once,
  on 24 December. That test passes 10 of 10 times here with and without the fix.

One case is left open. Another window may put the old background back within the 10 seconds. The next page here
then shows the pick until its window gets the focus again.

Merged into main (2027-01-01), after [what the night's fixes left open](fix-hive-night-gaps.md). The two
change no code in common. GitHub had checked this branch before, and all three jobs passed: 5,706 unit
tests in each Ubuntu job and 5,655 on macOS, 731 of the viewer's 732 browser tests, with one skipped, and
the projects window's 41. Both branches together were checked here on Node 24 before the push: 5,733 unit
tests pass and 14 are skipped, and all 773 browser tests pass.
