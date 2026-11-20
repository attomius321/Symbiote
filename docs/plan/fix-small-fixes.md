# Fix — Wider side panels; Alpha Ceph's card names its page Alpha Ceph

[Index](../PLAN.md) · Found by the person, on Live's card of Alpha Ceph (a screenshot)

**Status:** merged into `main` on 2026-11-19 on branch `fix/small-fixes` (built 2026-11-18).

**Kind** fix · **Branch** `fix/small-fixes` · **Size** S · **Depends on** V93, V112d, V112e

## The brief

**What happens**: "Let's make the default side navigations and container a little big in
width... and also Alpha ceph says Nucleus under it... it is Alpha Ceph."

**Done when**: a test that fails today passes, and `pnpm run check` passes.

**The person's correction to the first plan**: not only the sidenav and Live's card: "every side
panels... should be a little bigger, the sidenav is way too small - make the default 400px."

**The person's choice after the first build**: asked between the built 400 px from a 1,500 px
window (340 at 1,440) and 400 px at every size, with what each does at 1,440 (below), the person
chose 400 px at every size.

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
- **The sidenav**: 400 px at first at every window size, the person's number and choice, room
  allowing as a dragged width is (the main area keeps 480 px). The drawer under 900 px is 400 px
  or 85 % of the window. Dragging stays as it was (180–480 px).
- **Every other side panel and side card**: 40 px wider at first. Each keeps the limits it had.

| Panel | Before | Now |
|---|---|---|
| Sidenav | 260 | 400 |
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

## The pages beside a 400 px sidenav

A 400 px sidenav leaves 1,040 px of main area in a 1,440 × 900 window (1,180 before). On the
first build the whole e2e suite at 1,440 failed 28 of 544 tests, most of them pages switching to
their narrow layouts. The first answer was a default that kept the main area 1,100 px
(`clamp(260px, 100vw − 1100px, 400px)`: 340 at 1,440); the person chose 400 at every size. With
it, each page is laid out for its own width again:

- **A workspace's changes** show from 1,000 px of workspace (1,100 before): at 1,440 the terminal
  keeps 668 px, 80 columns, beside the changes' 340. V61 and V79 lowered the same line each time
  the sidenav grew, so the changes stayed at 1,440. The head's figures still give way under
  1,100.
- **Git's details** go beside the rows from 1,121 px of Git's body (1,040 before): the line keeps
  the rows 400 px between the branches' 300 and the details' 400, as it was set to. At 1,440 the
  body is 1,016 px: the details go under the rows, the rows 708 px wide (beside, they would have
  had 300).
- **Git's branches** go over the rows, from a button in their head, where Git's body is under
  708 px (the rows under 400 beside them), as they did under a 900 px window: in a 1,000 px
  window the rows had 268 px beside the panel, their dates cut.
- **The Monitor's head** sheds the word "Colour" under 1,080 px of page: at 1,440 the title's
  200 px and the tools were 34 px wider than the head, which took a second line.
- **Start's brief** stays beside the run, its goal 594 px wide at 1,440 (734 before).
- **The Overview** keeps its two columns at 1,440 (a media query at 1,340 px of window): the
  inbox's column 628 px beside the day's 380.

Start's run column (380 px) was widened at first and put back: it is the form's second column, not
a side panel, and 40 px more took the brief's goal to 554 px at 1,440.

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
| 1194 | The sidenav's width at first (supersedes 875) | **400 px at every window size, the main area keeping 480 as for a dragged width; the drawer 400 px or 85 % of the window; dragging stays** | The person's number ("way too small"), and the person's choice over 400 only where the main area keeps 1,100 px (340 at 1,440) |
| 1195 | Every other side panel's width at first (supersedes 885's 300 and 887's 336) | **40 px wider: the table above; Start's run column stays 380** | The person: "every side panels... a little bigger"; Start's run is a form's column, and 420 narrowed the brief's goal to 554 px |
| 1196 | The pages at 1,440 beside a 400 px sidenav | **A workspace's changes from 1,000 px of workspace; Git's details beside the rows from 1,121 px of body, its branches over the rows under 708; the Monitor's "Colour" shed under 1,080 px** | Each line keeps what it was set for with the wider panels: the terminal and the changes side by side at 1,440 (as V61 and V79 did), Git's rows 400 px, the Monitor's head one line |

## Verification

- Unit: `test/live-card.test.ts` — Alpha Ceph's jump at HV13b's 15:17:24 is "Alpha Ceph"
  (failed on `main`'s code with "Nucleus"), and "Nucleus" with Hive off. In the browser,
  `live-card.spec.ts` picks Alpha Ceph on the canvas: its card links "Alpha Ceph", no "Nucleus".
- e2e: `e2e/side-panels.spec.ts` (new) measures the sidenav at 2,560, 1,440, 1,280 and 920,
  its drawer, Git's branches and details, Settings', Skills' and the Monitor's lists and the
  Overview's second column at 2,560 × 1,440; it failed on `main`'s widths (260 for 400, 260 for
  300, 270 for 310, 360 for 400). The specs that held the old widths hold the new ones:
  `panels.spec.ts`, `resize.spec.ts`, `settings.spec.ts`, `skills.spec.ts` (the checks too),
  `issues.spec.ts` and `live-card.spec.ts` (the card beside and over the canvas, new).
- Specs that measured the old geometry, updated to the new one with their history: the terminal's
  share of a 1,440 window (`changes.spec.ts` 34.7 % and 80 columns beside the changes,
  `shell.spec.ts` 53.3 % without them), a diff's canvas beside the rail (`shell.spec.ts`, 994 px),
  the Review tab's narrow Merge into (`reviews.spec.ts`, now with the sidebar at its old 320 px:
  360 gives a 308 px section, the wide layout, which the test checks after), Git's details beside
  the rows (`git.spec.ts` and `branches.spec.ts` at 1,600 px), the rows' dates beside the branches
  (`branches.spec.ts` at 1,140, 1,000 and 820), Start's goal (`start.spec.ts`, 594 px), a sidenav
  row's cut title (`look.spec.ts`, a longer title), Live's pan before a jump
  (`live-card.spec.ts`: it ended at a point of the window, a 312 px pan left once the canvas
  started 140 px further right), and the Hive question's frames (`hive-pages.spec.ts`: the page's
  fields masked; two pictures of the still page differed on their borders, 6 to 12 pixels by 5 or
  6 of 255, in 1 of 2 to 1 of 6 runs beside the 400 px sidenav, none of 8 with the mask).
- `pnpm check`, `pnpm build`, `pnpm test:e2e`; screenshots of each page with a side panel at
  2,560 × 1,440 and 1,440 × 900, both themes.
