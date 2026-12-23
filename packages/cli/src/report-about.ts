// What a report says first, in prose (V119, decision 1268): the Overview shows it under the workspace's
// name, so that the person knows what a plan or an answer is about before opening it. Pure.

/** Longest words of a report the list carries besides its first line: about three lines of them. */
const ABOUT = 400;

const HEADING = /^#{1,6}\s/;
/** A line that is a heading in all but its mark: bold, alone. */
const BOLD_LINE = /^(\*\*|__)[^*_]+\1:?$/;
const RULE = /^([-*_])(\s*\1){2,}$/;
const FENCE = /^(`{3,}|~{3,})/;
const ITEM = /^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/;

/** A paragraph, one string, or a list, one for each item. */
interface Block {
  list: boolean;
  lines: string[];
}

/** Sentences one after the other; one without an end gets it. */
function joined(parts: readonly string[]): string {
  return parts.reduce((said, part, i) => {
    if (i === 0) return part;
    if (/[.!?:;,]$/.test(said)) return `${said} ${part}`;
    return `${said}${/^[a-z]/.test(part) ? ';' : '.'} ${part}`;
  }, '');
}

/** A text's paragraphs and lists; its headings, rules, tables and code are left out. */
function* blocksOf(text: string): Generator<Block> {
  let block: Block | null = null;
  let fence: string | null = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/^(>\s?)+/, '');
    if (fence !== null) {
      if (line.startsWith(fence)) fence = null;
      continue;
    }
    fence = FENCE.exec(line)?.[1] ?? null;
    const between: boolean =
      fence !== null ||
      line === '' ||
      line.startsWith('|') ||
      HEADING.test(line) ||
      RULE.test(line) ||
      (BOLD_LINE.test(line) && !block);
    const list: boolean = !between && ITEM.test(line);
    if (block && (between || (list && !block.list))) {
      yield block;
      block = null;
    }
    if (between) continue;
    if (list) (block ??= { list, lines: [] }).lines.push(line.replace(ITEM, ''));
    else if (!block) block = { list, lines: [line] };
    else {
      // The paragraph's next line, or a sentence under an item.
      const last = block.lines.pop() ?? '';
      block.lines.push(block.list ? joined([last, line]) : `${last} ${line}`);
    }
  }
  if (block) yield block;
}

/**
 * A report's first words of prose: its first paragraph, which goes on into what follows when it ends on
 * a colon, or its first list's items as sentences. Markdown within a line is kept as written. Cut at a
 * word near `max`; none when the report has no prose.
 */
export function reportAbout(text: string, max = ABOUT): string | undefined {
  const parts: string[] = [];
  let before: Block | undefined;
  for (const block of blocksOf(text)) {
    // Items a blank line apart are one list.
    const goesOn = before && (parts.at(-1)?.endsWith(':') || (before.list && block.list));
    if (before && !goesOn) break;
    parts.push(...block.lines);
    before = block;
  }
  if (!before) return undefined;
  const said = joined(parts);
  const whole = before.list && !/[.!?:;,]$/.test(said) ? `${said}.` : said;
  if (whole.length <= max) return whole;
  const cut = whole.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max / 2)).trimEnd()}…`;
}
