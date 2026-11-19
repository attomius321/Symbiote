# Maps and diagrams: how other tools show connected, dense information

Research notes for the human review graph spike. Read 2026-11-19. Quotes are the tools' own
words. "Unverified" marks what no page I could load confirmed.

Sources that failed to load: every bloomberg.com and techatbloomberg.com page (HTTP 403, also via
their JSON API), web.archive.org (blocked for this fetcher), the Kiali release post on Medium (403),
two Bloomberg PDF guides (no text could be extracted). Each gap is filled from another source, named
where it is used.

---

## 1. Datadog service map

URLs read:
- https://docs.datadoghq.com/tracing/services/services_map/
- https://www.datadoghq.com/blog/service-map.md (launch post)
- https://datadoghq.com/blog/dependency-map-navigator

**Node and edge.** A node is a service seen in traces. An edge is "aggregate calls from one service
to another". Nodes show the service name. The docs describe no text on edges. In the newer
Dependency Map, "Traffic volume is indicated in the map by the weights of the edges" (line
thickness, not a label). Hovering a node shows "requests per second, error rate, and average
latency".

**Direction.** Stated in the docs: "Generally, the services on the left are closer to your
customers, and the ones on the right are more likely root causes." In the inspect view, services
that depend on the selected one sit "(to the left)".

**Colour.** One channel, one meaning: health. "Service node borders are colored with red or
yellow depending on their respective Service Health state." The launch post: "The colored ring
around each node represents the most severe monitor status for that service." No colour is used
for anything else. Legend: none described.

**Overview vs detail.**
- First view: all services in one `env`, clustered. "Datadog intelligently clusters the map to
  group closely related services together"; services linked across clusters "gravitate toward the
  cluster's perimeter".
- Group by team or application. Filter by facets, a fuzzy name match, incident status.
- Hover highlights the service and animates its request traffic to show direction.
- Click: "Clicking a service offers you the option to inspect that service." Inspect isolates
  "those services that depend on your service of interest" and the services it depends on.
  "Selecting an upstream or downstream node allows you to pivot the inspection view around that
  service" — you step through the chain one node at a time.
- Click also opens a menu to traces, logs, metrics, the service page.
- Filtering keeps paths: two filtered services linked through hidden ones become one collapsed
  node instead of losing the link.

**Words.** "dependencies", "depends on", "rely on", "upstream", "downstream", "calls". No "callers".
In the service sense, upstream = the caller side (left), downstream = the called side (right):
taken from how the posts use the words ("Pinpoint performance issues in downstream services");
not stated as a definition.

**Lessons for the review graph.**
- Say the reading direction once, in plain words, and keep it: "callers on the left, what it calls
  on the right" is the same promise Datadog makes about customers and root causes.
- Inspect as a pivot: select a symbol, show only its callers and callees, and let a click on a
  neighbour re-centre the view, so a reviewer walks the change one step at a time.
- When a filter hides the middle of a path, draw a collapsed stand-in, do not drop the edge.

**Do not copy.** Force-like clustering by "closely related" (positions change between loads; we
need a stable left-to-right order). Edge weight as the only edge signal: a call graph's edges are
not traffic, a thick line would mean nothing.

---

## 2. Grafana node graph panel

URLs read:
- https://grafana.com/docs/grafana/latest/panels-visualizations/visualizations/node-graph/
- https://grafana.com/docs/grafana/latest/datasources/tempo/service-graph/

**Node.** A circle with fixed slots, each a data field:
- `title` ("the name shown just below the node"), `subtitle` ("a name, type, or other identifier").
- `mainstat` and `secondarystat` inside the circle, secondary under main.
- `arc__*` fields draw a coloured ring split into sections whose values add to 1.
- `color`, `icon`, `nodeRadius`, `highlighted`.
- `detail__*` fields fill the header of the click menu.

**Edge.** `source` → `target`, with `mainstat` and `secondarystat` shown "in an overlay when you
hover over the edge" (not drawn on the line). `thickness`, `color` (default `#999`),
`strokeDasharray` (dashed if set). `highlighted` is deprecated in favour of `color`.

**Direction.** The docs give no direction setting. Layouts: "Layered" (default, "Creates a
predictable and orderly layout", slow above about 500 nodes), "Force" (500+ nodes), "Grid"
("arranges nodes in a grid without edges, sorted by stats"). That the layered layout runs left to
right is unverified.

**Colour.** In the Tempo service graph, the ring is a stacked share of outcomes: green "Success",
red "Fault", yellow "Errors", purple "Throttled responses". Numbers inside the circle are
"response time and requests per second". The ring is the legend's only colour use; the grey edge
is neutral.

**Overview vs detail.**
- At most 200 nodes are drawn by default. Beyond that, clickable "Hidden nodes" markers show
  "approximately how many hidden nodes sit behind each edge"; clicking one expands the graph
  around that node.
- Click a node or edge: a context menu with `detail__*` fields and links. From it, "Show in Grid
  layout" switches to a sortable grid; clicking a stat in the legend sorts by it.
- Pan by dragging; zoom with buttons or Ctrl/Cmd + wheel ("Cooperative" vs "Greedy" zoom modes).

**Words.** Plain data words: "source", "target", "mainstat", "secondarystat". No upstream or
downstream.

**Lessons for the review graph.**
- Give every node the same two slots: a main stat (what changed, e.g. "+12 −3") and a secondary
  stat (risk or finding count), so the eye knows where to look on every node.
- Hide the long tail behind a counted marker that sits on the edge it belongs to ("+12 callers"),
  not in a separate card; one click expands it in place.
- A grid view sorted by a stat is a good escape hatch when the graph is too big to read.

**Do not copy.** Numbers on edges only on hover: our edges carry the meaning (which call was
added or removed), so their kind must be visible without hovering. Circles: they waste the width
that symbol names need.

---

## 3. Kiali (Istio service mesh graph)

URLs read:
- https://kiali.io/docs/features/topology/
- https://v1-45.kiali.io/docs/features/topology
- https://pre-v1-41.kiali.io/documentation/v1.24/features
- https://kiali.io/docs/features/health/
- https://v2-14.kiali.io/docs/faq/graph/
- Kiali's own UI strings, read from its public repository: `frontend/src/pages/Graph/GraphLegendData.ts`,
  `GraphToolbar/GraphSettings.tsx`, `GraphHelpFind.tsx` (https://github.com/kiali/kiali)

**Graph types.** Four views of the same traffic at different grains: "Workload", "App" (workloads
with the same app label), "Versioned app", "Service" ("a high-level view that aggregates all
traffic").

**Node.** Shape = kind. Legend "Node Shapes": "Workload", "App", "Operation", "Service",
"Service Entry". The docs confirm only that operation nodes are pentagons; the other shapes
(circle, square, triangle, diamond) are from memory, unverified. Badges on nodes, each a plain
noun: "Circuit Breaker", "Fault Injection", "Gateway", "Mirroring", "Missing Sidecar", "Request
Timeout", "Traffic Shifting / TCP Traffic Shifting", "Traffic Source", "Virtual Service / Request
Routing", "Workload Entry".

**Edge.** A request flow from source to destination. Its label is one chosen measure, picked in
the "Display" menu under "Show Edge Labels":
- "Response Time" (sub-options "Average", "Median", "95th Percentile", "99th Percentile")
- "Throughput" ("Request", "Response")
- "Traffic Distribution" (share of the source's outbound traffic, shown when below 100 %)
- "Traffic Rate" (requests per second, error percentage below it when non-zero)
A lock icon marks mTLS edges ("Security" badge).

**Colour.** Health only. "The health of Nodes and Edges is represented via a standard color system
using shades of orange and red to reflect degraded and failure-level traffic health." "The color
of an edge represents the request health between the relevant nodes." Legend "Node Colors":
"Healthy", "Warn", "Unhealthy", "Idle"; "Edges": "Failure", "Degraded", "Healthy", "TCP
Connection", "Idle", "mTLS (badge)". The health status legend: "No Health Information (NA)",
"Healthy", "Degraded", "Failure". Exact hues for healthy and TCP edges: unverified.

**Legend.** A real legend with titled sections: "Node Shapes", "Node Colors", "Node Background"
("Unselected Namespace", "Restricted / External"), "Edges", "Traffic Animation" ("Healthy
Request", "Failed Request", "TCP Traffic"), "Node Badges". Every shape, colour, badge and
animation in the graph has a line in it.

**Traffic animation.** "circles represent successful requests", "red diamonds represent errors";
denser = more requests, faster = faster responses. Off by default; "Can be CPU intensive".

**Overview vs detail.**
- "Show" options, mostly off by default "to keep graphs cleaner": "Cluster Boxes", "Namespace
  Boxes" (group nodes in boxes), "Idle Edges", "Idle Nodes", "Operation Nodes", "Rank" ("Inbound
  Edges", "Outbound Edges"), "Service Nodes", "Traffic Animation".
- Single click selects "a node, edge, or box" and fills a side panel: traffic and response-time
  charts, health, links to detail pages, traces. Click the background for a whole-graph summary.
- Double click a node opens its "Detail Graph": only that node's incoming and outgoing traffic.
- "Find" (highlight) and "Hide" text boxes take a small expression language: `name = reviews`,
  `rt > 500`, `!traffic`, `%httptraffic >= 50.0`, `rank <= 2`, `httpin > 0.5`, `has mtls`.
  "Hiding nodes also hides connected edges."

**Words.** "inbound" / "outbound" ("Inbound Edges", `httpin`, `httpout`), "source",
"destination", "Traffic Source", "Unknown" (traffic from outside the mesh). A search summary of
the 1.31–1.33 release post says Kiali renamed the health status "Idle" to "Not Ready" because
"Idle" confused people (the post itself returned 403; unverified).

**Lessons for the review graph.**
- A legend in titled sections, one line per shape, colour, line style and badge, in the same
  words the graph uses; nothing drawn that the legend does not name.
- Findings as small badges with plain-noun names on the node ("Missing Sidecar" style), not
  slugs like `signature-changed`.
- Options that add noise ship off by default and say why in their tooltip ("Off by default to keep
  graphs cleaner").

**Do not copy.** Four graph types for one dataset: a first-time reviewer will not know which to
pick. Traffic animation: there is no traffic in a diff; motion would be decoration. Colour for
both health and protocol ("TCP Connection") on the same edge channel.

---

## 4. dbt lineage graph (dbt Docs, dbt Explorer / Catalog)

URLs read:
- https://docs.getdbt.com/reference/node-selection/graph-operators
- https://docs.getdbt.com/docs/explore/explore-projects
- https://docs.getdbt.com/docs/explore/column-level-lineage
- https://docs.getdbt.com/docs/build/view-documentation
- https://www.getdbt.com/blog/guide-to-dag (redirect from docs.getdbt.com/terms/dag)

**Node and edge.** A node is a project resource: model, source, seed, snapshot, test, metric,
exposure. Nodes are "color-coded and include iconography according to their resource type"
(which colours: not stated; unverified). An edge means "built from". Edges carry no labels.

**Direction.** Left to right, in the order things are built: "upstream models are to the left of
your selected model", downstream to the right. "Upstream models are models that must be
performed prior to the current model." "Downstream relationships are the outputs from your
current model."

**Colour.** Default colour = resource type. "Lenses" recolour the same graph for one question at a
time: "Resource type", "Materialization type", "Latest status", "Model layer", "Test status"
("Pass, Error, Fail, Warn, Skipped, Reused"; the worst case wins), "Consumption query history".
"When a lens is applied, tags appear on nodes with color coding. At high zoom-out, only the tags
and colors show."

**Overview vs detail.**
- First view: the "applied state" (built models). Tests and macros are left out unless a search
  returns them.
- Legacy dbt Docs: a "mini-map" that "displays the immediate parents and children of the model
  that you're exploring"; "Expand" opens the full lineage.
- Hover: name and type. Select: highlights its relationships and opens a side panel with a
  "General" tab. Double click: the resource's page. Right click: refocus on upstream and
  downstream, downstream only, or upstream only (labels not quoted on the page; unverified).
- The search box takes the same selector grammar as the command line, so what you learn in one
  works in the other.
- Large projects "may not render"; the docs say to select a subset instead.

**The selection grammar.**
- `my_model+`: the model and "all descendants (downstream dependencies)".
- `+my_model`: the model and "all ancestors (upstream dependencies)".
- `+my_model+`: both.
- `my_model+1`, `2+my_model`, `3+my_model+4`: a number of steps ("first-degree", "parents",
  "grandparents").
- `@my_model`: descendants plus everything they need.
The `+` sits on the side of the name where those nodes are drawn: the grammar is a picture of the
layout.

**Column-level lineage.** A column is "transformed" or "reused (passthrough or rename)".
"Passthrough and rename columns are clearly labeled and color-coded in the lineage." A
"Transformation" column previews the formula that produced the values.

**Words.** "upstream", "downstream", "ancestors", "descendants", "parents", "grandparents",
"children" (dbt Docs mini-map), "depends on", "lineage".

**Lessons for the review graph.**
- A focus grammar whose shape matches the drawing: callers on the left, so "N steps of callers"
  extends left; steps counted ("1 step", "2 steps", "all").
- Label pass-through steps: a symbol that was only moved or renamed is like a "Passthrough"
  column; mark it so the eye skips it and lands on real changes.
- Semantic zoom: when zoomed out, show only the colour and a one-word tag; names and stats come
  back when zoomed in.

**Do not copy.** The words "upstream" and "downstream": dbt's upstream is what a model depends
on, a service map's upstream is who calls it. The two fields mean opposite things (see the word
list). Lenses that recolour the whole graph: a reviewer loses the meaning of a colour they just
learned.

---

## 5. The C4 model (Simon Brown)

URLs read:
- https://c4model.com/introduction
- https://c4model.com/diagrams
- https://c4model.com/diagrams/notation
- https://c4model.com/diagrams/checklist
- https://c4model.com/diagrams/code
- https://www.infoq.com/articles/C4-architecture-model/

**Levels.** "maps of your code", at various levels of detail, "in the same way you would use
something like Google Maps to zoom in and out". System context ("how the software system in scope
fits into the world around it") → container ("applications and data stores") → component
("components inside it") → code ("e.g. UML class"). "The different levels of zoom allow you to
tell different stories to different audiences." The code level is not recommended to draw by
hand: "most IDEs can generate this level of detail on demand"; "Ideally this diagram would be
automatically generated".

**Notation rules** (verbatim from the Notation page):
- "Every diagram should have a title describing the diagram type and scope"
- "Every diagram should have a key/legend explaining the notation being used"
- "The type of every element should be explicitly specified"
- "Every element should have a short description, to provide an 'at a glance' view of key
  responsibilities."
- "Every line should represent a unidirectional relationship."
- "Every line should be labelled, the label being consistent with the direction and intent of the
  relationship"
- "Try to be as specific as possible with the label, ideally avoiding single words like, 'Uses'."
- "Just make sure that any colour coding is consistent (within and across diagrams)"
- Acronyms "should be understandable by all audiences" or explained in the key.

The review checklist adds: "Do you understand the meaning of all colours used?", "...all border
styles used? (e.g. solid, dashed, etc)", "...all element sizes used?", "Does every arrow have a
label describing the intent of that relationship?", "Does the description match the relationship
direction?"

The introduction lists what goes wrong in ad hoc diagrams: notation "not explained or is
inconsistent", "purpose and meaning of elements is ambiguous", "Relationships between elements are
missing", "Generic terms such as 'business logic' are used", "Levels of abstraction are mixed".

**Colour.** No fixed palette; the rule is consistency plus a key, and care for "black and white
printers, color blindness".

**Words.** Arrows read as sentences in the arrow's direction: "Reads from and writes to", "Makes
API calls to", "Sends e-mail using" (typical C4 examples; the exact example labels are from memory
of the C4 site's diagrams, unverified). The model avoids "uses" and "used by".

**Lessons for the review graph.**
- Every edge reads as a sentence in its direction: "`saveUser` calls `validate`", "`UserCard`
  renders `Avatar`", "`Admin` extends `User`". Never "Uses" / "Used by", never "users".
- Every node states its kind in words (function, method, class, type, template, CSS rule) and every
  view has a title with its scope ("Pull request #42: 14 changed symbols in 6 files").
- Run the C4 checklist on our own legend: each colour, border style (dashed?), size and icon must
  have a line in the key.

**Do not copy.** Hand-written descriptions for every element: we cannot ask a reviewer to write
them, and generated prose would be guessing. Four separate diagrams: our files-in-projects frames
already give the zoom levels inside one view.

---

## 6. Sequence diagrams (UML, Mermaid)

URLs read:
- https://mermaid.js.org/syntax/sequenceDiagram.html
- https://developer.ibm.com/articles/the-sequence-diagram/ (Donald Bell, IBM)
- https://www.informit.com/articles/article.aspx?p=169507&seqNum=4 and the O'Reilly chapter page
  for UML Distilled (search results only; Fowler's full text not read)

**What it is.** "an interaction diagram that shows how processes operate with one another and in
what order" (Mermaid). It shows "the interactions between objects in the sequential order that
those interactions occur" (IBM).

**Reading.** Two fixed axes: "the vertical dimension shows, top down, the time sequence of
messages/calls as they occur" and "the horizontal dimension shows, left to right, the object
instances that the messages are sent to". The first message is "typically located on the left
side of the diagram for readability". One lifeline per participant ("Lifelines represent either
roles or object instances"), a box with a dashed line down. Fowler: "Typically, a sequence
diagram captures the behavior of a single scenario" (from a search snippet of UML Distilled).

**Edge.** A message. "The message/method name is placed above the arrowed line." A return is "a
dotted line with an open arrowhead back to the originating lifeline", optional. Mermaid's arrow
table: `->>` "Solid line with arrowhead", `-->>` "Dotted line with arrowhead", `-x` "Solid line
with a cross at the end", `-)` "...open arrow at the end (async)". Conditions are framed blocks:
`alt` / `else`, `opt`, `loop`, `par`, `critical`, `break`. `autonumber` numbers every arrow.
`box` groups participants; `create` and `destroy` show a participant's start and end.

**Colour.** None needed; line style (solid call, dotted return) carries the meaning.

**Lessons for the review graph.**
- A "what happens when" view: pick an entry symbol, list the calls in order top to bottom, one
  lane per symbol (or per file), the called name on each arrow. It answers "what does this change
  do" better than a graph for one path.
- Number the steps of a path (like `autonumber`) so a reviewer and a comment can say "step 4".
- Line style for a second meaning (dotted = type reference, solid = call) reads without a legend
  once learned, and survives colour blindness.

**Do not copy.** Sequence diagrams show one scenario; a pull request touches many. Static
analysis does not know call order or branches reliably, so `alt` / `loop` frames would be
guesses, and "a wrong finding costs more trust than a missing one" (Symbiote's North Star).

---

## 7. Dense professional terminals: Bloomberg Terminal

URLs read:
- https://guides.library.illinois.edu/bloomberg_user_guide/the_bloomberg_keyboard (library guide)
- https://guides.zsr.wfu.edu/bloomberg/basics (library guide)
- https://en.wikipedia.org/wiki/Bloomberg_Terminal
- https://uxmag.com/articles/the-impossible-bloomberg-makeover (critique)
- https://ixd.prattsi.org/2016/04/expert-systems-when-complexity-is-necessary/
- Failed (403): https://www.bloomberg.com/company/stories/how-bloomberg-terminal-ux-designers-conceal-complexity,
  https://www.bloomberg.com/ux/2020/08/11/consistency-more-than-just-a-buzzword/,
  https://www.techatbloomberg.com/blog/designing-the-terminal-for-color-accessibility/.
  Quotes from them below come from search-result excerpts: unverified against the full text.

**Grammar.** One command shape for everything: "TICKER <MARKET> FUNCTION CODE <GO>" (Illinois
guide), e.g. "IBM US <Equity> <Go>", "{VOD LN Equity GO}" (Wikipedia). Functions have short
mnemonics (e.g. "WEI", "BPS", "BESS"). "Keyboard keys are commonly referred to inside angle
brackets" (Wikipedia). The "Menu" key goes back "to a menu of related functions" (WFU guide).

**Colour.** Fixed meanings on the keyboard: "Red Keys = Stop Functions", "Green Keys = Action
Functions", "Yellow Keys = Different market sectors" (Illinois). "the function keys are given
specific functions and color coded, to allow users to make color associations" (Pratt). On screen,
"green generally indicates an 'up' market status, while red generally indicates a 'down' market
status", with alternate schemes for colour-blind users via "PDFU COLORS <GO>" (search excerpt of
the colour-accessibility post; unverified). An amber-on-black text convention: not confirmed by
any page I could load.

**Concealing complexity.** "We're hiding complexity ... And we do it across thousands of
functions, across domains and asset classes" (CTO Shawn Edwards, search excerpt). "This idea of
predictability is crucial to navigating the Bloomberg Terminal" (UX blog, search excerpt). "We have
to be religiously consistent" (a Bloomberg executive, quoted by UX Magazine). Changes are rolled out
in small steps because "Even something as simple as a font change or the relocation of a button
can be disruptive" (search excerpt).

**Overview vs detail.** Four panels; each function a full screen of tables. Detail is another
function on the same security, reached by the same grammar, not a click into the data.

**Lessons for the review graph.**
- One grammar for every focus action, the same in the URL, the search box and the panel (subject,
  then relation, then depth), so learning one teaches all.
- A colour keeps its meaning across every page and control: if red means "removed" on a node, it
  cannot mean "error" on a badge or "danger" on a button.
- Change words and positions rarely and in small steps; a reviewer's learned map of the screen is
  worth more than a better label shipped every week.

**Do not copy.** The look (black, amber, mnemonics like "WEI"): mnemonics pay off after weeks of
daily use; our reviewers are often first-time. The pride-in-complexity culture UX Magazine
describes: Symbiote's North Star is the reverse ("explainable beats clever").

### 7b. One more keyboard grammar: Linear (optional)

URL read: https://linear.app/enablement/guide/navigating-linear

"Press `Cmd + K` on Mac or `Ctrl + K` on Windows, then type the page or action you need." "press
`G` then `I` to open Inbox, or `G` then `M` to open My Issues." `/` searches; `?` shows all
shortcuts. Lesson: a two-key "go to" prefix plus one discoverable list (`?`) makes a large set of
moves learnable without memorising mnemonics.

### 7c. Words in code tools (for the word list)

- VS Code call hierarchy, its own strings: "Callers of '{0}'", "Calls from '{0}'", "No callers of
  '{0}'", "No calls from '{0}'" (read from `callHierarchyPeek.ts` in microsoft/vscode). Commands
  "Calls: Show Incoming Calls", "Calls: Show Outgoing Calls" (third-party docs).
- JetBrains: "the Caller Hierarchy toolbar button", "the Callee Hierarchy button"; "Type
  hierarchies show parent and child classes"
  (https://www.jetbrains.com/help/idea/viewing-structure-and-hierarchy-of-the-source-code.html).
- GitHub dependency graph: "Dependents, the repositories and packages that depend on it"; the
  sidebar's "Used by" count links to the "Dependents" tab
  (https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/about-the-dependency-graph).
  Note: GitHub's "Used by" counts repositories, so it reads as "who uses this"; on a symbol it is
  read as people.

---

## The 8 strongest lessons, ranked

1. **Label each edge with a verb that reads in its direction.** C4: "Every line should be
   labelled ... ideally avoiding single words like, 'Uses'." VS Code says "Callers of 'X'" and
   "Calls from 'X'". Our "users", "Used by" and "Uses" are the words C4 warns against: say
   "12 functions call `save`" and "`save` calls 3".
2. **One reading direction, said on screen.** Datadog: "services on the left are closer to your
   customers, and the ones on the right are more likely root causes"; dbt: "upstream models are
   to the left"; sequence diagrams: left to right, top to bottom. Callers left, callees right,
   written once as "← called by · calls →".
3. **One colour, one meaning, everywhere, with a key and a second cue.** Datadog and Kiali use
   colour for health only; Bloomberg keys keep red = stop; C4 asks for consistency "within and
   across diagrams". Keep change kind (added / removed / modified) and risk on separate channels
   (fill vs badge), and back colour with a sign, line style or word.
4. **Overview, then select, then pivot.** Selecting highlights neighbours and fills a fixed side
   panel (Kiali, dbt); a click on a neighbour re-centres (Datadog: "pivot the inspection view
   around that service"; Kiali's "Detail Graph"). This is how a reviewer follows a change one
   symbol at a time.
5. **Hide the long tail behind a counted marker on its edge.** Grafana's "Hidden nodes" markers
   show "approximately how many hidden nodes sit behind each edge" and expand in place; Kiali
   keeps "Idle Edges" off "to keep graphs cleaner"; Datadog collapses hidden middles instead of
   dropping links. Write the marker as a relation: "+12 callers in 3 files".
6. **A legend in titled sections, in the graph's own words, covering every mark.** Kiali: "Node
   Shapes", "Node Colors", "Edges", "Node Badges"; C4's checklist asks for every colour, border
   style, size and icon. Name findings as plain badges ("Missing Sidecar" style: "Signature
   changed"), not slugs.
7. **Title, scope and kind on everything.** C4: "Every diagram should have a title describing the
   diagram type and scope" and "The type of every element should be explicitly specified". Each
   node says function / class / type / template / CSS rule; the view says which pull request and
   how many symbols and files.
8. **A small focus grammar that pictures the layout, plus a path view.** dbt's `+model`,
   `model+`, `2+model` put the plus on the side the nodes are drawn; Bloomberg and Linear use one
   command shape everywhere. Offer "callers: 1 step / all" and "calls: 1 step / all", and a
   numbered "what happens when" path (sequence-diagram reading: top down, one lane per symbol).

Runner-up: semantic zoom (dbt: "At high zoom-out, only the tags and colors show") and labelled
pass-through steps (dbt's "Passthrough" / "Rename") for moved or renamed symbols.

## Words for the two directions

**Things that depend on X** (the caller side):
- callers, "Callers of 'X'" (VS Code), Caller Hierarchy (JetBrains), incoming calls
- dependents (GitHub), "Used by" (GitHub, a count of repositories)
- "services that depend on your service" (Datadog), inbound (Kiali: "Inbound Edges", `httpin`)
- downstream, descendants, children (dbt: things built from X)
- upstream (service maps: the caller side; inferred from usage, not defined)

**Things X depends on** (the callee side):
- callees, "Calls from 'X'" (VS Code), Callee Hierarchy (JetBrains), outgoing calls
- dependencies, "depends on" (GitHub, Datadog, dbt), outbound (Kiali)
- upstream, ancestors, parents (dbt: what X is built from)
- downstream (service maps: the called side; "downstream services")

Trap: "upstream" and "downstream" mean opposite things in data lineage (dbt) and in service
maps (Datadog). "Callers" / "calls" and "depends on" / "depended on by" have one meaning
everywhere.
