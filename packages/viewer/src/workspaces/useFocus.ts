import { useCallback, useEffect, useState } from 'react';
import { readStored, writeStored } from '../ui/stored.js';
import { useShell } from '../shell/shell-context.js';

const FOCUS_KEY = 'symbiote.viewer.focus';

/**
 * A workspace's Focus (V89, decision 830): the page alone, no sidebar and no inspector; remembered in
 * this browser, as the sidebar's fold is, for every workspace.
 */
export function useFocus(): [boolean, () => void] {
  const [focus, setFocus] = useState(() => readStored(FOCUS_KEY) === 'on');
  const toggle = useCallback(
    () =>
      setFocus((on) => {
        writeStored(FOCUS_KEY, on ? 'off' : 'on');
        return !on;
      }),
    [],
  );
  // The shell hides its sidebar while this page is shown.
  const setFocused = useShell()?.setFocused;
  useEffect(() => {
    setFocused?.(focus);
    return () => setFocused?.(false);
  }, [focus, setFocused]);
  return [focus, toggle];
}
