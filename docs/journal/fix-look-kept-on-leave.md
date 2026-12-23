# Journal: Fix — a page opened right after a background was picked came with the one before

[Index](../JOURNAL.md)

## Fix — the look is read after the changes asked for before it (2026-12-23, branch `fix/look-kept-on-leave`, from `fix/macos-unit-tests`)

V119's `look.spec.ts` "the sidebar is glass over the picture…" failed once in a whole run of the
viewer's browser tests, and passed 40 of 40 alone. It picks "None" and opens another page at once.
That page came with the glass.

**Learned**:
- **The server wrote changes in order, but read beside them.** `appearanceIn` (`packages/nexus`)
  queues its writes. A page's look was read from the file while the change just asked for was
  still being written. The pick was kept all the same: the next load, or the window's next focus,
  showed it. A read now waits for the changes asked for before it.
- **The save does not need to outlive its page.** Closing the page right after a pick kept all 60
  picks, with and without `keepalive`, so the save stays an ordinary request.

**Verification**: two new tests, both red before the fix.
- `appearance.test.ts`: a read right after two changes gave the look before them.
- `look.spec.ts`: a pick and a new page in one step. The page after "Sea" was wrong in 8 of 8 runs
  before the fix. After it, all five picks were right in 8 of 8.

## Fix — Hive's folded question: its last frames are checked in the page, not in pictures (2026-12-23, the same branch)

The whole run for the fix above failed `hive-pages.spec.ts` "the question is never drawn again once
it folded", once, at 1,700 ms only.

**Learned**:
- **Two pictures of a still page can differ under load.** With 24 runs at once, 33 colour values
  differed, by 7 of 255 at most, in a strip 3 px wide at a field's edge. From 1,550 ms on, the
  question and the arrival's layers are out of the page, so the test compared the page with itself.
  It now checks there that they are gone, and compares pictures only before.

**Verification**: with 24 runs at once, 13 and then 12 of 24 failed before, and 24 of 24 pass after.

## Fix — the contrast test reads the graph once it stands (2026-12-23, the same branch)

CI's run 51302026053 on `main` failed `legible.spec.ts` "a review, its files, its graph…, light":
one name at 1.66:1.

**Learned**:
- **A pick slides the canvas.** The picked name moved 40 px in about 260 ms, in 6 of 6 runs. The
  test read where the words stand and then took its picture, so on a slow machine it measured the
  name where it no longer was. It now waits until the canvas stands. The name's contrast is right.

**Verification**: the slide measured frame by frame; the failure itself was not reproduced here.

Merged into main (2026-12-23).
