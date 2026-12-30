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
