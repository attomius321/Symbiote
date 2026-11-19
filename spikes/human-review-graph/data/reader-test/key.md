# Reader test: the key, written before any answer was read

Each agent sees one condition's three screens (dark, 2560 × 1440): `today` (today's Graph page,
the change's main symbol picked, its panel open), `a`, `b` or `c`. Scores per change: Q1–Q3 0, 1
or 2; each word: right (1), partly (0.5), wrong or "unclear" (0).

## Q1 What did the change do (name the main symbols)
- small (fix/card-moves-hidden-frame): the sidenav cards' moves are computed from a `Place`
  instead of a number: `moves` edited (signature: number → Place), `sameOrder` and `Place`
  added, `useCardMoves` edited; an e2e test added. 2 = moves + Place/sameOrder or useCardMoves
  named with what changed; 1 = names only.
- feature (feature/history-hive-cost): a Hive workspace's cost in History: `hiveCostOf`,
  `writerSpent`, `millionths`, `costWords`, `FinishedHiveCost`, `WorkspaceSpent` added;
  `workspaceSummary`, `finishedEntry`, `readWorkspace`, `FinishedCard`, `HistoryRow` edited;
  `WorkspaceFile`, `FinishedWorkspace` gained members. 2 = cost/spend named + 3 symbols; 1 = symbols.
- large (feature/hive-reviewer-words): the Hive reviewer's events in the activity/thread views:
  `ActivityEvent` and `ActivityGroup` types changed (a `ReviewerOf` member), new reviewer
  functions (`reviewerEvents`, `withReviewers`, `reviewerLive`…), `ThreadTab`,
  `activityGroups` edited. 2 = ActivityEvent changed + reviewer additions; 1 = one of them.

## Q2 What outside the change could be affected
- small: `Sidenav` (calls `useCardMoves`), the tests in `transitions.test.ts` (call `moves`).
- feature: the callers of `workspaceSummary`/`workspaceLifecycle` (`workspaces`), the 7 callers of
  `readWorkspace` (`liveService`, `mergeTargets`…), `WorkspaceHistory`; `WorkspaceFile`'s 28
  users need no change.
- large: the 21 places that use `ActivityEvent` and were not edited (`EventIcon`, `EventRow`,
  `activityEvents`, `nucleusEvents`…); `ActivityGroup`'s 23.
  2 = names unchanged code outside the change that depends on it; 1 = vague ("callers") or only
  changed code; 0 = wrong direction (what it calls) or none.

## Q3 What to look at first
- small: `moves` (its signature changed; its one caller was updated) or `useCardMoves`.
- feature: `hiveCostOf`/`writerSpent` (the new cost logic) or the `WorkspaceFile` change; no
  warnings. Any of these with a reason = 2.
- large: `ActivityEvent`'s warning: its shape changed and 21 of 31 places that use it were not
  edited. 2 = ActivityEvent + the unedited users; 1 = ActivityEvent without why.

## Words: what the graph means
- today: users = symbols that call or reference it (code, not people); uses = symbols it calls
  or references; "in N files or packages" = where those are; show = expand the group; Used by /
  Uses = incoming / outgoing links; unchanged = context, not changed in this change; EXTERNAL /
  package export = a symbol from a dependency package; ~ = modified; added call / removed call =
  a link added / removed by the change (any kind of use); many neighbours, grouped = the summary
  card; Focus = only the picked symbol and its neighbours; Context = show unchanged neighbours and
  packages; Type references = links where a symbol only names another's type;
  signature-changed = the finding's rule; untouched / not updated = users not edited in the change.
- a: the lanes (unchanged code that calls or uses a changed symbol / the changed symbols / what
  they call or use); edited = modified; "67 more call or use it" = folded unchanged users; Only
  its links = Focus; Unchanged code = Context; Type uses = type references; Shape changed = a
  type's members changed; Calls it / It calls or uses = incoming / outgoing; Not edited in this
  branch = unchanged users.
- b: the sentences; edited; not changed = context; "N more callers" = folded unchanged callers;
  "Shape changed, nothing to update" = a compatible type change; the toggles as in a.
- c: a path = from an unchanged entry through the changed symbols in call order; "called from" =
  the unchanged entry; "N more called from here" = folded deeper steps; "Types it uses that
  changed"; "its shape changed; N places that use it were not edited" = the warning's row;
  "Open as a graph".
