// V112c (decision 1167), V119: what was just said, on the wires of one side of the spine, in one
// row. Each as near its port as the others let it, in the ports' order, `CHIP_APART` apart, inside
// the row; when they do not fit, they fold to their icon — the faded first, then the oldest, holds
// last — and the newest keeps its words (cut to the room left as a last resort).
import { describe, expect, it } from 'vitest';
import {
  CHIP_APART,
  CHIP_FOLDED,
  chipWidth,
  packChips,
  wordsWidth,
  type ChipIn,
  type ChipPlaced,
  type ChipRow,
} from '../src/live/live-chips.js';

const chip = (key: string, anchor: number, over: Partial<ChipIn> = {}): ChipIn => ({
  key,
  anchor,
  words: 'Check passed',
  age: '12 s',
  newest: `2026-11-15T15:17:${String(10 + key.charCodeAt(0) - 97).padStart(2, '0')}.000Z`,
  holds: false,
  faded: false,
  ...over,
});
const row = (chips: ChipIn[], from = 0, to = 540): ChipRow => ({
  key: 'g',
  y: 300,
  from,
  to,
  chips,
});

/** Each placed chip's left and right edges, in x order. */
const spans = (placed: readonly ChipPlaced[]) =>
  [...placed].sort((p, q) => p.x - q.x).map((p) => [p.x - p.width / 2, p.x + p.width / 2] as const);

/** No two chips closer than `CHIP_APART`, every one inside the row. */
function problems(placed: readonly ChipPlaced[], r: ChipRow): string[] {
  const out: string[] = [];
  const s = spans(placed);
  s.forEach(([left, right], i) => {
    if (left < r.from - 0.01 || right > r.to + 0.01) out.push(`${i} outside`);
    const next = s[i + 1];
    if (next && next[0] - right < CHIP_APART - 0.01) out.push(`${i} touches ${i + 1}`);
  });
  return out;
}

describe('a chip’s width', () => {
  it('grows with its words and the text size', () => {
    expect(chipWidth('Pushed · 97ea058', '12 s')).toBeGreaterThan(chipWidth('Turn ended', '12 s'));
    expect(chipWidth('Turn ended', '12 s', 14)).toBeGreaterThan(
      chipWidth('Turn ended', '12 s', 13),
    );
    expect(chipWidth('Turn ended', '12 s', 13)).toBeGreaterThan(
      chipWidth('Turn ended', '12 s', 12),
    );
  });

  it('keeps the room its age takes while the age counts on: the row moves only when its form does', () => {
    expect(chipWidth('Turn ended', '9 s')).toBe(chipWidth('Turn ended', '59 s'));
    expect(chipWidth('Queued 2nd', '1:15')).toBe(chipWidth('Queued 2nd', '9:59'));
    expect(chipWidth('Queued 2nd', '10:00')).toBeGreaterThan(chipWidth('Queued 2nd', '9:59'));
  });

  it('is an icon’s alone when folded; with its words it has none (V119)', () => {
    expect(CHIP_FOLDED).toBe(24);
    // Its words, the gap and the age, 5 px of ground at each side, two to spare.
    expect(chipWidth('Turn ended', '12 s')).toBe(5 + wordsWidth('Turn ended') + 6 + 26 + 5 + 2);
  });
});

describe('a row of chips', () => {
  it('puts each chip on its port when they have room', () => {
    const r = row([chip('a', 100), chip('b', 340)]);
    const placed = packChips(r);
    expect(placed.map((p) => [p.key, p.x, p.folded])).toEqual([
      ['a', 100, false],
      ['b', 340, false],
    ]);
    expect(placed.every((p) => p.y === 300)).toBe(true);
  });

  it('spreads chips whose ports are 6 px apart, in their ports’ order, around them', () => {
    const r = row([chip('b', 266), chip('a', 260)]);
    const placed = packChips(r);
    expect(problems(placed, r)).toEqual([]);
    const [a, b] = ['a', 'b'].map((k) => placed.find((p) => p.key === k)!);
    expect(a!.x).toBeLessThan(b!.x);
    // As near their ports as the other lets each: their centre stays the ports'.
    expect((a!.x + b!.x) / 2).toBeCloseTo(263, 0);
  });

  it('keeps every chip inside its row', () => {
    const r = row([chip('a', 4), chip('b', 10), chip('c', 536)]);
    expect(problems(packChips(r), r)).toEqual([]);
  });

  it('folds the faded first, then the oldest; holds last; the newest keeps its words', () => {
    const words = 'Review passed: no defect proven';
    const w = chipWidth(words, '12 s');
    // Room for one with its words beside four icons, not two.
    const one = w + 4 * CHIP_FOLDED + 4 * CHIP_APART;
    expect(one + w - CHIP_FOLDED).toBeGreaterThan(one + 20);
    const r = row(
      [
        chip('a', 45, { words, newest: '2026-11-15T15:17:01.000Z', faded: true }),
        chip('b', 63, { words, newest: '2026-11-15T15:17:30.000Z' }),
        chip('c', 69, { words, newest: '2026-11-15T15:16:00.000Z', holds: true }),
        chip('d', 75, { words, newest: '2026-11-15T15:17:20.000Z' }),
        chip('e', 215, { words, newest: '2026-11-15T15:17:36.000Z' }),
      ],
      0,
      one + 10,
    );
    const placed = packChips(r);
    expect(problems(placed, r)).toEqual([]);
    const folded = Object.fromEntries(placed.map((p) => [p.key, p.folded]));
    expect(folded).toEqual({ a: true, b: true, c: true, d: true, e: false });
    const wider = row(r.chips, 0, 3 * w + 2 * CHIP_FOLDED + 4 * CHIP_APART + 10);
    const more = Object.fromEntries(packChips(wider).map((p) => [p.key, p.folded]));
    // Room for three: the faded and the oldest that holds nothing fold, the hold keeps its words.
    expect(more).toEqual({ a: true, b: false, c: false, d: true, e: false });
  });

  it('cuts the newest’s words to the room left when nothing else can fold', () => {
    const r = row(
      [
        chip('a', 100, { newest: '2026-11-15T15:17:01.000Z' }),
        chip('b', 120, {
          words: 'Review passed: no defect proven',
          newest: '2026-11-15T15:17:30.000Z',
        }),
      ],
      0,
      220,
    );
    const placed = packChips(r);
    expect(problems(placed, r)).toEqual([]);
    const b = placed.find((p) => p.key === 'b')!;
    expect(b.folded).toBe(false);
    expect(b.cut).toBeDefined();
    expect(b.width).toBeLessThanOrEqual(220 - CHIP_FOLDED - CHIP_APART);
  });

  it('folds the newest when less than two thirds of its words would show (V119)', () => {
    // On the line between two discs: "Label w…" says nothing its icon does not.
    const words = 'Label watch reads again';
    const alone = (width: number) => packChips(row([chip('a', 60, { words })], 0, width))[0]!;
    const w = chipWidth(words, '12 s');
    expect(alone(w)).toMatchObject({ folded: false });
    expect(alone(w - 30).cut).toBeDefined();
    expect(alone(w - 60)).toMatchObject({ folded: true, width: CHIP_FOLDED });
  });

  it('folds even the newest when its words would have no room', () => {
    const r = row([chip('a', 30), chip('b', 40), chip('c', 50)], 0, 90);
    const placed = packChips(r);
    expect(problems(placed, r)).toEqual([]);
    expect(placed.every((p) => p.folded)).toBe(true);
  });

  it('gives the same row for the same chips in another order', () => {
    const chips = [chip('a', 60), chip('b', 66), chip('c', 300)];
    expect(packChips(row(chips))).toEqual(packChips(row([...chips].reverse())));
  });
});
