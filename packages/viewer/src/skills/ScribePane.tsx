// Scribe (V41b), the agent that writes skills, in the Skills page's pane: a strip with its name, what it
// does where and on what, New Conversation; its terminal under it, to the pane's edges (decision 410).
import type { PageAgentState } from '@symbiote/core';
import { folderName, PageAgentBody, RENEW_TIP, usePageAgent } from '../nucleus/Conversation.js';
import { Help } from '../ui/Help.js';
import { tip } from '../ui/tip.js';

const API = '/api/scribe';

const HELP = (
  <Help label="About Scribe">
    <p>
      Scribe writes a new skill, or changes one, in .claude/skills, from what you ask. It reads this
      checkout&apos;s files and git&apos;s history, and writes nothing else.
    </p>
    <p>
      Ask in its terminal. Claude Code asks you before each write into .claude, there too. Scribe
      never commits: read the skill here, change it, and commit it.
    </p>
    <p>
      Settings sets the model and effort each conversation starts on: a running one keeps its own,
      and New Conversation starts the next on Settings&apos;.
    </p>
  </Help>
);

export function ScribePane({
  state,
  typed,
  onTyped,
}: {
  /** Its state, read with the workspaces. */
  state: PageAgentState | null;
  /** A text to put in its terminal's input, unsent (Improve with Scribe, V78); then `onTyped`. */
  typed: string | undefined;
  onTyped: () => void;
}) {
  const agent = usePageAgent(API, state);
  const about = state
    ? `Writes skills in .claude/skills of ${folderName(state.checkout)}${agent.on ? `, ${agent.on}` : ''}`
    : '';
  return (
    <section className="pane skills-pane scribe-pane" aria-labelledby="scribe-title">
      <header className="card-head">
        <h2 id="scribe-title">Scribe</h2>
        {HELP}
        <p className="scribe-about" {...tip(state?.checkout, { code: true })}>
          {about}
        </p>
        {agent.conversation && (
          <button
            type="button"
            className="button secondary"
            disabled={agent.busy}
            {...tip(RENEW_TIP)}
            onClick={agent.renew}
          >
            New Conversation
          </button>
        )}
      </header>
      <PageAgentBody name="Scribe" api={API} agent={agent} typed={typed} onTyped={onTyped} />
    </section>
  );
}
