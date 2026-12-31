# Commands and keys

This page lists the `symbiote` command's commands and options, and the keys of the app it opens.
To install Symbiote and start a first workspace, see the [README](../../README.md). It also
explains the terms this page uses: workspace, merger, verdict, Nucleus and the others.

## Commands

| Command | What it does |
|---|---|
| `symbiote view [<base> [head]]` | Opens the app. Without revisions, it opens on the Overview (`/overview`), with your workspaces in the sidebar. With revisions, it opens on that comparison. It runs until you press Ctrl+C or close its window. It serves the pages it started with: after Symbiote is built again (`pnpm build`, `./install.sh`), start it again to get the new ones. In a folder that is in no repository, `--init` runs `git init` first; it refuses [the folders the projects window refuses](../guide/pages.md#open-a-folder-that-is-no-repository). |
| `symbiote diff <base> [head]` | Compares `head` (default `HEAD`) with `base` and prints the changed symbols and the findings. |
| `symbiote pr [<number>]` | Opens a GitHub pull request or a GitLab merge request for review. `symbiote mr` is the same command. |
| `symbiote to-check <base> [head]` | Breaks the changed code on purpose, one small slip at a time, in a copy of the project, and runs its tests. Prints each place where no test failed, and what stands out beside them. The project needs Vitest, and the broken code runs in a sandbox, on Linux with bubblewrap. It takes minutes. See [Start with the code no test holds](../guide/review-and-ci.md#start-with-the-code-no-test-holds). |
| `symbiote merge <branch>` | Merges the commit that your review of `branch` approved, as **Merge into** does in the app, and prints each step. |
| `symbiote activity [<branch>]` | Prints a workspace's activity as one Markdown file, as its **Thread** view shows it, for you or an agent to read. Without a branch, the checked-out branch's workspace: an agent runs it in its worktree. With `--nucleus`, Nucleus's activity. No running `symbiote view` is needed. See [An exported activity](#an-exported-activity). |
| `symbiote mcp` | Gives an agent of yours Symbiote's tools. See [Symbiote's tools for your own agent](#symbiotes-tools-for-your-own-agent). |
| `symbiote app install` | Adds Symbiote's window to your desktop's apps, on Linux and WSL. `symbiote app uninstall` removes it. |
| `symbiote-nexus` | Opens the [projects window](../guide/pages.md#the-projects-window): every `symbiote view` running on this machine as tabs of one window, the repositories it knows, and your home's folders as a tree. It starts a Symbiote in a repository, or makes a folder one with `git init` after asking you. It serves on port 7347; run it again and it opens the one running. It runs until you press Ctrl+C or close its window. Closing it stops no Symbiote, not even the ones it started. `./install.sh` adds it to `~/.local/bin`. |

`symbiote diff`, `symbiote view` and `symbiote to-check` compare `head` with the *merge base*: the
last commit that `head` and `base` share. A pull request is compared the same way. To compare with
`base` itself, add `--no-merge-base`.

In a GitHub Actions or GitLab CI job for a pull or merge request, `symbiote pr` takes the number
from the job.

To see a command's options, run `symbiote <command> --help`.

## The address it prints

`symbiote view` and `symbiote pr` print the address they serve. Its end is a key that opens it once:

```
Symbiote viewer: http://127.0.0.1:41234/#k=Xq3v…  (Ctrl+C to stop)
```

The page trades the part after `#k=` for the run's page key, takes it out of the address and keeps
the key in that browser. A reload and any other tab of the same browser can then change things too,
a bookmark's included. Symbiote's window and the browser tab Symbiote opens get an address of their
own, so the printed one is still unused. The projects window gets a new one for each Symbiote it
shows.

A browser that never opened such an address shows Symbiote, but cannot change anything or answer a
**Confirm**. It says **Open from Symbiote**. Its **Open Again** asks `symbiote view` for a new
address: Symbiote opens it in your browser if it opened the browser at the start, and prints it
otherwise. See [What keeps other programs out](configuration.md#what-keeps-other-programs-out).

## How the app stays up to date

`symbiote view` tells its pages at once when something changes: an agent's state, a commit, a
review, an ask or a merge's step. It also tells them who talks to whom. In Hive mode, those are the
messages between Hive, its agents and the queues. In normal mode, they are your messages, what
Nucleus starts and asks, what waits for you, and the merge queue's steps.

Each browser gets one stream of these changes, `GET /api/events` (server-sent events). Its first
event is the whole state, then only what changed. Of the asks it says only that they changed: the
page reads them with its key. One tab of the browser holds the stream and passes it to the other
tabs, terminals' output included. Chrome gives a site 6 connections, and one stream per tab would
take them all.

Symbiote learns of a change from:

- what it writes itself: records, merges, Symbiote's tools' asks, Hive's and the issues' events;
- the files other processes write: `symbiote/` (the issues' records too) and git's branches (a
  commit made in any terminal);
- each hook of an agent it started, which tells the running `symbiote view` once it has written;
- Claude Code's list of sessions, read every 5 s while an agent works or waits;
- Codex's app server, which says when a thread's state changes;
- and, while a page is open, a read of everything every minute.

A change shows in under half a second. On a disk that reports no file changes (a repository under
`/mnt/c` in WSL), the hooks and the reads above still bring each change. So does the read every
minute.

Some changes reach Symbiote only by the read every minute: a worktree removed or edited in a
terminal, or an idle agent's state that changed with no hook. **Refresh the workspaces**, the
button beside **+** in the sidebar, reads them now. It sends `POST /api/events/refresh`:
`symbiote view` reads Claude Code's list of sessions anew, then the workspaces, reviews, merges,
Nucleus and Scribe. It sends what changed to every page and answers with all five. Without a
stream, the page reads the five itself.

Without a stream, each page asks `symbiote view` every few seconds instead. That is so with `?poll`
in the page's address, and with `SYMBIOTE_EVENTS=off`.

## Sample output

This is `symbiote diff main` on a branch that adds one function, removes one and changes one:

```
main (4254d3d) → HEAD (af06839), merge-base 4254d3d
1 file changed · 3 symbols changed: 1 added, 1 removed, 1 modified

Findings
  ✖ removed-still-referenced  src/math.ts#legacy
      legacy was removed but is still used by 1 symbol: old
  ⚠ orphan-added              src/math.ts#triple
      triple is new and nothing references it
  ℹ signature-changed         src/math.ts#add
      add changed its signature compatibly; existing users keep working (2 users, 1 untouched)

M  src/math.ts
     ~ function    add  (signature, body)  · used by 2
     - function    legacy  · used by 1
     + function    triple
```

The [review guide](../guide/review-and-ci.md#findings) explains each finding.

## An exported activity

**Export Thread as Markdown**, under **⋯** on a workspace's page, and `symbiote activity` give the
same file. **Export Activity as Markdown**, on Nucleus's page, gives Nucleus's. The file holds the
whole record, not only the newest megabyte that the page reads. The `activity` tool gives an agent
the end of the same file, as this section's last lines say. Values
of your environment variables named like secrets, and tokens by their shape, are replaced with
`[redacted]`.

The Markdown file starts with front matter: the branch, the agent, its model and effort, the first
and last times, the time zone, and the counts (messages, calls, failed calls, commits). If part of
the activity could not be read, for example calls made before Symbiote recorded them, the front
matter also has `complete: false` and a `missing` list. The brief follows, then the timeline, with a
heading for each day:

- Symbiote's prompt, your messages, the agent's reports and questions, and the review's verdict
  are headings, with their text quoted in full.
- Each call is one line: its time, the tool, what it worked on, its exit code and how long it
  took. A failed call has its command and the end of its output under it.
- Sessions starting and ending, and commits, are lines at their times.
- Nucleus's file has a heading for each conversation. It also shows what its gate refused, the
  pages it read, a search's results, Symbiote's record of each tool call, and each **Confirm**
  with your answer.

With `--format jsonl` (**Export Thread as JSON Lines**), the file is one JSON object a line: a
header (`"record": "export"`), then every line as Symbiote recorded it, oldest first. Each line's
`record` names where it came from: `workspace`, `thread`, `tool`, `commit`, `verdict` or `nucleus`.
Use it with a script, for example `jq`.

The `activity` tool gives the Markdown, with the newest messages that fit in 60 KB. The file
says how many it left out, and `symbiote activity` gives all of it.

## Options

| Option | Commands | What it does |
|---|---|---|
| `--json` | diff, pr, to-check | Prints the graph JSON: `diff` instead of its summary, `pr` instead of opening the app. The [graph schema](../graph-schema.md) describes it. `to-check` prints its own result as JSON. |
| `--out <file>` | diff, pr, activity | Also writes the graph JSON to a file. `activity` writes its export to the file instead, and prints the file's path. |
| `--format <format>` | activity | `markdown` (default) or `jsonl`. |
| `--nucleus` | activity | Exports Nucleus's activity instead of a workspace's. |
| `--codequality <file>` | diff, pr | Also writes the findings as a GitLab Code Quality report. |
| `--fail-on <level>` | diff, pr | Exits with 1 if a finding is at or above the level you give: `error`, `warning` or `info`. `pr` then prints the summary instead of opening the app. |
| `--since <rev>` | diff, view, pr | Marks each changed symbol as new, updated or the same as in an earlier head of the change, for example before a push or a rebase. |
| `--project <path>` | diff, view, pr | The tsconfig to load, relative to the repository root. Default: `tsconfig.json`. |
| `--depth <n>` | diff, view, pr | How many steps of unchanged callers and callees to include. Default: 1. |
| `--plugin <name\|path>` | diff, view, pr | Analyzes with a framework plugin, such as `angular` or `qwik`. You can repeat it. |
| `--no-merge-base` | diff, view, to-check | Compares with `base` itself. |
| `--no-browser` | to-check | Leaves the browser tests out. The check takes minutes less, and more places are left to look at. |
| `--no-sandbox` | to-check | Runs the broken code without a sandbox, for example on macOS. That code can then delete, send or stop anything your user can. |
| `--port <n>` | view, pr, symbiote-nexus | The app's port. Default: any free port; 7347 for `symbiote-nexus` (`0` for any free one). When the projects window already serves on the port, `symbiote-nexus` opens it; when another program does, it says so and ends. |
| `--browser` | view, pr, symbiote-nexus | Opens your browser instead of Symbiote's window. |
| `--no-open` | view, pr, symbiote-nexus | Opens neither. Open the address it prints yourself: its end opens it once (see [The address it prints](#the-address-it-prints)). |
| `--summary` | pr | Prints the summary instead of opening the app. |
| `--post-findings <level>` | pr | Posts new findings at or above the level as comments on their lines, instead of opening the app. A finding posted by an earlier run is not posted again. |
| `--forge <name>` | pr | `github` or `gitlab`, for a host whose name does not say which it is. |
| `--remote <name>` | pr | The remote to read and fetch from. Default: `origin`. |
| `--into <branch>` | merge | The branch to merge into. Default: the branch the workspace is reviewed against, else the branch it started from, else the target named in your approval, else the default branch. |
| `--strategy <how>` | merge | `merge` (a merge commit) or `fast-forward` (the target moves to the approved commit, with no new commit; refused when the target has commits the branch lacks). Default: `merge.strategy`, else `merge`. On a fast-forward that waits because its target moved, `--strategy merge` merges it with a merge commit instead. |
| `--land` | merge | Lands a merge that waits for you: one with no check, or one that git refused to land. |
| `--approve` | merge | Approves the merger's resolution of a conflict, which lands it. |
| `--again <words>` | merge | Asks the merger again, with what to change or your answer to its question. |

Every command exits with 0 when it succeeds, 1 when it fails or a `--fail-on` level is reached,
and 2 when its arguments are wrong.

## Keys

To go to a workspace, an issue, a page, a command or a setting by its name, press Ctrl+K (⌘K on
macOS), on any page and in a text box too. In one of Symbiote's terminals, press Ctrl+Shift+K,
because Ctrl+K is the shell's own key there. On macOS, ⌘K works in the terminals as well. Then type
a part of the name.

| Key | In the list Ctrl+K opens |
|---|---|
| ↑, ↓ | Move through the list |
| Enter | Open what is picked, or do it. With nothing typed, the list starts with what waits for you |
| Esc | Close the list |

To try a background from there, type `background` and press Enter. The window then shows each
background as you move through the list. Enter keeps the one you see, and Esc goes back to the one
you had. A theme and an accent colour work the same way.

The other keys work when the focus is not in a text box, but for Ctrl+S on Skills and Ctrl+Enter
(below). A change's pages and Live list their keys under the **?** beside the page's title. Git
lists its keys under **Keyboard Shortcuts**, in its **⋯** menu.

In the review of a branch that Symbiote checks, `1`, `2` and `3` open **To Check**, **Files** and
**Graph**. **To Check** has these keys:

| Key | On To Check |
|---|---|
| j, k | Next or previous place |
| y | The code is right; again, take the answer back |
| t | Ask the agent for a test here; again, take it back |
| c | Comment on the place |
| o | Open the place in VS Code |
| g | Show the place's lines on Files |

| Key | On Git | A change's Files page | A change's Graph page |
|---|---|---|---|
| j, k | Next or previous commit (above the first: your uncommitted changes); with a file shown, its next or previous file | Next or previous file | Next or previous changed symbol. A stylesheet or a test file drawn as one card is one stop |
| / | Find a branch | Search the changed symbols | Search the changed symbols |
| c | Check out the commit or one of its branches (asks first) | In a review, comment on the file's first change | In a review, comment on the selected symbol |
| r | | | Mark the selected symbol reviewed; again, unmark it. On a card of a whole stylesheet, all its rules |
| R | | | Mark every changed symbol of the selected symbol's file reviewed; again, unmark them |
| v | | In a review, mark the file viewed, and its changed symbols reviewed; again, unmark them | |
| x | Compare two commits: press it with one selected, click the other, then press Enter. If you press Enter at once, the commit is compared with its parent | | |
| f | Find a commit: Enter and Shift+Enter step through what it finds | | Show only the selected symbol and the symbols it links to; again, show the others too |
| F | | | The whole change, with nothing selected; again, the worst error or warning, with only its links. The next change that has an error or a warning opens on the one of these two views you used last |
| p, P | | | Show only the next or the previous project, in a monorepo |
| o | Open the file shown as a diff in VS Code | Open the file in VS Code at its first change | Open the selected symbol in VS Code |
| g | | The Graph page, with the symbol selected whose line you clicked last | The Files page, at the selected symbol's first changed line |
| Esc | Back to the commits from a file shown; stop comparing | Close the comment box | Select nothing |
| Alt+← | | | Back to the symbol you came from, after a click on another one's name in the details; otherwise, the browser's Back |
| [ | Hide the sidebar, or show it again | Hide the change's list, which stands in the sidebar's place, or show it again | The same |
| ] | Hide the commit's details, or show them again. `d` does the same | Hide the inspector, or show it again: the change's commits, findings and workspace | The same. With a symbol selected, the inspector has the symbol's details |

These keys work on the Overview, Live, Git, Nucleus, Skills, Monitor, Issues, History, Settings
and a workspace's page. In a change, only `n` and `w` work as they do here. The others do nothing
there, or what the table above says.

| Key | What it does |
|---|---|
| t | The Overview: what waits for you and the day; Hive's day in Hive mode |
| l | Live: who acts now and the hand-offs, as a graph; Hive's workspaces in Hive mode |
| n | Open **New Workspace** (**New Goal** in Hive mode) |
| g, s | Git, Settings |
| a | Nucleus |
| i | Skills. ↑ and ↓ move between them in its list, and Ctrl+S saves the open one, also while you type in it |
| m | Monitor |
| u | Issues: the issues of `origin`'s GitHub or GitLab |
| h | History: the cleaned-up workspaces. ↑ and ↓ move between them in its list |
| w | Move to the workspaces in the sidebar. ↑ and ↓ move between them, and Enter opens one. If a page's own list stands in the sidebar's place, as in a change, `w` shows the sidebar there and Esc brings the list back |
| [ | Hide the sidebar, or show it again |
| ] | Hide the inspector, the pane at the right, or show it again |

On **Live**, these keys pick something in the graph and open what is picked. The tooltip of a button
in the details names its key, and the **?** beside the page's title lists every key.

| Key | What it does on Live | In Hive mode |
|---|---|---|
| j, k | Pick the next or previous workspace, row by row from the top | The same |
| →, ← | Go through the steps on the picked workspace's card (Plan, Work, Review, Merge), then the discs in the middle of the page; ← from the first disc goes back to the workspace | The same, with Hive's steps |
| Enter | Open the picked workspace's terminal | The same |
| r | Open its review | Open its **Run** view |
| o | Open its thread: its plan or its last report | Open its issue on the Issues page |
| Shift+O | | Open its pull or merge request, or else its issue, on GitHub or GitLab |
| y | Pick the next thing that waits for you | The same |
| f | Show the whole graph | The same |
| +, − | Zoom in or out | The same |
| ] | Hide the inspector, which has the details, or show it again | The same |
| Esc | Pick nothing: the details show what waits for you and which agents work | Pick nothing: the details show what is in flight and how Hive is set |
| ? | Show every key | The same |

In a workspace's terminal, every key is the agent's or the shell's. The exceptions are Ctrl+Shift+K,
which finds anything by its name, and the keys of your browser or of the window.

- **To answer the agent**, click the middle of the toolbar when it waits for you: its panel names
  the keys. When Claude Code asks for a permission, for example, Enter allows it, and Esc says no
  and ends the agent's turn. For Codex, press `?` in its empty prompt to list its keys.
- **To open a path** the agent printed in VS Code, Ctrl+click it (on macOS, Cmd+click).
- **To paste an image**, press Ctrl+V (on macOS, Cmd+V).

**Split**, in the toolbar, shows the agent and a shell side by side, and stays on through a reload.
**Focus**, under **⋯**, shows the page alone, with no sidebar and no inspector, in every workspace.
Neither has a key.

The projects window (`symbiote-nexus`) has keys of its own:

- With the focus on its tabs, ← and → move to the previous or next tab, and Home and End to the
  first or the last.
- `/` or Ctrl+K puts the focus in the field that finds a project.
- In the field, ↑ and ↓ move the pick, and Page Up and Page Down move it by ten rows. Enter shows
  the tab of the picked project if it runs, and opens it otherwise. Esc clears the field.
- With the field empty, → opens the picked folder in the tree, and ← closes it or goes to the folder
  that holds it.
- In a path, which starts with `~/` or `/`, Tab completes the name, → goes into the picked folder,
  and Backspace right after a `/` goes up one folder.

In a Symbiote's tab, the keys go to that Symbiote. To come back, click **Projects**.

In a text box where you write a comment, a brief, a reply, a prompt or a commit's message,
Ctrl+Enter saves, starts, sends or commits. On macOS, use Cmd instead of Ctrl.

## Symbiote's tools for your own agent

`symbiote view` offers what its pages do as tools over MCP, the Model Context Protocol: list the
workspaces, start one, review a branch, merge it. Nucleus uses these tools, and you can give them to
your own agent. The agent reaches them through `symbiote mcp`, which finds the `symbiote view`
running for the repository the agent works in. If none is running, each tool says so.

To add the tools to Claude Code:

```sh
claude mcp add symbiote -- symbiote mcp
```

To add them to Codex, put this in `~/.codex/config.toml`:

```toml
[mcp_servers.symbiote]
command = "symbiote"
args = ["mcp"]
```

An agent does not read your shell's aliases. `./install.sh` adds `symbiote` as a command, which an
agent finds on your `PATH`. If `symbiote` is only an alias, write the full command instead:
`node <Symbiote's folder>/packages/cli/dist/bin.js mcp`.

| Tools | What they do | Asks you |
|---|---|---|
| `overview` | What needs you: workspaces that wait or are ready (a merged one is only counted), those [Hive](#what-the-tools-say-of-hive) stopped or whose request waits for your merge, merges that wait; asks that lapsed, and what became of them; while Hive [watches a label](configuration.md#watching-a-label), the issue queue (each issue's state and what it waits for) | |
| `workspaces`, `workspace`, `thread` | The workspaces; one workspace with its brief, its worktree's folder, commits and files; its agent's thread. Of one Hive drives, [where Hive is with it](#what-the-tools-say-of-hive) too | |
| `activity` | A workspace's activity (or, with `nucleus: true`, Nucleus's) as [an exported activity](#an-exported-activity): its newest messages within 60 KB | |
| `start_options`, `start_workspace` | What a start takes here; a start, or with `workspaces` up to 10 in one **Confirm**. The request names the model, the effort and Claude Code's permission mode each starts with. `permissionMode` (`default` for Ask, `acceptEdits` or `auto`) sets one start's mode; without it the start takes [the one in Settings](configuration.md#the-settings-file-symbioteconfigjson). Refused for Codex, which has no such mode. While Hive mode is on, every start runs in `auto` | Yes, to start; not Nucleus's start while [Start workspaces without a Confirm](configuration.md#starting-workspaces-without-a-confirm) or Hive mode is on |
| `suggest_settings` | Suggested settings for a brief, as **Suggest Settings** on the New Workspace page: a model, an effort level, plan first and why. It runs one turn of the agent's small model and starts nothing | |
| `classify_issue` | Classifies an issue by its number, as **Classify** on the Issues page: take, ask or refuse, the reasons, and for a take the work and the brief it would start. It runs one turn of the classifier on your subscription (Opus at `high`, about $0.03), records the decision and starts nothing. Only with Hive mode on and [`hive.issues.about`](configuration.md#classifying-an-issue) written | |
| `start_from_issue` | Starts a Hive workspace from an issue the classifier took on its current text, as **Start in Hive** on the Issues page: the brief, branch, model and effort from the decision; `from` a branch other than the default. Refused with Hive off, for an issue not taken, a closed issue, a held take, an issue in the issue queue (the queue starts it), or one with a workspace open. Alpha Ceph [without limits](configuration.md#without-limits) starts a held take and a queued issue too. See [Starting work from an issue](configuration.md#starting-work-from-an-issue) | Yes, but not Nucleus's while Hive mode is on |
| `reply`, `stop_agent`, `restart_agent` | Send a message to a workspace's agent; stop it; start it again. While Hive checks or reviews the workspace, a message would stop that: `reply` refuses, says how long it has run, and sends with `stop: true` | Yes, to start again, unless [Alpha Ceph as orchestrator](configuration.md#alpha-ceph-as-orchestrator) lets it go at once |
| `clean_workspace` | Clean a workspace up, or with `branches` up to 20 in one **Confirm** | Yes, unless Alpha Ceph as orchestrator lets it go at once |
| `review`, `finish_review` | A branch's change as Symbiote's graph; a verdict on it. An approval queues its merge in the same **Confirm**, as **Approve** then **Merge into** do on the page; `merge: false` records the verdict alone, and `into` and `strategy` are as `queue_merge`'s | Yes, for a verdict, unless Alpha Ceph as orchestrator lets it go at once |
| `merges`, `merge_log` | The merge queue; a merge's log | |
| `queue_merge`, `land_merge`, `merge_resolution`, `retry_merge`, `recheck_merge`, `remove_merge` | The merge page's actions; `queue_merge` takes a `strategy`, `merge` or `fast-forward`, as `--strategy`. On a branch nobody approved, a workspace's or not, `queue_merge` approves its tip in the same **Confirm** | Yes, unless Alpha Ceph as orchestrator lets it go at once |
| `mark_merged` | Marks merged work in the docs, as `mark-merged.mjs` and the "Docs: merged" commit do by hand: the commands `merged` names in [`symbiote/config.json`](configuration.md#the-settings-file-symbioteconfigjson), run at the default branch's tip in Symbiote's cache, one commit, moved onto the branch and pushed as the merger does. Listed only where the repository names those commands; refused while a merge into the branch is under way | Yes, unless Alpha Ceph as orchestrator lets it go at once |
| `set_up_repository` | Sets up a new project, as [**Set Up Project**](../guide/pages.md#set-up-a-new-project) does: the first commit, with `message`; with `github: "private"` or `"public"`, a GitHub repository in your account, named by `name` or as the folder; the push. The request names the files' count, what stays out of the commit, the repository and the push. Listed only while there is no commit or no `origin`. It works in the repository `symbiote view` serves, and does not run `git init` | Yes, unless Alpha Ceph has no limits |
| `settings`, `change_setting` | Symbiote's settings in [`symbiote/config.json`](configuration.md#the-settings-file-symbioteconfigjson): each key's value, its default, what it takes and what it does; one key set, or back to its default with `null`. A value the key does not take is refused. The file is written, and not committed. Listed for Alpha Ceph alone, while Hive mode is on; neither Hive mode nor Alpha Ceph's limits are among them | Yes, to change one, unless Alpha Ceph has no limits |
| `usage`, `code_map` | Your subscriptions' usage; where the code is, by folder | |
| `wait` | Waits until a workspace's agent or a merge changes state, 10 minutes at most. While Hive mode is on, [until something is someone's turn](#waiting-for-hive), 25 minutes at most for Alpha Ceph | |

Each tool says whether it only reads (MCP's `readOnlyHint`), so your agent's client can run the
reads without asking you. An argument a tool does not take is refused before anything runs: `wait`
with `seconds` says `wait takes minutes`.

When a tool asks, the middle of the toolbar says which agent asks and what it will do, on every page
of the app, in place of what stood there. Click it to read the whole request. **Confirm** has
Symbiote do it, and nothing happens before that. If you click **Decline**, the agent is told that
nothing was done.

Several starts or clean-ups in one call are one **Confirm**, which lists them, each ticked. Untick
one and it is declined. One that cannot be done is shown with why, and is never done: a workspace of
that name exists, for example, or files are not committed. **Confirm 2** does the two that are
ticked, in order, and each row says how it went. If all went well, the request disappears. If one
failed, it stays with each one's outcome until you click **Close**. The agent gets the same, one
line each: started (or cleaned), failed and why, declined, or can't. When Alpha Ceph may clean up
only some of the workspaces it names [at once](configuration.md#alpha-ceph-as-orchestrator), those
are cleaned up, and the **Confirm** lists only the rest. Without your answer, the rest are
`waiting`.

If you do not answer within 10 minutes, the agent is told that nothing was done yet. The request
stays for 24 hours, and says that nobody answered it. **Confirm** then checks it again and does it,
and **Dismiss** drops it. `overview` tells the agent what became of it.

Only Nucleus's calls can go without a **Confirm**. In Hive mode, Nucleus is called *Alpha Ceph*:

- Its `start_workspace` goes at once while [Start workspaces without a
  Confirm](configuration.md#starting-workspaces-without-a-confirm) or Hive mode is on.
- While Hive is on, every other tool goes at once too, unless you keep limits on Alpha Ceph.
- With limits, the groups of actions you turn on under [Alpha Ceph as
  orchestrator](configuration.md#with-limits) go at once, each within its limit.
- While Hive is on, each of these needs proof that the call [comes from Alpha Ceph's own
  process](configuration.md#alpha-cephs-own-process).

Each tool's description and Symbiote's instructions to Nucleus say what goes at once, and its answer
has `withoutConfirm`: `setting`, `hive`, `orchestrator` or `no-limits`. An answer also has `past`
when the call went past a limit: which one, in words. When a call asks although it could have gone
at once, the request says why under its words: "Asked because: …". If you decline or do not answer,
the tool's answer says why too.

### What the tools say of Hive

While Hive mode is on, `workspaces` and `workspace` give each workspace Hive drives a `hive`:

- `step`, `round` and `rounds`: what Hive does with it now, and in which of how many rounds.
- `stop`, `stopped` and `note`, when Hive stopped: the kind of stop, when, and why in words.
- `runs`: the check or the review that runs now, and since when.
- `check` and `review`: the last ones, each with the commit it was of. A review says how many
  findings are `proven` (their test failed on Symbiote's rerun) and how many `unproven` (Symbiote
  could prove them neither way). A review with an `unproven` finding is not a pass. `small` counts
  the [small defects](configuration.md#the-running-reviewer) it named and left as they are.
- `landing`, `request` and `pause`, when there is one.

`workspace` adds every review in counts, the last review's findings, each with its `outcome`
(`proven`, `unproven` or `dropped`) and `why`, the small defects that its reviews left (`small`),
and `open`: what Hive had asked of the agent, or was about to ask, when it stopped.

`restart_agent` answers what Symbiote [tells an
agent](configuration.md#what-hive-does-with-a-workspace) of Hive's that is started again (`told`),
so that nobody sends it the same.

`overview` counts these workspaces by Hive's step. It says that one needs you only when Hive stopped
it, or when Hive waits for you: for your merge of its request, or for your checkout.

While Hive mode is on, each time in the tools' answers is by your machine's clock, with its offset
from UTC: `2026-12-30T07:20:10+02:00`.

### Waiting for Hive

While Hive mode is on, `wait` ends when something is someone's turn or is over:

- Hive stopped a workspace, landed it, has a spike's answer, or waits for you.
- A merge that Hive did not queue landed, failed, is ready, or needs someone.
- The agent of a workspace that Hive does not drive changed state.

It does not end at each turn of a writer's or each step of a merge: Hive and the merger take those.

Alpha Ceph hears of each stop once, even one that comes while it does something else. Symbiote keeps
what its conversation was told, by `wait` or by a tool that lists it, and `wait` answers at once
with what it was not told. After `symbiote view` restarts, `wait` says the stops there are once
more. Your own agent, through `symbiote mcp`, hears of what comes while its `wait` runs.

**Alpha Ceph keeps a `wait` running** unless you keep limits on it with every group of [Alpha Ceph
as orchestrator](configuration.md#with-limits) off. Each time a turn of its ends, a hook in its
settings asks Symbiote. Hive works on a workspace, or has news Alpha Ceph was not told of, and none
of its `wait`s runs: then the turn goes on until it calls `wait`. After two minutes Claude Code
moves the call to the background, and its answer starts Alpha Ceph's next turn. This `wait` takes 25
minutes at most, so a quiet stretch costs Alpha Ceph one short turn every 25 minutes.

Nobody waits in these cases, until Alpha Ceph's next turn, which then hears of what it missed:

- A usage limit, an error or your Esc ended its turn: Claude Code runs no such hook then.
- `symbiote view` restarted while its `wait` ran.
- [The issue queue](configuration.md#the-issue-queue) started a workspace after Alpha Ceph's last
  turn, when Hive had nothing else to do.
- Nucleus runs on Codex, which has no such hook.
