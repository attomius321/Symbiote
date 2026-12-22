import { useEffect, useState } from 'react';
import { pageHeaders, write } from './http.js';
import { CloseIcon, ShieldIcon } from './icons.js';
import { KEY_REFUSED_EVENT } from './page-key.js';
import { glassRim } from './glass-rim.js';

/** What "Open Again" did, in words. */
type Asked = 'idle' | 'asked' | 'soon' | 'none';

const ASKED_WORDS: Record<Exclude<Asked, 'idle'>, string> = {
  asked: 'A new address is open in your browser, or printed where symbiote view runs.',
  soon: 'Asked a moment ago: look in your browser, or where symbiote view runs.',
  none: 'This Symbiote cannot open one. Open the page from its window or the projects window.',
};

/**
 * "Open from Symbiote" (SC1, decision 930): this tab has no page key, so it reads and cannot write
 * or answer a Confirm. The first of the notifications (`Notices`): shown when the server says so as
 * the page loads, and on a write it refused for want of the key. "Open Again" asks `symbiote view`
 * for a fresh address, which it opens or prints itself (never answered here).
 */
export function KeyNotice() {
  const [shown, setShown] = useState(false);
  const [asked, setAsked] = useState<Asked>('idle');

  useEffect(() => {
    // A graph file has no server (`?graph=`, the measure scripts).
    if (new URLSearchParams(window.location.search).has('graph')) return;
    let gone = false;
    void (async () => {
      try {
        const res = await fetch('/api/session', { headers: await pageHeaders() });
        if (!res.ok || gone) return;
        if (((await res.json()) as { page?: unknown }).page === false) setShown(true);
      } catch {
        // No server to ask: nothing to say.
      }
    })();
    const refused = () => setShown(true);
    window.addEventListener(KEY_REFUSED_EVENT, refused);
    return () => {
      gone = true;
      window.removeEventListener(KEY_REFUSED_EVENT, refused);
    };
  }, []);

  if (!shown) return null;
  const openAgain = async () => {
    const res = await write('/api/session/again', { body: '{}' }).catch(() => null);
    setAsked(res?.status === 204 ? 'asked' : res?.status === 429 ? 'soon' : 'none');
  };
  return (
    <div ref={glassRim} className="over notice" role="alert">
      <ShieldIcon />
      <div className="notice-text">
        <strong>Open from Symbiote</strong>
        <p>
          This page can read, but not change or answer anything. Open it from Symbiote’s window, the
          projects window, or the address that <code>symbiote view</code> printed.
        </p>
        {asked !== 'idle' && <p>{ASKED_WORDS[asked]}</p>}
        <button type="button" className="button secondary" onClick={() => void openAgain()}>
          Open Again
        </button>
      </div>
      <button
        type="button"
        className="icon-button notice-close"
        aria-label="Close the notice"
        onClick={() => setShown(false)}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
