import { ReactFlowProvider } from '@xyflow/react';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import type { BranchReviewInfo, Finding, Graph } from '@symbiote/core';
import { AnalysisActivity, AnalysisCommands, DiffProgress, pairLabel } from './DiffProgress.js';
import { useDiffGraph } from './useDiffGraph.js';
import { useReview } from './useReview.js';
import {
  backLink,
  diffPage,
  diffTitle,
  diffView,
  withDiffView,
  type DiffView,
} from '../shell/pages.js';
import { DiffShell } from './DiffShell.js';
import { PageSidebar } from '../shell/PageSidebar.js';
import { Shell } from '../shell/Shell.js';
import { AloneFrame } from '../shell/WindowFrame.js';
import { DetailPanel } from './DetailPanel.js';
import { FilesKeys, FileView, useReviewFiles } from './FilesPage.js';
import { CheckFacts } from './CheckFacts.js';
import { CheckList } from './CheckList.js';
import { CheckKeys, CheckPage } from './CheckPage.js';
import { symbolAt, type Anchor, type Draft } from './comments.js';
import { anchorKey, fileAt, symbolFocus, type FileFocus } from './file-diff.js';
import { decorate, label, onCanvas } from '../graph/flow.js';
import {
  changeList,
  fileSymbols,
  filterChanges,
  foldFindings,
  layoutView,
  leftAfter,
  onlyProject,
  progressLine,
  reviewItems,
  reviewStatus,
  stepChange,
  viewedIn,
  withoutCollapsed,
} from './review.js';
import { DiffKeys, FilesOnly, Sidebar, type SidebarTab } from './Sidebar.js';
import { ChangeFacts } from './ChangeFacts.js';
import { FinishReview } from './FinishReview.js';
import { Help } from '../ui/Help.js';
import { Inspector, InspectorButton, useInspector } from '../ui/Inspector.js';
import { Nothing, Reading } from '../ui/Nothing.js';
import { PageHead } from '../ui/PageHead.js';
import { browserStore } from './store.js';
import { useLayout } from '../graph/useLayout.js';
import { openReview } from '../workspaces/review-open.js';
import { DiffLine, DiffName, OpenAndMore, PageSwitch, RequestState, Steps } from './DiffHead.js';
import { CanvasCard, DropZone } from './CanvasCard.js';
import { firstBroken, itemAt, marksOn } from './to-check.js';
import { useAbout } from './useAbout.js';
import { useCheckReview } from './useCheckReview.js';
import { useDiffKeys } from './useDiffKeys.js';
import { useFirstView } from './useFirstView.js';
import { useTrail } from './useTrail.js';

/** Wide enough for a line of code in it, as wide as the person wants: the page keeps its room. */
const WIDTHS = { min: 320, max: Infinity, room: 240 };

/** Whether each page's inspector shows, as this browser keeps it (`useInspector`). */
const FACTS_KEY = 'symbiote.viewer.review.facts';
const SYMBOL_KEY = 'symbiote.viewer.review.symbol';
const CHECKED_KEY = 'symbiote.viewer.review.checked';

/** What the toolbar's arrows step through on each page. */
const STEPS: Record<DiffView, string> = { check: 'place', files: 'file', graph: 'change' };

/** Whether the branch's last verdict approves the tip reviewed. */
const approves = ({ verdict, head }: BranchReviewInfo) =>
  verdict?.event === 'approve' && verdict.head === head;

export function App() {
  const { state, setState, inView, retry } = useDiffGraph();
  const [typeReferences, setTypeReferences] = useState(false);
  const [context, setContext] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [focus, setFocus] = useState(false);
  /** Summary nodes whose neighbours are shown. */
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  /** With `--since`: only what changed since the earlier version. */
  const [sinceOnly, setSinceOnly] = useState(true);
  /** The list's side, the same on both pages (V119). */
  const [tab, setTab] = useState<SidebarTab>('files');
  /** A finding the facts asked for: its row in the list is to take the focus. */
  const [rowAsked, setRowAsked] = useState<Finding | null>(null);
  const rowShown = useCallback(() => setRowAsked(null), []);
  /** `/` pressed: the list's find field takes the focus. */
  const [find, setFind] = useState(0);
  /** Finish Review is open. */
  const [finishing, setFinishing] = useState(false);
  /** Words the change list is narrowed to. */
  const [search, setSearch] = useState('');
  /** The one project (by folder) the list and the canvas show; null for all. */
  const [project, setProject] = useState<string | null>(null);
  /** Projects (by folder) folded in the change list. */
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  /** The page asked for (V60): Graph by `?view=graph`; null, the default (`diffPage`). */
  const [asked, setAsked] = useState<DiffView | null>(() => diffView(window.location.search));
  /** The file the Files page shows (null: the first), its tab, and a line to bring into view. */
  const [openFile, setOpenFile] = useState<string | null>(null);
  const [fileFocus, setFileFocus] = useState<FileFocus | null>(null);
  /**
   * The line last clicked or commented on Files (V104): `g` picks the symbol holding it, while its
   * file is shown.
   */
  const [fileLine, setFileLine] = useState<Anchor | null>(null);
  /** Opens in VS Code what the page shows: the file's pane or the symbol's gives it. */
  const opener = useRef<(() => void) | null>(null);

  const graph = state.status === 'ready' ? state.graph : undefined;
  const forge = state.status === 'ready' ? state.forge : null;
  const opened = state.status === 'ready' || state.status === 'analyzing' ? state : undefined;
  const store = opened?.store;
  const review = useReview(graph, store);
  const {
    marks,
    draft,
    updateDraft,
    verdict,
    setVerdict,
    toggleReviewed,
    toggleViewed,
    addDraft,
    addLineDraft,
    editDraft,
    removeDraft,
  } = review;
  // A branch's review (V120): the code no test holds, before its files.
  const toCheck = opened?.toCheck;
  const check = useCheckReview(toCheck, review);
  const analyzing = state.status === 'analyzing' ? state : undefined;
  const analyzedPair = analyzing?.loaded.pair;
  const served = !!opened?.files;
  // While the pair is analyzed, git's files from it (V90, decision 847).
  const files = useReviewFiles(
    graph,
    served,
    analyzedPair && `${analyzedPair.base}..${analyzedPair.head}`,
  );
  const page = diffPage({ asked, check: toCheck, analyzing: !!analyzing, files: served });
  const showPage = useCallback(
    (next: DiffView) => {
      setAsked(next);
      setFileLine(null);
      // The list is another there: it takes the focus for a find only when asked again.
      if (next === 'check') setFind(0);
      const href = withDiffView(window.location.href, next, { named: toCheck !== undefined });
      window.history.replaceState(window.history.state, '', href);
    },
    [toCheck],
  );
  /** The findings listed and the settled signature changes folded (V100, decisions 968–969). */
  const findings = useMemo(() => foldFindings(graph?.findings ?? [], graph?.projects), [graph]);
  // The Graph page's first view (V109, decision 986): with an error or a warning, its riskiest
  // finding's symbol, focused; F between it and the whole change, the choice kept.
  const framing = useFirstView({
    graph,
    page,
    shown: findings.shown,
    selected,
    setSelected,
    setFocus,
  });
  const onlySince = sinceOnly && !!graph?.since;
  /** The whole change, as the progress counts it on both pages (V108). */
  const whole = useMemo(() => (graph ? changeList(graph) : []), [graph]);
  const changes = useMemo(
    () => (graph ? changeList(graph, { sinceOnly: onlySince }) : []),
    [graph, onlySince],
  );
  /** The changes the project filter and the search leave: what the list shows. */
  const shown = useMemo(
    () => filterChanges(onlyProject(changes, project), search),
    [changes, project, search],
  );
  /** What j/k walk: the list, without the projects folded in it. */
  const walked = useMemo(() => withoutCollapsed(shown, collapsed), [shown, collapsed]);
  const { reviewed, stale } = useMemo(
    () =>
      graph
        ? reviewStatus(graph, marks)
        : { reviewed: new Set<string>(), stale: new Set<string>() },
    [graph, marks],
  );
  const reviewOf = state.status === 'ready' ? state.branchReview?.branch : undefined;
  // The window's title (N1a): the request, the branch reviewed, or the pair.
  useEffect(() => {
    if (graph) document.title = diffTitle(graph, reviewOf);
  }, [graph, reviewOf]);
  // A new graph starts with every big neighbourhood collapsed, and every project shown. One that
  // replaces another (a file dropped) starts its Files page at its first file; the first keeps the
  // file read while the change was analyzed, held by path below (V102).
  const shownGraph = useRef<Graph | undefined>(undefined);
  useEffect(() => {
    setExpanded(new Set());
    setProject(null);
    setCollapsed(new Set());
    if (shownGraph.current) setOpenFile(null);
    shownGraph.current = graph;
    setFileFocus(null);
    setFileLine(null);
  }, [graph]);
  // While the change is analyzed, the Files page's first file is held by path: the graph puts the
  // list in order of risk (V102), and the file read stays open.
  const firstFile = files[0]?.path;
  useEffect(() => {
    if (analyzing && page === 'files' && openFile === null && firstFile) setOpenFile(firstFile);
  }, [analyzing, page, openFile, firstFile]);
  const openTheFile = useCallback((path: string) => {
    setOpenFile(path);
    setFileFocus(null);
  }, []);
  /** A line of the change, in its file on the Files page. */
  const showLine = useCallback(
    (at: Pick<Anchor, 'side' | 'path' | 'line'>) => {
      const file = fileAt(files, at);
      if (!file) return;
      showPage('files');
      setOpenFile(file.path);
      setFileFocus({ path: file.path, key: `${at.side}:${at.line}` });
    },
    [files, showPage],
  );
  /**
   * What a comment in the review tab is on: a line, in its file on the Files page; a symbol's
   * comment on the Graph page, or one on no line, in the symbol's panel.
   */
  const openDraft = useCallback(
    (d: Draft) => {
      const at = d.anchor;
      if (d.symbol !== undefined && (page === 'graph' || !at)) {
        showPage('graph');
        setSelected(d.symbol);
        return;
      }
      if (at) showLine(at);
    },
    [page, showLine, showPage],
  );
  /**
   * A finding or a changed symbol picked in the list: on Graph its card, on Files its first changed
   * line, the symbol kept for `g` (V104).
   */
  const showSymbol = useCallback(
    (id: string) => {
      setSelected(id);
      if (page === 'graph') return;
      const node = graph?.nodes.find((n) => n.id === id);
      const at = node && symbolFocus(node, files);
      if (!at) return;
      showPage('files');
      setOpenFile(at.path);
      setFileFocus(at);
    },
    [page, graph, files, showPage],
  );
  /** A file picked in the list: on Graph its first changed symbol; one without is read on Files. */
  const showFile = useCallback(
    (path: string) => {
      const first = page === 'graph' && graph && fileSymbols(graph, files).get(path)?.[0];
      if (first) return setSelected(first.id);
      openTheFile(path);
      if (page !== 'files') showPage('files');
    },
    [page, graph, files, openTheFile, showPage],
  );
  const showFinding = useCallback(
    (finding: Finding) => {
      setTab('files');
      setRowAsked(finding);
      showSymbol(finding.symbol);
    },
    [showSymbol],
  );
  /** To Check's place, when one is shown. */
  const item = check.at === null ? undefined : itemAt(check.items, check.at);
  const place = item?.kind === 'place' ? item.place : undefined;
  /** Where the picked symbol's lines are on Files (V104): its file and its lines there. */
  const pickedLines = useMemo(() => {
    const node = selected === null ? undefined : graph?.nodes.find((n) => n.id === selected);
    return node ? symbolFocus(node, files) : null;
  }, [graph, selected, files]);
  /**
   * The other page, following the pick (V104, decision 977): Files at the picked symbol's first
   * changed row; Graph with the symbol holding the line last clicked on Files picked, while that
   * line's file is shown; either at To Check's place (V120). Without one, the page as it was left.
   */
  const follow = useCallback(
    (next: DiffView) => {
      if (page === 'check' && place) {
        const { path } = place;
        const line = firstBroken(place);
        if (next === 'files') return showLine({ side: 'head', path, line });
        const node = next === 'graph' && graph && symbolAt(graph, 'head', path, line);
        if (node) setSelected(node.id);
      } else if (next !== page && next === 'files' && pickedLines) {
        setOpenFile(pickedLines.path);
        setFileFocus(pickedLines);
      } else if (next !== page && next === 'graph' && graph && fileLine) {
        const shown = files.find((file) => file.path === openFile) ?? files[0];
        const node =
          shown && anchorKey(shown, fileLine)
            ? symbolAt(graph, fileLine.side, fileLine.path, fileLine.line)
            : undefined;
        if (node) setSelected(node.id);
      }
      showPage(next);
    },
    [page, place, showLine, pickedLines, graph, fileLine, files, openFile, showPage],
  );
  const toggleCollapsed = useCallback((folder: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(folder)) next.add(folder);
      return next;
    });
  }, []);

  const findChange = useCallback(() => {
    // To Check's list has no changes to find.
    if (page === 'check') showPage('files');
    setTab('changes');
    setFind((n) => n + 1);
  }, [page, showPage]);

  const trail = useTrail(selected, setSelected);
  useDiffKeys({
    state,
    served,
    page,
    follow,
    files,
    setOpenFile,
    setFileFocus,
    forge,
    openFile,
    toggleViewed,
    findChange,
    walked,
    setSelected,
    selected,
    toggleReviewed,
    setFocus,
    setProject,
    changes,
    back: trail.previous === null ? null : trail.back,
    check: toCheck && check,
  });

  const load = useCallback(async (file: File) => {
    try {
      const graph = JSON.parse(await file.text()) as Graph;
      setState({
        status: 'ready',
        graph,
        sources: false,
        forge: null,
        store: browserStore(graph),
        commits: false,
        open: false,
        files: false,
      });
      setSelected(null);
      setSearch('');
    } catch (error) {
      setState({ status: 'empty', error: `Not a Symbiote graph: ${(error as Error).message}` });
    }
  }, []);

  const onDrop = useCallback(
    (event: DragEvent) => {
      event.preventDefault();
      const file = event.dataTransfer.files[0];
      if (file) void load(file);
    },
    [load],
  );

  // Layout once per view; selecting and marking only decorate it, so nothing moves. Focus on a
  // symbol narrows further than showing one project, type references included (V101).
  const focusOn = focus ? selected : null;
  const view = useMemo(
    () =>
      graph
        ? layoutView(graph, changes, { typeReferences, context, expanded, focusOn, project })
        : { typeReferences, context, expanded },
    [graph, changes, typeReferences, context, expanded, focusOn, project],
  );
  // Made in a worker: the last layout stays drawn until the one for this view arrives.
  const { layout, pending } = useLayout(graph, view, inView !== undefined);
  const flowNodes = useMemo(
    () =>
      layout ? decorate(layout.nodes, { reviewed, sinceOnly: onlySince, selected }) : undefined,
    [layout, reviewed, onlySince, selected],
  );
  /**
   * For the detail panel's marks: the symbols on the canvas (V101, decision 972). None while a
   * new view is laid out (Focus moving to the next pick): the old one would mark its neighbours.
   */
  const shownOnCanvas = useMemo(
    () => (layout && selected && !pending ? onCanvas(layout, selected) : undefined),
    [layout, selected, pending],
  );

  // Selecting a symbol that sits inside a collapsed summary (from the detail panel) shows it.
  useEffect(() => {
    const summary = selected ? layout?.hidden.get(selected) : undefined;
    if (summary) setExpanded((current) => new Set(current).add(summary));
  }, [selected, layout]);

  // After a group is shown or hidden, the canvas fits it (and its symbol), until the next
  // selection.
  const [reveal, setReveal] = useState<string[] | null>(null);
  useEffect(() => setReveal(null), [selected]);
  const toggleSummary = useCallback(
    (id: string) => {
      const open = !expanded.has(id);
      const owner = layout?.nodes.find((n) => n.id === id);
      const of = owner?.type === 'summary' ? [owner.data.of] : [];
      setReveal([id, ...of, ...(open ? (layout?.members.get(id) ?? []) : [])]);
      setExpanded((current) => {
        const next = new Set(current);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    },
    [expanded, layout],
  );

  const line = useMemo(
    () => progressLine(files, whole, reviewed, findings.shown),
    [files, whole, reviewed, findings.shown],
  );
  const about = useAbout(graph);
  // Files reads without its facts (V119): they wait to be asked for. On Graph the picked symbol's
  // details, or the facts, are beside the canvas unless the person hid them. One width for both.
  const factsState = useInspector(FACTS_KEY, 'panel', {
    off: !graph || page !== 'files',
    away: true,
  });
  const symbolState = useInspector(SYMBOL_KEY, 'panel', { off: !graph || page !== 'graph' });
  const checked = check.result;
  const checkedState = useInspector(CHECKED_KEY, 'panel', { off: !checked || page !== 'check' });
  const inspectors = { check: checkedState, files: factsState, graph: symbolState };
  const inspector = {
    ...inspectors[page],
    resize: (width: number | null) => {
      for (const each of Object.values(inspectors)) each.resize(width);
    },
  };
  // No room beside the canvas: a pick opens its details over it, and they go with it.
  const { ask, close } = symbolState;
  useEffect(() => {
    if (page !== 'graph') return;
    if (selected === null) close();
    else ask();
  }, [selected, page, ask, close]);

  if (state.status === 'shell') return <Shell repo={state.repo} />;
  // Which window it stands in is not known yet: `symbiote view`'s, or one of its own.
  if (inView === undefined) return null;
  const ready = state.status === 'ready' ? state : undefined;
  const branchReview = ready?.branchReview ?? analyzing?.branchReview;
  /** An open review stays on the commits it was opened with: this is of the branch as it is now. */
  const openNew = () => {
    if (branchReview) openReview(branchReview.branch).catch(() => window.location.reload());
  };
  // The review to post or finish, on either page.
  const reviewProps =
    forge && ready
      ? {
          forge,
          ...(ready.own ? { own: true as const } : {}),
          draft,
          onBody: (body: string) => updateDraft((d) => ({ ...d, body }), 300),
          verdict,
          onVerdict: setVerdict,
          tests: check.tests,
          unseen: check.unseen,
          onSending: () => store?.cancel('drafts'),
          onPosted: (tests: readonly string[]) => {
            check.sent(tests);
            updateDraft(() => ({ drafts: [], body: '' }));
            setVerdict('comment');
          },
          ...(ready.branchReview
            ? {
                local: {
                  branch: ready.branchReview.branch,
                  head: ready.branchReview.head,
                  ...(ready.branchReview.into ? { into: ready.branchReview.into } : {}),
                  ...(approves(ready.branchReview) ? { approved: true as const } : {}),
                },
              }
            : {}),
        }
      : undefined;

  const shownFile = files.find((file) => file.path === openFile) ?? files[0];
  const at = shownFile ? files.indexOf(shownFile) : -1;
  const back = backLink(document.referrer, window.location.origin);
  const picked = selected === null ? undefined : graph?.nodes.find((n) => n.id === selected);
  /** What the toolbar's arrow goes to: the file, or the change, `by` rows away; none past the end. */
  const step = (by: 1 | -1) => {
    if (page === 'check') return check.step(by);
    if (page === 'files') {
      const next = files[at + by];
      return next && (() => openTheFile(next.path));
    }
    const next = stepChange(walked, selected, by);
    return next === null ? undefined : () => setSelected(next);
  };
  const nextFile = leftAfter(
    files.map((f) => f.path),
    line.filesLeft,
    shownFile?.path ?? null,
  );
  const items = reviewItems(whole);
  const nextChange = leftAfter(
    items.map((item) => item[0] ?? ''),
    line.itemsLeft,
    items.find((item) => selected !== null && item.includes(selected))?.[0] ?? null,
  );
  const comments = reviewProps && {
    drafts: draft.drafts,
    unchanged: forge === 'local',
    onAdd: addLineDraft,
    onEdit: editDraft,
    onRemove: removeDraft,
  };
  // The panel with what was asked for: a review that asks for something asks for changes.
  const finish =
    reviewProps &&
    (() => {
      const asks = check.tests.length + draft.drafts.length > 0;
      if (asks && verdict === 'comment') setVerdict('request-changes');
      setFinishing(true);
    });
  const askForAll =
    reviewProps && check.unseen > 0
      ? () => {
          check.askForAll();
          setVerdict('request-changes');
          setFinishing(true);
        }
      : undefined;
  const head = graph
    ? (graph.revisions.head.sha ?? graph.revisions.head.ref)
    : (analyzedPair?.head ?? '');
  const fileView = shownFile && (
    <FileView
      key={shownFile.path}
      graph={graph}
      head={head}
      file={shownFile}
      broken={checked && marksOn(checked.places, shownFile.path)}
      position={{ at: at + 1, of: files.length }}
      viewed={viewedIn(marks, shownFile.path)}
      onToggleViewed={reviewProps && (() => toggleViewed(shownFile))}
      served={served}
      canOpen={!!ready?.open}
      opener={opener}
      findings={findings.shown}
      comments={comments}
      focus={fileFocus?.path === shownFile.path ? fileFocus : null}
      line={fileLine}
      onLine={graph && setFileLine}
    />
  );
  /** To Check's own list stands in the review's place. */
  const listed = page === 'check' && checked !== undefined;
  const facts = ready && (
    <ChangeFacts
      graph={ready.graph}
      review={ready.branchReview}
      commits={about?.commits}
      files={files}
      shown={findings.shown}
      onFinding={showFinding}
    />
  );

  const content = (
    <div className="page review-page" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <PageHead
        className="bar"
        back={
          (analyzing && inView) || ready?.commits
            ? { label: `Back to ${back.label}`, href: back.href }
            : undefined
        }
        title={
          graph || branchReview ? (
            <DiffName graph={graph} review={branchReview} />
          ) : analyzedPair ? (
            <span className="revisions">{pairLabel(analyzedPair)}</span>
          ) : (
            'Review'
          )
        }
        beside={
          ready && (
            <>
              <RequestState graph={ready.graph} />
              <Help label="This page’s keys">
                {page === 'check' ? (
                  <CheckKeys canOpen={ready.open} />
                ) : page === 'files' ? (
                  <>
                    <FilesKeys review={Boolean(forge)} canOpen={ready.open} />
                    {/* In a review a click opens the comment's box, which takes the keys. */}
                    <p>
                      Click a line{forge ? ' to comment on it' : ''}.{' '}
                      {forge && (
                        <>
                          <kbd>Esc</kbd>, then{' '}
                        </>
                      )}
                      <kbd>g</kbd> shows its symbol on the graph.
                    </p>
                  </>
                ) : (
                  <>
                    <DiffKeys
                      grouped={changes.some((file) => file.project)}
                      review={Boolean(forge)}
                      canOpen={ready.open}
                      files
                    />
                    <p>
                      Click a symbol for its details, a group to show its symbols. The page opens on
                      the worst finding, or on the whole change if you left it there.
                    </p>
                  </>
                )}
              </Help>
            </>
          )
        }
        line={
          graph || analyzedPair ? (
            <DiffLine graph={graph} review={branchReview} commits={about?.commits} files={files} />
          ) : state.status === 'loading' ? null : undefined
        }
        activity={analyzing && <AnalysisActivity loaded={analyzing.loaded} seen={analyzing.seen} />}
        actions={
          <>
            {(ready || (analyzing && served)) && (
              <PageSwitch
                page={page}
                onPage={follow}
                building={analyzing?.loaded.kind === 'progress'}
                check={
                  toCheck && {
                    left: checked && check.left,
                    running: check.answer?.state === 'running' || check.answer?.state === 'waiting',
                  }
                }
              />
            )}
            {(ready || (analyzing && page !== 'graph')) && (
              <Steps
                before={{ label: `The ${STEPS[page]} before`, keys: 'k', onStep: step(-1) }}
                after={{ label: `The ${STEPS[page]} after`, keys: 'j', onStep: step(1) }}
              />
            )}
            {ready && (
              <OpenAndMore
                open={
                  ready.open
                    ? page === 'check'
                      ? {
                          what: place
                            ? `Open ${place.path} in VS Code at this place`
                            : 'Pick a place to open it in VS Code',
                          onOpen: place && (() => opener.current?.()),
                        }
                      : page === 'files'
                        ? {
                            what: `Open ${shownFile?.path ?? 'a file'} in VS Code at its first change`,
                            onOpen: shownFile && (() => opener.current?.()),
                          }
                        : {
                            what: picked
                              ? `Open ${label(picked)} in VS Code`
                              : 'Pick a symbol to open it in VS Code',
                            onOpen: picked && (() => opener.current?.()),
                          }
                    : undefined
                }
                actions={[
                  page === 'check'
                    ? {
                        label: 'Ask for All Tests',
                        disabled: !askForAll,
                        onSelect: () => askForAll?.(),
                      }
                    : page === 'files'
                      ? {
                          label: 'Next File Not Viewed',
                          disabled: nextFile === null,
                          onSelect: () => nextFile !== null && openTheFile(nextFile),
                        }
                      : {
                          label: 'Next Change Not Reviewed',
                          disabled: nextChange === null,
                          onSelect: () => setSelected(nextChange),
                        },
                ]}
              />
            )}
            {analyzing && analyzedPair && (
              <AnalysisCommands loaded={analyzing.loaded} pair={analyzedPair} onRetry={retry} />
            )}
            {ready && reviewProps && (
              <FinishReview
                graph={ready.graph}
                review={reviewProps}
                canOpen={ready.open}
                open={finishing}
                onOpen={setFinishing}
              />
            )}
          </>
        }
        end={(page === 'check' ? checked : ready) && <InspectorButton state={inspector} />}
      />
      {listed && <CheckList check={check} />}
      {ready && !listed && (
        <Sidebar
          graph={ready.graph}
          files={files}
          shownFile={page === 'files' ? (shownFile?.path ?? '') : null}
          marks={marks}
          findings={findings}
          line={line}
          changes={changes}
          shown={shown}
          search={search}
          onSearch={setSearch}
          find={find}
          tab={tab}
          onTab={setTab}
          asked={rowAsked}
          onAsked={rowShown}
          reviewed={reviewed}
          stale={stale}
          selected={selected}
          onToggleReviewed={toggleReviewed}
          since={onlySince ? (ready.graph.since?.sha ?? null) : null}
          onEverything={() => setSinceOnly(false)}
          project={project}
          onProject={setProject}
          collapsed={collapsed}
          onCollapse={toggleCollapsed}
          drafts={reviewProps && draft.drafts}
          onOpenDraft={openDraft}
          onRemoveDraft={removeDraft}
          onFile={showFile}
          onSymbol={showSymbol}
        />
      )}
      {/* Its place taken from the start: the window's own list does not come and go. */}
      {state.status === 'loading' && <PageSidebar label="Review">{null}</PageSidebar>}
      {analyzing && served && !listed && (
        <FilesOnly
          files={files}
          shownFile={page === 'files' ? (shownFile?.path ?? null) : null}
          waits={analyzing.loaded.kind === 'progress'}
          onFile={(path) => {
            openTheFile(path);
            showPage('files');
          }}
        />
      )}
      <main className="panes">
        {state.status === 'loading' && (
          <section className="pane">
            <Reading>Reading the change…</Reading>
          </section>
        )}
        {state.status === 'empty' && (
          <section className="pane">
            <DropZone error={state.error} onFile={(file) => void load(file)} />
          </section>
        )}
        {page === 'check' && (
          <CheckPage
            check={check}
            reading={{ head, files, served, onShow: showLine }}
            canOpen={!!ready?.open}
            opener={opener}
            comments={comments}
            onAskForAll={askForAll}
            onFinish={finish}
            onReadFiles={() => showPage('files')}
            onOpenNew={openNew}
          />
        )}
        {(ready || analyzing) &&
          page === 'files' &&
          (fileView ?? (
            <section className="pane">
              <Nothing title="No file changed" />
            </section>
          ))}
        {analyzing && page === 'graph' && (
          <DiffProgress
            loaded={analyzing.loaded}
            seen={analyzing.seen}
            review={analyzing.branchReview}
            files={files.length}
            onReadFiles={() => showPage('files')}
          />
        )}
        {ready && page === 'graph' && (
          <ReactFlowProvider>
            <CanvasCard
              state={ready}
              about={about}
              layout={layout}
              flowNodes={flowNodes}
              pending={pending}
              selected={selected}
              setSelected={setSelected}
              focus={focus}
              setFocus={setFocus}
              project={project}
              toggleSummary={toggleSummary}
              reveal={reveal}
              framing={framing}
              sinceOnly={sinceOnly}
              setSinceOnly={setSinceOnly}
              context={context}
              setContext={setContext}
              typeReferences={typeReferences}
              setTypeReferences={setTypeReferences}
              findings={findings}
              onPick={setSelected}
              under={inspector.shown && inspector.floats ? inspector : null}
            />
          </ReactFlowProvider>
        )}
        {checked && page === 'check' && (
          <Inspector state={inspector} label="Symbiote checked" {...WIDTHS}>
            <CheckFacts
              result={checked}
              files={files}
              onOpen={showLine}
              onNewTests={() => check.show('new')}
            />
          </Inspector>
        )}
        {ready && page === 'files' && (
          <Inspector state={inspector} label="This change" className="review-facts" {...WIDTHS}>
            {facts}
          </Inspector>
        )}
        {ready && page === 'graph' && (
          <Inspector
            state={inspector}
            label={selected ? 'Symbol detail' : 'This change'}
            className={selected ? 'panel' : 'review-facts'}
            {...WIDTHS}
          >
            {selected ? (
              <DetailPanel
                key={selected}
                graph={ready.graph}
                id={selected}
                {...(changes.some((f) => f.project) && ready.graph.projects
                  ? { projects: ready.graph.projects }
                  : {})}
                sources={ready.sources}
                canOpen={ready.open}
                opener={opener}
                reviewed={reviewed.has(selected)}
                stale={stale.has(selected)}
                onToggleReviewed={() => toggleReviewed(selected)}
                onSelect={trail.followLink}
                {...(trail.previous !== null
                  ? { back: { to: trail.previous, go: trail.back } }
                  : {})}
                // Its lines on Files (V104, decision 978): where its file's diff is served.
                {...(pickedLines && served ? { onShowLines: () => follow('files') } : {})}
                // Focus draws every neighbour, but unchanged ones while Context is off.
                canvas={shownOnCanvas && { shown: shownOnCanvas, focusShows: !focus && context }}
                comments={
                  forge
                    ? {
                        drafts: draft.drafts.filter((d) => d.symbol === selected),
                        onAdd: (anchor, body) => addDraft(selected, anchor, body),
                        onRemove: removeDraft,
                      }
                    : undefined
                }
              />
            ) : (
              facts
            )}
          </Inspector>
        )}
      </main>
    </div>
  );
  return inView ? (
    <DiffShell repo={inView.repo}>{content}</DiffShell>
  ) : (
    <AloneFrame>
      <div className="shell-main">{content}</div>
    </AloneFrame>
  );
}
