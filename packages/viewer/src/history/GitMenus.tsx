// Git's menus and the dialogs they open (V11, V14, V66d; decisions 636–645): a row's (check out, a
// workspace, a branch or a tag there, a commit's writes), a branch's or a tag's in the pane, a
// stash's; the checkout's confirmation, a branch or tag dialog, the question before a git write.
import { useCallback, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type {
  Commit,
  HistoryPage,
  HistoryRefs,
  RefList,
  RepoStatus,
  StashEntry,
} from '@symbiote/core';
import { fetchJson, postCheckout, startReview } from './api.js';
import {
  branchChoice,
  checkedOut,
  checkoutChoices,
  tagChoice,
  type CheckoutChoice,
} from './checkout.js';
import { hideBranch, unstash } from './git-api.js';
import { AskDialog, type After, type Ask } from './AskDialog.js';
import { gitAsks } from './git-asks.js';
import { stashWords, stoppedNotice } from './actions.js';
import { RefDialog, type RefAction } from './RefDialog.js';
import type { PanelEntry } from './branches.js';
import { CheckoutDialog } from './CheckoutDialog.js';
import { RowMenu, type RowMenuItem } from './RowMenu.js';
import { workspaceHref } from '../workspaces/workspaces.js';
import type { useWorkspaces } from '../workspaces/useWorkspaces.js';
import type { Notice, useShell } from '../shell/shell-context.js';

type BranchEntry = Extract<PanelEntry, { kind: 'branch' }>;
type Tag = RefList['tags'][number];

/**
 * The menus' and dialogs' state and what they do. `details`, `cursor` and `first` are the listing's;
 * a write done lists afresh (`onRelist`), in place (`relistRef`) or reads the changes again.
 */
export function useGitMenus({
  details,
  cursor,
  setCursor,
  setError,
  first,
  refs,
  shell,
  openWorkspace,
  workspaces,
  goToBranch,
  goToTag,
  onRelist,
  readChanges,
  relistRef,
}: {
  /** The rows' commits read so far, by row. */
  details: RefObject<Map<number, Commit>>;
  cursor: number;
  setCursor: Dispatch<SetStateAction<number>>;
  setError: Dispatch<SetStateAction<string | null>>;
  first: HistoryPage | null;
  refs: HistoryRefs | null;
  shell: ReturnType<typeof useShell>;
  openWorkspace: (sha?: string) => unknown;
  workspaces: ReturnType<typeof useWorkspaces>['list'];
  goToBranch: (branch: { name: string; row: number | null }) => void;
  /** To a tag's commit; a ref, as the page finds a commit's row with what comes after the menus. */
  goToTag: RefObject<(tag: Tag) => void>;
  onRelist: (notice: Notice | null, branch?: string) => void;
  readChanges: () => void;
  relistRef: RefObject<() => Promise<void>>;
}) {
  // A row's menu (check out, a branch or a tag there), then a checkout's confirmation (V11).
  const [menu, setMenu] = useState<{
    at: { x: number; y: number };
    /** The row's commit. */
    sha: string;
    /** The submenu shown at first: `c`'s (V14). */
    open?: 'checkout';
    checkout: CheckoutChoice[];
    status: RepoStatus;
  } | null>(null);
  const [confirm, setConfirm] = useState<{ choice: CheckoutChoice; status: RepoStatus } | null>(
    null,
  );
  const [checkingOut, setCheckingOut] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  // A branch or tag dialog (V66d), and a branch's or a tag's menu in the pane.
  const [refAction, setRefAction] = useState<RefAction | null>(null);
  const [branchMenu, setBranchMenu] = useState<{
    at: { x: number; y: number };
    entry: BranchEntry;
  } | null>(null);
  const [tagMenu, setTagMenu] = useState<{ at: { x: number; y: number }; tag: Tag } | null>(null);
  const [stashMenu, setStashMenu] = useState<{
    at: { x: number; y: number };
    stash: StashEntry;
  } | null>(null);
  // Each opens at a point of the window. The same functions from render to render: the branches' pane
  // is drawn again only when it changed, not on every step of a scroll (V119).
  const openBranchMenu = useCallback(
    (entry: BranchEntry, x: number, y: number) => setBranchMenu({ at: { x, y }, entry }),
    [],
  );
  const openTagMenu = useCallback(
    (tag: Tag, x: number, y: number) => setTagMenu({ at: { x, y }, tag }),
    [],
  );
  const openStashMenu = useCallback(
    (stash: StashEntry, x: number, y: number) => setStashMenu({ at: { x, y }, stash }),
    [],
  );
  // A git write asked first (decisions 636–645).
  const [question, setQuestion] = useState<Ask | null>(null);

  /** Opens row `row`'s menu at a point of the window, the submenu `open` shown. */
  const openMenu = useCallback((row: number, x: number, y: number, open?: 'checkout') => {
    const commit = details.current.get(row);
    if (!commit) return;
    setCursor(row);
    Promise.all([fetchJson<RefList>('api/refs'), fetchJson<RepoStatus>('api/status')])
      .then(([refs, status]) => {
        setMenu({
          at: { x, y },
          sha: commit.sha,
          ...(open ? { open } : {}),
          checkout: checkoutChoices(commit, refs, status),
          status,
        });
      })
      .catch((e: unknown) => setError(`Could not read the branches: ${(e as Error).message}`));
  }, []);
  const closeMenu = useCallback(() => setMenu(null), []);

  /** The workspace whose branch's tip is this commit (V18b), if any. */
  const workspaceOn = (sha: string) =>
    (workspaces?.workspaces ?? [])
      .filter((f) => f.tip === sha)
      .slice(0, 1)
      .map((f) => f.branch);

  /** "Check Out ▸" (V14) and "Start a Workspace Here" (V18), then a branch or a tag there. */
  const menuItems = ({ sha, checkout, status }: NonNullable<typeof menu>): RowMenuItem[] => [
    {
      label: 'Check Out',
      choices: checkout,
      onChoose: (index) => {
        const choice = checkout[index];
        setMenu(null);
        if (!choice || choice.disabled) return;
        setRefused(null);
        setConfirm({ choice, status });
      },
    },
    ...workspaceOn(sha).map((branch) => ({
      label: 'Open Its Workspace',
      onSelect: () =>
        shell
          ? shell.navigate({ page: 'workspace', branch })
          : window.location.assign(workspaceHref(branch)),
    })),
    {
      label: 'Start a Workspace Here',
      onSelect: () => {
        setMenu(null);
        openWorkspace(sha);
      },
    },
    null,
    {
      label: 'New Branch Here…',
      onSelect: () => {
        setMenu(null);
        setRefAction({ kind: 'new-branch', at: sha });
      },
    },
    {
      label: 'New Tag Here…',
      onSelect: () => {
        setMenu(null);
        setRefAction({ kind: 'new-tag', at: sha });
      },
    },
    null,
    ...commitItems(sha),
    null,
    ...(details.current.get(cursor)?.sha === sha ? (details.current.get(cursor)?.refs ?? []) : [])
      .filter((ref) => ref.kind === 'tag')
      .map((ref) => ({
        label: `Delete the Tag ${ref.name}…`,
        danger: true,
        onSelect: () => {
          setMenu(null);
          setRefAction({ kind: 'delete-tag', name: ref.name });
        },
      })),
  ];

  /**
   * A commit's writes onto the branch checked out (decisions 637, 638, 640): cherry-pick, revert,
   * reset; its branches merged in or rebased onto.
   */
  const commitItems = (sha: string): RowMenuItem[] => {
    const ask = (question: Ask) => () => {
      setMenu(null);
      setQuestion(question);
    };
    const commit = details.current.get(cursor);
    const branches = (commit?.sha === sha ? commit.refs : []).flatMap((ref) =>
      (ref.kind === 'branch' || ref.kind === 'remote') && ref.name !== first?.branch
        ? [{ kind: ref.kind, name: ref.name }]
        : [],
    );
    const detached = first?.branch ? {} : { disabled: 'HEAD is detached: check out a branch' };
    const choices = (verb: string) =>
      branches.map((ref) => ({
        label: `${verb} ${ref.name}`,
        ref,
        note: ref.kind === 'remote' ? 'remote branch' : 'branch',
        ...detached,
      }));
    const choose = (make: (name: string) => Ask) => (index: number) => {
      const ref = branches[index];
      setMenu(null);
      if (ref && first?.branch) setQuestion(make(ref.name));
    };
    return [
      { label: `Cherry-Pick onto ${onto}…`, onSelect: ask(askCherryPick(sha)) },
      { label: 'Revert…', onSelect: ask(askRevert(sha)) },
      { label: `Reset ${onto} to Here…`, onSelect: ask(askReset(sha)) },
      ...(branches.length === 0
        ? []
        : [
            { label: `Merge into ${onto}`, choices: choices('Merge'), onChoose: choose(askMerge) },
            {
              label: `Rebase ${onto} onto`,
              choices: choices('Onto'),
              onChoose: choose(askRebase),
            },
          ]),
    ];
  };

  /**
   * A branch's menu in the pane (V66d): check out, go to its tip, review, rename; merged in or
   * rebased onto (decision 638); hidden (645); last what deletes it, here or on its remote (644).
   */
  const branchMenuItems = (entry: BranchEntry): RowMenuItem[] => {
    const local = refs?.branches.some((b) => b.name === entry.name) ?? false;
    const remote = local ? undefined : refs?.remotes.find((r) => r.name === entry.name);
    const current = first?.branch;
    const close = (then: () => void) => () => {
      setBranchMenu(null);
      then();
    };
    return [
      { label: 'Check Out…', onSelect: close(() => checkoutBranch(entry)) },
      entry.row === null
        ? null
        : { label: 'Go to Its Tip', onSelect: close(() => goToBranch(entry)) },
      ...(local
        ? [
            {
              label: 'Review',
              onSelect: close(() => {
                startReview(entry.name)
                  .then((url) => window.location.assign(url))
                  .catch((e: unknown) =>
                    setError(`Could not review ${entry.name}: ${(e as Error).message}`),
                  );
              }),
            },
            null,
            {
              label: 'Rename…',
              onSelect: close(() => setRefAction({ kind: 'rename-branch', name: entry.name })),
            },
          ]
        : [null]),
      ...(current && entry.name !== current
        ? [
            {
              label: `Merge into ${current}…`,
              onSelect: close(() => setQuestion(askMerge(entry.name))),
            },
            {
              label: `Rebase ${current} onto It…`,
              onSelect: close(() => setQuestion(askRebase(entry.name))),
            },
          ]
        : []),
      null,
      local && entry.name === current
        ? null
        : {
            label: entry.hidden ? 'Show in the Graph' : 'Hide from the Graph',
            onSelect: close(() =>
              toggleHidden(
                `refs/${local ? 'heads' : 'remotes'}/${entry.name}`,
                entry.name,
                !entry.hidden,
              ),
            ),
          },
      null,
      local
        ? {
            label: 'Delete…',
            danger: true,
            onSelect: close(() => setRefAction({ kind: 'delete-branch', name: entry.name })),
          }
        : null,
      remote
        ? {
            label: `Delete from ${remote.remote}…`,
            danger: true,
            onSelect: close(() => setQuestion(askDeleteRemote(entry.name, remote.remote))),
          }
        : null,
    ];
  };

  /** A tag's menu in the pane (V119): what its commit's row offers of it. */
  const tagMenuItems = (tag: Tag): RowMenuItem[] => {
    const close = (then: () => void) => () => {
      setTagMenu(null);
      then();
    };
    return [
      { label: 'Check Out…', onSelect: close(() => checkoutTag(tag)) },
      { label: 'Go to Its Commit', onSelect: close(() => goToTag.current(tag)) },
      null,
      { label: 'Start a Workspace Here', onSelect: close(() => openWorkspace(tag.sha)) },
      {
        label: 'New Branch Here…',
        onSelect: close(() => setRefAction({ kind: 'new-branch', at: tag.sha })),
      },
      null,
      {
        label: 'Delete…',
        danger: true,
        onSelect: close(() => setRefAction({ kind: 'delete-tag', name: tag.name })),
      },
    ];
  };

  /** A ref checked out from the pane: the row menu's confirmation (V11), its rules (V66d). */
  const checkOut = useCallback(
    (kind: 'branch' | 'tag', name: string, choose: typeof branchChoice) => {
      Promise.all([fetchJson<RefList>('api/refs'), fetchJson<RepoStatus>('api/status')])
        .then(([listed, status]) => {
          const choice = choose(name, listed, status);
          if (!choice) return setError(`No ${kind} ${name} to check out`);
          if (choice.disabled) return shell?.notify({ text: `${name}: ${choice.disabled}` });
          setRefused(null);
          setConfirm({ choice, status });
        })
        .catch((e: unknown) => setError(`Could not read the branches: ${(e as Error).message}`));
    },
    [shell],
  );
  const checkoutBranch = useCallback(
    ({ name }: { name: string }) => checkOut('branch', name, branchChoice),
    [checkOut],
  );
  const checkoutTag = useCallback(
    ({ name }: { name: string }) => checkOut('tag', name, tagChoice),
    [checkOut],
  );

  const runCheckout = useCallback(
    async ({ target }: CheckoutChoice) => {
      setCheckingOut(true);
      setRefused(null);
      try {
        const result = await postCheckout(target);
        const remote = target.kind === 'remote' ? target.name : undefined;
        onRelist({
          text: checkedOut(result, remote),
          ...(result.warning ? { warning: result.warning } : {}),
        });
      } catch (e) {
        setRefused((e as Error).message);
        setCheckingOut(false);
      }
    },
    [onRelist],
  );

  /**
   * A git write done (decisions 636–645): a notification says how it ended, then the page lists
   * afresh (HEAD moved), in place, or reads the uncommitted changes again.
   */
  const answered = useCallback(
    (notice: Notice, after: After) => {
      setQuestion(null);
      if (after === 'afresh') return onRelist(notice);
      shell?.notify(notice);
      if (after === 'here') void relistRef.current();
      else readChanges();
    },
    [onRelist, shell, readChanges],
  );
  // The branch the writes go onto: HEAD's.
  const onto = first?.branch ?? 'HEAD';
  const { askCherryPick, askRevert, askReset, askMerge, askRebase, askDeleteRemote } =
    gitAsks(onto);
  /** Hides a branch from the graph or shows it again (decision 645): listed in place. */
  const toggleHidden = (ref: string, name: string, hidden: boolean) => {
    hideBranch(ref, hidden)
      .then(() => {
        shell?.notify({ text: hidden ? `Hid ${name} from the graph` : `Showing ${name} again` });
        void relistRef.current();
      })
      .catch((e: unknown) =>
        shell?.notify({
          text: `Could not ${hidden ? 'hide' : 'show'} ${name}`,
          warning: (e as Error).message,
          error: true,
        }),
      );
  };
  /** A stash's menu (decision 639): apply or pop it at once; drop it once asked. */
  const stashItems = (entry: StashEntry): RowMenuItem[] => {
    const words = stashWords(entry);
    const apply = (action: 'apply' | 'pop') => () => {
      setStashMenu(null);
      unstash(entry.sha, action)
        .then((result) =>
          answered(
            stoppedNotice(result, `${action === 'pop' ? 'Popped' : 'Applied'} the stash ${words}`),
            'changes',
          ),
        )
        .catch((e: unknown) =>
          shell?.notify({
            text: `Could not ${action} the stash`,
            warning: (e as Error).message,
            error: true,
          }),
        );
    };
    return [
      { label: 'Apply', onSelect: apply('apply') },
      { label: 'Pop: Apply, Then Drop', onSelect: apply('pop') },
      null,
      {
        label: 'Drop…',
        danger: true,
        onSelect: () => {
          setStashMenu(null);
          setQuestion({
            title: `Drop the stash ${words}?`,
            note: 'Its changes are lost: git keeps no other copy.',
            verb: 'Drop',
            danger: true,
            run: async () => {
              await unstash(entry.sha, 'drop');
              return { text: `Dropped the stash ${words}` };
            },
            after: 'changes',
          });
        },
      },
    ];
  };
  return {
    menu,
    closeMenu,
    menuItems,
    openMenu,
    confirm,
    setConfirm,
    checkingOut,
    refused,
    runCheckout,
    checkoutBranch,
    checkoutTag,
    refAction,
    setRefAction,
    branchMenu,
    setBranchMenu,
    openBranchMenu,
    branchMenuItems,
    tagMenu,
    setTagMenu,
    openTagMenu,
    tagMenuItems,
    stashMenu,
    setStashMenu,
    openStashMenu,
    stashItems,
    question,
    setQuestion,
    answered,
  };
}

/** The menus and dialogs open, in the page's order. */
export function GitMenus({
  menus,
  onRelist,
}: {
  menus: ReturnType<typeof useGitMenus>;
  onRelist: (notice: Notice | null, branch?: string) => void;
}) {
  const {
    branchMenu,
    branchMenuItems,
    setBranchMenu,
    tagMenu,
    tagMenuItems,
    setTagMenu,
    stashMenu,
    stashItems,
    setStashMenu,
    question,
    answered,
    setQuestion,
    refAction,
    setRefAction,
    menu,
    menuItems,
    closeMenu,
    confirm,
    checkingOut,
    refused,
    runCheckout,
    setConfirm,
  } = menus;
  return (
    <>
      {branchMenu && (
        <RowMenu
          at={branchMenu.at}
          items={branchMenuItems(branchMenu.entry)}
          onClose={() => setBranchMenu(null)}
        />
      )}
      {tagMenu && (
        <RowMenu
          at={tagMenu.at}
          items={tagMenuItems(tagMenu.tag)}
          onClose={() => setTagMenu(null)}
        />
      )}
      {stashMenu && (
        <RowMenu
          at={stashMenu.at}
          items={stashItems(stashMenu.stash)}
          onClose={() => setStashMenu(null)}
        />
      )}
      {question && (
        <AskDialog ask={question} onDone={answered} onCancel={() => setQuestion(null)} />
      )}
      {refAction && (
        <RefDialog
          action={refAction}
          onDone={(notice) => {
            setRefAction(null);
            onRelist(notice);
          }}
          onCancel={() => setRefAction(null)}
        />
      )}
      {menu && (
        <RowMenu
          at={menu.at}
          items={menuItems(menu)}
          {...(menu.open === 'checkout' ? { open: 0 } : {})}
          onClose={closeMenu}
        />
      )}
      {confirm && (
        <CheckoutDialog
          choice={confirm.choice}
          state={confirm.status}
          running={checkingOut}
          error={refused}
          onConfirm={() => void runCheckout(confirm.choice)}
          onCancel={() => setConfirm(null)}
        />
      )}
    </>
  );
}
