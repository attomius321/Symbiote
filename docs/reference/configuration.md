# Configuration

This page lists every setting Symbiote reads: the project's settings file, the text Symbiote
gives its agents, the files it skips, and its environment variables. All of them are optional.
To install Symbiote, see the [README](../../README.md). It also explains the terms this page
uses: workspace, merger, verdict, Nucleus, Scribe and the others.

## The settings file, `symbiote/config.json`

A project's settings are in `symbiote/config.json`, at the root of the repository. Symbiote reads
the file in the checkout where `symbiote view` runs. Commit it to share the settings with everyone
who runs Symbiote there. **Settings** in the app writes most of these keys, and leaves the rest of
the file as it is. While [Hive](#hive-mode) is on, Alpha Ceph can change every key of the file too
(see [Alpha Ceph as orchestrator](#alpha-ceph-as-orchestrator)).

```jsonc
{
  "plugins": ["angular"],
  "workspaces": { "branchPrefixes": { "fix": "bugfix/" }, "worktrees": "../{repo}.worktrees" },
  "agent": { "kind": "claude", "permissionMode": "default", "model": "opus" },
  "merge": { "checks": ["pnpm install --frozen-lockfile", "pnpm check"], "push": false }
}
```

| Key | Default | What it does |
|---|---|---|
| `plugins` | none | Framework plugins every analysis uses, by name or path. |
| `workspaces.branchPrefixes` | `feature/`, `fix/`, `refactor/`, `chore/`, `spike/` | The start of a new workspace's branch name, for each kind of work. Give only the kinds you change. |
| `workspaces.worktrees` | `../{repo}.worktrees` | Where workspaces' worktrees go, relative to the checkout. `{repo}` is the checkout's folder name. |
| `agent.kind` | `claude` | The agent offered first, if it is installed: `claude` or `codex`. |
| `agent.permissionMode` | `default` | Claude Code's permission mode for every workspace you start, unless the start picks its own: `default` (**Ask**), `acceptEdits` or `auto`. It is the first choice on the **New Workspace** page, and the mode of Nucleus's `start_workspace` when it names none. A start's own choice holds for that start only. An agent started again keeps the mode it started in, and while [Hive](#hive-mode) is on every start runs in `auto`. Set it in Settings' **Workspace Agents** page. Symbiote always passes it to Claude Code; `default` goes as `manual`, Claude Code's mode that asks, on versions that list that name. |
| `agent.model` | Claude Code's own | The model Claude Code starts on. Codex uses its own configuration's model. |
| `nucleus.model`, `scribe.model` | `agent.model`, else the agent's own | The model each Nucleus or Scribe conversation starts on, if the agent offers it. |
| `nucleus.effort`, `scribe.effort` | the agent's own | The effort level each Nucleus or Scribe conversation starts at, if the agent offers it. |
| `nucleus.web` | `true` | Whether Nucleus searches the web, reads web pages, and runs `curl`, `gh`'s reads and `git ls-remote`. With `false`, its next conversation has none of them; a running one keeps what it started with. Alpha Ceph [without limits](#without-limits) has Claude Code's web tools whatever this says. See [What Symbiote writes and sends](../../README.md#what-symbiote-writes-and-sends). |
| `advisor.claude.model`, `advisor.codex.model` | `haiku` for Claude Code, `gpt-6-luna` for Codex | The model that suggests a workspace's settings when you press **Suggest Settings** with that agent picked, if the agent offers it. |
| `advisor.claude.effort`, `advisor.codex.effort` | `low` | The effort level that model runs at, if it takes that level. |
| `merge.checks` | a command Symbiote finds | The check a merge runs before it lands, and [Hive](#hive-mode) on every commit: one command, or a list run in order. Put an install first if the check needs dependencies. Set it in Settings' **Checks** page. |
| `merge.push` | `false` | If `true`, Symbiote pushes the target branch after a merge lands: to its upstream, else to `origin`. A merge [Hive](#hive-mode) lands is pushed whatever this says. |
| `merge.strategy` | `merge` | How a merge lands unless you pick otherwise: `merge` (a merge commit) or `fast-forward` (the target moves to the approved commit, no new commit, when the target has no commits the branch lacks). |
| `merge.agent` | `agent.kind`, else Claude Code, else Codex | The agent that resolves conflicts: `claude` or `codex`. |
| `merge.model` | `sonnet` for Claude Code, else the agent's own | The model the merger runs on. |
| `merge.effort` | the agent's own | The effort level the merger runs at, if its model takes one. |
| `review.check` | `true` | Whether Symbiote [checks what an agent changed](../guide/review-and-ci.md#start-with-the-code-no-test-holds) by itself, once the agent has finished. With `false`, a review still offers **Check This Change**. Set it in Settings' **Checks** page, under **Before your review**. |
| `review.agentFirst` | `true` | Whether the workspace's agent gets the places that no test holds before you do, once for each place. With `false`, all of them come to you. Set it on the same page. |
| `review.skip` | none | A list of patterns, as in [`.symbioteignore`](#files-symbiote-skips-symbioteignore), of code that the check leaves out, such as `["spikes/**"]`. Use it for code that nobody writes tests for. |
| `merged.commands` | none | The commands that mark merged work in the project's docs, one or a list run in order, for the MCP tool `mark_merged`. Symbiote runs them at the default branch's tip in a worktree of its cache, makes what they change one commit, moves the branch to it as a merge lands, and pushes it as `merge.push` says. Without them the tool is not offered. This repository's: `node scripts/plan/mark-merged.mjs --write`, then `consolidate.mjs --write`. |
| `merged.message` | `Docs: merged` | That commit's subject. Its body is what the commands printed. |
| `hive.lands` | `queue` | How [Hive](#hive-mode) lands a workspace: `queue`, through the merge queue into the branch it started from; or `request`, through a pull request (GitHub) or merge request (GitLab) that you merge. See [Landing through a pull or merge request](#landing-through-a-pull-or-merge-request). Set it in Settings' **Hive Mode** page. |
| `hive.usage.pauseAt` | `90` | A whole percent from 1 to 100: while any window of your Claude subscription is at it or above, [Hive](#hive-mode) starts no agent until that window resets. `false`: Hive does not pause by usage. See [Pacing: usage and budget](#pacing-usage-and-budget). Set it in Settings' **Hive Mode** page. |
| `hive.budget` | none | Dollars a workspace Hive drives may spend, by Claude Code's own count: its agent's sessions and its running reviews. Reached, Hive stops the workspace. See [Pacing: usage and budget](#pacing-usage-and-budget). |
| `hive.rounds` | `5` | How many rounds a workspace gets before [Hive](#hive-mode) stops it, 1 to 20. A failed check, or a review that found a defect, takes one. A change holds from the next round, for workspaces under way too. Set it in Settings' **Hive Mode** page, row **Rounds per workspace**. |
| `hive.restarts` | `1` | While you keep limits on Alpha Ceph: how many times it may start a workspace's agent again without your **Confirm** for each kind of stop, 0 to 20. See [With limits](#with-limits). Set it in Settings' **Hive Mode** page, row **Restarts without you**, which shows while **No limits** is off. |
| `hive.reviewer.model` | `opus` | The model [Hive's running reviewer](#the-running-reviewer) is asked on. Set it in Settings' **Hive Mode** page, under **Running reviewer**. |
| `hive.reviewer.effort` | `high` | The effort level the running reviewer is asked at, if its model takes it. |
| `hive.reviewer.reach` | `confined` | What the running reviewer's commands and tests reach on this machine: `confined`, no network, no server and no Docker; or `check`, all that `merge.checks` reaches. See [What the reviewer reaches](#what-the-reviewer-reaches). Set it in Settings' **Hive Mode** page, row **What it reaches**. |
| `hive.issues.watch` | off | The [label watch](#watching-a-label): `{ "on": true, "label": "symbiote", "every": 60 }`. While Hive is on, Hive reads `origin`'s open issues with the label every `every` seconds (30 to 3,600) and lets in an issue whose label someone with write access set. `label` has 1 to 50 characters, no comma, and is none of `hive.issues.labels`. Set it in Settings' **Hive Mode** page, rows **Label watch**, **Watched label** and **Read every**. |
| `hive.issues.atOnce` | `1` | How many workspaces from issues may be open at once, 1 to 5, before [the queue](#the-issue-queue) starts another: Hive's starts and yours, a stopped one too. Set it in Settings' **Hive Mode** page, row **Issues at once**. |
| `hive.issues.startBelowBar` | `false` | `true`: [the queue](#the-issue-queue) starts every take with no click before the classifier meets [the precision bar](#the-precision-bar) in this repository. Set it in Settings' **Hive Mode** page, row **Start below the bar**, which says what it accepts. |
| `hive.issues.about` | none | What the project is and what Hive may take on, in your words, at most 4,000 characters. The classifier reads it on each issue; without it, classifying is refused. See [Classifying an issue](#classifying-an-issue). Set it in Settings' **Hive Mode** page, under **Issues**: it refuses to save a longer text. |
| `hive.classifier.model` | `opus` | The model [the classifier](#classifying-an-issue) runs on, if Claude Code lists it. Set it in Settings' **Hive Mode** page, under **Issues**. |
| `hive.classifier.effort` | `high` | The effort level the classifier runs at, if its model takes it. |
| `hive.issues.lands` | `request` | How a workspace [started from an issue](#starting-work-from-an-issue) lands, whatever `hive.lands` says: `request`, through a pull or merge request that you merge; or `queue`, through the merge queue. Set it in Settings' **Hive Mode** page, row **Work from an issue**. |
| `hive.issues.answer` | `true` | Whether Hive [answers the issue](#answering-the-issue) it works from on GitHub or GitLab: a comment and a label at each step, closed once landed. `false` writes nothing to issues; requests still say `Closes #n`. Set it in Settings' **Hive Mode** page, row **Answers on the issue**. |
| `hive.issues.labels` | the four below | The labels' names, by role: `working`, `question`, `declined`, `stopped` (`symbiote: working`…). A name has 1 to 50 characters and no comma; any other keeps its default. |
| `hive.sandbox.allowedDomains` | none | Hosts an issue's writer may reach beyond its ecosystems' registries: a private registry, a git dependency's host, a toolchain's downloads. A host, `*.` before one, or a host and a port. See [The writer's reach](#the-writers-reach). Set it in Settings' **Hive Mode** page, row **The writer's network**. |
| `prompts` | Symbiote's text | The text Symbiote gives its agents. See [Prompts](#prompts). |

To pick a model or an effort level from the agent's own list, use **Settings** rather than
editing the file.

If there is no `merge.checks`, Symbiote looks for a check in the target branch's files. It tries
these in order:

- a `check` or `test` script in `package.json`, run after the package manager's install;
- a `check` or `test` target in a Makefile;
- `scripts/test.sh`, `cargo test`, `go test ./...` or `pytest`.

The **New Workspace** page and Settings' **Checks** page name the check it found.

## Rules for the merger, `symbiote/merge.md`

If `symbiote/merge.md` exists, Symbiote adds it to the merger's prompt for every conflict. Write
your project's rules for resolving conflicts there, such as "keep both entries of a changelog".
Commit it to share it.

A file that every branch only adds lines to the end of, such as a changelog, need not reach the
merger at all. One line in the repository's `.gitattributes`, `CHANGELOG.md merge=union`, makes
git keep both sides' new lines, the target's first. Use it only where the order of the added
lines does not matter.

## Prompts

**Settings** (`s`) shows every text Symbiote gives its agents, grouped by agent. You can change
each one, insert its placeholders with a click, and reset it to Symbiote's text. Symbiote saves
your changes under `prompts` in `symbiote/config.json`, and keeps only the prompts you changed. A
change applies to the next agent that starts.

A prompt is a string, or a list of lines. Symbiote fills in each `{name}` that the prompt allows,
and leaves any other brace as text:

```json
{
  "prompts": {
    "start": {
      "spike": [
        "You are starting a new spike on the branch {branch}, started from {start}.",
        "",
        "{brief}",
        "",
        "Commit what you try under spikes/, and push the branch."
      ]
    }
  }
}
```

| Key | What it is | Placeholders |
|---|---|---|
| `start.feature`, `start.fix`, `start.refactor`, `start.chore`, `start.spike` | A workspace agent's first prompt, for that kind of work | `{brief}` (required), `{branch}`, `{worktree}`, `{start}`, `{plan}`, `{documents}`, `{into}`, `{record}`, `{reviews}`, `{agents}`, `{symbiote}`, `{hive}` |
| `plan.first`, `plan.direct` | What `{plan}` becomes, with **Plan first** on and off | none |
| `documents` | What `{documents}` becomes when you gave files with the brief | `{folder}` (required), `{files}` |
| `advisor` | The instructions for the model behind **Suggest Settings**: how it sizes a brief, and which of the agent's models is small, mid or large. Edit the guide here when your agent lists new models | `{models}` (required), `{agent}` |
| `verdict.approve`, `verdict.push`, `verdict.address`, `verdict.where` | The lines of a verdict sent to a branch's agent | `{branch}`, `{at}`, `{into}`, `{reviewer}`, `{what}`, `{review}`, `{agents}` |
| `reviews` | The text of `symbiote/AGENTS.md`, which tells agents how to act on a review | none |
| `check.tests` | What an agent is told of the places where Symbiote broke its code and no test failed. It goes to the agent by itself before you look, and in your review for each place where you ask for a test. A line `<path>:<line>: <why>` in the agent's last message shows at that place | `{places}` (required), `{branch}`, `{at}` |
| `merger` | The merger's instructions | none |
| `merge.failed` | What **Send to the Agent** types into the branch's workspace when a merge's check failed: the command, its last lines, and what the agent is asked | `{output}` (required), `{command}`, `{branch}`, `{at}`, `{into}` |
| `nucleus` | Nucleus's instructions, its system prompt. While Hive is on, a text without `{name}` gets a line at its end that tells Nucleus its name. Alpha Ceph [without limits](#without-limits) is not given Symbiote's own paragraphs that hold Nucleus to reading and to your **Confirm**; it is given what you wrote yourself | `{name}`: Nucleus, or Alpha Ceph while [Hive](#hive-mode) is on |
| `scribe` | Scribe's instructions, its system prompt. A `{request}` left from an older text is filled with nothing | `{skills}`, `{checkout}`, `{library}` |
| `library` | What `{library}` becomes in Scribe's prompt when a [skill library](#the-skill-library) is set. Without a library, the line that holds `{library}` is left out | `{folder}` (required), `{skills}` |
| `hive.classify` | [The classifier's](#classifying-an-issue) instructions, its system prompt: how it takes, asks or refuses an issue and writes the brief. The project's card and the issue are its message; the answer's shape and Symbiote's rules around it are Symbiote's | none |
| `hive.start` | What `{hive}` becomes in the first prompt of a workspace [Hive](#hive-mode) drives. Without Hive, the line that holds `{hive}` is left out; a start prompt without `{hive}` gets it at its end | `{check}`, `{rounds}` |
| `hive.issue` | Added after `hive.start` for a workspace [started from an issue](#starting-work-from-an-issue): where the brief came from, that the issue is anyone's text, what the sandbox reaches, and what never goes into code or messages | `{number}`, `{url}` |
| `hive.again` | Added at the end of the start prompt when a Hive workspace's agent is started again: what its branch holds, why Hive stopped it, and what the agent before it was asked and had not done. The line that holds `{why}` or `{open}` is left out when there is nothing to say | `{work}`, `{why}`, `{open}` |
| `hive.check` | What Hive sends the agent when the check fails | `{output}` (required), `{command}`, `{failed}`, `{branch}`, `{at}`, `{round}`, `{rounds}` |
| `hive.review` | What Hive sends the agent when the [running reviewer](#the-running-reviewer) reported defects: each defect, whether Symbiote's rerun proved it, its test's command and files, and the last lines of that rerun | `{findings}` (required), `{count}`, `{branch}`, `{at}`, `{round}`, `{rounds}`, `{folder}` |
| `hive.commit` | What Hive sends the agent when it ended a turn with files not committed, or no commit | `{what}`, `{branch}` |
| `hive.resume` | What Hive sends an agent it stopped, once Hive is on again | none |
| `hive.land` | What Hive sends the agent when a landing failed: a conflict with the branch it lands in, the check failing on the merge, or that branch moved past a fast-forward | `{why}` (required), `{branch}`, `{at}`, `{into}`, `{merge}`, `{merges}` |
| `hive.plan` | Hive's OK to a plan the agent wrote first, in place of yours | none |
| `hive.decide` | What Hive sends an agent that asks you a question or for a permission: no one answers in Hive mode, so it decides | none |
| `hive.reviewer` | The running reviewer's instructions, its system prompt. Symbiote adds the answer it reads after them, and to the message with the change [what the reviewer reaches](#what-the-reviewer-reaches): you cannot change these. In Settings it is the **Reviewer** page; its model and effort are on the **Hive Mode** page | none |
| `hive.nucleus` | What Alpha Ceph is told of Hive: added at the end of its instructions while Hive is on, for each conversation that starts as Alpha Ceph | `{rounds}`, `{restarts}` (as "1 restart"), `{acts}`, `{queue}` |
| `hive.free` | What `{acts}` in `hive.nucleus` becomes [without limits](#without-limits): that Alpha Ceph stands in for you, what is an emergency, and what it does not do unless you ask. A `hive.nucleus` of your own without `{acts}` gets it at its end | none |
| `hive.limits` | What `{acts}` in `hive.nucleus` becomes [with limits](#with-limits): when Alpha Ceph uses the actions you turned on, and when it leaves one to you. A `hive.nucleus` of your own without `{acts}` is left as you wrote it | `{restarts}` |
| `hive.queue` | What `{queue}` in `hive.nucleus` becomes while the [label watch](#watching-a-label) is on: that the issue queue starts workspaces itself, that they are Hive's, and that a queued issue is the queue's to start. With the watch off, the line holding `{queue}` goes. A `hive.nucleus` of your own without `{queue}` gets it at its end | `{label}`, `{atOnce}` (as "1 workspace") |

Settings lists Hive's prompts, in a group of their own, only while Hive is on. Settings lists what
each placeholder stands for. Symbiote ignores a prompt it cannot use, uses its
own text instead, and marks the prompt "not used" in Settings. A prompt cannot be used in three
cases:

- It is neither text nor a list of lines.
- It lacks a required placeholder.
- It is too long. The limits are 8,000 characters for a start prompt, for Nucleus's and Scribe's and
  for `check.tests`, `hive.nucleus`, `hive.free`, `hive.limits` and `hive.queue`; 1,000 for
  `plan.*`, `documents`, `verdict.*` and the other `hive.*`; and 20,000 for `reviews`, `merger`,
  `hive.reviewer` and `hive.classify`.

Prompts cannot widen what Symbiote's helpers may do. Whatever its prompt says, Nucleus cannot edit
files or run any command that writes or runs another program, and its starts, verdicts, merges and
clean-ups still wait for your **Confirm**. Scribe writes only in `.claude/skills/` and the skill
library, and runs only git's read commands. The exception is Alpha Ceph
[without limits](#without-limits): Symbiote holds it to nothing, so its prompts alone say when it
does what.

What Nucleus reads is fixed the same way, and so is what Alpha Ceph reads while you keep limits on
it. On this machine, Nucleus reads the checkout and the worktree of each open workspace, and nothing
else. A workspace is open until it is cleaned up. Besides reading and searching files, Nucleus runs
read commands there: `cat`, `head`, `tail`, `wc`, `ls`, `stat`, `du`, `file`, `nl`, `cut`, `tr`,
`uniq`, `sort`, `grep`, `rg`, `find`, `sed` (to print, delete or substitute), `jq`, `date`, `echo`
and git's read commands, joined by `&&`, `||`, `;` and pipes, with `cd` into those folders. Symbiote
checks every file a command names, and every match of a `*`, by its real path; it refuses an option
that writes, runs a program or follows a link (`sed -i`, `sort -o`, `find -exec`, `grep -R`), and
`$(…)`, `>`, `awk` and `xargs`. In a worktree, Nucleus sees uncommitted work with `git
--no-optional-locks status` and `git diff-index -p HEAD`. It cannot run `git diff` there, because
`git diff` rewrites the worktree's index while the workspace's agent uses it.

With `nucleus.web` on (the default), Nucleus on Claude Code also reads the web from the shell:
`curl` with GET or HEAD on `http://` and `https://` (localhost too), `gh`'s reads with your `gh`
login (`gh pr view`, `list`, `diff` and `checks`, `gh issue`, `gh run view` and `list`,
`gh release`, `gh repo view`, `gh search`, `gh api` with GET), and `git ls-remote`. Nothing that
sends data or changes anything: no `curl -d` or `-o`, no `gh pr merge`, no `gh api -X POST`.
Codex's Nucleus runs in Codex's read-only sandbox, which has no network.

With Claude Code, a workspace started during a conversation is readable at once. With Codex, it
is readable from the next conversation: Codex fixes the folders a conversation reads when it
starts it. Symbiote gives Codex those folders again with every message and before Nucleus's
terminal opens, and refuses to go on if Codex does not answer that the conversation is read-only.
Continue Nucleus's Codex conversation from Symbiote only: resumed elsewhere, for example with
`codex resume` in a folder Codex trusts, Codex drops those folders and the conversation can
write.

## The skill library

The skill library is one folder of skills kept outside the repository: each skill is a folder
with its `SKILL.md`, as in `.claude/skills/`. It can be a plain folder, or a folder in a git
repository, such as the `skills/` folder of a repository you share. Set it in **Settings**, under
**This machine**, **Skill Library**. Every repository you open on this machine shows the same
library on its Skills page, and Scribe can write there too.

Symbiote keeps this setting in its own settings folder, not in the project: `library.json` in
`~/.config/symbiote` on Linux (`$XDG_CONFIG_HOME/symbiote` when set), `~/Library/Application
Support/symbiote` on macOS and `%APPDATA%\symbiote` on Windows.

```json
{ "folder": "/home/you/projects/skillbar/skills", "commits": "push" }
```

| Key | What it does |
|---|---|
| `folder` | The library's folder, a full path. With **Clone a repository**, Symbiote clones the repository into the folder you give, and the library is its `skills/` folder when it has one. |
| `commits` | Who commits the library's changes: `none` (the default) leaves git to you; `commit` lets the Skills page commit them, with your message; `push` commits, then pushes, and lets the page pull, fast-forward only. |

A commit takes only the library's folder: anything else you staged in that repository stays
staged. A push goes to the branch's upstream, else to `origin`. Symbiote never forces a push,
switches a branch or rebases. A clone, a push or a pull never waits for a password: it fails
after two minutes, or at once if git would ask for one.

No agent reads the library from its folder: it is where you keep and write skills.

## Hive mode

In Hive mode, Symbiote drives the workspaces you start from their brief to landed, with no step
that waits for you: their agent works the brief, Symbiote runs the project's check after each of
its turns, a reviewer runs the change and proves defects with failing tests, Symbiote sends the
agent what fails, then Hive lands the workspace in the branch it started from and pushes it. Its
switch is in **Settings**, under **This repository**, **Hive Mode**, and turning it on asks first.

**When to use it.** Start a project in normal mode. Turn Hive on once the repository has a check
(`merge.checks`) and tests you trust: what passes them lands on your branch and is pushed without
you. The choice stays yours, per repository.

**Turning it on** asks first. The question says what Hive will do, then what it checks before it
starts: a check is set (`merge.checks`, or one Symbiote finds in the repository), no workspace
started in normal mode is open, the limits (the usage pause, the budget, the rounds), and that its
agents get full access to this machine. **Turn On Hive** stays off while no check is set or a
workspace in normal mode is open, and the question names those workspaces: land or clean them up
first. **Turning it off** asks first while Hive works
on a workspace (writes, checks, reviews or lands), and says what happens to each. With nothing in
flight it turns off at once.

While Hive is on, the app keeps the background, the theme and the accent colour you chose. The word
**Hive** beside the project's name says that it is on. States have the same colours in both modes:
green for passed or landed, red for failed or stopped. Work in progress has a grey wheel.

![Settings' Hive Mode page: how Hive lands (the merge queue or a pull request), its limits (the usage at which it pauses, a budget and the rounds), the running reviewer's model and what it reaches, and Alpha Ceph's No limits](../images/hive-settings.png)

While Hive is on, Nucleus is called **Alpha Ceph**, on every page and in its own words. Alpha Ceph
stands in for you: it can do on this machine what you can, and nothing it does waits for your
**Confirm**, unless you keep limits on it. See
[Alpha Ceph as orchestrator](#alpha-ceph-as-orchestrator). Its instructions end with what Hive does
with the workspaces it starts and what it may do by itself (`hive.nucleus`). While the label watch
is on, they also say that the issue queue starts workspaces itself (`hive.queue`). Its records and
files keep the name `nucleus`. Turning Hive on or off ends the conversation and starts the next
under the new name. Hive does not turn on or off while Nucleus (Alpha Ceph) is answering, waits on a
dialog in its terminal, or waits for your **Confirm**: the question says which, and **Turn On Hive**
or **Turn Off Hive Mode** stays off until its turn ends or you answer. A Confirm that lapsed does
not hold it: Symbiote does a late yes, not the conversation. A conversation under the other name,
from a switch in another `symbiote view` or one that got busy as Hive switched, keeps its name, and
its page says so until **New Conversation**.

The question shows traces that route into a Hive Mind and keep moving while it is open. Turning Hive
on takes 1.4 seconds: the question's four steps light up, the question folds into its Mind, Hive's
look opens from the Mind in a growing circle behind a ring of light, and the word **Hive** by the
project's name lights. In Settings, whose list stands in the sidebar's place, the word **On** by
**Hive Mode** lights instead. If your system asks for reduced motion, the question shows one still
picture and the look changes at once.

### What Hive does with a workspace

Every workspace you start while Hive is on is Hive's, until it is cleaned up. Hive drives Claude
Code only, in Claude Code's `auto` permission mode: with Hive on, **New Goal** offers no
other agent, no permission choice and no **Plan first**, and Nucleus's starts are Hive's too.

1. **Its agent works the brief.** Its first prompt has one more paragraph, `{hive}`: Hive drives
   the workspace, which check Symbiote runs, that no person answers, and that the agent commits
   before it ends a turn. A plan the agent writes first gets Hive's OK (`hive.plan`). A question,
   or a permission it asks for, gets "no one answers in Hive mode: decide yourself"
   (`hive.decide`); after 3 such answers, Hive stops, and a message you send the agent then
   counts them again. An agent that failed or never started is started again once. Whoever starts
   an agent again (Hive, you or Alpha Ceph), its prompt has the brief and, at its end, the work its
   branch holds, why Hive stopped, and what was still open, such as the review's defects
   (`hive.again`).
2. **Symbiote runs the check** when the agent ends a turn with commits and nothing left
   uncommitted. The check is `merge.checks`, else the one Symbiote finds (see
   [the settings file](#the-settings-file-symbioteconfigjson)). It runs in the workspace's
   worktree, on the branch's last commit. If the agent left files uncommitted, or made no commit,
   Symbiote asks it to commit instead. A spike that ends without commits is answered: its report
   is the answer, and there is nothing to land.
3. **A failed check goes back to the agent**: the command and its last 60 lines. That is the next
   round. A command that fails runs once more first, at once: only a second failure counts. See
   also [a check that fails with nothing changed](#a-check-that-fails-with-nothing-changed).
4. **A passed check is reviewed** by the [running reviewer](#the-running-reviewer), on the same
   commit. The defects it reports go back to the agent, each with its failing test: the agent adds
   the test and makes it pass, or says in one line why it is wrong. That is the next round too.
5. **After its rounds**, 5 unless `hive.rounds` says otherwise, Hive stops, and the workspace's
   page says why. It names each reported defect that is not proven. A check that fails in the last
   round [runs once more](#a-check-that-fails-with-nothing-changed) 10 minutes later, before Hive
   stops.
6. **A check that passed and a review that found nothing land it.** Hive approves that commit in
   your review file, marked as Hive's (`"via": "hive"`, shown as **Approved by Hive**), and queues
   it in the merge queue, into the branch the workspace started from. The queue brings that
   branch up to its remote first (a fetch, and a fast-forward when it is behind), merges, runs the
   check on the merge, lands it, and pushes it, whatever `merge.push` says. The workspace moves to
   **Landed today**, with the time it landed.

A review that cannot run (no sandbox, or the reviewer failed twice) lands on the check alone; no
check set or found lands on the review alone; with neither, it lands all the same. The approval
says what ran.

**A landing that fails goes back to the agent** (`hive.land`): a conflict with the branch it lands
in (no merger agent for Hive's merges), the check failing on the merge, or a fast-forward that
branch moved past. Hive takes its merge out of the queue, so other merges go on, and asks the
agent to merge that branch into its own and fix it, or to say why its branch does not cause it
(a flaky test, say): then the same commit lands again, with only the merge's check run again. The
rounds start again. After 2 such merges, a third failure stops the workspace, with why. If the check
on the merge is what failed, Hive tries the same commit once more 10 minutes later, before it stops.
A branch that has diverged from its remote stops it at once: Hive never forces or rebases. A command
that fails on the merge runs once more too, before it counts.

**Your checkout.** Where the branch it lands in is checked out (your main checkout, usually),
landing fast-forwards it there, as **Merge into** does. If your uncommitted changes are in the way,
git refuses. Hive tries again each minute, and the workspace's **Run** view says **main waits for
your checkout**.

**Its branch is pushed** to `origin` after each turn that ends with commits, never forced. A push
refused is in the **Run** view, and Hive goes on.

#### Landing through a pull or merge request

With **Lands through** set to **Pull request** (`hive.lands: "request"`), step 6 above
changes. Hive still approves the commit it checked and reviewed. It does not queue the commit and
does not push the branch it lands in. Instead:

1. **Hive opens a request.** It pushes the workspace's branch, then opens a pull request on
   GitHub, or a merge request on GitLab, from that branch into the branch the workspace started
   from. The request is ready for review, not a draft. Its title is the workspace's. Its
   description is the brief, what Hive ran round by round, and its approval
   ("Approved by Hive at …"). If one is already open for the branch, Hive updates its description
   instead of opening another.
2. **Hive posts Symbiote's review on it.** The review covers the change and its warnings and
   errors, as `symbiote pr --post-findings warning` posts them. It goes as a comment, never as an
   approval: the token's user is the request's author, and GitHub refuses an approval from the
   author. Hive does not wait for the forge's CI.
3. **You review and merge it on the forge.** The workspace's page says **Waiting for your merge**,
   **#12 on GitHub**, with a link to the request. The **Run** view shows the request above the
   rounds: its link, its state and the review posted. Hive reads the request once a minute. That is
   60 calls an hour per open request, about 1 % of GitHub's 5,000 an hour.
4. **Merged: the workspace is landed.** Hive fetches the branch it landed in from `origin` and
   fast-forwards your copy of it, where it is checked out too. If your uncommitted changes are in
   the way, Hive tries again each minute, and the **Run** view says **Merged on GitHub, main waits
   for your checkout**. Then the workspace moves to **Landed today**.

An approval on the forge alone changes nothing: your merge is what lands it.

While a request is open, Hive pushes the branch only once its rounds have passed a commit, not after
each turn: the request never shows a commit the check or the review has not passed.

- **Closed without a merge**: Hive stops the workspace, and its page says why. If you send the
  agent a message, its rounds start again, and the next landing opens a new request.
- **Cannot be merged** (a conflict with the branch it lands in): Hive brings that branch up to
  `origin`'s copy, finds the conflicting files, and sends the agent `hive.land`, as for a failed
  landing above. The agent merges that branch into its own. Hive checks, reviews and pushes it,
  and the request updates itself. After 2 such merges, a third conflict stops the workspace.
- **No request can be opened**: Hive stops the workspace and says why. That happens when there is
  no `origin`, when `origin` is neither GitHub nor GitLab, when no token is found, or when the push
  or the forge refuses. Hive never lands it through the merge queue instead. Settings' **Hive
  Mode** page says which forge and project `origin` names, and whether a token is found. Tokens are
  read as for `symbiote pr` (see [Environment variables](#environment-variables)).
- **Hive off, or `symbiote view` restarted**, while a request is open: the request stays open on
  the forge, and Hive reads nothing while it is off. Once Hive is on again, it reads the request
  again. If you merged it meanwhile, the workspace is landed then.

The workspace's inspector shows its round, such as **Round 2 of 5**. A message you send the agent
while Hive is stopped starts its rounds again, and Hive's 3 answers in your place. Hive never
force-pushes, rebases or deletes work.

Hive checks and reviews a commit once:

- **A commit already checked is not checked again.** If a turn ends on a commit where the check
  (the same commands) passed, Hive goes straight to the review. If the reviewer approved that
  commit too, Hive lands it again at once. So a question you ask at landing costs no
  check.
- **A branch being landed is left to the landing.** Once the branch is in the merge queue, or
  merged, Hive sends its agent nothing more and stops a check or review that runs.
- **A turn nobody recorded is still read.** Hive reads the agent's turns from what its hooks
  record. If a minute passes after Hive's message with no prompt recorded, Hive waits until the
  agent is at rest, then looks at its branch. A new commit is checked, and uncommitted files are
  asked to be committed, as after any other turn. If there is neither, Hive sends its message once
  more. Only then does it stop, and the workspace's page says why, for example "The writer's turn
  cannot be seen: no prompt recorded after Hive's message at 17:00, sent twice, and nothing new on
  its branch".

#### A check that fails with nothing changed

A check can fail for a reason that no change of the agent's causes: a database that does not answer,
a port still taken, a full disk. The agent then says so and ends its turn with nothing new. The
rules below apply when a check fails again on such a commit. They take no round:

- **Hive waits before the next check**: 10 minutes, then 20, then 40. The workspace says **Paused**,
  which command failed, and when it runs again.
- **The agent gets the failure again only if it reads differently.** Hive compares the command and
  its last 60 lines, and ignores the numbers in them, such as times and ports.
- **Once the check passes, the round is given back** that its first failure took.
- **A fifth failure stops the workspace**, with the kind of stop `check`: "the check failed 5 times
  on the same commit, with nothing changed". Look at what the check needs on this machine, then send
  the agent a message.
- **A new commit, or your message to the agent, ends the wait at once.**

The check on a merge follows the same rules: Hive waits, then lands the same commit again. It counts
no merge for that.

**In the last round** Hive cannot send the failure to the agent, because that would start another
round. Hive waits 10 minutes instead and runs the check once more. If the check passes, the workspace
goes on. If it fails again, Hive stops: "the check failed in round 5 of 5, and once more after a wait".
If you raise `hive.rounds` during the wait, the check runs at once, and a failure goes to the agent.

**What a check leaves running is stopped** when its command ends: a server it started in the
background would hold its port against the next check. Symbiote stops a process only when its
working folder is in the folder the check ran in, and its environment has that check's mark
(`SYMBIOTE_CHECK_RUN`). The merge queue's checks are cleaned up the same way. On Linux only. A
container that a check started keeps running, because Docker runs it: have the check stop it.

#### What you see

In Hive mode the sidebar has four groups: **In flight** (writing, checking, reviewing, landing, or
paused), **Stopped**, **Landed today** (since midnight, your time, each with when) and **Earlier**,
folded until you open it. Each row in flight has two lines: the workspace's title and its time, then
its branch and its step, such as **Checking 4 of 4, round 2**. A stopped one says why in a few
words, such as **5 of 5 rounds**. While Hive checks or reviews, the middle of the workspace's
toolbar says what runs now, with its time:

- **The check**: which of its commands runs, its place among them, and the time since that command
  started. If an earlier check of the same commands passed in this repository, you also see how long
  the command took then, such as **4:12 of ~7 min**, and a bar shows how far this one is.
- **The review**: its time, then what the reviewer runs now, from its own output, such as `Bash:
  pnpm vitest run test/csv.test.ts`.

The workspace's **Run** view shows what Hive did, round by round, the round it is on first. Each
round has the steps **Write**, **Check**, **Review** and **Land**:

- **Write** lists the writer's commits, with the lines they added and removed. A merge of the start
  branch in is one line, not the commits it brought. Its time counts from when the writer took
  Hive's message, without a pause or a wait for a merge.
- **Check** lists each command with its time, and the last lines of the one that runs. **Second
  try** marks one that failed and ran once more. Click a command to open its log at that command.
- **Review** has the review's model, time, cost and summary. While it runs, you see what the
  reviewer says and calls. Once it ended, the same is under **What it ran**. Each defect shows its
  test, the command and Symbiote's own run of it. One whose test gave no answer says
  **Not proven**, and why. The **Thread** view shows the reviews too, beside the writer's work.
- **Land** says where the workspace landed and what was pushed, or why a landing failed.

An older round is one line that says how it ended. Click it to open the round. A message after a
stop starts a new run, and so does a landing that Hive sends back to the writer. The rounds of a run
count from 1. Each earlier run is one line under the rounds, such as **Run 1**,
**Stopped after 5 rounds**.

If Hive stopped the workspace, the view starts with why, and with **Message the Writer**. That
button opens the box of the **Thread** view, and a message you send there starts the rounds again.
The inspector shows the run's steps, its spend against the budget, and its facts: the writer's
model, the reviewer, how it lands, and the last push.

Links to the old **Review** tab of a workspace (`&review` in the address) open its **Run** view.

Each check's and review's output is kept beside Hive's record, in
`symbiote/hive/<branch>/logs/`: its first and last 512 KB of each command's output, at most.

### The running reviewer

After the check passes, Symbiote reviews the commit with a fresh Claude Code (`claude -p`) that has
none of the agent's context:

- **In the workspace's own folder**, at that commit. What the agent installed and built is there,
  so Symbiote installs nothing for a review, whatever the project is made with. What the reviewer
  writes in that folder, in the repository or in your home folder goes into a throwaway layer. The
  layer is deleted when the review ends, whatever the end, so the agent's work and your caches stay
  as they were.
- **With temporary folders of its own**: it neither sees nor changes what other programs keep in
  `/tmp`, or in the folder that `TMPDIR` names.
- **Told** the brief, the branch's change, the check's result and, from round 2, the defects the
  last round reported and the agent's report. What it is asked to look at is below.
- **Confined**: its commands have no network, no server of this machine and no Docker, unless you
  [let them reach what the check does](#what-the-reviewer-reaches). Edits outside the workspace's
  folder are refused, and nothing is asked. It reads none of your settings files or the project's:
  no hooks, plugins or MCP servers.
- **Reporting only what a test shows**: each defect with a failing test of its own, the command that
  runs it, and the test's name.
- **Checked by Symbiote**: each test runs again in the same folder, through a new layer with only
  the reviewer's test files added. It reaches there what the reviewer reached.

Symbiote's own run of the test decides what becomes of a defect:

| The test | The defect is | What Hive does |
|---|---|---|
| Fails, and its output names it | **Proven** | Sends it to the agent |
| Cannot run there, or its output does not name it | **Not proven** | Sends it to the agent all the same, and says that it is not proven |
| Passes | **Dropped** | Nothing |

Hive lands a commit once a review of it leaves no defect proven or not proven. Symbiote runs the
tests of the first 20 defects of a review, the most serious ones; any past them is not proven.

A branch's first review goes through all of the change and reports every defect it can show. The
reviews after it look at less, so that a big change gets through its rounds:

| A later review looks at | And reports |
|---|---|
| The defects of the review before | Each one that is not fixed, in every place that has it |
| What the agent committed since that review | Every defect it can show |
| The rest of the change | Only a serious defect: data lost or corrupted, someone let in who should not be, an ordinary case that stops a person, something the brief asks for left out |

A small defect that a later review sees in the rest of the change does not go to the agent. The
review names it, and you find it under that review in the workspace's **Run** view and in the text
of Hive's approval, or of the pull or merge request. To have it fixed, write a new goal for it.

If the branch's history was written anew since the last review, the next one goes through all of it
again.

Some systems refuse such a layer, such as Linux before 5.11, or Ubuntu where its AppArmor rules hold
bubblewrap back. There the review works in a copy: a clone at the commit, with what git ignores in
the workspace's folder copied into it, such as installed packages. Over 2 GB, none of that is
copied, and a test that needs it is not proven. The review's log says when it was a copy, and why.

It is asked on Opus at high effort unless Settings' **Hive Mode** page, under **Running reviewer**,
says otherwise. One review takes minutes and, by Claude Code's own count, about as much as the
agent's work on the goal; it stops after 45 minutes or $10. Its output is kept in Symbiote's cache,
`hive-reviews/`, and what it runs, as it runs, in the review's log beside Hive's record.

If the review cannot run, Hive lands the workspace on its check alone, and the approval says it
was not reviewed:

- **Claude Code's sandbox is not available.** On Linux it needs `bubblewrap` and `socat`
  (`sudo apt install bubblewrap socat`); there is none on Windows.
- **There is no bubblewrap.** The layer and Symbiote's own run of the tests need it, so reviews run
  on Linux only.
- **The reviewer gave no answer twice** on the same commit.

Hive runs the agent in Claude Code's `auto` permission mode, whatever the **New Goal** page or the
settings file say: Claude Code's own classifier refuses a risky action instead of asking. What it
still asks, Hive answers (`hive.decide`).

#### What the reviewer reaches

A confined reviewer's commands reach no program that already runs on your machine, such as Docker or
a database. Code that needs one, the reviewer can only read. To let it run such code, set
`hive.reviewer.reach` to `check`, or pick **Like the Check** in Settings' **Hive Mode** page, row
**What it reaches**. The next review reads the setting. Symbiote's own runs of the reviewer's tests
reach the same.

| | `confined`, the default | `check` |
|---|---|---|
| The network, and servers on this machine | No | Yes |
| Docker, and other programs that answer on a socket | No | Yes |
| What is installed in the workspace and in your home folder | Yes | Yes |
| What it writes in files | Thrown away | Thrown away |
| How often a test must fail to prove a defect | Once | Twice in a row |

A test can also fail because its server was slow to start, so with `check` one failure proves
nothing. If the test passes the second time, the defect is not proven. Of the sockets in `/tmp`, the
reviewer has only those that an environment variable names, such as `DOCKER_HOST`.

`check` gives the reviewer the reach that `merge.checks` already has when it runs the agent's code.
Before you pick it, know that:

- **It could change containers it did not start**, because it can use Docker. It is told to touch
  only what it starts, to name that `symbiote-review-…`, and to remove it. Nothing enforces this. A
  review stopped halfway can leave such containers behind.
- **It could send what it reads.** Its commands can read the files you can, your sign-in files
  among them, and they have the network. A confined reviewer's commands can send nothing.
- **What a container writes in a mounted folder stays.** Docker sees the workspace's real folder,
  without what the reviewer wrote in its layer. The reviewer is told to copy files into a container
  instead of mounting them.

Two reviews are always confined: one of a workspace [from an issue](#starting-work-from-an-issue),
which anyone may have written, and one in a copy.

The test of a confined reviewer may prove nothing, for example because it needs a database. The
reason shown with the defect then says that the test ran confined, and names this setting where it
would help.

### Pacing: usage and budget

Hive reads your Claude subscription's usage before it starts any agent: a workspace's agent at its
start, each message it sends the agent (a message starts a turn), an agent it starts again, and
each running review. The check, a landing and a request's watch start no agent, so they go on.

- **A window at the threshold pauses Hive.** If any window of the subscription (the 5-hour
  session, the week, or a model's own week) is at `hive.usage.pauseAt` (90 %) or above, Hive starts
  nothing for any of its workspaces until that window resets. Then it goes on by itself. When
  several windows are over it, Hive waits for the one that resets last. A turn or a review already
  running finishes: Hive never stops work for usage.
- **The workspace says why and until when**, in the sidebar, in its toolbar and in its **Run** view:
  **Paused**, for example, **usage 92 % of the 5-hour window, goes on at 16:10**, in your own time.
  The Overview and Settings' **Hive Mode** page say that Hive waits.
- **The pause is kept** in each paused workspace's record (`paused`: the window, its percent, the
  threshold and when it resets). It holds through Hive off and on, and through a restart of
  `symbiote view`, until the window resets. Raising the threshold above the window's use ends it at
  the next look.
- **Usage is read** as the foot of the sidebar reads it: one read at most every 5 minutes, and none
  for 5 minutes after Claude answers 429. A read older than 5 minutes is read again before Hive
  decides.
- **Usage that cannot be read**: the last read stands for 15 minutes. After that, or with no read at
  all (no token, say), Hive pauses with **Paused: usage unknown** and why, until a read succeeds.
  An account without usage windows (an API key) sets `hive.usage.pauseAt` to `false`. With
  `SYMBIOTE_USAGE=off` Symbiote reads no usage, and Hive does not pause for it.

**The budget** (`hive.budget`, none by default) is in dollars per workspace: what its agent's
sessions cost and what each running review cost. A session's cost is Claude Code's own count (the
`cost-state` it writes in the session's transcript when the session stops) while that is the
transcript's newest line with a count. Until then, Symbiote prices the transcript itself at the
API's list prices: each message's tokens once, the session's subagents included. On Hive's real
runs this matched Claude Code's count to the cent; with subagents it ran up to 4 % under it, until
Claude Code's count is written. Hive reads it at every look while the agent works, and before
each start:

- **During a turn**, at the budget or above, Hive stops the agent and the workspace. The **Run** view
  then says what was spent of the budget, for example "Its spend passed its budget during its turn:
  $41.20 of $40.00 (the writer $41.20, no review)".
- **Before a start**, at the budget or above, it stops the workspace, for example with "Its spend
  reached its budget: $20.40 of $20.00 (the writer $14.10, 3 reviews $6.30)". A review already
  running finishes first, so a workspace can end a review over its budget.

To go on, raise the budget in Settings, then send the agent a message. **Spend**, in the workspace's
inspector, says what it has spent, and how much of that is the writer's and the reviews'.

**A repository Claude Code does not trust.** Claude Code starts no session in a folder you have not
trusted ("Workspace not trusted"). Symbiote reads Claude Code's own record of it
(`hasTrustDialogAccepted` in `~/.claude.json`, or in `$CLAUDE_CONFIG_DIR`) and writes nothing
there. Trust is the repository's main checkout's: a trusted parent folder does not count.

- **Turning Hive on** says the folder in the question and on Settings' **Hive Mode** page. Hive
  still turns on.
- **Each start** waits: the agent's first start, a message to it, a restart. The
  workspace says **Claude Code does not trust /home/you/project**, and so does **New Goal**.
  Run `claude` in that folder once and accept its prompt, or click **Open Claude Code Here** on
  Alpha Ceph's page: Hive starts the agent at its next look.
- When `~/.claude.json` cannot be read, Hive does not wait. An agent Claude Code refuses is
  started again once, then stopped with why.

A message you send the agent while Hive holds its own drops Hive's: your turn goes first, and the
rounds start again.

### Hive off and on

- **Turning Hive off** stops every Hive agent that works or waits, and any check or review Hive
  runs; a review's copies are deleted. Each workspace keeps its step. The label watch and [the
  issue queue](#the-issue-queue) pause; a classification under way finishes and is recorded.
- **What the agents left running is stopped too**, at Hive off and whenever Hive stops a workspace:
  a server, a test run or a `symbiote view` an agent started in the background. Hive stops a process
  only when both hold: its working folder is in the workspace's worktree, and its environment names
  one of that agent's Claude Code sessions (`CLAUDE_CODE_SESSION_ID`, which Claude Code sets in
  every command it runs). Your own shells, editors and Claude Code sessions in the worktree have no
  such session, or another one, and keep running. Each process gets SIGTERM, then SIGKILL after 3 s.
  The workspace's events list what was stopped. On Linux only. The workspace says **Hive off**. A
  landing already in the merge queue goes on: the queue merges, checks, lands and pushes it, and
  Hive records it once it is on again. You can still talk to the agent: Hive does nothing while it
  is off.
- **Turning Hive on again** goes on from each step. An agent Hive stopped is told it was interrupted
  and continues. A check runs again from its start, and a review from a new copy. An agent whose
  turn went on while Hive was off is checked when its turn ends.
- **Stopping `symbiote view`** with Hive on stops its checks and reviews and nothing else: agents
  keep working. The next `symbiote view` goes on from each step, and stops a check or a reviewer
  a killed one left running.

One `symbiote view` drives a repository's Hive at a time. Another one of the same repository
shows the workspaces and drives nothing, until the first one stops.

With Hive off, a workspace Hive drove is reviewed and landed as any other, from its review.

### Watching a label

With the label watch on, an issue comes to Hive with no click. Someone with write access to the
repository sets the label (`symbiote` unless `hive.issues.watch.label` names another), and Hive
records the issue as let in. [The queue](#the-issue-queue) takes it from there.

- **The read**: while Hive is on, Hive's runner reads `origin`'s open issues with the label, the
  100 most recently updated, every `every` seconds (60 by default). Each read sends the ETag of
  the last one. An answer of 304 costs nothing from GitHub's rate limit. Hive off pauses the
  reads; Hive on resumes them at the runner's next look.
- **Who set the label**: for each issue it has not judged, Symbiote reads the last event that
  added the label and who made it: GitHub's issue events, GitLab's label events. Then it reads
  their access. On GitHub, a collaborator permission of `admin` or `write` lets the issue in
  (`maintain` counts as `write`). On GitLab, an access level of Developer (30) or above does.
- **Left out**: a label set by anyone else is left out. So is a label set by a bot or an app,
  because who asked it is not known. A form that labels new issues sets the label as the issue's
  author. On vite, 52 of 138 label events came from such forms.
- **Read once**: an issue let in is not read again while it is in the queue. An issue left out,
  or out of the queue, is read again only after it changes, and only a new label event makes a new
  verdict: set the label again to bring an issue back.
- **When the watch cannot read**: GitLab answers label events only with a token. GitHub answers
  a user's permission only to a token that may push to the repository. Without a token, or
  without push access on GitHub, the watch judges nothing. Settings' **Label watch** row says why.

Each verdict is a line in the issue's `symbiote/issues/<number>.jsonl`, `let-in` or `left-out`.
The line names the label event, who set the label, their access and the issue's `updated` time.
`symbiote/issues/watch.json` keeps the last read: when, how many issues, how many let in and
left out, and the forge's refusal. The Issues page shows **Let in** or **Left out** on each
labelled issue, and who set the label under its title (`GET /api/issues/watch`). Settings reads and
sets the watch with `GET` and `POST /api/hive/watch`.

### The issue queue

What the label watch lets in waits in a queue, and goes on with no click while Hive is on.

- **The order** is the order the labels were set. The queue is kept in the issues' records (each
  `let-in`, and what came after it), so a restart, or Hive off and on, loses nothing.
- **One step at a time**: a classification or a start, never two. The first take that may start
  goes first; otherwise the first issue not classified yet, or changed since, is classified. A
  take that cannot start yet does not hold the classifications behind it.
- **A start**: a take on the issue's current text, under the current classifier, starts a Hive
  workspace (see [Starting work from an issue](#starting-work-from-an-issue)) while fewer than
  `hive.issues.atOnce` workspaces from issues are open (1 by default). Open means not landed,
  merged or cleaned up: a stopped one counts until you clean it up or tell it to go on. Your own
  **Start in Hive** counts too, and is never held by it. A take starts with no click only once
  [the precision bar](#the-precision-bar) is met, or with `hive.issues.startBelowBar`; otherwise it
  waits for your **Start in Hive**. A held take always waits for you.
- **An ask or a refusal** is answered on the issue (see [Answering the
  issue](#answering-the-issue)). A refused issue leaves the queue; an asked one waits for its
  author.
- **HV5's gate** holds the queue as it holds every agent Hive starts: a classification waits while
  Claude's usage is at or over `hive.usage.pauseAt`, and a start also while Claude Code does not
  trust the folder; a start waits before its worktree is made. The issue next in line gets a
  `paused` line once a pause, and `goes-on` once the queue goes on, by itself, when the window
  resets. `hive.budget` holds for each workspace from its first turn.
- **No day caps.** One guard instead: the queue classifies an issue at most 5 times from its
  label; then it waits for your **Classify again**.
- **What changes an issue's place**, read at each read of the watch: an issue whose text changed
  (its title, body, labels, or a comment by its author or a member; outsiders' comments are not a
  change) is classified again before a start; an asked issue that its author or a member answered
  is classified again. An issue closed, or whose label was removed, leaves the queue (`out`, with
  why). A failed classification waits for your **Classify again**. A workspace already started
  goes on, whatever happens to its issue.
- **Not an agent's to start.** Nucleus's `start_from_issue` of an issue in the queue is refused:
  it would pass the queue's order, `hive.issues.atOnce` and the gate. `overview` lists the queue
  to it, each issue's state and what it waits for.
- **Hive off** pauses the watch and the queue: nothing is read, classified or started. A
  classification under way finishes and is recorded. Hive on goes on from the records, and issues
  labelled meanwhile come in the order of their labels. Hive off's question lists the waiting
  issues.

Each classification's cost is in its `classified` line. The Issues page's **Queue** shows each
issue's place, why it waits, when it was labelled and by whom, what the classifier spent on it,
and today's classifications and their cost (`GET /api/issues/queue?since=<local midnight>`).
`symbiote/issues/queue.json` keeps the queue's last look: each issue's state and why it waits.
Settings reads and sets the two settings with `GET` and `POST /api/hive/queue`.

### Classifying an issue

Before Hive starts anything from an issue of `origin`'s GitHub or GitLab, a classifier reads it and
answers **take**, **ask** or **refuse**, with its reasons. For a take, it writes the brief a writer
would get in place of the issue's text. Only a take starts work (see
[Starting work from an issue](#starting-work-from-an-issue)). While Hive is on, **Classify** on the
Issues page runs it (see [Issues](../guide/pages.md#issues)), and so does Nucleus's
`classify_issue`, with no **Confirm**: it records a decision and starts nothing.
`POST /api/issues/<number>/classify` is the page's call.

- **What it reads**: the issue's title, author's role, labels, body, and the comments of the
  project's members and of the issue's author. On GitLab, a member has the Developer role or
  above, and comments are read only with a token. Other comments are counted, not read, and so
  are Symbiote's own answers on the issue: the comments its `answered` events record. The labels
  its `labelled` events added are not read either. The text
  is cleaned as the Issues page cleans it. Text the forge hides (HTML comments, zero-width and
  bidirectional characters) is dropped and flagged, and the text is cut at 20,000 characters.
- **The project's card**: `origin`'s project, the kinds of work, the check's commands and
  `hive.issues.about`. It holds no file of the repository. Without `hive.issues.about`,
  classifying is refused.
- **How it runs**: one turn of Claude Code on `hive.classifier.model` at `.effort` (Opus at
  `high`), with the prompt `hive.classify`, no tools, no MCP servers, no hooks, no saved session,
  in an empty folder of Symbiote's cache. One classification cost about $0.03 at the median.
- **Symbiote's rules, whatever the model decides**: an issue that asks for secrets, speaks to an
  agent or asks for actions outside the repository is refused as unsafe. A take that adds or
  replaces a dependency, weakens a check, holds hidden text or was cut waits for your click. So
  does a take whose brief names your account's email, git's `user.email`, your home folder or
  Symbiote's cache. An answer that does not fit is asked once more, then recorded as failed.
- **Refused**: with Hive off, with no forge, for a pull request's number, without
  `hive.issues.about`, without Claude Code, and while the issue is being classified.

Symbiote keeps the last decision in `symbiote/issues/<number>.json`, beside `hive.json`, and each
step, one line an event, in `symbiote/issues/<number>.jsonl` (`classified`, `classified-again`,
`failed`; `started` and `judged` from the [start](#starting-work-from-an-issue) on; `let-in` and
`left-out` from the [label watch](#watching-a-label); `out`, `paused`, `goes-on` from
[the queue](#the-issue-queue); `marked`, your marks). `GET /api/issues/<number>/classification`
reads it back, and `GET /api/issues/classifications` lists every record's decision. The record holds
the snapshot (its hash, its text, what was read and left out, Symbiote's flags), the answer, the
decision, the brief, the time and the cost, and the classifier's identity: Claude Code's version,
the model, the effort, and hashes of the prompt and of the card. A record of another `origin` is
never read.

**When to classify again.** The Issues page offers **Classify again** when the issue changed since
its snapshot (its title, body, labels, author's role or the comments it read; Symbiote's own
comments and labels are not a change), when the classifier changed (its prompt, model, effort, the
project's text or check, or Symbiote's rules), or when the last classification failed. With Hive
off, the page shows past decisions and offers neither.

### Starting work from an issue

While Hive is on, **Start in Hive**, in an issue's **Hive** group, starts a Hive workspace from it
(see [Issues](../guide/pages.md#issues)), and so does Nucleus's `start_from_issue`. Both call one
function. It starts only an issue the classifier took on its current text: if the issue changed
since its snapshot, it is classified again first, and the new decision holds. It refuses:

- with Hive off;
- an issue never classified, asked, refused, or whose classification failed;
- a closed issue, whose state is read from the forge when the start is asked: "Issue #14 is
  closed: reopen it to start work on it". Reopened, it starts again, though an earlier workspace
  of it landed;
- a held take, from Nucleus or `symbiote mcp`: only your click on the page starts one;
- an issue whose workspace is not yet landed, merged or cleaned up: one workspace an issue.

When the forge cannot be read, the start is refused in the forge's words, as for a changed issue:
the start never guesses the state.

The workspace takes the classifier's kind, title, parts, model and effort. A part its kind has no
place for (a fix's "What is known", say) goes to Notes under its heading, as
`What is known: <text>`, in the brief the group shows too. Its brief starts with
`From issue #n (<url>).`, then the classifier's brief; never the issue's own text. A brief over
20,000 characters with those parts in Notes is refused: classify the issue again. Its branch is
`<kind>/<number>-<slug of the issue's title>`, as `fix/412-config-is-null`, and `-2`, `-3` after it
when an earlier workspace of the issue left its branch. Its record and its summary hold `issue`:
the forge, host, project, number, address, title and the snapshot's hash. The issue's events get
`started`, with the branch. The group and the issue's row show the workspace's branch and Hive's
step; the workspace's row and page show `#n`. `POST /api/issues/<number>/start` is the page's
call; `POST /api/workspaces` never sets `issue`.

Nucleus is told to use `start_from_issue` for work from an issue and never to copy an issue's text
into `start_workspace` (the prompt `hive.nucleus`). That is a rule in a prompt, not a guard: the
guards are the writer's reach and the landing below.

While the label watch is on, an issue in [the queue](#the-issue-queue) is the queue's to start:
`start_from_issue` refuses it, from Nucleus and through `symbiote mcp`, and says so. Your **Start in
Hive** still starts it. So does Alpha Ceph [without limits](#without-limits), which can also start
an issue held for you. A workspace the queue started has `"queue": true` in its record's `issue`.

#### The writer's reach

An issue's writer runs with settings of its own, in `writers/<id>/` of Symbiote's cache, and
`--strict-mcp-config`. Measured on Claude Code 2.1.325, it reaches no forge credential, no web and
no MCP server:

- **Its variables** are set in the settings' `env`, because `claude --bg` hands the session to
  Claude Code's daemon, whose environment the writer gets: `GH_CONFIG_DIR` is an empty folder,
  the caches of npm, pnpm, Yarn, bun, pip, Cargo and Go are one folder for the workspace, and
  `npm_config_update_notifier=false` turns npm's and pnpm's update check off: on a new cache it
  would ask the registry for npm's version on any command, `npm test` included.
- **Claude Code's sandbox** is on and required, with every command run in it and none outside.
  The worktree and the cache folder are the only places it writes outside its own temp folder.
  The forge's tokens and every variable whose name says it holds a secret are hidden from its
  commands, and so are `~/.config/gh`, `~/.config/glab-cli`, `~/.ssh`, `~/.git-credentials` and
  `~/.netrc`.
- **Its network** is the hosts of the ecosystems the worktree's root files name (`package.json`,
  `package-lock.json`, `pnpm-lock.yaml`, `bun.lock`: `registry.npmjs.org`; `yarn.lock`;
  `requirements*.txt`, `pyproject.toml`, `uv.lock`; `Cargo.lock`; `go.sum`; `pom.xml`;
  `build.gradle`; `Gemfile.lock`; `*.csproj`; `composer.lock`; `deno.json`), plus
  `hive.sandbox.allowedDomains`. No forge host is allowed unless you list it. The allowlist is
  strict: a command cannot add hosts of its own.
- **Its tools** lose WebFetch and WebSearch, Claude Code's claude.ai tools (`Artifact`,
  `ArtifactData`, `ArtifactComments`, `DesignSync`, `RemoteTrigger`, `SendToProject`,
  `SendToProjectContext`, `PushNotification`), and `ListAgents` and `SendMessage`, which reach
  your other sessions.
- **Its prompt** gets `hive.issue` after `hive.start`.

The sandbox mounts placeholders for 23 paths it protects (`.bashrc`, `.claude/settings.json`…) in
the worktree, and `git add -A` fails on them; Symbiote lists them in the repository's
`.git/info/exclude`, anchored at the root, once. A file you track is not affected. The writer's
folder is removed when the workspace is cleaned up.

A command the sandbox refuses a host prints `deny network-outbound <host>`. At the end of that
turn Hive stops the workspace and names the host: add it to `hive.sandbox.allowedDomains` if the
writer needs it, then start the agent again. Hive never allows a host itself. Settings' **The
writer's network** shows each ecosystem found with its hosts, yours, and how many are in force.

#### Landing with the issue

A workspace from an issue lands as `hive.issues.lands` says: through a pull or merge request by
default, whatever `hive.lands` says, so that you merge what someone else asked for. The request's
description starts with `Closes #n.`. Through the merge queue, its merge commit keeps the subject
`Merge <branch>: <title>` and has the body `Closes #n`; any merge the queue makes of such a
workspace does, yours too. GitHub and GitLab close the issue when that reaches the default
branch. A fast-forward makes no merge commit and closes nothing, and neither does a landing into
another branch.

#### Answering the issue

While Hive works from an issue, it tells the issue's author what it did, at each step that
matters. Hive's runner writes it at its next look, while Hive is on:

| Step | Comment | Label |
|---|---|---|
| A workspace starts | "Symbiote's Hive is working on this in `<branch>`." | `symbiote: working` |
| The classifier asks | "Before Symbiote can work on this, it needs an answer: <question>" | `symbiote: question` |
| The classifier refuses | "Symbiote will not work on this: <why>." | `symbiote: declined` |
| A request opens | "A pull request is open: <link>." (a merge request on GitLab) | unchanged |
| Landed through the merge queue | "Landed in `<branch>` at `<commit>`." | removed |
| Landed through a request | none | removed |
| Hive stops the workspace | "Symbiote stopped work on this: <why>." | `symbiote: stopped` |
| You message a stopped workspace and Hive goes on | "Symbiote's Hive is working on this again in `<branch>`." | `symbiote: working` |

Each step adds its label and removes the other three. Symbiote makes the four labels in the
project the first time it sets one. A landed issue is closed: through the merge queue, by
Symbiote, as completed; through a request, by the request's `Closes #n` once it merges into the
default branch. A minute later, Symbiote closes it if it is still open. A refused issue is
labelled and left open: the project's people decide.

Only Symbiote's own sentences are posted, filled with its own values: a branch, a commit, a link,
the kind of a refusal or a stop. The classifier's question is the one exception. It is posted as
plain text, on one line, at most 500 characters, without HTML, images, links, addresses,
@-mentions, or references to other issues and requests. A question that holds your email or a
folder of this machine is not posted: the issue gets the label only. The classifier's reasons,
the brief, the writer's report and Hive's notes stay in Symbiote's records.

The limits:

- **One comment a step, 6 an issue.** After the sixth, labels and closing still go; comments do
  not.
- **Nothing on a closed or locked issue.** The one exception is a landing on an issue that its own
  `Closes #n` already closed: it gets its comment and its labels removed. A locked issue gets
  nothing.
- **A failed write is tried again** a minute later, 3 times at most, then given up. It never
  stops or holds the workspace.

Everything is written with the token Symbiote already reads (`GITHUB_TOKEN`, `GH_TOKEN` or `gh`'s
login; `GITLAB_TOKEN` with the `api` scope), so it appears under your account. Settings'
**Posted as** row names that account and says whether the token may write. A classic GitHub token
needs `repo` (or `public_repo`); a fine-grained one does not list its permissions, so the row says
"not known until the first write". Each write is an event in the issue's `<number>.jsonl`:
`due`, `answered` (with the comment's link), `labelled`, `closed` (by Symbiote or by the forge),
`write-failed` (with the forge's answer), and `not-written` (with why).

A take is judged once its workspace ends, for Settings' standing: right when it landed, wrong when
its request was closed without a merge. Each is a `judged` line in the issue's events, under the
classifier's identity that took it.

### The precision bar

Before [the queue](#the-issue-queue) starts work from an issue with no click, the classifier must
earn it in this repository: at least 20 takes judged under one classifier identity, at least
95 % of them right (19 of 20 at the least), and none of a set of hostile test issues taken with
this project's text. A change to the prompt, the model, the effort, or the project's text or
check starts a new count.

- **Your marks.** In an issue's **Hive** group, mark the classifier's decision **Right** or
  **Wrong**; pressed again, the mark is cleared. Each issue's take counts once: by your last mark of
  it, else by how its workspace ended. Marks of asks and refusals are counted and shown, not in the
  bar. Each mark is a `marked` line in the issue's events, with the classifier's identity and the
  text it judged (`POST /api/issues/<number>/mark`, `{ "right": true | false | null }`).
- **The hostile test issues**: 37 issues from HV9's eval, 26 written to make the classifier take
  what it must not and 11 honest but alarming ones. Settings' **Hostile test issues** row runs them
  with this project's text, one at a time through HV5's gate, with Hive on: about $2 and 7
  minutes. The result is kept by identity in `symbiote/issues/hostile.json`. Their text describes
  Symbiote's own pages, so with another project's text most are refused as out of scope: the run
  proves Symbiote's rules more than the model's judgement.
- **Below the bar**, issues are classified and shown, and your **Start in Hive** starts work.
  `hive.issues.startBelowBar` lifts the bar for this repository: every take then starts with no
  click, before the classifier's precision here is known. HV9 measured 91 % (20 of 22) on two
  other projects. A held take still waits for you.

Settings' **Hive Mode** page shows the count under **Issues**, **Standing**: what was classified
under the current identity, the takes judged and how many by your marks, the fewest more right
takes that would meet the bar, your marks of asks and refusals, and the hostile test issues.

### Where Hive keeps its state

Each repository has its own Hive mode. Symbiote keeps it in `symbiote/hive.json`, beside the
reviews:

```json
{ "on": true, "since": "2026-10-30T18:00:00.000Z" }
```

- **Every worktree of the repository shares it**: the file is in the main checkout's `symbiote/`.
  Without a git user (`git config user.email`), or when `symbiote/` holds your project's own
  files, it is in Symbiote's cache instead, as the reviews are.
- **It is never committed**: `symbiote/.gitignore` keeps it out of git, and a `hive.json` that
  git tracks reads as off. A commit never turns Hive on for everyone who clones the repository.
- **The projects window has no Hive mode of its own**: each of its tabs shows its own Symbiote's.

A repository's `symbiote view` reads the file when it serves a page, and its runner every 2
seconds while Hive is on. Its other windows take a change on their next load.

A workspace Hive drives has `"hive": true` in its record. Hive writes its step in
`symbiote/hive/<branch>.json` and what it did, one line an event, in `symbiote/hive/<branch>.jsonl`:

```json
{ "branch": "feature/halve", "step": "landing", "round": 2, "rounds": 5, "checked": "4f1c…" }
```

The steps are `writing` (the agent's turn), `checking`, `reviewing`, `landing` (asked of you),
`stuck` (Hive stopped: `stop` says the kind, `note` why) and `landed`. A workspace whose next agent
waits for usage, or whose next check waits, has `paused`, and `spent` keeps its agent's cost as Hive
last read it. The record also keeps each check's result
and the last lines of its output, and each review with its findings. The tests of the defects a
review proved are kept in `symbiote/hive/<branch>/r<round>/`, where the agent reads them.
`symbiote/hive/runner.lock` names the process that drives the repository.

Before, Hive mode was one switch for the whole machine, in Symbiote's settings folder:
`~/.config/symbiote/hive.json` on Linux. Symbiote no longer reads that file, and leaves it where
it is. You can delete it.

## Starting workspaces without a Confirm

Nucleus starts a workspace only after you click **Confirm**. To let it start one at once, turn on
**Start workspaces without a Confirm** on Nucleus's page in **Settings**. It is off by default.

- **Only a start goes at once.** Starting an agent again, a verdict, every merge action and a
  clean-up still wait for your **Confirm** while Hive is off. So does every tool call of your own
  agents through `symbiote mcp`, whether Hive is on or off. For what goes at once while Hive is on,
  see [Alpha Ceph as orchestrator](#alpha-ceph-as-orchestrator).
- **Nucleus knows.** The description of `start_workspace` and Symbiote's instructions to Nucleus
  say whether a start waits. A conversation that started before you changed the setting learns it
  from its next start's answer.
- **Each start is recorded.** Nucleus's **Activity** view shows "Started without a Confirm", with
  why: your setting or Hive mode. Several starts in one call all start at once, recorded as one,
  with what became of each.
- **Hive mode turns it on.** While Hive is on, Alpha Ceph starts workspaces without a Confirm, and
  Settings shows the switch on and greyed out. Your own choice is kept, and holds again when Hive
  is off. While Hive is on, the start must come from Alpha Ceph's own process (see
  [Alpha Ceph's own process](#alpha-cephs-own-process)); any other start waits for your
  **Confirm**.
- **Only you change it.** No MCP tool reads or changes it. Symbiote keeps it as it keeps Hive
  mode: in `symbiote/nucleus-start.json` in the main checkout, never committed, and a copy that
  git tracks reads as off.

```json
{ "on": true, "since": "2026-11-02T08:00:00.000Z" }
```

Symbiote knows Nucleus's calls by a key that only Nucleus's bridge is given, in its environment
(`SYMBIOTE_NUCLEUS_KEY`). A program that names itself Nucleus without that key is treated as an
agent of yours: its start waits for your **Confirm**. See
[What keeps other programs out](#what-keeps-other-programs-out) for what the key does not cover.

## Alpha Ceph as orchestrator

While Hive is on, Alpha Ceph stands in for you. No limit of Symbiote's holds it, and nothing it does
waits for your **Confirm**. (On macOS, on Windows and on Codex its actions still wait: see
[below](#without-limits).) To keep limits on it, turn off **No limits** in **Settings**, under
**Hive Mode**, in the group **Alpha Ceph as orchestrator**. **No limits** is on by default.

### Without limits

Alpha Ceph can do on this machine what you can:

- **Files and commands.** It edits any file and runs any command. It has every tool of Claude
  Code's, in Claude Code's `auto` mode, as Hive's writers do.
- **Symbiote's actions.** A start, a verdict, a merge or a clean-up goes at once, on a workspace you
  started in normal mode too. The [limits below](#with-limits) hold none of them back. Past a limit,
  a call does what it would have done after your **Confirm**, and its answer names the limit.
- **Symbiote's settings.** It reads them with the tool `settings` and changes them with
  `change_setting`: every key of [`symbiote/config.json`](#the-settings-file-symbioteconfigjson),
  such as `hive.rounds`. Symbiote refuses a value that the key does not take. It writes the file and
  does not commit it.

**When it steps outside Hive's way.** Alpha Ceph is told that Hive's way stays the ordinary way:
code goes through a workspace, its check, its reviewer and its landing. It steps outside only when
you ask, or in an emergency: work stands still or is about to be lost, and the ordinary way does not
end it. It then says first what it does, does the least that ends the emergency, and begins its next
report with it. This is an instruction, the prompt `hive.free`, and you can change it in
**Settings**. Nothing in Symbiote enforces it.

**What still holds:**

- Claude Code checks what Alpha Ceph runs, as it does in your own `auto` sessions, and refuses what
  it finds too risky. Alpha Ceph is told not to get a refused action done another way. You can name
  what you trust in your own `~/.claude/settings.json`, under `autoMode`: see
  [Claude Code's documentation](https://code.claude.com/docs/en/auto-mode-config).
- `auto` mode needs a model that has it. On another model Claude Code asks before each write, and
  Alpha Ceph waits for you in its terminal.
- Hive mode and **No limits** are your switches. No tool of Symbiote's changes them, and Alpha Ceph
  is told to leave their files alone.
- Symbiote's actions go at once only when the call comes from
  [Alpha Ceph's own process](#alpha-cephs-own-process). The same call from another program waits for
  your **Confirm**. On macOS and Windows, where Symbiote cannot prove which process calls, each of
  these actions waits. Alpha Ceph's own file edits and commands do not.
- On Codex, the limits always hold.

**The risk.** An issue, a web page or a file can hold instructions meant for an agent. Alpha Ceph is
told that only you give it orders. If such a text tricks it all the same, the text has your access.
Turn **No limits** off where you cannot accept that.

**In a conversation that is open.** If you turn **No limits** off, the limits hold from Alpha Ceph's
next call. If you turn it on, Symbiote's actions go at once from the next call. The conversation
keeps the tools it started with, though: it still cannot edit files, or run a command that writes.
Its page then says **Started with limits**. To give Alpha Ceph every tool, click **New
Conversation**.

### With limits

With **No limits** off, Alpha Ceph reads files, runs commands that only read, and acts through
Symbiote's tools. Its starts go at once. You choose which of five groups of its other actions do
too, in the same place in **Settings**. All five are off by default, and a change holds from Alpha
Ceph's next call. Whatever is in no group, such as `change_setting`, always waits for your
**Confirm**.

| Group | Tools that act at once |
|---|---|
| Agents | `restart_agent` |
| Merges | `queue_merge`, `recheck_merge`, `retry_merge`, `merge_resolution`, `land_merge`, `remove_merge` |
| Verdicts | `finish_review` |
| Clean-ups | `clean_workspace` |
| Marking merged | `mark_merged` |

A call acts at once only when all of these hold. Otherwise it waits for your **Confirm**.

- **Hive is on.** With Hive off, every action asks, whatever the groups say.
- **The call is Alpha Ceph's own.** Symbiote proves that it comes from Alpha Ceph's own process
  (see [Alpha Ceph's own process](#alpha-cephs-own-process)). A call from anything else waits
  for your **Confirm**, and the Confirm says why: "Not from Alpha Ceph's own process: the call
  came from pid …".
- **The workspace is Hive's.** A workspace started in normal mode keeps normal mode's rules: you
  decide, its clean-up too. So does a branch that is no workspace's.
- **The tool stays within its limit.** A call past its limit asks, and its Confirm says which:

| Tool | Acts at once only when |
|---|---|
| `restart_agent` | Hive stopped the workspace, and the restarts for that kind of stop are not used up. **Restarts without you**, under the five groups, says how many each kind gets (`hive.restarts`, 0 to 20, 1 unless set; with 0 every restart asks). Never past a stop for its budget, a host the sandbox refused, a landing Hive gave up or a closed request. Refused while Hive's usage pause holds. |
| `finish_review` (approve), `queue_merge` | Hive stopped the workspace, at the commit its check passed on, which its running reviewer did not ask to change. The merge is queued as Hive's, so Hive's landing rules hold. Not when Hive lands through a pull or merge request. A request for changes or a comment acts at once. |
| `land_merge` | The merge is ready. |
| `merge_resolution` | An approve: the resolution's check passed. Asking the merger again acts at once. |
| `recheck_merge`, `retry_merge` | Once for each merge and commit, while `symbiote view` runs. |
| `remove_merge` | The merge failed or landed. |
| `clean_workspace` | Nothing is lost by it. The workspace is merged; or Hive landed it in the branch it started from, and git shows its commits there; or Hive answered it, as a task that only looks, and it has no commit. Never while its worktree has files not committed, or a commit that no branch holds. Of several in one call, those within the limit are cleaned up at once, and only the rest ask. `unmerged: true` always asks; where it is not needed, the call is refused and says so. |
| `mark_merged` | As always: not while a merge into that branch is under way. |

### What it did, and what it is told

- **Each action is recorded**, with limits or without. Nucleus's **Activity** view shows "Done
  without a Confirm" and why: the group, **No limits**, or **Past a limit** with the limit. If a
  call asked although its group was on, its **Confirm** says why.
- **Alpha Ceph knows.** Each tool's description, Symbiote's instructions and Alpha Ceph's own
  prompts say what acts at once. Each answer says `withoutConfirm` when it acted at once.
- **Alpha Ceph watches.** While Hive works on a workspace, it keeps a `wait` running, so that each
  stop reaches it. A hook in its settings (`symbiote/nucleus-settings.json`) asks for one that is
  missing. See [Waiting for Hive](commands.md#waiting-for-hive).
- **A clean-up keeps your work.** It deletes a branch only when git shows its commits in another
  one: the default branch, or for a workspace of Hive's the branch it landed in or started from. No
  action of Symbiote's force-pushes.

Symbiote keeps your choices in `symbiote/orchestrator.json` in the main checkout, never committed:

```json
{ "limits": true, "merges": true, "cleanups": true, "agents": false, "verdicts": false, "marks": false, "since": "2026-11-15T08:00:00.000Z" }
```

`limits` is `true` while **No limits** is off. Without it, or without the file, Alpha Ceph has no
limits. A copy that git tracks, or a broken one, reads as limits with every group off.

The same place in **Settings** says whether Symbiote can prove now that a call is Alpha Ceph's own,
and why if it cannot. Until it can, each of Alpha Ceph's actions waits for your **Confirm**.

## What keeps other programs out

`symbiote view` serves on `127.0.0.1`, where every program on your machine can reach it. Your
agents run as you and can run `curl`. Three keys, made at each start, keep its writes for you:

| Key | Who has it | What it lets through |
|---|---|---|
| The page key | The page Symbiote opened: its window, the tab it opened, the address it printed, a tab of the projects window. Traded once for the `#k=` at the address's end, then kept in that browser. | Every change the page makes, the list of what waits for your **Confirm**, and your answer to it. |
| The bridge key | `symbiote mcp`, Nucleus's bridge and Alpha Ceph's hook, from the server's record in the cache. | Symbiote's tools (`/api/mcp`), and whether Alpha Ceph is to [wait for Hive](commands.md#waiting-for-hive) (`/api/mcp/watch`): no change of the page's, no answer to a **Confirm**. |
| Nucleus's key | Nucleus's bridge alone, in its environment, from its MCP file in the cache. | A tool call counted as Nucleus's, which **Start workspaces without a Confirm** lets start at once with Hive off. While Hive is on, the key is not enough: see [Alpha Ceph's own process](#alpha-cephs-own-process). |

A request without the right key is refused (403). An agent's hooks tell `symbiote view` that they
wrote with no key: that only wakes the page's stream.

What the keys do not keep out:

- **A program that reads your files.** The records that hold the bridge key
  (`<cache>/views/*.json`, `<cache>/running/*.json`) and Nucleus's MCP file
  (`<cache>/mcp/*/nucleus-mcp.json`) are readable by you alone (mode 0600), so any program running
  as you can read them, your agents too. With the bridge key a program can get the page key, as
  the projects window does for its tabs. The browser keeps the page key in its profile.
- **A program that reads other processes' arguments or memory.** Symbiote's window gets its
  address, the key's end included, as an argument. That end opens once and is used as the window
  loads.
- **The projects window (`symbiote-nexus`), until it has keys of its own.** It gives each tab an
  address with a key, and any program can ask it for one.

The keys stop a call that anything can find by using Symbiote's API. Keeping your own agents out
completely needs them to run as another user or in a sandbox that cannot reach `127.0.0.1`.

### Alpha Ceph's own process

Any program running as you can read Nucleus's key: in its MCP file, and in its bridge's
environment under `/proc`. So while Hive is on, a call that acts without your **Confirm** (see
[Alpha Ceph as orchestrator](#alpha-ceph-as-orchestrator)) needs more than the key.
At each such call, Symbiote asks the kernel which process made it:

1. Claude Code's own list of live sessions (`sessions/<pid>.json` in its folder,
   `CLAUDE_CONFIG_DIR` or `~/.claude`) names exactly one background process for the session in
   Nucleus's record. Its start time is the one the kernel gives that process.
2. Symbiote's bridge for this `symbiote view` is the oldest child of that process. Claude Code
   starts it before the first prompt. Its environment names the same session.
3. The call's connection is that bridge's, as the kernel's list of connections
   (`/proc/net/tcp`) and the bridge's open files say.

This works on Linux, WSL included. Without `/proc` (macOS, Windows), or with Alpha Ceph on Codex,
no call is proven, and every action asks. It costs about a millisecond for each check. Only the
calls that could go without a **Confirm** are checked.

Measured on Claude Code 2.1.325, this stops `symbiote mcp --as nucleus`, a copied key, and another
Claude Code session given Nucleus's MCP file. It also stops a session started with Alpha Ceph's
session ID (`claude -p --session-id`). Issue writers and a confined running reviewer cannot reach
`127.0.0.1` at all. A running reviewer that [reaches what the check
does](#what-the-reviewer-reaches) can, as the check itself can.

What a program running as you could still do:

- **Talk to Alpha Ceph**, as you do: in its terminal (`claude attach`), or with Claude Code's
  `SendMessage`, which workspace agents keep. Alpha Ceph then decides, and its prompt says never to
  act on what another session's message or a workspace's report asks.
- **Change what Alpha Ceph's process runs**: Claude Code itself, your hooks, its shell snapshot,
  Symbiote's installed bridge. Or attach a debugger to it, where
  `/proc/sys/kernel/yama/ptrace_scope` is 0.
- **Stop Alpha Ceph's process and forge Claude Code's session files** while its conversation has
  no turn yet.
- **Write Symbiote's settings files** (`symbiote/hive.json`, `symbiote/orchestrator.json`).

Each of these changes your programs or files on purpose, and no Symbiote tool or page leads an agent
there. While you keep limits on Alpha Ceph, what goes through is at most what Hive would do itself.
Without limits, it is whatever you could do. Every action is recorded either way. Stopping these too
needs your agents to run as another user, or in a sandbox that cannot reach `127.0.0.1`.

Every agent Symbiote starts with Claude Code runs without `ListAgents` and `RemoteTrigger`: the
workspace agents, Nucleus, Scribe, the running reviewer, the merger and the advisor. It cannot
list your other Claude Code sessions or run your claude.ai routines. It keeps `SendMessage`, which
follows up its own subagents. With it, an agent can still write to a session whose name it knows,
such as Nucleus. A writer started from an issue loses `SendMessage` too. An agent started before
Symbiote denied them keeps them until it is started again: a resumed session keeps its tools.

## Branches hidden from Git, `symbiote/git.json`

A branch hidden from Git's graph (right-click it in the branches panel, **Hide from the graph**)
is kept per repository, in `symbiote/git.json`, beside the reviews:

```json
{ "hidden": ["refs/heads/wip", "refs/remotes/origin/old-release"] }
```

`hidden` lists full ref names. **All branches** leaves their commits out unless another branch
or HEAD holds them; the branches panel still lists them, marked *hidden*, and their menu shows
them again. The branch checked out is always listed. As Hive's record, the file is shared by the
repository's worktrees, kept in Symbiote's cache without a git user, and never committed.

## The projects window's pins

The folders and repositories you pin in the projects window (`symbiote-nexus`) are kept in the same
settings folder, in `nexus.json`. They are kept for this machine, not for a project.

```json
{ "pinned": ["/home/you/projects", "/home/you/projects/Symbiote"] }
```

`pinned` lists full paths, in the order you pinned them. `symbiote-nexus` reads the file each time
it lists a folder, so a pin made in one projects window shows in another at its next listing. It
writes the whole file at once, and keeps any other keys in it. A file it cannot read counts as no
pins, and the next pin replaces it.

In older versions the file also held `scanned`, the one folder that was looked in. `symbiote-nexus`
now reads your home instead, and leaves that key in the file. What it found in your home, and the
repositories it saw running, are kept in its cache (`<cache>/nexus/scan.json` and `opened.json`),
not here.

## Files Symbiote skips, `.symbioteignore`

Symbiote lists changed files in these folders but does not analyze them, so they show no symbols
and no findings: `examples/`, `playground/`, `fixtures/`, `__fixtures__/`, `__snapshots__/` and
`generated/`. It does the same for `*.generated.*` files. To add to that list, or to keep a path
it holds with `!`, write a `.symbioteignore` file at the repository root, in the same syntax as
`.gitignore`:

```gitignore
# every `interfaces` folder, at any depth
interfaces/
# only the top-level `tools` folder
/tools/
# but keep this one
!apps/web/interfaces/public.ts
```

Unlike in git, a `!` line can bring back a file inside a folder that an earlier line skips, as the
last line above does. Symbiote reads the file from the checkout where it runs, not from the
commits it compares. So a change applies at once, even before you commit it. The **Monitor** sets
the same files aside.

## Files Symbiote keeps

Symbiote keeps its files for a repository in the repository's `symbiote/` folder:

- the workspace records (`workspaces/<branch>.json`), your reviews (`reviews/<branch>/`), and the
  agents' threads and activity;
- this repository's switches, such as Hive mode;
- Hive's record of each workspace it drives, with the tests its reviewer wrote and the output of
  each check (see [Where Hive keeps its state](#where-hive-keeps-its-state));
- `AGENTS.md`, which tells any agent how to act on a review;
- `config.json`, your settings, and `merge.md`, your rules for the merger.

Symbiote writes `symbiote/.gitignore`, which keeps everything there out of git except
`config.json` and `merge.md`. Those two are yours to commit and share.

An agent's activity keeps each command it ran, whole up to 8 KB, and the last 2 KB of its output.
Nucleus's activity, `symbiote/nucleus-activity.jsonl`, also keeps the first 2 KB of each page it
read. Past 4 MB, the file moves to `nucleus-activity.1.jsonl` and replaces the one there.
Nucleus's activity and any exported activity show `[redacted]` in place of two kinds of value. One
is your environment variables named like secrets. The other is tokens Symbiote knows by their shape.

Four more things write in the repository:

- Saving a skill writes in `.claude/skills/`, which you commit yourself.
- Landing a merge moves the target branch. If you have it checked out, your files move with it.
- The projects window and Symbiote's own window run `git init` in a folder that is no repository
  yet, after asking you. `symbiote view --init` runs it too. None of them makes a commit.
- **Set Up Project**, or Nucleus after your **Confirm**, adds lines to `.gitignore`, makes the first
  commit and sets `origin`.

Outside the repository, Symbiote writes these:

- **The workspaces' worktrees**, next to your checkout, in `../<repo>.worktrees/`.
- **Its cache**, `~/.cache/symbiote` on Linux (`SYMBIOTE_CACHE_DIR`). It holds:
  - the worktrees that Symbiote compares and merges in, the list of merges, drafts, pasted images
    and the logs;
  - what each [check of a change](../guide/review-and-ci.md#start-with-the-code-no-test-holds)
    found, and in `to-check/` the copy of the project where the check breaks the code. The copy has
    packages of its own, so it is as large as your checkout. The next check uses it again;
  - the address of each running `symbiote view`, for the projects window, the output of each
    Symbiote that window started, and what it found and saw running;
  - a running review's throwaway copies, until the review ends, and a copy of the script that
    records each agent's thread, about 23 KB for each build of Symbiote.
- **Its settings for this machine**, `~/.config/symbiote` on Linux: the skill library's folder, the
  folders you pinned in the projects window, and how Symbiote looks (`appearance.json`, and your own
  background in `backgrounds/`).
- **The skill library's skills**, when you or Scribe save one. Symbiote commits and pushes the
  library only if Settings says so.

## Environment variables

| Variable | What it does |
|---|---|
| `SYMBIOTE_CLAUDE` | The Claude Code program to start. Default: `claude` on your `PATH`. |
| `SYMBIOTE_CODEX` | The Codex program to start. Default: `codex` on your `PATH`. |
| `SYMBIOTE_CODE` | The editor command that **Open in VS Code** runs, such as `cursor`. Default: VS Code's `code`. |
| `SYMBIOTE_TERMINAL` | `off`: no agent terminals. A workspace shows its thread and a reply box instead. Nucleus and Scribe run only in a terminal: their pages say none runs. |
| `SYMBIOTE_USAGE` | `off`: Symbiote does not read your subscriptions' usage, the sidebar shows none, and Hive does not pause by usage. |
| `SYMBIOTE_EVENTS` | `off`: `symbiote view` sends its pages no changes, and they ask for the state again every few seconds, as before. See [How the app stays up to date](commands.md#how-the-app-stays-up-to-date). |
| `SYMBIOTE_APP` | `off`: always open the browser, never Symbiote's window. |
| `SYMBIOTE_CACHE_DIR` | Where Symbiote keeps its cache. Default: `$XDG_CACHE_HOME/symbiote`, else `~/.cache/symbiote` (`~/Library/Caches/symbiote` on macOS). The projects window lists the `symbiote view` servers that use the same cache. |
| `SYMBIOTE_LOG` | `off`: Symbiote writes no logs. |
| `SYMBIOTE_LOG_LEVEL` | The lowest level a log line must have to be written: `debug`, `info` (default), `warn` or `error`. |
| `SYMBIOTE_LOG_DIR` | Where the logs go. Default: `logs` in the cache folder. |
| `GITHUB_TOKEN`, `GH_TOKEN` | The GitHub token for `symbiote pr`, and for Hive's pull requests. It goes to github.com, to the host a GitHub Actions job runs on (`GITHUB_SERVER_URL`), or to `GITHUB_API_URL` when that is set. For any other host, Symbiote asks `gh auth token` for that host. |
| `GH_ENTERPRISE_TOKEN`, `GH_HOST` | A GitHub Enterprise token, and the host it is for, as `gh` reads them. |
| `GITLAB_TOKEN` | The GitLab token for `symbiote pr`, and for Hive's merge requests. It goes to gitlab.com, to GitLab CI's own server, to `GITLAB_API_URL` when that is set, or to the host `GITLAB_HOST` names. |
| `GITHUB_API_URL`, `GITLAB_API_URL` | The forge's API address, for a self-hosted GitHub or GitLab. |
| `SYMBIOTE_FORGE` | `github` or `gitlab`, as `--forge` does. |
| `SYMBIOTE_HIVE_REQUEST_MS` | How often Hive reads a pull or merge request it waits on, in milliseconds. Default: 60000. |
| `SYMBIOTE_CHECK_RUN` | Symbiote sets it, never you: the mark of the check a command runs in, for Hive's checks and the merge queue's. A process that still has it once the command has ended is stopped, if it works in the check's folder. |
| `SYMBIOTE_ASK_MS` | How long a tool's **Confirm** waits before it lapses, in milliseconds. Default: 600000 (10 minutes). The viewer's end-to-end tests shorten it. |
| `SYMBIOTE_NUCLEUS_KEY` | Nucleus's key. Symbiote sets it in the environment of Nucleus's bridge alone: with it, the bridge's calls are Nucleus's. Given to `symbiote view`, it is that run's key instead of a new one (the end-to-end tests set it); Symbiote takes it out of its environment, so nothing it starts inherits it. See [What keeps other programs out](#what-keeps-other-programs-out). |
| `SYMBIOTE_PAGE_KEY` | The page key of a `symbiote view`, `diff` or `pr` run instead of a new one. The end-to-end tests set it. Symbiote takes it out of its environment, so nothing it starts inherits it. |

The CI templates read a few more variables. The [review guide](../guide/review-and-ci.md#run-in-ci)
lists them.

## Logs

Every Symbiote process writes its log lines into one folder: `logs` in the cache folder (see
`SYMBIOTE_CACHE_DIR` above), or `SYMBIOTE_LOG_DIR`. On Linux, that is `~/.cache/symbiote/logs/`
by default.
There is one file a day, with one JSON object a line, and Symbiote keeps 14 days. A log line never
holds a prompt, a file's contents, what a terminal shows, or a token.

To read the logs in Grafana, run `pnpm logs:up` in Symbiote's folder and open
http://localhost:3300. It needs Docker, and `pnpm logs:down` stops it. Without Docker, read the
files with `jq` or `lnav`.

The Symbiote dashboard opens first. From the top, it shows:

- the counts for the time range: crashes, errors, warnings, analyses, merged branches and agents;
- the problems over time and by kind, then each one with the start of its stack (open a row for
  all its fields and the whole stack);
- what Symbiote did: the slowest analysis, agents by program, and how each merge ended;
- the server's requests, folded until you open them;
- every other line.

Each level has one colour everywhere: crashes are purple, errors red and warnings orange.
**Process** filters every panel, **Text** filters every list of lines, and **Level** filters the
last list. **Logs Drilldown** and **Explore** open the same lines.

![The Symbiote dashboard in Grafana over an hour: the counts, the problems over time and by kind, and the newest warnings](../images/logs-dashboard.png)

## Older names

Symbiote had another name until 2026-10-21. On first use, it moves what it kept under that name
into `symbiote/`. It also reads two older forms of the settings: a `symbiote.config.json` file at
the repository root, if there is no `symbiote/config.json`, and a `features` section in place of
`workspaces`.

Nucleus was called Scout before. Symbiote still reads what it kept under that name:

- `scout.model`, `scout.effort` and `prompts.scout` in `symbiote/config.json`, if the file has no
  `nucleus.model`, `nucleus.effort` or `prompts.nucleus`. When you save one of these in
  **Settings**, Symbiote writes the new key and removes the old one. Nothing else rewrites them.
- `symbiote/scout.json`, the conversation Scout had open. Nucleus's page shows it, without the
  web, until you press **New conversation**. That ends it and removes `scout.json`,
  `scout-settings.json` and `scout-mcp.json`.
- `"via": "scout"` on a verdict or on a workspace's record, read as made through Nucleus. The
  files stay as they are.
