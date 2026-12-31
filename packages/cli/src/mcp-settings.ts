// Symbiote's MCP: its settings (NU12, decision 1401), for Alpha Ceph alone, Nucleus's conversation
// while Hive mode is on. `settings` reads them; `change_setting` sets one as the person does in
// Settings, so that a limit set the evening before does not hold up the night: at once while they
// keep no limits on it, else on their Confirm.
import type { McpAsking, McpContext, McpRead } from './mcp-context.js';
import type { McpLookup } from './mcp-lookup.js';
import { ToolProblem, type Args } from './mcp-tools.js';

/** A setting's key in a call; undefined when it names none. */
function keyOf(args: Args): string | undefined {
  const { key } = args;
  if (key === undefined) return undefined;
  if (typeof key !== 'string' || key.trim() === '') {
    throw new ToolProblem('key: a setting, as hive.rounds');
  }
  return key.trim();
}

/** The settings' tools: the read at once, the change asked. */
export function mcpSettings(
  { exclusive }: Pick<McpContext, 'exclusive'>,
  { service }: Pick<McpLookup, 'service'>,
) {
  const reads: Record<string, McpRead> = {
    settings: (args) => Promise.resolve(service('symbioteSettings').read(keyOf(args))),
  };
  const asking: Record<string, McpAsking> = {
    change_setting(args) {
      const key = keyOf(args);
      if (key === undefined) throw new ToolProblem('key: a setting, as hive.rounds');
      if (args.value === undefined) {
        throw new ToolProblem(`value: what ${key} takes, or null for its default`);
      }
      const change = service('symbioteSettings').change(key, args.value);
      return Promise.resolve({
        words: change.words,
        holds: change.holds,
        act: () => exclusive('a setting is being changed', () => change.act()),
      });
    },
  };
  return { reads, asking };
}
