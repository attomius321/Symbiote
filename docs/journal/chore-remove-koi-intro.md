# Journal: Chore — Remove the first-time intro, the koi

[Index](../JOURNAL.md) · [Plan](../plan/chore-remove-koi-intro.md)

## Remove the first-time intro, the koi (2026-11-16, branch `chore/remove-koi-intro`)

The person asked to remove V39's intro everywhere: the engine and its images, the question in the
font wait, Settings' entry, the CLI's record and `/api/intro`, `SYMBIOTE_INTRO`, its tests and
docs. Decision 1157: no intro; 1158: the app's audio and WebGL switches go, the WSL GL switch
stays.

**Learned**:
- **The icon script had left the engine already**: since V61b `scripts/desktop/icon.mjs` cuts
  every size from `scripts/desktop/logo.png`. Only two comments still said "the intro's last
  frame". The committed icons are unchanged.
- **`gpu.ts` does more than save the intro's context.** On an Xvfb, four 2D canvases made at load
  and drawn for 3 s, three starts each: without the WSL switch, one start in three wrote 16 lines
  of Chromium errors (raster's shared images failing); with SwiftShader but without the switch,
  17, 17 and 1 lines (the GPU process exiting at init); with the switch, none in 6 of 6. No
  context was lost, 182–183 frames and the same pixels every time, 2D canvas in software in all.
  It stays, its comment saying so.
- **Only the intro played sound or used WebGL**: no `AudioContext`, `new Audio(` or WebGL in the
  viewer, the desktop or the nexus (xterm runs without its WebGL add-on). `autoplayPolicy` and
  `enable-unsafe-swiftshader` went with it.
- **A person's `intro.json` is harmless**: only `markSeen` wrote it, nothing lists or migrates the
  config folder's files, and nothing reads it now. It stays where it is.
- **`logs.test.ts` used the intro as its failing route**: its error and write lines now come from
  `/api/hive` with a record that throws (500) and a POST (200, info).
- **The skill library still needs `symbioteConfigDir`**: it moved to `config-dir.ts` with its test.

**Results** (`packages/viewer/dist`, before → after): the intro's chunk `play-*.js` 65,752 B
(26,726 gzip) and the five koi WebP images 452,106 B, gone; the main chunk 1,287,206 → 1,285,841 B
(396,869 → 396,353 gzip); the CSS 281,830 → 281,441 B; `dist` 2,743,736 → 2,224,124 B
(−519,612), 30 → 24 assets. Before, the chunk and images loaded only when the intro played: a
person's first page, and Settings' Play.

**Verification**: tests first, red for the right reason: a fresh config's page asked `/api/intro`
(GET, then POST); Settings showed the Intro section; the everything-routes snapshot answered 200
and 204. Now a fresh config opens on the Overview with nothing over it, asks nothing and keeps
no file (`commits.spec.ts`, and `app.spec.ts` in the window, silent); `/api/intro` answers 404 in
both modes. `pnpm check`: 4,152 tests in 296 files. `pnpm build`. `pnpm test:e2e`: the viewer's
506 (`app.spec.ts` on Xvfb among them) and the nexus's 32 passed.
`grep -iE 'koi|/api/intro|SYMBIOTE_INTRO'` of `dist`: nothing.

Not verified: WSLg's own display and a real GPU for the switches (Xvfb only, as the fix's journal
found them alike); macOS and Windows.

Merged into main (2026-11-16).
