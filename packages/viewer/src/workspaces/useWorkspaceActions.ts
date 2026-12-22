// What a workspace's page does (V18c, V48, V57; decisions 114, 834): the reply sent (or typed into the
// terminal), its agent started and stopped, its review opened, VS Code, the clean-up, what the ⋯ menu
// copies, the review's verdict. How it went is a notification (V119, decision 1264).
import { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { WorkspaceReplied, WorkspaceStart } from '@symbiote/core';
import { toTerminal, type OpenedTerminal } from './AgentTerminal.js';
import { copyFrom } from './activity/ExportMenu.js';
import type { AgentView, View } from './WorkspaceTabs.js';
import { cleanUp } from './cleanup.js';
import { getJson, postJson } from '../ui/http.js';
import { openReview } from './review-open.js';
import { startedNotice } from './start-branch.js';
import { replyMode, verdictToSend } from './thread-items.js';
import type { Notice } from '../shell/shell-context.js';
import { verdictLine } from './terminal.js';
import { reloadWorkspaces } from './useWorkspaces.js';

/** Says how something went, in words; an error stays until it is closed. */
export type Say = (words: string, error?: boolean) => void;

/** Puts `words` on the clipboard and gives what to say of it. */
const copy = (words: string, what: string) =>
  navigator.clipboard.writeText(words).then(
    () => `Copied ${what}`,
    () => {
      throw new Error(`Could not copy ${what}`);
    },
  );

/** The page's actions; the verdict filled from the Review tab, and a reply typed into the terminal. */
export function useWorkspaceActions({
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
}: {
  branch: string;
  terminals: boolean;
  opened: OpenedTerminal | null;
  showTerminal: boolean;
  /** Fill the box with the review's verdict once it is read (`?send=verdict`). */
  fillVerdict: boolean;
  verdict: ReturnType<typeof verdictToSend>;
  /** The reply box's text. */
  text: string;
  setText: Dispatch<SetStateAction<string>>;
  say: Say;
  /** Being cleaned up (V57), from here or from its row: its actions wait, as its row does. */
  cleaning: boolean;
  reloadThread: () => void;
  /** A plan waits for the person's OK (decision 833). */
  planWaits: boolean;
  view: View;
  show: (next: AgentView) => void;
  mode: ReturnType<typeof replyMode>;
  setConfirming: Dispatch<SetStateAction<'send' | 'clean' | null>>;
  onNotice: (notice: Notice | null) => void;
  onGone: () => void;
}) {
  const filled = useRef(false);
  const [acting, setActing] = useState(false);
  const busy = acting || cleaning;
  // Its stop asked, until the server answers (V48): the toolbar's middle says so.
  const [stopping, setStopping] = useState(false);
  // A text to type into the agent's terminal and send (decision 834), once it is open.
  const [typing, setTyping] = useState<string | null>(null);
  /**
   * Types the verdict's line into the open terminal, without Enter (decision 114); noted first,
   * so the prompt it becomes reads as the verdict (AR2, decision 741). A note that fails leaves
   * the prompt the person's: the verdict is typed all the same.
   */
  const typeVerdict = (into: OpenedTerminal, text: string) => {
    const line = verdictLine(text);
    return postJson('/api/workspaces/sent', { branch, by: 'verdict', text: line })
      .catch(() => undefined)
      .then(() => toTerminal(into.id, 'in', { data: line }))
      .then(
        () => into.focus(),
        (e: unknown) => say((e as Error).message, true),
      );
  };

  // From the Review tab (`?send=verdict`): the verdict in the box, or typed into the terminal.
  useEffect(() => {
    if (!fillVerdict || filled.current || !verdict) return;
    if (terminals) {
      if (!showTerminal || !opened) return;
      filled.current = true;
      void typeVerdict(opened, verdict.text);
      return;
    }
    filled.current = true;
    setText(verdict.text);
  }, [fillVerdict, verdict, terminals, showTerminal, opened]);

  // Approve Plan and Send with a terminal (decision 834): typed into it and sent with Enter once
  // its input is drawn. One line: a line break typed would send early.
  useEffect(() => {
    if (typing === null || !opened || !showTerminal) return;
    setTyping(null);
    opened.submit(typing.replace(/\s*\n\s*/g, ' ').trim());
    setText('');
  }, [typing, opened, showTerminal]);

  /** Runs an action, says how it went; the list (and thread) are read again. */
  const act = (task: () => Promise<string | null>) => {
    setActing(true);
    task()
      .then((words) => words && say(words))
      .catch((e: unknown) => say((e as Error).message, true))
      .finally(() => {
        setActing(false);
        void reloadWorkspaces();
        reloadThread();
      });
  };

  const send = (stop: boolean, words = text) => {
    if (words.trim() === '' || busy) return;
    // With its terminal (decision 834): typed there and sent, while the plan waits.
    if (terminals && planWaits) {
      setTyping(words);
      if (view !== 'terminal') show('terminal');
      return;
    }
    if (mode === 'stop-and-send' && !stop) {
      setConfirming('send');
      return;
    }
    setConfirming(null);
    act(() =>
      postJson<WorkspaceReplied>('/api/workspaces/reply', {
        branch,
        text: words,
        ...(stop ? { stop: true } : {}),
        // The review's verdict, sent as it was filled in, is the verdict (AR2).
        ...(verdict && words === verdict.text ? { by: 'verdict' } : {}),
      }).then(
        (replied) => {
          setText('');
          return replied.copy ? `Sent, but Claude Code started a copy: ${replied.copy}` : 'Sent';
        },
        (e: unknown) => {
          // Its turn started meanwhile: ask before stopping it.
          if (/sending stops its turn/.test((e as Error).message)) {
            setConfirming('send');
            return null;
          }
          throw e;
        },
      ),
    );
  };

  /** Not through `act`: `cleanUp` marks it while it runs, and reads the list again (V57). */
  const clean = (unmerged: boolean) => {
    setConfirming(null);
    cleanUp(branch, unmerged).then(
      (notice) => {
        onNotice(notice);
        onGone();
      },
      (e: unknown) => say((e as Error).message, true),
    );
  };

  const start = () =>
    act(() =>
      postJson<WorkspaceStart>('/api/workspaces/start', { branch }).then((started) => {
        onNotice(startedNotice(started));
        return null;
      }),
    );
  const stop = () => {
    setStopping(true);
    act(() =>
      postJson('/api/workspaces/stop', { branch })
        .then(() => null)
        .finally(() => setStopping(false)),
    );
  };
  const review = () => act(() => openReview(branch).then(() => null));
  const openInCode = () =>
    act(() => postJson('/api/workspaces/open', { branch }).then(() => 'Opened in VS Code'));

  const copyPrompt = () =>
    act(() =>
      getJson<{ prompt: string }>(
        `/api/workspaces/prompt?branch=${encodeURIComponent(branch)}`,
      ).then(({ prompt }) => copy(prompt, 'the prompt')),
    );
  const copyTalk = (command: string) =>
    act(() => copy(command, `“${command}”: paste it in a terminal`));
  const copyThread = (address: string) =>
    act(() => copyFrom(address).then(() => 'Copied the thread as Markdown'));

  return {
    busy,
    stopping,
    send,
    clean,
    start,
    stop,
    review,
    openInCode,
    copyPrompt,
    copyTalk,
    copyThread,
    typeVerdict,
  };
}
