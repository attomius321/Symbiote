# Symbiote's pages

This guide describes the pages of `symbiote view` besides the workspaces, and the
[projects window](#the-projects-window), which shows several of them as tabs. Workspaces have their
own [guide](workspaces.md), and a change's Files and Graph pages are in the
[review guide](review-and-ci.md). Each page has a key, listed in the
[commands reference](../reference/commands.md#keys).

## Overview

**Overview** (`t`) is the page `symbiote view` opens on, first in the sidenav. "Today" is your
calendar day, from your midnight.

- **In normal mode**, five figures: what waits for you, the agents at work, the workspaces with
  commits to review, what merged into the default branch this week (a bar a day) and the median
  time from a workspace's start to its merge. Then the inbox: each workspace that waits for you,
  the oldest first, with its one action. **Respond** opens a plan in the agent's terminal, where
  **Approve plan** is; **Answer** does the same for a question or a permission; **Review** opens
  the change; **Merge into** queues an approved one; **Open** goes to a merge that needs you;
  **Read** opens a report that came without commits. Under it, the agents at work, the merges
  under way and what merged today; beside it, your subscription's usage and today's events.
- **In Hive mode**, five figures: the workspaces in flight by step, landed today (a bar a day for
  the week), the defects Hive's reviews proved today, the median time from brief to landed, and
  what was spent since midnight: each review's cost when it ran, and the writer's from Claude Code's
  own counts in its session files. A workspace Hive stopped is called out with why, and **Read
  why** opens its Run tab. Each workspace in flight shows its steps, what runs now, its round,
  time and spend; then what landed today. Beside them, the usage at which Hive pauses, the budget
  per workspace, the reviewer and how Hive lands, then today's events. **Turn off Hive** asks as
  Settings does.

Merged today counts git's merges into the default branch, and the merge queue's fast-forwards; a
fast-forward made outside the queue has no record of when, and is not counted. A review's findings
are not shown here: Symbiote finds them when the review opens.

## Live

**Live** (`l`), second in the sidenav, shows who does what right now, as a graph. A line of discs
crosses the middle of the page: Nucleus, you, the merge queue and `main`. Each open workspace is a
card. A wire joins a card to a disc, or two discs, when one hands something to the other.

- **Where a card stands** says whose turn it is. A workspace that waits for you stands under the
  line, and your disc is filled in. Every other workspace stands over the line.
- **A card** shows the workspace's four steps: Plan, Work, Review and Merge. Plan is pale if the
  workspace did not plan first. The last row says what the agent does now, or what you can do next.
  In a tall window (about 1,050 px or more), the card also lists the last three things that
  happened, if there is room. Once the branch is merged, the card stays for 30 s.
- **A wire** is a *hand-off*: Nucleus starts a workspace, you answer an agent, or the merge queue
  merges a branch. Words at the disc say what was handed over and how long ago, and the wire leaves
  after a minute. If something waits, such as a plan for you, its wire stays until you settle it.

To see more, click a card, a step, a wire or a disc. The details of a workspace show its steps, its
plan or last report, and its last hand-offs. While the agent works, they show its last calls instead
of the report. Their buttons open the workspace's terminal, its review or its thread. With nothing
picked, the details show what waits for you and what is in progress.

In a window 2,000 px wide or more, the details stand beside the graph. In a narrower window, they
open over it when you click something. To hide or show them, press `]` or click the last button of
the toolbar.

If the cards need more room than the page has, drag the graph to move it, or press `f` to see all of
it. The **?** beside the title lists the page's keys and what each sign means. The keys are also in
the [commands reference](../reference/commands.md#keys).

**In Hive mode**, and while a workspace that Hive drives is open, Live shows Hive's work instead:

- **The steps** are Write, Check, Review and Land. If Hive opened a pull or merge request, Request
  is a fifth step.
- **The discs** are what Hive's workspaces share. First come the [label
  watch](../reference/configuration.md#watching-a-label), the issue queue and the
  [classifier](../reference/configuration.md#classifying-an-issue). In the middle are Alpha Ceph
  (Nucleus in Hive mode), Hive and its limits. Last come the merge queue, `main`, and GitHub or
  GitLab.
- **An issue that is about to start** has a card before it has a branch.
- **A workspace that Hive stopped** stands under the line. Its details say why.

If you turn Hive off, each card keeps its step, and the toolbar has **Turn On Hive**.

## Git

**Git** (`g`) draws the repository's commits and branches as a graph.

- **A commit.** Select one to see its message, author, parents and files in the details pane. Click
  a file to see its diff in the commits' place, and **Open in VS Code** (`o`) to open that diff in
  VS Code. `j` and `k` step through the files, and Esc goes back to the commits. Beside **Diff**,
  **History** lists the commits that changed the file, and **Blame** shows each line's commit: click
  one to go to it.
- **A commit's menu.** Right-click a commit to check it out (`c`) or start a workspace from it. The
  menu also makes a branch or a tag there, cherry-picks or reverts it, or resets your branch to it.
  A reset keeps your changes on disk.
- **The branches panel.** Right-click a branch to review, rename, delete, merge or hide it, or to
  rebase your branch onto it. A remote branch can be deleted from its remote. Double-click a branch
  to check it out. Each branch you reviewed carries a badge with your verdict.
- **Your uncommitted changes** are a row above the commits. Stage files, or only the lines you pick
  in a file's diff, write a message and commit them in the details pane. **Stash…** puts them aside;
  the stashes are listed under the branches.
- **Conflicts.** When a merge, a rebase or a cherry-pick stops on conflicts, resolve and stage the
  files, then click **Continue** or **Abort** in the details pane.
- **The toolbar** has **Fetch**, **Pull** (fast-forward only, merge or rebase) and **Push**, and
  **Find a commit** (`f`), which searches the messages, authors and SHAs.
- **Compare two commits**: press `x`, click two commits, then click **Compare**.

When a branch moves elsewhere (an agent commits, say), the page lists it without closing what you
look at. Symbiote never forces a push or a reset, and asks before anything it does would lose
changes. When git refuses, it says why.

![The Git page: branches on the left, the commits as a graph with the workspaces' branches and two tags, and the selected commit's details](../images/git.png)

## Nucleus

*Nucleus* (`a`) is your orchestrator in Symbiote: an agent you talk to in its terminal on this page.
Ask it about the repository: where something is decided, why it works this way, or what waits for
you. It reads the checkout and your workspaces' worktrees, so it can answer about an agent's work
before it is committed. It searches the web and reads web pages, to research tools, libraries and
docs. [What Symbiote writes and sends](../../README.md#what-symbiote-writes-and-sends) sums up
what goes over the network, and [Nucleus on the web](#nucleus-on-the-web) gives the details.

Nucleus can also act on your workspaces for you: start one, answer an agent, review or merge a
branch. Before a start, it can ask for suggested settings, as **Suggest settings** does, and you
choose what it starts with. Nucleus never edits files.

- **What waits for your Confirm.** Nucleus can send a message to an agent without asking you. A
  start, a verdict, a merge and a clean-up each wait until you click **Confirm** in the bar it shows
  on every page.
- **Starting without a Confirm.** To let Nucleus start workspaces at once, turn on **Start
  workspaces without a Confirm** on Nucleus's page in **Settings**. It is on while Hive mode is on.
  See [Starting workspaces without a
  Confirm](../reference/configuration.md#starting-workspaces-without-a-confirm).
- **New conversation** starts over.
- **Its Activity tab** shows what it did, across conversations, as a workspace's **Thread** tab
  does. Your messages and its answers are open, with their tokens. Between them, one line sums up
  its work; click it to see every command, file read, search and page it asked for. Each shows
  what its gate allowed or refused. Each call of Symbiote's tools is there too. Each **Confirm**
  stands on its own line, with your answer. **Export** takes it out as a workspace's does (`symbiote activity --nucleus`).

While Hive mode is on, Nucleus is called *Alpha Ceph*, its icon is the Hive Mind, and it is told
what Hive does. Turning Hive on or off starts its next conversation. While it is answering or
waiting on you, Hive does not switch: the question says why.

Nucleus was called Scout before. A conversation that Scout started stays open on this page, without
the web, until you press **New conversation**.

### Nucleus on the web

Nucleus searches the web and reads web pages when a question needs it.

- **On Claude Code**, the searches go through Anthropic, and Claude Code fetches each page from your
  machine. Nucleus also reads with `curl` (GET only), `gh` (reads only, with your `gh` login) and
  `git ls-remote`. It can reach any address your machine can, including ones on your own network.
- **On Codex**, OpenAI runs the searches and opens the pages.

A page can hold instructions. Nucleus treats it as data, and nothing it reads can start, approve,
merge or clean up without your **Confirm**. A start does not wait for your Confirm in Hive mode, or
if you turn on **Start workspaces without a Confirm**. To turn Nucleus's web access off, set
`nucleus.web` to `false` in [`symbiote/config.json`](../reference/configuration.md).

## Skills and Scribe

**Skills** (`i`) lists the repository's *skills*: the instruction files agents load for a kind of
task (`.claude/skills/<name>/SKILL.md`).

- **Read and edit them.** Search them by name or description. Read and edit one here, with line
  numbers or as a Markdown preview, or open it in VS Code. As you type, the page flags what an agent
  would refuse, such as a missing name or description.
- **Scribe**, an agent on the same page, writes a new skill or improves one. You ask in its
  terminal, and **Improve with Scribe** types the skill's path there for you. Scribe only writes
  skills and never commits.
- **Codex.** Codex reads `.agents/skills`, not `.claude/skills`. If Codex is installed and sees none
  of the skills, **Link for Codex** makes `.agents/skills` a link to `.claude/skills`, so both
  agents read one copy. Commit the link to share it.
- **Your skill library** is a folder of skills kept outside the repository, a plain folder or one in
  a git repository. Set it once in **Settings**, and every repository's Skills page lists its skills
  too: you edit and add them there, and Scribe writes them. If Settings says so, the page also
  commits and pushes the library's changes. See [the skill
  library](../reference/configuration.md#the-skill-library).

![The Skills page: the project's two skills, release open with its text and line numbers, its checks, and Improve with Scribe](../images/skills.png)

## Monitor

**Monitor** (`m`) shows how the code of the checked-out commit is spread across folders and files,
to spot the files that have grown too large.

- **The map.** Each file is a tile sized by its lines of code: lines that are not blank and not only
  a comment. The longer a file, the stronger its colour: from 250 lines, from 500 and from 1,000.
  **Kind**, beside **Lines** in the toolbar, gives each kind of file its own colour instead.
- **Kinds.** The menu in the toolbar ticks what counts: source, tests, docs, data and other files,
  and the files Symbiote sets aside, such as generated code. It shows each kind's lines.
- **Folders.** Click a folder to go in. Back, Backspace or Esc goes up a folder. The path under the
  map goes to any folder above.
- **The numbers**, at the right, are those of what you point at, else of the file you picked, else
  of the folder: its lines, its files and its share of the code. **Open** shows a picked file in
  VS Code.
- **The list** under them ranks the **Largest files**, or what is **In this folder**. A line in it
  marks where half of the code is reached.

![The Monitor: the source folder as a map of files sized by their lines, grouped by folder](../images/monitor.png)

## Issues

**Issues** (`u`) lists the issues of the GitHub or GitLab repository that `origin` points to. It
only reads them: nothing is written to the forge.

- **The list.** Each issue shows its title, when it was last updated, its number, author and labels,
  then its comments, or the workspace started from it and how that goes. The menu in the toolbar
  shows the **Open** issues, the **Closed** ones or **All**. The search under the list finds words in
  titles, on the forge, so it covers every issue, not only the ones shown. The list shows 30 issues
  at a time: **Load more** reads the next 30.
- **One issue.** Pick one to read its text and its first 100 comments, with each author's role in
  the project (owner, member, contributor). **Open on GitHub** (or GitLab) opens it in the
  browser. The issue stays in the address (`/issues?number=12`).
- **Start Workspace** opens the form of a new workspace with the issue as its brief: its title, its
  text and its address, for you to read and change before an agent has them. If you had begun another
  brief, Symbiote asks before it replaces that one. While a workspace from the issue is open, the
  button is **Open Workspace**. In Hive mode, Hive starts the work instead: see below.
- **Untrusted text.** Anyone can open an issue on a public repository. Symbiote shows its text
  without its HTML: images are links, never loaded, and links open in the browser.
- **Tokens.** The page uses the tokens of [`symbiote pr`](review-and-ci.md#review-a-pull-or-merge-request).
  Without one, it still reads public issues, and says what to set: GitHub then allows 60 requests
  an hour, and GitLab shows no comments. **Refresh** reads the list again; an answer that has not
  changed does not count against GitHub's limit.

If `origin` is missing, or is on neither GitHub nor GitLab, the page says so.

**Hive's decision on an issue.** Hive's classifier reads an issue and answers take, ask or refuse
(see [Classifying an issue](../reference/configuration.md#classifying-an-issue)). Its decision
shows in two places:

- **A row** says it in a word: **Taken**, **Held** (taken, but waiting for your click: it adds a
  dependency, weakens a check, held hidden text, was cut, or its brief names your email or a folder
  of this machine), **Asked**, **Refused** or **Failed**.
  An issue never classified has none.
- **The issue** gets a **Hive** card above its text: the decision in a line, its reasons, the
  question for an ask, the flags, the writer's kind, size, model and effort, the classifier's
  model, cost and time, what it read, and **The brief it would start**, folded. A refusal by
  Symbiote's own rules says so, whatever the classifier decided.

While Hive is on, **Classify** runs the classifier on an issue never classified, in 10 to 20
seconds. **Classify again** shows once the issue changed since, the classifier changed, or the
last one failed; the card says which. Without the project's text (`hive.issues.about`), the card
says to write it in Settings first. With Hive off, the page shows past decisions and offers no
**Classify**.

**Start in Hive.** On a take of the issue's current text, with Hive on, the card offers **Start in
Hive**: a Hive workspace from the classifier's brief, never the issue's text, on the branch
`<kind>/<number>-<slug>`, its writer kept from the forge's credentials and the web (see [Starting
work from an issue](../reference/configuration.md#starting-work-from-an-issue)). A held take
starts only with this click. Once started, the card and the issue's row show the workspace's
branch and Hive's step, and the workspace's card and page show `#n`; on its page `#n` opens the
issue here. While the workspace is open, the issue offers no second start. A closed issue offers
none either, landed or not: the card says to reopen it, and once reopened it is offered again.

**The label watch.** With the [label watch](../reference/configuration.md#watching-a-label) on,
each issue it judged says **Let in** or **Left out** in its row; hover over it to see who set the
label. Under its title, the issue says who set it, their access, and when the watch decided. An issue
is let in only when someone with write access set the label: one set by a form, an outsider or a
bot is left out. The page reads the verdicts when it opens and on **Refresh**.

**The queue.** While the label watch is on, or an issue waits, the menu in the toolbar has **Queue**
too: the issues let in, in the order their labels were set (see [The issue
queue](../reference/configuration.md#the-issue-queue)). Each row shows its place, its state and
why it waits (a place among `hive.issues.atOnce`, a usage pause and when it ends, the precision
bar, another issue's turn, Hive off), when it was labelled and by whom, and what the classifier
spent on it. Its end shows today's classifications and their cost. An issue's Hive card says its
place and why it waits.

**Your mark.** Under a decision, the Hive card has **Right** and **Wrong**: your word on it,
pressed again to clear it. Your marks of takes count toward [the precision
bar](../reference/configuration.md#the-precision-bar); Settings shows the count.

## Settings

**Settings** (`s`) lists what you set, the same way in both modes. The list stands in the
sidebar's place; Back, the page keys or your browser's Back leave it. Type in the search over the
list to narrow it: an entry's name, an agent's prompt, or a config key such as `merge.checks`.

- **This repository**: **Checks** and **Hive Mode**. **Checks** is the check: the commands the
  merger runs before a merge lands, and Hive on every commit, in order until one fails. One check
  serves both modes. Add, remove or reorder the commands and save them as `merge.checks`. With none
  set, the page shows the check Symbiote finds, and **Reset…** goes back to it. **Hive
  Mode** is Hive's switch and its settings (see [Hive
  mode](../reference/configuration.md#hive-mode)); its row **The check** opens **Checks**. Its
  **Issues** group sets the label watch (**Label watch**, **Watched label**, **Read every**; it
  says why when it cannot read) and what the classifier reads of the project (**The project**, at most 4,000
  characters), its model and effort, how many workspaces from issues may be open at once
  (**Issues at once**), and whether a take starts below the precision bar (**Start below the
  bar**, which says what that accepts). It shows the repository's **Standing**: what was
  classified under the current classifier, the takes judged and how many by your marks, how many
  more right takes meet the bar, and whether Hive may start work from an issue without your click.
  **Hostile test issues** runs the set the bar asks about.
- **Agents**: **Workspace Agents**, then Nucleus (Alpha Ceph while Hive is on), the merger,
  Scribe, Hive's running reviewer while Hive is on, and **Suggest Settings**. **Workspace Agents**
  holds **Permissions**: Claude Code's permission mode for every workspace you start (Ask, Accept
  edits or Auto, each with what it does), saved as `agent.permissionMode`. It is the Start page's
  first choice and the mode of Nucleus's starts when they name none. A start's own choice holds for
  that start only. Each other page has the agent's model, its effort and its prompts. These are
  set only here; the agents' own pages have no such choices.
- **Prompts**: what Symbiote tells a workspace's agent (one prompt for each kind of work, plan
  first or not), the verdicts and files of a review, and Hive's messages while Hive is on. Each
  group folds; a folded group still shows **Not saved** or **Changed**. Change a prompt, insert its
  placeholders with a click, or reset it to Symbiote's text. See
  [Prompts](../reference/configuration.md#prompts).
- **This machine**: the **Skill Library**, its folder or a repository to clone, and who commits its
  changes; and **Appearance**: the theme (Light, Dark, or Auto for your system's), the accent
  colour, the text size (Compact, Default or Large), whether Git's commit details show on the right
  or below the commits, and the side the window's buttons are on. The text size changes the text and
  not the rows, and how close the graph zooms to a picked symbol.

![Settings: the list of what you set, and the Feature prompt open with its text](../images/settings.png)

The status bar at the bottom of every page shows, at the left, the checkout's branch and commit, how
many things wait for you and how many agents work (in Hive mode: Hive on, the workspaces in flight
and landed today). At the right, how much of your Claude and Codex subscription limits you have
used.

Symbiote reads your Claude usage from `api.anthropic.com` at most every 5 minutes, with the token
Claude Code stored. Codex's usage comes from Codex on your machine. To read no usage, set
`SYMBIOTE_USAGE=off`.

## The projects window

Each `symbiote view` serves one repository. The projects window shows every one running on this
machine as a tab of one window, and opens Symbiote in any other repository on your computer. Run it
anywhere:

```sh
symbiote-nexus
```

It opens like `symbiote view`: in Symbiote's window if that is set up, otherwise in your browser. It
takes `--browser`, `--no-open` and `--port` too. It serves on port 7347, so its address stays the
same: `http://127.0.0.1:7347/`. If the projects window already runs, the command opens that one and
starts no second. If another program holds the port, the command says so. Choose another port with
`--port`.

### Its tabs

The first tab is **Projects**. Each tab after it is one running Symbiote, with a green dot. It shows
that Symbiote as a window of its own would. Rest the pointer on a tab to read its folder and branch.

A Symbiote you opened stays loaded while you look at another, so switching back is instant. A
`symbiote view` started in a terminal gets its tab within 2 seconds.

The window and its tabs have one look. When you change the theme, the text size or the background in
the **Settings** of one Symbiote, the whole window follows.

### Find and open a project

**Projects** lists every repository the window knows, in four groups:

- **Running**: each running Symbiote, by name, in the order of the tabs.
- **Pinned**: what you pinned that does not run, by name. It holds repositories, folders, and pins
  whose folder is gone.
- **Opened before**: repositories this window saw running, last seen first.
- **Home**: the folders of your home as a tree, the repositories among them.

A row shows the project's name, its folder, its branch and when it was opened. While its Symbiote
runs, the row also has a green dot and says how many files are changed. A pinned project shows a
small pin in the other groups.

Click a row to pick it. The *inspector*, at the right, then shows the picked project:

- **Show** opens its tab if it runs, and **Stop** ends its Symbiote. **Open** starts one if it does
  not run.
- **⋯** holds **Pin** and **Copy Path**.
- Its facts follow: its folder, branch, changes, and the address it serves at. Click a part of the
  folder's path to list that folder.
- Under them are its other checkouts (worktrees) and what lies beside it in the same folder.

A folder's inspector lists the folders in it. **Go In** opens the folder in the tree, and **Open**
opens Symbiote in it.

Press Enter, or double-click a row, to show the tab of a project that runs or to open one that does
not. Nothing starts by itself.

To find a project, type any part of its name or path in the field at the top right. `acme bill`
finds `~/work/acme/billing-service`. The matching words are marked, and a name that matches comes
first. The search covers every folder the window read in your home.

To open one by its path, click **Open…** or type `~/` or `/` in the field. The list then shows that
folder:

- Tab completes the name. The rest of the name shows faint in the field until you press Tab.
- → goes into the picked folder. Backspace right after a `/` goes up one folder.
- A repository is as far as you go. A path inside one lists the folder that holds the repository,
  with the repository picked.

In **Home**, click a folder's arrow to open it in the tree, or press → while the field is empty. ←
closes the folder, or goes to the folder that holds it.

### Open a folder that is no repository

If you open a plain folder, the window asks first: "Make notes a git repository?". **Cancel** is the
default, and Esc cancels. **Run git init** runs that command in the folder, which adds a `.git`
folder and nothing else. Symbiote then opens in it.

`git init` makes no commit. Until you make the first one, on the **Git** page or in a terminal,
**Monitor** has nothing to read and no workspace can start. A folder inside a repository opens that
repository instead, with no question.

Some folders cannot become a repository. The inspector says why:

- `/`, your home itself, and a Windows drive such as `/mnt/c`;
- the folders where Symbiote keeps its cache and its settings;
- a folder of a home that is itself kept in git;
- a folder outside your home, unless it is on a Windows drive.

### Pin a project

To keep a repository or a folder at hand, pick it and choose **Pin** in the inspector's **⋯**. It
then has its place under **Pinned** whenever it does not run, also the next time you open the
window. If a pinned folder is moved or deleted, its row says **No longer there** until you unpin it.

### How your home is read

The window reads the folders of your home when it starts. It reads them again only when you click
the round arrow on the line of **Home**, which also says what was read and when.

It skips hidden folders and folders such as `node_modules`, and goes no deeper than a repository. It
stops after 20,000 folders or 5 seconds. On one PC, a home of 2,780 folders and 42 repositories took
under 0.2 seconds. Only folder names and each repository's branch are read.

Under WSL, Windows' drives are not read with your home, because that took from 7 to over 30 seconds.
To go there, type a path such as `/mnt/c/`, or pin a folder.

### Stop a project

Closing the window stops no Symbiote, not even one it started, so their agents keep working. To stop
one, pick it in **Projects** and click **Stop**. The window asks first, because the project's
terminals end with it, and any agent working in them.

If you had opened its tab, the tab stays and says that the project stopped. It has **Start Again**
and **Close Tab**.
