# Fix — Alpha Ceph knows the issue queue starts work, and Hive switches only while Nucleus is at rest

[Index](../PLAN.md) · Found by the person, reading Alpha Ceph's text after HV13

**Status:** merged into `main` on 2026-11-16 (built 2026-11-16).

**Kind** fix · **Branch** `fix/alpha-ceph-follows-hive` · **Size** M · **Depends on** V86, HV10,
HV13b, NU10

## The brief

**What happens**: Alpha Ceph's Hive text (`hive.nucleus`) says "Every workspace you start now is
Hive's" and nothing else about who starts work. HV13b's queue starts workspaces from labelled
issues itself, but HV13 never changed the text (NU10d last did). So Alpha Ceph thinks work starts
only when it acts. It may call `start_from_issue` on an issue the queue is about to start. It
reports the queue's workspaces as someone else's.

Second, when Hive switched while Nucleus was answering, on a dialog or waiting on a Confirm,
`nucleusFollows` skipped the switch (decision 750) and nothing tried again. A Confirm is kept 24 h
for a late yes, so the wrong prompt could last a day.

**Done when**: Alpha Ceph's filled text is tested with the label watch on and off. The switch is
tested while the agent is busy and once it is at rest. `start_from_issue` is refused for an issue
in the queue. `pnpm check` and `pnpm build` pass.

**The person's correction to the first plan**: no deferred switch. Hive cannot turn on while a
workspace is in normal mode (772), so only the agents cross the switch. Hive refuses to switch
while Nucleus is busy, both ways, and resets Nucleus's conversation once it switches. Scribe is
not reset: it has no Hive text.

## Reproduced

- `prompts.test.ts`, "Alpha Ceph and the issue queue": there was no `hive.queue` and no `{queue}`.
  Alpha Ceph's text with the watch on had no word of the queue.
- `server.test.ts`, decisions 750 and 1152: on `main`, `POST /api/hive` with Nucleus `working`
  answered 200. Nothing was renewed, then or later. With a lapsed Confirm, the switch was skipped
  as well: the lapsed ask stays in `asks()` for 24 hours.
- `issue-start.test.ts`: Nucleus's start of an issue let in by the watch went through, past the
  queue's order, `atOnce` and the usage gate.

## Found while reading

- **The race is across processes.** Inside one `symbiote view`, the queue and `start_from_issue`
  share one starter. Its "one start an issue at a time" set and the open-workspace check keep them
  from making two workspaces. But only the view holding the Hive runner's lock runs the queue.
  Alpha Ceph's bridge calls the view named in the view record, one per repository, the last view
  started. With two views, each has its own starter. Both can pass the open-workspace check before
  either workspace exists, which makes a second workspace on a `-2` branch.
- **A queue start was not told from the person's click.** Both recorded no `via`.
- **A second `symbiote view` does not leave Nucleus behind.** There is one conversation per
  repository (`symbiote/nucleus.json`). The view that switches Hive renews it. That view refuses
  while the conversation is busy; Claude Code's state says so to any view. A Confirm held by the
  other view runs inside a turn, so the conversation is `working`. A view's own page shows decision
  686's note when the record changed under it.

## Design

- **What Alpha Ceph is told (1154).**
  - `hive.nucleus` ends with `{queue}`.
  - The new prompt `hive.queue` (Settings' Hive group, *Issue queue*) fills it while the label
    watch is on, with `{label}` and `{atOnce}`.
  - With the watch off, the line goes and the text is as before.
  - A project's own `hive.nucleus` without `{queue}` gets the paragraph at its end, as decision
    685's name line.
- **The guard (1153).**
  - `start_from_issue` by Nucleus or `symbiote mcp` is refused for an issue in the label watch's
    queue: its last let-in, with no `started` or `out` after it.
  - This is read from the issue's events, so it holds across processes.
  - It runs before the record is read or classified again.
  - The person's **Start in Hive** and the queue's own start are unchanged (1107).
- **What Alpha Ceph can see (1155).**
  - A start by the queue records `issue.queue: true`, shown in `workspaces` and `workspace` rows.
  - `overview` lists the queue while the watch is on: each issue's number, title, state and wait.
- **The switch (1152).**
  - `GET /api/hive/state` has `nucleus: { name, busy }` when the conversation under the other
    mode's name is busy. The reasons:
    - **answering**: `working`, or the page starting it;
    - **dialog**: `needs-you`;
    - **confirm**: an ask unanswered, or being done.
  - A lapsed ask does not count.
  - `POST /api/hive` refuses with 409 meanwhile, on and off, in words.
  - The Turn on question shows a failing item. The Turn off question says why, and its button is
    off.
  - Once let through, the conversation is renewed and reopened under the new name. One that got
    busy in between is kept, with 686's note.

## Decisions

1145–1151 are V112's (`feature/v112a-live-wires`, its index row and its worktree). 1152–1155 were
free on `main`, every branch and every worktree on 2026-11-16.

| # | Question | Decision | Why |
|---|---|---|---|
| 1152 | Hive switched while Nucleus is busy? (amends 750; extends 771, 772) | **Refused, on and off, while the conversation under the other mode's name is answering (or being started by the page), on a dialog in its terminal, or has a Confirm unanswered or being done; `/api/hive/state` says so as `nucleus`, both questions show it and keep their button off; a lapsed ask does not hold it. Let through, the conversation ends and the next opens under the new name; one busy since is kept with 686's note** | The person: "you should not be able to start Hive mode when there are workspaces in progress… we need to reset the state of the existing agents"; nothing in progress cut off (750), and no switch left waiting. A late yes is Symbiote's to do, so a lapsed ask held the switch for 24 h for nothing. Hive off refused too: the person, "same rule both ways" |
| 1153 | Can an agent start an issue the queue holds? (extends 1012, 1107) | **No: `start_from_issue` by Nucleus or `symbiote mcp` is refused for an issue in the label watch's queue, read from its events, before anything is read or classified; the person's Start in Hive and the queue's own start go on** | A guard beats a prompt rule (1012). An agent's start passed the queue's order, `atOnce` and HV5's gate, and across two views raced the queue's start: two starters, two one-at-a-time sets |
| 1154 | What is Alpha Ceph told of the queue? (extends 751, 1127) | **`{queue}` at the end of `hive.nucleus`, the prompt `hive.queue` (label, at once) while the label watch is on, else its line goes; a project's text without it gets it at its end: the queue starts workspaces itself, they are Hive's, a queued issue is the queue's to start and classify, how a queue start shows, and that `overview` lists the queue** | With the watch off Hive starts nothing on its own, and the text would be wrong |
| 1155 | How does Alpha Ceph see the queue? | **`overview` lists it while the watch is on (number, title, state, wait); a start by the queue records `issue.queue: true`, in the record and the tools' rows** | A queue start and the person's click both had no `via`; the queue was only on the Issues page |

## Verification

- Tests that failed first:
  - `prompts.test.ts` and `nucleus.test.ts`: the text with the watch on and off, a project's own
    text, Settings' placeholders.
  - `issue-start.test.ts`: refusals by Nucleus and `symbiote mcp`; the page and the queue still
    start; `symbiote view`'s starter reads events and the watch; `queue: true` round-trips.
  - `server.test.ts`: refused while answering, on a dialog or with a Confirm waiting; let through
    once answered; a lapsed ask does not hold; Hive off refused by Alpha Ceph's name.
  - `mcp.test.ts`: `overview` with the watch on, off and failing; rows with `queue: true`.
  - `hive-switch.test.ts`: the words, and the readiness item.
- e2e: `alpha-ceph.spec.ts` is rewritten for 1152 (both questions, a switch made in another view),
  with `hive-loop`, `settings` and `nucleus`.
- `pnpm check`, `pnpm build`, the whole e2e suite.

## As built

As designed after the person's correction.

- The MCP gets the queue service from the view server's options (`issueQueue`), the one the
  Issues page reads. The repository's services are unchanged.
- The Settings icon of `hive.queue` is the waiting clock.
- A switch waits for the previous switch's reset while it runs. Without that, Hive off and on at
  once was refused as "Nucleus is answering" (the reset's lock), or lost its reset. The full e2e
  suite found it (`orchestrator.spec.ts`).
- Not done: Alpha Ceph is not told when the watch is turned on or off during a conversation. Its
  text is set when the conversation starts, as `{rounds}` and Hive's text are, and a running
  conversation is not told anything (686).
