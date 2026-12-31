# Fix — Hive's reviewer works in the workspace's own folder

[Index](../PLAN.md) · [Journal](../journal/fix-hive-review-in-place.md)

**Status:** merged into `main` on 2026-12-31; built 2026-12-31, on branch `fix/hive-review-in-place` (from `main` at `9dc73869`).

**Problem** (the person's report: "Hive silently drops real findings and approves anyway"). Hive's
[running reviewer](hv3-running-reviewer.md) worked in a clone of the commit, and Symbiote ran each
finding's test again in a second clone. A clone holds only what git holds. Symbiote then ran the
check's install command, if it knew one: it knows npm, pnpm, yarn and bun. A finding whose test did
not start there counted as dropped, like one whose test passes. A review whose findings were all
dropped approved the commit, and Hive landed it.

Hive's records of the projects on this machine, read on 2026-12-31:

| Project | Proven | Its test never ran | Its test passed |
|---|---|---|---|
| Python and TypeScript, its check `make check` | 49 | 47 | 0 |
| TypeScript | 64 | 0 | 0 |
| Symbiote | 13 | 0 | 0 |
| One more | 0 | 1 | 0 |

- In the first project, 24 of the 47 had no npm packages there, and 23 could not write uv's cache.
- 15 of its 21 approvals had such a finding. 10 branches landed with 27 of them.
- **Hardly anybody was told.** The writer did not get them. The Overview, Live and the approval said
  "no defect proven". Only the round's own review listed them, as "Dropped".
- 44 of the 49 proven ones ran only because their command installed the packages itself. 45 of the 47
  others expected them to be there, as they are in a checkout.
- The reviewer paid for it too: 159 of its 890 commands (18 %) were about packages and caches.

A longer list of tools is no way out (the person: "symbiote development part should work with any
project...not restricted to npm, pnpm yarn etc..."). It is not only the lists: small Go and CMake
projects, tried the same way, did not start in a clone either.

**Goal**: a review sees what the check saw, whatever the project is made with. What Symbiote could not
run is never taken for "not a defect". The writer's work and the person's caches stay as they were.

## The folder

The check has just passed in the workspace's own folder. Everything it needs is there: packages, a
virtual environment, build output. So the reviewer works in that folder, at its own path, and so does
Symbiote when it runs the tests again (`hive-folder.ts`). Nothing is installed for a review, and no
tool is named anywhere.

**What is written goes elsewhere.** The folder is seen through a layer, the kernel's overlay file
system: reads come from the folder, writes go into a folder of Symbiote's cache. The home folder and
the repository are seen the same way, so a tool can write its cache there. All of it is deleted
after the review.

- `bubblewrap` alone lays the layer, in a namespace of its own: no root, no new program. The mount
  exists only there, and is gone with the program.
- Inside, the folder is put at the commit under review: what is not committed goes, what git ignores
  stays, as for the check.
- Symbiote's rerun lays a new layer, with only the reviewer's test files added. It has no network and
  no socket of another program, so no Docker (`confine`, To Check's own).
- Claude Code confines the reviewer's commands itself, as before. Its own folder is lent as it is, for
  it may renew its sign-in there; its commands may not write there. Its lists of sessions and projects
  are hidden: by the folder it runs in, the reviewer would pass there for the workspace's writer.

**Where no layer can be laid**, a copy: a clone, and what git ignores in the workspace's folder copied
into it, up to 2 GB. Ubuntu's AppArmor rules for bubblewrap refuse a layer, for one, and so does
Linux before 5.11. Without this the review would be "unavailable", and Hive lands such a commit on its
check alone.

| Way | Why not |
|---|---|
| Know each package manager's install and cache | A list is never whole, and names no build |
| Let the reviewer into the folder itself | It leaves files, and may change the writer's work |
| Copy the folder for each review | 34,000 files of packages in one of these projects; a virtual environment and a build's cache name the folder they were made in |
| Read-only, with only `/tmp` to write in | Tools write beside the code and in the home folder |

## The findings

| Symbiote's run of the test | The finding | |
|---|---|---|
| It fails, and its output names it | **proven** | to the writer |
| It passes | **dropped** | to nobody |
| Anything else: it did not start or end, its output does not name it, a file is missing, Symbiote itself failed | **not proven**, with why | to the writer, told as that |

- **Hive approves over neither of the first and the last.** The writer fixes a finding that is not
  proven, or says in a line why it is none, and the next review hears it.
- **After 3 rounds Hive stops**, as before, and names each defect it could not prove.
- The record keeps `unproven: true` beside `kept: false`. A record from before has none, and reads as
  it did.
- The pages say "not proven" with a warning's sign, wherever they say "proven": the Run view, the
  Thread, the Overview, Live, and a request's text.

## Verification

1. **Tests first**, red for the right reason. A finding whose test cannot start goes to the writer, and
   nothing lands over it, in the runner's tests and in the page's. A review leaves the workspace's
   folder, the home folder and the repository as they were. Its commands can write a cache but not in
   `~/.claude`, and reach no network and no socket.
2. **Real findings replayed** through the built module, from Hive's records: every proven one stays
   proven, and those that never ran do run.
3. **A real review** of a small project with planted mistakes, by Claude Code.
4. `pnpm check`, `pnpm build`, the browser tests.

**Known limits**

| Limit | What happens |
|---|---|
| A test needs Docker, a database or the network | Not proven, as said to the reviewer in its instructions |
| A tool's cache outside the home folder | Read-only there: not proven |
| A test needs a file that the reviewer left in `/tmp` | Not in the rerun: not proven |
| A program renames a whole folder that was there before the layer | Linux refuses that (`EXDEV`), as in a container. `mv` copies instead, and Vite makes its cache anew. None of the 171 replays met it |
| Somebody changes the home folder during a review | A file may be seen as it was or as it is; the kernel promises no more, and no crash |
| macOS and Windows | No review, as before |
| What has landed already | Not reviewed again |

**Decisions** (1354–1357 were free on `main` and every branch on 2026-12-31):

| # | Question | Decision | Why |
|---|---|---|---|
| 1354 | Where does Hive's reviewer work, and Symbiote's run of its tests? (supersedes 675; replaces 678's fresh copy) | **In the workspace's own folder, at its own path, through a throwaway layer (overlayfs, laid by bubblewrap in a namespace of its own), put at the commit under review; nothing installed; deleted after every outcome** | The check has just passed there. In a clone, 47 of one project's 96 findings never ran; here 40 of the 45 that can be replayed are proven, and 126 of 126 proven ones stay so |
| 1355 | What may it write, and what is lent as it is? (replaces 677's "only inside the copy") | **The layer holds what is written in the workspace's folder, the home folder and the repository; `/tmp` is the review's own; Claude Code's folder is lent as it is, its commands may not write there, and its lists of sessions and projects are hidden** | Tools keep caches in the home folder: 23 findings failed on one. A sign-in that Claude Code renews during a review must not be thrown away |
| 1356 | And where no layer can be laid? | **A copy: a clone, and what git ignores in the workspace's folder up to 2 GB; the review's log says why** | An unavailable review lands on the check alone. Ubuntu's AppArmor rules for bubblewrap refuse a layer |
| 1357 | When is a finding dropped? (replaces 678's dropping, 679's "kept" only) | **Only when its test passes. Whatever else is not a proof is "not proven", with why: told to the writer, never approved over, named when Hive stops** | "It could not run" was read as "it is no defect" 48 times in four projects; no finding was ever disproved. A wrong finding costs a line of the writer's, a lost one landed |

**Not in this fix (later)**: the lists of tools elsewhere in Symbiote. They are the check it guesses,
the hosts and caches of a writer started from an issue, and To Check's installs.

## As built

- **The program is the first process of its namespace** (`--as-pid-1`). With bubblewrap's own init, a
  program's end was told before what it had started was gone. That still held the layer when the
  rerun laid the next one over the same folder.
- **A folder is made writable before it is deleted, not after a first try** (`clear-folder.ts`, To
  Check's too).
- **The install that Symbiote ran for a review is gone**, and its line in the review's log. To Check
  keeps its own (`installCommands`, now in `to-check-install.ts`).

**Results**

| Findings replayed through the built module | Proven | Dropped | Not proven |
|---|---|---|---|
| The 126 proven ones (49, 64 and 13) | 126 | 0 | 0 |
| 45 of the 47 that never ran (2 left no file) | 40 | 2 | 3 |

- The 2 dropped and one of the 3 come from one review whose test file, rebuilt from the log, is not
  whole. The other 2 need Docker.
- The layer opens in 0.1 s (0.2 s on Symbiote). A test takes 0.8 to 4.5 s (medians by project),
  21 s at most.
- The same 45, with the project inside the home folder, end the same way, and none of its 24,494
  files and folders had changed in time, size or mode.
- One real review (Sonnet, medium effort) of a small Python and JavaScript project whose check is
  `make check`, with 2 mistakes planted: 18 s, $0.11, 4 defects, all 4 proven. It ran `make check`,
  pytest and Vitest in place.
- `pnpm check` (5,426 unit tests; 14 of To Check's skipped, their browser is not on this machine),
  `pnpm build`, and the browser tests: 727 of the viewer's, 41 of the nexus's.
