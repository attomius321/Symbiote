# Journal: Fix — a test left a program running for good

[Index](../JOURNAL.md)

## Fix — a stand-in's child that nobody ended (2026-12-24, branch `fix/nucleus-proof-leftover`)

Each whole run of the unit tests left one `node …/bridge.cjs --as nucleus` behind. On 2026-12-24
there were 35 on this machine, from two days: 391 MB of memory and 253 MB of swap. Symbiote itself
was not at fault. They were found while V120's own runs were looked over for leftovers.

**Learned**:
- **To end a program is not to end what it started.** `nucleus-proof.test.ts` starts a stand-in for
  Claude Code's session, which starts a stand-in for the bridge, as the real one does. `afterEach`
  ended the session. The bridge went on, with an interval that kept it alive, long after its folder
  in `/tmp` was gone. Now each stand-in ends once the program that started it is gone.
- **`afterEach` does not run where a run is ended by force**, so to end the bridge there would not
  do.

**Verification**:
- The test now ends the session and waits until the bridge is gone. Before the fix it failed, with
  the bridge there 4 s later. After it, five runs in a row left nothing.
- A run ended by force in the middle of the test left nothing a second later.
- `pnpm check`'s parts: 4,822 unit tests pass. After them one other program was there, which ends
  by itself after 60 s: `editor.test.ts`'s stand-in for a VS Code that never answers.
- The build and the browser tests were not run: only this test changed.

Merged into main (2026-12-24).
