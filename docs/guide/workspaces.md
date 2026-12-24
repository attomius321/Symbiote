# Work with agents in workspaces

This guide covers every step of a workspace: starting one, answering its agent, reviewing its
branch, merging it and cleaning it up. The [README](../../README.md#start-your-first-workspace)
walks one task through these steps; this page says what each choice does. Options and keys are
in the [commands reference](../reference/commands.md), and settings in the
[configuration reference](../reference/configuration.md).

A *workspace* is one task for one agent, Claude Code or Codex. It has a branch and a *worktree*: a
second working folder of the same repository, checked out on that branch. It also has the agent's
session and a record of what you asked. Agents never work in your own checkout, so you can keep
working while they do.

A page's buttons are in its *toolbar*, the strip at its top. The ones you need less often are in the
menu **⋯** there. To open **Settings**, which this guide names often, press `s` or click it in the
sidebar.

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

A spike answers its question in a report, the agent's last message. You read it on the workspace's
page, under **Thread**. A spike commits only what you ask it to keep, so it often has nothing to
merge.

![The New Workspace page: a Feature with its title, goal and Done when, and beside it where it starts from, its agent, model, effort and permissions, and Plan first](../images/start.png)

Every kind also takes these:

- a **Title**, which also names the branch;
- an optional **Done when**: how you will know it works. A line under the field says which commands
  Symbiote will run before it merges. They are the ones you set in **Settings**. If you set none,
  Symbiote runs the first one it finds in the project: the `check` or `test` script of
  `package.json`, a Makefile's `check` or `test`, `scripts/test.sh`, `cargo test`, `go test` or
  `pytest`;
- notes under **Where to look, out of scope, notes**;
- files, such as screenshots, PDFs or samples: click **Attach Files…**, drop them on the page, or
  paste them. An agent takes up to 20 files, of 20 MB each.

Your answers together are the agent's *brief*, the task in words. You can write Markdown. To see
the first field's Markdown drawn, click **Preview** above it. A brief has at most 20,000
characters, and a count appears when yours comes near. Symbiote keeps the form as a draft until you
start, so leaving the page loses nothing.

### The workspace's choices

The groups beside the form say how the agent runs. The last lines, below the **Plan first** switch,
say what will happen with the choices you made.

- **Start from**: the branch to start from, the default branch unless you pick another. Its list
  has a search: type words from a branch's name, in any order, then pick it with ↑, ↓ and Enter.
- **Branch**: the new branch's name, made from the title. You can edit it. The button beside it
  names it after the title again.
- **Agent**, **Model** and **Effort**: which agent works, the model it starts with, and how long
  the model thinks before it answers. The lists come from the agent itself.
- **Permissions** (Claude Code): what Claude Code may do without asking you. Symbiote passes on the
  mode you pick, and never grants the agent more. **Ask** is picked unless you set another mode in
  **Settings**, **Workspace Agents**. A mode you pick here is for this workspace only.
  - **Ask**: Claude Code asks before each edit, and before each command that your Claude Code
    settings do not allow. This is its Manual mode.
  - **Accept edits**: as **Ask**, but it edits files and runs `mkdir`, `touch`, `rm`, `rmdir`, `mv`,
    `cp` and `sed` without asking.
  - **Auto**: Claude Code judges each command itself. It runs the ones it finds low-risk and blocks
    the others, so it rarely asks.
- **Plan first**: the agent writes a plan and waits for your OK before it changes anything. It is
  on by default.

### Suggest settings

To have the model, the effort and **Plan first** picked for you, write the brief and click
**Suggest Settings** in the toolbar. A small model reads the brief: by default Haiku 5.5 for Claude
Code, and GPT-6 Luna for Codex. After 3 to 5 seconds, a new group above the choices proposes the
settings, with one sentence on why.

Your choices change only if you click **Use These Settings**. If you click **Dismiss**, they stay as
they were. A suggestion never changes the agent or its permissions. To choose the model that
suggests, or to change its instructions, open **Settings**, **Suggest Settings**.

### What Start Workspace does

When you click **Start Workspace** in the toolbar, or press Ctrl+Enter, Symbiote:

1. writes the brief from your answers;
2. creates the branch and its worktree next to your checkout, in `../<repo>.worktrees/`;
3. records the workspace in your checkout, in `symbiote/workspaces/<branch>.json`, which git
   ignores;
4. starts the agent in the worktree, in the background, with the brief.

## See what needs you

The sidebar lists your workspaces in groups, by what each one needs from you:

| Group | What is in it |
|---|---|
| **Merging** | Merges Symbiote is making, merges that wait for you, and merges that are done. A finished one stays until you click the bin on its row |
| **Waiting for you** | Agents that wait for your answer: a plan to read, a question, a permission to give |
| **To review** | Finished work: a branch to review, or one you approved and can merge |
| **Not running** | Agents that failed, that you stopped, or that have not started |
| **Working** | Agents at work, with what each one is doing right now, and finished work that Symbiote [checks](review-and-ci.md#start-with-the-code-no-test-holds) before your review |
| **Done today**, **Earlier** | Workspaces whose branch is merged, ready to clean up. Click the group's name to unfold it |

Each workspace is a row of two lines. The first has its sign, its title, and how long it has waited
or worked. The second has its branch and its state in a few words, such as **Plan ready** or
**Editing list.ts**. For a branch to review, the state says what is left for you to look at. After a
[check](review-and-ci.md#start-with-the-code-no-test-holds), it counts the places in the code that
no test holds: **5 to check**, or **Nothing to check**. Otherwise it counts Symbiote's
[findings](review-and-ci.md#findings), the changes it thinks are risky: **1 error, 4 warnings**. An
error stands there in both cases. The sign says whose turn it is:

| Sign | Means |
|---|---|
| A dot in the accent colour, blue unless you chose another | It is your turn: something to answer, to review or to merge |
| A turning wheel | Its agent works, Symbiote checks what it did, or its merge is under way |
| A green check | It is merged |
| A red circle | It failed, it conflicts with the branch it goes into, or its branch is gone |
| A yellow triangle | Its worktree is gone, so its agent cannot start again. Its commits are still on its branch |
| A ring | Its agent is stopped, and nothing waits |

Rest the pointer on a row to read its kind, its agent, model and effort, and its state in full.
[Nucleus](pages.md#nucleus) and [Scribe](pages.md#skills-and-scribe), two agents of
Symbiote's own, are not workspaces. When one of them waits for you, its page's name in the sidebar
gets the dot and the word **Waits**.

The sidebar changes as its workspaces do. A change Symbiote is not told of, such as a worktree
removed in a terminal, shows within a minute. To read the workspaces again now, click the circling
arrow beside **+**. If Symbiote does not answer, a line under **Workspaces** says so.

To hide the sidebar, press `[` or click the button at its top. The same button then stands in the
toolbar.

To go to any workspace, page, issue or command by its name, press Ctrl+K (⌘K on a Mac) and type.
When you are typing in one of Symbiote's terminals, press Ctrl+Shift+K. Before you type anything,
the list starts with what waits for you, so Enter opens the first.

### While you are in another window

The window's title counts what waits for you: each workspace once, merges, Nucleus, Scribe, and
requests an agent makes through
[Symbiote's tools](../reference/commands.md#symbiotes-tools-for-your-own-agent). If you use
Symbiote's own window and not a browser tab, its taskbar icon also gets a dot while anything waits.
When something new waits, the taskbar button blinks until you come back, on desktops that support
it, such as KDE and XFCE. On WSL the taskbar shows the dot but cannot blink.

## Work with the agent

Click a workspace to open it. Its page has the toolbar, the view you picked, and the *inspector*, a
pane at the right that says where the work is.

The middle of the toolbar says what goes on: what the agent waits for, or what it does and for how
long. Click it to read the agent's own words, and which keys to press in the terminal to answer.
Beside it are the views:

- **Terminal**: the agent's own terminal, as the agent draws it. Answer questions and permission
  prompts here, as you would in your own terminal. Leaving the view does not stop the agent. To give
  the agent an image, paste it (Ctrl+V), or use **Insert Image…** under **⋯**.
- **Thread**: the conversation, and the agent's work between its messages.
- **Brief**: what the agent was asked, with the files you gave it.

![A workspace whose agent asks for a permission: the toolbar says which, the agent's terminal under it, and the inspector with the steps, the files not committed yet and the brief](../images/workspace.png)

To open a shell in the workspace's worktree, for tests, a dev server or git, pick **New Terminal**
under **⋯**. The terminals then have tabs: the agent's by its name, each shell's by the program
running in it. To see the agent and a shell side by side, click **Split**, the button with two
halves in the toolbar. It opens a shell if there is none. To see only the terminal, without the
sidebar and the inspector, pick **Focus** under **⋯**. The
[keys](../reference/commands.md#keys) say more.

### Read the plan and the thread

The **Thread** view shows the conversation, each message drawn as Markdown: the agent's plans,
reports and questions, and what you, Symbiote or one of its agents wrote. Only the first message,
the prompt Symbiote wrote from your brief, is folded to one line. Click it to read it.

When a plan waits for your OK, the middle of the toolbar says **Plan ready**. Click **Thread**: the
view opens at the plan's top. To accept the plan, click **Approve Plan** under it. Symbiote types
the OK into the agent's terminal and sends it. To ask for something else, write it in the field
beside the button and click **Send**.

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

- **Progress**: the steps the workspace goes through. With **Plan first** they are **Plan**, **Your
  OK**, **Build**, **Review** and **Merge**. Without it, they start at **Build**.
- **Not committed**, **Commits** and **Files**: what the agent changed. Click a file to open its
  diff in VS Code.
- **Brief**: the first lines of what you asked.
- **Agent**: which agent runs, and its model and effort. If you change them in the terminal
  (`/model`, `/effort`), the inspector shows it after the agent's next answer.

To hide the inspector or show it again, press `]` or click the last button in the toolbar. In a
window narrower than 1,280 px it is hidden until you ask for it.

**Commits** lists the commits made since the workspace started, not those of the branch it started
from. That branch is also the one you review against and merge into. To change it for all three,
pick another one in the menu **Since …** beside **Commits**. To go back, pick the first branch of
that menu. To change only where one merge goes, use **Into** when you [merge](#merge).

### Open it in VS Code, or stop the agent

**‹›** in the toolbar opens the worktree in VS Code. **Stop the Agent** is under **⋯**. Once the
agent has stopped, **Start the Agent** is in the toolbar. **Copy the Prompt**, under **⋯** too,
copies the agent's first prompt.

## Review the branch and tell the agent

When the agent has finished, Symbiote checks its work, if the project uses Vitest. It breaks the new
code on purpose, runs the tests, and has the agent add the tests that are missing. The workspace
says **Checking** meanwhile, and waits for you after that. The review guide says [how it works and
what it needs](review-and-ci.md#start-with-the-code-no-test-holds).

Once the branch has commits, the workspace's toolbar has the button **Review**. It opens the
branch's change on three pages. **To Check** has the places in the new code that no test holds.
**Files** has every changed file and its diff. **Graph** shows the change as a graph of its
*symbols*: its functions, classes, methods and types. It also draws the unchanged code around them.
The [review guide](review-and-ci.md) explains the pages and the findings. To review:

1. On **To Check**, answer each place: `y` if the code is right, `t` to ask the agent for a test,
   `c` to comment. A project without Vitest does not have this page.
2. Press `2` for **Files**, and read each file's diff. Click a line to comment on it.
3. Press `3` for the **Graph**. Click a symbol to see its diff and who uses it. Press `r` to mark it
   reviewed, or `c` to comment on it. The marks are for you: you can finish without them.
4. Click **Finish Review…** in the toolbar. A panel opens. Pick **Comment**, **Approve** or
   **Request changes**, then click the button at the panel's foot, which has the same name.
5. If you approved, [merge the branch](#merge) next. If you commented or requested changes, click
   **Send to the Agent** in the same panel. Symbiote opens the workspace and types your decision
   into the agent's terminal. Press Enter to send it.

Symbiote keeps your decision and your comments in `symbiote/reviews/<branch>/<your git email>.json`,
in your checkout, which git ignores. The message to the agent names this file, and the agent reads
your comments there.

After the agent adds commits, review the branch again. Only what is new or changed since your last
review is left to look at.

![A review on the Files page: the changed files with their findings and comments on the left, and the diff of rules.ts with a finding and a comment on its lines](../images/review-files.png)

## Merge

After you approve a branch, the panel has the button **Merge into main**, and so has the workspace's
toolbar. If the workspace started from another branch, the button names that one. To send this one
merge somewhere else, click the arrow beside the button and pick a branch under **Into**. Symbiote
then:

1. merges the commit you approved, not any later one, in a worktree of its own;
2. runs your project's *check* on the result. These are the commands you set in **Settings**,
   **Checks** (`merge.checks` in [`symbiote/config.json`](../reference/configuration.md)), or one
   Symbiote finds in the project, such as a `test` script in `package.json`;
3. if the check passes, *lands* the merge: it moves `main` forward to the merge commit. If you have
   `main` checked out, the files in your checkout are updated too.

Symbiote does not push what you merge, unless you set `merge.push` to `true` in
`symbiote/config.json`.

Merges run one at a time, in the order you asked for them: the *merge queue*. Click one under
**Merging** to see its page:

- **Steps**: who approved it, the merge, the check and the landing. Each command of the check shows
  its time, and the one that runs shows its last lines. Click a command to read all it wrote.
- **Conflicts**, once it conflicted: each part that both branches changed.
- **Log**: everything the merge wrote.

The inspector beside them says where the merge is in the queue, which commits and files it brings,
and what happens if the check fails. To take a merge out while it waits its turn or runs, pick
**Take Out of the Queue** under **⋯**.

![A merge being checked: approved, merged into main, and npm test running, with its last lines; beside them its place in the queue and the commits it brings](../images/merge.png)

While its merge waits its turn, runs or waits for you, a workspace shows only under **Merging**. The
branch's name on the merge's page links to the workspace. If the check fails, the workspace is back
in its own group too. Once the merge lands, it stands under **Done today**, and the merge's row
stays until you click its bin.

A merge that stops and waits for you holds the later merges into the same branch, because it could
still land and move that branch. The page of a merge that is held says which one holds it, and why.
To let the others go on, finish that merge or remove it. Merges into other branches are not held.

### Merge commit or fast-forward

To choose how the merge lands, click the arrow beside **Merge into main** and pick one under
**Lands**: **With a merge commit**, the default, or **By fast-forward**. Then click **Merge into
main**. A fast-forward makes no new commit: `main` moves to the commit you approved, once the check
has passed on it. That works only if the branch already has every commit of `main`. If it does not,
the menu says so.

If `main` moves while a fast-forward waits its turn, the merge waits for you. Click **Merge Commit
Instead**, or bring `main` into the branch and review it again. `merge.strategy` in
`symbiote/config.json` sets which of the two is picked at first.

### When a merge does not land

Click the merge under **Merging** to open its page, which says what happened:

- **The check failed.** `main` stays as it was, and the page shows the check's output. Click
  **Send to the Agent**. Symbiote opens the workspace and sends the failure to its agent, with no
  Enter from you. The agent says whether its branch caused it. Once it has committed a fix, review
  the new commits, approve and merge again. If the branch is not the cause, for example because a
  test fails now and then, pick **Try Again** under **⋯** on the merge's page.
- **The project has no check.** The merge waits for you: click **Land**.
- **Your checkout is in the way.** If landing would overwrite changes you have not committed, git
  refuses and nothing changes. Changes in other files are no obstacle, and they stay. Commit or
  stash your changes, then click **Land**. If you committed them on `main`, `main` has moved, so
  Symbiote merges and checks again before it lands.
- **The branch conflicts with `main`.** The merger takes over, as the next part says.

### Conflicts and the merger

If both branches changed the same lines, Symbiote gives the conflict to the *merger*, an agent that
proposes a resolution for each conflicting part. Nothing lands until you review it. The merge's page
shows each resolved part, and says for each line where it came from. It marks in red the lines where
either branch's change was lost, and in the accent colour the lines the merger wrote itself.

Symbiote runs the check on the resolution before you see it, and the page says how it went.
**Approve** lands the resolution, even if the check failed. To have the merger try again, write what
to change and click **Request Changes**. To run only the check again, click **Check Again**. To give
the merger your project's rules, such as "keep both entries of a changelog", write them in
[`symbiote/merge.md`](../reference/configuration.md#rules-for-the-merger-symbiotemergemd).

## Clean up

When a workspace's branch is merged, the workspace moves to **Done today**. To remove it, click
**Clean Up** in its toolbar. This stops the agent, takes its sessions off Claude Code's list, and
deletes the worktree and the branch. It also deletes the copies Symbiote made of the files you
attached. Your own files stay where they are.

To remove a workspace that was not merged, stop its agent and pick **Clean Up…** under **⋯**.
Symbiote asks first, and keeps the branch. If the agent made commits after the merged one, the
workspace counts as not merged. A workspace with changes that are not committed cannot be cleaned
up: commit or discard them first.

### History

A cleaned-up workspace goes to **History** (`h`). History lists them newest first, by the day they
were cleaned up. Search them by title, branch or brief, or show one kind of work. The line under the
page's title says how many branches were merged this week, and how long a workspace usually takes
from its start to its merge.

![History: four finished workspaces, the newest open with its thread, from Symbiote's prompt to the agent's last answer](../images/history.png)

Pick one to read it: its **Thread**, **Brief** and **Changes**, as its page showed them, with
nothing to answer or run. Its commits are still there: a merge contains them, and a branch that was
not merged is kept. **Open the Change** shows them as files and as a graph. A workspace's old link
(`/?branch=…`) opens it in History.

## In Hive mode

*Hive* does your part of the work: it answers the agents, has their work reviewed by a second agent,
lands it and pushes it. Turn it on in **Settings**, **Hive Mode**. Your project needs a check first,
and your open workspaces must be merged or cleaned up. From then on, you write a brief, and Symbiote
takes that workspace to merged code. This is what changes:

- **New Workspace** is called **New Goal**. It offers only Claude Code, with no choice of
  permissions and no **Plan first**. It shows the check Hive will run, and says how Hive runs the
  goal and within which limits. Its button is **Start Goal**.
- The sidebar's groups are **In flight**, **Stopped**, **Landed today** and **Earlier**.
- A workspace's steps are **Write**, **Check**, **Review** and **Land**. Its **Run** view shows what
  Hive did in each *round*: one pass of writing, checking and reviewing. The inspector says what the
  run has spent.
- When Hive stops a workspace, for example after 3 rounds, the **Run** view says why. To have it go
  on, type a message to the agent in its **Terminal** and send it. Its rounds then count from 1
  again. If the workspace had spent its budget, raise the budget in **Settings** first.

The [configuration reference](../reference/configuration.md#hive-mode) describes each step.

### What a workspace cost

In **History**, a workspace Hive drove shows what it cost, in US dollars at list prices: the work of
its agent plus the reviews. The cost is at the end of its row, and in the line under its title when
you pick it. Hover over it to see each part. A part that is not known is never counted as $0:

| Shown | Means |
|---|---|
| `$47.19` | Every part is known. |
| `≥ $0.75` | A part is not known: the tooltip says which and why. |
| `cost ?` | No part is known. |

Symbiote counts the agent's part from its session files, which Claude Code keeps for 30 days, also
after a clean-up. It saves the count when you clean up. For a workspace that an older Symbiote
cleaned up, it counts when History first shows it. If Claude Code has deleted the files by then,
that part is not known.
