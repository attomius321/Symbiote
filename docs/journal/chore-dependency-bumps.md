# Journal: Electron 44.9.1 and the patch bumps; the majors listed

[Index](../JOURNAL.md) · [Plan](../plan/chore-dependency-bumps.md)

## The bumps (2026-11-20, branch `chore/dependency-bumps`)

Replanned on `main` a77e9ee: nothing had been bumped since the audit's plan of 2026-11-06, and
`pnpm audit` gave the same 12 advisories. Every patch and minor in the current majors is taken,
in four commits (runtime, viewer, tooling, then `@ts-morph/common` on its own).

**Before** (`main` a77e9ee, pnpm 12.8.1):

- `pnpm audit`: 2 high, 7 moderate, 3 low.
  - electron 44.9.0, high: eMudhra intermediate certificates (`packages__desktop>electron`).
  - vite 8.3.1, 1 high, 4 moderate, 1 low: launch-editor on Windows ×3, `server.fs.allow`,
    `?vite-wasm-instance`, custom middleware (`packages__viewer>vite`, `.>vitest>vite`).
  - fast-uri 3.1.8, 2 moderate, 2 low (`packages__core>ajv>fast-uri`).
  - minimatch 10.2.6, 1 moderate: globparts amplification, on every eslint and typescript-eslint
    path and on `packages__core>ts-morph>@ts-morph/common>minimatch`.
- `pnpm outdated -r`: 19 packages. In-major: @dagrejs/dagre, postcss, react, react-dom, vite,
  @playwright/test, @vitejs/plugin-react, eslint, globals, marked, prettier, typescript-eslint,
  vitest. Majors: @lydell/node-pty (beta), @angular/compiler 22.3.0, @types/node 26.6.6,
  @xyflow/react 13.0.2, electron 45.4.1, typescript 7.0.2. `outdated` shows only the `latest`
  tag: @angular/compiler 21.2.26 and @types/node 22.20.5, patches in their majors, were found
  with `npm view <pkg> time`.

**After** (this branch):

- `pnpm audit`: "No known vulnerabilities found".
- `pnpm outdated -r`: only the majors out of scope: @lydell/node-pty 1.1.0 (1.2.0-beta.18),
  @angular/compiler 21.2.26 (22.3.0), @types/node 22.20.5 (26.6.6), @xyflow/react 12.12.1
  (13.0.2), electron 44.11.5 (45.4.1), typescript 6.0.3 (7.0.2).

**Learned**:

- The minimatch advisory had a runtime path the 2026-11-06 plan did not list: core's ts-morph
  28.0.0 → `@ts-morph/common` 0.29.0 → `minimatch ^10.0.1`. No 10.x is fixed (`< 11.0.1`), and
  `@ts-morph/common` 0.29.1 (2026-11-16, inside ts-morph's `~0.29.0`) takes `^11.0.1`: a
  lockfile update, no override. None of the transitive fixes needed one (ajv takes
  `fast-uri ^3.0.1`, eslint `minimatch ^11.0.5`, vitest `vite ^8`, deduped to 8.3.8).
- pnpm 12.8.1's supply-chain policy is its default minimum release age, 1 day (non-strict); none
  is set in the repository. The youngest version taken, electron 44.11.5, was 38 h old: **the
  policy held nothing back.**
- `pnpm outdated -r` lists a package only against its `latest` tag, so an exact pin with a newer
  patch and a newer major shows the major alone (@angular/compiler, @types/node): check
  in-major versions with `npm view`.
- Playwright 1.64 and 1.65 need Chromium revisions 1248 and 1255; this machine had 1217, 1234 and
  1243 in `~/.cache/ms-playwright` (no `/opt/pw-browsers`). With the person's OK, 1.65.1's
  chromium-1255 was added beside them; workspaces on 1.63 keep 1243.
- `pnpm -w update` sorts the root `devDependencies`; their order was put back to keep the diff
  to the versions.
- rolldown 1.2.12 → 1.2.19 comes with vite 8.3.8; its new optional `wasm32-wasi` binding (with
  `@emnapi/*` 2.0.0-beta.2) is in the lockfile but not installed on x64.

**Verification**:

- `pnpm install --frozen-lockfile`: "Lockfile passes supply-chain policies" after each group.
- `pnpm check`: format and lint unchanged (prettier 3.10.1 reformats nothing, eslint 10.15.0
  and typescript-eslint 8.73.0 add no finding), typecheck passes; unit tests 4481 of 4481 in two
  full runs. A first run failed one, `issue-classifier.test.ts:688` (a hostile run counted
  `done: 3` where the test reads `0` at once): it passes 5 of 5 alone and in the two reruns, a
  timing test under other workspaces' load, not patched.
- `pnpm build`: passes.
- Desktop app specs on Electron 44.11.5 with Playwright 1.65.1 (`pnpm app:setup`, the specs'
  own Xvfb, `env -u WAYLAND_DISPLAY`): viewer `app.spec.ts` 20 of 20, nexus `app.spec.ts` 3 of 3.
- `pnpm test:e2e` (with chromium-1255, `env -u WAYLAND_DISPLAY`): viewer 577 of 577 (3.4 min,
  the 20 app specs included), nexus 32 of 32; none flaky, none skipped.
- `regression-check` against `main` (a77e9ee from `git archive`, same clones): `r1` identical, 29
  comparisons, 859 edges, time after/before 0.976; `bitwarden` (Angular plugin, @angular/compiler
  21.2.26) identical, 10 comparisons, 4912 edges, no finding changed, 0.962.
- `viewer-check` on Bitwarden 737ee3f (Angular plugin), `main`'s build and this branch's
  alternated, 3 rounds: first paint 218, 220, 232 ms here against 367 (its cold first round),
  228, 241 ms on `main`; select 81–85 against 75–81 ms; mark reviewed 34 ms and pan 62 fps on
  both; the same 389 page elements; no page error. Today's machine is faster than the plan's
  307–340 ms day; the two builds are the same within noise. The screenshot shows the graph,
  the findings and the side panel as before.

Merged into main (2026-11-20).
