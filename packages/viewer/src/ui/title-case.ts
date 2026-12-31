/** Words that stay small inside a name in title case. */
const SMALL = new Set(['a', 'an', 'and', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to']);

/** A name as a Mac's sidebar and menus write it (V119): "Changes or Comments"; a file's stays its path. */
export function titleCase(name: string): string {
  if (name.includes('/')) return name;
  return name
    .split(' ')
    .map((word, i, all) =>
      i > 0 && i < all.length - 1 && SMALL.has(word)
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ');
}

/** A line of its own opens with a capital. */
export const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
