// What was just said, on Live's wires (V112c, decision 1167; no pill and no icon beside the words
// since V119): its words and how long ago, where its line meets its participant. Those of one side of
// the spine share a row; two participants' stand between them. Each goes as near its line as the
// others let it, in the lines' order, `CHIP_APART` apart, inside its row. When they do not fit, they
// fold to an icon (their words in the hover card): the faded first, then the oldest; the newest
// keeps its words, cut to the room left as a last resort. One alone in its row is whole or not
// drawn. Pure: the words' widths come from Inter's advances, measured at the three caption sizes
// Settings' text size gives.
const round2 = (v: number) => Math.round(v * 100) / 100;

/** What a chip carries into its row. */
export interface ChipIn {
  /** Its route's key. */
  key: string;
  /** Where its line meets its participant (or the middle of one between two). */
  anchor: number;
  words: string;
  /** Its age's words now ("12 s", "1:15"): only their form counts (`chipWidth`). */
  age: string;
  /** Its wire's `at`: the older fold first. */
  at: string;
  faded: boolean;
}

/** A row of chips: their common centre line and the span they must stay in. */
export interface ChipRow {
  key: string;
  y: number;
  from: number;
  to: number;
  chips: ChipIn[];
}

export interface ChipPlaced {
  key: string;
  /** Its centre. */
  x: number;
  y: number;
  width: number;
  /** Its icon alone. */
  folded: boolean;
  /** The width its words may take, when they are cut to it. */
  cut?: number;
}

/** Two chips' least distance; a folded chip's width: its icon and the ground around it. */
export const CHIP_APART = 8;
export const CHIP_FOLDED = 24;
/** The ground at each side of a chip's words, and the gap before its age. */
const CHROME = 5 + 5;
const AGE_GAP = 6;
/** Words cut under this, or to less than this share, would say nothing: the chip folds instead. */
const LEAST_WORDS = 40;
const LEAST_SHARE = 2 / 3;

/**
 * Inter's advances for ' ' to '~', then `· ’ … → −`, a no-break space, `— –`, at weight 500 (a
 * chip's words) and the caption's 12, 13 and 14 px. Chromium lays letters out in whole pixels in a
 * headless browser, in fractions in the app and on a Mac: each is the wider of the two, to a tenth.
 * Measured with a span of 20 of each character (V112c and V119 journals); a string's width is their
 * sum, or a pixel or two under it.
 */
const EXTRA = ['·', '’', '…', '→', '−', ' ', '—', '–'];
const ADVANCES: Record<number, readonly number[]> = {
  12: [
    3.2, 4, 6, 8, 8, 12, 8, 4, 4.5, 4.5, 6.3, 8.1, 4, 6, 4, 4.5, 8, 5, 7.4, 8, 8, 7.3, 8, 7.1, 8, 8,
    4, 4, 8.1, 8.1, 8.1, 6.4, 12, 9, 8, 9, 9, 7.3, 7.1, 9, 9, 3.3, 7, 8.3, 7, 11, 9.1, 9.2, 8, 9.3,
    8, 8, 8, 9, 9, 12.4, 8.5, 8.4, 8, 4.5, 3.9, 4.5, 6, 6, 4.1, 7, 7.5, 7, 7.5, 7.1, 5, 7.5, 7.3,
    3.1, 3.1, 7, 3.1, 11, 7.3, 7.3, 7.5, 7.5, 5, 6.5, 4.1, 7.3, 7, 10, 7, 7, 7, 5.3, 4.2, 5.3, 8.1,
    4, 3.4, 11, 8, 8.1, 3.2, 12, 6,
  ],
  13: [
    3.5, 4, 6.5, 8.4, 8.4, 13, 9, 4.1, 5, 5, 7, 9, 4, 6.1, 4, 5, 8.4, 5.4, 8.1, 8.2, 9, 8, 8.2, 7.7,
    8.2, 8.2, 4, 4.2, 9, 9, 9, 7, 13, 9.4, 9, 10, 9.4, 8, 8, 10, 10, 4, 7.5, 9, 7.4, 12, 10, 10,
    8.4, 10, 8.5, 8.4, 8.5, 10, 9.4, 13.4, 9.2, 9.1, 8.4, 5, 4.3, 5, 6.2, 6.1, 4.4, 7.4, 8.1, 8,
    8.1, 8, 4.5, 8.1, 8, 3.3, 3.3, 7.3, 3.3, 12, 8, 8, 8.1, 8.1, 5.2, 7.1, 4.4, 8, 7.5, 11, 7.3,
    7.5, 7.3, 6, 5, 6, 9, 4, 4, 12, 9, 9, 3.5, 13, 7,
  ],
  14: [
    4, 4.3, 7, 9, 9.1, 14, 9.2, 4.4, 5.2, 5.2, 7.3, 9.4, 4.3, 6.5, 4.3, 5.2, 9.1, 6, 9, 9, 9.2, 8.5,
    9, 8.3, 9, 9, 4.3, 4.5, 9.4, 9.4, 9.4, 7.4, 14, 10.2, 9.2, 10.3, 10.2, 8.5, 8.3, 10.5, 10.5, 4,
    8.1, 10, 8, 13, 11, 11, 9, 11, 9.1, 9.1, 9.2, 10.4, 10.2, 14.4, 10, 10, 9, 5.2, 4.6, 5.2, 7,
    6.5, 5, 8, 9, 8.1, 9, 8.3, 4.8, 9, 8.5, 4, 4, 8, 4, 12.5, 8.5, 8.5, 9, 9, 5.6, 8, 5, 8.5, 8.1,
    12, 8, 8.1, 8, 6.2, 5, 6.2, 9.4, 4.3, 4, 13, 9, 9.4, 4, 14, 7,
  ],
};
/** An age's characters at weight 400 with tabular figures: a digit, the space, ':', 's'. */
const AGE: Record<number, { digit: number; space: number; colon: number; s: number }> = {
  12: { digit: 8, space: 3.3, colon: 3.3, s: 6.4 },
  13: { digit: 8.5, space: 3.5, colon: 3.5, s: 7 },
  14: { digit: 9.1, space: 4, colon: 4, s: 7.4 },
};

const sizeOf = (size: number) => (size <= 12 ? 12 : size >= 14 ? 14 : 13);

/** The words' width in px at the caption size `size`; a character past the table counts an em. */
export function wordsWidth(words: string, size = 13): number {
  const table = ADVANCES[sizeOf(size)]!;
  let width = 0;
  for (const char of words) {
    const code = char.codePointAt(0) ?? 0;
    const extra = EXTRA.indexOf(char);
    width +=
      code >= 32 && code <= 126
        ? (table[code - 32] ?? size)
        : extra >= 0
          ? (table[95 + extra] ?? size)
          : size;
  }
  return width;
}

/**
 * The age's width as the row keeps it: its digits counted as two at least while it counts seconds,
 * so the row moves only when the age's form changes ("59 s" to "1:00", "9:59" to "10:00").
 */
function ageWidth(age: string, size: number): number {
  if (!age) return 0;
  const a = AGE[sizeOf(size)]!;
  const seconds = /^\d+ s$/.test(age);
  const digits = Math.max(seconds ? 2 : 0, (age.match(/\d/g) ?? []).length);
  const colons = (age.match(/:/g) ?? []).length;
  return digits * a.digit + colons * a.colon + (seconds ? a.space + a.s : 0);
}

/** A chip's width with its words, at the caption size `size`, a few pixels over Chromium's. */
export function chipWidth(words: string, age: string, size = 13): number {
  const aged = ageWidth(age, size);
  return Math.ceil(CHROME + wordsWidth(words, size) + (aged ? AGE_GAP + aged : 0) + 2);
}

/**
 * Centres for chips of `widths` in their anchors' order, each as near its anchor as the others
 * let it (least squares), `CHIP_APART` apart, inside `from`–`to`: shifted by the room each takes,
 * the centres must not decrease, which is an isotonic regression (pool adjacent violators); then
 * the span clamps them, all alike.
 */
function centres(anchors: number[], widths: number[], from: number, to: number): number[] {
  const n = anchors.length;
  const offset: number[] = [0];
  for (let i = 1; i < n; i++)
    offset.push(offset[i - 1]! + (widths[i - 1]! + widths[i]!) / 2 + CHIP_APART);
  const blocks: { sum: number; count: number }[] = [];
  for (let i = 0; i < n; i++) {
    blocks.push({ sum: anchors[i]! - offset[i]!, count: 1 });
    while (blocks.length > 1) {
      const last = blocks[blocks.length - 1]!;
      const before = blocks[blocks.length - 2]!;
      if (before.sum / before.count <= last.sum / last.count) break;
      blocks.pop();
      before.sum += last.sum;
      before.count += last.count;
    }
  }
  const lo = from + widths[0]! / 2;
  const hi = to - widths[n - 1]! / 2 - offset[n - 1]!;
  const out: number[] = [];
  for (const block of blocks) {
    const at = Math.min(Math.max(block.sum / block.count, lo), Math.max(lo, hi));
    for (let k = 0; k < block.count; k++) out.push(round2(at + offset[out.length]!));
  }
  return out;
}

/** A row's chips placed, in their anchors' order: see the file's head. */
export function packChips(row: ChipRow, size = 13): ChipPlaced[] {
  const chips = [...row.chips].sort((p, q) => p.anchor - q.anchor || p.key.localeCompare(q.key));
  if (chips.length === 0) return [];
  const room = row.to - row.from;
  const full = chips.map((c) => chipWidth(c.words, c.age, size));
  // Alone on its line — between two discs —, whole or not there: an icon tells one from another
  // (V119). The line has its colour, and the hover card its words.
  if (chips.length === 1 && full[0]! > room) return [];
  const widths = [...full];
  const folded = chips.map(() => false);
  const need = () => widths.reduce((sum, w) => sum + w, 0) + CHIP_APART * (chips.length - 1);
  const byAge = (i: number, j: number) =>
    chips[i]!.at.localeCompare(chips[j]!.at) || chips[i]!.key.localeCompare(chips[j]!.key);
  const order = chips.map((_, i) => i).sort(byAge);
  const newest = order[order.length - 1]!;
  const rank = (i: number) => (chips[i]!.faded ? 0 : 1);
  const folds = order.filter((i) => i !== newest).sort((i, j) => rank(i) - rank(j) || byAge(i, j));
  for (const i of folds) {
    if (need() <= room) break;
    widths[i] = CHIP_FOLDED;
    folded[i] = true;
  }
  let cut: number | undefined;
  if (need() > room) {
    const c = chips[newest]!;
    const whole = wordsWidth(c.words, size);
    const words = whole - (need() - room);
    if (words - 2 >= Math.max(LEAST_WORDS, LEAST_SHARE * whole)) {
      cut = Math.floor(words - 2);
      widths[newest] = full[newest]! - (need() - room);
    } else {
      widths[newest] = CHIP_FOLDED;
      folded[newest] = true;
    }
  }
  const xs = centres(
    chips.map((c) => c.anchor),
    widths,
    row.from,
    row.to,
  );
  return chips.map((c, i) => ({
    key: c.key,
    x: xs[i]!,
    y: row.y,
    width: widths[i]!,
    folded: folded[i]!,
    ...(i === newest && cut !== undefined ? { cut } : {}),
  }));
}
