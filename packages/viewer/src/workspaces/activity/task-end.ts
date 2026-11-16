// A background task's end (V111, decision 1135), as Claude Code tells it in a
// `<task-notification>` prompt: the call that started it, how it ended, what it was, every value
// with its HTML entities decoded (Claude Code writes `&gt;` and `&amp;` into its summary); and its
// words: the command's own description first, never the raw summary. Pure.

/** A `<task-notification>` read. */
export interface TaskEnd {
  /** A command run in the background, a monitor's event or its stream's end, a subagent, an MCP
   * tool's task, or a summary of another shape. */
  what: 'command' | 'monitor' | 'monitor-end' | 'agent' | 'mcp' | 'other';
  /** The call that started it (`tool-use-id`), when named. */
  call?: string;
  /** `completed`, `failed`, `killed`…; absent when not given (a monitor's event). */
  status?: string;
  exit?: number;
  /** What Claude Code quoted: the command's description or its whole text, a monitor's name, a
   * subagent's task; an MCP task's server and tool. */
  subject?: string;
  /** Claude Code's whole summary. */
  said: string;
  /** A monitor's event. */
  event?: string;
  /** Where its output was written. */
  output?: string;
}

const NAMED: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

/** Text with its HTML entities decoded, once: `&gt;`, `&amp;`, `&#39;`, `&#x2014;`. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name.startsWith('#')) {
      const hex = name[1] === 'x' || name[1] === 'X';
      const code = hex ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED[name.toLowerCase()] ?? whole;
  });
}

/** A tag's text, or undefined. */
const tag = (text: string, name: string) =>
  new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(text)?.[1];

const COMMAND = /^Background command "([\s\S]*)" (completed|failed)\b[\s\S]*?exit code (-?\d+)/;
const MONITOR = /^Monitor event: "([\s\S]*)"$/;
const MONITOR_END = /^Monitor "([\s\S]*)" stream ended$/;
const AGENT = /^Agent "([\s\S]*)" (finished|was stopped)/;
const MCP = /^MCP task \S+ \(([^/)]+)\/([^)]+)\) (\w+)/;

/** A `<task-notification>` read; null for any other text. */
export function taskEnd(text: string): TaskEnd | null {
  if (!text.trimStart().startsWith('<task-notification>')) return null;
  const said = decodeEntities((tag(text, 'summary') ?? '').trim());
  const call = tag(text, 'tool-use-id')?.trim();
  const given = tag(text, 'status')?.trim();
  const output = tag(text, 'output-file')?.trim();
  const event = tag(text, 'event');
  const base = {
    said,
    ...(call ? { call } : {}),
    ...(given ? { status: given } : {}),
    ...(output ? { output: decodeEntities(output) } : {}),
    ...(event !== undefined ? { event: decodeEntities(event.trim()) } : {}),
  };
  const command = COMMAND.exec(said);
  if (command) {
    return {
      ...base,
      what: 'command',
      subject: command[1] ?? '',
      exit: Number(command[3]),
      ...(given ? {} : { status: command[2] ?? '' }),
    };
  }
  const monitor = MONITOR.exec(said);
  if (monitor) return { ...base, what: 'monitor', subject: monitor[1] ?? '' };
  const ended = MONITOR_END.exec(said);
  if (ended) return { ...base, what: 'monitor-end', subject: ended[1] ?? '' };
  const agent = AGENT.exec(said);
  if (agent) {
    const stopped = agent[2] === 'was stopped' && !given ? { status: 'killed' } : {};
    return { ...base, what: 'agent', subject: agent[1] ?? '', ...stopped };
  }
  const mcp = MCP.exec(said);
  if (mcp) {
    return {
      ...base,
      what: 'mcp',
      subject: `${mcp[1] ?? ''} · ${mcp[2] ?? ''}`,
      ...(given ? {} : { status: mcp[3] ?? '' }),
    };
  }
  return { ...base, what: 'other' };
}

/** How it ended: passed (completed, exit 0), failed (or another exit), stopped, or none to say. */
export function taskOutcome(task: TaskEnd): 'ok' | 'failed' | 'stopped' | null {
  if (task.status === 'killed' || task.status === 'stopped') return 'stopped';
  if (task.status === 'failed' || (task.exit !== undefined && task.exit !== 0)) return 'failed';
  if (task.status === 'completed' || task.exit === 0) return 'ok';
  return null;
}

const firstLine = (text: string) =>
  (text.split('\n').find((line) => line.trim() !== '') ?? '').trim();

/** Claude Code quotes a Bash call's description when it has one: a short line of words. */
const reads = (subject: string) =>
  !subject.includes('\n') && subject.length <= 80 && !/[|&;<>$`=\\]|^\S*\//.test(subject);

/**
 * Its line: the command's own description (the agent's words for its call, as Activity records
 * them), else what Claude Code quoted when it reads as words, else "Background command" and the
 * command's first line as code; a monitor, a subagent, an MCP task by their own words.
 */
export function taskWords(task: TaskEnd, about?: string): { text: string; code?: string } {
  const subject = task.subject ?? '';
  switch (task.what) {
    case 'command':
      if (about) return { text: about };
      return reads(subject)
        ? { text: subject }
        : { text: 'Background command', code: firstLine(subject) };
    case 'monitor':
      return { text: `Monitor: ${firstLine(subject)}` };
    case 'monitor-end':
      return { text: `Monitor ended: ${firstLine(subject)}` };
    case 'agent':
      return { text: `Subagent: ${firstLine(subject)}` };
    case 'mcp':
      return { text: `MCP: ${subject}` };
    default:
      return { text: firstLine(task.said) || 'A background task ended' };
  }
}
