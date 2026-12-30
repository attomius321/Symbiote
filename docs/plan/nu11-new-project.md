# NU11 — Set up a new project from the app

[Index](../PLAN.md) · [Journal](../journal/nu11-new-project.md)

**Status:** built (2026-12-30), on branch `milestone/nu11-new-project` (from `main` at `ec2d6587`),
waiting for the person's OK to merge.

**Problem** (the person: "on a new folder, nothing works, because the app expect a git..we need a
way to set up a new git project from the app, if the folder is not already a git repo. Nucleus
should be able to do this. Check if he have access to git commands and other commands needed to
start a git repo"). The projects window runs `git init` in a plain folder after a question (NX6,
decision 928). The repository it opens then has no commit, and nothing in the app works from there.

Each page of a repository with only a `.git`, on `main`'s build:

| Page | What it says | Where it sends the person |
|---|---|---|
| Overview | "No Open Workspaces" | New Workspace |
| New Workspace | "No Branch to Start From": start from a commit, in Git | Git |
| Git | "No Commits Yet" | nowhere; with no file there is nothing to stage, so nothing to commit |
| Monitor | an error in red: "no commit to read at HEAD: commit something first" | nowhere |
| Issues | "No Remote Named origin" | nowhere |

**Nucleus has no command that starts a repository.** 17 commands asked of its built gate
(`dist/nucleus-hook.js`):

| Refused | Allowed |
|---|---|
| `git init`, `git init -b main`, `git add -A`, `git commit`, `git remote add`, `git remote -v`, `git push`, `git config user.name`, `git status`, `gh repo create`, `gh auth status`, `touch`, `echo >`, `mkdir` | `git --no-optional-locks status`, `gh repo view`, `git ls-remote origin` |

That is by design (decisions 236, 598, 917): it acts through Symbiote's tools, on the person's
Confirm. No tool sets up a repository.

Symbiote's log of the person's own new project that day: the projects window was closed after 6 s,
Claude Code was asked for `git init` and `gh repo create`, the project opened 73 s later, and
Nucleus failed three times: "Workspace not trusted. Run `claude` in … once and accept the trust
prompt, then retry". So a new folder has a second wall, Claude Code's trust.

`symbiote view` in a plain folder prints "not inside a git working tree" and no way out. The nexus's
bare `git init` makes `master` where `init.defaultBranch` is not set (git 2.43).

**Goal**: from a folder with no git to a repository workspaces can start in, without leaving the
app, by hand or by asking Nucleus: the first commit, and a GitHub repository if wanted. Nothing is
committed, created or pushed before the person has seen exactly what. A repository with a commit is
drawn and answered as today.

## What is set up (`packages/cli/src/repo-setup.ts`)

One service in `symbiote view`, called by the page and by Nucleus's tool.

- **Read** (`GET /api/setup`): the branch; whether there is a commit; the files the first commit
  would hold (count, weight, the first 500); what is left out and why; the `.gitignore` lines that
  leave it out; who commits (`git var GIT_AUTHOR_IDENT`, git's own rule), or that git does not know;
  `origin`'s address without its credentials. `id`: a hash of the branch, the files, the lines and
  `origin`.
- **Left out of the first commit**, each with a `.gitignore` line, written only for what is there:
  dependencies and caches (`node_modules/`, `.venv/`, `venv/`, `__pycache__/`, `.next/`, `.nuxt/`,
  `.turbo/`, `.gradle/`, `.DS_Store`, `Thumbs.db`), secrets (`.env`, `.env.*` but its example,
  sample and template, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa`, `id_ed25519`, `id_ecdsa`,
  `.netrc`), repositories inside this one, files over GitHub's 100 MB. What a `.gitignore` leaves
  out already is not said again. `dist/` and `build/` are not guessed at.
- **An empty folder** gets an empty first commit (`--allow-empty`): no README is invented.
- **GitHub** (`GET /api/setup/github`, asked apart: it is a network call): the account the token is
  for (`GITHUB_TOKEN`, `GH_TOKEN` or `gh auth token`, as everywhere), or why there is none.
- **Done** (`POST /api/setup`, the page's key): `{ id, message?, github?: { name, visibility }, push }`.
  In order: the `.gitignore`, the commit, the repository, `origin`, the push. A step done stays done:
  the answer says what was done and which step failed in git's or GitHub's words, and asking again
  does the rest. Refused with 409 when the folder is no longer what `id` was read from.
- **`origin` there already** (a repository made with `gh repo create`): nothing is created; the
  commit is pushed to it.
- The new repository is private unless asked public; `origin` is its ssh or https address as `gh` is
  set for the host.

## Set Up, a page (`/setup`)

As New Workspace is: the first commit in its pane (message, files, what is left out), GitHub in the
inspector (a switch, the name, private or public), one filled button. A page that needs a commit
says so and links there: the Overview (both modes), New Workspace, Git, Monitor. Issues links there
when there is no `origin`.

## Nucleus's tool, `set_up_repository`

`{ message?, github?: 'private' | 'public', name?, push? }`, through the same service. It always
waits for the person's Confirm: not in the orchestrator's groups (NU10), not under Nucleus's start
setting (NU8). Its words say every effect: the files' count, what is left out, the repository's name
and visibility, the push. The Confirm holds the `id` the words were made from. Listed only while a
commit or `origin` is missing. `overview` says what is missing. The gate is not changed.

## Trust

Nucleus's page (and Scribe's) reads Claude Code's trust as Hive does (decision 1097) before it opens
one. Not trusted, it says so and offers "Open Claude Code Here": `claude` in Symbiote's terminal, in
that folder, whose own question the person answers. Symbiote answers nothing (828) and writes
nothing of Claude Code's (1097). Once trusted, the terminal closes and Nucleus opens.

## The projects window and the command

- `git init` makes `main` unless the person set `init.defaultBranch`.
- Its question and its inspector say that Symbiote then offers the first commit.
- `symbiote view` in a plain folder says how to go on: `git init`, or `symbiote-nexus`.

## Verification

1. **Tests first**: the plan of a first commit on real repositories (empty, files, dependencies,
   secrets, a nested repository, a file over 100 MB, staged files, a `.gitignore` there already, odd
   names); each step and its failure, GitHub a mock API and `origin` a bare repository; the folder
   changed since; the tool's words, its Confirm in Hive mode; trust.
2. **Nothing else changes**: with a commit and an `origin`, the tool list and `overview` byte for
   byte; the gate's tests untouched.
3. **e2e**: a new folder to a started workspace, through the page; the projects window's question.
4. **Every page of a new repository**, before and after, both themes.
5. **Cost**: the read of a folder with 20,000 files.

**Risks**

| Risk | Mitigation |
|---|---|
| A secret is committed and pushed | Left out by name, shown before; private by default; the files are listed |
| A folder is published by mistake | The switch is off until the person turns it on; Nucleus's ask says "public" |
| A folder with a huge untracked tree | `git ls-files` does not go into what is left out; the list shown is cut at 500 |
| The person's yes is for another folder state | `id`, checked again before the first write |

**Order**: core and the service, the tool, the page, trust, the nexus and the command.

## Milestones

| # | Milestone | Output |
|---|---|---|
| NU11a | The first commit's plan and the service | core, forge, `/api/setup` |
| NU11b | Nucleus's tool | `set_up_repository`, `overview` |
| NU11c | The page | `/setup`, the pages that link to it |
| NU11d | Trust | Claude Code's question in Nucleus's page |
| NU11e | The nexus and the command | `main`, the words |

**Proposed decisions**:

| # | Question | Decision | Why |
|---|---|---|---|
| 1340 | How Nucleus starts a repository | **Through Symbiote's tool `set_up_repository`; its gate stays read only** | Decision 236: its shell changes nothing; a tool has checked steps and one Confirm, five opened git and `gh` commands would not |
| 1341 | When the tool goes without a Confirm | **Never**: not in Hive mode, not by NU8's setting | It publishes a folder in the person's name, once in a project's life |
| 1342 | What the first commit holds | **Every file but dependencies, secrets, inner repositories and files over 100 MB, by `.gitignore` lines shown first** | `git add -A` on a new folder commits `node_modules` and `.env`; a pushed secret is not taken back |
| 1343 | An empty folder | **An empty commit** | A workspace needs a commit, not a file; Symbiote invents no README |
| 1344 | The folder changes between the yes and the act | **Refused, shown again** (`id`) | An ask may wait 24 hours (994) |
| 1345 | How a GitHub repository is made | **GitHub's API with the token Symbiote uses already; private unless asked; the person's own account** | No new login; `gh` itself is not needed when a token is set |
| 1346 | `origin` there already | **Push to it, create nothing** | The person's own case: `gh repo create` run elsewhere |
| 1347 | A step fails | **What is done stays; said by step; asked again, the rest is done** | A commit is not undone because a name is taken on GitHub |
| 1348 | Where it is in the app | **A page, `/setup`, linked from each page that needs a commit** | Five pages end there today; one place answers all |
| 1349 | Claude Code's trust | **Its own question, in Symbiote's terminal, answered by the person** | Nucleus failed three times in the person's case; 828 and 1097 hold |
| 1350 | The nexus's branch | **`main` unless `init.defaultBranch` is set** | git 2.43 makes `master`; GitHub's default is `main` |
| 1351 | A plain folder from the terminal and from the app's start page | **`symbiote view --init`, within the projects window's guards (928); the start page's Run git init is that** | The start page showed the CLI's refusal and Try Again; one command serves both, and one set of guards serves all three |

**Not in NU11 (later)**: a GitLab project made; a GitHub organization's repository; `origin` added by
address; Nucleus setting up another folder than its own; git's name and email asked in the page.

## As built

What differs from the plan:

- **The app's own start page was a third wall**, not in the plan. Symbiote's window started from the
  desktop opens a folder through `symbiote view`, and said "Not inside a git working tree" with **Try
  Again**. It now offers **Run git init**, through `symbiote view --init` (1351). `src/init.ts` of the
  nexus gives both its guards and its `git init`.
- **`symbiote view` in a plain folder** names `symbiote view --init`, not `git init` or
  `symbiote-nexus`: one line that does it.
- **A late yes** needed a change in the asks themselves. A lapsed ask is prepared again before it is
  done (994), so its words could be another folder state's than the ones the person said yes to.
  `Prepared.holds` is the state the words were made from; with another, nothing is done.
- **The nexus's inspector** keeps its words; its question says that the Overview offers the first
  commit.
- **Git's uncommitted files** had a focus ring cut at the list's edge. The page checks found it as
  they took in the pages without a commit, and it is fixed here.

Where it is: `core/src/setup.ts` (types), `core/src/git/first-commit.ts`, `forge/src/github.ts`
(`createRepository`), `cli/src/repo-setup.ts`, `mcp-setup.ts`, `view-init.ts`,
`viewer/src/setup/`, `nucleus/Conversation.tsx` (`TrustFirst`).

## Results

- **Nucleus's way, whole**: a plain folder of 20 files with a `node_modules` and a `.env`,
  `symbiote view --init`, `set_up_repository` asked over `symbiote mcp`, the Confirm. Nothing was
  committed before it; 192 ms after it the commit, the repository (a fake GitHub) and the push (a bare
  repository) were done, and `.env` was in neither. The tool was then no longer listed.
- **20,000 files**, 5,000 more in `node_modules`: the page's read 0.5 s, the three steps 2.4 s.
- **Every state of the page**, and the five pages that lead to it, looked at in both themes.
- Tests: the [journal](../journal/nu11-new-project.md).
