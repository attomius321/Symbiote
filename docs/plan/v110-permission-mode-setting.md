# V110 — The agents' permission mode in Settings: every start's default

[Index](../PLAN.md) · [Journal](../journal/v110-permission-mode-setting.md)

**Status:** built (2026-11-14), on branch `feature/permission-mode-setting` (the workspace's,
from `main` at `d531987`); the plan agreed by the person on 2026-11-14; merged into `main` on 2026-11-15.

**Problem** (the brief: "the one from Settings would be the default"). Since fa606a2b (merged in
834128ae), Symbiote passes Ask to Claude Code as `--permission-mode manual`
(fix/default-permission-mode). A normal-mode start that names no mode takes
`agent.permissionMode` from `symbiote/config.json`, `default` (Ask) when absent. Nothing in
Settings sets it, and Nucleus's `start_workspace` cannot pass a mode. This repository's config has
no `agent` key, so every start from Nucleus asks before each edit and most commands. The six fixes
Nucleus started on 2026-11-14, from their records and threads:

| Workspace | Started | Mode | First permission prompt |
|---|---|---|---|
| `fix/agents-no-session-messages` | 10:58, before the fix's merge | `default` | an `AskUserQuestion` after 25 min (it ran in `auto`) |
| `fix/writer-npm-update-check` | 14:21 | `default` | Bash, after 16 s |
| `fix/classifier-own-answers` | 14:21 | `default` | Bash, after 30 s |
| `fix/issue-start-parts` | 14:21 | `default` | Bash, after 34 s |
| `fix/issue-resumed-answer` | 14:21 | `default` | Edit, after 51 s |
| `fix/queue-landing-push` | 14:21 | `default` | Edit, after 182 s |

Four of the five started after the fix waited on a prompt within a minute, the fifth after three.

What holds already: the server reads the config at each start (`readWorkspaceConfig`, no cache),
so a start without a mode of its own already takes `agent.permissionMode`
(`workspace-lifecycle.ts:161`). The Start page's first choice is the same value, read at each
visit (`workspace-options.ts`, `StartPage.tsx:238`). It does not remember the last start's mode:
after a start its draft keeps only the kind (`StartPage.tsx:339`). A draft left unstarted keeps a
mode picked in it, for that draft.

**Goal**: Settings shows the agents' permission mode (Ask, Accept edits, Auto), each with a short
sentence in Claude Code's own words, and saves it as `agent.permissionMode`. It is the first
choice of every normal-mode start: the Start page's and Nucleus's `start_workspace`, one start or
several. `start_workspace` takes an optional `permissionMode` for one start, and its Confirm names
each start's mode. Unchanged: Hive's writers run in `auto` (decision 773); Codex has no mode; a
resume keeps the mode its record holds; a running agent keeps its mode; the page agents' modes.

## Settings: Agents › Workspace agents (the person's choice of place)

- A new entry, **Workspace agents**, first under **Agents**: the agents a workspace starts, with
  one row today, **Permissions**. A setting's entry (no prompts), found by the list's filter with
  `agent.permissionMode`, `permission`, `ask`, `accept edits`, `auto`.
- The row is a radio group, each mode a row: the drawn radio (`ui/controls.css`), its name and its
  sentence beside it, as the review tab's verdicts. The person's choice over a three-way switch:
  all three sentences show at once. Saved when picked; written as picked, Ask included
  (`"default"`): a choice made, not Symbiote's default left to change.
- The sentences, from Claude Code 2.1.325's own words (its lesson on the modes: "default — ask
  before every edit", "accept edits — edit freely, ask for commands", "auto — Claude decides what
  is safe"; and "Auto mode approves routine actions automatically and only checks in on risky
  ones"), kept true to what each does (fix/default-permission-mode measured Accept edits running
  `rm`, `mv`, `cp`, `sed` unasked):
  - **Ask**: Asks before every edit, and before commands your settings do not allow.
  - **Accept edits**: Edits freely and runs file commands (rm, mv, cp, sed…) unasked; asks for
    other commands.
  - **Auto**: Claude decides what is safe: it approves routine actions and checks in on risky ones.
- Its "?" says: the Start page's first choice and Nucleus's when it names none; a start's own
  choice holds for that start only; an agent started again keeps its mode; Claude Code's only
  (Codex runs in its sandbox); saved in `symbiote/config.json` (`agent.permissionMode`). While
  Hive mode is on, a note: Hive's writers run in Auto whatever this says.
- After a save the prompts are read again, as an agent page does: the file's version changed.

## The setting's API (`packages/cli/src/agent-setting.ts`, `server.ts`)

- `GET /api/settings/agent` → `{ file, permissionMode }`; `POST { permissionMode }` writes it
  with `writeConfig(root, ['agent', 'permissionMode'], …)` (the rest of the file as it was) and
  answers the setting after it. Refused: an unknown mode (400), a file that is not JSON (409).
  Beside `check-setting.ts`; the types in core (`AgentSetting`).

## `start_workspace` (`mcp-tools.ts`, `mcp-workspaces.ts`)

- `permissionMode` joins `START_FIELDS` and the schema's `startFields` (`default`, `acceptEdits`,
  `auto`): one start, and each of `workspaces`. Absent, the start takes Settings'.
- Its Confirm's words name each start's mode after its model and effort: "with Claude Code on opus
  at high, in Auto mode, plan first". The start's own, else Settings'; Auto while Hive mode is on
  (every start then is Hive's, decision 773). None for Codex.
- A `permissionMode` with Codex is refused before the Confirm, in the start's words ("a permission
  mode is Claude Code's: Codex runs in its sandbox"), as an unknown agent is.
- The CLI names the modes as the viewer does: `PERMISSION_NAMES` beside `AGENT_NAMES`.

## The Start page

- Its choice keeps its logic: the draft's own pick, else Settings'. Its tip adds where the first
  choice is set: Settings, Workspace agents.

## Verification

1. **Tests first** (red before): the setting's service (read, write, the rest of the file kept,
   400, 409) and its routes; a start after the setting is written runs in that mode, one with its
   own mode keeps it; `start_workspace` passes `permissionMode` (one start, a batch), its words
   (its own, Settings', Hive, none for Codex), Codex's refused; the tools' snapshot
   (`mcp-tools.json`); the Settings list's entry and filter; the mode's words.
2. **e2e**: `settings.spec` (no key shows Ask; Auto picked writes `"auto"`, kept on reload; each
   sentence shown), the Start page then offering Auto first and the fake agent given
   `--permission-mode auto`; a draft's own pick for that draft only; a Confirm's words with the
   mode.
3. **Nothing else changes**: Hive's start still `auto`; a resume still the record's mode; Codex's
   start unchanged; the tools' descriptions changed only by the new field.
4. **Viewer**: `pnpm test:e2e`; the page in both themes at 1× (viewer-check), the page frame and
   targets specs.
5. **Cost**: none at run time (one more read of the config file at Settings' open).

Not planned: a real Claude Code start. The e2e's fake agent records the flag, and
fix/default-permission-mode showed Claude Code taking `--permission-mode` by name.

**Risks**

| Risk | Mitigation |
|---|---|
| `symbiote/config.json` is committed: a branch that changes `agent.permissionMode` changes every start once merged | As every key there today (the brief keeps the mode in it); the page says the file, and git shows the change |
| A Confirm that names Settings' mode, which changes before the person confirms | A late yes prepares the call again (decision 994): the words are read again then |
| Auto chosen as every start's default runs more unasked | The choice is the person's; the sentences say what each does; Ask stays Symbiote's default |

## Milestones

| # | Milestone | Output |
|---|---|---|
| V110 | The setting, its page, `start_workspace`'s field and words, the docs | this branch |

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1090 | Where a normal-mode start's permission mode comes from | **Settings' (Agents › Workspace agents, `agent.permissionMode`) is the first choice of every start: the Start page's and Nucleus's `start_workspace`. A start's own choice holds for that start only; a resume keeps its record's mode; Hive's writers stay `auto` (773).** Written as picked, Ask too | The person: "the one from Settings would be the default"; Ask passed for real since fa606a2b stopped five of five Nucleus starts on prompts |
| 1091 | How Nucleus picks a start's mode | **`start_workspace` takes `permissionMode`, one start and each of `workspaces`; its Confirm names each start's mode (its own, else Settings', Auto in Hive mode); one with Codex is refused before the Confirm** | The person confirms the mode a start runs in, as its model and effort (decision 584) |

**Not in V110 (later)**: `agent.kind` and `agent.model` on the same page; a mode for Codex; the
mode of an agent already running.

## As built (V110)

- **A mode the file sets that starts do not use** (`plan`, `bypassPermissions`): the API names it
  (`unlisted`) and the page says starts use Ask until a mode is picked. Not in the plan; found
  reading `readWorkspaceConfig`, which drops such a value without a word.
- **The pick shows at once.** The radios first followed the saved value only, and the e2e's
  `check()` found the click changed nothing until the save answered. The pick is shown while it
  is saved, and the saved mode again if the save fails.
- **Listed without the prompts.** When `/api/settings/prompts` fails, Settings still lists Agents
  with Workspace agents: the page reads no prompt.
- **The Confirm's words** say `in Ask mode`, `in Accept edits mode`, `in Auto mode`, and
  `in Auto mode (Hive)` while Hive is on (read from the MCP's `withoutConfirm`). A start that
  names Claude Code and no mode now reads the start's options for Settings' mode, as a start
  naming no agent already did.
- **`suggest_settings` lists `permissionMode` too**: it takes `start_workspace`'s fields so one
  brief fits both (decision 997), and reads only the brief. `start_options`' description says
  Claude Code's agent carries Settings' mode.
- **A phone's width**: at 520 px and under, Permissions sits above its choices and each mode's
  sentence under its name. The screenshots at 390 px showed the three columns cut the sentences to
  two words a line.
- **`writeConfig` lays out the section it adds to**: `{ "kind": "codex", "model": "opus" }` on one
  line becomes one key a line, in the file's own indentation; the other sections stay as written.
  As every key Settings writes.

**Results.** `pnpm check`: 3,910 tests in 280 files. `pnpm test:e2e`: the viewer's 497 of 497 and
the nexus's 32 of 32 (the first run's four failures in the journal). The new e2e test goes from
Settings to two real starts of the fake agent: Auto from Settings, then a draft's own Accept
edits, then Settings' Ask offered again. Nothing changes at run time beyond one read of the config
file when the page opens. Not verified: a real Claude Code start, and the Hive note in a browser.
