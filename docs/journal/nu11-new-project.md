# Journal: NU11 — Set up a new project from the app

[Index](../JOURNAL.md) · [Plan](../plan/nu11-new-project.md)

## NU11 spike — a repository with no commit, and what Nucleus may run (2026-12-30, branch `milestone/nu11-new-project`)

`main`'s build (`ec2d6587`) served on two folders: one with only a `.git` (`git init -b main`), one
with no git. Seven pages of the first read and screenshotted; 17 commands put to Nucleus's built
gate; Symbiote's log of the person's own new project that day.

**Learned**:
- **The pages send the person round in a circle.** The Overview offers New Workspace, New Workspace
  says to start from a commit in Git, Git says "No Commits Yet". Git's page commits what is staged,
  and an empty folder has nothing to stage: from the app the first commit cannot be made at all.
- **The gate refuses all that starts a repository** (`git init`, `add`, `commit`, `remote`, `push`,
  `gh repo create`): 14 of 17 refused. `git status` too, without `--no-optional-locks`; its reads are
  as NU9 left them. No tool of Symbiote's sets up a repository.
- **A new folder has a second wall.** Nucleus failed three times with Claude Code's "Workspace not
  trusted" before the person quit the app. Hive has read that trust since HV7a; Nucleus's page only
  showed the refusal, after the start failed.
- **`git init` alone makes `master` here**: git 2.43 with no `init.defaultBranch`. The person's own
  command was `git init -b main`.
- `gh` keeps its protocol per host: `gh config get git_protocol` says `https`, with `--host
  github.com` it says `ssh`.

## NU11 — a new project set up, by hand and by Nucleus (2026-12-30, branch `milestone/nu11-new-project`)

The service, Nucleus's `set_up_repository`, the page and the links to it, Claude Code's trust, and
`git init` from the projects window, the app's start page and `symbiote view --init`.

**Learned**:
- **The same wall stood in three places.** The projects window made a repository, the app's start page
  and the terminal only refused. The start page shows whatever `symbiote view` says last, so one option
  of the command opened both.
- **A lapsed ask is prepared again before it is done**, and its words can change with it. For a
  verdict or a start that is right. For a first commit it would commit files the person had never been
  shown, up to 24 hours later. The ask now holds the state its words were made from.
- **Claude Code's trust is known only when its settings file can be read.** With no `.claude.json`
  the page says nothing of trust and Nucleus starts, or fails with Claude Code's words, as before.
- **A page nobody had checked had an old defect.** Git with uncommitted files was in none of the
  shared page checks. In them, a file's button had its focus ring cut at the list's edge.

**Verification**:
- Tests first, red for the right reason: the first commit's plan, the service, the tool, trust,
  `git init` on `main`, `--init`. The start page's browser test was written with its code.
- `pnpm check`'s parts pass; 5,393 unit tests, 14 skipped.
- Browser tests: the viewer's 717 of 719, the nexus's 41 of 41, the app's window among them. The two:
  ⌘K's rows read a pixel apart, not again in 8 runs, here or on `main`; the contrast of To Check's
  **Stop** in light, 4 of 40 runs here and 2 of 40 on `main`. Neither is on a page changed here, and
  the cause of neither was looked for.
- The whole way by an agent's tool call and a Confirm, on 20 files and on 20,000 (the plan's Results).

**Not verified**:
- No real GitHub repository was made: GitHub was a fake one, `origin` a bare repository.
- No real Claude Code was asked for its trust, and no real Nucleus called the tool: a stand-in and
  `symbiote mcp` did.
- The browser tests ran on Chromium 1248. Playwright 1.65.1 wants 1255, which this machine has not.

**Not done**: what the plan leaves for later. Starting a workspace in a folder Claude Code does not
trust still asks for `claude` in a terminal; Nucleus's page opens it.

Merged into main (2026-12-30).
