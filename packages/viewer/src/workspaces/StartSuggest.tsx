// Suggested settings on New Workspace (V75): a press of the toolbar's button asks the picked agent's
// small model to size the brief (decision 549); its proposal, the run's first group while it is open,
// changes the model, the effort and plan first only when accepted (decision 548).
import type { AgentKind, AgentOption, SuggestRequest, WorkspaceSuggestion } from '@symbiote/core';
import { useEffect, useRef, useState } from 'react';
import { Group } from '../ui/Group.js';
import { Help } from '../ui/Help.js';
import { postJson } from '../ui/http.js';
import { FailedIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import { proposalWords, withProposal } from './suggest.js';
import type { RunChoices } from './run-choices.js';
import { Loading } from '../ui/Loading.js';

/** Where a suggestion is: none asked, asked, proposed, or failed with the server's words. */
export type Asked =
  | { state: 'idle' }
  | { state: 'asking' }
  | { state: 'proposed'; suggestion: WorkspaceSuggestion }
  | { state: 'failed'; error: string };

/**
 * A suggestion for the agent of `kind`: asked on a press, closed by the person, and closed when
 * another agent is picked, since its models are the other's. An answer to an earlier press, or
 * for another agent, is dropped.
 */
export function useSuggestion(kind: AgentKind | undefined): {
  asked: Asked;
  ask: (request: SuggestRequest) => Promise<void>;
  close: () => void;
} {
  const [asked, setAsked] = useState<Asked>({ state: 'idle' });
  const press = useRef(0);
  useEffect(() => {
    press.current += 1;
    setAsked({ state: 'idle' });
  }, [kind]);
  return {
    asked,
    ask: async (request) => {
      const n = ++press.current;
      setAsked({ state: 'asking' });
      try {
        const suggestion = await postJson<WorkspaceSuggestion>('/api/workspaces/suggest', request);
        if (press.current === n) setAsked({ state: 'proposed', suggestion });
      } catch (failed) {
        if (press.current === n) setAsked({ state: 'failed', error: (failed as Error).message });
      }
    },
    close: () => {
      press.current += 1;
      setAsked({ state: 'idle' });
    },
  };
}

/** The toolbar's Suggest Settings: a wheel while the advisor runs. */
export function SuggestButton({
  asking,
  blocked,
  onPress,
}: {
  asking: boolean;
  /** Why it waits (`suggestBlocked`), or null. */
  blocked: string | null;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      className="button secondary"
      aria-label={asking ? undefined : 'Suggest Settings'}
      disabled={blocked !== null || asking}
      {...tip(
        blocked ?? 'Ask a small model to size the brief: a model, an effort level and plan first',
        { side: 'bottom' },
      )}
      onClick={onPress}
    >
      {asking ? (
        <Loading inline>Suggesting…</Loading>
      ) : (
        <span>
          Suggest<span className="start-suggest-more"> Settings</span>
        </span>
      )}
    </button>
  );
}

/** The proposal, while a suggestion is asked, proposed or failed; nothing otherwise. */
export function Suggestion({
  asked,
  agent,
  run,
  current,
  onChoose,
  onClose,
}: {
  asked: Asked;
  agent: AgentOption | null;
  run: RunChoices;
  /** What the Model, Effort and Plan first rows hold now. */
  current: { model?: string | undefined; effort?: string | undefined; planFirst: boolean };
  onChoose: (run: RunChoices) => void;
  onClose: () => void;
}) {
  if (asked.state === 'idle' || !agent) return null;
  const proposal =
    asked.state === 'proposed'
      ? { suggestion: asked.suggestion, ...proposalWords(asked.suggestion, agent, current) }
      : null;
  return (
    <Group
      title="Suggested settings"
      beside={
        <Help label="About suggested settings">
          <p>
            A small model read the brief: Haiku 5.5 for Claude Code and GPT-6 Luna for Codex, unless
            Settings names another. It proposes a model, an effort level and whether to plan first.
            Your settings change only if you press Use These Settings.
          </p>
          <p>
            Settings, under Workspaces: Suggest settings, holds its model, its effort and its
            instructions for each agent.
          </p>
        </Help>
      }
    >
      <div className="group-row start-proposal" aria-live="polite">
        {asked.state === 'asking' && <Loading>Reading the brief…</Loading>}
        {proposal && (
          <>
            <p>{proposal.words}</p>
            <p className="group-about">{proposal.suggestion.why}</p>
            {proposal.same && <p className="group-about">The settings are these already.</p>}
          </>
        )}
        {asked.state === 'failed' && (
          <p className="start-said error">
            <FailedIcon />
            <span>No suggestion: {asked.error}</span>
          </p>
        )}
        {asked.state !== 'asking' && (
          <div className="start-proposal-actions">
            <button type="button" className="button secondary" onClick={onClose}>
              Dismiss
            </button>
            {proposal && !proposal.same && (
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  onChoose(withProposal(run, proposal.suggestion, agent));
                  onClose();
                }}
              >
                Use These Settings
              </button>
            )}
          </div>
        )}
      </div>
    </Group>
  );
}
