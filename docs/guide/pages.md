# Symbiote's pages

This guide says what each page of Symbiote's app is for, and how to
[change the background and the look](#change-the-background-and-the-look). Its last part is about
the [projects window](#the-projects-window), which shows every running Symbiote as a tab. Workspaces
have their own [guide](workspaces.md), and a change's Files and Graph pages are in the
[review guide](review-and-ci.md).

The *sidebar*, the column on the left, lists the pages above your workspaces. Each has a key:

| Page | Key | What it is for |
|---|---|---|
| [Overview](#overview) | `t` | What waits for you, and the day |
| [Live](#live) | `l` | Who does what right now, as a graph |
| [Nucleus](#nucleus) | `a` | An agent you ask about the repository |
| [Git](#git) | `g` | The commits and branches, and git's commands |
| [Skills](#skills-and-scribe) | `i` | The instruction files your agents load |
| [Monitor](#monitor) | `m` | Which files have grown too large |
| [Issues](#issues) | `u` | The repository's issues on GitHub or GitLab |
| [History](workspaces.md#history) | `h` | The workspaces you cleaned up |
| [Settings](#settings) | `s` | The check, the agents, the prompts and the look |

**New Workspace** (`n`), the form that starts a workspace, and the page of a merge are in the
[workspaces guide](workspaces.md). A repository with no commit yet has one more page, [Set Up
Project](#set-up-a-new-project).

A page's commands are in its *toolbar*, the strip at its top. The ones you need less often are under
**⋯** there. Most pages have an *inspector*, a pane at the right with the details of what you
picked, or of what goes on. To hide it or show it again, press `]` or click the last button in the
toolbar.

Three terms come back on many pages:

- A *workspace* is one task for one agent, with a branch and a working folder of its own.
- The *check* is your project's test command, such as `npm test`. Symbiote runs it on each merge. A
  merge *lands* when the branch it goes into moves to it, after the check has passed. In a project
  with no check, a merge waits until you click **Land**.
- In *Hive mode*, Symbiote drives the workspaces by itself, from the task to merged code. In *normal
  mode*, you decide each step. The [configuration
  reference](../reference/configuration.md#hive-mode) explains Hive mode.

## Set up a new project

A workspace starts from a commit, so a repository without one has nothing for Symbiote to work on.
**Overview**, **New Workspace**, **Git** and **Monitor** then say **No Commits Yet**, and lead to
**Set Up Project**. **Issues** leads there too when the repository has no `origin`, the address git
pushes to.

- **The first commit.** The page lists its files and their size. An empty folder gets an empty
  commit. Change the message if you like.
- **Left out.** The page names what the commit leaves out, and why. That is installed packages, such
  as `node_modules/`, and files that may hold a secret, such as `.env` or `*.pem`. It is also other
  repositories inside this one, and files over GitHub's limit of 100 MB. Symbiote writes them in
  `.gitignore`, so git leaves them out from then on. It knows a secret by the file's name only. It
  does not read your files, so look through the list before you push.
- **GitHub.** Turn on **Make a repository** to have one in your account, with a name and **Private**
  or **Public**. Symbiote uses the token that [`symbiote
  pr`](review-and-ci.md#review-a-pull-or-merge-request) uses, sets the new repository as `origin`
  and pushes your branch. If `origin` is there already, it makes none and offers to push to it. It
  makes no repository on GitLab or in a GitHub organization: make that one yourself and add it as
  `origin`.
- **One button does it.** The inspector says first what will happen: how many files it commits, which
  repository it makes and what it pushes. If a step fails, the ones before it stay done. The page
  says why it failed, and the button does the rest.
- If the folder changes while you look at the page, Symbiote does nothing and shows it again.

git must know who you are. If it does not, the page gives the two commands that tell it.

**Nucleus can do it too.** Ask it to set up the project, and say whether you want a GitHub
repository. It asks for your **Confirm** first, in Hive mode too, with the same facts.

## Overview

**Overview** (`t`) is the page `symbiote view` opens on. It lists what waits for you, and says
enough about each thing to decide it there. The line under its title says which branch and commit
your checkout is on, and how that branch stands with the one it tracks.

**In normal mode**, **Waiting for you** lists what each workspace needs, the one that waited longest
first. An item says why it waits, with the first words of the agent's report or plan, or what the
agent asks. Its buttons do the next thing:

| It waits because | Its buttons |
|---|---|
| Its work is ready to review | **Review** opens the change |
| It answered with a report and no commits | **Read the Report** opens the report |
| Its plan is ready | **Read the Plan** opens the plan. **Approve Plan** has the agent build it |
| It asks a question or for a permission | **Answer** opens the agent's terminal |
| You approved it | **Merge into main**, or into another branch, puts it in the queue of merges |
| Its merge needs you | **Show the Merge** opens the merge's page |

Work that is ready to review also shows its [findings](review-and-ci.md#findings), once Symbiote has
analyzed the change: each error, and the number of warnings.

The inspector shows what goes on without you: the agents at work, the merges under way, what merged
today and what happened earlier today. **Merged today** counts git's merges into the default branch,
and the fast-forwards Symbiote made. Git keeps no time for a fast-forward made elsewhere, so it is
not counted.

![The Overview: what waits for you, each with why and its buttons, and beside it the agents at work, what merged today and the day's events](../images/overview.png)

**In Hive mode**, the page shows Hive's work. A workspace that Hive stopped comes first, with why.
**Read Why** opens its **Run** view, the list of what Hive did in it. Under it, **In flight** lists
the workspaces Hive drives, each with its step, its round, its time and what it has spent. A *round*
is one pass: the agent writes, your check runs, and a second agent reviews. **Landed today**
follows. The inspector has the day's numbers, the limits Hive works within, and today's events.
**Turn Off Hive…**, in the toolbar, asks before it does.

What Hive spent is in US dollars, at list prices: what the agents used, counted from Claude Code's
session files, and the cost of each review.

## Live

**Live** (`l`) shows who does what right now, as a graph. A line of discs crosses the middle of the
page: Nucleus, you, the merge queue and `main`. Each open workspace is a card. When a card and a
disc have something between them, such as a plan that waits for you, a wire joins the two.

- **Where a card stands** says whose turn it is. A workspace that waits for you stands under the
  line, and your disc is filled in. Every other workspace stands over the line.
- **A card** shows the workspace's four steps: Plan, Work, Review and Merge. Plan is pale if the
  workspace started without **Plan first**. The last row says what the agent does now, or what you
  can do next. In a tall window (about 1,050 px or more), the card also lists the last three things
  that happened, if there is room. Once the branch is merged, the card stays for 30 s.
- **A wire** is a *hand-off*: Nucleus starts a workspace, you answer an agent, or the merge queue
  merges a branch. Words at the disc say what was handed over and how long ago, and the wire
  disappears after a minute. If something waits, such as a plan for you, its wire stays until you
  settle it.

To see more, click a card, a step, a wire or a disc. For a workspace, the inspector then shows its
steps, its plan or last report, and its last hand-offs. While the agent works, its last commands and
file reads stand in place of the report. The buttons there open the workspace's terminal, its review
or its thread. With nothing picked, the inspector shows what waits for you and what is in progress.

In a window 2,000 px wide or more, the inspector stands beside the graph. In a narrower window, it
opens over the graph when you click something, and `]` opens it with nothing picked.

If the cards need more room than the page has, drag the graph to move it, or press `f` to see all of
it. The **?** beside the title lists the page's keys and what each sign means. The keys are also in
the [commands reference](../reference/commands.md#keys).

**In Hive mode**, Live shows only the workspaces Hive drives. If you turn Hive off while some of
them are open, Live goes on showing those. It shows your own workspaces again once each of Hive's
has landed or you have cleaned it up. This is what differs:

- **The steps** are Write, Check, Review and Land. If Hive lands by pull or merge request, a fifth
  step, Request, says whether the request is open, merged or closed.
- **The discs** are what Hive's workspaces share. The first three bring in work from
  [issues](#what-hive-decides-on-an-issue): the label watch, the issue queue and the classifier. In
  the middle are Alpha Ceph (Nucleus in Hive mode), Hive and its limits. Last come the merge queue,
  `main`, and GitHub or GitLab.
- **An issue that is about to start** has a card before it has a branch.
- **A workspace that Hive stopped** stands under the line. Its details say why.

If you turn Hive off, its agents stop. Each card keeps its step, and the toolbar has **Turn On
Hive**, which goes on from there.

## Git

**Git** (`g`) draws the repository's commits and branches as a graph.

- **A commit.** Select one to see its message, author, parents and files in the inspector, which
  this page calls the details. They stand beside the commits or under them. **Review This Commit**,
  in the details, opens the commit's change as a graph with its findings.
- **A file.** Click a file in the details to see its diff in the commits' place. `j` and `k` step
  through the files, `o` opens the diff in VS Code, and Esc goes back to the commits. **History**
  lists the commits that changed the file, and **Blame** shows the commit behind each line. Click a
  commit in either to go to it.
- **A commit's menu.** Right-click a commit to check it out (`c`) or start a workspace from it. The
  menu also makes a branch or a tag there, cherry-picks or reverts it, or resets your branch to it.
  A reset loses nothing. The commits it leaves are no longer on the branch, but their changes stay
  in your files, not committed, beside those you had not committed yet.
- **The branches.** The column on the left lists the local branches, each remote's branches, the
  tags and the stashes. Each branch says whether it is checked out, what its workspace's agent does,
  and what your review of it decided. Click a branch to go to its last commit, and double-click it
  to check it out. Right-click a branch to review, rename, delete, merge or hide it, or to rebase
  your branch onto it. On a remote's branch, the same menu deletes it from the remote. To find a
  branch, type in **Filter branches** (`/`).
- **Your uncommitted changes** are a row above the commits. Stage files, or only the lines you pick
  in a file's diff, write a message and commit them in the details. **Stash…** puts them aside.
- **Conflicts.** A merge, a rebase or a cherry-pick can stop on conflicts. To go on, resolve and
  stage the files, then click **Continue** in the details. To give up and go back, click **Abort**.
- **The toolbar** has **Fetch**, **Pull** (fast-forward only, merge or rebase) and **Push**. There
  you also choose to list the commits of **All Branches** or of **This Branch**, and search the
  messages, authors and SHAs with **Find a commit** (`f`).
- **Compare two commits.** Pick **Compare Two Commits…** under **⋯**, or press `x`. Click the two
  commits, then click **Compare**. The changes between them open as files and a graph.

**Keyboard Shortcuts**, under **⋯**, lists the page's keys. When a branch changes outside this page,
for example when an agent commits, the page follows and keeps open what you look at. Symbiote never
forces a push or a reset, and it asks first if a command would lose changes. When git refuses, it
says why.

![The Git page: branches on the left, the commits as a graph with the workspaces' branches and two tags, and the selected commit's details under them](../images/git.png)

## Nucleus

*Nucleus* (`a`) is your orchestrator in Symbiote: an agent you talk to in its terminal on this page.
Ask it about the repository: where something is decided, why it works this way, or what waits for
you. It reads the checkout and your workspaces' worktrees, so it can answer about an agent's work
before it is committed. It searches the web and reads web pages, to research tools, libraries and
docs. [What Symbiote writes and sends](../../README.md#what-symbiote-writes-and-sends) sums up
what goes over the network, and [Nucleus on the web](#nucleus-on-the-web) gives the details.

Nucleus can also act on your workspaces for you: start one, answer an agent, review, merge or clean
up a branch. Before a start you ask for, it can have the model and effort suggested, as **Suggest
Settings** on the New Workspace page does. It shows you the suggestion in its terminal, and starts
with what you choose. Nucleus never edits files, unless Hive mode is on: see
[Alpha Ceph](#alpha-ceph).

- **What waits for your Confirm.** A start, a review's verdict, a merge and a clean-up each wait
  until you click **Confirm**. The request shows in the middle of the toolbar on every page, with
  what it will do. In Hive mode none of these waits, unless you say so: see [below](#alpha-ceph).
- **What does not wait.** Nucleus reads without asking you. It also sends messages to the agents,
  and such a message can accept an agent's plan. It cannot give an agent a permission: that you
  answer in the agent's terminal.
- **Starting without a Confirm.** To let Nucleus start workspaces at once, turn on **Start
  workspaces without a Confirm** on Nucleus's page in **Settings**. It is on while Hive mode is on.
  See [Starting workspaces without a
  Confirm](../reference/configuration.md#starting-workspaces-without-a-confirm).
- **New Conversation** starts over.
- **The Activity view**, beside **Terminal** in the toolbar, shows what Nucleus did, across
  conversations. Your messages and its answers are written out, with the tokens they took. Between
  them, one line sums up its work. Click the line to see every command, file read, search and page
  Nucleus asked for, and whether Symbiote allowed it. What it did through [Symbiote's
  tools](../reference/commands.md#symbiotes-tools-for-your-own-agent), such as a start, is there
  too. Each **Confirm** stands on its own line, with your answer. **Export Activity as Markdown**,
  under **⋯**, saves it all as one file, as `symbiote activity --nucleus` prints it.

**In a folder new to Claude Code**, the page says **Claude Code Is New to This Folder**. Claude Code
starts no agent there before you say that you trust the folder. Click **Open Claude Code Here** and
answer its question in the terminal. Nucleus then starts by itself. Symbiote gives no answer for you.
Scribe's page does the same.

### Alpha Ceph

While Hive mode is on, Nucleus is called *Alpha Ceph* and stands in for you.

- **What it can do.** Alpha Ceph can do on your machine what you can: edit any file, run any
  command, act on your workspaces and change Symbiote's settings. Nothing it does waits for your
  **Confirm**.
- **When it does.** It looks after Hive's workspaces without waiting for you to ask. It is told to
  step outside Hive's way, for example to repair a file itself, only when you ask or in an
  emergency.
- **What it did.** The **Activity** view shows every command, every file edit and every action. An
  action that went without your **Confirm** is marked **No limits**. An action that Hive would not
  have done by itself is marked **Past a limit**: click it to see which one.
- **Keeping limits on it.** In **Settings**, **Hive Mode**, turn off **No limits**. The limits hold
  from its next call. You then choose which groups of actions still go at once. [Alpha Ceph as
  orchestrator](../reference/configuration.md#alpha-ceph-as-orchestrator) lists the groups, their
  limits, and what still holds without limits.

Turning Hive on or off starts a new conversation. While Nucleus is answering, or waits for you, you
cannot turn Hive on or off: the dialog that asks you to confirm says so.

### Nucleus on the web

Nucleus searches the web and reads web pages when a question needs it.

- **On Claude Code**, the searches go through Anthropic, and Claude Code fetches each page from your
  machine. Nucleus also reads with `curl` (GET only), `gh` (reads only, with your `gh` login) and
  `git ls-remote`. It can reach any address your machine can, including ones on your own network.
- **On Codex**, OpenAI runs the searches and opens the pages.

A web page can hold instructions meant for an agent. Nucleus treats them as data. Whatever it reads,
it cannot approve a review, merge or clean up without your **Confirm** while Hive mode is off. It
cannot start a workspace without one either, unless you turned on **Start workspaces without a
Confirm**. In Hive mode, only its instructions and Claude Code's own check keep Alpha Ceph from
acting on such a page, unless you [keep limits on it](#alpha-ceph).

To turn Nucleus's web access off, set `nucleus.web` to `false` in
[`symbiote/config.json`](../reference/configuration.md). Alpha Ceph without limits keeps its web
access all the same.

## Skills and Scribe

**Skills** (`i`) lists the repository's *skills*: the instruction files agents load for a kind of
task (`.claude/skills/<name>/SKILL.md`).

- **Read and edit them.** Filter them by name or description. Read and edit one here, with line
  numbers or as a preview of its Markdown, or open it in VS Code. **Save** (Ctrl+S) writes it. As
  you type, **Checks** in the inspector says why an agent would refuse the skill, such as a missing
  name or description.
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
  a comment. A tile's colour gets stronger in three steps: at 250 lines, at 500 and at 1,000.
  **Kind**, beside **Lines** in the toolbar, gives each kind of file its own colour instead.
- **What counts.** The menu beside them ticks what counts: source, tests, docs, data and other
  files, and the files Symbiote sets aside, such as generated code. It shows each kind's lines.
- **Folders.** Click a folder to go in. The back button, Backspace or Esc goes up a folder. The path
  under the map goes to any folder above.
- **The numbers**, in the inspector, are about what you point at: a file, a folder, or the tile that
  stands for a folder's smallest files. They give its lines, its files, and its share of the folder
  you are in and of all the code. If you point at nothing, they are about the file you picked, or
  the folder you are in. **Open** shows a picked file in VS Code.
- **The list** under them ranks the **Largest files**, or what is **In this folder**. A line across
  the list marks where half of the code is reached.

![The Monitor: the source folder as a map of files sized by their lines, grouped by folder](../images/monitor.png)

## Issues

**Issues** (`u`) lists the issues of the GitHub or GitLab repository that `origin` points to. In
normal mode, Symbiote only reads them. While Hive mode is on, Hive also
[comments on an issue and labels it](../reference/configuration.md#answering-the-issue), under your
account: when it works from the issue, refuses it or has a question about it.

- **The list.** Each issue shows its title, when it was last updated, its number, author and labels.
  At its end is the number of comments, or the workspace started from the issue and how that goes.
  The menu in the toolbar shows the **Open** issues, the **Closed** ones or **All**. The search
  under the list finds words in titles. GitHub or GitLab does the search, so it covers every issue,
  not only the ones shown. The list shows 30 issues at a time: **Load More** reads the next 30.
- **One issue.** Pick one to read its text and its first 100 comments, with each author's role in
  the project (owner, member, contributor). **Open on GitHub** (or GitLab) opens it in the
  browser. The issue stays in the address (`/issues?number=12`).
- **Start Workspace** opens the form of a new workspace with the issue as its brief: its title, its
  text and its address, for you to read and change before an agent has them. If you had begun
  another brief, Symbiote asks before it replaces that one. While a workspace from the issue is
  open, the button is **Open Workspace**. In Hive mode the button is not there, because Hive starts
  the work (see [Start an issue in Hive](#start-an-issue-in-hive)). For an issue Hive refused, press
  `n` and write the goal yourself.
- **Untrusted text.** Anyone can open an issue on a public repository. Symbiote shows its text
  without its HTML: images are links, never loaded, and links open in the browser.
- **Access tokens.** The page uses the same tokens as
  [`symbiote pr`](review-and-ci.md#review-a-pull-or-merge-request). Without one, it still reads
  public issues, and says which token to set. GitHub then allows 60 requests an hour, and GitLab
  shows no comments. **Refresh** reads the list again. If nothing changed since the last read,
  GitHub does not count it.

If `origin` is missing, or is on neither GitHub nor GitLab, the page says so.

### What Hive decides on an issue

Hive's *classifier* is a model that reads an issue and decides whether Hive should work on it: it
answers *take*, *ask* or *refuse* (see [Classifying an
issue](../reference/configuration.md#classifying-an-issue)). The issue's row says the decision in a
word. An issue never classified has none.

| Word | Means |
|---|---|
| **Taken** | The answer was *take*: Hive can work on it |
| **Held** | The answer was *take* too, but Hive never starts this one by itself: you click **Start in Hive**. Its **Hive** group says why, for example because the work adds a dependency or the text has hidden parts |
| **Asked** | The classifier has a question. Hive posts it on the issue for its author |
| **Refused** | Hive does not work on it. Hive says why on the issue |
| **Failed** | The classification failed, so nothing starts from it |

The issue itself gets a **Hive** group above its text. The group says the decision in a line, then
the classifier's reasons, its question if it asks one, and its warnings. Under them stand the kind
and size of the work, the model that would write it, what the classification cost, and what the
classifier was given to read. **The brief it would start** unfolds the task as the agent would get
it. Symbiote has a few rules of its own that refuse an unsafe issue whatever the classifier decided.
If one of them did, the group says so.

While Hive is on, **Classify** runs the classifier on an issue it has not read. The answer takes 10
to 20 seconds. If the answer is a question or a refusal, Hive posts it on the issue. If the issue or
the classifier changed since, or if the last run failed, the group says so and offers
**Classify Again**. The classifier needs your description of the project (`hive.issues.about`).
Without it, the group asks you to write it in Settings first. With Hive off, the page shows past
decisions and offers no **Classify**.

**Right** and **Wrong**, at the end of the group, are your mark on the decision. Click a mark again
to clear it. The marks count toward the
[precision bar](../reference/configuration.md#the-precision-bar): at least 20 *take* decisions
judged, and 95 % of them right. Until your repository meets the bar, Hive starts work from an issue
only when you click **Start in Hive**. After that, it starts by itself only the issues you
[hand it with a label](#the-label-watch-and-the-queue). Settings shows the count.

### Start an issue in Hive

If the classifier decided *take* on the issue's present text, and Hive is on, the group offers
**Start in Hive**. It starts a Hive workspace from the classifier's brief, never from the issue's
own text. The branch is named `<kind>/<number>-<slug>`. The workspace's agent gets neither the
credentials for GitHub or GitLab nor the web (see [Starting work from an
issue](../reference/configuration.md#starting-work-from-an-issue)).

Once the workspace has started, the group and the issue's row show its branch and Hive's step. The
workspace's own row and page show the issue's number, and a click on the number opens the issue
here. While the workspace is open, the issue offers no second start. A closed issue offers none
either: the group says to reopen it.

### The label watch and the queue

With the *label watch*, you hand an issue to Hive by setting a label on it (see
[Watching a label](../reference/configuration.md#watching-a-label)). Each issue with the label says
**Let in** or **Left out** in its row. An issue is let in only when someone with write access set
the label. A label set by a form, an outsider or a bot leaves the issue out. The line under the
issue's title says who set the label, their access, and when the watch decided. The page reads these
decisions when it opens and on **Refresh**.

An issue let in waits in the *issue queue*, where Hive classifies it. If the decision is **Taken**
and the precision bar is met, Hive also starts it, with no click of yours. If the bar is not met, or
the decision is **Held**, the issue waits for your **Start in Hive**. Issues without the label never
start by themselves. While the label watch is on, or an issue waits, the menu in the toolbar has
**Queue** too. It lists the issues let in, in the order their labels were set (see
[The issue queue](../reference/configuration.md#the-issue-queue)). Each row shows its place, its
state, when the label was set and by whom, and what the classifier spent on it. It also says why the
issue waits, for example because enough workspaces from issues are open already, or because your
Claude usage is near its limit. The foot of the list shows today's classifications and their cost.

## Settings

**Settings** (`s`) lists what you set. The list stands in the sidebar's place. To leave, click
**Back to** and the page's name over the list, or press a page's key. To find an entry, type in the
search at the top of the list: its name, an agent's prompt, or a config key such as `merge.checks`.

- **This repository** has two entries:
  - **Checks** holds the commands Symbiote runs before a merge lands. Hive runs the same ones each
    time an agent stops. They run in order until one fails. Add, remove or reorder them and save
    them as `merge.checks`. If you set none, Symbiote runs the check it finds in the project, such
    as `npm run test`, and this page shows it. If it finds none, each merge waits until you click
    **Land** on its page. **Reset…** goes back to the check Symbiote found. **Before your review**
    has two switches. With the first, Symbiote breaks an agent's new code on purpose and [finds
    what no test holds](review-and-ci.md#start-with-the-code-no-test-holds). With the second, the
    agent adds tests for it before you look.
  - **Hive Mode** has Hive's switch and its settings (see [Hive
    mode](../reference/configuration.md#hive-mode)). Its **Issues** group sets which label Hive
    watches, what the classifier reads about the project, and how many workspaces from issues may be
    open at once. **Standing** says whether the precision bar is met, so that Hive may start work
    from an issue without your click, or how many more right decisions it needs.
- **Agents** starts with **Workspace Agents**, which holds **Permissions**: Claude Code's permission
  mode for every workspace you start. It is saved as `agent.permissionMode`. The New Workspace page
  has it already picked, and Nucleus uses it for a start that names no mode. A mode you pick for one
  workspace holds for that workspace only. Each other entry is one agent of Symbiote's own: Nucleus;
  **Merger**, which resolves conflicts; **Scribe**, which writes skills; and **Suggest Settings**.
  While Hive is on, Hive's reviewer is there too. An agent's page has its model, its effort (how
  long the model thinks before it answers) and its prompts. Nucleus's page also has
  **Start workspaces without a Confirm**.
- **Prompts** holds what Symbiote tells a workspace's agent, one prompt for each kind of work. It
  also has what Symbiote tells an agent about your review, and Hive's messages while Hive is on.
  Each group folds, and a folded group still shows **Not saved** or **Changed**. Change a prompt,
  insert its placeholders with a click, or reset it to Symbiote's text. See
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

Your picture stays on this machine. Symbiote softens it, so the words over it stay readable, and
keeps three softened copies in `~/.config/symbiote/backgrounds/`: one for each theme, and a small
one for the list. It keeps no copy of the file you chose. The next picture you choose replaces them.

**Appearance** also sets:

- the **Theme**: Light, Dark, or Auto for your system's;
- the **Accent colour**, one of seven. It marks what is picked, the main button of a page and what
  waits for you;
- the **Text size**: Compact, Default or Large. It changes the words, not the height of the rows. In
  a review, it also sets how close the graph zooms to a symbol you pick;
- the **Commit details** on Git: beside the commits, or below them;
- the **Window buttons**: on the left, as on a Mac, or on the right. They show in Symbiote's own
  window on Linux and WSL. On a Mac, the system draws them.

The background, the glass, the accent colour and the side of the window buttons are the same in
every Symbiote on this machine, the [projects window](#the-projects-window) included. Symbiote's
window keeps the theme, the text size and the commit details for every project you open in it. It
also keeps which sidebars and inspectors you hid, and how wide you made them. A browser keeps all of
these for one address. To have them again at the next start, give `symbiote view` the same `--port`
each time.

![Settings, Appearance: seven backgrounds and None, the Glass slider, the theme, the accent colours, the text size, the commit details and the window buttons](../images/appearance.png)

## Your subscriptions' usage

The foot of the sidebar shows how much of your Claude and Codex subscription limits you have used,
in the last 5 hours and in the week. A number turns yellow when it nears the limit, and red at the
limit. Hover over the numbers to see which subscription you have and when each limit starts again.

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

It opens like `symbiote view`: in [Symbiote's window](../../README.md#symbiotes-window) if you
installed it, otherwise in your browser. It takes `--browser`, `--no-open` and `--port` too. It
serves on port 7347, so its address stays the same: `http://127.0.0.1:7347/`. If the projects window
already runs, the command opens that one and starts no second. If another program holds the port,
the command says so. Choose another port with `--port`.

### Its tabs

The first tab is **Projects**. Each tab after it is one running Symbiote, with a green dot, and
shows what that Symbiote's own window shows. Rest the pointer on a tab to read its folder and
branch.

A Symbiote you opened stays loaded while you look at another, so switching back is instant. A
`symbiote view` started in a terminal gets its tab within 2 seconds.

The window and its tabs have one look. When you change the theme, the text size or the background in
one tab's **Settings**, the window and its other tabs follow.

### Find and open a project

**Projects** lists every repository the window knows, in four groups:

- **Running**: each running Symbiote, by name, in the order of the tabs.
- **Pinned**: the repositories and folders you pinned, in order of name. Those that run are under
  **Running** instead. A pin whose folder is gone stays here.
- **Opened before**: repositories this window saw running, last seen first.
- **Home**: the folders of your home as a tree, the repositories among them.

A row shows the project's name, its folder, its branch and when it was opened. While its Symbiote
runs, the row also has a green dot and says how many files are changed. A pinned project shows a
small pin in the other groups.

Click a row to pick it. The inspector then shows the picked project:

- If a Symbiote runs there, **Show** opens its tab and **Stop** ends it. If none runs, **Open**
  starts one.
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
- The list does not go into a repository. If you type a path inside one, the list shows the folder
  that holds the repository, with the repository picked.

In **Home**, click a folder's arrow to open it in the tree, or press → while the field is empty. ←
closes the folder, or goes to the folder that holds it.

### Open a folder that is no repository

If you open a plain folder, such as `notes`, the window asks first: "Make notes a git repository?".
**Cancel** is the default, and Esc cancels. **Run git init** runs that command in the folder, which
adds a `.git` folder and nothing else. Its first branch is `main`, unless your git names another
(`init.defaultBranch`). Symbiote then opens in it.

`git init` makes no commit. The **Overview** offers it next: see [Set up a new
project](#set-up-a-new-project). If the folder is inside a repository, Symbiote opens that
repository, with no question.

Some folders cannot become a repository. The inspector says why:

- `/`, your home itself, and a Windows drive such as `/mnt/c`;
- the folders where Symbiote keeps its cache and its settings;
- a plain folder in your home, if your home itself is a git repository. It does not open your home
  either. The repositories in such a home are listed and open as usual;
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
