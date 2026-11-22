# Journal: Chore — A short README

[Index](../JOURNAL.md) · [The README remade before](chore-readme-remake.md)

## A short README: each major feature in a few lines (2026-11-21, branch `chore/readme-short`)

Asked: the README had grown back from 3,625 words (the remake of 2026-11-02) to 6,035 and 30
headings. Rewrite it so a newcomer can follow it top to bottom: short sentences, each major feature
in a few lines with its picture and a link to its guide, about a third of the length. Nothing may
be lost: every fact the README drops must already be on a guide or reference page, or move there.
Written to the `writing-docs` skill. The plan was agreed with the person first, with two choices:
the pictures the README drops move into the guide sections they show, and a new reference section
holds the files Symbiote keeps.

**Before and after** (`wc -w` counts every word; `readability.mjs` counts prose only, without
code, tables and link targets):

| | `wc -w` | Prose words | Words a sentence | Longest | Over 25 words | Paragraphs over 80 words | Headings | Images |
|---|---|---|---|---|---|---|---|---|
| README on `main` | 6,035 | 5,026 | 14.0 | 48 | 28 | 17 | 30 | 15 |
| README now | 2,411 | 2,026 | 11.4 | 25 | 0 | 0 | 21 | 5 |
| `docs/guide/workspaces.md`, `main` → now | | 2,681 → 2,890 | 14.8 → 14.7 | 59 → 59 | 12 → 9 | 5 → 5 | | 0 → 7 |
| `docs/guide/pages.md`, `main` → now | | 3,560 → 4,013 | 15.4 → 15.4 | 70 → 70 | 24 → 24 | 13 → 13 | | 0 → 4 |
| `docs/reference/configuration.md`, `main` → now | | 10,372 → 10,786 | 16.4 → 16.2 | 70 → 70 | 98 → 98 | 26 → 27 | | 1 → 2 |

The README is 40 % of its length on `main`, not the third the brief aimed at, nor the 2,200 words
of the plan. It was 2,227 words before the reader test; the fixes the test asked for (where the
verdict is sent, which files to commit, the GitLab token, the budget's unit, what Nucleus does
without asking) added about 180. Images' alt text and link targets count in `wc -w`, not in the
prose count.

The guides grew by what they took in. The sentences they took in are 25 words or fewer, so their
count of long sentences did not grow. One new paragraph is over 80 words: the cache's item in
Files Symbiote keeps (85). The guides' older long sentences were left as they were: the brief puts a
rewrite of the guides out of scope.

**The README's order** is the brief's: what Symbiote is (one paragraph and `review.png`), what you
need, install (with "Symbiote's window", which `packages/cli/src/main.ts`, `app.ts` and
`packages/nexus/src/app-window.ts` name), "Try it" (a branch as a graph in 3 steps, a first
workspace in 6), then one section a feature: the review graph and its findings; pull and merge
requests and CI; frameworks and stylesheets; workspaces; Hive mode; Nucleus; Live; the other pages;
the nexus; logs; what Symbiote writes and sends; limits; documentation; development. Each feature
section says what it is and why you would use it, then links to its details. Terms are defined
where they first appear: symbol, finding, plugin, workspace, worktree, brief, normal mode, check,
lands, merger, Nucleus, skill, Scribe. No milestone IDs or decision numbers.

**Where the dropped facts went.** Each section of the old README, and where its details are now.
"Already" means the guide or reference page held the fact before this change; the rest moved here.

| Old README section | Kept in the README | Details now in |
|---|---|---|
| Opening, "Use Symbiote to" | One paragraph; each reason opens its feature's section | |
| What you need, Install | All of it, shorter | |
| Symbiote's window | All of it | |
| See your branch as a graph | 3 steps | `g` and `F` on Graph: review guide, commands keys (already) |
| Start your first workspace | 6 steps | The groups each step moves through: workspaces guide, See what needs you (moved: the groups table) |
| Review a change as a graph | Symbols, colours, the findings with what to do | Levels and the page head's counts: review guide, Findings (already); Files' order: review guide, Read the files (already); reviewing from Git: pages guide, Git (already) |
| Pull and merge requests, and CI | Two short paragraphs | Re-review after a push, levels, GitLab's token and Code Quality: review guide (already) |
| Frameworks and stylesheets | A plugin, the two plugins, CSS and SCSS | Review guide, Framework plugins and Stylesheets (already) |
| Run agents in workspaces | The definitions | Workspaces guide (already) |
| Start a workspace | Kinds named, the brief | Workspaces guide, Start a workspace (moved: the kinds table, the spike, `start.png`); its choices and Suggest settings (already) |
| See what needs you | The sidenav, the Overview | Workspaces guide, See what needs you (moved: the groups table, **Refresh the workspaces**); the Overview's inbox: pages guide (already); the window's title and the taskbar's dot: workspaces guide (already) |
| Work with the agent | The terminal and the Thread | Workspaces guide, Work with the agent (moved: the step names in both modes, the agent's tab named after the agent with its dots, **Approve plan** and **Send reply**, the bar under the terminal, **Split** and **Focus**, a shell's tab, the uncommitted files on the side card, `workspace.png`, `thread.png`) |
| Review the branch and tell the agent | **Send to the agent** | Workspaces guide (already; `review-files.png` moved) |
| Merge | Check, lands, merger | Workspaces guide, Merge (already; moved: the term "merge queue", `merge.png`) |
| Clean up and History | One line | Workspaces guide, Clean up and History (already; `history.png` moved) |
| Hive mode | Its four steps, its limits, when to turn it on, `hive.png` | Configuration, Hive mode (already: the reviewer, pacing, the budget, Hive off, trust, the Run tab, the look, Alpha Ceph as orchestrator; moved: what the running reviewer said, live and under **What it did**, `hive-settings.png`); Hive's Overview: pages guide (already) |
| Live (in Hive mode's section) | Four lines | Pages guide, a new Live section (moved: both modes) |
| Nucleus | What it is, what waits for **Confirm**, `nucleus.png` | Pages guide, Nucleus (already); one Confirm for several starts and the 10 minutes: commands reference (already) |
| Git, Skills and Scribe, Monitor, Issues, Settings | One line each | Pages guide (already; moved: `git.png`, `skills.png`, `monitor.png`, `settings.png`); Hive and issues: configuration (already) |
| The status bar | | Pages guide, Settings (already; moved: where the usage is read from) |
| Several Symbiotes in one window | Three sentences, `nexus.png` | Pages guide, Symbiote nexus (already) |
| Logs | All of it | Configuration, Logs (already) |
| What Symbiote writes and sends | The folders, what git ignores, the three things sent, the agents' own traffic | Configuration, a new Files Symbiote keeps section (moved: every file and folder, the activity's 8 KB and 2 KB, Nucleus's 4 MB rotation, `[redacted]`, the cache's contents, the 23 KB script copy, the skill library); pages guide, a new Nucleus on the web part (moved: Anthropic's and OpenAI's searches, `curl`, `gh`, `git ls-remote`, your own network, a page's instructions) |
| Limits, Documentation, Development | All of it, shorter | |

Dropped without a new home: nothing. Two sentences were cut as repeats: the README's own "On a
change's page, `g` switches between Files and Graph" (the commands keys say it), and its
paragraph pointing to the workspaces guide's topics.

**Anchors.** `README.md#what-symbiote-writes-and-sends` (`docs/guide/pages.md`,
`docs/reference/configuration.md`) and `#start-your-first-workspace` (`docs/guide/workspaces.md`)
still resolve. `#start-a-workspace` and `#see-what-needs-you` are gone with their tables: the two
links to them in `docs/guide/workspaces.md` said "the README lists them", and the tables now stand
there in their place.

**Pictures.** 16 of `docs/images/*.png` are referenced once, `workspace.png` twice (the README's
workspaces section and the workspaces guide). The README keeps five: `review.png`, `workspace.png`,
`hive.png`, `nucleus.png` and `nexus.png`. The other ten it showed moved to the guide sections
they show. No screenshot was taken.

**Found** (no code changes here):

- `symbiote --help` says `view` without revisions opens Git, while the pages guide says it opens
  on the Overview. Not checked which is right; left as it is.
- The workspaces guide named the agent's tab **Terminal**. The tab is named after the agent
  (`packages/viewer/src/workspaces/WorkspaceTabs.tsx`), as the README said. Fixed in the guide.

**Reader test** (the skill's): a fresh agent, each round a new one, read only the README and
answered 14 questions: what Symbiote is and where it runs; what to install; a branch as a graph;
the findings and what to do; reviewing an agent's branch and sending the verdict; starting a
workspace with Claude Code; the files in the repository and which are committed; the network; CI
and its token; Hive mode and its limits; Nucleus and what it does without asking; several
Symbiotes in one window; Live; "lands" and "the check".

- Round 1: 14 answered from the page, with guesses on six points: where **Send to the agent** is,
  whether `config.json` and `merge.md` are committed, CI's token, where the budget is set, whether
  answering an agent waits for **Confirm**, and how the check is set. It also read `g` as one key
  for two pages, and "Once both pass" as unclear. Each was fixed on the page; "normal mode" got a
  definition.
- Round 2: 14 answered, with guesses on three points: how to pick Claude Code over Codex, the
  budget's unit, and GitLab's token. "Pushes, only if … or …" was read twice. Fixed.
- Round 3: 14 of 14 answered from the page and quoted, no guesses. Its notes led to two small
  fixes: the review step of "Try it" now says how to ask for changes, and "its *check*" no longer
  reads as the merge's. Terms it listed as never explained (Codex, Electron, the Live page's
  stations and wires, rounds, the Run tab in an image's alt text) are named on screen where the
  reader meets them, or explained in the guide the section links; they were left.

**Verification**:

- Links: a script with GitHub's heading rules over the README, `docs/guide/`, `docs/reference/`
  and `docs/graph-schema.md`: 159 relative links and anchors, none broken. Given a link to the
  removed `#start-a-workspace`, it reports it.
- Messages in the code: `grep -rn README packages/*/src` finds the three that name "Symbiote's
  window"; the heading is unchanged.
- Keys and commands in the README against the commands reference's keys table and `symbiote
  --help` after `pnpm build`.
- The facts in "Files Symbiote keeps" spot-checked in the code: 8,192 and 2,048 bytes
  (`packages/cli/src/codex-run.ts`), 4 MB and `nucleus-activity.1.jsonl`
  (`packages/cli/src/nucleus-activity.ts`), `api.anthropic.com` (`packages/cli/src/usage.ts`), the
  two committed files (`packages/cli/src/reviews.ts`).
- `pnpm check` passes: format, lint, typecheck, and 4,481 unit tests in 316 files. `pnpm build`
  passes.

Not verified: an install from a clean clone (the install's text is unchanged in substance); the
facts moved into the guides were taken from the README as it stood on `main`, and only the ones
named above were checked again in the code; macOS; real agents.
