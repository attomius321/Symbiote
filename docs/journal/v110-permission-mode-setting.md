# Journal: V110 — The agents' permission mode in Settings: every start's default

[Index](../JOURNAL.md) · [Plan](../plan/v110-permission-mode-setting.md)

## V110 spike — where a start's mode comes from, and what Ask cost (2026-11-14, branch `feature/permission-mode-setting`)

Read the code that picks a start's permission mode (the CLI's config, the Start page, Nucleus's
start tool), and measured Ask on the six workspaces Nucleus started on 2026-11-14 from their
records (`symbiote/workspaces/fix/*.json`) and threads (`symbiote/threads/fix/*.jsonl`).

**Learned**:
- **Ask stopped every start Nucleus made after the fix.** All six records hold
  `permissionMode: "default"`; this repository's `symbiote/config.json` has no `agent` key. The
  five started at 14:21 first waited on a prompt after 16, 30, 34, 51 and 182 s (Bash three times,
  Edit twice). The one started at 10:58, before fa606a2b was merged, ran in `auto`: its first
  question came after 25 minutes.
- **The server already does the default.** `readWorkspaceConfig` reads the file at each call, and
  a start without a mode takes `agent.permissionMode` (`workspace-lifecycle.ts:161`): the setting
  needs a control and a writer, not a new path.
- **The Start page does not remember the last start's mode.** After a start its draft keeps only
  the kind (`StartPage.tsx:339`); its first choice is the config's mode, read at each visit. A
  mode is in the draft only once picked in it, and stays for that draft.
- **Claude Code's own words for its modes.** 2.1.325's lesson on permission modes (in its
  binary): "default — ask before every edit", "accept edits — edit freely, ask for commands",
  "plan — research and propose, never touch files", "auto — Claude decides what is safe"; and
  "Auto mode approves routine actions automatically and only checks in on risky ones". "Edit
  freely" leaves out what fix/default-permission-mode measured: Accept edits runs `rm`, `mv`,
  `cp` and `sed` unasked. The page's sentence says so.
- **Nucleus's Confirm names no mode.** Its words give the agent, model, effort, plan first and
  the branch started from (decision 584); `permissionMode` is not among `START_FIELDS`, so the
  tool refuses it as an unknown argument.

## V110 — the agents' permission mode in Settings, every start's first choice (2026-11-14, branch `feature/permission-mode-setting`)

Settings' Agents list opens with **Workspace agents**: Permissions as three radio rows, each mode
with what it does in Claude Code's words, saved as `agent.permissionMode` when picked
(`/api/settings/agent`). Every normal-mode start that names no mode takes it: the Start page's
first choice and Nucleus's `start_workspace`. `start_workspace` takes `permissionMode` for one
start, alone or in each of `workspaces`, and its Confirm names each start's mode. Decisions
1090–1091.

**Learned**:
- **The start path needed nothing.** The server reads `symbiote/config.json` at each start, so
  the setting needed only a writer and a page. The one start-side change is in the MCP's words: a
  start naming Claude Code and no mode now reads the options, to name Settings' mode.
- **A controlled radio fails Playwright's `check()`.** The radios followed the saved value only,
  so the click changed nothing until the save answered, and `check()` said "did not change its
  state". The page now shows the pick at once, and the saved mode again if the save fails.
- **Three columns do not fit a phone.** At 390 px the name column (120 px) and the mode names
  left the sentences two words a line. At 520 px and under, the name now sits above the choices
  and each sentence under its mode's name.
- **The style skill's `shots.mjs` hangs on every page since V94.** It waits for network idle,
  and the page's server-sent stream never closes: a 30 s timeout. Screenshots here came from a
  script that waits for the radios (`packages/viewer/coverage/v110/shots.mjs`, not committed).
- **`writeConfig` lays out the section it adds a key to.** An `agent` object on one line became
  one key a line in the file's indentation. The other sections stayed as written.
- **Three older e2e specs counted Settings' list** (`settings.spec` twice, `alpha-ceph.spec`): one
  more entry, Workspace agents, first among the agents.

**Verification**: tests first, red for the right reasons: the module missing, no field in the
tools' schema, no mode in the Confirm's words, `permissionMode` refused as an unknown argument,
and the route not found. `pnpm check` ran 3,910 tests in 280 files; `pnpm build` passed. The
tools' snapshot changed only by the new field (in `start_workspace`, its `workspaces` items and
`suggest_settings`) and `start_options`' description.

The first full `pnpm test:e2e` failed 4 of 497. Three were the list counts above. The fourth,
`events.spec`'s 500 ms push-timing test ("a review from another process"), passed alone and in
the second full run, which passed the viewer's 497 of 497 and the nexus's 32 of 32.

The new e2e test picks Auto in Settings and finds `{ "agent": { "permissionMode": "auto" } }` in
the file, kept on reload. The Start page then offers Auto first, and the fake agent gets
`--permission-mode auto`. A draft's own Accept edits outlives a change of Settings to Ask and
starts in `acceptEdits`. The next Start page offers Ask. A batch Confirm from Nucleus lists
"in Ask mode" and "in Auto mode", and the two agents get `manual` and `auto`.

Screenshots of the page, dark and light, at 1,440 and 390 px, with a row's hover, looked right
after the two layout fixes above.

Not verified: a real Claude Code start. The fake agent records the flag, and
fix/default-permission-mode showed Claude Code taking `--permission-mode` by name. Hive mode's
note on the page was checked by unit test only, not in a browser with Hive on.

Merged into main (2026-11-15).
