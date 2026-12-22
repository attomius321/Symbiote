# Review changes as a graph

Symbiote shows a change as a graph of the code it touched, so you can review what changed in
behaviour before you read lines. This guide covers a change's files, reading the graph, the
findings, reviewing a branch or a pull request, and running Symbiote in CI. A workspace's
**Review** button opens the same change: the [workspaces guide](workspaces.md) covers
workspaces, and the [README](../../README.md) explains the terms this guide uses.

## Open a change

Pick the way that matches what you want to review:

- **Your branch against another**: run `symbiote view main` in the repository. To print the same
  comparison in the terminal, run `symbiote diff main`.
- **Any local branch**: on **Git**, right-click the branch in the column on the left and pick
  **Review**. Symbiote compares the branch's newest commit with the commit where the branch left the
  default branch.
- **One commit**: on **Git**, select the commit and click **Review This Commit** in its details.
- **Two commits**: on **Git**, press `x`, click the two commits, then click **Compare**. The older
  commit is the base.
- **A pull request or a merge request**: run `symbiote pr <number>`. See
  [Review a pull or merge request](#review-a-pull-or-merge-request).

Symbiote compares a branch from the commit where it left the other branch, as a pull request
does. Each comparison has its own address in the app, so you can reload it or bookmark it.

A change has two pages, **Files** and **Graph**. To switch between them, use the toolbar or press
`g`. A change opens on **Files**. A graph JSON file opened in the app without `symbiote view`
opens on **Graph**: there are no diffs to show.

Beside both pages, the change's list takes the sidebar's place. Its **Files** side lists the
changed files, and its **Changes** side the changed symbols. Press `[` to hide the list. The arrow
at the start of the toolbar goes back to the page you came from.

## Read the files

The list has every file the change touches: its name, its folder, and the lines added and removed.
Files the graph has no symbols for, such as Markdown, JSON or images, are listed too. Under a file
are its findings and the comments on it. Click one to go to its line, where a finding's words
stand too.

The riskiest files come first, and a change opens on the first one:

1. files with findings, the worst first;
2. other code;
3. tests;
4. everything else, such as docs and configuration.

In each group, files keep their path order. While Symbiote is still analyzing the change, the
list is in path order. When the graph is ready, it reorders, and the file you have open stays
open. Click a file, or press `j` and `k`, to see its diff. The diff is git's: its lines are
the ones the list counts. TypeScript, JavaScript and HTML are in colour: keywords, strings,
comments and called names. Unchanged lines are folded to three around each change; click a fold to
open it. To open the file in VS Code at its first change, press `o`. To open one line, Ctrl+click
it.

In a review, click a line to write a comment under it, and press Ctrl+Enter to add it. A comment
on a line inside a function, a class or another symbol is about that symbol: the **Graph** page
shows it in the symbol's details. A comment on a line no symbol holds, such as a line of a
Markdown file, is about that line only.

To see a line's symbol in the graph, click the line and press `g`: the **Graph** page opens with
the innermost symbol holding it selected. The other way, select a symbol on **Graph** and press
`g`, or click **Show in the file** in its details. **Files** opens its file at its first
changed line. For a removed symbol, or one moved to another file, that is its first deleted line,
in the file it was deleted from. With nothing selected, `g` goes back to the file you were
reading.

## Read the graph

![A change's graph with its list hidden: a removed function between the one that called it and the two it used. Beside it, its details: the finding, its code, a comment box, what calls it, what it called and its signature](../images/review-detail.png)

Above the graph, a summary says what the change is for and where to start:

- What the branch does: a workspace's brief, its title and first sentences (**Show the brief**
  shows all of it); under `symbiote pr`, the pull request's title and description; otherwise the
  subjects of its commits.
- What it touches: how many functions, types and other symbols it changes, in which projects,
  its test symbols apart, and the unchanged code that calls or uses them.
- **Check first**: the worst error or warning. Click it to select its symbol. If there is
  neither, one line counts the notes.

The arrow at the summary's end folds it to one line. This browser keeps the choice.

The graph draws a box for each changed file. In each box are the *symbols* that changed:
functions, classes, methods, types, and for stylesheets, rules and variables. A card gives a
symbol's name and signature, and how the symbol changed in a word: added, removed, edited or
moved. A sign before the word is the card's worst finding, with a number if it has several. A
card without such a word has not changed: it calls or uses a changed symbol. Only the
repository's own code is drawn. A symbol's details say which packages it calls, and how many calls
Symbiote cannot trace (an `any`, untyped JavaScript).

Lines between symbols are calls and other uses. **Show**, at the graph's bottom right, chooses
what is drawn and names the kinds of line. A green line is a use added in this branch, a dashed red
one is a use removed, and a thick grey one crosses projects. A dotted line is a *type use*: one
symbol names another's type, as a parameter's type or a constructor's service. The graph hides
type uses unless **Type uses** is on, but it draws the selected symbol's to the symbols it shows.
The selected symbol's lines go around the cards between, not under them. **Small map** in **Show**
draws the whole graph in the corner, to move the view on.

Click a symbol, or press `j` and `k` to walk the changes. Its details open beside the graph: what
the symbol is, its findings, then its code, a diff of only that symbol. The code shows 80 lines
before **Show all**. Under the code are the comment box and **Reviewed**, then **What calls it**
(for a type, **What uses it**) and **What it calls or uses**, then its signature. The details also
name the package calls the branch added or dropped ("Now calls `rmSync`").

Each symbol under **What calls it** and **What it calls or uses** is one line. Click it to select
the symbol. **Back** at the top of the details, or Alt+←, returns to the symbol you came from. To
open the use in VS Code, point at the line and click the arrow at its end. If a name is too long
for the line, its tip gives it whole, with its file and line. A symbol that the graph does not
draw is marked "not drawn", or with a crossed-out eye where there is no room for the words.

Press `f` (**Only its links** in **Show**) to show only the symbol and every symbol it links to,
type uses included. Press `f` again to leave. If the symbol's name would be drawn under 11 px, the
graph zooms in to 100 %. There its names are as large as your code: 14 px, or 13 and 15 with
Settings' Compact and Large. Otherwise the graph moves only to bring the symbol into view, at your
zoom. To open the symbol in VS Code, press `o`. To open one line, Ctrl+click it.

If the change has an error or a warning, **Graph** opens on the worst one, the first in the list.
Its symbol is selected, only its links are shown, and its details are open. If those symbols do not
fit with names of 11 px or more, the graph opens at 100 % around the selected one. Press `F`
(Shift+F) to see the whole change, and `F` again to come back. This browser keeps your last choice,
and the next change opens on it. A change with only notes, or no findings, opens whole, at 100 % or
less.

A changed signature shows once: the words the change removed are struck through, and the words it
added are marked. If more than half of it changed, the old and new signatures show whole, one
above the other. A long signature shows only the words around its changes, with "…" for the
rest; **Show the whole signature** shows all of it. The diff's long lines wrap at the width of the
details, and a wrapped line goes on under its own code.

Large changes stay readable in three ways:

- If more than 8 unchanged symbols call or use a changed symbol, or are used by it, they are
  drawn as one box, such as "390 callers · 220 files" or "It calls or uses 92 · 5 files". Click
  **Show all** to open it.
- A stylesheet with two or more changed rules is drawn as one card, such as "IssuesPage.css, 62
  rules, 62 added". A test file with two or more changed symbols is one card too, "tests"
  with its file's name, and holds the file's top-level code. Lines to their symbols go to the
  card. Click the card to show its symbols, and again to hide them. Under **Changes** such a
  file is one row: its box marks all its symbols reviewed, and its arrow shows them. The count at
  the list's foot takes it as one change, and `j` and `k` stop on it once. Other top-level code
  reads "tests in transitions.test.ts" or "main.ts, top level".
- Zoomed out, the graph becomes a map of file names. A name longer than its file's box is cut
  short; point at the box to see the file's path. Click a name to zoom in. A file's name takes
  the colour of its worst finding, and a symbol with findings keeps its count, at the corner of
  its block. A signature change with nothing left to update (see Findings) colours no name.
- **Changes** has a search (`/`). It keeps the symbols whose path and name hold every word you
  type.

In a monorepo, if the change spans several apps or libraries, each one is drawn as a frame
around its files. On the map, a frame's name sits on its top edge, like a tab. A file name under
the tab is drawn faint; zoom in to read it. Press `p` and `P` to show one project at a time, with
everything it links to.
Symbiote finds the projects from your workspace's packages (npm, Yarn, pnpm), from
Nx, and from `angular.json` with the Angular plugin. If a repository declares none, each package
and each folder with its own `tsconfig.json` is a project.

## Findings

A *finding* is a change that Symbiote thinks is risky. Each one links to its symbol and to the
symbols involved. Symbiote prefers to miss a finding rather than report a wrong one.

| Finding | What it means | What to do |
|---|---|---|
| `removed-still-referenced` | A removed symbol is still used by code in the change's head. | Update or remove the code that still uses it, or keep the symbol. |
| `orphan-added` | Nothing uses a new symbol. | Check that the code that should call it does, or remove it. |
| `signature-changed` | A symbol's signature changed, such as its parameters or its return type, and other code uses it. | Check its users, above all those the change did not update. |
| `exported-api-changed` | A published package's exported symbol was removed, is no longer exported, or its signature breaks. | Treat it as a breaking change for the package's users. |

Each finding is an error, a warning or info:

- `removed-still-referenced` is an error, except in two cases where it is a warning: only untyped
  code (JavaScript or `any`) still uses the symbol, or the symbol is a CSS class, a custom
  property or keyframes.
- `orphan-added` is a warning. It is info if the package's entry point exports the symbol, or if
  it is a default export.
- `signature-changed` is a warning if the change may break code that uses the symbol and that the
  change did not update, in another file that is not a test. Otherwise it is info.
- `exported-api-changed` is a warning.

The change's facts count its findings by severity: "1 warning", "4 notes", where a note is an
info. The facts stand beside the graph while no symbol is selected. On **Files**, press `]` to
show them. Click a count to go to the first of those findings in the list.

A `signature-changed` info with nothing left to update is not counted: its change is compatible,
or the change updated every symbol that uses it. The list folds these into one row per project, at
its end, such as "61 signature changes, nothing left to update". Click the row to see them.

Symbiote tells tests apart from product code by their path: `*.test.*`, `*.spec.*`, and files
under `test/`, `tests/`, `e2e/`, `__tests__/` or `__mocks__/`.

## Review a branch

To review a branch, open it with **Review** on its workspace, or right-click it in **Git**'s
branches panel and choose **Review**. A workspace's review starts where the workspace started, or
at the branch picked in its **Changes** panel; any other branch's, where it leaves the default
branch. Then:

1. On **Files**, read each file's diff. Press `v` or tick **Viewed** to mark the file viewed.
   Click a line to comment on it: any line shown, changed or not.
2. On **Graph**, select each symbol and read it. Press `r` to mark it reviewed, or `R` to mark
   every changed symbol of its file. To comment on a symbol, select it and press `c`. To put the
   comment on one line, click an added or removed line in the symbol's diff.
3. Click **Finish Review…** in the toolbar, on either page. Write a summary if you like, and pick
   **Comment**, **Approve** or **Request changes**. A line under the three says whether the branch
   merges cleanly. Then click the button at the foot, named after what you picked.

The two marks are one review. A file you mark viewed has its changed symbols reviewed on
**Graph**, and a file whose changed symbols you all reviewed shows viewed on **Files**. The
list's foot says how far you are: the files viewed, or under **Changes** the changes reviewed. Its
tip says both. To go to what is left, open **⋯** in the toolbar: **Next File Not Viewed** on
**Files**, **Next Change Not Reviewed** on **Graph**. A file or a symbol that changed since you
marked it shows unmarked again.

Symbiote writes the review to `symbiote/reviews/<branch>/<your git email>.json`, in the
repository. Symbiote's `symbiote/.gitignore` keeps reviews out of git. To commit and share them,
edit `symbiote/.gitignore` or delete it. Symbiote leaves a `.gitignore` you changed as it is. To
give a review to an agent that has no workspace, click **Copy for the Agent** and paste the text
into its chat.
`symbiote/AGENTS.md` tells any agent how to act on a review.

On **Git**, each branch you reviewed carries a badge: `✓` approved, `✗` changes requested,
`+2` for two commits added since your review. If you review the branch again after new commits,
only what is new or changed since is left to look at. Your marks stay on the symbols that did
not change.

You can also review the default branch. Symbiote then shows its commits that are not pushed yet.
An approval there writes, for whichever agent reads the review, that the commits may be pushed.
Symbiote does not push them itself.

## Review a pull or merge request

`symbiote pr 123` works with GitHub, GitHub Enterprise, gitlab.com and self-managed GitLab. It
reads the forge (GitHub or GitLab) from the `origin` remote, fetches the change's head and target
branch, and shows the same diff the forge shows.

It needs a token:

- GitHub: `GITHUB_TOKEN` or `GH_TOKEN`. If neither is set, Symbiote asks `gh auth token`.
- GitLab: `GITLAB_TOKEN`.

A token from the environment goes only to the forge it is for: github.com or gitlab.com, the
server a CI job runs on, or the API address you set. The remote names the host, and a host such as
`github.com.example.net` must not get your github.com token. For GitHub Enterprise, set
`GITHUB_API_URL` (`https://<host>/api/v3`) with `GITHUB_TOKEN`, or `GH_HOST` with
`GH_ENTERPRISE_TOKEN`, or log in with `gh auth login --hostname <host>`. For self-managed GitLab,
set `GITLAB_API_URL` or `GITLAB_HOST` with `GITLAB_TOKEN`.

The [Issues page](pages.md#issues) of `symbiote view` reads `origin`'s issues with the same tokens.
Without one, it reads a public repository's issues: GitHub allows 60 requests an hour then, and
GitLab shows issues without their comments.

Comment on symbols and lines as in a branch review. On **Files**, only added and removed lines
take a comment: GitHub and GitLab accept comments inside their own diff's hunks only. In **Finish
Review…**, pick **Comment**, **Approve** or **Request changes**, and click **Submit to GitHub** (or
**Submit to GitLab**). Your comments arrive on the pull request as one review, each on its line.

Your marks and draft comments are kept for each pull request. After a push, run `symbiote pr`
again. Symbols you reviewed that did not change stay reviewed. Those that changed are marked with
an orange dot under **Changes**, and drafts follow their code to its new lines.

To see what a push changed, give the commit the pull request was at when you last reviewed it.
The forge's list of pushes shows it:

```sh
symbiote pr 123 --since 3c2b1a0   # each changed symbol: new, updated, or the same as in 3c2b1a0
```

Symbiote dims the symbols that changed the same way as in that commit. After a rebase that
changed nothing, every symbol is dimmed.

## Run in CI

In CI, `symbiote pr --post-findings <level>` posts the findings on the lines they are about,
instead of opening the app. It does not post a finding that an earlier run already posted. Inside
a pull or merge request job, `symbiote pr` finds the number itself:

```sh
symbiote pr --post-findings warning --fail-on error
```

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
| `project`, `depth` | | The same as `--project` and `--depth`. |
| `token` | `github.token` | Reads the pull request and posts comments. It needs `pull-requests: write`. |
| `pull-request` | the event's | The pull request's number. |
| `working-directory` | `.` | Where the repository is checked out. |
| `setup-node` | `true` | Installs Node 22 first. Set it to `false` if the job already has Node 22.12 or newer. |

`fetch-depth: 0` fetches the whole history, which Symbiote needs to find where the pull request
left its target branch. With the default `fail-on: error`, warnings such as
`exported-api-changed` are posted but do not fail the job.

The action writes the summary to the run's page. Its output `graph` is the path of the graph
JSON, which you can upload as an artifact. A pull request from a fork gets a read-only token, so
review it without posting: set `post-findings` to an empty string for such pull requests.
Symbiote's own [workflow](../../.github/workflows/symbiote.yml) does that.

Symbiote reads `symbiote/config.json` from the checkout, and its `plugins` are code it runs. Use
`on: pull_request`, as above. Never run the action on `pull_request_target` with the pull
request's code checked out: that would run a fork's code with your repository's token.

### GitLab CI

Add this to your `.gitlab-ci.yml`:

```yaml
include:
  - remote: https://raw.githubusercontent.com/attomius321/Symbiote/main/ci/gitlab/symbiote.yml
```

Its `symbiote` job runs on merge request pipelines. Without a token, the findings appear in the
merge request's Code Quality widget. To also get them as comments on their lines, add a masked
`GITLAB_TOKEN` variable with the `api` scope.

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
  list and one change to review (see [Read the graph](#read-the-graph)).

Symbiote does not read Less, indented Sass, CSS-in-JS or `<style>` blocks. Tailwind utility
classes link to nothing.

## What Symbiote reads

Symbiote reads TypeScript and JavaScript (`.ts .tsx .js .jsx .mts .cts .mjs .cjs`), CSS and SCSS.
The analysis is static: it reads the code and does not run it. To leave folders out, use a
[`.symbioteignore`](../reference/configuration.md#files-symbiote-skips-symbioteignore) file.
