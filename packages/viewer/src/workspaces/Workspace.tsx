import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { TerminalAvailability } from '@symbiote/core';
import { useImagePicker, type OpenedTerminal } from './AgentTerminal.js';
import { reviewMarks, type ReviewMark } from '../history/branchReviews.js';
import { useNucleusName } from '../shell/names.js';
import { AgentCapsule } from './AgentCapsule.js';
import type { Mode } from './activity/ActivityTimeline.js';
import { BriefTab } from './BriefTab.js';
import { HiveRunTab } from './HiveRunTab.js';
import { useHiveDetail } from './useHiveDetail.js';
import { useShells } from './useShells.js';
import { useRespond } from './useRespond.js';
import { useWorkspaceActions } from './useWorkspaceActions.js';
import { WorkspaceHead } from './WorkspaceHead.js';
import { WorkspaceInspector } from './WorkspaceInspector.js';
import { workspaceMenu } from './workspace-menu.js';
import { TermPanes } from './TermPanes.js';
import { fromLive, tabHref, viewOfSearch } from './tab-address.js';
import { useChanges } from './ChangesPanel.js';
import { useFocus } from './useFocus.js';
import { agentTabName, hiveSteps, normalSteps, planAnswered } from './workspace-steps.js';
import { ReplyForm } from './ReplyForm.js';
import { TerminalTabs, type AgentView, type View } from './WorkspaceTabs.js';
import { useRemoving, workspaceKey } from './removing.js';
import { ThreadTab, useThread } from './ThreadTab.js';
import { respondTo, takeApproval } from './respond.js';
import { ConfirmDialog } from '../ui/ConfirmDialog.js';
import { useInspector } from '../ui/Inspector.js';
import { Nothing, Reading } from '../ui/Nothing.js';
import { PageHead } from '../ui/PageHead.js';
import { asksBeforeOpening, opensTerminal, talkCommand, workspaceName } from './workspaces.js';
import { allRows, workspaceGroups, type WorkspaceRow } from './workspace-groups.js';
import { mergedForCard } from './workspace-next.js';
import { startedWith } from './run-choices.js';
import { replyMode, verdictToSend } from './thread-items.js';
import { GIT_PAGE, hrefOf } from '../shell/pages.js';
import { useShell, type Notice } from '../shell/shell-context.js';
import { shellName, shellOfUrl, shownTab } from './shells.js';
import { readWorkspacesAgain, useWorkspaces } from './useWorkspaces.js';
import { mergeOf } from './workspace-words.js';

/** `?send=verdict`: from the Review tab, the box filled with the review's verdict (V18c). */
const sendOfUrl = (): string | null => new URLSearchParams(window.location.search).get('send');

/** The tab the address picks (`tab-address.ts`; `&run`, and `&review` before V92). */
const viewOfUrl = (): View | null => viewOfSearch(window.location.search);

/** Whether the person pressed a key or the pointer while `waiting`: what opens then leaves the focus. */
function usePressedWhile(waiting: boolean): boolean {
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const onPerson = () => setPressed(true);
    window.addEventListener('pointerdown', onPerson, true);
    window.addEventListener('keydown', onPerson, true);
    return () => {
      window.removeEventListener('pointerdown', onPerson, true);
      window.removeEventListener('keydown', onPerson, true);
    };
  }, [waiting]);
  return pressed;
}

/**
 * A workspace in the shell's main area (V29a; the Workspaces page's panel before it): its state
 * and actions, then its terminal, its thread or its brief. The address names it (`/?branch=`).
 */
export function WorkspaceView({ branch }: { branch: string }) {
  const shell = useShell();
  const { list, reviews } = useWorkspaces();
  // The Review tab's "Send to the agent" opens the workspace with `&send=verdict`, once.
  const [send] = useState(sendOfUrl);
  const groups = useMemo(() => workspaceGroups(list?.workspaces ?? [], reviews), [list, reviews]);
  const nucleusName = useNucleusName();
  const marks = useMemo(() => reviewMarks(reviews, nucleusName).marks, [reviews, nucleusName]);
  const row = allRows(groups).find((r) => r.workspace.branch === branch);
  const notify = useCallback((notice: Notice | null) => shell?.notify(notice), [shell]);
  const onGone = useCallback(() => shell?.navigate({ page: 'overview' }), [shell]);
  const pressed = usePressedWhile(!list);
  if (!list) {
    return (
      <Alone branch={branch}>
        <Reading>Listing the workspaces…</Reading>
      </Alone>
    );
  }
  if (!row) return <NotListed branch={branch} />;
  return (
    <WorkspacePanel
      key={branch}
      row={row}
      mark={marks.get(branch)}
      waiting={groups.waiting.map((r) => r.workspace.branch).filter((b) => b !== branch)}
      version={list}
      terminal={list.terminal}
      fillVerdict={send === 'verdict'}
      pressed={pressed}
      onNotice={notify}
      onGone={onGone}
    />
  );
}

/** Its page while there is no workspace to show: its toolbar with its branch's name, one pane. */
function Alone({ branch, children }: { branch: string; children: ReactNode }) {
  return (
    <section className="page workspace" aria-label={`Workspace ${branch}`}>
      <PageHead className="workspace-top" title={branch} />
      <div className="panes">
        <div className="pane">{children}</div>
      </div>
    </section>
  );
}

/**
 * A workspace the list does not have: one cleaned up moves to History (V77), its address replaced;
 * else it was started elsewhere, or its record is gone.
 */
function NotListed({ branch }: { branch: string }) {
  const shell = useShell();
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    let gone = false;
    fetch(`/api/workspaces/history?branch=${encodeURIComponent(branch)}`).then(
      (response) => {
        if (gone) return;
        if (response.ok) shell?.navigate({ page: 'workspace-history', branch }, { replace: true });
        else setAsked(true);
      },
      () => !gone && setAsked(true),
    );
    return () => {
      gone = true;
    };
  }, [branch, shell]);
  return (
    <Alone branch={branch}>
      {asked ? (
        <Nothing
          title={`No workspace ${branch}`}
          action={
            <a
              className="button secondary"
              href={`${GIT_PAGE}?branch=${encodeURIComponent(branch)}`}
            >
              Look for Its Branch in Git
            </a>
          }
        >
          <p>
            It was started elsewhere, or its record is gone. The sidebar lists the workspaces there
            are, History the finished ones.
          </p>
        </Nothing>
      ) : (
        <Reading>Looking for it…</Reading>
      )}
    </Alone>
  );
}

/** `&split=<n>`: Split on, with shell `n` beside the agent (V89, decision 831). */
const splitOfUrl = (): number | null => {
  const value = new URLSearchParams(window.location.search).get('split');
  return value !== null && /^[1-9]\d*$/.test(value) ? Number(value) : null;
};

/** What Approve Plan sends (V89, decision 833): the plan's OK, as the proof words it. */
export const PLAN_OK = 'Your plan is approved. Build it as planned, and commit in small steps.';

/**
 * The picked workspace (V18c; in the shell's main area since V29a; a Mac window's since V119): its
 * toolbar, then its agent's terminal, its shells, its thread or its brief, and its inspector.
 * Nothing is sent without the person (decision 82); sending to an agent that works, or waits on a
 * prompt, ends its turn, so that is asked first.
 */
function WorkspacePanel({
  row,
  mark,
  waiting,
  version,
  terminal,
  fillVerdict,
  pressed,
  onNotice,
  onGone,
}: {
  row: WorkspaceRow;
  mark: ReviewMark | undefined;
  /** The other workspaces whose agent waits for the person (V48), in the sidebar's order. */
  waiting: string[];
  /** The list as last read: the thread is read again with it. */
  version: unknown;
  /** Whether its agent's session can be shown in a terminal (V21). */
  terminal: TerminalAvailability | undefined;
  /** Fill the box with the review's verdict once it is read (`?send=verdict`). */
  fillVerdict: boolean;
  /** A key or the pointer was pressed while the page was read: the terminal leaves the focus. */
  pressed: boolean;
  onNotice: (notice: Notice | null) => void;
  /** It was cleaned up: the main area shows something else. */
  onGone: () => void;
}) {
  const shell = useShell();
  const nucleusName = useNucleusName();
  const { merges } = useWorkspaces();
  // The first terminal the page opens by itself; one the person opens takes the keys.
  const [leavesKeys, setLeavesKeys] = useState(pressed);
  const { workspace } = row;
  const { branch, agent } = workspace;
  const [threadRead, reloadThread] = useThread(branch, version);
  const thread = typeof threadRead === 'string' ? null : threadRead;
  const say = useCallback(
    (words: string, error = false) => onNotice({ text: words, ...(error ? { error } : {}) }),
    [onNotice],
  );
  const cleaning = useRemoving(workspaceKey(branch));
  const [text, setText] = useState('');
  const [confirming, setConfirming] = useState<'send' | 'clean' | null>(null);
  const mode = replyMode(agent);
  const verdict = verdictToSend(thread);
  // V21: the agent's own session in a terminal, where one can run: the page opens on it, and the
  // thread is its history, read only (one way to answer the agent: the box stops its session).
  // Claude Code's, and Codex's on its app server (V27b): through Symbiote's runner, Codex's turns
  // in a terminal would not reach its thread (decision 133).
  const terminals = opensTerminal(agent, terminal);
  // Hive drives it (HV4): its steps, its writer, its run.
  const hiveDrives = workspace.hive !== undefined && !workspace.hive.off;
  // V45: shells in its worktree, in tabs after the agent's, whatever its agent; kept by the server
  // until closed. Read when the page opens, with every change of the list (V89), and when a shown
  // shell's output stops (V94b): their tabs say what runs in them.
  const shellsCan = terminal?.available === true && workspace.worktree.exists;
  const { shells, setShellsQuiet, closing, setClosing, openShell, forgetShell, closeShell } =
    useShells({ branch, shellsCan, version, say });
  const [shellShown, setShellShown] = useState(() => shellOfUrl(window.location.search));
  const [chosen, setChosen] = useState(viewOfUrl);
  // V89: Split (the agent and a shell, by its number) and Focus (the page alone).
  const [split, setSplit] = useState(splitOfUrl);
  const [focus, toggleFocus] = useFocus();
  const splitCan = terminals && shellsCan;
  const fallback: AgentView = terminals ? 'terminal' : 'thread';
  const { shellNumber, splitNumber, view, shownShell } = shownTab({
    chosen,
    shells,
    shellShown,
    split,
    terminals,
    shellsCan,
    hive: workspace.hive !== undefined,
  });
  const showTerminal = terminals && view === 'terminal';
  // Side by side, which one the keys go to; and the terminal last shown, which Terminal returns to.
  const [keysIn, setKeysIn] = useState<'agent' | 'shell'>('agent');
  const lastShell = useRef<number | null>(null);
  if (view === 'terminal') lastShell.current = null;
  else if (view === 'shell') lastShell.current = shellNumber;
  const [opened, setOpened] = useState<OpenedTerminal | null>(null);
  const [ended, setEnded] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Attaching to a stopped session continues it (with no turn): asked when a terminal is to
  // open, not once it is open (a stop from the menu leaves its last lines in view).
  const [asking, setAsking] = useState(() => asksBeforeOpening(agent));
  const inspector = useInspector('symbiote.viewer.changes', 'changes', { off: focus });
  const [picks, setPicks] = useState(0);
  const changes = useChanges(branch, version, picks);
  // Hive's record (HV3), read once a list read (V89): the inspector's spend and the Run tab.
  const hive = useHiveDetail(branch, version, workspace.hive !== undefined);
  // The thread as messages, or every event as recorded (V73): the ⋯ menu's.
  const [threadShows, setThreadShows] = useState<Mode>('timeline');

  /**
   * The address for the tabs shown: `&split=<n>`, `&shell=<n>`, `&<view>`, or the terminal; opened
   * from Live, `&from=live` kept (V112d).
   */
  const address = (next: string | null) => {
    window.history.replaceState(null, '', tabHref(branch, next, window.location.search));
  };
  // Opened from Live's card (V112d, decision 1177): its toolbar has the way back.
  const [fromLiveHere] = useState(() => fromLive(window.location.search));
  const show = (next: AgentView) => {
    setChosen(next);
    setEnded(null);
    setAsking(asksBeforeOpening(agent));
    // The agent's tab keeps Split; any other view leaves it.
    if (next !== 'terminal') setSplit(null);
    address(next === 'terminal' ? (splitNumber !== null ? `split=${splitNumber}` : null) : next);
  };
  const { respond, message } = useRespond({ branch, terminals, view, show, opened });
  const showShell = (number: number) => {
    // In Split a shell's tab swaps the right half.
    if (splitNumber !== null) {
      setSplit(number);
      address(`split=${number}`);
      return;
    }
    setChosen('shell');
    setShellShown(number);
    address(`shell=${number}`);
  };
  /** The toolbar's views: Terminal goes back to the terminal it showed last. */
  const pick = (next: AgentView) => {
    if (next !== 'terminal') return show(next);
    const known = shells?.some((shell) => shell.number === lastShell.current);
    const number = known ? lastShell.current : terminals ? null : (shells?.[0]?.number ?? null);
    if (number === null) show('terminal');
    else showShell(number);
  };
  /** Split on, with the shell last shown, else the first, else a new one; or off. */
  const toggleSplit = () => {
    if (splitNumber !== null) {
      setSplit(null);
      address(null);
      return;
    }
    const on = (number: number) => {
      setChosen('terminal');
      setEnded(null);
      setSplit(number);
      address(`split=${number}`);
    };
    const known = shells?.find((shell) => shell.number === shellNumber) ?? shells?.[0];
    if (known) on(known.number);
    else void openShell(on);
  };
  // The picked tab in sight when the strip scrolls (many shells, a narrow window): when it is
  // picked, and when the strip narrows.
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = strip.current;
    if (!element) return;
    const reveal = () =>
      element
        .querySelector('[role="tab"][aria-selected="true"]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(element);
    return () => observer.disconnect();
  }, [view, shellNumber, shells?.length]);
  // What is drawn for a shell that went is its neighbour's tab: the address says so too.
  useEffect(() => {
    if (split !== null && shells !== null && splitNumber !== split) {
      setSplit(splitNumber);
      address(splitNumber === null ? null : `split=${splitNumber}`);
      return;
    }
    if (chosen !== 'shell' || shells === null || shellNumber === shellShown) return;
    if (shellNumber === null) show(fallback);
    else showShell(shellNumber);
  });
  const live = agent.state === 'working' || agent.state === 'needs-you';
  const startable =
    workspace.worktree.exists &&
    agent.kind !== undefined &&
    ['not-started', 'failed', 'stopped', 'not-running'].includes(agent.state);
  // Hive lands its own (HV4, decision 774): no Merge and no Review while it drives it.
  const reviewable = !hiveDrives && workspace.ahead > 0 && workspace.tip !== null;
  // A plan that waits (decision 833): Approve Plan and Send under it, while its turn ended.
  const planWaits = agent.state === 'plan-ready' && !agent.interrupted;

  const actions = useWorkspaceActions({
    branch,
    terminals,
    opened,
    showTerminal,
    fillVerdict,
    verdict,
    text,
    setText,
    say,
    cleaning,
    reloadThread,
    planWaits,
    view,
    show,
    mode,
    setConfirming,
    onNotice,
    onGone,
  });
  const { busy, send } = actions;
  // Approve Plan pressed on the Overview (decision 1268): pressed here, as the page opens.
  useEffect(() => {
    if (takeApproval(branch) && planWaits) send(false, PLAN_OK);
  }, []);
  const images = useImagePicker(showTerminal ? opened : null);

  const views: AgentView[] = [
    // A workspace Hive drives (HV3): its run, its rounds and its landing (V92: Run), first.
    ...(workspace.hive ? (['run'] as const) : []),
    ...(terminals || (shells?.length ?? 0) > 0 ? (['terminal'] as const) : []),
    'thread',
    'brief',
  ];
  const entries = thread?.entries ?? [];
  const { merge } = mergeOf(merges?.merges ?? [], branch);
  const approval = mark?.tone === 'approved' ? mark.title : undefined;
  const steps =
    hiveDrives && workspace.hive
      ? hiveSteps(workspace.hive)
      : normalSteps({
          workspace,
          next: row.next,
          planAnswered: planAnswered(entries),
          ...(merge ? { merge } : {}),
        });
  const landed =
    workspace.hive?.landing?.outcome === 'landed' ? workspace.hive.landing.ended : undefined;
  const { name: agentName, what: agentKind } = agentTabName(agent, hiveDrives);
  const terminalView = showTerminal || view === 'shell';
  const talk = terminals ? null : talkCommand(agent, workspace.worktree.path);
  const talkWhy =
    agent.kind === 'codex' && !agent.remote
      ? 'Its turns there are not recorded in this thread'
      : terminal && !terminal.available
        ? `No terminal here: ${terminal.reason}`
        : undefined;
  const exportFrom = `/api/workspaces/activity/export?branch=${encodeURIComponent(branch)}`;
  const answers = view === 'thread' && (!terminals || planWaits);

  const menu = workspaceMenu(
    {
      busy,
      shells: shellsCan ? (shells?.length ?? 0) : null,
      split: splitCan ? splitNumber !== null : null,
      terminal: showTerminal && opened !== null,
      focus,
      worktree: workspace.worktree.exists,
      raw: threadShows === 'raw',
      exportFrom,
      talk: talk ? { command: talk, why: [talk, talkWhy].filter(Boolean).join('\n') } : null,
      live,
      startable,
      reviewable,
      merged: mergedForCard(workspace),
    },
    {
      newTerminal: () => void openShell(showShell),
      split: toggleSplit,
      insertImage: images.pick,
      focus: toggleFocus,
      openInCode: actions.openInCode,
      raw: () => {
        setThreadShows((now) => (now === 'raw' ? 'timeline' : 'raw'));
        if (view !== 'thread') show('thread');
      },
      copyThread: () => actions.copyThread(`${exportFrom}&format=markdown`),
      talk: () => talk && actions.copyTalk(talk),
      copyPrompt: actions.copyPrompt,
      review: actions.review,
      start: actions.start,
      stop: actions.stop,
      cleanUp: () => setConfirming('clean'),
    },
  );

  return (
    <section
      className={terminalView ? 'page workspace' : 'page workspace under'}
      aria-label={`Workspace ${branch}`}
    >
      <WorkspaceHead
        row={row}
        approved={approval !== undefined}
        back={fromLiveHere ? { label: 'Back to Live', href: hrefOf({ page: 'live' }) } : undefined}
        activity={
          <AgentCapsule
            row={row}
            entries={entries}
            merge={merge}
            merges={merges?.merges ?? []}
            stopping={actions.stopping}
            terminalShown={terminalView}
            waiting={waiting}
            {...(terminals ? { onTerminal: respond } : {})}
            onThread={() => show('thread')}
            onMerge={() => shell?.navigate({ page: 'merge', branch })}
            onNext={(next) => respondTo(next, (route) => shell?.navigate(route))}
            {...(verdict && opened && showTerminal
              ? { onVerdict: () => void actions.typeVerdict(opened, verdict.text) }
              : {})}
          />
        }
        views={views}
        view={view}
        onShow={pick}
        split={splitCan ? splitNumber !== null : null}
        onSplit={toggleSplit}
        menu={menu}
        inspector={focus ? null : inspector}
        busy={busy}
        cleaning={cleaning}
        startable={startable}
        reviewable={reviewable}
        hiveLands={hiveDrives}
        onStart={actions.start}
        onReview={actions.review}
        onOpenInCode={actions.openInCode}
        onCleanUp={() => actions.clean(false)}
      />
      <div className="panes">
        <div className={terminalView ? 'pane workspace-main on-terminal' : 'pane workspace-main'}>
          {terminalView && shells && shells.length > 0 && (
            <TerminalTabs
              stripRef={strip}
              agent={
                terminals
                  ? {
                      name: agentName,
                      hint: agentKind ? `${agentKind}, driven by Hive` : 'Its agent’s terminal',
                    }
                  : null
              }
              shells={shells}
              shown={{ agent: showTerminal, shell: shownShell?.number ?? null }}
              focused={keysIn}
              onShowAgent={() => show('terminal')}
              onShowShell={showShell}
              onCloseShell={(shell) => void closeShell(shell)}
              onOpenShell={() => void openShell(showShell)}
            />
          )}
          <TermPanes
            branch={branch}
            agent={showTerminal}
            shell={shownShell}
            asking={asking}
            onOpen={() => setAsking(false)}
            ended={ended}
            onAgain={() => {
              setEnded(null);
              // A stop ends the terminal before the list says so: the state is read anew.
              void readWorkspacesAgain().then(({ list }) => {
                const now = list?.workspaces.find((other) => other.branch === branch)?.agent.state;
                setAsking(asksBeforeOpening({ ...agent, state: now ?? agent.state }));
                setAttempt((n) => n + 1);
              });
            }}
            attempt={attempt}
            leavesKeys={leavesKeys}
            onOpened={(terminal) => {
              setOpened(terminal);
              setLeavesKeys(false);
            }}
            onEnded={setEnded}
            onShellEnded={forgetShell}
            onQuiet={() => setShellsQuiet((n) => n + 1)}
            onFocused={setKeysIn}
          />
          {view === 'run' && (
            <HiveRunTab
              workspace={workspace}
              detail={hive.detail}
              error={hive.error}
              commits={changes && typeof changes !== 'string' ? changes.commits.listed : NO_COMMITS}
              onMessage={message}
            />
          )}
          {view === 'brief' && (
            <BriefTab
              text={workspace.brief}
              started={startedWith(workspace.agent, workspace.via, nucleusName)}
              documents={workspace.documents}
            />
          )}
          {view === 'thread' && (
            <ThreadTab
              workspace={workspace}
              thread={threadRead}
              onAgain={reloadThread}
              version={version}
              plan={planWaits}
              hive={hive.detail}
              shows={threadShows}
            />
          )}
          {view === 'thread' && !answers && (
            <p className="reply reply-elsewhere">
              It answers in its terminal.
              <button type="button" className="button secondary" onClick={() => show('terminal')}>
                Open Its Terminal
              </button>
            </p>
          )}
          <ReplyForm
            hidden={!answers}
            who={agentKind ?? agentName}
            text={text}
            mode={mode}
            verdict={verdict}
            confirming={confirming === 'send'}
            busy={busy}
            waitingFor={agent.waitingFor}
            plan={planWaits}
            inTerminal={terminals}
            onText={setText}
            onSend={(stop) => send(stop)}
            onApprove={() => send(false, PLAN_OK)}
            onCancel={() => setConfirming(null)}
          />
          {images.field}
        </div>
        {!focus && (
          <WorkspaceInspector
            state={inspector}
            row={row}
            steps={steps}
            detail={workspace.hive ? hive.detail : null}
            landed={landed}
            entries={entries}
            changes={changes}
            planWaits={planWaits}
            approval={approval}
            shells={shells ?? []}
            nucleus={nucleusName}
            onPicked={() => setPicks((n) => n + 1)}
            onSaid={say}
          />
        )}
      </div>
      {closing && (
        <ConfirmDialog
          question={`Close ${shellName(closing.shell.number)}?`}
          detail={closing.ends}
          leave="Close"
          stay="Cancel"
          onLeave={() => void closeShell(closing.shell, true)}
          onStay={() => setClosing(null)}
        />
      )}
      {confirming === 'clean' && (
        <ConfirmDialog
          question={`Clean up “${workspaceName(workspace)}”?`}
          detail={`It is not merged. Its worktree is removed; its branch, ${branch}, stays.`}
          leave="Clean Up"
          stay="Cancel"
          onLeave={() => actions.clean(true)}
          onStay={() => setConfirming(null)}
        />
      )}
    </section>
  );
}

const NO_COMMITS: never[] = [];
