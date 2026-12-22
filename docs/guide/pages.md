# Symbiote's pages

This guide describes the pages of `symbiote view` besides the workspaces, and the
[projects window](#the-projects-window), which shows several of them as tabs. It also says how to
[change the background and the look](#change-the-background-and-the-look). Workspaces have their own
[guide](workspaces.md), and a change's Files and Graph pages are in the
[review guide](review-and-ci.md).

The sidebar, the column on the left, lists the pages over your workspaces. Each page has a key,
listed in the [commands reference](../reference/commands.md#keys). A page's commands are in its
*toolbar*, the strip at its top, and the ones you need less often are under **⋯** there. Most pages
have an *inspector* at the right, a pane with the details of what you picked. Its button is the last
one in the toolbar.

## Overview

**Overview** (`t`) is the page `symbiote view` opens on. It lists what waits for you, and says
enough about each thing to decide it there. The line under its title says which branch and commit
your checkout is on, and how that branch stands with the one it tracks.

**In normal mode**, **Waiting for you** lists what each workspace needs, the one that waited longest
first. An item says why it waits, with the first words of the agent's report or plan, or what the
agent asks. Its buttons do the next thing:

| It waits because | Its buttons |
|---|---|
| Its work is ready to review | **Review** opens the change. If Symbiote has already analyzed that change, the item lists its errors and counts its warnings. |
| It answered with a report and no commits | **Read the Report** |
| Its plan is ready | **Read the Plan** opens the plan. **Approve Plan** has the agent build it. |
| It asks a question or for a permission | **Answer** opens the agent's terminal |
| You approved it | **Merge into** puts it in the merge queue |
| Its merge needs you | **Show the Merge** |

The inspector shows what goes on without you: the agents at work, the merges under way, what merged
today and what happened earlier today. **Merged today** counts git's merges into the default branch,
and the merge queue's fast-forwards. A fast-forward made outside the queue has no record of when, so
it is not counted.

![The Overview: what waits for you, each with why and its buttons, and beside it the agents at work, what merged today and the day's events](../images/overview.png)

**In Hive mode**, the page shows Hive's work. A workspace that Hive stopped comes first, with why;
**Read Why** opens its **Run** view. Under it, **In flight** lists the workspaces Hive drives, each
with its stage, its round, its time and what it has spent. **Landed today** follows. The inspector
has the day's numbers, the limits Hive works within, and today's events. **Turn Off Hive…** asks
first, as Settings does.

What Hive spent today is each review's cost when it ran, and the writer's from Claude Code's own
counts in its session files.

## Live

**Live** (`l`) shows who does what right now, as a graph. A line of discs crosses the middle of the
page: Nucleus, you, the merge queue and `main`. Each open workspace is a card. A wire joins a card
to a disc, or two discs, when one hands something to the other.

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

- **A commit.** Select one to see its message, author, parents and files in the details, beside the
  commits or under them. Click a file to see its diff in the commits' place, and press `o` to open
  that diff in VS Code. `j` and `k` step through the files, and Esc goes back to the commits. Beside
  **Diff**, **History** lists the commits that changed the file, and **Blame** shows each line's
  commit: click one to go to it. **Review This Commit** opens the commit's change as a graph with
  its findings.
- **A commit's menu.** Right-click a commit to check it out (`c`) or start a workspace from it. The
  menu also makes a branch or a tag there, cherry-picks or reverts it, or resets your branch to it.
  A reset keeps your changes on disk.
- **The branches.** The column on the left lists the local branches, each remote's branches, the
  tags and the stashes. A branch says when it is checked out, how its workspace's agent stands, and
  the verdict of your review. Click a branch to go to its last commit, and double-click it to check
  it out. Right-click it to review, rename, delete, merge or hide it, or to rebase your branch onto
  it. A remote branch can be deleted from its remote. To find a branch, type in **Filter branches**
  (`/`).
- **Your uncommitted changes** are a row above the commits. Stage files, or only the lines you pick
  in a file's diff, write a message and commit them in the details. **Stash…** puts them aside.
- **Conflicts.** When a merge, a rebase or a cherry-pick stops on conflicts, resolve and stage the
  files, then click **Continue** or **Abort** in the details.
- **The toolbar** has the branches whose commits are listed (**All Branches** or **This Branch**),
  **Fetch**, **Pull** (fast-forward only, merge or rebase), **Push**, and **Find a commit** (`f`),
  which searches the messages, authors and SHAs.
- **Compare two commits.** Pick **Compare Two Commits…** under **⋯**, or press `x`. Click the two
  commits, then click **Compare**. **Keyboard Shortcuts**, under **⋯** too, lists the page's keys.

When a branch moves elsewhere (an agent commits, say), the page lists it without closing what you
look at. Symbiote never forces a push or a reset, and asks before anything it does would lose
changes. When git refuses, it says why.

![The Git page: branches on the left, the commits as a graph with the workspaces' branches and two tags, and the selected commit's details under them](../images/git.png)

## Nucleus

*Nucleus* (`a`) is your orchestrator in Symbiote: an agent you talk to in its terminal on this page.
Ask it about the repository: where something is decided, why it works this way, or what waits for
you. It reads the checkout and your workspaces' worktrees, so it can answer about an agent's work
before it is committed. It searches the web and reads web pages, to research tools, libraries and
docs. [What Symbiote writes and sends](../../README.md#what-symbiote-writes-and-sends) sums up
what goes over the network, and [Nucleus on the web](#nucleus-on-the-web) gives the details.

Nucleus can also act on your workspaces for you: start one, answer an agent, review or merge a
branch. Before a start, it can ask for suggested settings, as **Suggest Settings** does, and you
choose what it starts with. Nucleus never edits files.

- **What waits for your Confirm.** Nucleus can send a message to an agent without asking you. A
  start, a verdict, a merge and a clean-up each wait until you click **Confirm**. The request shows
  in the middle of the toolbar on every page, with what it will do.
- **Starting without a Confirm.** To let Nucleus start workspaces at once, turn on **Start
  workspaces without a Confirm** on Nucleus's page in **Settings**. It is on while Hive mode is on.
  See [Starting workspaces without a
  Confirm](../reference/configuration.md#starting-workspaces-without-a-confirm).
- **New Conversation** starts over.
- **The Activity view** shows what Nucleus did, across conversations, as a workspace's **Thread**
  view does. Your messages and its answers are open, with their tokens. Between them, one line sums
  up its work. Click the line to see every command, file read, search and page Nucleus asked for,
  each with what its gate allowed or refused. The calls of Symbiote's tools are there too. Each
  **Confirm** stands on its own line, with your answer. **Export Activity as Markdown**, under
  **⋯**, saves it all as one file, as `symbiote activity --nucleus` prints it.

While Hive mode is on, Nucleus is called *Alpha Ceph*, and it is told what Hive does. Turning Hive on or off starts its next conversation. While it is answering or
waiting on you, Hive does not switch: the question says why.

Nucleus was called Scout before. A conversation that Scout started stays open on this page, without
the web, until you click **New Conversation**.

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

- **Read and edit them.** Filter them by name or description. Read and edit one here, with line
  numbers or as a preview of its Markdown, or open it in VS Code. **Save** (Ctrl+S) writes it. As
  you type, **Checks** in the inspector says what an agent would refuse, such as a missing name or
  description.
- **Scribe**, an agent on the same page, writes a new skill or improves one. You ask in its
  terminal, and **Improve with Scribe** types the skill's path there for you. Scribe only writes
  skills and never commits.
- **Codex.** Codex reads `.agents/skills`, not `.claude/skills`. If Codex is installed and sees none
  of the skills, **Link for Codex** makes `.agents/skills` a link to `.claude/skills`, so both
  agents read one copy. Commit the link to share it.
- **Your skill library** is a folder of skills kept outside the repository, a plain folder or one in
  a git repository. Set it once in **Settings**, and every repository's Skills page lists its skills
  under **Library**: you edit and add them there, and Scribe writes them. If Settings says so, the
  page also commits and pushes the library's changes. See [the skill
  library](../reference/configuration.md#the-skill-library).

![The Skills page: the project's two skills, release open with its text and line numbers, its checks at the right, and Improve with Scribe in the toolbar](../images/skills.png)

## Monitor

**Monitor** (`m`) shows how the code of the checked-out commit is spread across folders and files,
to spot the files that have grown too large.

- **The map.** Each file is a tile sized by its lines of code: lines that are not blank and not only
  a comment. The longer a file, the stronger its colour: from 250 lines, from 500 and from 1,000.
  **Kind**, beside **Lines** in the toolbar, gives each kind of file its own colour instead.
- **What counts.** The menu beside them ticks what counts: source, tests, docs, data and other
  files, and the files Symbiote sets aside, such as generated code. It shows each kind's lines.
- **Folders.** Click a folder to go in. The back button, Backspace or Esc goes up a folder. The path
  under the map goes to any folder above.
- **The numbers**, in the inspector, are those of what you point at, or else of the file you picked,
  or else of the folder: its lines, its files and its share of the code. **Open** shows a picked
  file in VS Code.
- **The list** under them ranks the **Largest files**, or what is **In this folder**. A line in it
  marks where half of the code is reached.

![The Monitor: the source folder as a map of files sized by their lines, grouped by folder](../images/monitor.png)

## Issues

**Issues** (`u`) lists the issues of the GitHub or GitLab repository that `origin` points to. It
only reads them: nothing is written to the forge.

- **The list.** Each issue shows its title, when it was last updated, its number, author and labels,
  then its comments, or the workspace started from it and how that goes. The menu in the toolbar
  shows the **Open** issues, the **Closed** ones or **All**. The search under the list finds words
  in titles, on the forge, so it covers every issue, not only the ones shown. The list shows 30
  issues at a time: **Load More** reads the next 30.
- **One issue.** Pick one to read its text and its first 100 comments, with each author's role in
  the project (owner, member, contributor). **Open on GitHub** (or GitLab) opens it in the
  browser. The issue stays in the address (`/issues?number=12`).
- **Start Workspace** opens the form of a new workspace with the issue as its brief: its title, its
  text and its address, for you to read and change before an agent has them. If you had begun
  another brief, Symbiote asks before it replaces that one. While a workspace from the issue is
  open, the button is **Open Workspace**. In Hive mode, Hive starts the work instead (see
  [Start an issue in Hive](#start-an-issue-in-hive)).
- **Untrusted text.** Anyone can open an issue on a public repository. Symbiote shows its text
  without its HTML: images are links, never loaded, and links open in the browser.
- **Tokens.** The page uses the tokens of
  [`symbiote pr`](review-and-ci.md#review-a-pull-or-merge-request). Without one, it still reads
  public issues, and says what to set: GitHub then allows 60 requests an hour, and GitLab shows no
  comments. **Refresh** reads the list again; an answer that has not changed does not count against
  GitHub's limit.

If `origin` is missing, or is on neither GitHub nor GitLab, the page says so.

### What Hive decides on an issue

Hive's *classifier*, a model that reads an issue, answers take, ask or refuse (see [Classifying an
issue](../reference/configuration.md#classifying-an-issue)). The issue's row says the decision in a
word. An issue never classified has none.

| Word | Means |
|---|---|
| **Taken** | Hive may start it |
| **Held** | Taken, but it starts only with your click. Its brief adds a dependency, weakens a check, or names your email or a folder of this machine. Or the issue held hidden text, or was too long to read whole |
| **Asked** | The classifier has a question for the issue's author |
| **Refused** | Hive does not take it |
| **Failed** | The classification failed |

The issue itself gets a **Hive** group above its text. The group says the decision in a line, then
the classifier's reasons, its question if it asks one, and its warnings. Under them stand the kind
and size of the work, the model for its writer, and what the classifier cost and read.
**The brief it would start** unfolds that brief. If one of Symbiote's own rules refused the issue,
the group says so, whatever the classifier decided.

While Hive is on, **Classify** runs the classifier on an issue it has not read. The answer takes 10
to 20 seconds. **Classify Again** shows if the issue or the classifier changed since, or if the last
run failed, and the group says which. The classifier needs your description of the project
(`hive.issues.about`). Without it, the group asks you to write it in Settings first. With Hive off,
the page shows past decisions and offers no **Classify**.

**Right** and **Wrong**, at the end of the group, are your mark on the decision. Click a mark again
to clear it. Your marks of takes count toward
[the precision bar](../reference/configuration.md#the-precision-bar), and Settings shows the count.

### Start an issue in Hive

If the classifier took the issue as it reads now, and Hive is on, the group offers
**Start in Hive**. It starts a Hive workspace from the classifier's brief, never from the issue's
own text. The branch is named `<kind>/<number>-<slug>`. The workspace's agent gets neither the
forge's credentials nor the web (see
[Starting work from an issue](../reference/configuration.md#starting-work-from-an-issue)). A held
take starts only with this click.

Once the workspace has started, the group and the issue's row show its branch and Hive's step. The
workspace's own row and page show the issue's number, and a click on the number opens the issue
here. While the workspace is open, the issue offers no second start. A closed issue offers none
either: the group says to reopen it.

### The label watch and the queue

With the [label watch](../reference/configuration.md#watching-a-label) on, each issue it judged says
**Let in** or **Left out** in its row. Hover over the word to see who set the label. The line under
the issue's title says who set it, their access, and when the watch decided. An issue is let in only
when someone with write access set the label. A label set by a form, an outsider or a bot leaves the
issue out. The page reads these verdicts when it opens and on **Refresh**.

While the label watch is on, or an issue waits, the menu in the toolbar has **Queue** too. It lists
the issues let in, in the order their labels were set (see
[The issue queue](../reference/configuration.md#the-issue-queue)). Each row shows its place, its
state, when the label was set and by whom, and what the classifier spent on it. It also says why the
issue waits: for a place among those open at once, for usage, for the precision bar, for another
issue, or for Hive to be on. The foot of the list shows today's classifications and their cost.

## Settings

**Settings** (`s`) lists what you set, the same way in both modes. The list stands in the
sidebar's place. The button at the left of the toolbar, a page's key or your browser's Back leaves
it. Type in the search over the list to narrow it: an entry's name, an agent's prompt, or a config
key such as `merge.checks`.

- **This repository** has two entries:
  - **Checks** holds the commands the merger runs before a merge lands. Hive runs the same ones on
    every commit. They run in order until one fails. Add, remove or reorder them and save them as
    `merge.checks`. With none set, the page shows the check Symbiote finds, and **Reset…** goes back
    to it.
  - **Hive Mode** has Hive's switch and its settings (see [Hive
    mode](../reference/configuration.md#hive-mode)). Its **Issues** group sets which label Hive
    watches, what the classifier reads about the project, and how many workspaces from issues may be
    open at once. **Standing** says whether Hive may start work from an issue without your click,
    and how many more right takes that needs.
- **Agents** starts with **Workspace Agents**, which holds **Permissions**: Claude Code's permission
  mode for every workspace you start. It is saved as `agent.permissionMode`. The New Workspace page
  picks it first, and Nucleus's starts use it when they name none. A mode you pick for one start
  holds for that start only. Each other entry is one agent: Nucleus, **Merger**, **Scribe**, Hive's
  running reviewer while Hive is on, and **Suggest Settings**. Its page has the agent's model, its
  effort and its prompts, which are set only here.
- **Prompts** holds what Symbiote tells a workspace's agent, one prompt for each kind of work. It
  also has the verdicts and files of a review, and Hive's messages while Hive is on. Each group
  folds, and a folded group still shows **Not saved** or **Changed**. Change a prompt, insert its
  placeholders with a click, or reset it to Symbiote's text. See
  [Prompts](../reference/configuration.md#prompts).
- **This machine**: the **Skill Library**, its folder or a repository to clone, and who commits its
  changes; and **Appearance**, which the next section describes.

![Settings: the list of what you set, and the Feature prompt open with its text](../images/settings.png)

### Change the background and the look

Symbiote's panes are glass over a picture. To change the picture:

1. Open **Settings** (`s`), then **Appearance**.
2. Click one of the backgrounds: **Hills**, **Sea**, **Forest**, **Dunes**, **Canyon**, **Aurora**
   or **Graphite**. The window changes at once.
3. To use a picture of your own instead, click **Choose Picture…**, drop the picture on the page, or
   paste it. It then has its place among the backgrounds, as **Your Picture**.
4. Move **Glass** toward **Clear** to see more of the picture, or toward **Tinted** to see less.

**None** takes the picture away, and the panes are then solid. They are solid too if your system
asks for less transparency.

You can also change it from any page. Press Ctrl+K (⌘K on a Mac), type `background` and press Enter.
As you go through the list with ↑ and ↓, the window shows each background. Enter keeps the one you
see, and Esc goes back to the one you had.

Symbiote softens your picture, so the words over it stay readable, and keeps only the softened
copies and a small one for its place in the list. They stay on this machine. Every Symbiote on the
machine has the same background, glass and accent colour, and so does the
[projects window](#the-projects-window).

**Appearance** also sets:

- the **Theme**: Light, Dark, or Auto for your system's;
- the **Accent colour**, one of seven. It marks what is picked, the main button of a page and what
  waits for you;
- the **Text size**: Compact, Default or Large. It changes the text and not the rows, and how close
  the graph zooms to a picked symbol;
- the **Commit details** on Git: beside the commits, or below them;
- the **Window buttons**: on the left, as on a Mac, or on the right. This applies where Symbiote
  draws its window's frame.

![Settings, Appearance: seven backgrounds and None, the Glass slider, the theme, the accent colours, the text size, the commit details and the window buttons](../images/appearance.png)

## Your subscriptions' usage

The foot of the sidebar shows how much of your Claude and Codex subscription limits you have used:
the last 5 hours and the week. A number turns yellow when it nears the limit, and red at the limit.
Hover over the numbers to see your plan and when each window starts again.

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
