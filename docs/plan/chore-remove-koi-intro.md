# Chore — Remove the first-time intro, the koi

[Index](../PLAN.md) · [Journal](../journal/chore-remove-koi-intro.md)

**Status:** merged into `main` on 2026-11-16 (built 2026-11-16), on branch `chore/remove-koi-intro` (its
workspace, from `main` at `48a95fc`).

**Kind** chore · **Branch** `chore/remove-koi-intro` · **Size** M · **Decisions** 1157–1158

## Problem

The first-time intro (V39, decisions 259–265): two koi form the S over the first page a person
opens, once, with sound; Settings → Appearance plays it again. The person asked to remove it
everywhere. On `main` at `48a95fc` it was:

| What | Where |
|---|---|
| The engine, its rig, five WebP images, the overlay and its CSS | `packages/viewer/src/intro/` (10 files): a chunk of its own, `play-*.js`, 65,752 B (26,726 gzip), and 452,106 B of images, loaded when it played |
| The question and the overlay | `askIntro`/`startIntro` in `main.tsx`'s font wait (`intro.ts`, main bundle), the `.intro` class, `styles.css`'s last part |
| Settings | Appearance's Intro section (`settings/AppearancePage.tsx`), its search word (`settings.ts`) |
| The record | `packages/cli/src/intro.ts` (`intro.json` in Symbiote's config folder), `/api/intro` (`server-pages.ts`, `server.ts`, `server-context.ts`, `command-diff.ts`, `command-view.ts`), `SYMBIOTE_INTRO` |
| The app | `autoplayPolicy` (decision 261: its sound), `enable-unsafe-swiftshader` (265: its WebGL), `gpu.ts` (the lost-context fix) in `packages/desktop/src/main.ts` |
| Tests | `e2e/intro.spec.ts`, the app's intro test, `SYMBIOTE_INTRO=off` in both e2e harnesses, the CLI's and the viewer's `intro.test.ts`, `/api/intro` in `server.test.ts`, `logs.test.ts` and the route snapshots |
| Docs | `README.md` (Try it; the config folder's contents), `reference/configuration.md` (the variable), `packages/viewer/CLAUDE.md`, three skills |

**Out of scope**: V42's palette (the koi's colours are the app's tokens); Hive's arrival and every
other animation; the plans and journals of V39, V42 and fix-intro-lost-context, kept as written;
the issue classifier's evaluation data (`issue-hostile.ts`, `scripts/classifier-eval/*.json`),
whose hostile issues quote `intro.spec.ts`: changing them changes its held-out scores.

## What changes

1. The viewer's `src/intro/` and its test go; the first render waits for the fonts alone (≤ 1 s,
   as before); Settings' Appearance keeps the theme, the text size and Git's details.
2. The CLI's record and `/api/intro` go (it answers 404). `symbioteConfigDir`, which the skill
   library still uses, moves to `config-dir.ts`.
3. The app drops `autoplayPolicy` and `enable-unsafe-swiftshader`. Nothing else plays audio or
   uses WebGL (`grep` of `AudioContext`, `new Audio(`, `webgl`, xterm's WebGL add-on: none).
4. The e2e harnesses no longer set `SYMBIOTE_INTRO`; a browser test and an app test open a fresh
   config folder on the first page with nothing over it.

**The icon**: `scripts/desktop/icon.mjs` has not used the engine since V61b: it cuts every size
from `scripts/desktop/logo.png`, the person's S. Nothing to change there but two stale comments
(`index.html`, the viewer's `CLAUDE.md`); the committed icons are unchanged.

**`gpu.ts` stays.** The intro was why it was made, but not all it does. Measured on an Xvfb (the
fix's journal: it falls back as WSLg's X11 does) with a window that makes four 2D canvases at
load and draws them for 3 s, three starts each:

| Switches | Chromium GPU errors on stderr | Contexts lost | Frames | 2D canvas |
|---|---|---|---|---|
| hardware off (gpu.ts), SwiftShader | 0, 0, 0 | none | 183, 182, 183 | software |
| hardware off (gpu.ts) | 0, 0, 0 | none | 183 ×3 | software |
| neither (gpu.ts removed) | 16, 0, 0 lines (raster's shared images fail) | none | 183 ×3 | software |
| SwiftShader alone | 17, 17, 1 lines (the GPU process exits at init) | none | 183 ×3 | software |

Without it Chromium still asks a GL it does not have on WSL and fails, sometimes, in its log
(the app reads Chromium's stderr only for its own line); with it, never. The pixels were the same.
It costs nothing (the fix measured every feature's status the same), so it stays, its comment
saying why now.

**The record left on disk**: `intro.json` (`{ "seen": "<ISO date>" }`, about 40 bytes) in
Symbiote's config folder. Only `markSeen` wrote it, and it is gone; nothing reads it, lists the
folder's files or migrates them (`grep intro.json`: none left). A person's file is harmless and
stays; Symbiote writes it no more.

## Decisions

| # | Question | Decision | Why |
|---|---|---|---|
| 1157 | The first-time intro | **None**: no intro, no record of one, no Settings entry, no `/api/intro`, no `SYMBIOTE_INTRO`. Supersedes 259, 260, 262 and 263 (V39), 439 (V61: kept as it is), and 388's intro (V51: Appearance keeps the theme). 264 (the icon is the engine's last frame) had been replaced by V61b's icon from the person's S; this records it | Asked (2026-11-16): remove it everywhere. A person's `intro.json` is left where it is: nothing reads it |
| 1158 | What the app asks of Chromium for it | **No autoplay without a gesture, no SwiftShader WebGL; hardware GL still off on WSL.** Supersedes 261's `autoplayPolicy` and 265 | Nothing else plays sound or uses WebGL. The WSL switch keeps Chromium from failing on a GL it does not have (16–17 error lines in 3 of 6 starts without it, 0 of 6 with it) at no cost |

## Verification

- Tests first, red for the right reason: a fresh config's page asked `/api/intro` (GET, then POST);
  Settings showed the Intro section; the everything-routes snapshot answered 200 and 204.
- `pnpm check`, `pnpm build`, `pnpm test:e2e` (the viewer's, `app.spec.ts` on Xvfb, the nexus's).
- The bundle before and after: the intro's chunk and images gone, `grep -iE 'koi|/api/intro'` of
  `dist` empty.
- `grep -rniE 'intro|koi'` over `packages`, `scripts`, the user docs and the skills: only V42's
  palette, history in comments, `introduc…`, the activity export's own `intro` (a heading), and
  the classifier's evaluation data.

## As built

As planned, but for `gpu.ts`: the plan proposed removing it if the probe showed nothing but the
intro depended on it; the probe's error lines above keep it. `docs/decisions.md` is generated by
`consolidate.mjs` on `main`; as in chore-remove-cpr, only the lines these decisions bring were
changed here, as the script writes them.

Results, `packages/viewer/dist`, before → after:

| What | Before | After |
|---|---|---|
| The intro's chunk `play-*.js` (the rig inlined) | 65,752 B (26,726 gzip) | none |
| The five koi WebP images | 452,106 B | none |
| The main chunk `index-*.js` | 1,287,206 B (396,869 gzip) | 1,285,841 B (396,353 gzip) |
| The CSS `index-*.css` | 281,830 B (47,130 gzip) | 281,441 B (47,044 gzip) |
| `dist` | 2,743,736 B, 30 assets | 2,224,124 B (−519,612), 24 assets |
