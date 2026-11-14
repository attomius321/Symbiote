// The agents' permission mode in Settings (V110, decision 1090): `agent.permissionMode`, the mode
// every normal-mode start takes unless it picks its own, read and set from the Workspace agents
// page. Starts read the file at each start (`readWorkspaceConfig`): nothing to tell them.
import {
  PERMISSION_MODES,
  type AgentSetting,
  type AgentSettingChange,
  type PermissionMode,
} from '@symbiote/core';
import { writeConfig } from './config-write.js';
import { PromptRefused, readPrompts } from './prompts.js';
import { readWorkspaceConfig } from './workspaces.js';

/** `/api/settings/agent`: read, and set. */
export interface AgentSettingService {
  read(): Promise<AgentSetting>;
  /** Saves the mode as `agent.permissionMode`, as picked; answers the setting after it. */
  set(change: AgentSettingChange): Promise<AgentSetting>;
}

const MODES_WORDS = 'permissionMode: default (Ask), acceptEdits or auto';

const isMode = (value: unknown): value is PermissionMode =>
  PERMISSION_MODES.includes(value as PermissionMode);

/** The permission mode of the project at `root`. */
export function agentSettingService(root: string): AgentSettingService {
  const read = (): Promise<AgentSetting> => {
    const { file, source } = readPrompts(root);
    const { permissionMode } = readWorkspaceConfig(root);
    return Promise.resolve({
      file,
      permissionMode,
      ...unlistedIn(source),
    });
  };
  return {
    read,
    async set({ permissionMode }) {
      if (!isMode(permissionMode)) throw new PromptRefused(MODES_WORDS, 400);
      // Written as picked, Ask too: a choice made, not Symbiote's default left to change.
      await writeConfig(root, ['agent', 'permissionMode'], permissionMode);
      return read();
    },
  };
}

/** A mode the file sets that Symbiote does not start agents in (`plan`), which starts ignore. */
function unlistedIn(source: string | null): { unlisted?: string } {
  if (source === null) return {};
  try {
    const agent = (JSON.parse(source) as { agent?: { permissionMode?: unknown } } | null)?.agent;
    const set = agent && typeof agent === 'object' ? agent.permissionMode : undefined;
    return set === undefined || isMode(set)
      ? {}
      : { unlisted: typeof set === 'string' ? set : JSON.stringify(set) };
  } catch {
    return {};
  }
}

/** `POST /api/settings/agent`'s body, checked: throws with what it takes. */
export function parseAgentSettingChange(body: string): AgentSettingChange {
  const value = JSON.parse(body) as unknown;
  const mode =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as { permissionMode?: unknown }).permissionMode
      : undefined;
  if (!isMode(mode)) throw new Error(MODES_WORDS);
  return { permissionMode: mode };
}
