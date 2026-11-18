# Fix — Wider side panels; Alpha Ceph's card names its page Alpha Ceph

[Index](../PLAN.md) · Found by the person, on Live's card of Alpha Ceph (a screenshot)

**Status:** ready for review on branch `fix/small-fixes` (built 2026-11-18).

**Kind** fix · **Branch** `fix/small-fixes` · **Size** S · **Depends on** V93, V112d, V112e

## The brief

**What happens**: "Let's make the default side navigations and container a little big in
width... and also Alpha ceph says Nucleus under it... it is Alpha Ceph."

**Done when**: a test that fails today passes, and `pnpm run check` passes.

**The person's correction to the first plan**: not only the sidenav and Live's card: "every side
panels... should be a little bigger, the sidenav is way too small - make the default 400px."

## Reproduced

- **The name.** The screenshot is Live's details card of the Alpha Ceph participant in Hive mode:
  the title "Alpha Ceph", under it a link chip "Nucleus" with the Hive Mind's icon. The chip is
  the card's jump to `/nucleus`, from a fixed table in `live/live-card.ts` (`PAGES.alpha`,
  `label: 'Nucleus'`). The title (`words.name`) and the icon (`NucleusIcon`, by `useAlphaCeph`)
  follow Hive mode (decision 682); the label never did. `test/live-card.test.ts` asserted the
  label "Nucleus", the bug kept by its own test.
- **The widths.** The sidenav is 260 px at first (decision 875). The other side panels at first:
  the diff's review sidebar 320, its detail panel 336 (887), a workspace's changes 300 (885),
  Git's branches 260 and details 360, Settings' list 270, Skills' list 280 and a skill's checks
  300, the Monitor's list 360, Issues' list 440, the Overview's second column 340, Live's details
  card 440 beside the canvas and 400 over it.

## Design

- **The name**: the participant's jump to its page takes the card's name, `words.name`: "Alpha
  Ceph" while Hive is on, "Nucleus" once it is off (V112e's 1182), as the sidenav names the page.
- **The sidenav**: 400 px at first, the person's number, where the main area keeps 1,100 px:
  `clamp(260px, 100vw − 1100px, 400px)`. A window of 1,500 px or more (the person's 2,560) gets
  400; 1,440 gets 340; 1,360 or less 260, as before. The drawer under 900 px is 400 px or 85 % of
  the window. Dragging stays as it was (180–480 px, the main area keeping 480).
- **Every other side panel and side card**: 40 px wider at first. Each keeps the limits it had.

| Panel | Before | Now |
|---|---|---|
| Sidenav | 260 | 400 (340 at 1,440, at least 260) |
| Sidenav's drawer, under 900 px | min(260, 85 %) | min(400, 85 %) |
| Diff's review sidebar | 320 | 360 |
| Diff's detail panel | min(336, 36vw) | min(376, 36vw) |
| A workspace's changes | 300 | 340 |
| Git's branches | 260 | 300 |
| Git's details | 360 | 400 |
| Settings' list | 270 | 310 |
| Skills' list | 280 | 320 |
| A skill's checks, beside it | 300 | 340 |
| The Monitor's list | 360 | 400 |
| Issues' list | 440 | 480 |
| The Overview's second column | 340 | 380 |
| Live's details card, beside / over the canvas | 440 / min(400, 45 %) | 480 / min(440, 45 %) |

## Measured on the first build

A flat 400 px sidenav leaves 1,040 px of main area in a 1,440 × 900 window. The whole e2e suite
at 1,440 then failed 28 of 544 tests, most of them pages switching to their narrow layouts:

- a workspace's changes and its head's figures hide under 1,100 px of workspace (they hid in
  every workspace at 1,440);
- Git's details go under the rows under 1,040 px of body;
- Start's brief narrowed to a 554 px goal (its test wants more than 640);
- the Overview's two columns are a media query at 1,340 px of window, written for a 240 px
  sidenav: two columns in 1,040 px of main area.

Lowering each of those breakpoints would have cramped every page at 1,440 for a width the person
asked for on a 2,560 px window. The default keeps the main area 1,100 px instead (above), the
width those breakpoints were set for, and the person's window gets the full 400.

Start's run column (380 px) was widened at first and put back: it is the form's second column, not
a side panel, and 40 px more took the brief's goal under 640 px at 1,440.

## Found on the way: a lit route over its own chip

At 2,560 the canvas is 180 px narrower (1,648 px against 1,828), and Live lays its routes out by
the canvas's width. HV12's first folded chip at 13:11:45 then sits on its own wire. Hovered, its
route lights and React Flow draws that edge at z-index 3 (a route that ends at a station, a child
node at 1, is drawn above it); the chips' layer was at 2. The lit trace took the pointer from its
chip, the chip's leave cleared the hover, and the card came and went: no card 20 times out of 20
in the half second after a hover, against 20 out of 20 with `main`'s widths
(`live-card.spec.ts`'s hover test failed in 3 of 5 runs). The chips' layer is now at 3, after the
edges in the page, so over every edge; the region labels' node goes to 3 with it, over the chips
as before.

## Decisions

| # | Question | Decision | Why |
|---|---|---|---|
| 1194 | The sidenav's width at first (supersedes 875) | **400 px where the main area keeps 1,100 px, never under 260 (340 at 1,440); the drawer 400 px or 85 % of the window; dragging stays** | The person's number ("way too small"); a flat 400 hid a workspace's changes and moved Git's details under the rows at 1,440 (28 of 544 e2e tests) |
| 1195 | Every other side panel's width at first (supersedes 885's 300 and 887's 336) | **40 px wider: the table above; Start's run column stays 380** | The person: "every side panels... a little bigger"; Start's run is a form's column, and 420 narrowed the brief under its 640 px goal |

## Verification

- Unit: `test/live-card.test.ts` — Alpha Ceph's jump at HV13b's 15:17:24 is "Alpha Ceph"
  (failed on `main`'s code with "Nucleus"), and "Nucleus" with Hive off. In the browser,
  `live-card.spec.ts` picks Alpha Ceph on the canvas: its card links "Alpha Ceph", no "Nucleus".
- e2e: `e2e/side-panels.spec.ts` (new) measures the sidenav at 2,560, 1,500, 1,440 and 1,280,
  its drawer, Git's branches and details, Settings', Skills' and the Monitor's lists and the
  Overview's second column at 2,560 × 1,440; it failed on `main`'s widths (260 for 400, 260 for
  300, 270 for 310, 360 for 400). The specs that held the old widths hold the new ones:
  `panels.spec.ts`, `resize.spec.ts`, `settings.spec.ts`, `skills.spec.ts` (the checks too),
  `issues.spec.ts` and `live-card.spec.ts` (the card beside and over the canvas, new).
- Specs that measured the old geometry, updated to the new one with their history: the terminal's
  share of a 1,440 window (`changes.spec.ts` 37.7 % and 87 columns beside the changes,
  `shell.spec.ts` 56.8 % without them), a diff's canvas beside the rail (`shell.spec.ts`, 994 px),
  the Review tab's narrow Merge into (`reviews.spec.ts`, now with the sidebar at its old 320 px:
  360 gives a 308 px section, the wide layout, which the test checks after), a resize that
  reaches the terminal (`workspaces.spec.ts`, 1,500 → 1,600 px: from 1,440 to 1,500 the sidenav
  takes the growth), and Live's pan before a jump (`live-card.spec.ts`: it ended at a point of
  the window, a 312 px pan left once the canvas started 140 px further right).
- `pnpm check`, `pnpm build`, `pnpm test:e2e`; screenshots of each page with a side panel at
  2,560 × 1,440 and 1,440 × 900, both themes.
