// AR3: what a tool call was for, from its name and summary (extract.mjs's 'u' events).

/** The category of a shell command: the check's parts, git, reading, searching, scripts. */
export function bashCategory(cmd) {
  const c = cmd.replace(/^\s*(cd [^&;]+(&&|;)\s*)+/, '');
  if (/\btest:e2e\b|\bplaywright test\b/.test(c)) return /--grep|\s-g\s|\.spec\.ts|--last-failed|--project/.test(c) ? 'e2e (some specs)' : 'e2e (whole suite)';
  if (/\bpnpm (run )?check\b/.test(c)) return 'check (pnpm check)';
  if (/\bvitest\b|\bpnpm (run )?test\b(?!:)|\bnpm (run )?test\b|\bpytest\b|\bnode --test\b/.test(c)) return 'unit tests';
  if (/\bpnpm (run )?build\b|\btsc\b/.test(c)) return 'build / typecheck';
  if (/\beslint\b|\bprettier\b|\bpnpm (run )?(format|lint)\b/.test(c)) return 'lint / format';
  if (/\bpnpm (install|i)\b|\bnpm (install|ci)\b/.test(c)) return 'install';
  if (/^\s*git\b|\bgh\b/.test(c)) return 'git / gh';
  if (/^\s*(cat|sed -n|head|tail|nl|less|awk)\b/.test(c)) {
    // What was read: a background job's output, a log, or a file of the repository.
    if (/\/tasks\/[^ ]+\.output|\.log\b|\/tmp\/[^ ]*(e2e|check|test|build|playwright)/.test(c)) return 'read (shell): job output / logs';
    const path = /\s(['"]?)([^\s'"|;&>]+\.(md|ts|tsx|js|mjs|cjs|json|jsonl|css|py|txt|yml|yaml|html|svg))\1/.exec(c)?.[2];
    return 'read (shell): ' + (path ? pathCategory(path) : 'other');
  }
  if (/^\s*(grep|rg|find|ls|tree|wc|du|jq)\b/.test(c)) return 'search (shell)';
  if (/\bcurl\b/.test(c)) return 'curl';
  if (/\b(node|python3?|npx|tsx)\b/.test(c)) return 'scripts';
  if (/^\s*(sleep|until|while|for)\b/.test(c)) return 'waits / loops';
  return 'other shell';
}

/** The category of a file the agent read: instructions, plans and journals, code, tests. */
export function pathCategory(path) {
  const p = path.replace(/^.*?\.worktrees\/[^/]+\//, '').replace(/^\/home\/anton\/projects\/[^/]+\//, '');
  if (/(^|\/)CLAUDE\.md$|(^|\/)AGENTS\.md$/.test(p)) return 'CLAUDE.md / AGENTS.md';
  if (/^docs\/plan\//.test(p)) return 'docs/plan';
  if (/^docs\/journal\/|JOURNAL\.md$/.test(p)) return 'docs/journal';
  if (/^docs\/area\//.test(p)) return 'docs/area';
  if (/^docs\/|README\.md$/.test(p)) return 'docs (other)';
  if (/\.claude\/skills\//.test(p)) return 'skills';
  if (/^symbiote\//.test(p) || /\/symbiote\/(threads|activity|hive|workspaces|reviews)\//.test(path)) return 'symbiote records';
  if (/\/(test|e2e|__snapshots__)\//.test(p) || /\.(test|spec)\.tsx?$/.test(p)) return 'tests';
  if (/\.(png|jpe?g|gif|webp)$/i.test(p)) return 'images';
  if (/^packages\/|^src\/|\.(ts|tsx|js|mjs|css|py)$/.test(p)) return 'source';
  if (/^\/tmp\/|tool-results|\.output$/.test(path)) return 'tool output files';
  return 'other files';
}

/** One category for any tool result. */
export function toolCategory(name, s = {}) {
  if (name === 'Bash') return 'Bash: ' + bashCategory(s.cmd ?? '');
  if (name === 'Read') return 'Read: ' + pathCategory(s.path ?? '');
  if (name === 'Grep' || name === 'Glob') return 'Grep / Glob';
  if (name === 'Edit' || name === 'Write' || name === 'NotebookEdit') return 'Edit / Write';
  if (name === 'Agent' || name === 'Task') return 'Agent (hand-back)';
  if (name === 'Skill') return 'Skill';
  if (name === 'WebFetch' || name === 'WebSearch') return 'Web';
  if (name.startsWith('mcp__symbiote__')) return 'Symbiote MCP';
  if (/^Task(Create|Update|List|Get|Stop|Output)$|^Monitor$/.test(name)) return 'Tasks / Monitor';
  if (/^Artifact/.test(name)) return 'Artifact';
  return 'other: ' + name;
}
