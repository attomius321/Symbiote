# Chore — Electron 44.9.1 and the patch bumps; the majors listed

[Index](../PLAN.md) · [The audit](../journal/chore-improvement-audit.md) (finding R4)

**Status:** built (2026-11-20), merged into `main` on 2026-11-20, on branch `chore/dependency-bumps`. Planned
(2026-11-06) by the improvement audit (`chore/improvement-audit`); replanned on `main` a77e9ee
(2026-11-20), the table below as measured that day.

**Kind** chore · **Branch** `chore/dependency-bumps` · **Size** S · **Depends on** none · **Plan**
P29 of 51 (the audit's order)

## The brief

**What to change**: clear `pnpm audit`'s findings and take the patch and minor updates.

Measured on `main` a77e9ee (2026-11-20); "to" is the newest patch or minor in the current major,
each older than pnpm 12's minimum release age (1 day, its default). The plan of 2026-11-06 had
the versions in brackets.

| Group | Package | Where | From → to | Clears |
|---|---|---|---|---|
| runtime | electron | `packages/desktop`, pinned exactly | 44.9.0 → 44.11.5 (≥ 44.9.1) | 1 high: "Mitigation for compromised eMudhra intermediate certificates" |
| runtime | fast-uri | core → ajv `^3.0.1`, lockfile only | 3.1.8 → 3.1.9 | 2 moderate, 2 low |
| runtime | minimatch | core → ts-morph → `@ts-morph/common` | 10.2.6 → 11.0.9, by `@ts-morph/common` 0.29.0 → 0.29.1 | the moderate's runtime path (not in the plan of 2026-11-06) |
| runtime | postcss | core, pinned exactly | 8.5.28 → 8.5.33 (8.5.32) | none |
| runtime | @angular/compiler | plugin-angular, pinned exactly | 21.2.25 → 21.2.26 (not in the plan) | none |
| viewer | vite | `packages/viewer` dev, and vitest's own (`^8`) | 8.3.1 → 8.3.8 (8.3.6) | 1 high, 4 moderate, 1 low (launch-editor on Windows, `server.fs`, wasm, custom middleware; fixed in ≥ 8.3.3) |
| viewer | @vitejs/plugin-react | viewer dev | 6.1.1 → 6.3.0 (6.2.1) | none |
| viewer | react, react-dom | viewer | 19.3.0 → 19.3.1 | none |
| viewer | @xyflow/react, @dagrejs/dagre, marked | viewer | 12.12.0 → 12.12.1, 3.1.1 → 3.1.3, 18.1.1 → 18.2.1 (18.1.3) | none |
| tooling | eslint | root dev | 10.11.0 → 10.15.0 (10.14.0) | 1 moderate: minimatch ≥ 11.0.1 on every eslint and typescript-eslint path |
| tooling | vitest, typescript-eslint, globals | root dev | 5.0.3 → 5.1.1 (5.1.0), 8.71.0 → 8.73.0 (8.72.1), 17.12.0 → 17.14.0 | none |
| tooling | prettier, @types/node | root dev | 3.9.9 → 3.10.1 (3.9.10), 22.20.4 → 22.20.5 (not in the plan) | none |
| tooling | @playwright/test | root dev | 1.63.0 → 1.65.1 (1.64.1) | none; see Risks |

**Where to look**: each `package.json` named, `pnpm-lock.yaml`, `packages/desktop/package.json:24`
(electron pinned exactly), `package.json`'s `pnpm.overrides` if a transitive one needs it.

**Out of scope**: the majors, each a plan of its own when wanted (latest on 2026-11-20):
- electron 44 → 45.4.1: app e2e, WSLg and the GPU flags (`packages/desktop/src/gpu.ts`).
- typescript 6.0.3 → 7.0.2: every package's build and lint.
- @angular/compiler 21 → 22.3.0: the Angular plugin, the `bitwarden` regression set.
- @types/node 22 → 26.6.6: stays at the lowest Node supported (`engines` ≥ 22.12), so not
  wanted.
- @lydell/node-pty 1.1.0 → 1.2.0-beta.18: a beta.
- @xyflow/react 12 → 13.0.2 (new since 2026-11-06): the graph's nodes, edges and layout.

**Done when**:
- `pnpm audit` reports no high or moderate.
- `pnpm outdated -r` lists only the majors above.
- `pnpm check`, `pnpm build` and `pnpm test:e2e` pass, the app specs included.

## Evidence

Measured on `main` c2aa5c4 (2026-11-06): `pnpm audit --json` gave 2 high, 7 moderate and 3 low,
with the paths above (`.>vitest>vite`, `packages__core>ajv>fast-uri`,
`.>eslint>minimatch`, `packages__desktop>electron`). `pnpm outdated -r --format json` gave the
versions in the table. No declared dependency is unused (each package's imports checked against
its `package.json`).

## Approach

1. `pnpm update` the patch and minor versions named, package by package, then
   `pnpm install --frozen-lockfile` to confirm.
2. The transitive ones (fast-uri, minimatch, vitest's vite): update the parent first. Only if a
   parent pins them, add an override in the root `package.json` with a comment saying why.
3. pnpm 12 checks the lockfile against its supply-chain policies ("Lockfile passes supply-chain
   policies"). A version younger than its minimum age is refused: take the newest one it allows.
4. One commit per group (runtime, viewer, tooling), so a regression bisects to a group.

## Tests first

None new: a bump is verified by the suites. Record the audit before and after.

## Verification

- `pnpm audit` and `pnpm outdated -r` before and after, in the journal.
- `pnpm check`, `pnpm build`, `pnpm test:e2e` (the desktop's `app.spec.ts` needs `pnpm app:setup`
  and Xvfb: run it).
- `regression-check` `r1` set against `main`: postcss and ajv are core's; graphs must be identical.
- `viewer-check` first paint on Bitwarden 737ee3f after the React and xyflow bumps (today
  307–340 ms).

**Risks**

| Risk | Mitigation |
|---|---|
| Playwright 1.64 expects another Chromium than `/opt/pw-browsers/chromium` | Keep 1.63 if the preinstalled one fails; never `playwright install` here |
| A React or xyflow patch changes a layout | `flow.test.ts`, the graph specs and the Bitwarden screenshot |

## As built

As planned, with today's newer versions (the table above) and four differences:

- **A fourth commit, `@ts-morph/common` 0.29.0 → 0.29.1.** The minimatch moderate also reached
  core at run time (ts-morph → `@ts-morph/common` → `minimatch ^10.0.1`), a path the plan of
  2026-11-06 did not list. 0.29.1 takes `^11.0.1` and is inside ts-morph's `~0.29.0`: a lockfile
  update, no override. It is the analysis engine's, so it has a commit of its own.
- **Two patches the plan did not have**, @angular/compiler 21.2.26 and @types/node 22.20.5:
  `pnpm outdated` lists a package only by its `latest` tag, so both showed as majors alone.
  The `bitwarden` set was run for the Angular one.
- **No override anywhere**: every transitive fix came through its parent's range.
- **Playwright 1.65.1** needs chromium-1255, which the person installed into
  `~/.cache/ms-playwright` beside 1243 (this machine has no `/opt/pw-browsers`).

No code changed. pnpm's minimum release age (1 day, its default) held nothing back.

## Results

- `pnpm audit`: 2 high, 7 moderate, 3 low → none.
- `pnpm outdated -r`: 19 → 6, the majors out of scope.
- `regression-check` against `main`: `r1` 29 comparisons identical (859 edges), `bitwarden` 10
  identical (4912 edges); time after/before 0.976 and 0.962.
- `pnpm check`, `pnpm build`, `pnpm test:e2e` (viewer 577, nexus 32, the app specs included):
  pass.
- Bitwarden 737ee3f first paint: 218–232 ms, against 228–241 ms (warm) on `main` the same hour.
- Details and the e2e run: [the journal](../journal/chore-dependency-bumps.md).
