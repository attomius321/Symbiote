import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BAND, intoBand } from '../src/shell/background-picture.js';

const SRC = new URL('../src/', import.meta.url);

/** Every file under src/, in its folders too, whose path matches: [path, text]. */
function sources(path: RegExp): [string, string][] {
  return readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => path.test(file))
    .sort()
    .map((file) => [file, readFileSync(new URL(file, SRC), 'utf8')]);
}

// Every stylesheet is read: a rule in any of them is held to the guards below.
const css = sources(/\.css$/)
  .map(([, text]) => text)
  .join('\n');
const withoutNotes = css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Every innermost rule of the stylesheet (inside @media too): its selector and its body. */
const rules = [...withoutNotes.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selector: m[1]!.trim(),
  body: m[2]!,
}));

type Tokens = Map<string, string>;

/** The custom properties of each block whose selector is exactly `selector`, the last one winning. */
function tokens(selector: string): Tokens {
  const wanted = selector.replace(/\s+/g, ' ');
  const found = rules.filter((rule) => rule.selector.replace(/\s+/g, ' ') === wanted);
  if (found.length === 0) throw new Error(`no block ${selector}`);
  return new Map(
    found.flatMap((rule) =>
      [...rule.body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(
        (m) => [m[1]!, m[2]!.replace(/\s+/g, ' ').trim()] as const,
      ),
    ),
  );
}

const DARK = ":root, :root[data-theme='dark'], .hive-ink";
const LIGHT = ":root[data-theme='light']";
const ACCENTS = ['blue', 'purple', 'pink', 'red', 'orange', 'green', 'graphite'] as const;

/** The tokens in force in a theme, a material and an accent: the cascade of the blocks. */
function theme({
  light = false,
  glass = false,
  pane = false,
  accent = 'blue',
}: {
  light?: boolean;
  glass?: boolean;
  /** On a pane of glass (the sidebar, the toolbar, the inspector, what opens), not on the page. */
  pane?: boolean;
  accent?: (typeof ACCENTS)[number];
}): Tokens {
  const layers = [tokens(':root'), tokens(DARK)];
  if (light) layers.push(tokens(LIGHT));
  if (accent !== 'blue') {
    layers.push(tokens(`:root[data-accent='${accent}'], :root[data-accent='${accent}'] .hive-ink`));
    if (light) layers.push(tokens(`:root[data-theme='light'][data-accent='${accent}']`));
  }
  if (glass) {
    layers.push(tokens(':root[data-glass]'));
    if (light) layers.push(tokens(":root[data-glass][data-theme='light']"));
  }
  const root: Tokens = new Map(layers.flatMap((layer) => [...layer]));
  if (!pane) return root;
  // A token that names another took its value on the root: a pane that changes the one does not
  // change the other.
  const panes = ':is(.sidenav, .page-head, .inspector, .git-details, .over)';
  const own = [tokens(`:root[data-glass] ${panes}`)];
  if (light) own.push(tokens(`:root[data-glass][data-theme='light'] ${panes}`));
  return new Map([
    ...[...root].map(([name, value]) => [name, settled(root, value)] as const),
    ...own.flatMap((layer) => [...layer]),
  ]);
}

/** A token's value with every token it names replaced by that one's; the slider's stays a name. */
function settled(all: Tokens, value: string): string {
  return value.replace(/var\((--[\w-]+)\)/g, (said, name: string) => {
    const named = name === '--g' ? undefined : all.get(name);
    return named === undefined ? said : settled(all, named);
  });
}

type Rgba = [number, number, number, number];

/** A colour of the tokens as red, green, blue and alpha: hex, `rgb(…)`, `var()`, a mix with #fff or #000. */
function colour(all: Tokens, value: string, g = 0.3): Rgba {
  const text = value.trim();
  const named = /^var\((--[\w-]+)\)$/.exec(text);
  if (named) {
    const next = all.get(named[1]!);
    if (next === undefined) throw new Error(`no token ${named[1]}`);
    return colour(all, next, g);
  }
  const mix = /^color-mix\(in srgb, (.+) (\d+)%, (#[0-9a-f]+|transparent|var\(--[\w-]+\))\)$/.exec(
    text,
  );
  if (mix) {
    const share = Number(mix[2]) / 100;
    const front = colour(all, mix[1]!, g);
    if (mix[3] === 'transparent') return [front[0], front[1], front[2], front[3] * share];
    const back = colour(all, mix[3]!, g);
    return [0, 1, 2, 3].map((i) => front[i]! * share + back[i]! * (1 - share)) as Rgba;
  }
  const hex = /^#([0-9a-f]{3,8})$/i.exec(text)?.[1];
  if (hex) {
    const full = hex.length < 5 ? [...hex].map((c) => c + c).join('') : hex;
    const at = (i: number) => Number.parseInt(full.slice(i, i + 2), 16);
    return [at(0), at(2), at(4), full.length === 8 ? at(6) / 255 : 1];
  }
  const rgb = /^rgb\((\d+) (\d+) (\d+)(?: \/ (.+))?\)$/.exec(text);
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), rgb[4] ? amount(rgb[4], g) : 1];
  }
  throw new Error(`not a colour: ${text}`);
}

/** An alpha: a number, a share, or `max()`/`calc()` of the glass's slider `--g`. */
function amount(text: string, g: number): number {
  const sum = (part: string) => {
    const m = /^([\d.]+)(?: \+ ([\d.]+) \* var\(--g\))?$/.exec(part.trim());
    if (!m) throw new Error(`not an amount: ${part}`);
    return Number(m[1]) + Number(m[2] ?? 0) * g;
  };
  const inner = /^(max|calc)\((.+)\)$/.exec(text.trim());
  if (inner) return Math.max(...inner[2]!.split(/,(?![^(]*\))/).map(sum));
  return text.endsWith('%') ? Number.parseFloat(text) / 100 : sum(text);
}

/** `front` laid over an opaque `back`. */
const over = (front: Rgba, back: Rgba): Rgba =>
  [0, 1, 2, 3].map((i) => (i === 3 ? 1 : front[i]! * front[3] + back[i]! * (1 - front[3]))) as Rgba;

/** WCAG 2's relative luminance. */
function luminance([r, g, b]: Rgba): number {
  const [x, y, z] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}

/** WCAG 2's contrast ratio of two opaque colours. */
function contrast(a: Rgba, b: Rgba): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** Read as text: 4.5:1. */
const WORDS = [
  '--text',
  '--muted',
  '--accent',
  '--you',
  '--ok',
  '--error',
  '--warning',
  '--run',
  // The lines a change adds and takes away, counted; "Edited" and "Moved" at a symbol's name.
  '--added',
  '--removed',
  '--modified',
  '--moved',
];
/** Told by shape and place: 3:1. */
const MARKS = ['--accent-mark', '--focus', '--faint', '--context', '--info'];
const LANES = ['--lane-1', '--lane-2', '--lane-3', '--lane-4', '--lane-5', '--lane-6'];
/** The kinds of work, a colour each (V74, decisions 528, 530): an icon's, a raw event's source. */
const PHASES = [
  '--phase-explore',
  '--phase-implement',
  '--phase-docs',
  '--phase-test',
  '--phase-visual',
  '--phase-debug',
  '--phase-git',
  '--phase-web',
  '--phase-symbiote',
];

/** Each of `fronts` under `min` on a ground, as "front on ground: ratio". */
function under(all: Tokens, fronts: string[], grounds: [string, Rgba][], min: number, g = 0.3) {
  return fronts.flatMap((front) =>
    grounds.flatMap(([name, back]) => {
      const ink = colour(all, `var(${front})`, g);
      const ratio = contrast(over(ink, back), back);
      return ratio < min ? [`${front} on ${name}: ${ratio.toFixed(2)}`] : [];
    }),
  );
}

const THEMES = [
  ['dark', false],
  ['light', true],
] as const;

describe('the tokens (V29b, V119)', () => {
  it('name the same roles in both themes', () => {
    const dark = tokens(DARK);
    expect([...tokens(LIGHT).keys()].filter((name) => !dark.has(name))).toEqual([]);
    // What the light theme leaves out is the same in both: said here, so a new one is a choice.
    expect([...dark.keys()].filter((name) => !tokens(LIGHT).has(name)).sort()).toEqual([
      '--primary',
      '--primary-text',
    ]);
  });

  // V119 (decision 1256): the system's greys, no tint: red, green and blue within 6 of each other.
  it('are neutral greys', () => {
    const tinted = THEMES.flatMap(([name, light]) => {
      const all = theme({ light });
      return [
        '--bg',
        '--side',
        '--toolbar',
        '--inspector',
        '--raised',
        '--menu',
        '--text',
        '--muted',
      ]
        .map((token) => [token, colour(all, `var(${token})`)] as const)
        .filter(([, [r, g, b]]) => Math.max(r, g, b) - Math.min(r, g, b) > 7)
        .map(([token]) => `${name} ${token}`);
    });
    expect(tinted).toEqual([]);
  });

  for (const [name, light] of THEMES) {
    describe(`solid, ${name}`, () => {
      const all = theme({ light });
      const on = (token: string, back: Rgba) => over(colour(all, `var(${token})`), back);
      const page = colour(all, 'var(--bg)');
      const plain = ['--bg', '--side', '--toolbar', '--inspector', '--raised', '--menu'].map(
        (token) => [token, on(token, page)] as [string, Rgba],
      );
      // A row picked or under the pointer, on what it lies on.
      const washed = plain.map(
        ([token, back]) => [`a picked row on ${token}`, on('--selected', back)] as [string, Rgba],
      );

      it('gives words 4.5:1 on every ground, on a picked row too', () => {
        expect(under(all, WORDS, plain, 4.5)).toEqual([]);
        expect(under(all, ['--text', '--muted-on'], washed, 4.5)).toEqual([]);
        expect(under(all, PHASES, [['--bg', page]], 4.5)).toEqual([]);
        // A button's: a destructive one's are red.
        const buttons = plain.map(
          ([token, back]) => [`a button on ${token}`, on('--control', back)] as [string, Rgba],
        );
        expect(under(all, ['--text', '--error-on'], buttons, 4.5)).toEqual([]);
      });

      it('gives signs, edges and the focus 3:1', () => {
        expect(under(all, MARKS, plain, 3)).toEqual([]);
        expect(under(all, ['--edge'], plain, 3)).toEqual([]);
        expect(under(all, LANES, [['--bg', page]], 3)).toEqual([]);
        expect(under(all, PHASES, plain, 3)).toEqual([]);
      });

      it('writes a diff’s syntax at 4.5:1, on its changed lines too', () => {
        const syntax = [...all.keys()].filter((token) => token.startsWith('--syntax-'));
        expect(syntax.length).toBeGreaterThan(4);
        const lines: [string, Rgba][] = ['--added-ground', '--removed-ground'].map((token) => [
          token,
          on(token, page),
        ]);
        expect(under(all, syntax, [['--bg', page], ...lines], 4.5)).toEqual([]);
      });

      // The Monitor's sizes (decision 1256): grey, then one hue in three steps, each further from grey.
      it('writes on the Monitor’s steps at 4.5:1, each step further from the usual one', () => {
        const steps = ['--heat-0', '--heat-1', '--heat-2', '--heat-3'].map(
          (token) => [token, colour(all, `var(${token})`)] as [string, Rgba],
        );
        expect(under(all, ['--text'], steps.slice(0, 3), 4.5)).toEqual([]);
        expect(under(all, ['--heat-ink'], steps.slice(3), 4.5)).toEqual([]);
        const apart = steps.map(([, step]) => contrast(step, steps[0]![1]));
        expect(apart).toEqual([...apart].sort((a, b) => a - b));
      });

      it('draws a tooltip’s words and keys at 4.5:1, its dots at 3:1', () => {
        const tip: [string, Rgba][] = [['--tip-bg', on('--tip-bg', page)]];
        expect(under(all, ['--tip-text', '--tip-muted'], tip, 4.5)).toEqual([]);
        expect(
          under(all, ['--tip-key-text'], [['--tip-key', on('--tip-key', tip[0]![1])]], 4.5),
        ).toEqual([]);
        expect(under(all, ['--tip-ok', '--tip-bad', '--tip-warn', '--tip-info'], tip, 3)).toEqual(
          [],
        );
      });
    });
  }

  // V119 (decision 1256): the accent is the person's to pick, as in the Mac's settings, in Hive mode
  // too (decision 1294).
  for (const accent of ACCENTS) {
    it(`${accent}: white words on it at 4.5:1, its own words 4.5:1, its marks 3:1, both themes`, () => {
      const low = THEMES.flatMap(([name, light]) => {
        const all = theme({ light, accent });
        const page = colour(all, 'var(--bg)');
        const grounds = ['--bg', '--side', '--toolbar', '--inspector', '--raised', '--menu'].map(
          (token) => [token, over(colour(all, `var(${token})`), page)] as [string, Rgba],
        );
        const fills = ['--primary', '--primary-hover'].map(
          (token) => [token, colour(all, `var(${token})`)] as [string, Rgba],
        );
        // The code Symbiote broke with no test failing (V120), marked on any line of a change.
        const marks = ['--bg', '--added-ground', '--removed-ground'].map(
          (token): [string, Rgba] => {
            const line = over(colour(all, `var(${token})`), page);
            return [`the mark on ${token}`, over(colour(all, 'var(--code-mark)'), line)];
          },
        );
        // A comment in it is written as the rest of its line.
        const code = [...all.keys()].filter((token) => /^--syntax-(?!comment)/.test(token));
        return [
          ...under(all, ['--text', ...code], marks, 4.5),
          ...under(all, ['--primary-text'], fills, 4.5),
          ...under(all, ['--accent', '--you'], grounds, 4.5),
          ...under(all, ['--accent-mark', '--focus'], grounds, 3),
        ].map((said) => `${name}: ${said}`);
      });
      expect(low).toEqual([]);
    });
  }

  // Decision 1294 (supersedes 1266): Hive had a red of its own, on a page where red is an error.
  it('gives Hive mode no colour of its own', () => {
    const recoloured = rules.filter(
      ({ selector, body }) =>
        selector.includes('data-hive') && /--(accent|mark|primary|you|progress)/.test(body),
    );
    expect(recoloured.map(({ selector }) => selector)).toEqual([]);
    expect(withoutNotes).not.toMatch(/--hive(-text|-primary[\w-]*)?\s*[:)]/);
  });
});

// V119 (decisions 1253, 1260): glass has no ground of its own. What a picture may do behind it is
// bounded (`BAND`, kept by `softPicture` and by scripts/viewer/backgrounds.py), so each word is held
// against the worst colours the band allows (its end grey, and the eight corners of the colour cube
// brought into it), at the clearest glass, the default and the most tinted.
describe('glass over any background in the band', () => {
  const corners = [0, 255].flatMap((r) =>
    [0, 255].flatMap((g) => [0, 255].map((b) => [r, g, b] as [number, number, number])),
  );
  /** What lies on a pane, and the words that stand on it; a mark needs 3:1. */
  const LAYERS: [layer: string | null, words: string[], marks: string[]][] = [
    [null, WORDS, ['--faint', '--accent-mark', '--edge']],
    // The picked segment on its track; the toolbar's middle under the pointer.
    ['--hover --lifted', ['--text-on'], []],
    ['--hover --hover', ['--text', '--muted-on'], []],
    ['--veil', WORDS, []],
    ['--raised', WORDS, []],
    ['--hover', ['--text', '--muted'], ['--accent']],
    ['--input-bg', ['--text', '--muted'], []],
    ['--control', ['--text'], []],
    ['--fill-2', ['--text'], ['--accent']],
    ['--selected', ['--text', '--muted-on'], ['--accent']],
  ];
  const PANES = [
    '--glass-side',
    '--glass-inspector',
    '--glass-bar',
    '--glass-over',
    '--glass-page',
  ];
  for (const [name, light] of THEMES) {
    for (const accent of ACCENTS) {
      it(`${name}, ${accent}: every word at 4.5:1 and every sign at 3:1`, () => {
        const end = light ? BAND.light : BAND.dark;
        const pictures = [
          [end, end, end] as const,
          ...corners.map((corner) => intoBand(light ? 'light' : 'dark', corner)),
        ].map((c): Rgba => [...c, 1]);
        const low = new Map<string, number>();
        for (const pane of PANES) {
          const all = theme({ light, glass: true, pane: pane !== '--glass-page', accent });
          for (const g of [0, 0.3, 1]) {
            const glass = colour(all, `var(${pane})`, g);
            for (const [layer, words, marks] of LAYERS) {
              const washes = (layer?.split(' ') ?? []).map((wash) =>
                colour(all, `var(${wash})`, g),
              );
              const inks = [
                ...words.map((ink) => [ink, colour(all, `var(${ink})`, g), 4.5] as const),
                ...marks.map((ink) => [ink, colour(all, `var(${ink})`, g), 3] as const),
              ];
              for (const picture of pictures) {
                const back = washes.reduce(
                  (ground, wash) => over(wash, ground),
                  over(glass, picture),
                );
                for (const [ink, value, min] of inks) {
                  const ratio = contrast(value, back);
                  const at = `${ink} on ${layer ?? 'nothing'} on ${pane} at ${g}`;
                  if (ratio < min - 0.005) low.set(at, Math.min(ratio, low.get(at) ?? 99));
                }
              }
            }
          }
        }
        expect([...low].map(([at, ratio]) => `${at}: ${ratio.toFixed(2)}`)).toEqual([]);
      });
    }
  }

  // A destructive button stands on a page and in what opens; what is behind that is dimmed first
  // (`--under`), a white page too.
  it('writes a destructive button’s words at 4.5:1', () => {
    const low = THEMES.flatMap(([name, light]) =>
      [0, 0.3, 1].flatMap((g) => {
        const end = light ? BAND.light : BAND.dark;
        const on = (pane: string, behind: number) => {
          const all = theme({ light, glass: true, pane: pane !== '--glass-page' });
          const back = over(colour(all, `var(${pane})`, g), [behind, behind, behind, 1]);
          const button = over(colour(all, 'var(--control)', g), back);
          return under(
            all,
            ['--error-on'],
            [[`a button on ${pane} at ${g}, ${name}`, button]],
            4.5,
          );
        };
        return [...on('--glass-page', end), ...on('--glass-over', light ? 110 : 130)];
      }),
    );
    expect(low).toEqual([]);
  });

  it('writes a kind of work on the page at 4.5:1', () => {
    const low = THEMES.flatMap(([name, light]) => {
      const all = theme({ light, glass: true });
      const end = light ? BAND.light : BAND.dark;
      return [0, 0.3, 1].flatMap((g) => {
        const back = over(colour(all, 'var(--glass-page)', g), [end, end, end, 1]);
        return under(all, PHASES, [[`the page at ${g}, ${name}`, back]], 4.5, g);
      });
    });
    expect(low).toEqual([]);
  });

  it('is the drawn glass at the default setting', () => {
    const alpha = (light: boolean, token: string) =>
      Number(colour(theme({ light, glass: true }), `var(${token})`, 0.3)[3].toFixed(3));
    expect({
      dark: ['--glass-side', '--glass-inspector', '--glass-bar', '--glass-page'].map((t) =>
        alpha(false, t),
      ),
      light: ['--glass-side', '--glass-inspector', '--glass-bar', '--glass-page'].map((t) =>
        alpha(true, t),
      ),
    }).toEqual({
      dark: [0.705, 0.722, 0.719, 0.902],
      light: [0.674, 0.722, 0.854, 0.902],
    });
  });

  it('blurs live only the toolbar over what scrolls and what opens', () => {
    const blurred = rules
      .filter((rule) => /(?:^|[\s;])backdrop-filter:/.test(rule.body))
      .filter((rule) => !/backdrop-filter:\s*none/.test(rule.body))
      .map((rule) => rule.selector.replace(/\s+/g, ' '));
    const allowed = /\.under > \.page-head::before|\.over::before|\.rimmed::after/;
    expect(blurred.filter((selector) => !allowed.test(selector))).toEqual([]);
  });
});

describe('colour is for state (V31, decision 214)', () => {
  it('marks no row with a coloured side bar (a blockquote keeps its line)', () => {
    const bars = rules
      .filter((rule) =>
        /border-left:\s*[2-4]px solid(?! var\(--line\))|inset [2-4]px 0 0/.test(rule.body),
      )
      .map((rule) => rule.selector);
    expect(bars).toEqual([]);
  });

  it('draws its checkboxes: no browser accent colour', () => {
    expect(
      rules.filter((rule) => rule.body.includes('accent-color')).map((r) => r.selector),
    ).toEqual([]);
  });

  // V119 (decision 1257): a state is a sign and its word, not a word on a wash of its colour.
  it('says no state on a tinted pill', () => {
    const tone = '(?:ok|error|warning|run|you|info|tone|badge)';
    const wash = new RegExp(`background(?:-color)?:[^;]*color-mix\\([^;]*var\\(--${tone}\\)`);
    const pills = rules
      .filter((rule) => wash.test(rule.body) && /border-radius:\s*9999px/.test(rule.body))
      .map((rule) => rule.selector);
    expect(pills).toEqual([]);
  });

  // A picked row's wash takes light from its quiet words: they take `--muted-on` there.
  it('gives a picked row’s quiet words their own ink', () => {
    const picked = rules
      .filter((rule) => /background(?:-color)?:\s*var\(--selected\)/.test(rule.body))
      .filter((rule) => !/--muted:\s*var\(--muted-on\)/.test(rule.body))
      .map((rule) => rule.selector.replace(/\s+/g, ' '));
    expect(picked).toEqual([]);
  });

  // V119 (decision 1255): sentences, no capitals.
  it('sets no words in capitals', () => {
    expect(
      rules.filter((rule) => /text-transform:\s*uppercase/.test(rule.body)).map((r) => r.selector),
    ).toEqual([]);
  });
});

describe('the geometry (V31c, V119)', () => {
  // V119: rows 8 px, controls 7, fields 6, groups 12, menus 11, popovers 14, capsules 15, the
  // command field 20; small marks 3 to 5; round badges and dots; `inherit` takes its parent's.
  const SCALE = new Set([
    ...['0', '2px', '3px', '4px', '5px', '6px', '7px', '8px', '11px', '12px', '13px', '14px'],
    ...['15px', '20px', '9999px', '50%', 'inherit', 'var(--frame-radius)'],
  ]);

  it('rounds every corner on its scale', () => {
    const off = rules.flatMap((rule) =>
      [...rule.body.matchAll(/border-radius:\s*([^;]+);/g)]
        .filter((m) =>
          m[1]!
            .trim()
            .split(/\s+/)
            .some((r) => !SCALE.has(r)),
        )
        .map((m) => `${rule.selector.split('\n')[0]}: ${m[1]}`),
    );
    expect(off).toEqual([]);
  });
});

// V87 (decision 765): `--faint` is 3:1, for what is not read as text (WCAG 2.2's 1.4.3 asks
// 4.5:1 of text): a disabled control, an icon, a chevron, a separator, a help button's mark.
describe('faint is not for text (V87)', () => {
  const FAINT = /:disabled|\.icon\b|chevron|-sep\b|\.help-button|\.activity-tile|::placeholder/;

  it('colours only marks and disabled controls with --faint', () => {
    const off = rules
      .filter((rule) => /(?:^|[\s;{])color:\s*var\(--faint\)/.test(rule.body))
      .filter((rule) => !rule.selector.split(',').every((part) => FAINT.test(part)))
      .map((rule) => rule.selector.split('\n')[0]);
    expect(off).toEqual([]);
  });
});

describe('the type scale (V32)', () => {
  const base = tokens(':root');

  /** What Settings' text size makes of the scale, the default first. */
  const SETS = ['', ":root[data-text-size='compact']", ":root[data-text-size='large']"] as const;
  const sizesOf = (selector: string) =>
    Object.fromEntries(
      [...(selector ? tokens(selector) : base)].filter(([name]) => name.startsWith('--size-')),
    );

  // V87 (decision 760): the person chose 15 px on 1:1 designs, nothing under Windows' 12 px; the
  // terminal stays 14 (decision 762). fix/look-pass (decision 1352): one size for what is read or
  // pressed, one under it for what stands beside it. V119 had 12, 13, 14 and 15 px for the same
  // things, two and three of them in a row.
  it('has one size for what is read, one under it, and two over it for a name and a heading', () => {
    expect(sizesOf('')).toEqual({
      '--size-caption': '13px',
      '--size-body': '15px',
      '--size-title': '17px',
      '--size-field': '19px',
      '--size-heading': '22px',
      '--size-code': '14px',
    });
  });

  it('has no two sizes of text a pixel apart, whatever the text size: it reads as a mistake', () => {
    for (const set of SETS) {
      const sizes = Object.entries(sizesOf(set))
        .filter(([name]) => name !== '--size-code')
        .map(([, size]) => parseInt(size))
        .sort((a, b) => a - b);
      const steps = sizes.slice(1).map((size, i) => size - sizes[i]!);
      expect(Math.min(...steps), `${set || 'the default'}: ${sizes.join(', ')}`).toBeGreaterThan(1);
    }
  });

  // Geist Mono at the same size as Inter looks a size larger: its letters are as wide as an m.
  it('sets code a pixel under the text beside it, whatever the text size', () => {
    for (const set of SETS) {
      const { '--size-code': code, '--size-body': body } = sizesOf(set);
      expect(parseInt(body!) - parseInt(code!), set || 'the default').toBe(1);
    }
  });

  // V87 (decision 760): Windows' minimum for regular text (its type guidance: smaller "are
  // illegible in some languages"). The graph's own scale zooms with it, and is left out.
  it('sets nothing under 12 px', () => {
    const graph = /(?:^|\n)\.react-flow \{[^}]*\}/g;
    const sizes = [...css.replace(graph, '').matchAll(/(--size-[\w-]+):\s*(\d+)px/g)];
    expect(sizes.length).toBeGreaterThan(5);
    expect(sizes.filter((m) => Number(m[2]) < 12).map((m) => `${m[1]}: ${m[2]}px`)).toEqual([]);
  });

  // V87 (decision 764): a line follows its text. The text-size choice (V87c) changes the sizes; a
  // line in px would crowd or clip a larger text, and leave a smaller one loose.
  it('gives no line height in px: a size and a leading, unitless, or a token', () => {
    // A shared control (a badge, a key cap) takes its parent's size: 1em and a leading. Code among
    // words, the line they stand in: 1lh.
    const LINE =
      /^(normal|inherit|[\d.]+|var\(--[\w-]+\)|calc\([^;]*(?:var\(--[\w-]+\)|[\d.]+em|1lh)[^;]*\))$/;
    // In the shorthand, the line height follows the size's slash: a word, or a calc() whole.
    const lineOf = (font: string): string | undefined => {
      const after = /\/\s*/.exec(font);
      if (!after) return undefined;
      const rest = font.slice(after.index + after[0].length);
      if (!rest.startsWith('calc(')) return rest.split(/\s/)[0];
      let depth = 0;
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] === '(') depth++;
        if (rest[i] === ')' && --depth === 0) return rest.slice(0, i + 1);
      }
      return rest;
    };
    const off = rules.flatMap((rule) => [
      ...[...rule.body.matchAll(/(?:^|[\s;])line-height:\s*([^;]+);/g)]
        .filter((m) => !LINE.test(m[1]!.trim()))
        .map((m) => `${rule.selector.split('\n')[0]}: ${m[1]}`),
      ...[...rule.body.matchAll(/(?:^|[\s;])font:\s*([^;]+);/g)]
        .map((m) => lineOf(m[1]!))
        .filter((line): line is string => line !== undefined && !LINE.test(line))
        .map((line) => `${rule.selector.split('\n')[0]}: font: …/${line}`),
    ]);
    expect(off).toEqual([]);
  });

  // V119: 1.4 times 13 and 14 px are lines of 18.2 and 19.6 px, and two sizes in one row were drawn a
  // pixel apart (e2e/rows.ts reads it on every page). The graph has a scale, and factors, of its own.
  it('gives no line of text a part of a pixel: a length, not a factor, but on the graph', () => {
    const factors = sources(/^(?!graph\/).*\.css$/).flatMap(([file, text]) =>
      [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap((m) =>
        [...m[2]!.matchAll(/(?:line-height:|font:[^;]*?\/)\s*([\d.]+)(?=[\s;])/g)]
          .filter((line) => line[1] !== '1' && !m[1]!.includes('.react-flow'))
          .map((line) => `${file}: ${m[1]!.trim().split('\n')[0]}: ${line[1]}`),
      ),
    );
    expect(factors).toEqual([]);
  });

  // V61 (decision 438): the graph keeps V32's sizes. A node's width is estimated from its
  // characters (flow.ts's nodeWidth, 9.4 px a character at 13 px), so a bigger font would cut its
  // labels or move every layout; the graph zooms instead.
  it("keeps V32's sizes on the graph", () => {
    expect(
      Object.fromEntries([...tokens('.react-flow')].filter(([n]) => n.startsWith('--size-'))),
    ).toEqual({
      '--size-caps': '11px',
      '--size-caption': '12px',
      '--size-small': '13px',
      '--size-body': '14px',
      '--size-title': '16px',
    });
  });

  it('sizes every text from the scale', () => {
    // A token, the parent's (inherit), or for code a pixel under the text it stands in or for
    // (decision 1352). The graph draws a map at a zoom, by multiples.
    const SIZE = /^(inherit|calc\(1em - 1px\)|var\(--size-[a-z]+\))$/;
    const CODE = /^calc\(var\(--size-[a-z]+\) - 1px\)$/;
    const MAP = /^calc\(\d+ \* var\(--size-[a-z]+\)\)$/;
    // In the shorthand, a size in px is the one before a line height or a family.
    const RAW = /(^|\s)[\d.]+px(?=\s*\/|\s+[\w'"])/;
    const off = rules.flatMap((rule) => [
      ...[...rule.body.matchAll(/font-size:\s*([^;]+);/g)]
        .map((m) => m[1]!.trim())
        .filter((size) => !SIZE.test(size))
        .filter((size) => !(rule.selector.includes('.react-flow') && MAP.test(size)))
        .filter((size) => !(rule.selector.includes('.mono') && CODE.test(size)))
        .map((size) => `${rule.selector.split('\n')[0]}: ${size}`),
      ...[...rule.body.matchAll(/(?:^|[\s;])font:\s*([^;]+);/g)]
        .filter((m) => m[1]!.trim() !== 'inherit' && RAW.test(m[1]!.replace(/\s+/g, ' ').trim()))
        .map((m) => `${rule.selector.split('\n')[0]}: font: ${m[1]}`),
    ]);
    expect(off).toEqual([]);
  });

  // The graph's cards are measured in V32's five sizes (below); a page has none of the two between.
  it("keeps the graph's own sizes on the graph", () => {
    const own = [...tokens('.react-flow').keys()].filter(
      (name) => name.startsWith('--size-') && !base.has(name),
    );
    expect(own).toEqual(['--size-caps', '--size-small']);
    const named = sources(/^(?!graph\/|ui\/base\.css).*\.(css|tsx?)$/).filter(([, text]) =>
      own.some((name) => text.includes(name)),
    );
    expect(named.map(([file]) => file)).toEqual([]);
  });

  // V87c (decision 763): Settings' text size moves the scale a step either side of design B
  // (Compact is design A), and the line with it (V119); the heights, the graph and the terminal stay.
  it("moves only the sizes and their line for Settings' text size: Compact 14 px, Large 16 px", () => {
    expect(Object.fromEntries(tokens(":root[data-text-size='compact']"))).toEqual({
      '--size-caption': '12px',
      '--size-body': '14px',
      '--size-title': '16px',
      '--size-field': '18px',
      '--size-heading': '20px',
      '--size-code': '13px',
      '--leading': '18px',
    });
    expect(Object.fromEntries(tokens(":root[data-text-size='large']"))).toEqual({
      '--size-caption': '14px',
      '--size-body': '16px',
      '--size-title': '18px',
      '--size-field': '20px',
      '--size-heading': '24px',
      '--size-code': '15px',
      '--leading': '21px',
    });
  });

  it('names only sizes it has', () => {
    const used = new Set([...css.matchAll(/var\((--size-[a-z]+)\)/g)].map((m) => m[1]!));
    const graph = tokens('.react-flow');
    expect([...used].filter((name) => !base.has(name) && !graph.has(name))).toEqual([]);
  });

  // fix/look-pass (decision 1353): half of the pages' headings were 700, half 600.
  it('has three weights: 600 a heading, 500 a name, 400 the rest', () => {
    const off = rules.flatMap((rule) =>
      [...rule.body.matchAll(/(?:font-weight:\s*|font:\s*)(\d{3}|bold\w*)(?=[\s;])/g)]
        .filter((m) => !['400', '500', '600'].includes(m[1]!))
        .map((m) => `${rule.selector.split('\n')[0]}: ${m[1]}`),
    );
    expect(off).toEqual([]);
  });

  // fix/look-pass (decision 1353): Inter's 1 of one width has a foot, its own has none: "12:04" and
  // "Dec 11" stood in one row as if in two fonts.
  it('gives digits of one width to a clock and to numbers under each other, to nothing else', () => {
    const CLOCKS = [
      '.clock',
      '.feed-when',
      '.live-chip-age',
      '.live-last time',
      '.opening-clock',
      '.opening-step-time',
      '.run-time',
      '.activity-raw-line time,\n.activity-raw-untimed',
      ':is(.activity-when, .activity-event-time)',
    ];
    const COLUMNS = [
      '.check-tries :is(th, td):last-child',
      '.monitor-columns > span + span',
      '.overview-table :is(th, td).num',
      '.skills-code-number',
    ];
    const fixed = rules
      .filter((rule) => rule.body.includes('tabular-nums'))
      .map((rule) => rule.selector.trim());
    expect(fixed.filter((selector) => ![...CLOCKS, ...COLUMNS].includes(selector))).toEqual([]);
  });
});

// V85 (decisions 710–714), V87 (decision 761): controls, rows and heads take their heights from the
// tokens, small ones 24 px, WCAG 2.2's target size (2.5.8). V119: the toolbar 52, a list's row 28.
describe('the density (V85)', () => {
  it('is 28 px controls and rows, 24 px small ones, a 52 px toolbar', () => {
    const base = tokens(':root');
    expect(Object.fromEntries([...base].filter(([name]) => name.startsWith('--height-')))).toEqual({
      '--height-row': '24px',
      '--height-control': '28px',
      '--height-tall': '30px',
      '--height-tab': '32px',
      '--height-bar': '36px',
      '--height-foot': '44px',
      '--height-toolbar': '52px',
    });
  });

  it("takes a control's, a row's or a bar's height (28 to 56 px) from a token", () => {
    const off = rules.flatMap((rule) =>
      [...rule.body.matchAll(/(?:^|[\s;])((?:min-|max-)?height):\s*(\d+)px/g)]
        .filter((m) => Number(m[2]) >= 28 && Number(m[2]) <= 56)
        .map((m) => `${rule.selector.split('\n')[0]}: ${m[1]}: ${m[2]}px`),
    );
    expect(off).toEqual([]);
  });

  it('names only tokens it has', () => {
    const declared = new Set([...withoutNotes.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!));
    // Set by a component on an element, or by the page before its first paint (public/look.js).
    const look = readFileSync(new URL('../public/look.js', import.meta.url), 'utf8');
    const set = new Set(
      [look, ...sources(/\.tsx?$/).map(([, text]) => text)].flatMap((text) =>
        [...text.matchAll(/--[\w-]+/g)].map((m) => m[0]),
      ),
    );
    const used = [...withoutNotes.matchAll(/var\((--[\w-]+)\s*(,)?/g)];
    const unknown = used
      .filter((m) => !m[2] && !declared.has(m[1]!) && !set.has(m[1]!))
      .map((m) => m[1]!);
    expect([...new Set(unknown)].sort()).toEqual([]);
  });
});

describe('the fonts (V29b, V119)', () => {
  // Every family a system lacks is a font-matching miss: on Linux they held History's first rows
  // for 850–900 ms (V29a). Only the bundled families are named, and monospace after them, but for
  // a Mac's own, named where the page is on a Mac (decision 1258).
  const SYSTEM_NAMES =
    /system-ui|-apple-system|Segoe UI|ui-monospace|SFMono|Menlo|Consolas|Helvetica|Arial|Roboto/;

  it('are Inter for text and Geist Mono for code, both bundled', () => {
    // monospace after them, not sans-serif: Chromium on Linux matched sans-serif as a name, 283
    // ms a time; monospace in a millisecond, with the symbols they lack.
    expect(tokens(':root').get('--sans')).toBe("'Inter Variable', monospace");
    expect(tokens(':root').get('--mono')).toBe("'Geist Mono Variable', monospace");
    expect(Object.fromEntries(tokens(":root[data-platform='mac']"))).toEqual({
      '--sans': "-apple-system, 'Inter Variable', monospace",
    });
  });

  it('name no font a system may lack, but on a Mac', () => {
    const named = sources(/\.(css|tsx?)$/).filter(([, text]) =>
      SYSTEM_NAMES.test(text.replace(/:root\[data-platform='mac'\] \{[^}]*\}/, '')),
    );
    expect(named.map(([file]) => file)).toEqual([]);
  });

  it('put no sans-serif after Inter, anywhere', () => {
    const declared = /(font(-family)?|--sans):[^;{}]*sans-serif/;
    expect(
      sources(/\.(css|tsx?)$/)
        .filter(([, text]) => declared.test(text))
        .map(([file]) => file),
    ).toEqual([]);
  });
});

// V88 (decision 815): the person's "the honeycomb goes": no comb, sheen, streak, glow or gloss over
// the pages, the sidenav or the question, and no token or file of them left.
describe('no honeycomb or light over the pages (V88)', () => {
  const GONE =
    /hive-comb|HiveComb|layComb|--hive-(red|gloss|sheen|streak|glow|cells)|hive-arrive-(sheen|streak)|hive-cells-streak/;

  it('names none of them in any source', () => {
    const named = sources(/\.(css|tsx?)$/)
      .filter(([, text]) => GONE.test(text))
      .map(([file, text]) => `${file}: ${GONE.exec(text)![0]}`);
    expect(named).toEqual([]);
  });
});
