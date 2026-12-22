// The agent of a new workspace (V20a, V30b, V47; V119: a group of rows): which one, its account, the
// model and the level its session starts on, and Claude Code's permission mode or Codex's sandbox.
import type { AgentKind, AgentOption, PermissionMode } from '@symbiote/core';
import { Group, Row } from '../ui/Group.js';
import { WarningIcon } from '../ui/icons.js';
import { AGENT_NAMES } from './workspaces.js';
import {
  keptEffort,
  PERMISSION_LABELS,
  PERMISSION_WORDS,
  type effortChoices,
  type modelChoices,
  type RunChoices,
} from './run-choices.js';
import { tip } from '../ui/tip.js';

/** The run's choices at `level`, or at the agent's own level without one. */
function atLevel(run: RunChoices, level: string | undefined): RunChoices {
  const next = { ...run };
  delete next.effort;
  return level ? { ...next, effort: level } : next;
}

/** The run's choices on `model` (V47), or on the agent's default without one. */
function onModel(run: RunChoices, model: string | undefined): RunChoices {
  const next = { ...run };
  delete next.model;
  return model ? { ...next, model } : next;
}

/**
 * The agent, `agent` picked among `agents` (none: what is made without one); each change is the run's
 * choices given to `onChoose`. In Hive mode (V92) Claude Code only, and no permissions: Hive's (773).
 */
export function StartAgent({
  agents,
  hive = false,
  agent,
  run,
  mode,
  model,
  models,
  effort,
  efforts,
  onChoose,
}: {
  agents: AgentOption[];
  /** Hive mode is on (HV2): Hive drives the workspace, with Claude Code only. */
  hive?: boolean;
  agent: AgentOption | null;
  run: RunChoices;
  mode: PermissionMode;
  /** The model picked, while the agent lists it; its level and their choices are that model's. */
  model: string | undefined;
  models: ReturnType<typeof modelChoices>;
  effort: string | undefined;
  efforts: ReturnType<typeof effortChoices>;
  onChoose: (run: RunChoices) => void;
}) {
  if (!agent) {
    return (
      <Group title="Agent">
        {hive ? (
          <Row
            className="error"
            name="Claude Code is not installed here"
            about={
              <>
                Hive drives Claude Code only: <code>claude</code> on PATH, or{' '}
                <code>SYMBIOTE_CLAUDE</code>. Turn Hive off to start without it.
              </>
            }
          />
        ) : (
          <Row
            name="No agent found"
            about={
              <>
                Claude Code: <code>claude</code> on PATH, or <code>SYMBIOTE_CLAUDE</code>. Codex:{' '}
                <code>codex</code> on PATH, or <code>SYMBIOTE_CODEX</code>.
              </>
            }
          />
        )}
      </Group>
    );
  }
  // Its own default says no name: the row over it does ("Default", "Default (GPT-6)").
  const own = (label: string) => label.replace(`${AGENT_NAMES[agent.kind]}’s default`, 'Default');
  const described = models.find((m) => m.value === (model ?? ''))?.description;
  return (
    <Group
      title="Agent"
      end={
        agent.account && (
          <span className="start-account" {...tip(agent.account)}>
            {agent.account}
          </span>
        )
      }
      note={
        agent.apiKey && (
          <p className="start-said warned">
            <WarningIcon />
            <span>
              ANTHROPIC_API_KEY is set where symbiote view runs: the agent may use that key instead
              of {agent.account ?? 'your account'}.
            </span>
          </p>
        )
      }
    >
      {agents.length > 1 ? (
        <Row name="Agent" control="start-agent">
          <select
            id="start-agent"
            value={agent.kind}
            {...tip(agent.command, { code: true })}
            onChange={(event) => {
              const kind = event.target.value as AgentKind;
              const next = agents.find((a) => a.kind === kind);
              // A model is one agent's: the other starts on its default (V47). A level
              // its default model takes stays; else its default.
              const kept = next ? keptEffort(run.effort, next) : undefined;
              onChoose(atLevel(onModel({ ...run, agent: kind }, undefined), kept));
            }}
          >
            {agents.map((a) => (
              <option key={a.kind} value={a.kind}>
                {AGENT_NAMES[a.kind]}
              </option>
            ))}
          </select>
        </Row>
      ) : (
        <Row name="Agent">
          <span className="start-value" {...tip(agent.command, { code: true })}>
            {AGENT_NAMES[agent.kind]}
          </span>
        </Row>
      )}
      {models.length > 0 && (
        <Row name="Model" control="start-model">
          <select
            id="start-model"
            value={model ?? ''}
            {...tip(
              described ??
                `The model its session starts on, from ${AGENT_NAMES[agent.kind]}’s own list; change it later in its terminal (/model)`,
            )}
            onChange={(event) => {
              const next = event.target.value || undefined;
              // A level the new model takes stays; else its default.
              const kept = keptEffort(run.effort, agent, next);
              onChoose(atLevel(onModel(run, next), kept));
            }}
          >
            {models.map((m) => (
              <option key={m.value} value={m.value}>
                {own(m.label)}
              </option>
            ))}
          </select>
        </Row>
      )}
      {efforts.length > 0 && (
        <Row name="Effort" control="start-effort">
          <select
            id="start-effort"
            value={effort ?? ''}
            {...tip('How long it thinks: the level its session starts at')}
            onChange={(event) => onChoose(atLevel(run, event.target.value || undefined))}
          >
            {efforts.map((e) => (
              <option key={e.value} value={e.value}>
                {own(effortName(e))}
              </option>
            ))}
          </select>
        </Row>
      )}
      {!hive &&
        (agent.kind === 'claude' ? (
          <Row name="Permissions" control="start-permission">
            <select
              id="start-permission"
              value={mode}
              {...tip(
                `${PERMISSION_WORDS[mode]}. Its first choice is set in Settings, Workspace Agents`,
              )}
              onChange={(event) =>
                onChoose({ ...run, permissionMode: event.target.value as PermissionMode })
              }
            >
              {(Object.keys(PERMISSION_LABELS) as PermissionMode[]).map((m) => (
                <option key={m} value={m}>
                  {PERMISSION_LABELS[m]}
                </option>
              ))}
            </select>
          </Row>
        ) : (
          <Row name="Sandbox">
            <span
              className="start-value"
              {...tip(
                'Codex’s workspace-write sandbox: it writes in its worktree and may commit on its branch; nothing else in git.',
              )}
            >
              Its worktree and branch
            </span>
          </Row>
        ))}
    </Group>
  );
}

/** A level as the pop-up says it: the agent's own by its words, the others capitalised (High, xHigh). */
const effortName = ({ value, label }: { value: string; label: string }) =>
  value === ''
    ? label
    : label.replace(/^(x?)(\p{Ll})/u, (_, x: string, first: string) => x + first.toUpperCase());
