# How code tools draw and word a graph of code

Research for the human-review-graph spike, 2026-11-19. Question: what should a review graph of
changed symbols say, and how should it be drawn, so a first-time reviewer sees what a change does
and can follow it from one symbol to the next.

Method: vendor docs first, product source strings where the docs were vague (VS Code and IntelliJ
labels were read from their open-source string tables), blog posts after that.
Quotes are the tools' own words. "Unverified" means I saw it only in a search-engine excerpt or a
secondary source.

Pages that did not load:

- docs.scitools.com, blog.scitools.com, scitools.com: HTTP 403 (Cloudflare block) for every page.
  The Understand section below rests on search-engine excerpts of those pages. It is marked unverified.
- docs.codesee.io, learn.codesee.io, www.codesee.io: the hostnames no longer resolve. CodeSee
  appears to be shut down (it was reportedly acquired by Harness in 2024; unverified). The section
  rests on search excerpts of its docs and one third-party article.
- web.archive.org: the fetch tool refuses it.
- jetbrains.com/help/idea/hierarchy-window.html: 404. structure101.com: TLS error. The Structure101
  docs were read on sonarsource.com instead.
- blog.jetbrains.com (2010 "UML-like diff tool" post): 403. The PyCharm 2021.1 help gave the same facts.

---

## 1. Sourcegraph (code navigation; Code Insights)

URLs: https://sourcegraph.com/docs/code-navigation/features ,
https://sourcegraph.com/docs/code-search/code-navigation ,
https://3.36.sourcegraph.com/code_intelligence/explanations/features ,
https://sourcegraph.com/code-insights

- **What it draws:** no graph. It shows a hover popover on a symbol, plus a list panel at the
  bottom of the page.
- **Words:** hover buttons "Go to definition" and "Find references"; "Find implementations" (3.x
  docs). The panel "lists all references, definitions, and implementations".
- **Precise vs search-based:** results are either "precise" (compiler-grade index) or
  "search-based" (name matching). The hover marks which kind it is (per a third-party docs mirror;
  unverified as a UI label).
- **Grouping (3.36 docs):** the panel "will separate references by repository, and you can
  optionally group them by file". A "Symbol sidebar" "categorizes declarations by type (variable,
  function, interface, etc)".
- **Scale:** the panel truncates to "< 500" results. Past that, the docs send you to code search.
- **Change or risk:** none.
- **Code Insights:** time-series charts of search-query matches, used to track a migration
  across repositories. These charts are not a graph of code. The one link to us: they count a
  query over time and draw no relations.
- **Lessons:**
  - Say whether a relation is exact or a guess, as Sourcegraph separates "precise" from
    "search-based". Our name-matched or plugin-inferred edges deserve the same honesty.
  - Group a long list of uses by place (repository, then file) before showing single lines.
- **Do not copy:** the hard 500 cut-off with no summary of what was cut. Say "showing 50 of 1,240"
  instead.

## 2. GitHub code navigation and pull requests

URLs: https://docs.github.com/en/repositories/working-with-files/using-files/navigating-code-on-github ,
https://github.blog/2021-12-09-precise-code-navigation-python-code-navigation-pull-requests/ ,
https://github.blog/2017-07-26-quickly-review-changed-methods-and-functions-in-your-pull-requests ,
https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/reviewing-proposed-changes-in-a-pull-request

- **What it draws:** no graph. It shows a symbols pane beside the file, plus a popover on a
  clicked symbol.
- **Words:**
  - The popover has two tabs, "Definition" and "Reference".
  - The references list is headed by a count: "3 References".
  - The symbols pane's search scopes say "In this file", "Search for this symbol in this
    repository" and "all repositories"; "All Symbols" goes back.
- **Pull requests:**
  - Code navigation works on the "Files changed" tab. The 2021 post sells it as "letting you
    see all of the callers that would be affected by a change to a function".
  - The 2017 post adds navigation to "changed methods and functions" from the file finder, in a
    "timeline-style view". Later docs call this the "Jump to" menu (seen only in a search
    excerpt; the current docs page I fetched no longer shows it).
  - Progress is a per-file "Viewed" mark, with a progress bar in the header.
  - "Dependency review" covers manifest and lock files (package versions), not code symbols.
- **Impact:** nothing is drawn. GitHub shows a change's impact only as a list of references.
- **Scale:** repositories over 100,000 files get no navigation. Results come one file at a time
  with next and previous buttons.
- **Lessons:**
  - Head a list or a group with a plain count and a plain noun: "3 References".
  - Let reviewers jump straight to each changed function; GitHub saw the need as early as 2017.
- **Do not copy:** search-based matching by name alone. Its own 2021 post concedes "a lot of noise
  when viewing definitions and references with a common name".

## 3. JetBrains IDEs (IntelliJ IDEA, ReSharper)

URLs: https://www.jetbrains.com/help/idea/viewing-structure-and-hierarchy-of-the-source-code.html ,
https://www.jetbrains.com/help/idea/building-call-hierarchy.html ,
https://www.jetbrains.com/help/idea/dsm-analysis.html ,
https://www.jetbrains.com/help/idea/dependencies-analysis.html ,
https://www.jetbrains.com/help/idea/class-diagram-toolbar-and-context-menu.html ,
https://www.jetbrains.com/help/idea/diagrams.html ,
https://jetbrains.com/help/pycharm/2021.1/viewing-changes-as-diagram.html ,
https://www.jetbrains.com/help/resharper/Code_Analysis__Call_Tracking.html .
IntelliJ's labels were read from its string table:
https://github.com/JetBrains/intellij-community/blob/master/platform/platform-api/resources/messages/IdeBundle.properties

### Call Hierarchy and Type Hierarchy (Hierarchy tool window)

- **What it draws:** a tree, read top-down, with the chosen symbol at the root. Callers and
  callees are two separate tabs, switched by two toolbar buttons.
- **Words (verified in the string table):**
  - The buttons are "Caller Methods Hierarchy" and "Callee Methods Hierarchy".
  - The tab titles are "Callers of {0}" and "Callees of {0}".
  - Types: "Supertypes Hierarchy" / "Subtypes Hierarchy" (tooltips "Switch to Supertypes
    Hierarchy" / "Switch to Subtypes Hierarchy"); titles "Supertypes of {0}" / "Subtypes of {0}",
    "Class {0}", "Method {0}".
- **Scope:** "Project", "Test", "All", "This class", "Configure". Pinning a tab keeps it, and the
  next hierarchy opens in a new tab.
- **Method hierarchy icons:** plus means "the method is defined", minus means "defined only in the
  superclass", and "!" means "must be defined because the class is not abstract".
- **ReSharper:** the same tree under "Inspect This". The commands are "Incoming Calls" and
  "Outgoing Calls". Results open in the "Inspection Results window". "Show Ignored Usages" toggles
  greyed-out entries.
- **Find Usages:** results group by files, packages or directories ("Group By"). The Code Vision
  inlay is called "Usages". Its exact text ("N usages") is unverified.

### Dependency Structure Matrix (DSM)

- **What it draws:** a square matrix. Rows and columns are the same tree of modules and packages,
  which you expand in place.
- **Words and colours:**
  - "all dependencies always flow from green to yellow".
  - "green annotations show dependent components"; "the yellow ones show components on which the
    selected components depend".
  - "Mutual dependencies are shown in red."
- **Numbers:** a darker cell means more dependencies. An ellipsis means "more than 99". The most
  used classes are "moved to the bottom".
- **Lesson:** a good structure looks like a triangle. The view needs a mnemonic sentence just to be
  read, which says it is an expert tool.

### Analyze Dependencies

- **Commands:** "Analyze Dependencies", "Analyze Backward Dependencies" (what depends on the
  chosen scope), "Analyze Cyclic Dependencies", "Analyze Module Dependencies".
- **Viewer:** a "Backward Dependencies" toolbar toggle flips the direction. The panes are
  "Analyzed Code", "Parent Code" and "Usage".

### Diagrams (UML, and changes as UML)

- **Class diagram:** the legend has a green arrow for "implements" and a blue arrow for "extends".
  The context menu has "Show Implementations", "Show Parents", "Collapse nodes", "Expand nodes"
  and "Analyze Graph".
- **Local changes as a diagram:** "Show Local Changes as UML" (Ctrl+Alt+Shift+D), or
  "Diagrams | Show Changes". The help text describes the action as "Show changed classes".
- **Change colours (PyCharm 2021.1 help):** "Green for added elements", "Blue for modified
  elements", "Gray for deleted elements". The diagram shows "relationships between the modified
  classes". Whether unchanged classes appear is not stated.

### What JetBrains teaches us

- Title a direction with the symbol's name and a plain noun: "Callers of {0}" / "Callees of {0}".
  Do not use an unlabelled "Used by" / "Uses".
- Keep the two directions apart (two tabs, or two sides) and make switching one obvious action.
- Green, blue and grey for added, modified and removed is an existing IDE convention for a diagram
  of changes. Reuse it, or at least do not contradict it.

### Do not copy

- The help page calls callers "supertypes" and callees "subtypes" in one paragraph. Reusing
  type-hierarchy words for call direction confuses people.
- The DSM's colour-only direction (green to yellow) needs a rule to memorise. It is not for
  first-time reviewers.
- Colours do not mean the same thing across tools. The DSM's green means dependents, NDepend's
  green means callers, and IntelliJ's diagram green means added. Colour alone cannot carry
  direction.

## 4. Visual Studio and VS Code

URLs: https://learn.microsoft.com/en-us/visualstudio/ide/reference/call-hierarchy ,
https://learn.microsoft.com/en-us/visualstudio/ide/find-code-changes-and-other-history-with-codelens ,
https://learn.microsoft.com/en-us/visualstudio/modeling/map-dependencies-across-your-solutions ,
https://learn.microsoft.com/en-us/visualstudio/modeling/browse-and-rearrange-code-maps ,
https://code.visualstudio.com/updates/v1_41 , https://code.visualstudio.com/docs/cpp/cpp-ide .
VS Code labels were read from its source:
https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/callHierarchy/browser/callHierarchyPeek.ts ,
.../callHierarchy.contribution.ts , .../typeHierarchy/browser/typeHierarchyPeek.ts ,
https://github.com/microsoft/vscode/blob/main/extensions/references-view/src/calls/model.ts ,
.../references-view/src/references/model.ts ,
https://github.com/microsoft/vscode/blob/main/extensions/typescript-language-features/src/languageFeatures/codeLens/referencesCodeLens.ts

### VS Code: call hierarchy, references, CodeLens

- **What it draws:** a tree in the sidebar or in a peek. It shows one direction at a time, and a
  toggle (a phone icon) flips it.
- **Words (verified in source):**
  - Commands: "Show Call Hierarchy", "Peek Call Hierarchy", "Show Incoming Calls", "Show Outgoing
    Calls", "Refocus Call Hierarchy".
  - Peek titles: "Callers of '{0}'" and "Calls from '{0}'". Sidebar titles: "Callers Of" and
    "Calls From".
  - Empty states: "No callers of '{0}'" and "No calls from '{0}'".
  - Types: "Supertypes of '{0}'" / "Subtypes of '{0}'", with empty states "No supertypes of '{0}'"
    / "No subtypes of '{0}'".
- **References view:** results are grouped by file, each file collapsed by default and showing a
  one-line preview. The header reads "{0} results in {1} files", with singular forms for one
  result or one file.
- **CodeLens (TypeScript):** "1 reference" / "{0} references". Clicking it opens Peek References.
- **Following:** the v1.41 release notes say the view "allows reparenting the view from any
  children" (that is "Refocus"), and it "highlights calls in the active editor".

### Visual Studio: Call Hierarchy window

- **What it draws:** a tree with the member at the root.
- **Words:** under each node sit "Calls To *member*" and, for C++ only, "Calls From *member*".
  Virtual and abstract members get "Overrides *method*"; interface members get "Implements
  *method*".
- **Details pane:** shows "all lines of code in which that child member is called from the parent
  member".
- **Scope:** "Search Scope" offers "My Solution", "Current Project", "Current Document".
- **Following:** "Add As New Root" ("focus your attention on a specific subtree"), "Remove Root".

### Visual Studio: CodeLens

- **Indicators above each member:** "N references" ("0 references"), changes, authors, work items,
  reviews, bugs, and test status.
- **What clicking shows:** the references indicator lists the referencing code. Hovering one peeks
  the code. A code map of the references can be made via "Show Related" > "Find All References".

### Visual Studio: Code Maps (DGML)

The closest product to ours.

- **What it draws:** a graph of nodes nested in groups (assembly, namespace, type, member).
  Direction is chosen under "Layout": "Top to Bottom", "Bottom to Top", "Left to Right", "Right to
  Left", or "Quick Clusters".
- **Edges are coloured by relation, and "Legend" explains them:** "the purple links are calls, the
  dotted links are references, and the light blue links are field access. Green links can be
  inheritance, or they may be aggregate links". The relation names in the legend are "Inherits
  From", "Implements" and "Calls".
- **Expanding the map ("Show ..." commands):**
  - "Show Methods This Calls", "Show Fields This References".
  - "Show Types This References", "Show Types Referencing This".
  - "Show Assemblies This References", "Show Assemblies Referencing This".
  - "Show Base Types", "Show Derived Types", "Show Containing Type", "Show Overridden Methods".
- **Selecting neighbours:** "Select" > "Incoming Dependencies", "Outgoing Dependencies", "Both",
  "Connected Subgraph".
- **Context outside the code:** "The **Externals** group contains anything outside your solution …
  External assemblies show only those items that are used."
- **Scale:**
  - Collapsed groups aggregate their links: "The wider the aggregate link, the more dependencies it
    represents."
  - "Show Contributing Links" expands both ends of an aggregate link to only the items in it.
  - "Show Cross-Group Links On Selected Nodes" is the default.
  - "Filters" has "Code Elements" and "Relationships" checkboxes.
  - "New Graph from Selection"; "Refetch Children" (a group shows it when not all its members are
    on the map); "Hide Selected" / "Unhide All".
  - Search is "Find" with "Find Next" and "Select All".
- **Marking:** "Flag for Follow Up" gives a node a red background. No built-in change colours were
  found.
- **Review use:** the docs suggest this for "a code review to perform in some files with pending
  changes", by dragging the changed files onto a map.

### Lessons

- Name each direction from the selected symbol's point of view, with its name: "Callers of
  'save'" / "Calls from 'save'".
  - In a sentence, "This" works too, as in Code Maps' "Types Referencing This" / "Types This
    References".
  - Say the empty case outright: "No callers of 'save'".
- Summarise a group as "N results in M files", grouped by file and collapsed. That is our
  "12 users in 3 files" pattern, with an honest noun in place of "users".
- Let a reviewer re-root on any neighbour: VS Code's "Refocus", VS's "Add As New Root", Code Maps'
  "New Graph from Selection". This is how a person follows a change from one symbol to the next.
- When grouped, draw one aggregate edge whose width is the count. Clicking it shows the
  contributing links. Put unchanged outside code in one named group, as "Externals" does.

### Do not copy

- A green edge that "can be inheritance, or … aggregate links". The docs have to warn about this
  ambiguity.
- Colour as the only cue for relation type (purple, dotted, light blue).
- Expand-all on big maps: the docs warn that memory limits may prevent it.

## 5. Understand by SciTools (unverified: the site blocked every fetch)

URLs (seen only as search excerpts): https://docs.scitools.com/graphs/Calls_and_Called_By.html ,
https://docs.scitools.com/help/graphs/which-graph.html ,
https://docs.scitools.com/help/graphs/open-a-graph.html ,
https://blog.scitools.com/code-browsing-from-graphs/ ,
https://blog.scitools.com/5-tips-for-faster-graphs/ ,
https://docs.scitools.com/buildnotes/6.4.html , https://scitools.com/understand

- **What it draws:** call graphs named "Calls", "Called By" and "Butterfly" (the family "Calls &
  Called By"). Variants include "Simplified", "Classic", "Cluster" and "Relationship".
- **Butterfly:** puts the selected function in the middle, with callers on one side and callees on
  the other. The product page excerpt reads "Callers on the left, callees on the right".
- **Words:**
  - The depth options are "Calls Depth" and "Called By Depth" (blog).
  - Edges carry a number: how many call references link the two functions. Right-click the number
    to list the calls (blog).
  - Graph names "Depends On" / "Depended On By" and "Uses" / "Used By" are from memory and a
    search result title; unverified.
- **Scale:** the "Cluster" variant groups nodes into collapsible clusters for large graphs (6.0
  build notes). A blog post warns that "Calls & Called By" "can quickly become very slow".
  A 6.4 build note fixed classic butterflies so nodes in both trees are repeated.
- **Change or risk:** none found.
- **Lessons:**
  - The butterfly, with callers on the left, the focus in the middle and callees on the right,
    fits our left-to-right layout exactly. Make side mean direction, and label the sides once.
  - Put a count on an edge when it stands for many calls, and let a click list them.
- **Do not copy:** unlimited depth by default. Both depths should start at 1 for review.

## 6. NDepend

URLs: https://www.ndepend.com/docs/visual-studio-dependency-graph ,
https://www.ndepend.com/Docs/Dependency-Structure-Matrix-DSM ,
https://www.ndepend.com/features/dependency-graph-matrix-architecture ,
https://www.ndepend.com/default-rules/NDepend-Rules-Explorer.html

- **Dependency graph:**
  - Boxes nest (assembly, namespace, type, method), and arrows are dependencies.
  - Layout direction is a setting for the top level only. Nested sub-graphs get a direction chosen
    by heuristic.
  - Selecting an element offers "callers", "callees" and "callers and callees", with a chosen call
    depth.
  - Help bar colours: "Caller elements are colored in green, callees elements are colored in blue,
    entangled elements are colored in red".
  - Clicking an edge selects both ends and opens a "coupling graph" and "coupling matrix".
- **Scale:**
  - "Group-By"; "Cluster Complex Element Set" for sub-graphs over 20 elements, drawn as hexagonal
    "cluster" nodes with dotted borders; "Cluster Complex Assembly Set" over 20 assemblies.
  - "keep" / "remove" / "keep dependents"; "expand/collapse"; "center".
  - Search can keep or remove what it matches.
- **Change:** with a baseline, "changes map" draws code elements "added or refactored since the
  baseline". The product page calls the feature "Code Diff since Baseline".
- **Matrix:**
  - A number in each cell gives the coupling strength ("Weight on Cells": members, methods, types
    and so on).
  - Blue, green and black cells; a cycle shows as "a red square". "Triangularize"; "Indirect
    usage".
  - An "Info Panel … explains coupling with a plain-english description". A blog quotes it as
    "38 methods of the WijnDatabase assembly are using 5 members of WijnDatabase.Classes"
    (secondary source; exact form unverified).
- **Findings (rule names are sentences):**
  - "API Breaking Changes: Methods"; "Avoid making complex methods even more complex".
  - "From now, all methods added should respect basic quality principles"; "Avoid transforming an
    immutable type into a mutable one".
  - "Assemblies where code was changed", "New types", "Namespaces removed".
- **Lessons:**
  - Spell out a relation as a counted sentence when explaining an edge: "38 methods of A use 5
    members of B" reads without a legend.
  - Collapse a neighbourhood into a cluster node at a fixed threshold (about 20), and say it is a
    cluster.
  - Name a finding as a sentence that says what happened and why it matters, not as an identifier.
- **Do not copy:** green for callers and blue for callees. It clashes with IntelliJ's green-added
  and blue-modified, which we would want for change state.

## 7. Structure101 (now Sonar)

URLs: https://www.sonarsource.com/structure101/docs/cpa/studio7/content/workspace_sa/Structure%20Map.htm ,
https://www.sonarsource.com/structure101/docs/java/studio/content/restructure101/lsm ,
https://www.sonarsource.com/structure101/docs/java/studio/content/restructure101/tangles

- **What it draws:** a Levelized Structure Map. Items sit in rows "so that (as far a possible) all
  the dependencies flow downward". The bottom row uses nothing else in scope.
- **Arrows:** can be hidden, "because the level layout already conveys much of the same
  information".
- **Words:**
  - "all items above the spotlit item use it, and all items below are used by it".
  - "Little dots are shown next to item icons to indicate that they have incomming (top) and/or
    outgoing dependencies" (typo in the original).
  - "feedback dependencies" are the upward ones that break the levels.
  - "tangle": "a set of items that form a cyclic dependency graph". Tangles are drawn as "red
    tangle boxes" or "filled in red".
  - "Minimum Feedback Set": the fewest dependencies whose removal would make the graph acyclic.
- **Scale:** double-click reveals or hides the next level of detail. Filtering isolates a region.
  Auto-grouping can fold a tangle into "a single visual component". "Pan and Zoom like Google
  Maps".
- **Change:** "Show differences" shades new items purple: bolder for entirely new, lighter for
  partly new.
- **Lessons:**
  - Let position carry direction ("above uses it, below is used by it"), and draw arrows only
    where they add something, such as an edge that goes against the flow.
  - Mark "partly new" more lightly than "entirely new". Our "modified" versus "added" is the same
    idea.
  - Small in/out dots on a node say "there is more this way" without drawing every edge.
- **Do not copy:** level-based layouts need an acyclic core. Cycles in a pull request would make
  "tangles" the main story, which is not what reviewers came for.

## 8. CodeScene

URLs: https://docs.enterprise.codescene.io/latest/guides/technical/change-coupling.html ,
https://docs.enterprise.codescene.io/latest/guides/technical/code-health.html ,
https://docs.enterprise.codescene.io/versions/6.3.3/guides/delta/automated-delta-analyses.html (search excerpt),
https://codescene.io/docs/guides/pr-integration/integrate-into-ci-cd.html ,
https://codescene.com/blog/change-coupling-visualize-the-cost-of-change ,
https://docs.enterprise.codescene.io/latest/guides/technical/hotspots.html (search excerpt)

- **Hotspots:** files drawn as circles packed by folder, coloured by development activity. "Red
  hotspots" are primary targets; "A yellow hotspot is secondary target, less severe than the red
  category" (excerpt).
- **Change coupling:** "two (or more) modules change together over time". The coupling comes
  from git history, not from calls.
  - "By default, CodeScene shows a hierarchical view of your change coupling."
  - "Hover over a file in the change coupling graph to see its dependants."
  - Edge colour shows the trend: "grow stronger (red), decreases (blue), or remains stable
    (yellow)".
  - Older docs say "temporal coupling" and "Degree of Coupling" (excerpt).
- **Code Health colours:** "Green (healthy code that's easy to change)"; "Yellow (complex code
  with maintenance issues and increased defect risk)"; "Red (severe maintenance issues)".
- **Code smell names:** "Brain Method", "Bumpy Road", "Complex Method", "Large Method", "Nested
  Complexity", "Low Cohesion", "DRY Violations". Each comes with a one-sentence description, such
  as "Large functions with many lines of code are generally harder to understand."
- **Pull requests (delta analysis):**
  - Checks fail "for any file where the code health declines". CodeScene also reports hotspots
    that improve, as "positive reinforcement" (excerpt).
  - Gates "emphasize trends over absolute values" (excerpt).
  - Dashboard counts read "Findings Detected", "Findings Fixed", "Findings Ignored", "Findings
    Suppressed".
- **Lessons:**
  - Word a risk as a direction of change ("declined", "improved"), not only as a state. A review
    is about what got better or worse.
  - Give each finding a short name plus one plain sentence of why it matters.
  - Say the good news too, such as removed dead code or a simpler function. Reviewers trust a tool
    that is not only negative.
- **Do not copy:**
  - Overloading "coupling" for co-change. Our edges are calls and references, and mixing the two
    meanings would mislead.
  - Circle packing of files: it shows where, not how things connect.

## 9. Code-review tools that show a change's impact or order

### CodeSee Review Maps (defunct; from search excerpts and one article)

URLs: https://docs.codesee.io/docs/review-map-guide , https://docs.codesee.io/docs/user-guide ,
https://docs.codesee.io/docs/review-map-settings (excerpts only; the domains no longer resolve);
https://dev.to/thawkin3/tools-and-integrations-to-significantly-improve-code-review-in-github-emf

- **What it drew:** nodes were files inside folder boxes; edges were dependency arrows. A map was
  posted on every PR as an image comment.
- **Legend (excerpt):** "Orange boxes: files modified in the pull request"; "White boxes:
  unchanged files that have a changed file as a dependency". Other colours covered added, removed
  and dependency lines.
- **Toggles:** unchanged files showed by default. The setting was "Show unchanged files in PR
  previews". Unchanged files started with their code collapsed.
- **Order:** the article says it helps reviewers "walk through the changed files in a logical
  order rather than just viewing them alphabetically". Authors could build a "Tour".
- **Upstream / downstream:** the article says the map shows how changes "affect upstream and
  downstream dependencies". Whether the UI used those words is unverified.
- **Lesson:** explain unchanged context in the legend with the reason it is there ("unchanged,
  calls a changed function"), not just as "unchanged".
- **Do not copy:** file-level nodes. They hide which function changed. A static image in a comment
  cannot be followed.

### CodeRabbit (walkthrough comment; Change Stack)

URLs: https://docs.coderabbit.ai/pr-reviews/walkthroughs , https://docs.coderabbit.ai/pr-reviews/change-stack ,
https://www.coderabbit.ai/blog/introducing-change-stack-the-first-ai-native-code-review-interface

- **Walkthrough sections:**
  - "Changed files summary": a table of files, each with a one-line summary.
  - "Sequence diagrams": Mermaid diagrams "for PRs that affect component interactions" such as
    API calls, event flows and async workflows.
  - Also "Estimated review effort", "Merge Risk", "Related PRs", "Suggested reviewers" and a
    "Poem".
- **Change Stack:**
  - "A layer is a checkpoint in the change: a coherent step, with the files and review context
    that belong to it."
  - Layers are "numbered in the order someone would explain the change". "A contract and the code
    that implements it and the tests that cover it belong in one layer."
  - "Where one layer genuinely depends on another, that relationship is recorded rather than
    inferred from the numbering."
  - Rail items include "Overview", "Needs your attention", "Security blast radius" and "Security
    architecture impact". Severities are "Critical" and "Major", plus "blocking merge".
  - Diagrams appear only where useful: "Simple layers stay text-only."
- **Lessons:**
  - Offer a reading order: number the groups in the order a person would explain the change.
    Contract first, then its implementation and its tests.
  - Draw a diagram only when the change has a flow to show; a two-symbol change needs a sentence.
- **Do not copy:**
  - LLM-chosen grouping as the only structure. It is not reproducible, which goes against
    "precise beats complete".
  - The "Poem".

### Greptile

URL: https://www.greptile.com/docs/code-review/first-pr-review

- **What it shows:** a "PR Summary" with "Findings", one generated diagram (Sequence, Entity
  Relation, Class or Flow; "No diagram appears for minimal or trivial changes"), and a confidence
  score.
- **"Confidence Score":** "A 0-5 rating that tells you at a glance whether the PR is ready to
  merge". Each level has a phrase: "Production ready" (5), "Minor polish needed" (4),
  "Implementation issues" (3), "Significant bugs" (2), "Critical problems" (0–1).
- **Labels:** severity "P0 (Critical)", "P1 (High)", "P2 (Medium)"; types "Logic", "Syntax",
  "Style".
- **Lesson:** pair any number or code with a phrase, as the score does.
- **Do not copy:** P0/P1 codes alone. They mean nothing to a first-time reviewer without the word.

### Graphite, Gerrit, Phabricator (order of changes, not of symbols)

URLs: https://graphite.com/docs/best-practices-for-reviewing-stacks ,
https://gerrit-review.googlesource.com/Documentation/concept-changes.html (search excerpt),
https://secure.phabricator.com/phriction/diff/601/?l=1&r=4 (changelog excerpt),
https://secure.phabricator.com/T11833 (excerpt),
https://searchfox.org/firefox-main/source/docs/contributing/phabricator_vs_github.md (excerpt)

- **Graphite:**
  - The dashboard shows "a visualization of all the PRs in a stack"; "Show stack" (key S).
  - Its advice: "review from the bottom of the stack (closest to main) upwards".
- **Gerrit:** the change page lists "Relation Chain" (parent and child commits), "Submitted
  Together" (same topic) and "Merge Conflicts". "An arrow indicates the change you are currently
  viewing."
- **Phabricator:**
  - A "Stack" tab draws the graph of parent and child revisions with their statuses. Relations
    are edited via "Edit Related Revisions..." > "Edit Parent Revisions..." / "Edit Child
    Revisions...".
  - Task T11833 records users confused about which of "parent" and "child" must land first. The
    maintainers kept Git's meaning.
- **Lessons:**
  - Mark "you are here" in any graph or list of related things, as Gerrit's arrow does.
  - Give reviewers a default order that starts from the foundation (what others depend on).
- **Do not copy:** "parent/child" for dependency direction. People cannot tell which way it
  points. Use verbs ("calls", "is called by").

### Reviewable and Crucible (review progress, no graph)

URLs: https://docs.reviewable.io/files ,
https://confluence.atlassian.com/crucible/using-progress-tracking-298977446.html (search excerpt)

- **Reviewable:**
  - Its file matrix is a grid of files by revisions, with a review mark per reviewer per file.
    Columns are "r1", "r2" and so on, and "⊥" is the base.
  - It auto-groups low-value files (the "↺ Reverted" group, renamed-only, vendored) so they can be
    marked reviewed "with one click".
  - Counts read "2/4 files"; "Unreviewed by..." filters by person.
- **Crucible:** marks a file read when opened and shows each participant's progress as a
  percentage. "Leave Unread" removes a file from your percentage.
- **Lesson:** fold trivial changes (renames only, moves, generated code) into one group that can
  be cleared at once, so attention goes to real changes.

### Small open-source "blast radius" tools (2026; not vendor products)

URLs: https://github.com/aitakemyjob/codediver/issues/45 ,
https://github.com/tirth8205/code-review-graph/blob/main/README.md

- **codediver issue 45:** replaces "a large, unorganized graph" of transitive callers with a
  distance-first view.
  - Counts by hop ("direct, 2 hops, 3 hops"). Direct callers come first with file:line and tests.
  - Untested direct callers get a "review" marker.
  - Farther rings collapse to counts and entry points. Each row shows its path back ("api.handleFile
    via core.ReadFile"). Graphs are capped with "+N more".
  - Heuristic results are marked "~".
- **code-review-graph:**
  - Its README says "Every caller, dependent and test a change can affect".
  - The `impact` command returns "Blast radius as ranked file paths".
  - The `visualize` command draws a "D3.js force-directed graph" with "degree-scaled nodes".
- **Lessons:**
  - Rank neighbours by distance: direct callers in full, the rest as counts.
  - Show the path back to the change ("via X") for anything more than one hop away.
- **Do not copy:** force-directed layouts. They lose direction, and a reviewer cannot read
  callers from callees by position.

---

## Word for the relation → which tools use it

| Word (exact form) | Tools |
|---|---|
| Callers / "Callers of X" | VS Code ("Callers of '{0}'", "Callers Of"), IntelliJ ("Callers of {0}", "Caller Methods Hierarchy"), NDepend ("callers"), GitHub blog ("callers that would be affected"), codediver, code-review-graph |
| Callees / "Calls from X" | VS Code ("Calls from '{0}'", "Calls From"), IntelliJ ("Callees of {0}"), NDepend ("callees"), Visual Studio ("Calls From *member*") |
| Calls To / Called By | Visual Studio ("Calls To *member*"), Understand ("Called By", "Called By Depth"; unverified) |
| Calls (as verb on the item) | Understand ("Calls"), Code Maps ("Show Methods This Calls"; legend "Calls") |
| Incoming / Outgoing calls | VS Code ("Show Incoming Calls" / "Show Outgoing Calls"), ReSharper ("Incoming Calls" / "Outgoing Calls") |
| Incoming / Outgoing dependencies | Code Maps ("Select" > "Incoming Dependencies" / "Outgoing Dependencies"), Structure101 ("incomming (top) and/or outgoing" dots) |
| References (N) / "N references" | VS Code CodeLens ("{0} references"), Visual Studio CodeLens ("0 references", "Find All References"), GitHub ("3 References", "Reference" tab), Sourcegraph ("Find references"), Code Maps ("Show Types Referencing This", "Show Types This References"; dotted links) |
| "N results in M files" | VS Code references view |
| Usages | IntelliJ ("Find Usages", Code Vision "Usages"), ReSharper ("Show Ignored Usages") |
| Uses / used by | Structure101 ("use it" / "are used by it"), NDepend matrix ("are using"), Understand ("Uses"/"Used By"; unverified) |
| Dependencies / dependents (dependants) | IntelliJ DSM ("dependent components", "components on which … depend"), IntelliJ ("Analyze Backward Dependencies"), NDepend ("keep dependents"), CodeScene ("its dependants"), CodeSee ("has a changed file as a dependency"), code-review-graph ("dependent") |
| Supertypes / subtypes; base / derived; implements / extends / overrides | VS Code ("Supertypes of '{0}'"), IntelliJ ("Supertypes of {0}", "implements"/"extends" arrows), Code Maps ("Show Base Types"/"Show Derived Types", "Inherits From"), Visual Studio ("Overrides", "Implements"), Sourcegraph ("Find implementations") |
| Upstream / downstream | CodeSee (per a third-party article; unverified in UI), small OSS bots ("downstream callers"). No IDE vendor uses it. |
| Impact / affected | Visual Studio docs ("evaluate the effects of changes"), GitHub blog ("would be affected"), CodeSee ("may be affected"), CodeRabbit ("Security architecture impact"), code-review-graph ("likely affected") |
| Blast radius | CodeRabbit ("Security blast radius"), code-review-graph, codediver, several 2026 OSS review bots. No IDE vendor uses it. |
| Coupling | NDepend ("coupling graph", "coupling matrix"; structural), CodeScene ("change coupling" = files that change together in git; not calls) |
| Group / cluster / aggregate | Code Maps ("group", "aggregate link", "Externals", "Show Contributing Links"), NDepend ("Group-By", "Cluster Complex Element Set"), Understand ("Cluster"), Reviewable (file "groups") |
| Cycle words | Structure101 ("tangle", "feedback dependencies"), NDepend ("entangled", "Dependency Cycle"), IntelliJ ("Mutual dependencies", "Analyze Cyclic Dependencies") |
| Change words | IntelliJ ("added" / "modified" / "deleted"; "Show Local Changes as UML"), NDepend ("added or refactored since the baseline", "New types", "where code was changed"), Structure101 ("Show differences", "new"), CodeSee ("modified", "unchanged"), CodeScene ("declines", "improve") |

## The 8 strongest lessons, ranked

1. **Name each direction after the selected symbol, with a verb.** Use "Callers of save" and
   "Calls from save", as VS Code and IntelliJ do. Summarise as "12 callers in 3 files" (VS Code's
   "N results in M files" pattern). Avoid "users", and avoid an unlabelled "Used by" / "Uses".
2. **Keep calls, references and type uses apart in words.** Calls go with "calls / called by".
   Other uses go with "references / referenced by". Types go with "uses type / type used by" or
   "extends / implemented by". VS Code splits call hierarchy from references, and Code Maps splits
   "Methods This Calls" from "Types This References".
3. **Let position mean direction.** Put callers on the left, the focus in the middle and callees
   on the right (Understand's butterfly; Code Maps' "Left to Right"; Structure101's "above uses it,
   below is used by it"). State it once on screen, and keep arrows for edges that break the
   pattern.
4. **Make following a change one action: re-root on any neighbour, with a way back.** Models:
   VS Code "Refocus Call Hierarchy", Visual Studio "Add As New Root", Code Maps "New Graph from
   Selection", IntelliJ pinned tabs. Mark "you are here", as Gerrit's arrow does.
5. **Fold many neighbours into one counted node.**
   - Use one aggregate edge whose width or label is the count, and a click that shows the
     contributing links.
   - Rank by distance: direct callers in full, further hops as counts with "via X".
   - Sources: Code Maps' aggregate links and "Show Contributing Links", NDepend's cluster at about
     20 elements, codediver's hop rings.
6. **Mark change with words plus one conventional palette.**
   - Use IntelliJ's green for added, blue for modified and grey for removed; give moved a pattern,
     not a fourth hue.
   - Draw unchanged context quieter. Explain it by its reason, as CodeSee does: "unchanged, calls a
     changed function". Do not reuse change colours for direction; NDepend's green callers clash
     with this.
7. **Write findings as short sentences with the count and the names, and keep the ID for
   filters.** For example: "Removed, but still called by 3", or "Signature changed; 5 callers
   not updated".
   - Models: NDepend's sentence rule names ("Avoid making complex methods even more complex"),
     CodeScene's "declined" / "improved" with one line of why, and Greptile's phrase next to every
     score.
8. **Offer a reading order and fold trivial changes.** Number groups in the order someone would
   explain the change, from the foundation up: CodeRabbit's layers, Graphite's "bottom of the
   stack … upwards", CodeSee's "logical order rather than alphabetically". Put renames, moves and
   generated code in one group that can be cleared at once, as Reviewable does.
