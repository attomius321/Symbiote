# Journal: V119 — One Mac window in glass, over a background you choose

[Index](../JOURNAL.md) · [Plan](../plan/v119-mac-glass.md)

## V119 spike — the design, its cost and its legibility (2026-12-22, branch `spike/native-mac-design`)

Every page drawn as static HTML with the README's `storefront` data, solid and in glass, both themes,
five window sizes; today's pages shot from a real `symbiote view` on `main` (`12595c6f`) and counted
with one function (`spikes/native-mac-design/measure-page.mjs`).

**Learned**:
- **The blur has to be made ahead of time.** In Symbiote's Electron (44.11.5), drawing in software at
  2560 × 1360, a terminal that prints 30 times a second takes 30 % of a core solid, 59 % in glass over
  a picture that is already soft, 110 % with every surface blurring live (56 frames a second, not 60).
- **Glass has no ground to compute a contrast with.** Each word was held against the pixels that were
  behind it: 42,888 words and icons in 272 states, the lowest 4.55:1. One blue for words in all seven
  accents failed; the word's colour has to follow the chosen accent.
- **Today's page says one thing many times**: "4 wait for you" stands in five places on the Overview,
  and 16 of its texts end in "…".

**Verification**: 43 pictures without a page error or a word out of its box; 738 pairs of colours, the
lowest 4.56:1; the command field by keyboard, 28 of 28 checks.

Not verified: a real Mac; the cost in WSLg's own window.
