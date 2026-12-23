# Journal: Fix — the way back, toolbars in the picture's colour, Hive without a colour of its own

[Index](../JOURNAL.md)

## Fix — three things V119's window did not do on every page (2026-12-23, branch `fix/settings-back`, from `main`)

The person: "i don't like the back of the settings page", then "the back problem is everywhere…in the
review page..and other pages..also the header of some pages is not applying the theme..is raw gray",
then "i also don't like the accent color of Hive mode". Asked which "back" they meant, the button or
the background, they picked the button's place. Decisions 1292–1294, in
[V119's plan](../plan/v119-mac-glass.md).

**Learned**:
- **An arrow beside a name reads as "out of this name".** ‹ stood beside "Checks" and left Settings
  whole; its tooltip said "Back". The same arrow alone stood in nine places. The way back is now one
  part, `BackButton`, which always says where it goes. In Settings, a review and a comparison it
  stands over the page's own list, where the project's name is on the other pages.
- **Settings passed over nothing.** With `s` pressed in a section, Back went to that section first.
  `wayOutOf` (`shell/pages.ts`) reads the tab's addresses and passes over Settings' own.
- **A blur shows what is under it, and under it was the page.** Where a page scrolls under its toolbar
  (the Overview, Settings, New Workspace, an issue, a workspace's Brief and Activity), the toolbar lay
  over the page's ground, 90 % solid. It was 26, 30, 37 over Aurora and 26, 31, 38 over Canyon. The
  other toolbars were 20, 25, 36 and 20, 33, 45. In glass that ground now begins under the toolbar,
  which is 25, 34, 47 over Canyon.
- **An accent that is also the error's colour says nothing.** Hive's red filled the buttons, links and
  usage bars beside the one row that had really stopped. Hive's look is now the word Hive, in the
  person's accent. The question's art keeps its drawing: its metal is neutral, and the accent lights it.

**Verification**:
- `look.spec.ts` compares the toolbars of six pages with Git's, over two pictures, in both themes, at
  1,440 and 1,100 px. Without the rule in `glass.css` it fails on the Overview, Settings and New
  Workspace.
- `shell.spec.ts`: the way back over the list, on the toolbar while the list is hidden, in a narrow
  window, and out of Settings in one click after two sections.
- `hive.spec.ts`: a purple accent stays purple in the question and in Hive mode.
- Looked at in dark and light, in the app's own frame, at 390 to 2,560 px and with large text.
- `pnpm check`'s parts (4,822 unit tests), `pnpm build` and the nexus's 41 browser tests pass. Of the
  viewer's 679, 677 passed in the last whole run. Two waits ran out in it, with three suites at once: an
  app window that opened late, and a commit shown after 564 ms, over the 500 ms limit. Alone, each
  passed 5 of 5.
- **A test of contrast failed by chance.** A notice goes after 6 seconds. When it went between the
  reading of its words and the picture, `legible.spec.ts` measured the bare white screen: 1 run in 8. It
  now holds the notice open and reads it on purpose: 24 of 24.

**Not done**: the pictures in the README and the guides still show the arrow alone and Hive's red. The
browser tab's icon is still the crimson S while Hive is on (decision 616, asked for by the person).

Merged into main (2026-12-23).
