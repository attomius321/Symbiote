# Journal: Fix — Hive's reviewer works in the workspace's own folder

[Index](../JOURNAL.md) · [Plan](../plan/fix-hive-review-in-place.md)

## Fix — a review sees what the check saw, and "could not run" is not "no defect" (2026-12-31, branch `fix/hive-review-in-place`, from `main`)

The person: "Hive silently drops real findings and approves anyway". In a project of Python and
TypeScript whose check is `make check`, 47 of the reviewers' 96 findings never ran, and 15 of 21
approvals had some. The first idea, the install and the caches of each package manager, was refused:
"This is bad...symbiote development part should work with any project...not restricted to npm, pnpm
yarn etc...". Theirs was "that the reviewer to use the same folder as where the check runs". It does
now, through a layer that is thrown away. Decisions 1354–1357.

**Learned**:
- **A copy of the code is not a place where the project runs.** Packages, a virtual environment, a
  build and the caches are all outside git. In a clone, 44 of the 49 proven findings ran only because
  the reviewer wrote the install into its command.
- **An overlay needs no root.** Linux lays one in a user namespace since 5.11. The bubblewrap here
  (0.9) has no option for it, but it makes the namespace, and `mount` runs inside. A second bubblewrap
  in the first gives the person's own user back.
- **A program's end is not the end of what it started.** bubblewrap's own init tells the first at once
  and ends the rest a moment later. The rerun's layer is laid over the same folder, and the kernel
  wrote "upperdir is in-use" 4 times in one afternoon. On a busy core something was left in 21 of 40
  runs; with the program as the namespace's first process, in 0 of 40.
- **`rm` that has failed goes on deleting.** `fs.rm` rejects at the first folder it cannot read, and
  its other calls go on. What then made the folders writable met some that had just gone (`ENOENT`, 40
  of 40 on 3,000 folders). To Check deletes the same way. Folders are now made writable first: 0.1 s
  on 34,000 files.
- **Claude Code knows a session by its folder.** A reviewer in the workspace's own folder would stand
  in Claude Code's lists as that workspace's agent, and Symbiote reads those lists. They are hidden
  from the reviewer. In a real session, 8 looks at the list found none of it.
- **A virtual environment knows its path.** The replays' project was moved into the home folder, and 16
  more findings were "not proven": the programs in `.venv/bin` named the old folder. It was the
  replay's fault. It also shows why a copy at another path is only the second choice.
- **What a check does on failure decides everything.** "Not a defect" was the default for whatever went
  wrong: no packages, no cache, a missing file, an error of Symbiote's own. Now "proven" and "dropped"
  each need a reason, and the rest is said as it is.

**Verification**:
- Tests first, red for the right reason. Four fail when what did not run is dropped again, two when
  the tests run in the reviewer's own layer.
- Findings from Hive's records, run again through the built module: 126 of 126 proven ones are proven
  (49, 64 and 13, in three projects). Of the 47 that never ran, 45 had their files: 40 are proven.
  Two need Docker. Three belong to one test file that the log did not give back whole.
- One real review (Sonnet) of a small project of Python and JavaScript, its check `make check`, with
  two mistakes planted: 18 s, $0.11, both found and two more, all four proven. Before and after, every
  file of the folder had the same time, size and mode.
- A real session of Claude Code in the layer: git, `uv run` and its Write tool work; what it wrote in
  the home folder and `/tmp` was gone after it; `~/.claude`, the network and Docker were refused.
- The Run view, the Thread, the Overview and Live were looked at in dark and light, at 1,440 and
  1,100 px, with a defect that is not proven.
- `pnpm check`, 5,426 unit tests among them, and `pnpm build`. The browser tests, the viewer's 727 and
  the nexus's 41, on the Chromium this machine has (1248, not Playwright's own 1255). One run of them
  ended in failures as the machine ran out of memory beside another program; they pass since.

**Not verified**:
- A whole Hive loop with a real writer: the loop ran with the tests' stand-in agent, and the real
  reviewer by itself.
- The copy on a machine whose AppArmor refuses the layer. The tests take the layer away instead.
- To Check's 14 browser tests, which use the deletion that changed here: they need Chromium 1255.
- The findings that landed without a word before this fix. Nothing here looks at them again.

Merged into main (2026-12-31).
