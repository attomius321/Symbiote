import { describe, expect, it } from 'vitest';
import { frameName, lookFrom, sharedLook, type FrameWindow, type Look } from '../src/page/look.js';

// One look for the window and the Symbiotes framed in it (V119, decision 1259): what a frame's page
// says is a look, or nothing; a change made in one is the window's and every other frame's, once.

const LOOK: Look = {
  theme: 'dark',
  appearance: { background: 'hills', glass: 30, accent: 'blue', buttons: 'left' },
};

const message = (more: Record<string, unknown> = {}) => ({ symbiote: 'look', ...LOOK, ...more });

describe('a frame’s name', () => {
  it('is what the framed page’s look.js reads before its first paint', () => {
    expect(frameName(LOOK)).toBe('symbiote-projects {"theme":"dark"}');
    expect(frameName({ ...LOOK, theme: 'light', textSize: 'large' })).toBe(
      'symbiote-projects {"theme":"light","textSize":"large"}',
    );
  });
});

describe('a look said by a framed page', () => {
  it('is read whole', () => {
    expect(lookFrom(message())).toEqual(LOOK);
    const own = { ...LOOK.appearance, background: 'own', own: 3 };
    expect(lookFrom(message({ theme: 'system', textSize: 'compact', appearance: own }))).toEqual({
      theme: 'system',
      textSize: 'compact',
      appearance: own,
    });
  });

  it('is none for anything else', () => {
    for (const other of [
      null,
      'look',
      {},
      { symbiote: 'else' },
      message({ theme: 'blue' }),
      message({ textSize: 'huge' }),
      message({ appearance: undefined }),
      message({ appearance: { ...LOOK.appearance, glass: '30' } }),
      message({ appearance: { ...LOOK.appearance, glass: 101 } }),
      message({ appearance: { ...LOOK.appearance, background: '../../x' } }),
      message({ appearance: { ...LOOK.appearance, accent: 'blue"]' } }),
      message({ appearance: { ...LOOK.appearance, buttons: 'top' } }),
      message({ appearance: { ...LOOK.appearance, own: 'one' } }),
    ]) {
      expect(lookFrom(other), JSON.stringify(other)).toBeNull();
    }
  });
});

/** The window's own page as look.js draws it, and frames that keep what they were told. */
function setUp() {
  const shown: Look = { ...LOOK };
  const kept: Record<string, string | null> = {};
  const told: Record<string, unknown[]> = { alpha: [], beta: [] };
  const frame = (name: string): FrameWindow => ({
    postMessage: (data: unknown) => told[name]?.push(data),
  });
  const frames = [
    { window: frame('alpha'), origin: 'http://127.0.0.1:4001' },
    { window: frame('beta'), origin: 'http://127.0.0.1:4002' },
  ];
  let drawn = 0;
  const look = sharedLook({
    page: {
      now: () => ({ ...shown }),
      show: (next) => {
        delete shown.textSize;
        Object.assign(shown, next);
      },
    },
    // Said anew each time, as the page does: a frame is known by its window.
    frames: () => frames.map((its) => ({ ...its })),
    keep: (key, value) => (kept[key] = value),
    changed: () => drawn++,
  });
  return { look, shown, kept, told, frames, drawn: () => drawn };
}

describe('the look the window and its frames share', () => {
  it('takes a frame’s change: shown, kept, told to the other frames only', () => {
    const { look, shown, kept, told, frames, drawn } = setUp();
    const next = message({ theme: 'light', textSize: 'large' });
    look.said({ data: next, origin: 'http://127.0.0.1:4001', source: frames[0]!.window });
    expect(shown).toEqual({ ...LOOK, theme: 'light', textSize: 'large' });
    expect(kept).toEqual({
      'symbiote.viewer.theme': 'light',
      'symbiote.viewer.text-size': 'large',
    });
    expect(told).toEqual({ alpha: [], beta: [next] });
    expect(drawn()).toBe(1);
  });

  it('forgets a text size back at the default', () => {
    const { look, kept, frames } = setUp();
    const from = { origin: 'http://127.0.0.1:4001', source: frames[0]!.window };
    look.said({ data: message({ textSize: 'large' }), ...from });
    look.said({ data: message(), ...from });
    expect(kept['symbiote.viewer.text-size']).toBeNull();
  });

  it('ignores the look it has, so nothing goes round', () => {
    const { look, told, frames, drawn } = setUp();
    look.said({ data: message(), origin: 'http://127.0.0.1:4001', source: frames[0]!.window });
    expect(told).toEqual({ alpha: [], beta: [] });
    expect(drawn()).toBe(0);
  });

  it('hears its own frames only, each at the address it was given', () => {
    const { look, shown, frames } = setUp();
    const data = message({ theme: 'light' });
    look.said({ data, origin: 'http://127.0.0.1:4001', source: {} });
    look.said({ data, origin: 'http://evil.example', source: frames[0]!.window });
    expect(shown).toEqual(LOOK);
  });

  it('shows and tells what another window of this machine changed', () => {
    const { look, shown, kept, told } = setUp();
    const appearance = { ...LOOK.appearance, background: 'none' as const };
    look.follow(appearance);
    expect(shown).toEqual({ ...LOOK, appearance });
    expect(kept).toEqual({});
    expect(told).toEqual({ alpha: [message({ appearance })], beta: [message({ appearance })] });
    look.follow(appearance);
    expect(told['alpha']).toHaveLength(1);
  });

  it('tells a frame that has just loaded the look as it is now', () => {
    const { look, told, frames } = setUp();
    look.tell(frames[1]!);
    expect(told).toEqual({ alpha: [], beta: [message()] });
  });
});
