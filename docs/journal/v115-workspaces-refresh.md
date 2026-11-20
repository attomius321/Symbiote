# Journal: V115 — A refresh button for the workspaces

[Index](../JOURNAL.md) · [Plan](../plan/v115-workspaces-refresh.md)

## V115 — a Refresh button for the workspaces (2026-11-19, branch `feature/workspaces-refresh`)

A Refresh button beside **+** in the sidenav's Workspaces heading, in both modes (Hive's groups
sit under the same heading). It posts `POST /api/events/refresh`: the stream reads Claude Code's
list anew, then the workspaces, reviews, merges, Nucleus and Scribe at once, sends what changed to
every page, and answers with each part in full, put in as a push. Polled, the page reads them
itself. Decisions 1211–1216.

**Learned**:
- **The server holds nothing stale; the stream waits.** Every list read goes to disk (commit
  counts keyed on every ref's tip; Claude Code's list kept 2–6 s). A change nothing tells the
  stream of waits for its safety read, every 60 s: a worktree removed with the page quiet showed
  after 53 s, an idle agent's state changed with no hook after 53 s; with Refresh,
  95–217 ms, median 105 over 10 clicks, from click to done (the fake agent, e2e's repository).
- **"No push" needs a quiet page.** The first try of the agent's e2e saw the state arrive with no
  click: the workspace's start had left Claude Code's list being read every 5 s, and once more
  0.5 s after its hook. The debug log (`SYMBIOTE_LOG_LEVEL=debug`, "events changed" with its
  `why`) showed nothing read after the page had been quiet 8 s. The spec waits 6 s first.
- **A server error emptied the list.** `read()` turned any answer but 200 into `null`, and a
  page's own read put that in. Only a 404 is "none" now (no Nucleus, no repository).
- **The V48 stale line had 24 px of padding all round**: `.hint`'s, never reset by
  `.sidenav .workspaces-stale`. Found when the refresh's line used it; reset for both.
- **Same specificity, earlier rule.** The done and failed colours lost to
  `.sidenav-heading .icon-button` (and `:hover`) until placed after them; a shot taken at once
  caught the button's 150 ms colour transition mid-way.
- **"Refresh" was taken**: the Issues page's own button. Playwright's name match is a substring,
  so its specs found two; the sidenav's is "Refresh the workspaces", and theirs ask `exact`.

**Verification**: tests first, red for the right reason (no button; `refresh` not a function).
`e2e/workspaces-refresh.spec.ts` (3 tests) green streamed and polled (`SYMBIOTE_EVENTS=off`),
twice each; `events.test.ts` +4, `useWorkspaces.test.ts` +3; `pnpm check` (4,377 tests before the
docs), `pnpm build`, `pnpm test:e2e`: 559 viewer and 32 nexus passed. A first full run had
`hive-reviewer.spec.ts:44` (V114's) fail once under load (it reads the senders as soon as the
first shows); 3 of 3 alone and the next full run passed. It is not this branch's. Screenshots at 1x, dark and light, normal and Hive
mode, each state and the folded rail: `docs/images/v115-workspaces-refresh/`. The button is 26 ×
26 px, 6 px left of **+**, on its line, in every shot.

Not verified: a real Claude Code agent (the fake's list stands in for `claude agents`); a Codex
agent (the list asks its app server on every read, so a refresh does too, but no test drives one);
the desktop app's window.

Merged into main (2026-11-19).
