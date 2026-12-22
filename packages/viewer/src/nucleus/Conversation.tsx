// A page agent's conversation (Nucleus's page, V35; Scribe's pane on Skills, V41): opened by itself, its
// terminal to the pane's edges, what it does or waits for in the toolbar's middle (V119).
import { useEffect, useState, type ReactNode } from 'react';
import type { AgentLevels, PageAgentConversation, PageAgentState } from '@symbiote/core';
import { useShell } from '../shell/shell-context.js';
import { Capsule } from '../ui/Capsule.js';
import { getJson, postJson } from '../ui/http.js';
import { SpinIcon, TerminalIcon } from '../ui/icons.js';
import { Nothing, Reading } from '../ui/Nothing.js';
import type { LiveActivity } from '../workspaces/activity/live.js';
import { CAPSULE_SIGNS } from '../workspaces/AgentCapsule.js';
import { AgentTerminal, type OpenedTerminal } from '../workspaces/AgentTerminal.js';
import { capsuleAt, capsuleTicks } from '../workspaces/capsule-words.js';
import { useNow, useSecondsWhile } from '../workspaces/clock.js';
import { TerminalEnd } from '../workspaces/TermPanes.js';
import { readWorkspacesAgain } from '../workspaces/useWorkspaces.js';
import { pageAgentCapsule, runsOn } from './page-agent.js';

/** The last part of a folder's path: the checkout's name. */
export const folderName = (path: string) => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;

/** New Conversation's tooltip. */
export const RENEW_TIP =
  'Ends this conversation and starts another on Settings’ model and effort\nIts session is stopped and removed';

/** How to reach the conversation from a terminal of one's own, where Symbiote runs none. */
const attachCommand = (conversation: PageAgentConversation) =>
  conversation.kind === 'claude'
    ? `claude attach ${conversation.id ?? ''}`
    : `codex resume ${conversation.id ?? ''}`;

/** A page agent's conversation as its page draws it (`usePageAgent`). */
export interface PageAgent {
  read: PageAgentState | null;
  conversation: PageAgentConversation | null;
  /** A conversation that is not gone. */
  live: boolean;
  terminals: boolean;
  /** Read, and neither Claude Code nor Codex installed. */
  none: boolean;
  /** One is being opened, or ended for the next. */
  busy: boolean;
  /** Why none opened; null while one runs. */
  error: string | null;
  /** What it runs on, in words: "with Claude Code on Sonnet 5.5 at high effort". */
  on: string;
  /** New Conversation: this one ends, the next opens. */
  renew: () => void;
  /** After a failed open: open again. */
  retry: () => void;
}

/**
 * A page agent's conversation, Nucleus's page and Scribe's pane alike (V78, decision 569): with
 * terminals and no conversation (or a gone one), one is opened at once with nothing asked, on
 * Settings' model and level; New Conversation ends it, and the next opens the same way. A failed
 * open says why, and is tried again only on Try Again. Nothing on the page picks the agent, the
 * model or the level: Settings does.
 */
export function usePageAgent(api: string, read: PageAgentState | null): PageAgent {
  const shell = useShell();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ of: 'open' | 'new'; why: string } | null>(null);
  // An open was asked for while there is no conversation: asked once, until one runs or Try Again.
  const [opening, setOpening] = useState(false);
  // The agents' models, read for the name of the conversation's.
  const [efforts, setEfforts] = useState<AgentLevels | null>(null);

  const conversation = read?.conversation ?? null;
  const agents = read?.agents ?? [];
  const live = conversation !== null && conversation.state !== 'gone';
  const terminals = read?.terminal?.available === true;
  const none = read !== null && agents.length === 0;
  const kind = conversation?.kind ?? agents[0]?.kind;

  // Read once a conversation runs on a model: its list names it.
  const model = live ? conversation.model : undefined;
  useEffect(() => {
    if (!model) return;
    let current = true;
    getJson<AgentLevels>(`${api}/efforts`)
      .then((answer) => {
        if (current) setEfforts(answer);
      })
      .catch(() => {
        // None read: the model said by its ID.
        if (current) setEfforts(null);
      });
    return () => {
      current = false;
    };
  }, [api, model]);

  useEffect(() => {
    if (live) setOpening(false);
  }, [live]);

  // A conversation runs, whatever failed: that a New Conversation did not start is said once, and an
  // open that failed is no news (another page opened it first: a 409).
  useEffect(() => {
    if (!failure || !live || busy) return;
    if (failure.of === 'new') shell?.notify({ text: failure.why, error: true });
    setFailure(null);
  }, [failure, live, busy, shell]);

  /** Opens one, or ends it for the next, then reads the agent's state before the page goes on. */
  const act = async (of: 'open' | 'new') => {
    setBusy(true);
    setFailure(null);
    let why: string | null = null;
    try {
      await postJson<PageAgentState>(`${api}/${of}`, {});
    } catch (e) {
      why = (e as Error).message;
    }
    await readWorkspacesAgain();
    if (why !== null) setFailure({ of, why });
    setBusy(false);
  };

  // With terminals and no conversation, one is opened at once, with no question.
  const open = read !== null && terminals && !none && !live && !busy && !opening && !failure;
  useEffect(() => {
    if (!open) return;
    setOpening(true);
    void act('open');
  }, [open]);

  const models = efforts?.agents.find((a) => a.kind === kind)?.models;
  return {
    read,
    conversation,
    live,
    terminals,
    none,
    busy,
    error: live ? null : (failure?.why ?? null),
    on: kind ? runsOn(kind, live ? conversation : null, models) : '',
    renew: () => void act('new'),
    retry: () => {
      setFailure(null);
      setOpening(false);
    },
  };
}

/**
 * What a page agent does or waits for, in the toolbar's middle (V119, decision 1263); nothing while
 * its terminal just takes the next question. `live`: what it does now, where its activity is read.
 */
export function PageAgentCapsule({
  conversation,
  name,
  live,
  starting = false,
  onTerminal,
  onRenew,
}: {
  conversation: PageAgentConversation | null;
  name: string;
  live?: LiveActivity | null;
  /** New Conversation was pressed: the next one is on its way. */
  starting?: boolean;
  /** Shows its terminal, where something else is shown. */
  onTerminal?: () => void;
  onRenew?: () => void;
}) {
  // Its age moves with the page's clock, a clock of seconds each second.
  useNow();
  const now = Date.now();
  const words = pageAgentCapsule(conversation, name, live);
  useSecondsWhile(
    !starting && words !== null && capsuleTicks({ ...words, title: '', keys: [] }, now),
  );
  if (starting) {
    return (
      <Capsule sign={<SpinIcon />} word="Starting a new conversation" label="Its conversation" />
    );
  }
  if (!words) return null;
  const Sign = CAPSULE_SIGNS[words.tone];
  const at = capsuleAt(words, now);
  const show = words.terminal && onTerminal;
  const renew = words.renew && onRenew;
  return (
    <Capsule
      className="agent-capsule"
      sign={<Sign />}
      word={words.word}
      label={words.word}
      {...(words.detail ? { detail: words.detail } : {})}
      {...(at ? { at } : {})}
    >
      {words.says && (
        <>
          <h2>{words.word}</h2>
          <p className="as-said">{words.says}</p>
          {(show || renew) && (
            <div className="capsule-buttons">
              {show && (
                <button type="button" className="button secondary" onClick={show}>
                  Show Its Terminal
                </button>
              )}
              {renew && (
                <button type="button" className="button secondary" onClick={renew}>
                  New Conversation
                </button>
              )}
            </div>
          )}
        </>
      )}
    </Capsule>
  );
}

/**
 * The agent's terminal, "Starting…" while it opens, or why there is none. A page agent runs in a
 * terminal (V78, decision 572): where none can run, the page says why, and how to reach a running
 * conversation from a terminal of one's own. `typed` is put in the terminal's input, unsent, once it
 * is open (Improve with Scribe).
 */
export function PageAgentBody({
  name,
  api,
  agent,
  typed,
  onTyped,
}: {
  name: string;
  api: string;
  agent: PageAgent;
  typed?: string | undefined;
  onTyped?: () => void;
}): ReactNode {
  const { read, conversation } = agent;
  if (agent.none) {
    return (
      <Nothing icon={<TerminalIcon />} title={`${name} needs Claude Code or Codex`}>
        <p>Neither is installed here.</p>
      </Nothing>
    );
  }
  if (read && !agent.terminals) {
    const why = read.terminal && !read.terminal.available ? `: ${read.terminal.reason}` : '';
    return (
      <Nothing icon={<TerminalIcon />} title={`${name} runs in a terminal`}>
        <p>None runs here{why}.</p>
        {agent.live && conversation && (
          <p>
            Its conversation is in its session: <code>{attachCommand(conversation)}</code> in a
            terminal of yours.
          </p>
        )}
      </Nothing>
    );
  }
  if (agent.live && conversation) {
    return (
      <ConversationTerminal
        key={conversation.id ?? conversation.started}
        api={api}
        ending={agent.busy}
        typed={typed}
        {...(onTyped ? { onTyped } : {})}
      />
    );
  }
  if (agent.error) {
    return (
      <Nothing
        icon={<TerminalIcon />}
        title={`${name} did not start`}
        action={
          <button type="button" className="button" onClick={agent.retry}>
            Try Again
          </button>
        }
      >
        <p className="as-said" role="alert">
          {agent.error}
        </p>
      </Nothing>
    );
  }
  return <Reading>{`${read ? 'Starting' : 'Reading'} ${name}…`}</Reading>;
}

/**
 * A page agent's terminal edge to edge (V35), opened on its session; Open Again when it ends, but
 * while New Conversation ends it (`ending`). `typed` goes in its input once it is open, unsent;
 * `onTyped` says it was handed over.
 */
function ConversationTerminal({
  api,
  ending,
  typed,
  onTyped,
}: {
  api: string;
  ending: boolean;
  typed: string | undefined;
  onTyped?: () => void;
}) {
  const [ended, setEnded] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [opened, setOpened] = useState<OpenedTerminal | null>(null);
  useEffect(() => {
    if (typed === undefined || !opened) return;
    opened.type(typed);
    onTyped?.();
  }, [typed, opened]);
  return (
    <div className="term-halves">
      <div className="term-half">
        <AgentTerminal
          key={attempt}
          url={`${api}/terminal`}
          onOpened={setOpened}
          onEnded={setEnded}
        />
        {ended && !ending && (
          <TerminalEnd
            why={ended}
            onAgain={() => {
              setEnded(null);
              setAttempt((n) => n + 1);
            }}
          />
        )}
      </div>
    </div>
  );
}
