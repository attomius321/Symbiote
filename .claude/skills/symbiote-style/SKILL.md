---
name: symbiote-style
description: Symbiote's style (V119) — one Mac window in glass over a background the person chooses. A full-height sidebar, one 52 px toolbar, panes that meet at a hairline, an inspector; neutral greys and one accent (blue by default), a sign and a word for each state, Inter at 15 px, a Mac's controls. Gives the page contract, the shared parts and their classes, the tokens in both materials (solid and glass, contrast checked), the traps met applying it, and how to verify a restyle. Use when restyling the viewer, adding or changing any UI in packages/viewer (its CSS, a page, a control, the graph's nodes), the projects window or the app's frame, when a screen "looks old" or "looks generated", or when the user mentions the style, the theme, the look, glass or styling.
---

# Symbiote's style

One Mac window, drawn in glass. The person asked for it on 2026-12-22, because the app "looks now
like an AI slop": "I want to look like a native mac application", then "Let's do directly the glass
version. I really like it as it is." It replaced V61–V88's near-black cards and violet (decisions
1253–1269).

- **The drawings are the reference**: `spikes/native-mac-design/`. Look at `proofs/new/<page>-dark.webp`
  and `-light.webp` before you change a page; `src/index.html?screen=<page>&theme=light&glass=30` has
  its markup, and `src/kit.css`, `src/app.css`, `src/screens/<page>.js` its values. The README there has
  "The rules" and "Where each thing goes": what moved where.
- **The shared parts and their classes**: [components.md](components.md). Take one before you write one.
- **The tokens**: [tokens.md](tokens.md). Solid values in `packages/viewer/src/ui/base.css`; the glass
  laid over them in `ui/glass.css`, under `:root[data-glass]`.
- Screenshot a running `symbiote view`'s pages: `node .claude/skills/symbiote-style/shots.mjs
  http://127.0.0.1:<port> <out dir> /git /settings …` (`--width`, `--theme`).

## The style in eight rules

1. **One window.** A sidebar the full height, one toolbar, panes. No title bar, no status bar, no page
   head under a bar, no card around a list. A page fills the window at any width; nothing is centred.
2. **Panes meet at a hairline**, edge to edge, no gap and no radius. What is about the thing shown
   stands in the inspector at the right, 340 px, in sections; it hides, and under 1,280 px it hides
   until asked for. A wide window puts things side by side; it does not stretch a line of text.
3. **Greys without a tint, one accent.** The accent is what the person acts with: the filled button,
   the focus, a link, what is on, and their turn. Not decoration. The person picks it (blue, purple,
   pink, red, orange, green, graphite), so never write a colour: use the token. Work in progress is
   grey. Green, yellow and red are done, a warning, an error: red says nothing else.
   Hive mode has no colour of its own (decision 1294).
4. **A state is a sign and its word**: a blue dot waits for the person, a grey wheel is at work, a green
   check is done, a ring is not yet, a yellow triangle warns, a red circle is an error, a red octagon
   stopped (`StatusLabel`, the signs in `ui/icons.tsx`). Never a tinted pill, never a colour alone,
   never the same fact twice on a page.
5. **Sentences, not labels.** Sentence case, no capitals, no letter-spacing. Mono only for code, a
   path in a diff, a commit's id. A heading is 600, a name 500, the rest 400: three weights, one role
   each. A name is cut only when nothing else can give way.
6. **A Mac's controls**: push buttons, pop-up buttons, boxes to tick, switches, segmented controls,
   menus of 26 px lines. One filled button a view, never a destructive one (red words). Keys stand in
   tooltips and menus, never printed on a button. What is rare goes in the ⋯ menu, not on the page.
7. **Glass for what floats** — the sidebar, the toolbar, the inspector, what opens — never for the
   content, never glass on glass. The terminal and the pages have a nearly solid ground.
8. **It recedes.** The terminal, a diff and the graph are what the person looks at. No figure for its
   own sake, no icon that says what the word beside it says, no box where space would do.

## A page

Every page of the shell is this, and so is every state of it (loading, empty, an error), because the
toolbar carries the button that shows the sidebar and the window's own buttons:

```tsx
<div className="page issues">             {/* the page's own class beside `page` */}
  <PageHead title="Issues" line="12 open" actions={…} end={…} />
  <div className="panes">
    <section className="pane issues-list">…</section>
    <section className="pane issues-read">…</section>
    <Inspector state={inspector} label="Details">     {/* ui/Inspector.tsx */}
      <section className="inspector-section">
        <h2 className="section-head">Labels <span className="count">3</span></h2>…
```

- `.page.under`: the page's one scroller goes under the toolbar. That scroller takes
  `padding-top: calc(var(--under-bar) + <its own>)` and `scroll-padding-top: var(--under-bar)`; without
  `.under` the token is 0 and the same rule holds. The inspector does it by itself. Use it for a page
  read from top to bottom (the Overview, a thread, a skill's text, an issue), not where a pane starts
  with a strip of its own.
- The panes paint `--page`; `.shell-main` paints nothing, or the glass would lie on glass. A list's pane
  at the left (Git's branches, Skills, Issues) paints `--page` too.
- The toolbar: `title`, `line` (one line, muted), `activity` (what goes on, in its middle: `Capsule`),
  `actions` (views, then commands), `end` (what must not move while the actions change), `back`. No
  icon beside a title. Its controls are round, 28 px; one filled at most.
- Rows are 28 px of one line, 52 px of two. Their words start 16 px from the pane's edge. A row that
  is picked, in a list one walks, has its own rounded ground: radius 8, 10 px from the pane's edges,
  its words 10 px inside it.
- A pane's strip (`.card-head`, 36 px) only when the pane has views or commands of its own.
- **A pane that scrolls keeps its scrollbar's room** in its right inset, so what is in it does not move as
  it begins to scroll: `overflow: hidden auto; scrollbar-gutter: stable; padding-right: calc(28px -
  var(--scrollbar))`. A table's rows go from edge to edge and need none (`e2e/page-frame.spec.ts`).
- **What scrolls moves as one layer**: `will-change: scroll-position` on each pane that scrolls. On glass a
  pane has no ground of its own, and Chromium drew it anew at every frame.
- **A narrow page** says less, by its own width (`.page` is the container `page`; `ui/page.css`): a command
  the ⋯ menu has too takes `.in-menu-too` and leaves the toolbar first, then the middle loses its detail and
  its clock, then all but its sign; under 740 px the toolbar has two lines. A page with a container of its
  own names both: `container-name: page mine`.
- **A page's commands are ⌘K's too**: `MoreActions` offers its lines by itself; a toolbar's own button is
  offered with `useCommands('page', [{ label, onSelect, findAs? }])` (`ui/commands.ts`).
- **A way back is a link and says where it goes** (decision 1292): `back={{ label: 'Back to Git', href }}`;
  `{ label, onBack }` only where it has no address. `PageHead` draws it over the page's own list
  (`PageSidebar`) while that shows, on the toolbar otherwise; on a pane's strip take `BackButton`.
  Never an arrow alone.

## Constraints the style keeps

- **Text** (the person's eyes, two 27-inch screens at 100 %): 15 px for what is read or pressed, 13 for
  what stands beside or under it, nothing between the two and nothing under 12 (decision 1352). Every
  size is a `--size-*` token ([tokens.md](tokens.md)); Settings moves the scale a step. Never shrink text to
  make it fit.
- **A line of text is whole pixels** (decision 1291): `--leading` (20 px) by inheritance, or its size and
  px, `calc(var(--size-body) + 7px)` for a text of several lines, never a factor. 13 and 15 px, and code,
  then stand on one line in a row, without a nudge: `e2e/rows.ts` reads every row (`unevenRows`), and two
  sizes a pixel apart in one (`oddSizes`). A sign beside a text of several lines stands in the middle of
  its first: `margin-top: calc((1lh - 16px) / 2)`.
- **Code among words** (`code`, `.mono`) is a pixel under them wherever it stands, and its line 2 px under
  theirs, or a line with code in it is taller than the next. A `code` that is a row of its own takes
  `line-height: inherit`.
- **Digits are the words' own** (decision 1353): Inter's figures of one width are wider, and "11" stood in
  a row as if from another font. One width where they count or are read under each other: a clock
  (`clockClass`, `ui/clock-words.ts`) and a column of figures, each in the guard's list.
- **Contrast**: words 4.5:1, signs 3:1, in both themes, all seven accents, solid and glass. In glass the
  picture behind the window is kept in a band of light, so the tokens hold over any picture
  (`ui/glass.css`'s head, decision 1260): never lay a word on glass on a wash of your own.
- **Targets** 24 px (WCAG 2.5.8, `e2e/targets.spec.ts`).
- **Fonts**: Inter and Geist Mono, the system's on a Mac by `data-platform` (decision 1258). Naming any
  other family costs 283–900 ms on Linux. Prefer an icon to a new symbol glyph.
- **No new runtime dependency** without a reason in the milestone's plan. Icons are drawn in
  `ui/icons.tsx`, on a 20-unit grid, 1.5 wide.
- **Words**: buttons and menu items in title case ("Clean Up…"), sentences and headings in sentence case; an
  empty pane's label in title case ("No Workspaces"), a real sentence in sentence case. Commas between facts,
  no middots. Curly quotes. A date by `ui/when-words.ts`, a clock by `ui/clock-words.ts`: the day first and 24
  hours, in every browser's language.
- **The pointer** is the arrow; the text beam over what is read and copied; the hand on links alone.
- **Layout never depends on selection, hover or review state** (viewer `CLAUDE.md`). A picked or hovered
  thing changes its ground, never its border's width, its padding or its weight.
- **The graph**: labels keep fixed sizes, scaled by `--symbiote-zoom`; no transition, shadow or blur on
  nodes or edges; node widths are estimated from characters (`nodeWidth`), so a font size there is a
  layout change.
- **No button answers the agent's own prompt** (828). Symbiote's own asks have their buttons.

## What makes a screen look generated, and the answer

| The pattern | The answer |
|---|---|
| A card with a border and a radius around every list | A pane; a hairline between two |
| Figures in a row over the page | What they count is on the page; a count beside its heading |
| A state as a tinted pill, an icon in a tinted tile | A sign and a word |
| UPPERCASE LABELS, mono labels | The word, muted, 13 px |
| An icon before every word | Icons where there is no word: a toolbar's commands, a file's row |
| A subtitle that explains the title | What stands there now: a count, a branch, a time |
| A key cap printed on a button | The key in its tooltip and in the menu |
| A name and its value at the two ends of a line | `.fact-list`: the name right-aligned, the value beside it |
| Names cut to "Save a cart for l…" beside a wide empty column | Two lines, or a column that gives way |
| Help as paragraphs on the page | `Help`: a "?" that opens on hover, focus or a click |

## Traps

- **Blur on the element itself** makes it hold every `position: fixed` descendant, and a blur inside it
  sees only it. So the glass is a layer (`::before`) behind the words. `test/tokens.test.ts` allows
  `backdrop-filter` on the toolbar's layer and on what opens, nowhere else.
- **What opens** takes the class `over` and `ref={glassRim}` (`useRimmed(ref)` where the component
  holds a ref too). It must be positioned, must not scroll itself (a scroller inside), and must not
  sit in an element with `opacity`, `filter` or `transform`: its blur would see nothing. Measure it by
  `offsetWidth` and `offsetHeight`: `getBoundingClientRect` reads it scaled while it unfolds.
- **A token that names another** (`--you: var(--accent)`) takes its value where it is declared, on the root:
  a pane that changes the one does not change the other. Declare both there.
- **The states' colours on glass** are a step stronger than a page's, inside `.sidenav, .page-head,
  .inspector, .git-details, .over`. What stands on glass elsewhere joins that list in `ui/glass.css`.
- **Under a toolbar that a page scrolls under there is no ground** (decision 1293): `ui/glass.css` starts
  the `.pane`'s and the `.inspector`'s below it. Another part of `.panes` with a ground of its own there
  makes the toolbar one grey over any picture (`e2e/look.spec.ts`).
- **A focus ring** needs 4 px free round the control. In a scroller, a rounded box or a line cut with "…",
  draw it inside (`outline-offset: -3px`) or on the box that clips.
- **Two flexible items that share a shrink** each lose a hundredth of a pixel, and a name ends in "…":
  let one give way before the other (`flex-shrink: 100000`).
- **A menu that is open takes the pointer**: nothing beside it shows its tooltip.
- **Drag regions ignore z-order** (`shell/frame.css`): what can be clicked on the toolbar or over it needs
  `-webkit-app-region: no-drag`. A new kind of control on a toolbar joins that list.
- **`background: var(--selected)`** on a row needs `--muted: var(--muted-on)` in the same rule: the quiet
  words lose contrast on the wash. A guard finds it.
- **The cascade is `src/styles.css`'s list.** Add a part there, never as an import in its component.
- **Names that differ only in case** (`Asks.tsx`, `asks.ts`) resolve wrongly on macOS and Windows.
- **Guards in `test/tokens.test.ts`**: declared tokens only, heights from 28 to 56 px and every font size
  from tokens, line heights without px, three weights, digits of one width only where listed, the radii's
  scale, no capitals, no tinted pill, no live blur elsewhere, contrast. They read every `.css` under
  `src/`: run them while you work.
- **Scrollbars** take 10 px (`::-webkit-scrollbar`), on the right of what scrolls. A list whose rows are
  inset 10 px gives that inset to the bar: `padding-right: 0` with `overflow-y: scroll`. A picked row that
  runs from edge to edge stops 10 px short: Git's draws its ground on in the bar's room, on the box round
  the scroller, anchored to the row (`.commits-rows`, `history/HistoryPage.css`).
- **`field-sizing: content` ignores `rows`**: give the rows' height as a `min-height` in `lh`.
- **A border on React Flow's container** moves its origin: use an outline.
- **Restarting**: `symbiote view` serves the build it started with.

## Check a page

```
- [ ] 1. The drawing beside the page, dark and light, 1440×900 and 2560×1360, solid and glass, at 1×
- [ ] 2. Every state: loading, empty, one row, many rows, a long name, an error, the sidebar hidden, a
         narrow window (1,100 and 800 px), text size Large
- [ ] 3. Spacing: the same gap between the same things; words aligned with the words above them;
         nothing cut that has room; no scrollbar where nothing scrolls
- [ ] 4. The keyboard: every key it had, the focus seen, Escape closes what opened last
- [ ] 5. npx vitest run packages/viewer/test/{tokens,styles,shared-parts}.test.ts, then the page's specs
- [ ] 6. The checks every page goes through; put a new page in each: e2e/page-frame.spec.ts (the frame),
         targets.spec.ts (24 px, whole focus rings), legible.spec.ts (each word against the pixels
         behind it), unfold.spec.ts (a panel grows from its button), look.spec.ts
```
