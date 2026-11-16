# Journal: NU10 — Alpha Ceph orchestrates Hive without a Confirm

[Index](../JOURNAL.md) · [Plan](../plan/nu10-alpha-ceph-orchestrator.md)

## NU10 spike — who can call as Alpha Ceph, and what the kernel can prove (2026-11-15, branch `feature/nu10-alpha-ceph-orchestrator`)

Measured on this WSL2 machine (kernel 6.6.87, Claude Code 2.1.325) with this branch's build at
`b3f2e8e`: what a process of the same user can read of Nucleus's key, whether a call with it is
Nucleus's, whether Claude Code's sandbox reaches `symbiote view`, how Claude Code lays out a
background session and its MCP server, and what it costs the server to learn the process behind a
connection. Two throwaway background sessions (a stand-in MCP server that wrote down its parent and
environment) were stopped and removed after; the scratch repositories were deleted.

**Learned**:
- **SC1's key is not an identity against a process of the same user.** Nucleus's MCP file is 0600
  in the cache; its bridge's `/proc/<pid>/environ` was read from another process tree (4,444
  bytes) while `/proc/<pid>/mem` was refused (EACCES, `ptrace_scope` 1). On a scratch
  `symbiote view` with NU8's switch on, a `curl` with the record's bridge key got an agent's
  `start_workspace` description; adding `x-symbiote-nucleus` got Nucleus's "Starts at once…"; no
  key, 403.
- **Sandboxed agents cannot reach the server.** A command run in the issue writer's sandbox
  settings (`network.strictAllowlist`, `allowLocalBinding`) failed to connect to `127.0.0.1:<port>`
  (curl exit 7); the same `curl` outside reached a stand-in server. The agents that can call
  Symbiote are the unsandboxed ones: normal-mode workspace agents, Hive writers from a goal, Scribe
  (git's reads only); the merger's agent has no Bash.
- **The MCP server is the session process's child, and Claude Code says which session that
  process is.** The stand-in server's parent was `claude bg-spare …` (exe
  `~/.local/share/claude/versions/2.1.325`), started at the session's start, before any prompt.
  `~/.claude/sessions/<pid>.json` named its `sessionId`, `kind: "bg"` and a `procStart` equal to
  `/proc/<pid>/stat`'s start time (field 22), here and for this session itself. 73 files, 13 live;
  reading and checking all of them took 1.1 ms.
- **A session ID is not proof.** The MCP server's `CLAUDE_CODE_SESSION_ID` was its session's: a
  `--bg` start dropped the caller's environment (`CLAUDE_CODE_SESSION_ID=forged`, a marker: neither
  arrived) and a foreground `claude -p` overrode the forged value with its own. But `claude -p
  --session-id <the live --bg session's ID>` was accepted while that conversation had no turn yet,
  and its MCP server got that ID; a second try said "already in use". `claude -p --resume <id>` of
  a running background session was refused ("running in the background"); `claude --bg
  --session-id` was ignored ("--bg manages the session id"). So the plan proves the process, not
  the ID: the registry's one live background entry, its start time, its oldest bridge child, and
  the socket.
- **The kernel names a connection's process cheaply.** A Node server found the client's socket in
  `/proc/net/tcp` (321 lines) in about 1 ms; checking that a known PID holds it took 0.02–0.04 ms;
  scanning all 288 processes' descriptors took 10–15 ms.
- **Today's code has three gaps the tools would open without a Confirm** (read, two checked by
  hand): `startAgent` skips Hive's usage gate and the runner's `roundsAgain` resets the round and
  asked caps; an MCP approval queues without `by: 'hive'`, past Hive's check and review; Hive's own
  entries are already followed by Hive (769, 770).
- **Nucleus's record**: 86 starts asked (70 confirmed, median 13 s), 7 starts without a Confirm
  under Hive, 6 asks for the other tools (each confirmed, 4–160 s) between 2026-10-30 and 11-15.
  Alpha Ceph's prompt forbids it to approve, merge or clean up a Hive workspace.

The person's choices at the plan's OK: Hive-mode starts need the proof too; a restart after a
`rounds` or `asked` stop goes at once once ("as long it is running autonomously").

## NU10 — Alpha Ceph's own process proven; its groups act at once within Hive's limits (2026-11-15, branch `feature/nu10-alpha-ceph-orchestrator`)

Built decisions 1118–1128: `nucleus-proof.ts` (the kernel's proof, at each call),
`orchestrator.ts` (the groups in `symbiote/orchestrator.json`, Hive's facts the limits read),
`mcp-limits.ts` and an `atOnce` on each asked tool, the MCP's one `decide` step, Settings →
Hive's group, the Confirm bar's "Asked because", the Activity's "Done without a Confirm", the
texts and `hive.nucleus`.

**Learned**:
- **Today's code had two ways past Hive's guards behind a Confirm**, harmless while the person
  confirmed but not once Alpha Ceph acts alone: `startAgent` skips Hive's usage gate and resets
  the round and answer caps, and an MCP approval queues without `by: 'hive'`. So the limits are
  per tool, and an approval without a Confirm is queued as Hive's.
- **"Restart after `failed` once" needed a count.** `restarted` is not reset by a restart, so a
  writer that fails at once would stop at once again; without counting the stops, Alpha Ceph
  would restart it forever. The count is per kind of stop, from Hive's events.
- **Opening Nucleus's page starts a conversation.** The e2e's first stand-in wrote a session of
  its own into `nucleus.json`, and the page then wrote the fake Claude Code's: every call read
  "no live process for Nucleus's session session-…". The stand-in now takes the session the record
  names, as a real start does. The proof's words said exactly what was wrong.
- **The proof needs no state.** The bridge is the oldest child running this view's bridge
  arguments: a later hook or command made to look like it is younger. Nothing to keep across a
  restart of `symbiote view`.

**Verification**: tests first. The proof: 13 tests, 10 red against a stub of today's rule (the key
alone), one on the real kernel (a stand-in session and its bridge child proven; the test's own
process, holding the same key, refused by its pid). The MCP path: 16 tests, 13 red against main's
`decide`; the store 5, the API 3, the export 1, the Activity 2 (red first), Settings' words 3 and
the note 2 (red first). NU8's tests that start under Hive now give a proven Alpha Ceph; the tool
list and instructions with Hive off equal main's. `pnpm check`: 290 files, 4,075 tests.
`orchestrator.spec.ts` (3 e2e tests, 17.5 s): each group set in Settings, kept out of git; a
landed Hive workspace cleaned up at once by the stand-in, recorded "Done without a Confirm ·
Clean-ups"; a writer stopped for an unseen turn started again at once; the spec's own bridge with
the same key asked, its Confirm naming its pid; Hive off, Alpha Ceph's own call asked.

## NU10 real check — a stolen key asks, Alpha Ceph's own process acts at once (2026-11-15, branch `feature/nu10-alpha-ceph-orchestrator`)

A scratch repository at `/tmp/hive-hv3/loc`, this branch's build, its own view and cache, Hive on,
every group on; removed after. The numbers are in the plan's Results. The proof read
"Proven" on a real background session (pid 97009, its bridge 10659 as its child); a bridge with
the key stolen from the MCP file and from `/proc/10659/environ` called all eleven asked tools twice:
each waited for a Confirm naming its pid, or was refused by the work's state; the real Alpha Ceph,
in its live session, cleaned up a landed Hive workspace and marked merged work at once, recorded.
The person's 5-hour window was at 99 %: Hive's gate held the writer 97 minutes, and the prompted
half waited for the reset.

**Learned**:
- **A message from the page reaches Alpha Ceph without its tools** on Claude Code 2.1.325: the
  page's send stops the idle session and resumes it, and the resumed turn starts with
  `pendingMcpServers: ["symbiote"]`, about 200 ms before the bridge connects. Alpha Ceph answered
  "The Symbiote MCP server was still connecting". `main` sends the same way: a fix of its own.
- **The base prompt contradicted the orchestrator**: Nucleus's text (kept byte for byte for normal
  mode) says every clean-up and merge waits for the person and only when they said so; Alpha Ceph
  repeated it while its tools were missing. Hive's text now says it replaces that rule for the tools
  that act at once (a test checks it; normal mode's text is still main's by its SHA-256).

Not verified: Codex as Nucleus, macOS, a forger that writes Claude Code's session files or plants
code in Alpha Ceph's process (decision 1119's residual).

Merged into main (2026-11-15).
