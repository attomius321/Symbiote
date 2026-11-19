# Journal: Spike — Live in normal mode

[Index](../JOURNAL.md) · [The answer](../../spikes/normal-live-design/README.md)

## Spike — Live in normal mode: three takes, the wires' sources, the build plan (2026-11-19, branch `spike/normal-live-design`)

The person asked what a Live page for normal mode should look like, and how to build it so that it
stays apart from Hive's Live and adds no bug to it. Designs only: static HTML, CSS and SVG in
normal mode's theme on `main` (`0b61c0c`), 42 proofs at 1× (2560 × 1360 and 1440 × 900, dark and
light), a review page, and a replay of this repository's records (`measure.mjs`, read only). No
product code changed.

**Learned**:
- **Several agents at once is common enough to draw.** Replaying every workspace's state every
  30 s from 20 October to 19 November: 107 hours with an agent in a turn, two or more for 27 % of
  it, three or more for 7 %, five at most (31 October 09:42). For 38 % of it, one agent worked while
  another waited for you.
- **Most of a thread's prompts are not the person's.** Of 1,766: 1,005 background-task
  notifications (`<task-notification>`), 226 briefs, 50 messages from Symbiote's agents
  (`<agent-message>`), 485 typed. Nucleus's 573: 408 typed, 165 notifications. A "you said" wire
  must check the prompt's origin.
- **Nucleus's Symbiote calls are recorded twice**, by Claude Code's hook (`mcp__symbiote__x`) and
  by the MCP server (`x`), with different ids: 113 starts, not 221.
- **Turns end unrecorded**: 360 session starts, 227 ends. A replay from records alone must call a
  turn quiet after a while (20 min here); the page should use Claude Code's state.
- **Every Nucleus start waits for the person's Confirm**: 107 asks, 88 confirmed, 10 declined, 9
  expired, 3 late. All 226 verdicts in `reviews/` are Approves.
- **The merge queue's file keeps its last 6 merges** (from 19 November 08:43): earlier moments
  cannot draw a merge and must say so.
- **The stream sends the waits but not the turns.** The `workspaces` part has each workspace's
  plan, question, permission and report (`activity`), and its newest call only; `reviews`, `merges`
  and `asks` send the rest. Each lane's recent calls, the origin of its turn's prompt and
  Nucleus's starts are touched only: take A could be built on today's parts, take B needs a part
  of its own. A tail read of the 9 open workspaces' activity files takes 8 ms.
- **Live's engine names Hive in more places than counted**: besides `live-layout.ts`,
  `live-card.ts` and `LiveNodes.tsx`, also `live-flow.ts:254`, `live-pick.ts` (`HIVE_PICK`),
  `live-keys.ts`, `useLiveKeys.ts` and `LiveCanvas.tsx`; `live-age.ts` and `LiveNodes.tsx` import
  `clockWords` from `workspaces/hive-live.ts`, and `LiveHover.tsx` imports `SaidLine` from
  `LiveDetails.tsx`. Hive's stored pick is `{ kind: 'hive' }` in the browser: a refactor must keep it.
- **Contrast**: the hour's bar edges first failed in light (2.27 and 2.75 against 3) and took the
  full state colour; every pair now passes (`contrast.mjs`).

**The answer**: take B, Turns: the participants on a band, each open workspace a lane with what
started its turn and who, 15 minutes of kinds of work, its calls and the running one; what waits for
you inside its lane with its one action. A (the spine) is the Overview's inbox drawn as a star; C
(the hour) shows waits best but puts "now" at the edge. The build plan: V117a, the engine takes its
participants and stations from a spec (proof: goldens of `liveLayout`, `liveNodes` and `liveEdges`
on V112a's real records, committed before the refactor, unchanged after; Live's tests and its four
e2e specs unchanged); V117b, a `turns` part in new files; V117c, the page in `src/normal-live/`,
picked by mode. Each with a test that fails if normal and Hive code import each other. V117 and
decision 1218 were free on `main` and every branch on 19 November.

**Verified**: every count by `measure.mjs` on the records; every "on the stream" claim against
`events.ts`, the parts' readers and `WorkspaceActivity`; the proofs rendered with no page error
(`shoot.mjs`); contrast by `contrast.mjs`. Not verified: how the page feels live (no build); how a
lane updates under a real stream's rate.

**The person's choice** (19 November): take A, the spine, over the spike's recommendation, B.
The README's answer, build plan and decisions now follow A: the engine's spec gains a tether
switch, an optional round's arc and participants shown only when wired (the merger's agent), each
unit-tested apart from Hive's goldens; V117b's part, `normal`, sends A's wires and reads no
activity files; V117c's page draws the spine, its groups and a details card of its own.
