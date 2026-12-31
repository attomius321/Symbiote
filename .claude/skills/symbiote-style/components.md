# Shared parts

Their classes, and the component that draws them. Class names are global: check a new one is not
taken (`grep -rn '^\.name' packages/viewer/src --include='*.css'`). Restyle the part, not your
page's copy of it.

## Toolbar (`ui/PageHead.tsx`, `ui/page.css`)

`PageHead` draws `.page-head`; the window's own parts come to it by `ToolbarFrameContext`.

- `line`, muted under the title: `null` while it is read (its room is kept, so the title does not
  move), absent when the page has none.
- Commands in `actions`: `.button.secondary` (round there), `.button` the filled one, `.icon-button`
  for an icon with an `aria-label` and a tooltip that names it and its key:
  `{...tip('Refresh', { keys: 'r' })}`. The last one, here or in `end`, stands 12 px from the edge
  (`e2e/page-frame.spec.ts`).
- Commands that belong together: `<span className="tools">` around their icon buttons.
- Views: `<Views names={…} shown onShow />` (`ui/Views.tsx`), a segmented control.
- What the ⋯ menu has too, and may leave a narrow toolbar: `.in-menu-too`.
- On and off: `aria-pressed="true"` turns the button's icon to the accent.
- What is rare: `<MoreActions actions={[…]} />`, last.
- What goes on, in the middle: `<Capsule sign word detail at progress>`; its children are the
  pop-over a click opens (`ui/Capsule.tsx`), under the middle of its pill and inside the toolbar at any
  width.

## Panes

| Class | What |
|---|---|
| `.panes` > `.pane` | A row of panes; `.pane` is a column, `--page`, a hairline between two |
| `.card-head` | A pane's strip, 36 px: an `h2` or views, `.end` at its right |
| `Inspector`, `InspectorButton`, `useInspector(keptAs, panel)` | The inspector, last in `.panes`: hidden by `]` or the button (`PageHead`'s `end`), resized at its edge, over the page under 1,280 px (`ui/Inspector.tsx`) |
| `.inspector-section` > `.section-head` | Its sections, a hairline between; the name, `.count` after it, `.end` at the right |
| `.fact-list` (`dl`) | Facts: the name right-aligned in 92 px, the value beside it |
| `Resizer` | The handle over a pane's hairline (`ui/Resizer.tsx`) |
| `PageSidebar` | A page's own list in the sidebar's place: Settings' sections, a review's files (`shell/PageSidebar.tsx`); the page's `back` stands over it |

## A list one walks (`ui/lists.css`)

`<section className="pane list-pane">` > `.list-rows` > `.list-group` (an `h2` or `h3`, `.count` at
its end) and `.list-row` (a button or a link; `.picked`, `aria-current` or `aria-selected` for the
one shown), then `.list-foot` with what narrows it: `<FindField filter><input …/></FindField>`.

- One line: `.icon`, `.list-name`, `.list-end` (its state's sign or a word). 32 px.
- `.list-row.tall`: `.list-line` (`.list-name`, `.list-end` its time), then `.list-more` lines under
  it: a branch, an author, a sign and its word. Hairlines part them by themselves, and a
  `.list-group` right before their `ul` stands over their names.
- The picked row is filled with the accent; grey while the keyboard is in another pane.

## A group on a page

`h2.group-title`, `.group` > `.group-row`: `.group-words` (`.group-name`, `.group-about` under it),
`.group-end` with its control. Settings and New Workspace.

## Nothing to show (`ui/Nothing.tsx`)

`<Nothing icon title action>` in the middle of a pane: a heading, a sentence, the one thing to do.
`<Reading>Reading the skills…</Reading>` while its content is read; never "none" before the answer.
`<Unread icon title why onAgain>` when it cannot be read: "The skills cannot be read", why in the
server's words, **Try Again**. What was read before stays when a later read fails. A server's or an
agent's own words keep their line breaks: `.as-said`. Words for a screen reader alone, whose place
says them to the eye: `.unseen`.

## Lists and tables (`ui/figures.css`)

`.data-table` > `.table-head`, `.table-row` (52 px; `.compact` 32) with `grid-template-columns` of
the table's own; cells `.cell-2` (a title over a branch), `.cell-line`, `.cell-title`,
`.cell-branch`, `.cell-muted`, `.cell-num`, `.cell-end`. `.feed` > `.feed-event` for events by time.
`Gauge` for how much of a limit is used.

## States (`ui/icons.tsx`, `ui/icons.css`, `ui/status.css`)

- `<StatusLabel tone="you">Plan ready</StatusLabel>`: `you`, `run`, `ok`, `warning`, `error`, `info`
  (paused), `idle` (not yet), `hive`.
- The signs alone: `WaitingIcon AskIcon SpinIcon RunningIcon DoneIcon IdleIcon NowIcon WarningIcon
  FailedIcon StoppedIcon PausedIcon`. Their colours are their own; on a filled ground wrap them in
  `.on-accent`.
- Steps: `StepList` in an inspector's Progress (a sign, a name, a word at its end), `StageTrack` in
  a cell (bars).
- A date: `ui/when-words.ts`: `listTime` at a row's end, `whenWords` in a sentence, `dayHeading`
  over a day's rows, `longDate` in a tooltip. A clock: `clockWords`, `timeOfDay` (`ui/clock-words.ts`), with
  `className={clockClass('row-when', words)}` where it may be one.
- Loading: `<Loading>Reading…</Loading>` (`inline` in a line), its words ending in an ellipsis; a
  skeleton only for a list's first read.

## Controls (`ui/controls.css`)

| What | Class |
|---|---|
| The way back: an arrow and where it goes | `BackButton` (`ui/BackButton.tsx`); a page gives `PageHead` its `back` |
| The filled button; push buttons; back out; destructive | `.button`; `.button.secondary`; `.button.ghost`; `.button.danger` |
| An icon button, 24 px in a row, 28 in the toolbar | `.icon-button` (`.plain` with no ground) |
| A text field, a text area, what finds | `.field`; `FindField` |
| A pop-up button; one in a heading, with no ground | `select`, `.pop-up-button`; `.pop-up` |
| A slider | `.slider` |
| A box to tick, a switch, a radio | `input[type='checkbox']`, `[role='switch']`, `[type='radio']` |
| A segmented control | `.scopes` > `.scope`, `.active` |
| A link, a word that acts | `.link` |
| A chip of metadata; a count of a change | `.chip`; `.chip-added`, `.chip-removed`, `.chip-modified` |
| A key in a sentence | `kbd` |

## What opens

- A menu: `MoreActions`, `RowMenu`, or `<div ref={glassRim} className="more-menu over" role="menu">`
  with buttons; `<hr>` parts them.
- A pop-over: `.over` with your own class for its place and size.
- A question: `.dialog-backdrop` > `.dialog.over` with an `h2`, a `p`, `.dialog-buttons` (backing
  out first, the filled one last).
- Help: `<Help label="This page's keys">…</Help>`. A tooltip:
  `{...tip('Words', { keys: 'g', side: 'bottom' })}`.
- A notification: `shell.notify({ text, error?, href? })`.

It unfolds from what was clicked: `transform-origin` is the middle of its button, or the pointer
(`e2e/unfold.spec.ts`). `useDismiss` closes it on a press outside and on Escape.

## A review, a diff, the graph

`diff/` and `graph/` have their own parts (`.file-box`, `SymbolNode`, `CodeText`): a file's lines
are the same in a review, Git and a merge. Severity: `FailedIcon` for an error, `WarningIcon` for a
warning, with the count or the words.
