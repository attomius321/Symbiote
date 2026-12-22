# Symbiote

Symbiote is an app on your own machine for reviewing code changes and working with coding agents.
It shows a change as a graph of the functions, classes and types it touched, and marks the risky
parts. It runs Claude Code and Codex, each agent on a branch of its own, and tracks what each one
needs from you. In Hive mode, it takes a task from your goal to merged code on its own.

![A review in Symbiote: the changed files with their findings on the left, the graph of the changed functions, and the details of a removed function that is still used](docs/images/review.png)

Everything runs locally: a command, `symbiote`, and an app in a window of its own or your browser.

[Install](#install) · [Try it](#try-it) · [Review](#review-a-change-as-a-graph) ·
[Workspaces](#run-agents-in-workspaces) · [Hive mode](#hive-mode) · [Nucleus](#nucleus) ·
[Other pages](#the-other-pages) · [Files and network](#what-symbiote-writes-and-sends) ·
[Docs](#documentation)

## What you need

- Linux, or Windows through WSL. macOS runs the same code but is not tested yet.
- git, and Node 22.12 or newer. The install gets pnpm itself, and no compiler is needed.
- For workspaces: Claude Code or Codex, installed and logged in. Their work counts against your own
  subscription or API key. Reviewing needs no agent.

## Install

Run this once:

```sh
git clone https://github.com/attomius321/Symbiote.git && cd Symbiote && ./install.sh
```

The install takes about 30 seconds on a fast connection. It builds Symbiote and adds two commands to
`~/.local/bin`: `symbiote` and `symbiote-nexus`. If that folder is not on your `PATH`, it prints the
line to add to your shell's profile. It also sets up Symbiote's window, which downloads Electron
(about 100 MB). To skip the window and use your browser, run `./install.sh --no-app` (about 10 s).

Run `symbiote --help` to check the install. To update Symbiote, run `git pull && ./install.sh` in
its folder. If an older install left an alias for `symbiote` in `~/.bashrc` or `~/.zshrc`, the
install says so, and you can remove it.

### Symbiote's window

If you installed the window, `symbiote view` opens in it. Otherwise it opens your browser. To use a
browser tab instead of the window, add `--browser`. Closing the window stops `symbiote view`, but
agents keep running. To start Symbiote without a terminal, pick **Symbiote** in your desktop's app
list.

Two limits apply to the window:

- On Ubuntu 24.04 and later, AppArmor can refuse the sandbox that Electron needs. Symbiote then says
  so and opens your browser instead.
- On WSL, files dragged from Windows never reach the window. Use the **Add files** and **Attach
  images** buttons instead. Windows' files are under `/mnt/c`.

## Try it

### See your branch as a graph

You need a git repository with a branch checked out that changes some TypeScript or JavaScript.

1. In the repository, run `symbiote view main`. The app opens on the change's **Files**: each
   changed file and its diff.
2. Press `g` to switch to the **Graph**. Each box is a changed file, with the functions, classes and
   types that changed in it.
3. Click one to see its diff and the code that uses it.

To print the same comparison in your terminal, run `symbiote diff main`.

### Start your first workspace

You need Claude Code or Codex. Claude Code starts only in a repository you have trusted. If you have
never run `claude` in this repository, run it there once and accept its trust prompt.

1. In the repository, run `symbiote view`, then press `n`. The **New Workspace** page opens.
2. Type a **Title**, such as "Add a discount code", and describe the **Goal**. Pick your agent
   under **Agent**, leave **Plan first** on, and click **Start Workspace**.
3. When the plan is ready, read it in the **Thread** view and click **Approve Plan**.
4. When the agent has finished, click **Review**. Read the changes, then click **Finish Review…**.
   Pick **Approve** and click the **Approve** button. To ask for changes instead, pick **Request
   changes**, click **Request Changes**, then **Send to the Agent**.
5. Click **Merge into**. Symbiote merges your approved commit into the branch the workspace started
   from, such as `main`. It runs your project's tests, its *check*, on the merge. If they pass, it
   *lands* the merge: it moves that branch to the merge commit.
6. Click **Clean Up** to remove the workspace's folder and branch.

## Review a change as a graph

Read a change by what it touched before you read its lines. Over the graph, Symbiote says what the
branch is for, what it touches and what to check first. What it is for comes from its workspace's
brief, its pull request's description or its commits.

Symbiote reads the code on both sides of a change and draws each changed file as a box. In the box
are the *symbols* that changed: functions, classes, methods and types, and for stylesheets, rules
and variables. Each says in a word whether it was added, removed, edited or moved. A symbol without
a word did not change: it calls or uses a changed symbol, or a changed symbol calls or uses it.
Lines between symbols are these calls and uses. Click a symbol to see its findings, its code, what
calls it and what it calls.

*Findings* mark the changes that may break something:

| Finding | What it means | What to do |
|---|---|---|
| `removed-still-referenced` | A removed symbol is still used. | Update the code that uses it, or keep the symbol. |
| `orphan-added` | Nothing uses a new symbol. | Call it where it should be called, or remove it. |
| `signature-changed` | A used symbol's parameters or return type changed. | Check its users, above all those the change did not update. |
| `exported-api-changed` | A published package's export was removed or broke. | Treat it as a breaking change for the package's users. |

A finding is an error (most likely a bug), a warning or info. **Files** lists each changed file
with its diff, and `g` switches to the **Graph**. Comment on a line or a symbol, then give your
verdict in **Finish Review…**. The [review guide](docs/guide/review-and-ci.md) explains the graph
and each finding.

### Pull and merge requests, and CI

`symbiote pr 123` opens a GitHub pull request or a GitLab merge request the same way, and posts your
comments to it as one review. It needs a token, such as `GITHUB_TOKEN` or `GITLAB_TOKEN`.

To check every pull request, add Symbiote's GitHub Action or its GitLab CI template to your
repository. They post the findings on the lines they are about, and fail the job on an error. The
Action uses the job's own `GITHUB_TOKEN`. On GitLab, comments need a `GITLAB_TOKEN` variable. The
[review guide](docs/guide/review-and-ci.md#run-in-ci) has the workflow to copy.

### Frameworks and stylesheets

Some frameworks call code in ways plain TypeScript cannot see, such as a template that calls a
component's method. A *plugin* teaches Symbiote one framework. Two come with it: `--plugin angular`
and `--plugin qwik`. Symbiote also reads CSS and SCSS, so a class removed while a component still
uses it is a finding. See [framework plugins](docs/guide/review-and-ci.md#framework-plugins) and
[stylesheets](docs/guide/review-and-ci.md#stylesheets).

## Run agents in workspaces

Run several agents at once. A *workspace* is one task for one agent, with its own branch and its
own *worktree*: a second working folder of your repository. Agents never work in your own checkout,
so you keep working while they do. In *normal mode*, when Hive mode is off, you decide each step:

- **Start**: press `n`, pick the kind of work (Feature, Fix, Refactor, Chore or Spike) and answer
  its question. Your answers become the agent's *brief*, the task in words.
- **See what needs you**: the sidebar groups your workspaces by what each one needs from you. The
  **Overview** (`t`) lists what waits, the oldest first.
- **Answer the agent** in its own terminal. The **Thread** view shows the conversation.
- **Review** the branch's change. In **Finish Review…** you give your *verdict*, the decision and
  your comments. **Send to the Agent** then types it into the agent's terminal.
- **Merge**: Symbiote merges in a folder of its own and runs your project's *check*, the commands
  that test it. Symbiote finds them, or you set them in **Settings**. It lands the merge if the
  check passes. If the branch conflicts, an agent called the *merger* proposes a resolution for you
  to approve.
- **Clean up** removes the worktree and the branch. The workspace stays readable in **History**
  (`h`).

![A workspace waiting for you: the agent's plan in the Thread view, with Approve Plan under it](docs/images/plan.png)

The [workspaces guide](docs/guide/workspaces.md) covers every step and choice.

## Hive mode

Hand a goal over completely. In Hive mode, Symbiote drives each workspace from its brief to
landed, and no step waits for you. Turn it on per repository, in **Settings**, **Hive Mode**.

1. The agent works the brief, and Hive answers its questions.
2. Symbiote runs your check after each of the agent's turns, and sends the agent what fails.
3. A second agent reviews the change. It reports only bugs it proves with a failing test.
4. Once the check passes and the review finds nothing, Hive lands the work and pushes it. If you
   choose so in **Settings**, it opens a pull or merge request instead, for you to merge.

Hive stops after 3 rounds of fixes. It pauses while your Claude subscription's usage is at 90 % of
its limit or more. It stops a workspace once it has spent the budget in dollars that you set in
**Settings**. Turn it on once you trust your tests, because what passes them lands without you. Hive
drives Claude Code only, and its reviews run on Linux only.

![A workspace Hive landed: its Run view with the landing, round 2's check and review, and round 1's proven defect](docs/images/hive.png)

[Hive mode](docs/reference/configuration.md#hive-mode) in the configuration reference explains
each step and its settings.

## Nucleus

*Nucleus* (`a`) is an agent you ask about your repository, in a terminal on its own page. Ask it
where something is decided, why code works the way it does, or what waits for you. It reads your
checkout and the workspaces' worktrees, and it searches the web.

Nucleus can also start a workspace, answer an agent, or review or merge a branch. It never edits
files. It may send a message to an agent without asking you, but a start, a verdict, a merge or a
clean-up waits for your **Confirm**. In Hive mode, Nucleus is called Alpha Ceph: the same agent,
told what Hive does. It then starts workspaces without asking.

![Nucleus's page: asked what waits for you, it lists six workspaces in the order it would take them](docs/images/nucleus.png)

See [Nucleus](docs/guide/pages.md#nucleus), and [Symbiote's tools for your own
agent](docs/reference/commands.md#symbiotes-tools-for-your-own-agent).

## Live

**Live** (`l`) shows who does what right now, as a graph. Each open workspace is a card with its
steps: plan, work, review and merge. A wire joins the card to you when it waits for you, for example
with a plan. In Hive mode, Live shows Hive's work. See [Live](docs/guide/pages.md#live).

## The other pages

The [pages guide](docs/guide/pages.md) describes each page, and the [commands
reference](docs/reference/commands.md#keys) lists their keys.

- **Git** (`g`) draws the commits and branches as a graph. Commit, branch, merge, rebase and push
  from it. Symbiote never forces a push. On a change's pages, `g` switches between Files and Graph
  instead.
- **Skills** (`i`) lists the repository's *skills*, the instruction files agents load for a kind of
  task. *Scribe*, an agent on the same page, writes a new skill or improves one.
- **Monitor** (`m`) maps every file by its lines of code, to spot the files that have grown too
  large.
- **Issues** (`u`) lists and reads the GitHub or GitLab issues of the repository. In Hive mode, Hive
  can start work from an issue.
- **Settings** (`s`) holds the check, Hive mode, the agents' models and prompts, and the look.

### Find anything by its name

Press Ctrl+K (⌘K on macOS), or click the magnifier at the top of the sidebar, and type a part of a
name. The list has workspaces, issues, pages, commands and settings. In a terminal, press
Ctrl+Shift+K, because Ctrl+K is the shell's own key.

![The list Ctrl+K opens, over a workspace: "cart" typed, a workspace and a finished one found](docs/images/find.png)

### Change the background

Symbiote's panes are glass over a picture. To change the picture, open **Settings**, **Appearance**
and click another one, or choose a picture of your own. **Glass** sets how much of it you see, and
**None** makes the panes solid. See
[the background and the look](docs/guide/pages.md#change-the-background-and-the-look).

![Settings, Appearance: seven backgrounds and a picture of your own, the Glass slider, and the accent colours](docs/images/appearance.png)

## Several Symbiotes in one window

Each `symbiote view` serves one repository. Run `symbiote-nexus` to see every running one as a tab
of one window, and to open Symbiote in any other repository on your computer. Closing that window
stops no Symbiote. See [the projects window](docs/guide/pages.md#the-projects-window).

![The projects window: a tab for each running Symbiote, the table of projects, and the picked one's facts beside it](docs/images/nexus.png)

## Logs

Every Symbiote process writes its log lines to `~/.cache/symbiote/logs/` by default. To read them in
Grafana, run `pnpm logs:up` in Symbiote's folder (it needs Docker). See
[Logs](docs/reference/configuration.md#logs).

## What Symbiote writes and sends

Symbiote keeps its files in your repository's `symbiote/` folder: the workspace records, your
reviews and the agents' threads. Its `symbiote/.gitignore` keeps them out of git, except your
settings in `config.json` and your rules for the merger in `merge.md`. Commit those two to share
them. Outside the repository, it
writes the worktrees in `../<repo>.worktrees/`, a cache in `~/.cache/symbiote` and settings in
`~/.config/symbiote`. [Files Symbiote keeps](docs/reference/configuration.md#files-symbiote-keeps)
lists everything.

Symbiote itself sends three things over the network:

- **Your Claude usage**, read from `api.anthropic.com` at most every 5 minutes. Set
  `SYMBIOTE_USAGE=off` to read none.
- **Pull and merge requests**: `symbiote pr`, CI and Hive call the GitHub or GitLab API.
- **Pushes**: when Hive lands a workspace, or when you set `merge.push` in `symbiote/config.json`.
  Otherwise Symbiote pushes nothing.

The agents talk to their own services, as they do when you run them. Nucleus searches the
web, unless you set `nucleus.web` to `false` in the same file (see [Nucleus on the
web](docs/guide/pages.md#nucleus-on-the-web)). Symbiote's fonts and pages are served by `symbiote
view` itself.

## Limits

- Workspaces, Nucleus, Scribe and the merger run on Claude Code or Codex. Hive drives Claude Code
  only.
- The graph reads TypeScript, JavaScript, CSS and SCSS. Other files show as diffs on the **Files**
  page. Workspaces work in any git repository.
- The analysis is static: it reads the code and does not run it.
- Symbiote is tested on Linux and WSL only.

## Documentation

- [Review changes as a graph](docs/guide/review-and-ci.md): the graph, findings, pull requests, CI
  and plugins.
- [Work with agents in workspaces](docs/guide/workspaces.md): every step of a workspace.
- [Symbiote's pages](docs/guide/pages.md): Overview, Live, Git, Nucleus, Skills, Monitor, Issues,
  Settings and the projects window.
- [Commands and keys](docs/reference/commands.md): every command, option and key.
- [Configuration](docs/reference/configuration.md): settings, prompts, Hive mode, files and logs.
- [Graph schema](docs/graph-schema.md): the JSON that `symbiote diff --json` prints.

## Development

`./install.sh` is all a checkout needs. To work on Symbiote itself:

```sh
pnpm install
pnpm check        # format, lint, typecheck and unit tests
pnpm build        # compile the packages and bundle the app
pnpm test:e2e     # the app's end-to-end tests, after pnpm build
```

The code is in `packages/`. The main ones are `cli`, the `symbiote` command and its server;
`viewer`, the app; `core`, the analysis; `desktop`, Symbiote's window; and `nexus`. `CLAUDE.md`
holds the rules for agents. The [plan](docs/PLAN.md) lists every milestone, and the
[journal](docs/JOURNAL.md) says what each one learned.
