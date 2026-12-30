# Tokens

`packages/viewer/src/ui/base.css` declares every token with its **solid** value, dark then light, then the
accents. `ui/glass.css` gives some of them other values under `:root[data-glass]`, dark then
light. A rule names a role and is right in both. `test/tokens.test.ts` holds each pair of colours:
words 4.5:1, signs 3:1, in both themes, all seven accents, in glass over the lightest and the
darkest picture the band allows.

| Role | Token | Notes |
|---|---|---|
| A page's pane | `--page` | In glass 86 % opaque and more: read as solid |
| The ground under a sticky head in a pane; of what opens over a page from its side | `--ground`; `--side-ground`, `--inspector-ground` | Opaque in both; a `background`, not a colour |
| The sidebar, the toolbar, the inspector | `--side`, `--toolbar`, `--inspector` | Glass. Only those three things |
| A strip over a pane, a table's head | `--strip` | The toolbar's grey when solid, a veil in glass |
| What opens | `--menu` | Through `.over`; never by hand |
| A group on a page, a well | `--raised`, `--veil` | A group; a strip a breath darker or lighter |
| The terminal | `--term`, `--term-text` | Dark in both themes |
| The graph | `--canvas`, `--node`, `--node-file` | |
| Under the pointer, picked, a track | `--hover`, `--selected`, `--fill-2`, `--fill-3` | `--selected` needs `--muted: var(--muted-on)` beside it |
| Hairlines | `--line`, `--line-side`, `--line-2`, `--edge` | Between panes and rows; the glass's own edge; a stronger one; 3:1 for a box to tick |
| Words | `--text`, `--muted`, `--muted-on`, `--text-on` | `--faint` is for marks, never words; `-on` for the words on a picked row, a segment |
| The accent | `--accent` words, `--accent-mark` marks, `--accent-soft`, `--focus`, `--ring` | What the person acts with |
| The filled button | `--primary`, `--primary-hover`, `--primary-text` | One a view |
| States, as words | `--you`, `--run`, `--ok`, `--warning`, `--error`, `--info` | Beside a sign, always; `--error-on` for a destructive button's |
| States, as fills of a sign | `--ok-fill`, `--warning-fill`, `--error-fill`, `--progress` | Through the signs |
| A change | `--added`, `--removed`, `--modified`, `--moved`, `--context`, and `-ground`, `-gutter`, `-word` | A diff's lines and counts |
| Code | `--syntax-*` | |
| Git's lines | `--lane-0` to `--lane-6` | |
| The Monitor | `--heat-0` to `--heat-3`, `--heat-ink` | One hue in three steps |
| The kinds of work | `--phase-*`, `--phase-wash` | The Activity's (528) |
| Controls | `--control`, `--control-shadow`, `--input-bg`, `--field-line`, `--lifted`, `--shadow-lift` | Through the controls |
| Shadows | `--shadow-floating`, `--shadow-lift` | Two: what opens, what is lifted |
| A tooltip | `--tip-*` | Opaque in glass too |

**Sizes** (`--size-*`, decision 1352): `body` 15 for what is read or pressed (a row, a name, a button, a
field, a menu, a table, a text); `caption` 13 for what stands beside or under it (a subtitle, a time, a
count, a section's name, a key); `title` 17, `field` 19 (⌘K's), `heading` 22. Nothing between them: two
sizes a pixel apart in one row look like a mistake. Code takes no size of its own: `code` and `.mono` are
a pixel under the words they stand among; `code` 14 is for a block of it. The person's text size moves
them a step: 12, 14, 16, 18, 20 and 13, or 14, 16, 18, 20, 24 and 15. `--leading` 20 is the line they
inherit (18 and 21). `caps` and `small` are the graph's own, declared on `.react-flow`.

**Heights** (`--height-*`): row 24 (an icon button in a row), control 28 (buttons, fields, a list's row),
tall 30 (the toolbar's), tab 32, bar 36 (a strip over a pane), foot 44 (the sidebar's foot, a settings
row), toolbar 52 (the toolbar, a row of two lines).

**Spaces**: `--pad` 16, a pane's words from its edges; an inspector's section 12 16 14; 8 between
controls, 10 between a toolbar's parts, `--field-label-gap` 6 and `--field-gap` 16 in a form, `--scrollbar` 10, the
room a scroller keeps.

**Radii**: 5 a chip and a key, 6 a field, 7 a push button and a menu's line, 8 a row, 11 a menu, 12 a
group, 14 what opens, 15 and 14 the toolbar's round controls, 20 the ⌘K field, 9999 a dot. The guard's list
is in `test/tokens.test.ts`.

**What the page sets before the first paint** (`public/look.js`): `data-theme`, `data-text-size`,
`data-platform`, `data-app`, `data-frame`, `data-window`, `data-glass`, `data-accent`, `data-buttons`,
`--g` and `--wall`. The server writes the person's choice (`appearance.json`) into the page.

## Outside the tokens

Kept by hand, with the reason: the terminal's theme (`workspaces/terminal.ts`), the merge log's ANSI
colours, the app's window before a page is there (`packages/desktop/src/frame.ts` and its test) and its
start page (`packages/desktop/start/start.css`), the pictures (`scripts/viewer/backgrounds.py`).
