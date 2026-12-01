# How people read node-link graphs and labels: literature notes

Input to the human-review-graph spike. Collected 2026-11-19.

Each source says what was read:

- **Full text**: I read the paper.
- **Abstract**: I read only the abstract or the author's or publisher's summary.
- **Secondary**: I did not reach the paper. The claim comes from another paper or a summary, named there.

Numbers in a Secondary entry are unverified unless the entry says otherwise.

The product questions these notes serve:

- What should the graph say?
- How should it be drawn, so a reviewer sees what a change does at a glance and can follow it from one symbol to the next?

---

## 1. Edge crossings and graph aesthetics

### Purchase, H. C. (1997). Which aesthetic has the greatest effect on human understanding? Graph Drawing (GD '97), LNCS 1353, pp. 248–261.
- Read: abstract, https://www.springerprofessional.de/en/which-aesthetic-has-the-greatest-effect-on-human-understanding/13633544 (Springer's PDF needs a login).
- Finding:
  - The experiments were run online, measuring time and errors. Five aesthetics were tested.
  - "Reducing the number of edge crosses is by far the most important aesthetic."
  - Fewer bends and more symmetry matter less.
  - Maximising the minimum angle and using an orthogonal grid were not significant.
  - Graph sizes and participant counts are not in the abstract. A search summary says a later paper calls the crossings result based on only two hand-drawn graphs. I could not find which paper, so treat that as unverified.
- Lessons:
  - Crossings are the first thing to cut in our layout. Spend layout effort there before bends or symmetry.
  - Measure crossings per view on real changes as the layout's main score.

### Ware, C., Purchase, H., Colpoys, L., McGill, M. (2002). Cognitive measurements of graph aesthetics. Information Visualization 1(2), 103–110.
- Read: abstract, https://research.monash.edu/en/publications/cognitive-measurements-of-graph-aesthetics/ (no open full text found).
- Finding:
  - The task was finding shortest paths in spring layouts.
  - Path length mattered most, then continuity (how straight a multi-edge path runs), then edge crossings.
  - The number of branches leaving nodes on the path also mattered.
  - The paper gives cognitive-cost estimates per crossing and per unit of continuity. I could not read them.
  - Huang (2008) reports that in this study only crossings on the path counted, not the drawing's total.
- Lessons:
  - Keep a caller → callee → callee chain on one straight row where possible, because a continuous path is easier to trace than a zig-zag.
  - Crossings far from the path being read cost little. Untangle around the selected symbol first.

### Huang, W. (2008). An eye tracking study into the effects of graph layout. arXiv:0810.4431. Related: Huang, Hong and Eades, "Effects of crossing angles", PacificVis 2008, pp. 41–46 (not read; whether it reports the same experiment is unverified).
- Read: full text, https://arxiv.org/pdf/0810.4431
- Finding:
  - 16 subjects, six drawings, path-search and node-locating tasks.
  - Small-angle crossings slowed the eyes and caused back-and-forth movements at crossing points, so path search took longer.
  - Crossings had little effect on finding a node.
  - Near-90° crossings were "less likely to be confusing". One subject said "crossings affect me except at right angles".
  - **Geometric-path tendency**: readers first follow edges that head toward the target. A path is harder to find when many branches point toward the target.
  - When the end nodes were not highlighted, errors rose from 0% to 12.5% on one drawing and from 31.25% to 37.5% on another.
- Lessons:
  - When a crossing cannot be avoided, make it cross near 90°. Orthogonal or steep routing beats shallow overlaps.
  - Highlight both ends of the path the reviewer is following (the picked symbol and the neighbour they hover). Locating the endpoints costs errors.

### Huang, W., Eades, P., Hong, S.-H. (2014). Larger crossing angles make graphs easier to read. Journal of Visual Languages and Computing.
- Read: secondary. The full text is embargoed. Search-index fragments of the abstract were all I reached.
- Finding:
  - In a controlled experiment (reported as 22 subjects, unverified), larger crossing angles gave better performance.
  - In a second study on real-world graphs, the smallest crossing angle along a path was the best of four aesthetic measures for path finding.
- Lesson: Score a layout by the worst crossing angle on the paths a reviewer will trace, not only by the number of crossings.

### Pohl, M., Schmitt, M., Diehl, S. (2009). Comparing the readability of graph layouts using eyetracking and task-oriented analysis. Computational Aesthetics 2009 (Eurographics).
- Read: full text, https://www.st.uni-trier.de/diehl/pubs/cae09.pdf
- Finding:
  - 36 subjects. Random graphs of 10, 15 and 20 nodes with average degree 3, each drawn force-directed, orthogonal and layered (Sugiyama).
  - Path task: 58% correct with the layered layout against 93% (force-directed) and 91% (orthogonal). The difference was significant at 15 and 20 nodes.
  - Heatmaps showed many fixations on crossings in the layered drawings. Following edges there "took more effort".
  - The force-directed layout won every task that differed.
  - Caveat: the graphs were random, not hierarchical. The authors expect layered layouts to do better for "following flows in graphs with a clear hierarchical structure", which they did not test.
- Lesson: A layered (dagre) layout is only an advantage if its long edges and crossings are kept down. Dagre's dummy-node routing of long edges is where reviewers will lose the path.

### Holten, D., van Wijk, J. J. (2009). A user study on visualizing directed edges in graphs. CHI 2009, pp. 2299–2308. Also Holten, D., Isenberg, P., van Wijk, J. J., Fekete, J.-D. (2011). An extended evaluation of the readability of tapered, animated, and textured directed-edge representations. PacificVis 2011, pp. 195–202.
- Read:
  - Secondary for the 2009 study: Bae et al. 2017, full text, https://www.scitepress.org/papers/2017/61023/61023.pdf.
  - Abstract for 2011: https://research.tue.nl/en/publications/an-extended-evaluation-of-the-readability-of-tapered-animated-and/
- Finding:
  - The 2009 study compared arrow, light-to-dark, dark-to-light, green-to-red, curved and tapered edges (setup per vizworld.com).
  - Tapered edges (wide at the source, thin at the target) beat arrows on speed and accuracy, especially at high-degree nodes, where arrowheads pile up.
  - The 2011 study confirmed tapered edges beat the other static styles.
  - Bae et al. (2017) found arrows and tapered edges about equal for judging cause and effect.
- Lesson: Where many edges meet one symbol (a function with 30 callers), arrowheads clutter. Direction can come from position (callers always left) and a taper instead.

### Yoghourdjian, V., Archambault, D., Diehl, S., Dwyer, T., Klein, K., Purchase, H. C., Wu, H.-Y. (2018). Exploring the limits of complexity: a survey of empirical studies on graph visualisation. Visual Informatics 2(4), 264–282.
- Read: full text, https://arxiv.org/pdf/1809.00270
- Finding:
  - In the surveyed experiments, "three quarters of studies use graphs with 100 nodes and 200 edges or less".
  - The rest test interactive techniques that show only part of the graph at a time.
  - Limits on usable size are "tacit assumptions (or possibly unreported pilot findings)".
  - Browsing tasks were used almost only on graphs of 200 nodes or less (24 of 26 studies, 92%).
- Lesson: Our first view of 200–500 symbols is beyond almost everything that has been tested with people. No evidence says a reviewer can read it. Design the first view as an overview of fewer, larger units, and make symbols the detail.

### Ghoniem, M., Fekete, J.-D., Castagliola, P. (2004). A comparison of the readability of graphs using node-link and matrix-based representations. IEEE InfoVis 2004, pp. 17–24.
- Read: secondary. Search-index summaries of the abstract, and Ren et al. citing it. Unverified.
- Finding (unverified):
  - Above about 20 vertices, matrices beat node-link diagrams on most of seven generic tasks.
  - Path finding was the task that favoured node-link diagrams.
- Lesson: The node-link graph earns its place for following call paths. For "how many things changed where", a list or table may serve better than the canvas.

### Bennett, C., Ryall, J., Spalteholz, L., Gooch, A. (2007). The aesthetics of graph visualization. Computational Aesthetics 2007 (Eurographics), pp. 57–64.
- Read: abstract only. The Eurographics library page refused the fetch (HTTP 403).
- Finding: The paper reviews graph-drawing heuristics, their perceptual basis (Gestalt principles, Norman's emotional design) and how far each has been evaluated. No numbers read.
- Lesson: None of its own beyond the primary studies above. Cite it only as the survey that lists them.

---

## 2. Direction of flow

### Gansner, E. R., Koutsofios, E., North, S. C., Vo, K.-P. (1993). A technique for drawing directed graphs. IEEE TSE 19(3), 214–230. This is the algorithm behind Graphviz `dot`; dagre follows the same layered scheme of Sugiyama et al. 1981.
- Read: full text, https://www.graphviz.org/documentation/TSE93.pdf
- Finding: The four aesthetics, in the paper's words:
  - "A1. Expose hierarchical structure in the graph. In particular, aim edges in the same general direction if possible. This aids finding directed paths and highlights source and sink nodes."
  - "A2. Avoid visual anomalies ... avoid edge crossings and sharp bends."
  - "A3. Keep edges short."
  - "A4. Favor symmetry and balance."
  - The authors say all four cannot be optimised at once. Flat edges within a rank are also aimed one way.
- Lessons:
  - Keep every call edge pointing the same way (caller → callee, left → right). Then "who calls this" is always to the left and "what this calls" always to the right, and needs no legend.
  - Back edges (recursion, cycles) should be drawn visibly differently, so they do not break the one-way rule silently.

### Purchase, H. C., Allder, J.-A., Carrington, D. (2002). Graph layout aesthetics in UML diagrams: user preferences. JGAA 6(3), 255–279.
- Read: full text, https://jgaa.info/index.php/jgaa/article/download/paper54/2911
- Finding:
  - 70 students judged class diagrams and 90 judged collaboration diagrams.
  - Class-diagram preferences, all significant: fewer crossings 93%, fewer bends 91%, horizontal labels only 86%, joined inheritance arcs 76%, narrower 73%, more orthogonal 61%, one font 61%, directional indicators 60%.
  - Subjects explained choices by "direction of information flow", which was not a tested variable. One subject: "I like the graph from left to right and top to bottom."
  - Final priority for both diagram types: arc crossings, orthogonality, information flow, arc bends, text direction, width, font type.
- Lessons:
  - In a domain diagram (not an abstract graph), people rank a clear flow direction third, after crossings and orthogonality. Our left-to-right flow is worth keeping.
  - Keep all labels horizontal and in one font. Mixed label styles were disliked.

### LaToza, T. D., Myers, B. A. (2011). Visualizing call graphs. IEEE VL/HCC 2011.
- Read: full text, https://people.cs.gmu.edu/~tlatoza/papers/vlhcc2011.pdf
- Finding:
  - Developers "can spend tens of minutes answering a single question, get lost and disoriented, and erroneously make assumptions, causing bugs".
  - The tool, Reacher, draws "the caller to the left of its callee". Each further callee gets its own row, top to bottom in call order.
  - It encodes ordering, repetition (loops), choice (branches) and type membership.
  - Developers can read a method in the editor while still seeing its place in the call graph.
  - In a lab study with 12 participants, developers using Reacher were "over 5 times more successful in significantly less time" than with Eclipse.
  - The authors chose not to copy repeated callees into a tree: copying "greatly increases the call graph's dimensions". Back edges add crossings instead.
- Lessons:
  - A left-to-right, caller-left call graph with call order top to bottom has been tested with developers and worked. Our layered layout is on firm ground.
  - Keep the code and the graph visible together. Developers stay oriented when the method they read is still marked in the graph.

### Tversky, B., Kugelmass, S., Winter, A. (1991). Cross-cultural and developmental trends in graphic productions. Cognitive Psychology 23, 515–557.
- Read: the PDF at https://www.tc.columbia.edu/faculty/bt2158/faculty-profile/files/uralanddevelopmentaltrendsingraphicproductions.pdf is a scan, so I extracted little text. Findings below are secondary, from search summaries of the abstract and later citations.
- Finding (secondary): Children and adults placed temporal sequences in the direction of their writing: left to right for English speakers, often right to left for Arabic speakers. "More" mapped upward across cultures.
- Lesson: Left-to-right "first → then" is a learned reading habit for our (Latin-script) reviewers. Call order reads naturally left to right; top-to-bottom is the other habit (Purchase 2002 above).

---

## 3. Overview, zoom, focus + context

### Shneiderman, B. (1996). The eyes have it: a task by data type taxonomy for information visualizations. IEEE Symposium on Visual Languages, pp. 336–343.
- Read: full text, https://webspace.science.uu.nl/~telea001/uploads/VACourse/Shneiderman96.pdf
- Finding:
  - The Visual Information-Seeking Mantra: "Overview first, zoom and filter, then details-on-demand." The author calls it "only a starting point".
  - Seven tasks: overview, zoom, filter, details-on-demand, relate ("view relationships among items"), history (undo, replay) and extract.
  - On zoom: "Smooth zooming helps users preserve their sense of position and context."
  - Network data is one of the seven data types.
- Lessons:
  - "Relate" and "history" are tasks in their own right. Moving from symbol to symbol needs a back step: a trail of visited symbols.
  - Zoom smoothly to a picked symbol rather than jumping.

### van Ham, F., Perer, A. (2009). "Search, show context, expand on demand": supporting large graph exploration with degree-of-interest. IEEE TVCG 15(6), 953–960.
- Read: full text, https://perer.org/papers/adamPerer-DOIGraphs-InfoVis2009.pdf
- Finding:
  - For large graphs, a whole-graph overview is often "not relevant or practical". Many users "are not interested in a global view ... but want to solve a particular concrete task".
  - The paper names programmers who "need to understand the dependencies of a specific piece of code if they want to understand the impact of potential changes".
  - The model is search, show context, expand on demand. The user picks a focus node. The system shows the highest-interest subgraph around it, scored by a degree-of-interest function adapted from Furnas, and the user expands from there.
  - Demonstrated on more than 3 million legal citations.
- Lessons:
  - For review, the unit of work is "this symbol and what touches it", not the whole change. The default view after picking a symbol should be its neighbourhood, sized to a readable number of nodes.
  - Rank neighbours by interest: changed beats unchanged, has a finding beats has none, near beats far. Show the top ones and offer "show N more" for the rest.

### Furnas, G. W. (1986). Generalized fisheye views. CHI '86, pp. 16–23.
- Read: secondary. PDF copies at ucalgary.ca and tuwien.ac.at returned 404 or HTML. The formula comes from van Ham & Perer (2009) and search summaries.
- Finding: Degree of interest DOI(x | focus) = API(x) − D(x, focus), where API is a priori importance and D is distance from the focus. Applications included structured program code.
- Lesson: Context symbols should be shown in proportion to (importance − distance). An unchanged caller one hop from a risky changed symbol stays visible. An unchanged symbol three hops away folds away.

### Cockburn, A., Karlson, A., Bederson, B. B. (2008). A review of overview+detail, zooming, and focus+context interfaces. ACM Computing Surveys 41(1).
- Read: full text, https://www.microsoft.com/en-us/research/wp-content/uploads/2008/01/cockburn-ComputingSurveys09.pdf
- Finding:
  - "None of these approaches is ideal."
  - Overview+detail costs split attention: switching views "required mental effort and time".
  - Zooming makes users "reorient themselves with each zoom action". Animation eases this "but it cannot be removed completely".
  - Distortion (fisheye) views "have largely failed to provide evidence of performance enhancements" outside special cases.
  - Hornbæk et al. (2002): fisheye text was read faster, but comprehension was better with overview+detail.
- Lessons:
  - Do not distort the graph (no fisheye). Zoom and a small overview are the tested combination.
  - Every zoom-to-symbol is a reorientation cost. Animate it, and keep the picked symbol's file and project frame visible as landmarks.

### Bederson, B. B., Boltman, A. (1999). Does animation help users build mental maps of spatial information? IEEE InfoVis 1999 (UMD tech report CS-TR-3964, 1998).
- Read: abstract, https://drum.lib.umd.edu/handle/1903/984
- Finding: Animating viewpoint changes improved users' ability to reconstruct the information space, with no cost in task time. No numbers in the abstract.
- Lesson: Animate the pan and zoom from one symbol to the next (a few hundred milliseconds), so the reviewer can see where the new symbol sits relative to the old one.

### Archambault, D., Purchase, H. C., Pinaud, B. (2011). Animation, small multiples, and the effect of mental map preservation in dynamic graphs. IEEE TVCG 17(4). Also Archambault & Purchase (2012/2013) on the "map" in the mental map.
- Read: secondary, search summaries only.
- Finding (unverified): The 2011 study found that keeping node positions stable had little effect on error or time. A 2012 follow-up reports that stability did help two tasks: locating places in the graph and following long paths.
- Lesson: When a toggle ("Context", "Type references") adds or removes nodes, keep the existing nodes where they were. The tasks it helps are the ones a reviewer does.

---

## 4. Tufte

### Tufte, E. R. (1983). The Visual Display of Quantitative Information; (1990) Envisioning Information; (1997) Visual Explanations. Graphics Press.
- Read: secondary. I did not read the books. Read instead:
  - Stasko's lecture notes on Tufte, https://faculty.cc.gatech.edu/~stasko/7450/12/Notes/tufte.pdf
  - Community notes on the data-ink principles, https://jtr13.github.io/cc19/tuftes-principles-of-data-ink.html
  - Table of contents of Visual Explanations (search summary)
- Finding (as summarised there):
  - **Data-ink**: "Above all else show data. Maximize the data-ink ratio. Erase non-data-ink. Erase redundant data-ink." The data-ink ratio is the share of ink that cannot be erased without losing data.
  - **Chartjunk**: decoration that carries no data.
  - **Small multiples**: repeat a small graphic with one variable changed, so differences are compared at a glance.
  - **Layering and separation**: "1 + 1 = 3 or more". Two marks side by side create a third, unintended shape between them. Keep layers distinct by value and weight.
  - **Labels**: "Avoid separate legends and keys -- just have that information in the graphic. Make grids, labeling, etc., very faint so that they recede into background."
  - **Smallest effective difference** (Visual Explanations, chapter at p. 73): make visual distinctions as small as will still be seen. Exact wording unverified.
- Lessons:
  - File boxes, project frames, grid and "unchanged" context symbols are non-data or background ink. Draw them in the faintest weight that still separates them, so changed symbols and their edges are the darkest layer.
  - Put the meaning on the node itself (e.g. "added" or a + inside the node) rather than in a legend the eye must visit.

### Bateman, S., Mandryk, R. L., Gutwin, C., Genest, A., McDine, D., Brooks, C. (2010). Useful junk? The effects of visual embellishment on comprehension and memorability of charts. CHI 2010.
- Read: full text, https://vis.csail.mit.edu/classes/6.859/readings/pdfs/Bateman-UsefulJunk.pdf
- Finding:
  - 20 participants.
  - There was no difference in interpretation accuracy between embellished and minimal charts.
  - Recall of embellished charts was significantly better after a gap of more than 12 days.
  - The authors do not recommend embellishment as a general rule.
- Lesson: Minimalism is not proven to aid reading speed. It is a cost to weigh, not a law. Here the reviewer's task is reading now, not remembering in two weeks, so the minimal side holds.

---

## 5. Gestalt grouping in diagrams

### Palmer, S. E. (1992). Common region: a new principle of perceptual grouping. Cognitive Psychology 24(3), 436–447. Also Palmer, S. E., Rock, I. (1994). Rethinking perceptual organization: the role of uniform connectedness. Psychonomic Bulletin & Review 1(1), 29–55.
- Read: secondary. The papers sit behind publisher logins. Sources read:
  - NN/g summary, Harley 2020, "The principle of common region", https://www.nngroup.com/articles/common-region/
  - Han, Humphreys & Chen (1999), abstract via search summaries
- Finding:
  - Common region: elements inside one bounded area group together. Palmer argued this cannot be reduced to proximity or closure.
  - NN/g: a boundary is "a strong visual cue that can overpower other grouping principles" such as proximity or similarity. They also warn that extra borders add clutter.
  - Palmer & Rock: element connectedness. Elements joined by a line group together and "can overcome the law of proximity" (as quoted by Han et al.).
- Lessons:
  - File boxes (enclosure) will dominate what the eye groups. A reviewer will read "these symbols belong together" from the box before reading any edge, so the box must mean something real (same file).
  - Edges also group strongly. Context symbols with many edges to a changed symbol will be read as part of it. That is why grouped "many neighbours" need a clear boundary and a name.

### Montoro, P. R., Villalba-García, C., Luna, D., Hinojosa, J. A. (2017). Common region wins the competition between extrinsic grouping cues: evidence from a task without explicit attention to grouping. Psychonomic Bulletin & Review 24(6), 1856–1861.
- Read: secondary. Search summaries of the abstract. The Springer PDF needs a login.
- Finding: With common region and connectedness set to equal strength for each participant beforehand, common region dominated the perceived grouping. Earlier work by Luna et al. found the same asymmetry.
- Lesson: When a box and an edge disagree (an edge from a symbol in file A to one in file B), the box wins in perception. Cross-file calls need visibly stronger edges than in-file calls, or reviewers will under-read them.

### Jianu, R., Rusu, A., Hu, Y., Taggart, D. (2014). How to display group information on node-link diagrams: an evaluation. IEEE TVCG 20(11), 1530–1541.
- Read: full text, https://openaccess.city.ac.uk/15379/1/paper_TVCG2014_groupinfo.pdf
- Finding:
  - About 800 online subjects did ten task types on four designs: node colouring, GMap (map-like regions), BubbleSets (contours) and LineSets.
  - BubbleSets was best for group-membership tasks.
  - Overlaying group encodings "incurs an accuracy penalty of about 25%" on network tasks such as path tracing, against plain node colouring.
  - GMap's prominent group labels improved memorability but hampered degree estimation where labels covered nodes.
- Lessons:
  - Every group layer we draw (file boxes, project frames, "grouped" bubbles) costs path-tracing accuracy. Draw frames as thin outlines or faint fills, and fade them further while a path is being followed.
  - Group labels help memory but must not sit over nodes or edges.

---

## 6. Labels, legends, glyphs and words

### Huestegge, L., Philipp, A. M. (2011). Effects of spatial compatibility on integration processes in graph comprehension. Attention, Perception, & Psychophysics 73, 1903–1915.
- Read: secondary. Search summaries of the abstract, and Riechelmann & Huestegge (2018) citing it. The paper needs a login.
- Finding (unverified): An eye-tracking study. When the legend's layout matched the data's layout, gaze transitions between data and legend fell, and "data–legend compatibility decreases the difficulty of integration processes".
- Lesson: Each legend lookup is a measurable eye trip. A legend on a 200-node canvas is far from most nodes. Put the word or glyph on the node.

### Wickens, C. D., Carswell, C. M. (1995). The proximity compatibility principle: its psychological foundation and relevance to display design. Human Factors 37(3), 473–494.
- Read: secondary (abstract fragment via a citation index).
- Finding: Information that must be mentally combined for one task should be close together in the display.
- Lesson: A symbol's name, its change kind and its finding are used together, so they belong in one place on the node, not split between the node, a legend and a side panel.

### Krzywinski, M. (2013). Points of view: labels and callouts. Nature Methods 10(4), 275.
- Read: full text (one page), https://senlab.mgh.harvard.edu/wp-content/uploads/2020/12/labels.pdf
- Finding:
  - Place labels at a fixed distance and alignment from their points.
  - "Refactor common text" out of repeated labels.
  - "Shorter labels are parsed much faster" (an assertion, not measured).
  - Do not encode the same information twice.
  - Define acronyms consistently. Do not mix singular and plural forms.
- Lessons:
  - Do not repeat the file path on every symbol in a file box. The box already says it.
  - Use one term per concept everywhere: "calls" or "uses", never both for the same edge.

### Wiedenbeck, S. (1999). The use of icons and labels in an end user application program: an empirical study of learning and retention. Behaviour & Information Technology 18(2), 68–82.
- Read: secondary. Search summaries and a UBC reading-group deck.
- Finding (unverified): 60 novices. Label-only and icon-plus-label buttons beat icon-only in the first session. Users rated labelled icons easiest.
- Lesson: A bare "+ − ~" glyph is an icon. New users need a word with it, at least until they have learned it.

### Harley, A. (2014). Icon usability. Nielsen Norman Group.
- Read: full text, https://www.nngroup.com/articles/icon-usability/
- Finding:
  - Only a few icons are close to universally recognised: home, print and the magnifying glass.
  - "Icon labels should be visible at all times." "Don't rely on hover to reveal text labels."
  - In one test, a clock icon for history was not clicked by a single participant.
- Lessons:
  - "~" for modified, and "moved", are not universal glyphs. Pair them with a word: "changed", "moved".
  - Do not make the meaning of a node style hover-only.

### W3C (2023). WCAG 2.2, Success Criterion 1.4.1 Use of Color.
- Read: full text, https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html
- Finding: "Color is not used as the only visual means of conveying information ... or distinguishing a visual element."
- Lesson: Added, removed and changed must differ by a glyph or word as well as by green, red and amber.

### Gap: diff glyphs
- I found no study of whether people read "+ − ~" as added, removed and modified without a legend.
- "+" and "−" are a strong convention from diff tools.
- "~" for modified has no study behind it that I could find, and no universal convention.
- Treat "~" as unknown until tested with users.

---

## 7. Plain language for UI words

### Nielsen, J. (1994, reviewed 2024). 10 usability heuristics for user interface design. Nielsen Norman Group.
- Read: full text, https://www.nngroup.com/articles/ten-usability-heuristics/
- Finding:
  - Heuristic 2, match between system and the real world: "The design should speak the users' language."
  - "Ensure that users can understand meaning without having to go look up a word's definition."
  - "Never assume your understanding of words or concepts will match that of your users."
  - Heuristic 6: "Let people recognize information in the interface, rather than forcing them to remember ('recall') it."
  - Heuristic 8: interfaces "should not contain information that is irrelevant or rarely needed".
- Lessons:
  - "Users" for calling functions fails heuristic 2: in a product, "users" means people. Say "called by 12 functions in 3 files".
  - A legend the reviewer must memorise fails heuristic 6. Every encoding on a node should be readable without remembering a key.

### Kaley, A. (2018). Match between the system and the real world (usability heuristic #2). Nielsen Norman Group.
- Read: full text, https://www.nngroup.com/articles/match-system-real-world/
- Finding: Familiar words also help search. Spell out an acronym first, say what it means, then shorten it. Internal-facing terms in notifications confused users (Global Entry example).
- Lesson: "signature-changed" is an internal identifier. Show "Parameters changed" or "Return type changed", and keep the identifier for the API.

### Government Digital Service. Use clear language; Write clear titles. GOV.UK publishing guidance.
- Read: full text:
  - https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-language/
  - https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/writing-guidelines/clear-titles/
- Finding:
  - "Plain English is mandatory for all of GOV.UK."
  - Specialists prefer it too. In a study of legal language, "80% of people preferred sentences written in clear English", and more so as issues got complex. The study is cited by GDS; I did not check it.
  - Explain a technical term in plain English the first time it appears.
  - Use the words users know and search for.
  - Split sentences over 25 words.
  - Titles: 65 characters or less, no repeated words, well-known abbreviations only.
- Lessons:
  - Developers are specialists, and they still read plain words faster. "Shows functions that call this" beats "Used by".
  - Define each graph term once, where it first appears (a tooltip or first-run line), not in a separate glossary.

### Loranger, H. (2017). Plain language is for everyone, even experts. Nielsen Norman Group.
- Read: full text, https://www.nngroup.com/articles/plain-language-experts/
- Finding:
  - Domain experts (science, technology, medicine) in usability studies also wanted brief, scannable text.
  - Target about grade 10–12 reading level for experts.
  - Sentences of 15–20 words at most.
  - Use the term the audience most likely knows. Drop internal branded terms or pair them with an explanation.
- Lesson: Internal product terms ("Focus", "Context", "grouped") need either a plain replacement or a one-line explanation next to them.

### Nielsen, J. (2009). First 2 words: a signal for the scanning eye. Nielsen Norman Group.
- Read: full text, https://www.nngroup.com/articles/first-2-words-a-signal-for-scanning/
- Finding:
  - 80 participants, 20 links truncated to their first 11 characters (about two words).
  - The best ("Gift Cards") let 85% predict the destination.
  - 35% of links gave users no idea where they led.
  - Users scan the left edge of lists and read the first two words.
- Lessons:
  - Put the distinguishing word first in every label and list row: the symbol name, then its kind and file, e.g. "parseConfig · function · config.ts".
  - "12 users in 3 files — show" should start with the useful part: "Called by 12 · 3 files".

### Digital.gov (US). Plain language guide series: writing for understanding.
- Read: full text:
  - https://digital.gov/guides/plain-language/writing/
  - https://digital.gov/guides/plain-language/writing/clear-short
- Finding: Communicate for your specific audience. Use active voice and present tense. Keep one idea per sentence and short sections with headings. These pages give no rules on word choice.
- Lesson: Write toggle labels and tooltips as present-tense statements of what the toggle shows ("Shows unchanged functions that call or are called by a change"), not as nouns ("Context").

### Note on developer-tool microcopy
- I found no empirical study of jargon in developer-tool UI text.
- Google's developer documentation style guide (https://developers.google.com/style/highlights) gives tone rules ("conversational and friendly", second person, active voice) but no evidence.

---

## 8. Program comprehension and code review

### LaToza, T. D., Myers, B. A. (2010). Developers ask reachability questions. ICSE 2010, pp. 185–194.
- Read: full text, https://memphis-cs.github.io/comp-7085-8085-2012-fall/papers/LaToza2010ICSE.pdf
- Finding:
  - Surveyed 460 professional developers about 12 questions:
    - On average they asked more than 9 of these questions every day.
    - 82% rated at least one at least somewhat hard to answer, and 29% rated one very hard.
  - **"What are the implications of this change?"** was both the most frequent and the hardest question:
    - Half of respondents asked it at least twice a day.
    - 63% rated it at least somewhat difficult.
  - Experience did not make these questions rarer or easier (r = −.07 and −.01).
  - In lab and field studies, developers spent tens of minutes on one such question and inserted bugs when they guessed.
- Lessons:
  - The graph's main job is to answer "what does this change affect?". The headline for a changed symbol should be its reach: what calls it, transitively, and through which files.
  - Answering it must not depend on the reviewer knowing the codebase. Experienced developers found it just as hard.

### LaToza, T. D., Myers, B. A. (2010). Hard-to-answer questions about code. PLATEAU 2010 workshop.
- Read:
  - Slides, https://ecs.wgtn.ac.nz/foswiki/pub/Events/PLATEAU/2010Program/plateau10-latoza-slides.pdf
  - The full question list with counts, in LaToza's lecture, https://people.cs.gmu.edu/~tlatoza/teaching/swe795f19/Lecture%208%20-%20Impact%20Analysis.pdf
  - Search summaries give 179 respondents and 371 questions. Unverified.
- Finding: The largest categories of hard questions, by count:
  - Rationale 42 ("Why was it done this way?" 14; "Why wasn't it done this other way?" 15)
  - Intent and implementation 32
  - Debugging 26
  - Refactoring 25
  - History 23
  - Implications 21 ("What are the implications of this change for API clients, security, concurrency, performance...?")
  - Testing 20
  - Control flow 19
  - Contracts 17
  - Type relationships 15
  - Data flow 14
  - Dependencies 5 ("What depends on this code?" 4; "What does this code depend on?" 1)
- Lesson: Callers and callees ("what depends on this") are only part of what reviewers find hard. Why the change was made and what it is meant to do rank higher. The graph should leave room for the change's description and per-symbol intent, not only structure.

### Sillito, J., Murphy, G. C., De Volder, K. (2006). Questions programmers ask during software evolution tasks. FSE 2006, pp. 23–34. Extended as: Asking and answering questions during a programming change task. IEEE TSE 34(4), 434–451, 2008.
- Read: secondary. A reading summary, https://jifengwu2k.github.io/2022/09/14/Paper-Reading-Asking-and-Answering-Questions-during-a-Programming-Change-Task, and LaToza & Myers (2010) citing it.
- Finding:
  - 44 question types in four categories: finding a focus point, expanding a focus point, understanding a subgraph, and questions over groups of subgraphs.
  - Two studies: 9 newcomers to a code base and 16 industry developers on their own code (participant counts per the summary).
  - Developers refine high-level questions into these lower-level ones.
- Lesson: The four categories match a review sequence. Pick a starting symbol, expand to its neighbours, understand that cluster, then compare clusters. The UI should support each step explicitly: a list to pick from, expand, a cluster view, and a way to see clusters side by side.

### Ko, A. J., Myers, B. A., Coblenz, M. J., Aung, H. H. (2006). An exploratory study of how developers seek, relate, and collect relevant information during software maintenance tasks. IEEE TSE 32(12), 971–987.
- Read: full text, https://faculty.washington.edu/ajko/papers/Ko2006SeekRelateCollect.pdf
- Finding:
  - 10 developers, five maintenance tasks, Eclipse.
  - On average 35% of their time (19 minutes) went to "the mechanics of redundant but necessary navigations between relevant code fragments".
  - Failed searches began with misleading cues. Names guide relevance judgements but "can also be misleading". Abbreviated names that share a prefix ("Paint…") made targets hard to tell apart in lists.
- Lessons:
  - Navigation between related symbols is a large, measurable cost. One click from a symbol to each neighbour, and back, is worth more than visual polish.
  - In lists and on nodes, do not truncate names to a common prefix. Show the distinguishing part.

### Lawrance, J., Bellamy, R., Burnett, M., Rector, K. (2008). Using information scent to model the dynamic foraging behavior of programmers in maintenance tasks. CHI 2008, pp. 1323–1332.
- Read: full text, https://memphis-cs.github.io/comp-7085-8085-2012-fall/papers/Lawrance2008CHI.pdf
- Finding:
  - The PFIS model combines words (scent) with code topology (links).
  - It predicted where programmers navigated "close to aggregated human decisions and better than individual fellow programmers".
- Lesson: Programmers choose which call to follow by the words on it. Edge and neighbour labels should carry real names (the callee's name), not counts or generic words.

### Tao, Y., Dang, Y., Xie, T., Zhang, D., Kim, S. (2012). How do software engineers understand code changes? An exploratory study in industry. FSE 2012.
- Read: abstract, https://www.microsoft.com/en-us/research/publication/how-do-software-engineers-understand-code-changes-an-exploratory-study-in-industry/ (PDF host refused).
- Finding:
  - A large Microsoft study, quantitative and qualitative.
  - Engineers struggle to learn whether a change is complete and consistent, and "especially" to judge the risk it poses to other components.
  - For composite changes, decomposing them into sub-changes per issue would help, but tools did not support it.
- Lessons:
  - "Risk to other components" is the headline need. Findings and cross-project or cross-file reach should be the most visible marks.
  - Group the change's symbols into independent parts. Two unrelated fixes in one pull request should read as two clusters.

### Bacchelli, A., Bird, C. (2013). Expectations, outcomes, and challenges of modern code review. ICSE 2013.
- Read: full text, https://web.eecs.umich.edu/~weimerw/2018-481/readings/codereview.pdf
- Finding:
  - Microsoft study: observation, interviews, surveys and hundreds of classified review comments.
  - Finding defects is the main motivation, but reviews deliver fewer defects than expected, and more knowledge transfer, awareness and alternative solutions.
  - "Code and change understanding is the key aspect of code reviewing", and most understanding needs are "not met by current tools".
  - "Many interviewees eventually acknowledged that understanding is their main challenge."
  - One senior developer called "what instigated the change" "the biggest information need in code review".
  - Reviewers who owned the changed files left deeper comments.
- Lesson: Build for understanding first, finding defects second. The first screen should say what the change does in plain words: purpose, then parts, then reach. Findings come after.

### Barnett, M., Bird, C., Brunet, J., Lahiri, S. K. (2015). Helping developers help themselves: automatic decomposition of code review changesets. ICSE 2015.
- Read: secondary. A. Colyer's summary, https://blog.acolyer.org/2015/06/26/helping-developers-help-themselves-automatic-decomposition-of-code-review-changes/
- Finding:
  - Of 1,000 Microsoft Office 2013 changesets, nearly 42% had more than one non-trivial partition (independent part), and about 45% had exactly one.
  - On average 66% of changed methods fell into non-trivial partitions.
  - 16 of 20 authors said the partitions of their own changes were correct and complete.
- Lesson: About two in five real changes contain independent parts, and authors agree with a def-use / same-callee partition. Showing the change as separate clusters is grounded in data, not only taste.

### di Biase, M., Bruntink, M., van Deursen, A., Bacchelli, A. (2019). The effects of change decomposition on code review: a controlled experiment. PeerJ Computer Science 5:e193.
- Read: abstract, https://arxiv.org/abs/1805.10978
- Finding: 28 developers. Decomposed changes led to fewer wrongly reported issues and more context-seeking. They had no effect on defects found or on understanding of the change's rationale.
- Lesson: Splitting a change into parts makes reviewers more precise (fewer false alarms). It does not by itself explain why. Clusters need their own words.

### Baum, T., Schneider, K., Bacchelli, A. (2017). On the optimal order of reading source code changes for review. ICSME 2017, pp. 329–340.
- Read: full text, https://tobiasbaum.github.io/rp/optimalordering.pdf; principles, https://tobiasbaum.github.io/orderingPrinciples.html
- Finding:
  - Based on 12 interviews, 292 recorded review sessions and a survey of 201 reviewers.
  - "An optimal order is mainly an optimal grouping of the change parts by relatedness."
  - Principles:
    1. "Group related change parts as closely as possible."
    2. "Provide information before it is needed."
    3. Grouping wins when the two conflict.
    4. Closely related parts form chunks.
    5. The closest distance is "visible on the screen at the same time".
    6. Use rules the reviewer can understand, and make the grouping explicit.
  - For one callee with four callers, 111 of 130 respondents (85%) rated bottom-up (callee first) among the best orders; "no sensible rule" was rated worst by 112.
- Lessons:
  - Order the symbol list by relatedness, with callees before their callers, not alphabetically by file.
  - Related symbols should fit on one screen together. Zoom to a cluster, not to a lone node.

### Fregnan, E., Braz, L., D'Ambros, M., Çalikli, G., Bacchelli, A. (2022). First come first served: the impact of file position on code review. ESEC/FSE 2022.
- Read: abstract, https://arxiv.org/abs/2208.04259
- Finding:
  - Across 219,476 pull requests in 138 Java projects, files shown earlier got more comments, after controlling for confounders.
  - In an experiment with 106 participants, one of two seeded defects had 64% lower odds of being found when its file was last rather than first.
- Lesson: Whatever the graph shows first, or puts first in its list, gets reviewed hardest. Put the riskiest symbols (findings, wide reach) first, not alphabetical order or file order.

### Fregnan, E., Fröhlich, J., Spadini, D., Bacchelli, A. (2023). Graph-based visualization of merge requests for code review. Journal of Systems and Software 195, 111506.
- Read: secondary. Search summaries of the abstract. ZORA and ScienceDirect refused the fetch.
- Finding (unverified):
  - ReviewVis draws the classes and methods of a change as nodes, linked by dependencies such as calls.
  - Nine professional developers used it in normal work, and 31 more answered a survey.
  - Perceived understanding and usefulness were positive, most for medium-sized merge requests. The authors suggest large ones may need other paradigms.
  - Benefits were not measured as review effectiveness.
- Lesson: The closest prior tool to ours found its value in medium changes. Our 200–500-symbol changes are where its users expected it to fail, which supports a coarser first view.

### Hanam, Q., Mesbah, A., Holmes, R. (2019). Aiding code change understanding with semantic change impact analysis. ICSME 2019, pp. 202–212.
- Read: full text (abstract and study sections), https://people.ece.ubc.ca/amesbah/resources/papers/icsme19.pdf
- Finding:
  - Plain control and data dependencies gave large, noisy impact sets.
  - Semantic relations cut false positives by 9–37% and impact-set size by 19–91% over 2,000 NodeJS commits.
  - In a user study with 11 participants, fewer false positives "had a meaningful impact on their ability to find defects".
  - The authors found that traditional techniques "may not benefit developers".
- Lesson: Showing every reference as context can hurt. Each extra unchanged neighbour is a possible false lead, so context should be the few neighbours that the change actually affects (precise beats complete).

### Ko, A. J., DeLine, R., Venolia, G. (2007). Information needs in collocated software development teams. ICSE 2007, pp. 344–353.
- Read: secondary. The PDF's text layer is font-encoded and could not be extracted. Microsoft's summary and a citation were read.
- Finding (unverified): 17 Microsoft developers were observed in 90-minute sessions. Most sought: awareness of artifacts and coworkers. Most often deferred: design and behaviour knowledge ("why"), because only the absent coworker knew it.
- Lesson: Same as LaToza's rationale count. "Why" is the gap, and the graph can at best link to where the author explained it.

### Tymchuk, Y., Mocci, A., Lanza, M. (2015). Code review: Veni, ViDI, Vici. SANER 2015.
- Read: secondary (project summaries).
- Finding: A city-style 3D visualization of design-quality critics during review. I found no user-study numbers.
- Lesson: None measurable. Noted as prior art only.

---

## 9. Readable text size and how many items people hold

### Legge, G. E., Bigelow, C. A. (2011). Does print size matter for reading? A review of findings from vision science and typography. Journal of Vision 11(5):8.
- Read: full text, https://pmc.ncbi.nlm.nih.gov/articles/PMC3428264
- Finding:
  - Reading speed is near maximal down to a critical print size (CPS), then drops sharply.
  - A "consensus value for the critical print size for normally sighted readers is 0.2° x-height". Individual range is about 0.15° to 0.3°.
  - "The critical print size is at least two times larger than acuity letters." Text at about 0.1° x-height or less is at the edge of being legible at all.
  - Fluent reading spans 0.2° to 2° x-height.
- Conversion to our screens (my arithmetic, not the paper's):
  - Assumptions: 60 cm viewing distance, a 27-inch 2560×1440 monitor (4.28 px/mm), CSS px = device px, x-height ≈ half the font size.
  - CPS (0.2°) ≈ 2.1 mm ≈ 9 px x-height ≈ a 17–18 px font.
  - Acuity (about 0.1°) ≈ 4.5 px x-height ≈ a 9 px font.
  - A 2–6 px font has an x-height of 1–3 px (0.02°–0.07°). That is below the acuity limit: unreadable, not just slow.
  - A 13 px font is 0.145° x-height and a 15 px font 0.167°: legible, slightly under CPS.
- Lessons:
  - Names drawn at 2–6 px carry no information. They are texture. Either draw fewer, larger labels in the first view (e.g. file or cluster names at ≥ 12 px) or draw no symbol names until the zoom makes them at least about 9–12 px.
  - Treat about 12–13 px (on screen, after zoom) as the floor for any label the reviewer is expected to read, and about 15 px for text read at length.

### Cowan, N. (2001). The magical number 4 in short-term memory: a reconsideration of mental storage capacity. Behavioral and Brain Sciences 24(1), 87–114.
- Read: abstract, https://www.cambridge.org/core/journals/behavioral-and-brain-sciences/article/magical-number-4-in-shortterm-memory-a-reconsideration-of-mental-storage-capacity/44023F1147D4A1D44BDC0AD226838496
- Finding:
  - Miller's (1956) "about seven chunks" was a rough estimate.
  - Later work points to a real limit of "three to five chunks", which Cowan puts at "about four chunks".
- Lessons:
  - A legend of more than about four entries (+, −, ~, moved, unchanged, grouped, finding…) exceeds what a reviewer can hold while looking at the canvas. That is one more reason to label nodes directly.
  - When highlighting "the path I am following", keep the simultaneously emphasised items to about four (the picked symbol and its direct neighbours on one side, for example).

---

## The 10 strongest lessons, ranked

1. **Do not draw text nobody can read.**
   - Names at 2–6 px are below the letter-acuity limit (about 0.1° x-height, about 9 px font on a 27-inch 1440p screen at 60 cm). Reading is fluent only from about 0.2° (about 17 px font).
   - Almost no graph study has tested more than 100 nodes on one screen.
   - Make the first view coarse: clusters or files with legible names. Symbols become the detail on zoom.
   - Sources: Legge & Bigelow 2011; Yoghourdjian et al. 2018; Fregnan et al. 2023 (medium changes only).
2. **Lead with the reviewer's top question: "what does this change affect?"**
   - It is developers' most frequent and hardest question, and experience does not make it easier. The hardest part is judging risk to other components.
   - Each changed symbol should first say, in words, what calls it and how far that reaches.
   - Sources: LaToza & Myers 2010 (ICSE); Tao et al. 2012; Bacchelli & Bird 2013.
3. **Pick a symbol, show its neighbourhood, expand on demand. Do not start with the whole graph.**
   - Score context by degree of interest (importance minus distance). Show the few that matter, with "N more" for the rest.
   - Reviewers move from focus point to expanded focus to subgraph.
   - Sources: van Ham & Perer 2009; Furnas 1986; Sillito et al. 2006/2008; Shneiderman 1996.
4. **Cut crossings on the paths being read, and cross near 90° when you must.**
   - Crossings are the aesthetic that matters most, but mainly on the traced path. Small angles cause back-and-forth eye movements.
   - Path continuity is next in importance. In layered layouts, long edges through crossings are where readers fail (58% correct against 91–93%).
   - Sources: Purchase 1997; Ware et al. 2002; Huang 2008; Huang et al. 2014; Pohl et al. 2009.
5. **Use the reviewer's words, and define any term where it appears.**
   - "Users" means people. Say "called by 12 functions".
   - "signature-changed" should read "parameters changed".
   - "Focus" and "Context" need a present-tense line saying what they show.
   - Experts prefer plain language too: 80% in the GOV.UK-cited legal study.
   - Sources: Nielsen heuristic 2; Kaley 2018; GOV.UK clear language; Loranger 2017.
6. **Label on the node, not in a legend. Pair every glyph with a word. Never rely on colour alone.**
   - Legends cost measurable eye trips, and working memory holds about four items.
   - Only a few icons are universal. "~" has no evidence of being read as "modified".
   - Sources: Tufte (via Stasko's notes); Huestegge & Philipp 2011; Wickens & Carswell 1995; Cowan 2001; Harley 2014; Wiedenbeck 1999; WCAG 1.4.1.
7. **One direction of flow: callers left, callees right, call order top to bottom.**
   - Edges aimed one way help find directed paths. Users rank information flow third, after crossings and orthogonality.
   - A call graph drawn this way made developers over five times more successful than an IDE.
   - Mark back edges distinctly. Consider tapered edges where arrowheads crowd.
   - Sources: Gansner et al. 1993; Purchase et al. 2002; LaToza & Myers 2011; Holten & van Wijk 2009.
8. **Boxes group more strongly than anything else, so make them true and faint.**
   - Common region overrides proximity and beats connectedness. Every group overlay costs about 25% accuracy on path tracing.
   - Draw file and project frames as the lightest layer, and make cross-file edges stronger than in-file ones.
   - Sources: Palmer 1992; Montoro et al. 2017; Jianu et al. 2014; Tufte's layering and smallest effective difference.
9. **Order and group the change by relatedness. Put the riskiest first.**
   - About 42% of real changes hold independent parts. Splitting them cuts false reports.
   - Reviewers prefer callee before caller (85%). What comes first gets reviewed hardest: 64% lower odds of finding a defect in the last file.
   - Sources: Baum et al. 2017; Barnett et al. 2015; di Biase et al. 2019; Fregnan et al. 2022.
10. **Keep the reviewer oriented while moving from symbol to symbol.**
    - Navigation is about 35% of maintenance time, and call-graph users get lost.
    - Animate zooms, keep node positions stable across toggles, and keep a back trail.
    - Name neighbours by their real names, because programmers choose which call to follow by its words.
    - Sources: Ko et al. 2006; LaToza & Myers 2011; Bederson & Boltman 1999; Cockburn et al. 2008; Shneiderman 1996; Lawrance et al. 2008.
