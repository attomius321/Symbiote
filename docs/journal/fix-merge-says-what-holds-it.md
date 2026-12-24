# Journal: Fix — a queued merge says which stopped merge holds it

[Index](../JOURNAL.md)

## Fix — a held merge read as one about to go (2026-12-24, branch `fix/merge-says-what-holds-it`)

A merge that waits for the person holds every later merge into the same branch, on purpose
([the queue fix](fix-merger-queue-wrong-behaviour.md)). The held merge's page did not say so. Its
toolbar said "It waits its turn. 1 merge goes first.", as while that merge is at work, and the guide
did not mention it either. It was found while the merger was drawn for the person.

Now the inspector and the toolbar's panel name the merge that holds it and why it stopped, such as
"Held by agent: it waits to be landed." The merger itself does not change.

**Learned**:
- **`ready` is two states to a reader.** An entry whose check passed is `ready` for a moment before
  it lands by itself, with no `message`. One that waits for **Land** always has a `message`: no
  check to run, or git refused. `heldBy` counts only the second, or its words would flash at every
  landing.

**Verification**:
- Four unit tests failed before the change and pass after it. A browser test queues two branches in a
  project without a check: the second names the first, and goes on once the first lands.
- `pnpm check`'s parts: 5,347 unit tests pass, lint and types too. The build passes.
- The viewer's browser tests: 688 pass and 2 fail; the nexus's 38 pass. Both failures come and go on
  `main` as well: `find.spec.ts:112` (a row 1 px off, 6 of 10 runs there) and `legible.spec.ts:160`
  (To Check's **Stop**, a contrast of 3.69:1, 1 of 24 runs there and 1 of 24 here).
- They ran on Chromium 1248, which this machine has, not on the 1255 that Playwright now asks for.

**Not changed**: the held merge's row in the sidebar still says "Queued into main".
