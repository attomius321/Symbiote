// The check as Settings' Checks page edits it (fix/settings-page): pure, the server's own rules
// (`packages/cli/src/check-setting.ts`) said before a save.

/** The most commands a check takes, and the longest command, as `symbiote view` takes them. */
export const MAX_COMMANDS = 20;
export const MAX_COMMAND_LENGTH = 1_000;

/** The commands as they are saved: each trimmed, the empty rows dropped. */
export const cleanCommands = (commands: readonly string[]): string[] =>
  commands.map((c) => c.trim()).filter((c) => c !== '');

/** Why the server would refuse `commands` as the check, or null. */
export function checksProblem(commands: readonly string[]): string | null {
  const kept = cleanCommands(commands);
  if (kept.length === 0) {
    return 'At least one command: or Reset, for the check Symbiote finds.';
  }
  if (kept.length > MAX_COMMANDS) return `At most ${MAX_COMMANDS} commands (${kept.length}).`;
  if (kept.some((c) => /[\r\n]/.test(c))) return 'Each command on one line.';
  if (kept.some((c) => c.length > MAX_COMMAND_LENGTH)) {
    return `Each command at most ${MAX_COMMAND_LENGTH.toLocaleString('en-US')} characters.`;
  }
  return null;
}

/** Whether the draft would change the saved commands (`undefined`: none set). */
export function checksEdited(
  saved: readonly string[] | undefined,
  draft: readonly string[] | undefined,
): boolean {
  if (draft === undefined) return false;
  const next = cleanCommands(draft);
  const now = saved ?? [];
  return next.length !== now.length || next.some((c, i) => c !== now[i]);
}

/** The commands with the one at `from` in the place of the one at `to`; none past an end. */
export function movedTo(commands: readonly string[], from: number, to: number): string[] {
  const next = [...commands];
  const [moved, other] = [next[from], next[to]];
  if (moved === undefined || other === undefined) return next;
  next[from] = other;
  next[to] = moved;
  return next;
}

/** The longest command a button says whole. */
const SHORT = 32;

/** The button that puts the project's own check in the list: by its one command, else how many. */
export function foundButton(commands: readonly string[]): string {
  const [only = ''] = commands;
  if (commands.length > 1) return `Use These ${commands.length} Commands`;
  return only.length <= SHORT ? `Use ${only}` : 'Use This Command';
}
