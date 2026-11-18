# Journal: Fix — Wider side panels; Alpha Ceph's card names its page Alpha Ceph

[Index](../JOURNAL.md) · [Plan](../plan/fix-small-fixes.md)

## Fix — the sidenav 400 px, every side panel 40 px wider, Alpha Ceph by its name (2026-11-18, branch `fix/small-fixes`)

Asked: the side navigation and the side containers a little wider, and Alpha Ceph's card on Live
said "Nucleus" under its name (a screenshot). After the first plan the person widened it: every
side panel a little wider, the sidenav 400 px at first ("way too small").

**Learned**:
- **The test kept the bug.** Live's card of a participant gets its page's jump from a fixed table;
  Alpha Ceph's said "Nucleus". The card's title and the jump's icon follow Hive mode (682), the
  label did not, and `test/live-card.test.ts` asserted "Nucleus". The jump now takes the card's
  name.
- **A flat 400 px sidenav breaks 1,440 × 900.** It leaves 1,040 px of main area. The whole e2e
  suite failed 28 of 544: a workspace's changes and its head's figures hide under 1,100 px, Git's
  details go under the rows under 1,040, Start's goal fell to 554 px. Those breakpoints were set
  for the main area a 1,440 window had. The default keeps the main area 1,100 px instead:
  `clamp(260px, 100vw − 1100px, 400px)`, 400 from a 1,500 px window (the person's is 2,560), 340
  at 1,440, 260 at 1,360 and under. Dragging is as it was.
- **Between 1,360 and 1,500 px the sidenav takes the window's growth.** The main area stays 1,100:
  a test that widened the window from 1,440 to 1,500 to resize a terminal saw no resize.
- **Live lays out by the canvas's width.** At 2,560 the canvas is 180 px narrower, and HV12's
  first folded chip at 13:11:45 then sits on its own wire. Hovered, its route lights, and React
  Flow draws a lit route that ends at a station (a child node at 1) at z-index 3, over the chips'
  layer at 2: the trace took the pointer from the chip and the hover card came and went (none in
  20 samples over half a second; 20 of 20 with `main`'s widths). The chips are at 3 now, after
  the edges in the page, so over every edge; the region labels' node at 3, over the chips as
  before.
- **A pan that ends at a point of the window moves with the layout.** `live-card.spec.ts` started
  a drag 900 px into the canvas and ended it at x 1,000 of the window: 172 px left on `main`,
  312 px once the sidenav was 400, and the group to pick went under the sidenav. The pan is now
  100 px right of where it starts.
- **Start's run column is not a side panel.** At 420 px it narrowed the brief's goal under the
  640 px its test asks at 1,440; it stays 380.

**Fixed**: the sidenav 400 px at first where the main area keeps 1,100 px (decision 1194,
supersedes 875); every other side panel and side card 40 px wider (1195, supersedes 885's and
887's widths): the diff's sidebar 360 and detail panel 376, a workspace's changes 340, Git's
branches 300 and details 400, Settings' list 310, Skills' list 320 and a skill's checks 340, the
Monitor's list 400, Issues' list 480, the Overview's second column 380, Live's card 480 beside the
canvas and 440 over it. Live's Alpha Ceph jump by the card's name. Live's chips over a lit route.

**Verification**: tests first. The unit test of Alpha Ceph's jump failed on `main`'s code ("Nucleus"
for "Alpha Ceph"); a Hive-off case expects "Nucleus"; `live-card.spec.ts` picks Alpha Ceph on the
canvas and finds the link by that name. The new `e2e/side-panels.spec.ts` failed on `main`'s widths
(the sidenav 260 for 400, Git's branches 260 for 300, Settings' list 270 for 310, the Monitor's list
360 for 400); the specs that held the old widths hold the new ones, and Issues' list and Live's card
are measured for the first time. `live-card.spec.ts`'s hover test failed in 3 of 5 runs before the
chips' layer moved, and passed after. `pnpm check` passed (308 files, 4,331 tests); `pnpm test:e2e`
passed (544 viewer, 32 nexus). Screenshots of Overview, Git, Settings, Skills, Monitor, Start, a
workspace and a diff at 2,560 × 1,440 and 1,440 × 900, both themes: nothing cut or crowded. Not
checked: a person's own window between 900 and 1,500 px beyond the e2e's 1,440 and 920.
