# Fix: the sidenav's cards slide after switching Symbiotes in the nexus

## 2026-11-19 — no slide from a hidden frame's places; slides only when the cards' order changed

**What happened.** In the nexus, after showing Symbiote A again, its sidenav's cards slid into
place from wrong positions, though no workspace had changed group. V48's `useCardMoves` records
each card's `offsetTop` after every render and slides a card whose place changed (FLIP).

**What a hidden frame does, measured.** The nexus hides every Symbiote but the shown one with
`hidden` (`display: none`, decision 521). The page stays loaded, and its `visibilityState` stays
`visible`, so it goes on drawing each push. Measured in Electron 44 (the app) and in Playwright's
Chromium, with a cross-origin frame like the nexus's:

- No layout: every element's `offsetTop` is 0, `getClientRects()` is empty. `innerWidth` keeps
  the last size.
- No frames: `requestAnimationFrame` stops. A Web Animation started there stays pending at
  progress 0 for as long as the frame is hidden (2 s in the probe), then plays once it is shown.
  The CSS spinners hold too and go on.
- No observer runs: `IntersectionObserver`, `ResizeObserver` and `visibilitychange` all stay
  silent, while hidden and after showing (same size). An observer can't tell the page it is
  hidden.

So each push while hidden recorded every card at 0 and started a slide for each card that had
a real place before. On main, the new e2e spec counts nine held slides at progress 0.00. Once
the frame is shown they all play: 0.26 after 50 ms. The first push after showing then compares
real places with the zeros and slides every card again. The brief's cause was right about the
places. The held animations are the part it did not name.

**A trap in the test.** The first spec's frame page set `iframe { display: block }`, which beats
the `hidden` attribute: the frame was never hidden. It passed on main and showed real places
"while hidden". The nexus has `.nexus-frame[hidden] { display: none }`; the spec does too.

**Fixed.**
- `useCardMoves`: a render where the list has no client rects records no places. It forgets the
  last ones and ends any slide it started that is still under way. The first render laid out
  again records the places and moves nothing.
- `moves()` (pure, `transitions.ts`): no move when the same cards are in the same groups in the
  same order. A resize, the text size, or a card a line longer change only the tops. A card that
  changed group slides even when the cards' order is the same. Each card's place is now its top
  and its group (the `.workspace-group`'s name). Reduced motion is unchanged.

Hive's sidenav (`HiveSidenav.tsx`) draws its rows inside the same list, so the hook covers it.
Nothing else measures places on every render. Git's rows, the terminals' fit, Live and the
Monitor measure through a `ResizeObserver`, which reports nothing while hidden, so they keep the
last real size. Tooltips and Help measure on hover. CSS spinners and Live's pulses hold while
hidden and go on when shown: news, not a wrong place, left as they are.

**Verification.** `e2e/card-moves.spec.ts`: the viewer in a frame the test page hides and shows.
A card changes group while the frame is hidden. Once shown, no card's animation runs and the next
read slides nothing. A group change while shown still slides its card. It fails on main (nine
slides running) and passes on the branch. `test/transitions.test.ts`: three new cases. "Same
order, other tops" fails against main's `moves()`.
`pnpm check` passed (309 files, 4,342 tests), and so did `pnpm build`. `pnpm test:e2e`: 551 of 551
viewer tests and the nexus's 32. Not checked by hand in the nexus app with real agents. The spec
and the Electron probe show the mechanism, and the spec shows it gone.
