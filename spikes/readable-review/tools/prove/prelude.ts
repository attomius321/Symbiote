// First in the page: which break is on (the browser's own name says it), and which breaks this page reached.
const on = Number(/Break\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0);
const seen = new Set<number>();
let fresh: number[] = [];
let asked = false;
const beacon = navigator.sendBeacon.bind(navigator);
const send = (): void => {
  asked = false;
  const ids = fresh;
  fresh = [];
  if (ids.length) beacon('/__hits', ids.join(','));
};
(globalThis as unknown as { __m: (id: number) => boolean }).__m = (id) => {
  if (on === 0 && !seen.has(id)) {
    seen.add(id);
    fresh.push(id);
    if (!asked) {
      asked = true;
      queueMicrotask(send);
    }
  }
  return id === on;
};
export {};
