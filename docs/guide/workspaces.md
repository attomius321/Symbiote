# Work with agents in workspaces

This guide covers every step of a workspace: starting one, answering its agent, reviewing its
branch, merging it and cleaning it up. The [README](../../README.md#start-your-first-workspace)
walks one task through these steps; this page says what each choice does. Options and keys are
in the [commands reference](../reference/commands.md), and settings in the
[configuration reference](../reference/configuration.md).

A *workspace* is one task for one agent. It has a branch and a *worktree*: a second working
folder of the same repository, checked out on that branch. It also has the agent's session and a
record of what you asked. Agents never work in your own checkout, so you can keep working while
they do.

## Start a workspace

To start one, click **+** beside **Workspaces** in the sidebar, or press `n`. The **New Workspace**
page asks what the work is. Each kind of work asks its own question and names its branch with its
own prefix:

| Kind | It asks | Branch |
|---|---|---|
| Feature | What should it do, and why? | `feature/` |
| Fix | What goes wrong, and what should happen instead? | `fix/` |
| Refactor | What, and why is the current shape a problem? | `refactor/` |
| Chore | What, and why now? | `chore/` |
| Spike | What do you want to find out, and what will you decide with the answer? | `spike/` |

A spike answers its question in a written report and commits nothing, so it has nothing to merge.

![The New Workspace page: a Feature with its title, goal and Done when, and beside it where it starts from, its agent, model, effort and permissions, and Plan first](../images/start.png)

Every kind also takes these:

- a **Title**, which also names the branch;
- an optional **Done when**: how you will know it works. The line under the field names the commands
  the merge will run too: the checks you set in **Settings**, or one Symbiote finds in the project,
  such as `npm run test`, `cargo test` or `pytest`;
- notes under **Where to look, out of scope, notes**;
- files, such as screenshots, PDFs or samples: click **Attach Files…**, drop them on the page, or
  paste them. An agent takes up to 20 files, of 20 MB each.

The button over the goal shows your Markdown as the agent will read it. A brief has at most 20,000
characters; a count appears when yours comes near. Symbiote keeps the form as a draft until you
start, so leaving the page loses nothing.

### The workspace's choices

The groups beside the form say how the agent runs. The two sentences under **Plan first** say what
happens next with the choices you made.

- **Start from**: the branch to start from, the default branch unless you pick another. Its list
  has a search: type words from a branch's name, in any order, then pick it with ↑, ↓ and Enter.
- **Branch**: the new branch's name, made from the title. You can edit it. The button beside it
  names it after the title again.
- **Agent**, **Model** and **Effort**: which agent works, the model it starts with, and how long
  the model thinks before it answers. The lists come from the agent itself.
- **Permissions** (Claude Code): Claude Code's own permission mode, which decides what it may do
  without asking you. Symbiote passes the mode you pick, and never grants the agent more. The
  first choice is the one set in Settings' **Workspace Agents** page; a mode you pick here is
  for this start only.
  - **Ask**: it asks before each edit and each command your Claude Code settings do not allow.
    This is Claude Code's Manual mode.
  - **Accept edits**: it edits files and runs `mkdir`, `touch`, `rm`, `rmdir`, `mv`, `cp` and
    `sed` without asking. It asks before other commands.
  - **Auto**: Claude Code's classifier runs what it judges low-risk and blocks the rest, so it
    rarely asks. It is Claude Code's own default from version 2.1.319 on.
- **Plan first**: the agent writes a plan and waits for your OK before it changes anything. It is
  on by default.

### Suggest settings

To have the model, the effort and **Plan first** picked for you, write the brief and click
**Suggest Settings** in the toolbar. A small model reads the brief: by default Haiku 5.5 for Claude
Code, and GPT-6 Luna for Codex. In 3 to 5 seconds, a group over the others proposes the settings,
with one sentence on why.

Your choices change only if you click **Use These Settings**. **Dismiss** keeps them. It never
changes the agent or its permissions, and it runs only when you click. In **Settings**, the
**Suggest Settings** page holds the model and effort it runs on for each agent. It also holds its
instructions, including which models it counts as small, mid and large.

### What Start Workspace does

When you click **Start Workspace**, or press Ctrl+Enter, Symbiote:

1. writes the agent's *brief*, the task in words, from your answers;
2. creates the branch and its worktree next to your checkout, in `../<repo>.worktrees/`;
3. records the workspace in `symbiote/workspaces/<branch>.json`;
4. starts the agent in the worktree, in the background, with the brief.

## See what needs you

The sidebar lists your workspaces in groups, by what each one needs from you:

| Group | What is in it |
|---|---|
| **Merging** | Merges Symbiote is making, and those that landed |
| **Waiting for you** | Agents stopped on you: a plan to read, a question, a permission to give |
| **To review** | Finished work: a branch to review, or an approval to merge |
| **Not running** | Agents that failed, were stopped, or have not started |
| **Working** | Agents at work, with what each one is doing right now |
| **Done today**, **Earlier** | Merged workspaces, ready to clean up. Click a group's name to unfold it |

Each workspace is a row of two lines. The first has its sign, its title, and how long it has waited
or worked. The second has its branch and its state in a few words, such as **Plan ready**,
**Editing list.ts** or **1 error, 4 warnings**. The sign says whose turn it is:

| Sign | Means |
|---|---|
| A blue dot (it takes the accent you chose) | It waits for you |
| A turning wheel | Its agent works |
| A green check | It is merged |
| A red circle | It failed |
| A yellow triangle | Its branch is gone |
| A ring | Nobody works on it, and nothing waits |

Hover a row for the rest: its kind, its agent, model and effort, and its state in full. When Nucleus
or Scribe waits for you, the row of its page says **Waits** and has the dot too.

The sidebar changes as its workspaces do. A change Symbiote is not told of, such as a worktree
removed in a terminal, shows within a minute. To read the workspaces again now, click the circling
arrow beside **+**. If Symbiote does not answer, a line under **Workspaces** says so.

To hide the sidebar, press `[` or click the button at its top. The same button then stands in the
toolbar. To go to any workspace, page, issue or command by its name, press Ctrl+K (⌘K on a Mac) and
type. In a terminal, press Ctrl+Shift+K. Before you type anything, the list starts with what waits
for you, so Enter opens the first.

The window's title counts everything that waits for you: workspaces, merges, Nucleus, Scribe and
agents' requests to use a tool. In Symbiote's own window, the taskbar icon also gets a dot, in the
accent colour you chose, while anything waits. When something new waits while you are in another
window, Symbiote asks the desktop to blink its taskbar button until you come back. Desktops that
blink a window asking for attention do so, KDE and XFCE among them. On WSL the taskbar shows the dot
but cannot blink.

## Work with the agent

Click a workspace to open it. Its page has a toolbar, the view you picked, and the *inspector* at
the right.

The middle of the toolbar says what goes on: what the agent waits for, or what it does and for how
long. Click it to read the agent's own words, and the keys that answer them in its terminal. Beside
it are the views:

- **Terminal**: the agent's own terminal, as the agent draws it. Answer questions and permission
  prompts here, as you would in your own terminal. Leaving the view does not stop the agent. To give
  the agent an image, paste it (Ctrl+V), or use **Insert Image…** under **⋯**.
- **Thread**: the conversation, and the agent's work between its messages.
- **Brief**: what the agent was asked, with the files you gave it.

![A workspace whose agent asks for a permission: the toolbar says which, the agent's terminal under it, and the inspector with the steps, the files not committed yet and the brief](../images/workspace.png)

To open a shell in the workspace's worktree, for tests, a dev server or git, pick **New Terminal**
under **⋯**. The terminals then have tabs: the agent's by its name, each shell's by the program
running in it. **Split** shows the agent and a shell side by side. **Focus**, under **⋯**, leaves
the page alone: no sidebar and no inspector. The [keys](../reference/commands.md#keys) say more.

### Read the plan and the thread

On the **Thread** view, every message is open and drawn as Markdown, whoever wrote it: the agent's
plans, reports and questions, your messages, and those of Hive, Nucleus and Symbiote. Symbiote's
first prompt, with your brief, is one line until you click it. When a plan waits for your OK, the
view opens at the plan's top. **Approve Plan** types the OK into the agent's terminal and sends it.
To ask for something else, write it in the field beside it and click **Send**.

The agent's work between two messages is one line, such as "Explored 12×, edited 3 files, ran tests
2× (1 failed), 1 commit". Click the line to see its phases, such as exploring the code,
implementing, testing and debugging. Each phase shows when it started, how long it took and how it
ended. Click a phase to see its events, and click an event to see its whole command, output and exit
code. When a command the agent ran in the background ends, a small row in the phase says how.

The rest is under **⋯**. **Show Raw Events** lists every line Symbiote recorded. **Export Thread as
Markdown** saves the whole thread as one file, for you or another agent to read. **Copy Thread as
Markdown** copies it. `symbiote activity` prints the same file in a terminal (see [An exported
activity](../reference/commands.md#an-exported-activity)).

![A workspace's Thread view: your message drawn as Markdown, then the work after it on one line, opened to its phases: an implementation, a failed test run, and debugging that passes; then its commits and its report](../images/thread.png)

### Follow the work in the inspector

The inspector says where the work is:

- **Progress**: the steps the workspace goes through. They are **Build**, **Review** and **Merge**,
  after **Plan** and **Your OK** when **Plan first** is on. In Hive mode, they are **Write**,
  **Check**, **Review** and **Land**, with what the run has spent.
- **Not committed**, **Commits** and **Files**: what the agent changed. Click a file to open its
  diff in VS Code.
- **Brief**: the first lines of what you asked.
- **Agent**: which agent runs, and its model and effort. Symbiote reads them from the agent's
  session. If you change them in the terminal (`/model`, `/effort`), they follow from the agent's
  next answer.

`]` hides or shows the inspector. In a window narrower than 1,280 px it is hidden until you ask for
it.

The commits count from where the workspace started. For a workspace started from another branch,
that means only its own commits, not that branch's. To review it against another branch, pick
that branch in **Since …** beside **Commits**. **Review**, the commit count, the merge check and
the target of an approval follow the pick. To go back, pick the first one, where it started.

### Open it in VS Code, or stop the agent

**‹›** in the toolbar opens the worktree in VS Code. **Stop the Agent** is under **⋯**. Once the
agent has stopped, **Start the Agent** is in the toolbar. **Copy the Prompt**, under **⋯** too,
copies the agent's first prompt.

## Review the branch and tell the agent

**Review** opens on the branch's **Files**: every changed file and its diff. **Graph** (`g`)
shows the same change as a graph. The [review guide](review-and-ci.md) explains both pages and
the findings. To review:

1. On **Files**, read each file's diff. Click a line to comment on it.
2. On **Graph**, click a symbol to see its diff and who uses it. Press `r` to mark it reviewed.
   To comment on a symbol, select it and press `c`.
3. Click **Finish Review…** in the toolbar. Pick **Comment**, **Approve** or **Request changes**,
   then click the button at the foot, named after what you picked.

Symbiote writes your *verdict*, the decision and your comments, to
`symbiote/reviews/<branch>/<your git email>.json`. If you approved, there is nothing to tell the
agent: you merge next. If you requested changes or commented, click **Send to the Agent**.
Symbiote types the verdict and the review file's path into the agent's terminal, and you send it
with Enter. The agent reads your comments from that file.

After the agent adds commits, review the branch again. Only what is new or changed since your last
review is left to look at.

![A review on the Files page: the changed files with their findings and comments on the left, and the diff of rules.ts with a finding and a comment on its lines](../images/review-files.png)

## Merge

After you approve a branch, the same panel has a **Merge into** button, and so has the workspace's
page. The target is the branch the workspace is reviewed against: the one it started from, unless you
picked another in **Since …**. You can pick another here too. Symbiote then:

1. merges the commit you approved, not any later one, in a worktree of its own, so neither your
   checkout nor the agent's worktree is used;
2. runs your project's check on the merge. The check is `merge.checks` in
   [`symbiote/config.json`](../reference/configuration.md), or a command Symbiote finds in the
   project, such as a `test` script in `package.json`;
3. lands the merge if the check passes: it moves the target branch forward to the merge commit.

Merges run one at a time, in the order you asked for them: the *merge queue*. Click one under
**Merging** to see its page:

- **Steps**: who approved it, the merge, the check and the landing. Each command of the check shows
  its time, and the one that runs shows its last lines. Click a command to read all it wrote.
- **Conflicts**, once it conflicted: each part that both branches changed.
- **Log**: everything the merge wrote.

The inspector beside them says where the merge is in the queue, which commits and files it brings,
and what happens if the check fails. To take a merge out while it waits its turn or runs, pick
**Take Out of the Queue** under **⋯**. Symbiote does not push unless you set `merge.push` to `true`.

![A merge being checked: approved, merged into main, and npm test running, with its last lines; beside them its place in the queue and the commits it brings](../images/merge.png)

While its merge is in the queue, a workspace shows only under **Merging**. If the merge fails, the
workspace is back in its own group, because its agent has the fix to make. **Send to the Agent**
opens it. The branch's name on a merge's page links to its workspace.

### Merge commit or fast-forward

The arrow beside **Merge into** opens what you can change: the branch it merges into, and how it
lands. A merge lands **with a merge commit**, the default, or **by fast-forward**. A fast-forward
makes no new commit: the target moves to the commit you approved, once the check has passed on that
commit. It is offered only when the target has no commits the branch lacks. Otherwise the panel says
so.

If the target moves while a fast-forward waits its turn, the merge waits for you. Click **Merge
Commit Instead**, or bring the target into the branch and review it again. `merge.strategy` in
`symbiote/config.json` sets which one is picked first.

### When the check fails, or there is none

If the check fails, nothing lands, and the merge page shows the check's output. **Send to the
Agent** gives the failure to the branch's agent, which says whether its branch caused it. If the
project has no check, the merge waits for you to click **Land**.

If the target branch is checked out in your own checkout, landing updates your files too. If that
would overwrite changes you have not committed, git refuses and nothing changes. The merge then
waits until you click **Land**.

### Conflicts and the merger

If the branch conflicts with the target, Symbiote gives the conflict to the *merger*, an agent
that proposes a resolution for each conflicting part. Nothing lands until you review it. The
merge page shows each resolved part, and says for each line where it came from. It marks in red the
lines where either branch's change was lost, and in the accent colour the lines the merger wrote
itself.

**Approve** lands the resolution. To have the merger try again, write what to change and click
**Request Changes**. If the resolution's check failed, **Check Again** runs the check again without
asking the merger. To give the merger your project's rules, such as "keep both entries of a
changelog", write them in
[`symbiote/merge.md`](../reference/configuration.md#rules-for-the-merger-symbiotemergemd).

## Clean up

When a workspace is merged, it moves to **Done today**. **Clean Up** in its toolbar stops and
removes the agent's sessions, and removes the worktree, the documents and the branch. To remove a
workspace that was not merged, stop its agent and use **Clean Up…** under **⋯**: Symbiote asks first
and keeps the branch. Symbiote does not clean up a workspace while its worktree has changes that are
not committed.

### History

A cleaned-up workspace goes to **History** (`h`). History lists them newest first, by the day they
were cleaned up. Search them by title, branch or brief, or show one kind of work. The line under the
page's title says how many branches were merged this week and how long after its start a workspace
typically was merged.

![History: four finished workspaces, the newest open with its thread, from Symbiote's prompt to the agent's last answer](../images/history.png)

Pick one to read it: its **Thread**, **Brief** and **Changes**, as its page showed them, with
nothing to answer or run. Its commits are still shown after its branch is deleted: Symbiote finds
them from the commit you approved, which the merge keeps. **Open the Change** shows those commits'
files and graph, as comparing two commits in Git does. A workspace's old link (`/?branch=…`) opens
it in History.

A workspace Hive drove shows what it cost, in US dollars at list prices: its writer plus its
reviews. The cost is at the end of its row, and in the line under its title when you pick it. Hover
over it to see each part. A part that is not known is never counted as $0:

| Shown | Means |
|---|---|
| `$47.19` | Every part is known. |
| `≥ $0.75` | A part is not known: the tooltip says which and why. |
| `cost ?` | No part is known. |

The writer's spend comes from Claude Code's transcripts. Claude Code deletes them after 30 days,
so **Clean Up** keeps the spend in the workspace's record. A workspace cleaned up by an older
Symbiote gets it when History first reads it. If its transcripts are gone by then and Hive kept no
count of it, the writer's part is not known. A Codex writer's part is never known: Codex counts no
dollars.

## In Hive mode

With Hive mode on, Symbiote drives each workspace you start from its brief to landed, and answers
for you. **New Workspace** is then **New Goal**. It offers only Claude Code, with no permission
choice and no **Plan first**. It shows the check Hive will run, and says how Hive runs the goal and
within which limits. Its button is **Start Goal**.

The sidebar's groups are **In flight**, **Stopped**, **Landed today** and **Earlier**. The
workspace's **Run** view shows what Hive did, round by round. The [configuration
reference](../reference/configuration.md#hive-mode) describes each step.
