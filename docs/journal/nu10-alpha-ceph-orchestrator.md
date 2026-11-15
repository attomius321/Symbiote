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
