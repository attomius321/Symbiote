# Symbiote

Symbiote is an app on your own machine for reviewing code changes and working with coding agents.
It shows a change as a graph of the functions, classes and types it touched, and marks the risky
parts. It runs Claude Code and Codex, each agent on a branch of its own, and tracks what each one
needs from you. In Hive mode, it takes a task from your goal to merged code on its own.

![A review in Symbiote: the changed files with their findings on the left, the graph of the changed functions, and the details of a removed function that is still used](docs/images/review.png)

Symbiote runs on your own machine: there is no account and no cloud service. You run `symbiote view`
in a repository, and the app opens in a window of its own or in your browser. The end of this page
lists [what it sends over the network](#what-symbiote-writes-and-sends).

[Install](#install) · [Try it](#try-it) · [Review](#review-a-change-as-a-graph) ·
[Workspaces](#run-agents-in-workspaces) · [Hive mode](#hive-mode) · [Nucleus](#nucleus) ·
[Live](#live) · [Other pages](#the-other-pages) · [Background](#change-the-background) ·
[Files and network](#what-symbiote-writes-and-sends) · [Docs](#documentation)

## What you need

- Linux, or Windows through WSL. macOS runs the same code but is not tested yet.
- git, and Node 22.12 or newer. You need neither pnpm nor a compiler.
- For workspaces: Claude Code or Codex, installed and logged in. Their work counts against your own
  subscription or API key. Reviewing needs no agent.
- To [find the code no test holds](#see-what-no-test-holds): a project that uses Vitest 3 or later,
  and bubblewrap (`sudo apt install bubblewrap`). Without them, everything else works.

## Install

Run this once:

```sh
git clone https://github.com/attomius321/Symbiote.git && cd Symbiote && ./install.sh
```

The install takes about 30 seconds on a fast connection. It builds Symbiote and adds two commands to
`~/.local/bin`: `symbiote` and `symbiote-nexus`. If that folder is not on your `PATH`, it prints the
line to add to your shell's profile. It also sets up Symbiote's window, which downloads Electron
(about 100 MB). To skip the window and use your browser, run `./install.sh --no-app` (about 10 s).

To check the install, run `symbiote --help`: it lists the commands. To update Symbiote, run
`git pull && ./install.sh` in its folder. If an older install left an alias for `symbiote` in
`~/.bashrc` or `~/.zshrc`, the install says so, and you can remove it.

### Symbiote's window

`symbiote view` starts Symbiote in the repository you are in, and runs until you close it. If you
installed the window, the app opens in it, and closing the window stops `symbiote view`. Otherwise
the app opens in your browser, and Ctrl+C in the terminal stops it. To use the browser although you
have the window, add `--browser`. Agents you started keep running either way: you find them again
when you next run `symbiote view`. To start Symbiote without a terminal, pick **Symbiote** in your
desktop's app list, then choose a repository on the page that opens. A folder that is no repository
yet can become one there: see [Start a new project](#start-a-new-project).

Two limits apply to the window:

- On Ubuntu 24.04 and later, AppArmor can refuse the sandbox that Electron needs. Symbiote then says
  so and opens your browser instead.
- On WSL, you cannot drag files from Windows into the window. Use the page's button instead, such as
  **Attach Files…** or **Choose Picture…**. Windows' files are under `/mnt/c`.

## Try it

### See your branch as a graph

You need a git repository with a branch checked out that changes some TypeScript or JavaScript.

1. In the repository, run `symbiote view main`, where `main` is the branch to compare yours with.
   The app opens on the change's **Files**: each changed file and its diff. Only what you committed
   is compared.
2. Press `g` to switch to the **Graph**. Each box is a file, with a card for each function, class or
   type that changed in it. Cards without a word such as **Edited** did not change. They are there
   because they use what changed, or because what changed uses them.
3. Click a card to see its diff and the code that uses it.

To print the same comparison in your terminal, run `symbiote diff main`.

### Start a new project

Symbiote works on a git repository with at least one commit. From a folder that has neither:

1. In the folder, run `symbiote view --init`. It runs `git init`, which adds a `.git` folder and
   nothing else, and opens the app. The [projects window](#several-symbiotes-in-one-window) and
   Symbiote's own window do the same with **Run git init**, when you open a plain folder there.
2. On the **Overview**, click **Set Up Project**. The page lists the files of the first commit. It
   leaves out installed packages, and files that may hold a secret, such as `.env`.
3. To have the project on GitHub too, turn on **Make a repository**. It is private unless you pick
   **Public**.
4. Click the blue button. The words under the GitHub settings say what it will do.

You can also ask Nucleus to do it. See [Set up a new
project](docs/guide/pages.md#set-up-a-new-project).

### Start your first workspace

A *workspace* is one task for one agent, on a branch of its own. You need Claude Code or Codex.
Claude Code starts only in a repository you have trusted. If you have never run `claude` in this
repository, run it there once and accept its trust prompt. The **Nucleus** page (`a`) can open it
there for you.

1. In the repository, run `symbiote view`, then press `n`. The **New Workspace** page opens, with
   **Feature** picked as the kind of work.
2. Type a **Title**, such as "Add a discount code", and describe the **Goal**. Pick your agent
   under **Agent**, leave **Plan first** on, and click **Start Workspace**.
3. The workspace's page opens on the agent's terminal. When the plan is ready, the middle of the
   toolbar says so. Click **Thread**, the conversation with the agent. Read the plan there and click
   **Approve Plan** under it.
4. When the agent has finished, click **Review**. If the project uses Vitest, the workspace may say
   **Checking** first: Symbiote [breaks the new code on purpose](#see-what-no-test-holds). Read the
   changes, then click **Finish Review…**. Pick **Approve**, then click the **Approve** button at
   the foot. To ask for changes instead, pick **Request changes**, click the button at the foot,
   then click **Send to the Agent**. Symbiote types your decision into the agent's terminal, and you
   press Enter to send it.
5. Click **Merge into main**, or into the branch the workspace started from. Symbiote merges the
   commit you approved and runs your project's tests, its *check*, on the result. If they pass, it
   *lands* the merge: it moves your local `main` to the merge commit, and does not push it. If they
   fail, `main` stays as it was, and you can [send the failure to the
   agent](docs/guide/workspaces.md#when-a-merge-does-not-land).
6. Click **Clean Up** to remove the workspace's folder and its merged branch.

## Review a change as a graph

Read a change by what it touched before you read its lines. Above the graph, a summary says what the
branch is for, what it touches and what to check first. The first part comes from the task you gave
the agent, from the pull request's description, or from the commit messages.

Symbiote reads the code on both sides of a change and draws each file as a box. In the box are the
file's *symbols*: functions, classes, methods and types, and for stylesheets, rules and variables. A
symbol that changed says how in a word: added, removed, edited or moved. A symbol without a word did
not change. It is there because it calls or uses a changed symbol, or because a changed symbol calls
or uses it. Lines between symbols are these calls and uses. Click a symbol to see its findings, its
code, what calls it and what it calls.

*Findings* mark the changes to look at first, because they may break something or leave something
unfinished:

| Finding | What it means | What to do |
|---|---|---|
| `removed-still-referenced` | A removed symbol is still used. | Update the code that uses it, or keep the symbol. |
| `orphan-added` | A new symbol is used nowhere. | Call it where it should be called, or remove it. |
| `signature-changed` | The parameters or the return type of a used symbol changed. | Check the code that uses it, above all what the change did not update. |
| `exported-api-changed` | A published package's export was removed or broke. | Treat it as a breaking change for the package's users. |

A finding is an error (most likely a bug), a warning, or a note (worth a look).
`removed-still-referenced` is an error in most cases. The others are warnings or notes. **Files**
lists each changed file with its diff, and `g` switches to the **Graph**. When you review a
workspace's branch, comment on a line or a symbol, then give your verdict in **Finish Review…**. The
[review guide](docs/guide/review-and-ci.md) explains the graph and each finding.

### See what no test holds

Tests that pass do not say which lines they watch. So when an agent has finished, Symbiote breaks
its new code on purpose, one small slip at a time, in a copy of the project, and runs your tests.
The places where no test fails go to the agent first: it adds a test for each, or says why the place
needs none. Your review then opens on **To Check**, which shows you only the places that are left.
Answer each one with a key: `y` if the code is right, `t` to ask for a test, `c` to comment.

![To Check: one place that no test holds, with the broken code marked, what Symbiote broke, and the three answers](docs/images/to-check.png)

On eight changes merged into Symbiote itself, 360 of 2,568 changed lines were left to read. A line
that a test holds can still be wrong, so the page says where to look first, and not that the rest is
right. This works in projects that use Vitest, and it runs Playwright's tests too. The [review
guide](docs/guide/review-and-ci.md#start-with-the-code-no-test-holds) says how it works and what it
cannot tell you. To print the places in a terminal, run `symbiote to-check main`.

### Pull and merge requests, and CI

`symbiote pr 123` shows a GitHub pull request or a GitLab merge request the same way, and posts your
comments to it as one review. It needs a token, such as `GITHUB_TOKEN` or `GITLAB_TOKEN`.

To check every pull request, add Symbiote's GitHub Action or its GitLab CI template to your
repository. Either one comments each finding on its line, and fails the job if a finding is an
error. The Action uses the job's own `GITHUB_TOKEN`. On GitLab, comments need a `GITLAB_TOKEN`
variable. The [review guide](docs/guide/review-and-ci.md#run-in-ci) has the workflow to copy.

### Frameworks and stylesheets

Some frameworks call code in ways plain TypeScript cannot see, such as a template that calls a
component's method. A *plugin* teaches Symbiote one framework. Two come with it: `--plugin angular`
and `--plugin qwik`. Symbiote also reads CSS and SCSS, so a class removed while a component still
uses it is a finding. See [framework plugins](docs/guide/review-and-ci.md#framework-plugins) and
[stylesheets](docs/guide/review-and-ci.md#stylesheets).

## Run agents in workspaces

Run several agents at once. Each workspace has its own branch and its own *worktree*: a second
working folder of your repository. Agents never work in your own checkout, so you keep working while
they do. In *normal mode*, when Hive mode is off, you decide each step:

- **Start**: press `n` and pick the kind of work: Feature, Fix, Refactor, Chore (upkeep, such as
  docs or dependencies) or Spike (a question to answer). Each kind asks its own question. Your
  answers become the agent's *brief*, the task in words.
- **See what needs you**: the sidebar groups your workspaces by what each one needs from you. The
  **Overview** (`t`) lists what waits, the oldest first.
- **Answer the agent** in its own terminal. The **Thread** view shows the conversation.
- **Review** the branch's change, first [what no test holds](#see-what-no-test-holds). In **Finish
  Review…** you decide: comment, approve or request changes. If you did not approve, **Send to the
  Agent** then types your decision into the agent's terminal. Press Enter there, and the agent reads
  your comments.
- **Merge**: Symbiote merges in a folder of its own and runs your project's check, the commands that
  test it. Symbiote finds them, or you set them in **Settings**. It lands the merge if the check
  passes. If the branch conflicts, an agent called the *merger* proposes a resolution for you to
  approve.
- **Clean Up** removes the worktree and the merged branch. A branch that was not merged is kept. The
  workspace stays readable in **History** (`h`).

![A workspace waiting for you: the agent's plan in the Thread view, with Approve Plan under it](docs/images/plan.png)

The [workspaces guide](docs/guide/workspaces.md) covers every step and choice.

## Hive mode

Hand a goal over completely. In Hive mode, Symbiote takes each workspace from its brief to merged
code, and no step waits for you. *Hive* is the part of Symbiote that does this. Turn it on for one
repository at a time, in **Settings**, **Hive Mode**.

1. The agent works on the brief, and Hive answers its questions.
2. Each time the agent stops, Hive runs your check, and sends the agent what fails.
3. A second agent reviews the change. It reports only bugs that a failing test shows, and Symbiote
   runs each of these tests again.
4. Once the check passes and the review finds nothing, Hive lands the work and pushes it. If you
   choose so in **Settings**, it opens a pull or merge request instead, for you to merge.

Hive has limits. It stops a workspace after 5 *rounds*, each one pass of writing, checking and
reviewing. It also stops a workspace that has spent its budget, in dollars. You set both in
**Settings**, and there is no budget until you do. Hive *pauses* while you have used 90 % or more of
any limit of your Claude subscription, such as the one for 5 hours. Agents at work then finish, and
no other starts until that limit resets. The **Overview** lists what Hive stopped or paused, and
why. Hive works only while `symbiote view` runs.

Hive turns on only in a repository that has a check. Be sure of your tests first, because what
passes them lands without you. Hive drives Claude Code only, and its reviews need Linux or WSL.

![A workspace Hive landed: its Run view with the landing, round 2's check and review, and round 1's proven defect](docs/images/hive.png)

[Hive mode](docs/reference/configuration.md#hive-mode) in the configuration reference explains
each step and its settings.

## Nucleus

*Nucleus* (`a`) is an agent you ask about your repository, in a terminal on its own page. Ask it
where something is decided, why code works the way it does, or what waits for you. It reads your
checkout and the workspaces' worktrees, and it searches the web.

Nucleus can also act for you: start a workspace, answer an agent, and review, merge or clean up a
branch. It never edits files. It sends messages to the agents without asking you, and a message can
accept an agent's plan. Each of its other actions waits until you click **Confirm**.

In Hive mode, Nucleus is called Alpha Ceph and stands in for you. It can do on your machine what you
can: edit files, run commands and change Symbiote's settings, without asking. It is told to step
outside Hive's way only when you ask or in an emergency. To keep limits on it, turn off **No
limits** in **Settings**, **Hive Mode**. See [Alpha Ceph as
orchestrator](docs/reference/configuration.md#alpha-ceph-as-orchestrator).

![Nucleus's page: asked what waits for you, it lists six workspaces in the order it would take them](docs/images/nucleus.png)

The [pages guide](docs/guide/pages.md#nucleus) says more about it. An agent you run yourself, such
as Claude Code in your own terminal, can do the same through
[Symbiote's tools](docs/reference/commands.md#symbiotes-tools-for-your-own-agent).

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
  can start work from an issue: when you click, or, if you choose so, by itself from the issues with
  a label you name.
- **Settings** (`s`) holds the check, Hive mode, the agents' models and prompts, and the look.

### Find anything by its name

Press Ctrl+K (⌘K on macOS), or click the magnifier at the top of the sidebar. Type a part of a name,
then press Enter to open the first result, or pick another with ↑ and ↓. The list has workspaces,
issues, pages, commands and settings. When you are typing in a terminal of Symbiote's, press
Ctrl+Shift+K instead: there, Ctrl+K belongs to the shell.

![The list Ctrl+K opens, over a workspace: "cart" typed, a workspace and a finished one found](docs/images/find.png)

### Change the background

Symbiote's panes are glass over a picture. To change the picture, open **Settings**, **Appearance**
and click another one, or click **Choose Picture…** to use one of your own. To see less of it, drag
the **Glass** slider toward **Tinted**. To have no picture and solid panes, click **None**. From any
page, Ctrl+K and `background` do the same. See [the background and the
look](docs/guide/pages.md#change-the-background-and-the-look).

![Settings, Appearance: seven backgrounds and a picture of your own, the Glass slider, and the accent colours](docs/images/appearance.png)

## Several Symbiotes in one window

Each `symbiote view` serves one repository. To see every running one as a tab of one window, run
`symbiote-nexus`. It opens the *projects window*, where you can also start Symbiote in any other
repository on your computer. Closing the projects window stops no Symbiote. See [the projects
window](docs/guide/pages.md#the-projects-window).

![The projects window: a tab for each running Symbiote, the table of projects, and the picked one's facts beside it](docs/images/nexus.png)

## Logs

Every Symbiote process writes its log lines to `~/.cache/symbiote/logs/` by default. To read them in
Grafana, run `pnpm logs:up` in Symbiote's folder (it needs pnpm and Docker). See
[Logs](docs/reference/configuration.md#logs).

## What Symbiote writes and sends

Symbiote keeps its files in your repository's `symbiote/` folder: the workspace records, your
reviews and what the agents did. Its `symbiote/.gitignore` keeps them out of git, except two files:
the project's settings, `config.json`, and your rules for the merger, `merge.md`. Commit those two
to share them. Whether Hive mode is on is kept elsewhere, so sharing the settings turns Hive on for
nobody.

Outside the repository, Symbiote writes the worktrees in `../<repo>.worktrees/`, a cache in
`~/.cache/symbiote`, and your own choices, such as the background, in `~/.config/symbiote`. [Files
Symbiote keeps](docs/reference/configuration.md#files-symbiote-keeps) lists everything.

Symbiote itself uses the network for four things:

- **Your Claude usage.** It asks `api.anthropic.com` at most every 5 minutes, with the token Claude
  Code stored. To ask nothing, set `SYMBIOTE_USAGE=off`. Hive then cannot pause by usage.
- **GitHub or GitLab.** The Issues page, `symbiote pr`, CI and Hive call its API. They read issues
  and pull or merge requests, and post the reviews you submit. In CI, they post the findings. Hive
  also comments on the issues it works from, refuses or has a question about. If you choose so, it
  opens pull or merge requests. **Set Up Project** makes a GitHub repository when you ask for one.
- **git's own fetches and pushes.** The Git page fetches, pulls and pushes when you click. **Set Up
  Project** pushes the first commit to `origin`, as it says before you click.
  `symbiote pr` fetches the request's commits. Hive pushes what it lands. A merge of yours is pushed
  only if you set `merge.push` to `true` in `symbiote/config.json`. If you keep a [skill
  library](docs/reference/configuration.md#the-skill-library), a folder of skills for all your
  repositories, Symbiote pushes it only if you choose so in **Settings**.
- **Your package manager.** Before Symbiote breaks an agent's code, it installs the project's
  packages into its own copy, with the project's own command, such as `pnpm install`. The broken
  code itself runs without a network. To have none of this, turn off **Check what agents change** in
  **Settings**, **Checks**.

The agents talk to their own services, as they do when you run them. Nucleus searches the web,
unless you set `nucleus.web` to `false` in `symbiote/config.json` (see [Nucleus on the
web](docs/guide/pages.md#nucleus-on-the-web)). The app loads its pages, fonts and backgrounds from
`symbiote view` on your machine, and nothing from another site.

## Limits

- Workspaces, Nucleus, Scribe and the merger run on Claude Code or Codex. Hive drives Claude Code
  only.
- The graph reads TypeScript, JavaScript, CSS and SCSS. Other files show as diffs on the **Files**
  page. Workspaces work in any git repository.
- The graph and the findings come from reading the code, not from running it. **To Check** runs it,
  with your tests, in a sandbox. It needs Vitest 3 or later, and Linux or WSL.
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

`./install.sh` is all you need to use Symbiote. To work on Symbiote itself, you also need pnpm 12:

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
