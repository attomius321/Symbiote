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
