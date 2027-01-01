// Nucleus (NU1; Scout from V35 until NU1): the person's orchestrator in Symbiote, a page agent
// (`page-agent.ts`) in the checkout `symbiote view` runs in. It changes no file: Claude Code runs
// with read tools and Bash through Symbiote's gate (`nucleus-gate.ts`, decision 236); Codex in its
// read-only sandbox on its app server. Since MC1 both have Symbiote's MCP server (`mcp-bridge.ts`),
// its only way to act: workspaces, reviews, merges, the asked ones on the person's Confirm. Since
// V50 its conversation starts with no question, its instructions its system prompt. Since NU12,
// while Hive is on, Alpha Ceph is held by none of it on Claude Code, unless the person keeps limits
// on it: every tool, its gate a record.
import { fileURLToPath } from 'node:url';
import { NUCLEUS_NAMES, type GitRepo } from '@symbiote/core';
import { pageAgent, type PageAgent, type PageAgentOptions } from './page-agent.js';
import { type PageAgentSpec } from './page-agent-context.js';
import { NUCLEUS_ACTIVITY } from './nucleus-activity.js';
import { FREE_ARG, NAME_ARG, openWorktrees } from './nucleus-gate.js';
import { readPacingConfig } from './hive-pacing.js';
import { readPrompts } from './prompts.js';
import { hiveNucleusText, nucleusInstructions } from './prompt-text.js';
import { readQueueConfig } from './issue-queue.js';
import { readWatchConfig } from './issue-watch.js';
import { symbioteFolder, workspacesDir } from './workspace-record.js';
import { readWorkspaceConfig } from './workspaces.js';

/**
 * The name Nucleus's session and thread are given: how a new one is told from the person's. Kept
 * in Hive mode (decision 682), so a session started either way is found.
 */
export const NUCLEUS_NAME = 'Nucleus';

/** The record's first key: what it is, for anyone who opens it. */
export const NUCLEUS_ABOUT =
  "Nucleus's conversation in this checkout (NU1): the person's orchestrator, started in Symbiote. Not a workspace.";

/** What it reads and runs in the checkout: files, and git's reads through its gate (decision 236). */
const READS = ['Read', 'Grep', 'Glob', 'Bash'];

/** Claude Code's tools on the web (NU1, decision 592): a search, and a page read by GET. */
const WEB = ['WebSearch', 'WebFetch'];

/** Whether its next conversation has the web: unless `nucleus.web` is false (decision 594). */
const webOn = (root: string) => readWorkspaceConfig(root).nucleusWeb !== false;

/**
 * Nucleus's: read-only in the checkout and the open workspaces' worktrees (V80), the web,
 * `prompts.nucleus`, `nucleus.effort`; Scout's record, files and settings from before NU1 still
 * read (decisions 590, 591).
 */
const NUCLEUS: PageAgentSpec = {
  name: NUCLEUS_NAME,
  // Alpha Ceph while Hive mode is on (decision 682).
  hiveName: NUCLEUS_NAMES.hive,
  about: NUCLEUS_ABOUT,
  record: 'nucleus.json',
  settings: 'nucleus-settings.json',
  tools: (root) => (webOn(root) ? [...READS, ...WEB] : READS),
  permissionMode: 'dontAsk',
  // Alpha Ceph without limits (NU12): `dontAsk` refuses every write, whatever a hook says (V41).
  // `AskUserQuestion` and a plan's approval would hold its turn until the person answers.
  free: { permissionMode: 'auto', denies: ['AskUserQuestion', 'EnterPlanMode'] },
  // No `folders`, which Codex would write: its gate opens the worktrees at each call (V80); the web
  // a flag after them (NU1), its name when not Nucleus's (decision 686), and where the person's
  // switches are when it started without limits (NU12).
  gateArgs: (root, where, name, free) => [
    root,
    workspacesDir(where),
    ...(webOn(root) ? ['--web'] : []),
    ...(name === NUCLEUS_NAME ? [] : [`${NAME_ARG}${name}`]),
    ...(free ? [`${FREE_ARG}${symbioteFolder(where)}`] : []),
  ],
  prompt: (_root, text) => text,
  // Its name filled in, or told at the end (decision 685); a project's text from before V50 may
  // still hold {question}: filled with nothing. Alpha Ceph is told what Hive does (V86, 751), and
  // of the issue queue while the label watch is on (decision 1154); without limits, what it may do
  // and when, in place of what holds it to reading and to the person's word (NU12, decision 1402).
  instructions: (root, name, free) => {
    const { text } = readPrompts(root);
    if (name !== NUCLEUS_NAMES.hive) return nucleusInstructions(text.nucleus, name);
    const watch = readWatchConfig(root);
    const { rounds, restarts } = readPacingConfig(root);
    const hive = hiveNucleusText(text, {
      rounds,
      restarts,
      free,
      ...(watch.on ? { queue: { label: watch.label, atOnce: readQueueConfig(root).atOnce } } : {}),
    });
    return nucleusInstructions(text.nucleus, name, hive, { free });
  },
  codex: (root) => ({ cwd: root, writes: false }),
  // As its gate opens them to Claude Code: the checkout and the open workspaces' worktrees.
  codexReads: (root, where) => [root, ...openWorktrees(root, workspacesDir(where))],
  // Codex's search runs at OpenAI: its read-only sandbox keeps the network off (decision 593).
  codexConfig: (root) => ({ web_search: webOn(root) ? 'live' : 'disabled' }),
  effort: {
    read: (root) => readWorkspaceConfig(root).nucleusEffort,
    key: ['nucleus', 'effort'],
    older: ['scout', 'effort'],
  },
  model: {
    read: (root) => readWorkspaceConfig(root).nucleusModel,
    key: ['nucleus', 'model'],
    older: ['scout', 'model'],
  },
  mcp: { file: 'nucleus-mcp.json', as: 'nucleus' },
  activity: NUCLEUS_ACTIVITY,
  watches: (name) => name === NUCLEUS_NAMES.hive,
  former: {
    name: 'Scout',
    record: 'scout.json',
    files: ['scout-settings.json', 'scout-mcp.json'],
  },
};

/** Symbiote's MCP bridge as Nucleus's configuration starts it (MC1). */
const NUCLEUS_BRIDGE = fileURLToPath(new URL('./mcp-stdio.js', import.meta.url));

/**
 * The arguments after its program that Nucleus's bridge runs with for this view (`page-agent.ts`):
 * what proves its process (NU10, decision 1118).
 */
export const nucleusBridgeArgs = (viewRecord: string): string[] => [
  NUCLEUS_BRIDGE,
  '--as',
  NUCLEUS.mcp?.as ?? 'nucleus',
  '--view',
  viewRecord,
];

/** Nucleus in `repo`'s checkout, its record beside the reviews (`symbiote/`, else Symbiote's cache). */
export function nucleus(repo: GitRepo, cacheDir: string, options: PageAgentOptions): PageAgent {
  return pageAgent(NUCLEUS, repo, cacheDir, {
    gate: fileURLToPath(new URL('./nucleus-hook.js', import.meta.url)),
    bridge: NUCLEUS_BRIDGE,
    ...options,
  });
}
