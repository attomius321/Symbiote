import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PICKED_KEY, type Appearance } from '../src/shell/appearance.js';
import { runLook } from './look-page.js';

// A pick and the page opened right after it leave the browser together, and the page can reach the
// server first: it is then written with the look before the pick (fix/random-browser-tests).

const HILLS: Appearance = { background: 'hills', glass: 30, accent: 'blue', buttons: 'left' };

/** The page's own copy of the module: each page starts with no picks. */
let setAppearance: (change: Partial<Appearance>) => Promise<void>;
/** What answers each change sent, in order; an error: the request failed. */
let answers: ((response: Response | Error) => void)[];
/** This tab's storage. */
let session: Record<string, string>;

function openPage(sessionStorage: () => Pick<Storage, 'setItem'>): void {
  let shown = HILLS;
  vi.stubGlobal('window', {
    location: { hash: '', pathname: '/settings', search: '' },
    localStorage: { getItem: () => 'page-key', setItem: () => undefined },
    get sessionStorage() {
      return sessionStorage();
    },
    symbioteLook: {
      get appearance() {
        return shown;
      },
      show: (next: Appearance) => {
        shown = next;
      },
    },
    addEventListener: () => undefined,
    dispatchEvent: () => true,
  });
}

beforeEach(async () => {
  vi.resetModules();
  ({ setAppearance } = await import('../src/shell/appearance.js'));
  answers = [];
  session = {};
  openPage(() => ({
    setItem: (key, value) => {
      session[key] = value;
    },
  }));
  vi.stubGlobal(
    'fetch',
    () =>
      new Promise<Response>((resolve, reject) => {
        answers.push((next) => (next instanceof Error ? reject(next) : resolve(next)));
      }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The server's answer to the change sent at `at`. */
async function answer(at: number, next: Response | Error = Response.json(HILLS)): Promise<void> {
  await vi.waitFor(() => expect(answers.length).toBeGreaterThan(at));
  answers[at]!(next);
}

/** What this tab's next page shows, if the server wrote `written` into it. */
const nextPage = (written: Partial<Appearance> = {}) =>
  runLook({ appearance: JSON.stringify({ ...HILLS, ...written }), session }).look.appearance;

describe('a pick, for the page opened right after it', () => {
  it('is on that page, though the server wrote the page before it had the pick', async () => {
    const kept = setAppearance({ background: 'dunes' });
    expect(nextPage()).toEqual({ ...HILLS, background: 'dunes' });
    // The pick can be answered while that page, written before it, is still on its way.
    await answer(0);
    await kept;
    expect(nextPage()).toEqual({ ...HILLS, background: 'dunes' });
    expect(nextPage({ background: 'dunes' })).toEqual({ ...HILLS, background: 'dunes' });
  });

  it('is there with the picks before it, however many of them the server had', async () => {
    const kept = [
      setAppearance({ background: 'dunes' }),
      setAppearance({ accent: 'green' }),
      setAppearance({ background: 'sea' }),
    ];
    const last: Appearance = { ...HILLS, background: 'sea', accent: 'green' };
    expect(nextPage()).toEqual(last);
    expect(nextPage({ background: 'dunes' })).toEqual(last);
    expect(nextPage({ background: 'dunes', accent: 'green' })).toEqual(last);
    expect(nextPage(last)).toEqual(last);
    for (const at of kept.keys()) await answer(at);
    await Promise.all(kept);
  });

  it('is left there for 10 seconds', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const first = setAppearance({ background: 'dunes' });
    await answer(0);
    await first;
    vi.setSystemTime(Date.now() + 9_000);
    expect(nextPage().background).toBe('dunes');
    vi.setSystemTime(Date.now() + 2_000);
    expect(nextPage().background).toBe('hills');
    const second = setAppearance({ accent: 'green' });
    await answer(1);
    await second;
    expect(JSON.parse(session[PICKED_KEY]!)).toHaveLength(1);
  });

  it('gives way to what another window chose since', async () => {
    const kept = setAppearance({ background: 'dunes' });
    await answer(0);
    await kept;
    const since = { background: 'aurora', accent: 'pink' } as const;
    expect(nextPage(since)).toEqual({ ...HILLS, ...since });
  });

  // A page that is left hears its save fail, though the server has it, and runs no further task.
  it('is not taken back in the last moments of a page that is left', async () => {
    const kept = setAppearance({ background: 'dunes' });
    const failed = expect(kept).rejects.toThrow('Failed to fetch');
    await answer(0, new TypeError('Failed to fetch'));
    for (let i = 0; i < 50; i++) await Promise.resolve();
    expect(window.symbioteLook?.appearance.background).toBe('dunes');
    expect(nextPage().background).toBe('dunes');
    await failed;
  });

  it.each([
    ['refused', new Response('{"error":"no such background"}', { status: 400 }), 'no such'],
    ['lost', new TypeError('Failed to fetch'), 'Failed to fetch'],
  ])('is not there when it was %s', async (_, answered, why) => {
    const refused = setAppearance({ background: 'dunes' });
    await answer(0, answered);
    await expect(refused).rejects.toThrow(why);
    expect(window.symbioteLook?.appearance).toEqual(HILLS);
    expect(nextPage()).toEqual(HILLS);
  });

  it('is shown and sent all the same where the browser blocks storage', async () => {
    openPage(() => {
      throw new Error('SecurityError');
    });
    const kept = setAppearance({ background: 'dunes' });
    expect(window.symbioteLook?.appearance.background).toBe('dunes');
    await answer(0);
    await expect(kept).resolves.toBeUndefined();
  });
});
