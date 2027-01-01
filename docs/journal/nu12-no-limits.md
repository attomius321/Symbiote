# Journal: NU12 — Alpha Ceph without limits

[Index](../JOURNAL.md) · [Plan](../plan/nu12-no-limits.md)

## NU12 — Alpha Ceph without limits (2026-12-31, branch `milestone/nu12-no-limits`, from `fix/hive-night-problems`)

The person, after [a night of Hive mode](fix-hive-night-problems.md): "I want to remove any
restriction from Alpha Ceph. He is the god, the interpretation of me. He should be able to do
anything..only in case of emergencies. Including editing Symbiote configs." While Hive is on,
nothing of Symbiote's holds Alpha Ceph any more: its session has every tool, each of Symbiote's
actions goes at once, and two new tools read and change the settings. It is told to step outside
Hive's way only in an emergency or when asked. One switch puts the limits back. Decisions 1395–1404.

**Learned**:

- **The permission mode decides before any rule.** Nucleus runs in `dontAsk`, which refuses every
  write whatever a hook or a rule allows (V41). So "no limits" is another mode, not another rule.
- **Claude Code's whole tool set hides a server's tools.** All of Symbiote's tools went behind
  Claude Code's tool search, `wait` too. The model then sees their names and not what they do. With
  `alwaysLoad: true` for the server they stay loaded (3 runs of 3, each way).
- **The act behind a Confirm was already the right one.** Past a limit, a call runs what the
  person's yes would have run. Only two calls needed more: an approval, which within its limit is
  queued as Hive's, and the start of an issue that is kept for someone.
- **A limit's words say whose turn it is.** "… : the person decides" is right when the call asks and
  wrong when it has gone. What a call went past is the same sentence without its end.
- **A text goes on forbidding what the code allows.** Five paragraphs of Nucleus's own instructions
  held it to reading and to a Confirm. A rule added after them would have argued with them, so they
  are left out.
- **What it may do and what it should do are two texts.** The tools stop nothing, so the
  instructions carry the whole weight of "only in an emergency". They say what an emergency is, what
  is none ("a faster or a tidier way"), and what the person would not do unasked either.
- **A setting changed by hand fails in silence.** A value the reader does not take is the default,
  without a word. The new tools check each value with its reader's own numbers. One test writes
  every key and reads it back with the module that uses it; another holds the list to the reference.
- **A brake has to work on what is already running.** The switch is read at each call, by the tools
  and by the gate before it refuses one. The other way round it cannot be: a session keeps the tools
  it started with, so the page says "Started with limits".
- **A test for a word that is cut must fail once.** The first one looked for a box that was not
  there and always said "cut". Measured against its row, "Past a limit" stood 120 px outside it at
  1,000 px.
- **A cause that gives the same picture is not yet the cause.** The finder's browser test had failed
  on `main` for a week, two texts 1 px apart. A font held back gave the same two rows, but waiting
  for the font changed little. The raw numbers told: the panel was 639 px wide and not 680, so still
  growing open. The measure waits for that now: 20 of 20, where 1 of 12 had passed.
- **A claim needs its exception beside it.** The page said "nothing it does waits", and the
  exceptions came twenty lines later. Both readers stopped there.

**Verification**:

- Tests first, red for the right reason: 18 of 21 of the tools, 8 of the pages. The
  other three hold what does not change, such as a call that is not proven.
- **`pnpm check`**, with 5,708 unit tests, and `pnpm build` pass.
- **The browser tests**: on Chromium 1260, the viewer's 731 and the nexus's 41. Three failed. Two
  counted Hive's prompts in Settings, 13 where there are 15 now. The third had failed on `main` for
  a week: it measured the finder's rows while the panel was still opening. All three are corrected
  and passed on the final code, with 98 others: Hive's, Settings', Nucleus's, the merges' and the
  finder's. 14 unit tests of To Check's in a browser are skipped here: this machine lacks the
  Chromium they need.
- New in a browser: a call without limits, a setting written, a call past a limit, another program
  with its key (asked, as before), and the limits put back, which hold from the next call at its
  tools and at its gate.
- **The instructions read without tools** by three models in ten situations, for $0.37: the plan has
  the table.
- **The docs read without tools** by two models, 13 questions, twice, for $0.17: all right both
  times. The sentences they had to guess at or read twice are rewritten.
- **By eye**, dark and light, 1440 and 1100 px wide: Settings with and without limits, the question
  that turns Hive on, Nucleus's page and its Activity. The reference's picture of the settings page
  is new.

**Not verified**:

- A real Alpha Ceph without limits: a stand-in plays Claude Code in every test. That the real one
  starts with every tool, and what Claude Code's own check refuses, shows at its first conversation.
  A trial with a hook that allows every call was refused by the safety check of the session that
  built this, and was not done another way. No part of the design answers "allow" to everything.
- A model without `auto` mode, and anything of this on macOS, on Windows or on Codex.

Merged into main (2027-01-01).
