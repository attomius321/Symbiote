# V115 — A refresh button for the workspaces

[Index](../PLAN.md) · [Journal](../journal/v115-workspaces-refresh.md)

**Status:** merged into `main` on 2026-11-19; built (2026-11-19), on branch `feature/workspaces-refresh` (the workspace's, from
`main` at `c7b4b55`).

**Problem** (asked: "Add a Refresh button that reads the workspaces again, now"). The person did
not say what looked stale. The server keeps no stale copy: each `GET /api/workspaces` reads the
records, the refs and the worktrees from disk. Commit counts are cached, but their key holds every
ref's tip, and Claude Code's list of sessions is kept 2 s (6 s when the stream read it last). What
goes stale is the stream (V94): it reads a part again only when told it may have changed: a
watched record folder, a ref, a hook's ping, or Claude Code's list while an agent works or waits.
Everything else waits for the safety read, every 60 s:

| Change, made with no push (e2e, the fake agent, the page quiet) | Shown without a click (up to 60 s) | With Refresh, click to done |
|---|---|---|
| A worktree removed in a terminal ("Worktree gone") | 53 s | 101–111 ms (5 clicks) |
| An idle agent's state changed in Claude Code's list, no hook ("Waiting") | 53 s | 95–217 ms (5 clicks) |

The same holds for files left uncommitted in a worktree (nothing watches worktrees), records on a
disk that sends no file events (`/mnt/c` under WSL2), and folders past the watcher's 4,096. A
page's own read had one more gap: an answer other than 200 read as `null`, so a server error
emptied the sidenav's list until the next read.

**Goal**: one click reads the workspaces, reviews, merges, Nucleus and Scribe again and shows what
is on disk now, in both modes. The button shows the read under way (the `Loading` arc), done, or
unanswered. Nothing else changes: no key, the stream's timing as it was.

## Server

- `POST /api/events/refresh` (the page key, as every write) → `EventStream.refresh()`: Claude
  Code's list read anew (`readSessions(false, true)`, even with no page listening), then the five
  parts read at once through `readParts`, past the trigger's 30 ms wait and the 250 ms between
  reads. What changed goes to every page as a `change` event; the answer is
  `{"parts":{…},"failed":[…]}`, each part as now kept, in full, and the parts whose read failed.
- Why through the stream and not the page's own five GETs: one read path; the stream's last-sent
  copy moves with it (a later read compared with an older copy would send nothing); other tabs get
  the change too; Claude Code's list is read anew, not taken from its 2–6 s copy.

## Viewer

- `refreshWorkspaces()` in `useWorkspaces.ts`: streamed, the POST; its parts put in as a push
  (`pushedAt` moves), so a page's own read that began before cannot replace them. Polled (no
  stream, `?poll`, `SYMBIOTE_EVENTS=off`), the page's own read, after any under way. It says
  whether Symbiote answered.
- `read()`: a 404 is a part with none (no repository, no Nucleus), as before; any other refusal is
  a failed read, so what was read stays.
- `shell/RefreshButton.tsx` beside **+** in the sidenav's Workspaces heading. Hive mode's groups
  (`HiveSidenav.tsx`) sit under the same heading, so one button serves both modes. States as
  `data-state`: `idle` (lucide's refresh-cw, `RefreshIcon`), `reading` (`SpinIcon`, `aria-busy`),
  `done` (a check in `--ok` for 1.5 s, "Workspaces read just now" to a screen reader), `failed`
  (an alert in `--error` and "Symbiote did not answer the refresh." under the heading, until the
  next refresh). Polled, the sidenav's own V48 line already says Symbiote does not answer: the
  refresh's line is not shown twice.

## Verification

1. **e2e, red before** (`e2e/workspaces-refresh.spec.ts`): a worktree removed, and an agent's state
   changed in the fake Claude Code's list with no hook; each unchanged after 3 s, then shown under
   5 s of the click. A held, then refused refresh: the arc, `aria-busy`, then the failed line; a
   second click clears it. Run streamed and polled (`SYMBIOTE_EVENTS=off`).
2. **Unit**: `events.test.ts` (the five read past the waits, the answer in full, the change to
   every page, Claude Code's list first, a failed part left out, with no page connected);
   `useWorkspaces.test.ts` (polled: the five read; a 500 keeps the list; a 404 is null).
3. `pnpm check`, `pnpm build`, `pnpm test:e2e`; `targets.spec.ts` (24 px).
4. Screenshots at 1x, dark and light, normal and Hive mode, each state and the rail.

**Risks**

| Risk | Mitigation |
|---|---|
| A refresh's answer older than a push that came while it ran | The answer is each part as the stream now keeps it, ordered by `started`/`applied` |
| "Refresh" taken by the Issues page's own button in tests | The sidenav's is "Refresh the workspaces"; the issues specs ask for their exact name |

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1211 | How does Refresh read? | **Through the stream, `POST /api/events/refresh`**: the five read now, what changed sent to every page, the asking page answered with each part in full and put in as a push; polled, the page's own read | One read path; the stream's last-sent copy stays in step; a read older than a push never replaces it |
| 1212 | Claude Code's list? | **Read anew first**, not its 2–6 s copy | An agent's state is what the person refreshes for; the list is the only cached input |
| 1213 | Which parts? | **The sidenav's five**: not Live's wires, not the asks | The sidenav shows the five; Live is pushed by its own events |
| 1214 | A page's own read answered with an error? | **404 is null (no Nucleus); any other refusal a failed read** | A 500 read as null emptied the list (V48 keeps what was read) |
| 1215 | Where, and what key? | **Beside +, before it, in the Workspaces heading both modes share; no key** | The brief's place; every free letter is a page's elsewhere |
| 1216 | Watch worktrees so their changes push? | **No: the fix stops at the button** | Nothing stays stale after a read; the watcher is one `fs.watch` per folder (904), and a worktree's folders with its `node_modules` run past its 4,096 |

**Not in V115 (later)**: watching worktrees; a key.

## As built (V115)

- **The button's name** is "Refresh the workspaces", not "Refresh": the Issues page has its own
  Refresh, and its specs (a substring match) found two. They ask for their exact name now.
- **The V48 line's padding**: `.sidenav .workspaces-stale` never reset `.hint`'s 24 px; the
  refresh's line showed it. Reset for both.
- **The e2e's quiet page**: the agent's case first saw its state pushed with no click, by reads the
  workspace's start had left running (Claude Code's list every 5 s while its agent was live, and
  0.5 s after its hook). The spec waits 6 s before the change.

**Results.** The two changes in the table showed 53 s after they were made without a click, and
95–217 ms from click to done with one. `pnpm check` 4,377 tests; the new e2e green streamed and
polled.
