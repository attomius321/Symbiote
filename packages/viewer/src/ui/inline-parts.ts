// An agent's words in a line of the page (V119): Markdown within a line, without the lexer the thread
// loads for its documents. Pure.

export interface InlinePart {
  text: string;
  code: boolean;
}

/** Bold and links as the words they show. */
const plain = (text: string) =>
  text.replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1').replace(/(\*\*|__)(?=\S)(.+?)\1/g, '$2');

const escaped = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * `text` in parts: what is in backticks, and each of `names` where it stands alone, as code; the rest as
 * words, bold and links as what they show.
 */
export function inlineParts(text: string, names: readonly string[] = []): InlinePart[] {
  const parts: InlinePart[] = [];
  const add = (text: string, code: boolean) => {
    if (text === '') return;
    const last = parts.at(-1);
    if (last && last.code === code) last.text += text;
    else parts.push({ text, code });
  };
  const known = [...new Set(names)]
    .filter((name) => name !== '')
    .sort((a, b) => b.length - a.length);
  const named =
    known.length > 0
      ? new RegExp(`(?<![\\w$.])(${known.map(escaped).join('|')})(?![\\w$])`, 'g')
      : null;
  const words = (said: string) => {
    if (!named) return add(said, false);
    let at = 0;
    for (const match of said.matchAll(named)) {
      add(said.slice(at, match.index), false);
      add(match[0], true);
      at = match.index + match[0].length;
    }
    add(said.slice(at), false);
  };
  const ticked = text.split('`');
  // A backtick without its pair is a sign like any other.
  const lone = ticked.length % 2 === 0;
  ticked.forEach((piece, i) => {
    if (lone && i === ticked.length - 1) words(plain(`\`${piece}`));
    else if (i % 2 === 1) add(piece, true);
    else words(plain(piece));
  });
  return parts;
}
