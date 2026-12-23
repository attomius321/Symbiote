/** Keys the shell and its pages leave alone: typing, a dialog's or a menu's, the agent's terminal's. */
export function keyIsTaken(event: KeyboardEvent): boolean {
  if (event.metaKey || event.ctrlKey || event.altKey) return true;
  const target = event.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  )
    return true;
  return document.querySelector('[aria-modal="true"], [role="menu"]') !== null;
}

/** On a Mac Symbiote's own keys are ⌘'s, and Ctrl's stay the terminal's (V36). */
export const MAC = /Mac|iPhone|iPad/.test(navigator.userAgent);

/**
 * ⌘K, which finds anything (V119, decision 1265); Ctrl+K elsewhere than on a Mac. In a terminal
 * Ctrl+K is the shell's (it cuts to the end of the line), so there it takes Shift too, as every
 * terminal's own keys do on Linux and Windows. By its letter, or by its place where the layout's
 * letters are not Latin.
 */
export function isFindKey(
  event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>,
  { mac, terminal }: { mac: boolean; terminal: boolean },
): boolean {
  const key = event.key.toLowerCase();
  if (key !== 'k' && (event.code !== 'KeyK' || /^[a-z]$/.test(key))) return false;
  if (event.altKey) return false;
  if (mac) return event.metaKey && !event.ctrlKey;
  return event.ctrlKey && !event.metaKey && (event.shiftKey || !terminal);
}
