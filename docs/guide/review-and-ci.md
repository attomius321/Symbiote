# Review changes as a graph

Symbiote shows a change in two ways: its files with their diffs, and a graph of the code it touched.
The graph shows what the change does to the rest of the code. This guide covers both, the findings,
reviewing a branch or a pull request, and running Symbiote in CI.

Three words come back everywhere:

- A *symbol* is a named piece of code: a function, a class, a method or a type.
- A *finding* is a change that Symbiote thinks is risky. It is an *error*, most likely a bug; a
  *warning*, which may be one; or a *note*, worth a look.
- A *workspace* is a task you gave to a coding agent, such as Claude Code, on a branch of its own
  (see the [workspaces guide](workspaces.md)).

Symbiote reads TypeScript, JavaScript, CSS and SCSS. Other files show as diffs, without a graph.

## Open a change

Start Symbiote in the repository with `symbiote view`, then pick the way that matches what you want
to review. *Git* is the app's page of commits and branches: click it in the sidebar, or press `g`
while no change is open.

- **A workspace's branch**: open the workspace and click **Review** in its toolbar.
- **Any other local branch**: on Git, right-click the branch in the column on the left and pick
  **Review**. For a branch that is only on the remote, check it out first.
- **A pull request or a merge request**: run `symbiote pr <number>`. See
  [Review a pull or merge request](#review-a-pull-or-merge-request).

These three are *reviews*: you can comment, and finish with a decision. Three other ways only show a
change:

- **Your branch against another**: run `symbiote view main` in the repository. To print the same
  comparison in the terminal, run `symbiote diff main`.
- **One commit**: on Git, select the commit and click **Review This Commit** in its details.
- **Two commits**: on Git, select one commit and press `x`. Click the other one, then press Enter or
  click **Compare**. The older commit is the base.

Symbiote compares a branch with the commit where it left the other branch, as a pull request does.
In a review of a workspace, the other branch is the one it started from, unless you picked another
under **Since …** on the workspace's page. A branch without a workspace is compared with the default
branch.

Each comparison has its own address in the app, so you can reload it. A bookmark of it works while
this `symbiote view` runs. To use it later, start `symbiote view` with the same `--port` each time.

A change opens on its page **Files**. To switch to its other page, **Graph**, and back, press `g` or
use the switch in the toolbar, the strip at the top.

At the left of both pages, where the sidebar was, stands the change's list. Two tabs at its top pick
what it lists: **Files**, the changed files, or **Changes**, the changed symbols. Press `[` to hide
the list, and again to show it. The arrow at the start of the toolbar goes back to the page you came
from.

## Read the files

The list has every file the change touches: its name, its folder, and the lines added and removed.
Files without symbols, such as Markdown, JSON or images, are listed too. Under a file are its
findings and your comments on it. Click a finding or a comment to go to its line. The diff shows a
finding's words on that line too.

The riskiest files come first, and a change opens on the first one:

1. files with findings, the worst first;
2. other code;
3. tests;
4. everything else, such as docs and configuration.

In each group, files keep their path order. If you open a change that Symbiote has not analyzed yet,
the list is in path order at first, and the first file by path is open. When the analysis is done,
the list takes the order above, and the file you are reading stays open.

Click a file, or press `j` and `k`, to see its diff, as git makes it. Unchanged lines are folded to
three around each change. Click a fold to open it. To open the file in VS Code at its first change,
press `o`. To open one line there, Ctrl+click it.

In a review, click a line to write a comment under it, and press Ctrl+Enter to add it. Until you
finish the review, **Edit** and **Delete** beside the comment change it. A comment on a line inside
a function, a class or another symbol is about that symbol: the **Graph** page shows it in the
symbol's details. A comment on any other line, such as a line of a Markdown file, is about that line
only.

To go from a line to its symbol in the graph, click the line and press `g`. In a review the click
opens a comment box, so press Esc first. **Graph** then opens with that symbol selected. To go from
a symbol to its lines, select it on **Graph** and press `g`, or click **Show in the file** in its
details. **Files** then opens at the symbol's first changed line. For a removed symbol, that is its
first deleted line. With nothing selected, `g` goes back to the file you were reading.

## Read the graph

![A change's graph with its list hidden: a removed function between the one that called it and the two it used. Beside it, its details: the finding, its code, a comment box, what calls it, what it called and its signature](../images/review-detail.png)

### What the change is for

Above the graph, a summary says what the change is for and where to start:

- **What the branch does.** For a workspace, these are the title and first sentences of its brief,
  the task you gave the agent. **Show the brief** shows all of it. For a pull request, it is the
  title and description. Otherwise, it is the first line of each commit message.
- **What it touches.** The summary counts the functions, types and other symbols the change edits,
  and counts its tests separately. It also counts the unchanged code that calls or uses them.
- **Check first**, the worst error or warning. Click it to select its symbol. If there is neither,
  one line counts the notes.

The arrow at the summary's end folds it to one line. Your browser remembers the choice.

### The cards and the lines

The graph draws a box for each file, with a card for each symbol that matters. In a stylesheet, the
symbols are its rules and variables.

- **A card** gives a symbol's name and signature. A word says how the symbol changed: **Added**,
  **Removed**, **Edited**, or **Moved** to another file. A card without a word has not changed. It
  is there because it calls or uses a changed symbol, or because a changed symbol calls or uses it.
- **A finding's sign** stands before the word: a red circle for an error, a yellow triangle for a
  warning, an "i" for a note. If the card has several findings, the sign is the worst one's, and a
  number counts them.
- **A line** is a call or another use. Its arrow points at the symbol that is used. A green line is
  a use added in this branch, and a dashed red one is a use removed. A grey line was there before,
  and a thick one goes from one app or library of the repository to another.
- **A reviewed symbol** has a check on its card, and its words turn grey.

**Show**, at the graph's bottom right, says what the lines mean and chooses what is drawn:

- **Unchanged code**, on at first, draws the cards without a word.
- **Type uses**, off at first, draws dotted lines where code only names a type, for example for a
  parameter. The selected symbol's are drawn in any case.
- **Small map**, off at first, draws the whole graph in a corner. Drag in it to move the view.

Only the repository's own code is drawn. The packages a symbol calls are named in its details.

### A symbol's details

Click a symbol, or press `j` and `k` to go through the changes. Its details open in the *inspector*,
the pane at the right:

1. what the symbol is, and its findings;
2. its code, a diff of only that symbol, with **Show all** after 80 lines;
3. **Reviewed**, and in a review the comment box;
4. **What calls it** (for a type, **What uses it**) and **What it calls or uses**;
5. its signature;
6. the packages it calls, with the calls the branch added or dropped, such as "Now calls `rmSync`",
   and how many calls Symbiote cannot trace, for example through an `any`.

Click a symbol's name in the fourth part to go to that symbol. To come back, click **Back** at the
top of the details, or press Alt+←. To open a use in VS Code, point at its row and click the arrow
at the row's end. Rest the pointer on a name that is cut short to read it whole. A symbol the graph
does not draw now is marked "not drawn", or with a crossed-out eye if the row has no room for the
words.

To open the selected symbol in VS Code, press `o`. To close the details, press Esc.

A changed signature shows once: the words the change removed are struck through, and the words it
added are marked. If more than half of it changed, the old and the new one show whole, one above the
other. A long signature shows only the words around its changes. **Show the whole signature** shows
all of it.

### See one symbol, or the whole change

**Graph** has two first views. If the change has an error or a warning, it opens on the worst one:
its symbol is selected, its details are open, and only the symbols it links to are drawn. Otherwise
it opens on the whole change, with nothing selected.

- **`F` (Shift+F)** goes to the whole change, and pressed again, to the worst finding. The next
  change that has an error or a warning opens on the view you used last.
- **`f`** keeps the selected symbol, and draws only the symbols it links to. Press it again to draw
  the others too. **Only its links** in **Show** does the same. It is on when the graph opens on a
  finding.

When you select a symbol, the graph brings it into view. If its name would be too small to read, the
graph also zooms in, until names are as large as the text of the diffs.

### Large changes

Large changes stay readable in these ways:

- **Many callers.** If more than 8 unchanged symbols call or use a changed symbol, or are used by
  it, they are drawn as one box, such as "390 callers · 220 files". Click **Show all** to open it.
- **Stylesheets and tests.** A stylesheet with two or more changed rules is one card, such as
  "IssuesPage.css, 62 rules, 62 added". So is a test file with two or more changed symbols. Click
  the card to show its symbols, and again to hide them. Under **Changes** such a file is one row,
  and it counts as one change to review. Its checkbox marks all its symbols reviewed.
- **The names of files.** If you zoom out far enough, each symbol becomes a plain block, and each
  file shows its name in large letters. Click a name to zoom in, or point at a file to see its path.
  A file's name is red if its worst finding is an error, and yellow if it is a warning. A number at
  a block's corner counts the findings of that symbol.
- **Search.** Under **Changes**, press `/` and type. The list keeps the symbols whose path and name
  hold every word you type.

Code outside any function or class has a card too, named after its file: "main.ts, top level", or
"tests in transitions.test.ts".

### Several projects in one repository

In a monorepo, each app or library is a *project*. If a change spans several, each one is drawn as a
frame around its files. Press `p` to show only the first project, with everything it links to. Press
`p` again for the next one, and `P` for the one before. After the last one, all of them show again.

Symbiote finds the projects from your npm, Yarn or pnpm workspaces, from Nx, and from `angular.json`
with the [Angular plugin](#framework-plugins). If the repository has none of these, each folder with
its own `tsconfig.json`, or with a `package.json` that has a name, is a project.

## Findings

A *finding* is a change that Symbiote thinks is risky: an error, a warning or a note. Each one links
to its symbol and to the symbols involved. Symbiote prefers to miss a finding rather than report a
wrong one. The command line and CI call a note `info`.

| Finding | What it means | What to do |
|---|---|---|
| `removed-still-referenced` | A removed symbol is still used by code that is there after the change. | Update or remove the code that still uses it, or keep the symbol. |
| `orphan-added` | A new symbol is used nowhere. | Check that the code that should call it does, or remove it. |
| `signature-changed` | A symbol's signature changed, such as its parameters or its return type, and other code uses it. | Check its users, above all those the change did not update. |
| `exported-api-changed` | A symbol that a published package exports was removed, is no longer exported, or its signature breaks. | Treat it as a breaking change for the package's users. |

What decides the level:

- `removed-still-referenced` is an error, except in two cases where it is a warning. In the first,
  only untyped code (JavaScript or `any`) still uses the symbol. In the second, the symbol is a CSS
  class, a custom property or keyframes.
- `orphan-added` is a warning. It is a note if the package's entry point exports the symbol, or if
  it is a default export.
- `signature-changed` is a warning if code in another file uses the symbol, the change may break
  that code, and the change did not update it. Tests do not count. Otherwise it is a note.
- `exported-api-changed` is a warning.

The inspector counts the change's findings: "1 warning", "4 notes". On **Graph** it shows this while
no symbol is selected. On **Files**, press `]` to show it. Click a count to go to the first of those
findings in the list.

The count leaves out the signature changes that need nothing from you: every symbol that uses the
changed one still works, or the change updated it. The list of files folds these into one row per
project, at its end, such as "61 signature changes, nothing left to update". Click the row to see
them.

Symbiote tells tests apart from product code by their path: `*.test.*`, `*.spec.*`, and files
under `test/`, `tests/`, `e2e/`, `__tests__/` or `__mocks__/`.

## Review a branch

Open the branch with **Review**, from its workspace or on Git (see [Open a change](#open-a-change)).
Read it on **Files**, on **Graph**, or on both: the two pages share your marks and your comments.

1. Read the change, and mark what you have read:
   - On **Files**, read each file's diff. Press `v` or tick **Viewed** to mark the file.
   - On **Graph**, select each symbol and read it. Press `r` to mark it reviewed, or `R` to mark
     every changed symbol of its file.
2. Comment where something is wrong. On **Files**, click a line, changed or not. On **Graph**,
   select the symbol and press `c`. To put that comment on one line, click an added or removed line
   in the symbol's diff first.
3. Click **Finish Review…** in the toolbar, on either page. The review's panel opens. Write a
   summary if you like, and pick **Comment**, **Approve** or **Request changes**. A line under the
   three says whether the branch merges cleanly.
4. Click the button at the panel's foot, which is named after what you picked.

An approval merges nothing by itself. The panel then has the button **Merge into main**, or into the
branch the workspace started from. The [workspaces guide](workspaces.md#merge) says what it does. If
you commented or requested changes, the panel has **Send to the Agent** for a workspace's branch.
For an agent without a workspace, click **Copy for the Agent** and paste the text into its chat.

**What is left to review.** The marks are for you, and you can finish without them. Press the same
key again to take a mark back. A file you mark viewed has its changed symbols marked reviewed, and a
file whose changed symbols you all reviewed is marked viewed. The foot of the list counts what you
have marked. To go to what is left, open **⋯** in the toolbar and pick **Next File Not Viewed** or
**Next Change Not Reviewed**. After new commits, review the branch again: a file or a symbol that
changed is no longer marked, and the others stay marked.

**Where the review is.** Symbiote writes it to `symbiote/reviews/<branch>/<your git email>.json`, in
your checkout. The file `symbiote/.gitignore` keeps it out of git. To share reviews with colleagues:

1. Add two lines at the end of `symbiote/.gitignore`: `!reviews/` and `!reviews/**`. Do not delete
   that file instead, because Symbiote writes it again.
2. Commit the review files yourself.

Symbiote's pages show only your own reviews, so a colleague opens the file, or has an agent act on
it. `symbiote/AGENTS.md` tells any agent how.

**On Git**, each branch you reviewed carries a badge: `✓` approved, `✗` changes requested, `…` begun
or only commented, `+2` for two commits added since your review.

You can also review the default branch. Symbiote then shows its commits that are not pushed yet. If
you approve, the review tells the agent that reads it that these commits may be pushed. Symbiote
does not push them itself.

## Review a pull or merge request

`symbiote pr 123` works with GitHub, GitHub Enterprise, gitlab.com and self-managed GitLab. It
reads the forge (GitHub or GitLab) from the `origin` remote, fetches the change's head and target
branch, and shows the same diff the forge shows.

To read the request and to post your comments, it needs a token:

- GitHub: `GITHUB_TOKEN` or `GH_TOKEN`. If neither is set, Symbiote asks `gh auth token`.
- GitLab: `GITLAB_TOKEN`.

If your repository is on a server of your own, say which one, too. For GitHub Enterprise, set
`GITHUB_API_URL` (`https://<host>/api/v3`) with `GITHUB_TOKEN`, or `GH_HOST` with
`GH_ENTERPRISE_TOKEN`, or log in with `gh auth login --hostname <host>`. For self-managed GitLab,
set `GITLAB_API_URL` or `GITLAB_HOST` with `GITLAB_TOKEN`. Without this, Symbiote sends no token
there. A token from the environment goes only to github.com, to gitlab.com, to the address you set,
or, in a CI job, to the GitHub or GitLab server that started the job.

Comment on symbols and lines as in a branch review. On **Files**, only added and removed lines take
a comment here. In **Finish Review…**, pick **Comment**, **Approve** or **Request changes**, and
click **Submit to GitHub** or **Submit to GitLab**. Your comments arrive on the pull request as one
review, each on its line. A comment on a symbol goes on the symbol's first added line, or on its
first removed line if it has none added.

Your marks and draft comments are kept for each pull request. After a push, run `symbiote pr`
again. Symbols you reviewed that did not change stay reviewed. Those that changed are marked with
an orange dot under **Changes**, and drafts follow their code to its new lines.

To see what changed since you last looked, add `--since` with the last commit of the request you
reviewed. The request's page on GitHub or GitLab lists its commits and pushes.

```sh
symbiote pr 123 --since 3c2b1a0
```

Each symbol that changed since that commit then has a sign on its card. Rest the pointer on the sign
to read whether the symbol is new or changed again. The other symbols leave the list under
**Changes**, and their words turn grey in the graph. After a rebase that changed nothing, the list
is empty. To list every symbol again, turn off **Only changes since 3c2b1a0** in **Show**.

## Run in CI

In a CI job for a pull or merge request, `symbiote pr` finds the request's number itself. With
either of these two options, it prints a summary and does not open the app:

```sh
symbiote pr --post-findings warning --fail-on error
```

- `--post-findings` posts each finding of that level or above as a comment on its line, unless an
  earlier run posted it already.
- `--fail-on` makes the command, and so the job, fail if there is a finding of that level or above.

The levels are `error`, `warning` and `info`. The two ready-made jobs below run this command for
you.

### GitHub Action

Add this workflow to your repository as `.github/workflows/symbiote.yml`:

```yaml
on: pull_request
permissions: { contents: read, pull-requests: write }
jobs:
  symbiote:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with: { fetch-depth: 0 }
      - uses: attomius321/Symbiote@main
        with:
          post-findings: warning   # empty: don't post
          fail-on: error           # empty: never fail
```

| Input | Default | What it does |
|---|---|---|
| `post-findings` | `warning` | Posts new findings at or above this level. Empty: posts nothing. |
| `fail-on` | `error` | Fails the job on a finding at or above this level. Empty: never fails. |
| `plugins` | none | Framework plugins, separated by commas, besides those in `symbiote/config.json`. |
| `project`, `depth` | `tsconfig.json`, `1` | The same as [`--project` and `--depth`](../reference/commands.md#options): the tsconfig to load, and how many steps of unchanged callers and callees to show. |
| `token` | `github.token` | Reads the pull request and posts comments. It needs `pull-requests: write`. |
| `pull-request` | the event's | The pull request's number. |
| `working-directory` | `.` | Where the repository is checked out. |
| `setup-node` | `true` | Installs Node 22 first. Set it to `false` if the job already has Node 22.12 or newer. |

`fetch-depth: 0` fetches the whole history, which Symbiote needs to find where the pull request
left its target branch. With the default `fail-on: error`, warnings such as
`exported-api-changed` are posted but do not fail the job.

The action also writes what the change touches and its findings to the run's page. Its output
`graph` is the path of the change's graph as JSON, which you can upload as an artifact. A pull
request from a fork gets a read-only token, so review it without posting: set `post-findings` to an
empty string for such pull requests. Symbiote's own [workflow](../../.github/workflows/symbiote.yml)
does that.

Symbiote reads `symbiote/config.json` from the checkout, and its `plugins` are code it runs. Use
`on: pull_request`, as above. Never run the action on `pull_request_target` with the pull
request's code checked out: that would run a fork's code with your repository's token.

### GitLab CI

Add this to your `.gitlab-ci.yml`:

```yaml
include:
  - remote: https://raw.githubusercontent.com/attomius321/Symbiote/main/ci/gitlab/symbiote.yml
```

Its `symbiote` job runs on merge request pipelines, and needs no token to read the request. The
findings appear in the merge request's Code Quality widget, GitLab's own list of a request's code
problems. To also get them as comments on their lines, add a masked `GITLAB_TOKEN` variable with the
`api` scope. Without that variable, the job posts no comments and says so in its log.

To change the job, override these variables in your own `symbiote:` job:

| Variable | Default | What it does |
|---|---|---|
| `SYMBIOTE_POST_FINDINGS` | `warning` | Posts new findings at or above this level. It needs `GITLAB_TOKEN`. Empty: posts nothing. |
| `SYMBIOTE_FAIL_ON` | `error` | Fails the job on a finding at or above this level. Empty: never fails. |
| `SYMBIOTE_PLUGINS` | none | Framework plugins, separated by commas, besides those in `symbiote/config.json`. |
| `SYMBIOTE_VERSION` | `main` | The branch or tag of Symbiote to run. |

## Framework plugins

Some frameworks call code in ways plain TypeScript cannot see: a template that calls a
component's method, or a route function the framework calls by its name. A *plugin* teaches
Symbiote one framework:

```sh
symbiote diff main --plugin angular           # Angular templates, decorators, lifecycle hooks
symbiote diff main --plugin qwik              # Qwik routes, component$ props, MDX routes
symbiote diff main --plugin ./tools/my-plugin.mjs
```

To use a plugin on every run in a repository, add it to `symbiote/config.json`:
`{ "plugins": ["angular"] }`. In CI, use the action's `plugins` input or GitLab's
`SYMBIOTE_PLUGINS`. If a plugin fails, Symbiote skips it, says so in a warning, and goes on. The
warning is not a finding, so `--fail-on` does not count it.

With `angular`, Symbiote reads templates as code:

- A method removed while its template still calls it is an error at the template's line.
- A method used only by a template, a lifecycle hook or a host listener gets no `orphan-added`.
- A component removed while a template still places it, an input renamed while still bound, or
  an output removed while still listened to is reported.
- With dependencies installed, templates also see Angular's and its libraries' components,
  directives and pipes. In CI, install dependencies before Symbiote runs.

With `qwik`, Symbiote reads Qwik 1 and 2 by Qwik's own file rules:

- What Qwik's router calls by name, such as `onGet`, `head`, `routeLoader$` and `routeAction$`,
  gets no `orphan-added`.
- A `component$`'s props are its signature. A required prop added or removed is a warning that
  names the JSX that was not updated.
- `.mdx` routes are read as templates: a component removed while a page still renders it is an
  error at that line.

To write your own plugin, implement the `TsPlugin` interface that `@symbiote/core` exports. The
[plugins plan](../plan/x1-plugins.md) describes its hooks, and
[`tpl-plugin.ts`](../../packages/core/test/helpers/tpl-plugin.ts) is a complete example.

## Stylesheets

Symbiote reads `.css` and `.scss` files as code. A reformat is not a change.

- **Symbols**: a rule (by its selector), a custom property, `@keyframes`, and SCSS's `$variables`,
  `@mixin`s, `@function`s and `%placeholders`.
- **Uses between stylesheets**: `var(--accent)` uses each definition of `--accent`, and an
  `animation` uses its keyframes. SCSS names resolve as Sass resolves them.
- **Uses from markup**: a static class name in JSX (`className`), a `classList` call or a CSS
  module's `styles.title` uses the rules that style it. So a rule's users include the components
  it affects. The Angular and Qwik plugins add their templates' classes and scoped styles.
- **On the graph**: a stylesheet with two or more changed rules is one card, one row of the change
  list and one change to review (see [Large changes](#large-changes)).

Symbiote does not read Less, indented Sass, CSS-in-JS or `<style>` blocks. Tailwind utility
classes link to nothing.

## What Symbiote reads

Symbiote reads TypeScript and JavaScript (`.ts .tsx .js .jsx .mts .cts .mjs .cjs`), CSS and SCSS.
The analysis is static: it reads the code and does not run it. To leave folders out, use a
[`.symbioteignore`](../reference/configuration.md#files-symbiote-skips-symbioteignore) file.

To use the graph in a tool of your own, run `symbiote diff main --json`. The [graph
schema](../graph-schema.md) describes what it prints.
