# Fix — What a night of Hive mode ran into

[Index](../PLAN.md) · [Journal](../journal/fix-hive-night-problems.md)

**Status:** merged into `main` on 2027-01-01; built 2026-12-31, on branch `fix/hive-night-problems` (from `main` at `722aa22f`).

**Problem** (the person: "i want you to loop it, and solve each one"). Alpha Ceph drove another
project through a night of Hive mode and wrote down what went wrong. Hive's records and logs of that
night say what was behind each point:

| # | What Alpha Ceph reported | What was behind it |
|---|---|---|
| 1 | Findings dropped, the commit approved | Solved before this fix, by [the reviewer in the workspace's folder](fix-hive-review-in-place.md) |
| 2 | Hive loses sight of a working agent, 6 times | Hive's message came too soon after the session's stop. Claude Code took it into a copy of the session, without the workspace's settings, so nothing it did was recorded. Hive stopped at once |
| 3 | One of those stops waited almost 8 hours | Alpha Ceph could start an agent again once for each kind of stop, then needed a Confirm |
| 4 | A watch did not report a stop | The tool `wait` heard only what changed while it ran. A stop that fell between two of them was never told |
| 5 | The reviewer lacks packages and images | Packages: solved by the same fix as 1. Images: as 8 |
| 5 | Three rounds run out on big screens, 4 times | 3 rounds were fixed in the code, and every review went through the whole change anew |
| 6 | A new agent gets the brief, not the open findings | The stop deleted the message that Hive had for the agent |
| 7 | A database that never answered counted as a failed round | Hive sent every failed check to the agent at once, as a problem of its code |
| 8 | The reviewer only reads what needs Docker | Its commands have no network and no socket, so no Docker and no database |
| 9 | A reviewer deleted a temporary folder that was not its own | Claude Code lets every sandboxed command write in one temporary folder that all sessions of a person share |
| 10 | Clean-up asks for a Confirm where nothing can be lost | The rules knew one way to be done: merged into `main` by the merger |
| | Alpha Ceph's own mistakes: a message during a check, no watch for 3 hours, held-back findings not seen, a wrong time | Nothing kept it from any of these, and no answer of Symbiote's tools told it |

Two of these can be counted in all of Hive's records on this machine:

- **Checks**: 169, of which 22 failed. 8 of the 22 were on a commit whose check passed later, with
  nothing changed.
- **Reviews**: 140 in 88 runs. 26 of the 88 first reviews found something, and 32 of the 52 later
  ones did again, most of it small cases in code that the first review had been through.

**Goal**: a night in Hive mode stops only for what needs a person. A stop says what it is and what
was open. What Hive could not see, or the machine caused, is not the agent's round. Normal mode stays
as it is, but for two things: a message to a live session waits a second, and what a merge's check
leaves running is stopped.

## Hive keeps sight of the agent (item 2)

- **The wait.** A resume within 150 ms of `claude stop` starts a copy every time, and from 200 ms on
  it woke the session 12 times out of 12 (Claude Code 2.1.358). A message now waits 1 s after the
  stop (`session-wake.ts`).
- **A copy all the same** is ended, and the message goes into one that is started with the
  workspace's settings. Its hooks record it, and it becomes the workspace's session.
- **A turn nobody recorded** is read from the branch, once its agent has rested a minute:

  | On the branch | Hive |
  |---|---|
  | A new commit | Checks it |
  | Files not committed | Asks the agent to commit them |
  | Neither | Sends its message once more, and stops only when that is not seen either |

- The page agents wake the same way. A copy of Nucleus ran without its gate.

## Rounds (item 5)

- **`hive.rounds`** is a setting, 1 to 20, and 5 by default. It is read as each round ends, so a
  change holds for a workspace at work.
- **A branch's first review** goes through all of the change. It is asked for every defect it can
  show, and for the same mistake elsewhere in the change.
- **A later review** is told the commits and files since the last one, and looks at less:

  | It looks at | And reports |
  |---|---|
  | The defects before | Each that is not fixed, in every place that has it |
  | What changed since | Every defect it can show |
  | The rest of the change | Only what is serious: data lost, someone let in, an ordinary case that stops a person, something the brief asks for left out |

- **A small defect there is named, not sent.** The review lists it (`minor`). It is in the record,
  under the review in the Run view, and in the approval or the request's text.
- **`hive.review`** asks the agent to look for the same mistake in the rest of its change. In one
  workspace four reviews in a row had found one mistake in four places.
- **A review has 45 minutes and $10**, not 30 and $5. One that is cut off gives nothing, and after two
  of them Hive lands the work unreviewed. First reviews on record took up to 23 minutes, and cost up
  to $4.21.
- Hive still never lands over a defect that is proven, or that its test gave no answer about.

## A failure of the machine's (item 7)

- **A second try, at once.** A command that fails runs once more before it counts, in Hive's check and
  on Hive's merges. One that was ended for its time does not.
- **The agent is asked first whether its change causes it** (`hive.check`), and what to do when it
  does not: change nothing, say why, and end the turn.
- **A check that fails again with nothing changed** waits 10, 20, then 40 minutes. The agent is told
  again only when the failure reads differently. None of this takes a round, and when the check
  passes, the round its first failure took is given back. After the fifth failure Hive stops, and says
  that it is this. The waits come to 70 minutes; on record, what passed later did so within 3 to 8.
- **A landing's check** that fails on the same commit waits the same way, and takes no merge.
- **What a check leaves running** in its folder is stopped at its end, by a mark in its environment. A
  server left on its port had made the next check fail.

## Stops, and starting again (items 3 and 6)

- Every stop goes through one function. The record has its kind, and what the agent was asked or was
  about to be.
- **`hive.restarts`**, 0 to 20 and 1 by default, is how often Alpha Ceph may start an agent again for
  each kind of stop. The person can raise it for a night.
- **An agent started again is told** what its branch holds and which files are not committed, why Hive
  stopped the workspace, and what was open, word for word (`hive.again`).

## What Alpha Ceph is told, and when (items 3, 4 and its own mistakes)

- **Its tools say what Hive says.** `workspaces`, `workspace` and `overview` gave the agent's state
  alone, and Hive stops a workspace while its agent is at rest. Each now has Hive's step and round,
  the stop's kind and note, the last check, and the last review with its defects counted by kind:
  proven, not proven, small.
- **A stop is news until it was told.** `wait` answers at once with what this conversation has not
  heard, also when it fell while Alpha Ceph was busy elsewhere. It no longer ends at each turn of a
  writer's: those are Hive's.
- **Its turn does not end while nobody waits.** A hook at the turn's end asks `symbiote view` whether
  a `wait` is missing. If so, the turn goes on with the words to call it.
- **A message does not stop a check by accident.** Hive ends the check or review it runs once the agent
  has a new prompt. `reply` now refuses meanwhile, says how long it has run, and sends with
  `stop: true`.
- **Times are by the machine's clock**, with their offset. They were in UTC, and were read as local.

## Cleaning up (item 10)

A clean-up goes without a Confirm where nothing can be lost, read in git as it goes:

| How the work ended | Before | Now |
|---|---|---|
| Merged into the default branch | At once | At once |
| Landed by Hive in another branch, whose tip holds its commits | Asked | At once; its branch goes too |
| A task that only looks, answered, with no commit | Asked | At once; its branch goes too |
| Files not committed | Refused | Refused |
| A commit made with no branch checked out, which no branch holds | Could go with the folder | Refused |
| Anything else not merged | Asked | Asks |

- Of several in one call, only those that must ask wait for the person.
- A branch goes only while it is at the commit that git was asked about, and never by force.
- History says "Merged into release" and "Answered", where it said "Branch kept" or "Not merged".

## What the reviewer reaches (items 5, 8 and 9)

- **`hive.reviewer.reach`** is `confined`, as before and by default, or `check`: what the project's own
  check reaches, so the network, this machine's servers and Docker. The check runs the agent's code
  with that reach already. Settings → Hive Mode → Running reviewer has it, and says what it risks.
- **What it writes is thrown away with either.** Claude Code's sandbox opens no socket and no port, so
  with `check` bubblewrap confines each command (`CLAUDE_CODE_SHELL_PREFIX`).
- **A test must fail twice** there to prove a defect. A server that is slow to start fails one too.
- **A review of an issue's work stays confined**, since anybody can write an issue. So does one in a
  copy.
- **A review's temporary folders are its own**, `/tmp` and the one that `TMPDIR` names. It sees none of
  the machine's, and can delete none.
- **A defect that a confined run could not show** says that it ran confined, and names the setting.

| What a review's test asks | Before, and `confined` now | `check` |
|---|---|---|
| Packages in the folder, and the caches of uv, go and npm in the home folder | Work; what is written is thrown away | The same |
| A server of this machine, the internet | Refused | Answered |
| A socket in the desktop's run folder, or one in `/tmp` that a variable names | Not there | Answered |
| Docker | Not reached | Its own Alpine and Redis containers ran |
| A folder of somebody else's in `/tmp` | Not seen | Not seen |

## Verification

1. **Tests first**, red for the right reason, for each part, in the runner's tests with stand-ins for
   the agent, the reviewer and the merger; the pages' in a browser.
2. **On the real Claude Code**, where its own behaviour decides: when a stopped session takes a
   message, and what a hook, a shell command and a review's folder do there.
3. **Real reviews** of small projects with planted mistakes, asked as before and as now.
4. `pnpm check`, `pnpm build`, the browser tests.

**Known limits**

| Limit | What happens |
|---|---|
| A copy that Claude Code started, before Hive ends it | It works about a second without the workspace's hooks and sandbox. What it spends is counted once it is found, not while it works |
| A failure of the machine's that lasts more than 70 minutes | Hive stops after the fifth failure, and says that the check fails with nothing changed |
| What a check leaves running outside its folder, or on a Mac | It stays. Nor does Hive end a container that a check started |
| A small defect that a later review names | Hive does not have it fixed: it is for the person to read |
| Serious or small | The reviewer's own judgement |
| A usage limit, an error or Esc ended Alpha Ceph's turn, `symbiote view` restarted, or the issue queue started work while nothing else ran | Nobody waits for Hive's next stop until Alpha Ceph's next turn, which hears of it at once |
| Nucleus on Codex | It has no such hook: the same |
| The person's own message during a check, from the page | It ends the check, as before; the page does not warn |
| Work squashed or rebased on the forge | Its clean-up still asks: git does not show its commits in the other branch |
| The person's own Clean Up on the page, of work that Hive landed in another branch or only answered | It still says that this is not merged, and keeps its branch. Alpha Ceph's takes both |
| `check`: a container that the reviewer did not start | It could change it. It is told to touch only what it starts; nothing enforces that |
| `check`: what the reviewer can read | It could send it: it has the network and the person's sign-in files, as the check has |
| `check`: a review stopped halfway | Its containers stay, named `symbiote-review-…` |
| `check`: a Claude Code that does not know `CLAUDE_CODE_SHELL_PREFIX` | Its commands stay in the layer, but could write in Claude Code's own folder, as the check can. 2.1.358 knows it |
| A home folder with a mount inside | It takes no layer (1354), so its reviews work in a copy, always confined |

**Decisions** (1358–1386 and 1390–1394, free on `main` and every branch on 2026-12-31):

| # | Question | Decision | Why |
|---|---|---|---|
| 1358 | How many rounds may a workspace take? (replaces 654's fixed 3) | **`hive.rounds`: 1 to 20, 5 by default, in Settings → Hive Mode → Limits; read as each round ends** | 4 stops of one night were the third round of a big screen |
| 1359 | How often may an agent be started again without the person? | **`hive.restarts`: 0 to 20, 1 by default, for each kind of stop, beside the rounds** | One lost turn held the work for almost 8 hours |
| 1360 | When does a failed command of a check count? (amends 654) | **Once it failed twice: it runs again at once. One ended for its time does not run again; the step keeps the first try's time (`first`)** | 8 of 22 failed checks were on a commit whose check passed later |
| 1361 | What does a stop say of itself? | **Its kind, in the record, on the card, in the timeline; the words go by the kind, not by the round it fell in** | A stop on the last round read as "its rounds ran out", whatever it was for |
| 1362 | How does a message reach a live session? (amends 720) | **One second after the stop. A copy that Claude Code starts all the same is ended, and the message goes into one started with the workspace's settings, which becomes its session. The page agents too** | A resume within 150 ms of a stop starts a copy every time, and a copy has no hooks |
| 1363 | Whose is a copy's spend? | **Its own past what it was copied from: counted once** | A copy's transcript holds its original's |
| 1364 | What of a turn that nobody recorded? (replaces 719's stop at once) | **It is read from the branch, once its agent has rested a minute: a new commit is checked, files are asked to be committed; with neither, the message is sent once more, then Hive stops** | The person: "when the agent has committed and stopped, check the commit anyway" |
| 1365 | What of a check that fails again with nothing changed? (amends 716) | **It waits 10, 20, then 40 minutes; the agent is told again only when it fails with other words; no round is taken, and a pass gives back the round that the first failure took** | It is not the agent's to fix. The same words on 6 of 9 such failures on record |
| 1366 | What is kept at a stop? | **What the agent was asked, or was about to be (`open`)** | The stop deleted it, and the findings of the last round with it |
| 1367 | And when it keeps failing? | **After the fifth failure Hive stops, kind `check`: its check fails with nothing changed** | It says to the person that the machine is to be looked at, not the change |
| 1368 | A landing's check that fails on a commit it failed on before? (narrows 769) | **The second try of 1360; the next landing waits as 1365; no merge is counted** | The two merges were spent on a Docker that hung |
| 1369 | What of what a check leaves running? | **Stopped at the check's end where it runs in the check's folder, by a mark in its environment, `SYMBIOTE_CHECK_RUN`; a killed Symbiote's check too (Linux)** | A server left on its port made the next check fail |
| 1370 | How often may Alpha Ceph start a stopped agent again at once? (replaces 1124's once for each kind of stop) *(partly superseded by 1395 of NU12)* | **As often for each kind of stop as `hive.restarts` says; past it, and always at 0, its Confirm names the setting** | The second lost turn of the night waited for the person |
| 1371 | What do Symbiote's tools say of a workspace that Hive drives? (extends 1127, 1155) | **Hive's step and round, a stop's kind, note and time, what runs, the last check and review; `workspace` also every review in counts, the last findings and what was open** | They gave the agent's state alone, and Hive stops while the agent is at rest |
| 1372 | And a stop that falls between two `wait`s? (amends 364's `wait`) | **It is news until Nucleus's conversation was told of it, by `wait` or by a tool that lists it, and the next `wait` answers at once. A writer's turns and a merge's steps are no news** | `wait` compared the states at its start with those after |
| 1373 | And while no `wait` runs? (364 and 907 hold; `wait` takes up to 25 minutes for Alpha Ceph, not 10) | **A Stop hook in Alpha Ceph's settings asks `symbiote view` at each turn's end. The turn goes on, once for each `wait` that is missing, with the words to call it. An error, or 3 s without an answer, lets it end** | Symbiote starts no turn of an agent's. On the real Claude Code a stop then started the next turn within 1.5 s |
| 1374 | Which clean-ups go without a Confirm? (widens 1124's "merged") | **Of Hive's workspaces: merged; landed in the branch they started from, where git holds their commits; answered, with no commit. A branch goes only at the commit that git was asked about. Refused: a commit on no branch, and `unmerged: true` where nothing needs it** | They waited for the person, and nothing could be lost |
| 1375 | What does History say of them? (extends 566) | **"Merged into release", "Answered": the record keeps `landed` or `answered`** | They read as not merged |
| 1376 | Several clean-ups in one call, of which some must ask? (amends 987, 1126) | **Those within the limit go at once and the Confirm lists the rest; the answer has each one's outcome** | One past the limit held them all |
| 1377 | A message to an agent whose check or review runs? (narrows 360) | **`reply` refuses, says how long it has run and what a message does to it; `stop: true` sends it** | The message ends the check, which starts anew after the agent's turn |
| 1378 | How is a review said whose findings are not proven? (extends 1357) | **Counted apart (`unproven`), each with why; Alpha Ceph's text says that it is no pass** | Alpha Ceph had reported such reviews as passed |
| 1379 | Whose clock do the tools' times go by? | **The machine's, with its offset, while Hive is on** | They were in UTC, and the person was told an hour that was not theirs |
| 1380 | What may Hive's running reviewer reach? (narrows 677) | **`hive.reviewer.reach`: `confined`, the default and written as no key, or `check`, what the project's check reaches; read as each review starts, and Symbiote's runs of its tests reach the same** | The check already runs the writer's code with that reach. It is never on in silence |
| 1381 | Which reviews stay confined whatever it says? | **One of a workspace from an issue, and any in a copy** | Anybody may write an issue. In a copy only Claude Code's sandbox confines, and it opens no socket |
| 1382 | How is the wide reach given? | **Claude Code's sandbox off, and our bubblewrap round each command (`CLAUDE_CODE_SHELL_PREFIX`), Claude Code's folder read only to it; sockets found by what listens and what the environment names** | No list of tools. A layer passes no call on to a socket below it |
| 1383 | Whose are the temporary files? (extends 1355) | **The review's own: `/tmp` and the folder that `TMPDIR` names. In a copy a folder of its own, the shared ones neither read nor written** | Claude Code lends every sandboxed command one folder that all sessions of a person share |
| 1384 | What is the reviewer told of it? | **Its reach, after what it is asked, and a name for what it starts (`symbiote-review-…`); the review's log has it too** | Its instructions are the person's to change |
| 1385 | What does a finding say whose confined run proved nothing? | **That it ran confined, and the setting, where that would change it** | A fact, not a guess at the cause |
| 1386 | When is a defect proven in the wide reach? (amends 678) | **When its test fails twice in a row; confined, once, as before** | In a real review a container's port refused for five seconds, and that counted as a proof |
| 1390 | What is an agent told that is started again? | **`hive.again`, at the end of its start prompt: the branch's commits and the files not committed, why Hive stopped, what was open, word for word** | It got the brief alone, and Alpha Ceph had to send the findings itself |
| 1391 | What does a review look at? (amends 676) | **The first: all of the change, every defect it can show. A later one: the defects before, what changed since, and of the rest only what is serious. All of it again once the history was written anew** | 32 of 52 later reviews found something again, mostly small cases that the first had been through |
| 1392 | What is the agent asked about a defect? (extends 679) | **To look for the same mistake in the rest of its change** | Four reviews in a row found one mistake in four places |
| 1393 | What becomes of a small defect that a later review leaves? | **It is named (`minor`): in the record, under the review on the page, in the approval and the request's description. The agent is not sent it** | A summary is as easy to miss as the findings that were once dropped in silence |
| 1394 | How long may a review take, and how much may it report? (replaces 676's 30 minutes and $5) | **45 minutes and $10; the tests of 20 defects run again, not of 10, and it is asked for the most serious first** | A review cut off gives nothing, and after two of them the work lands unreviewed. Of 88 first reviews one took 23 minutes and one $4.21, one reported 10 defects, and a first review is asked for more now |

## As built

- **The run folder is replaced in a review, not layered.** A desktop has mounts in it, and an
  unprivileged layer cannot be laid over those.
- **A test must fail twice where a review reaches the machine** (1386). A real review showed the need.
- **A copy may read its repository when that lives in `/tmp`.** Hiding `/tmp` had hidden it too.
- **"Its test gave no answer"**, not "could not run", is what the pages and the agent read of a defect
  that is not proven. A test that failed once and then passed is one now.
- **Of several clean-ups in one call, only those that must ask wait.** One that asked had held them all.
- **`wait` takes up to 25 minutes for Alpha Ceph**, not 10. Claude Code ends a call that is silent for 30,
  and a quiet night costs it one short turn each time.

**Results**

Four real reviews (Opus, high effort) of two small projects with planted mistakes, each the second
review, after a fix:

| What was wrong | Asked as before | Asked as now |
|---|---|---|
| The fix broke one case; two older mistakes lose data; the rest small | 6 sent back, 2 of them small | 3 sent back, the ones that matter; 3 small ones named |
| Only small ones left | 1 sent back: one more round | Approved; 2 small ones named |

- They took 12 to 40 s and $0.80 together, and every defect sent back was proven. The two asked as now
  ran again on the finished code, for $0.33, and came out the same: 3 and 3, then approved and 2.
- These are two small projects. They show that the reviewer keeps to what it is asked, not how many
  rounds that saves.
- Of 169 checks on record, the second try at once and the waits would have kept 8 of the 22 failures
  from taking a round.
- Three real reviews of small projects by Haiku. With `check` it found the planted mistake with a Redis
  of its own for each test, and removed all six containers. In a copy, the code before this fix read
  and deleted a marker in the shared temporary folder. The new code did not see it.
- A review's folder opens in 50 ms confined and in 68 to 81 ms with `check`.
- On the real Claude Code (2.1.358, over stand-in workspaces) Alpha Ceph's turn went on 0.1 s after its
  answer, called `wait` and ended. A stop at 25.0 s had started its next turn at 26.5 s.
- `pnpm check`, with 5,582 unit tests, and `pnpm build` pass. 14 tests of To Check's in a browser are
  skipped here: this machine lacks the Chromium they need.
- The browser tests ran on Chromium 1260: the viewer's 729 and the nexus's 41. One failed. It still
  expected Hive to stop at once, where it now looks for two minutes (1364). It is corrected, and
  passed with 138 others on the final code: Hive's, Settings', History's, Nucleus's and Live's.
