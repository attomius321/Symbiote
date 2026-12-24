// Opening a line in VS Code from a diff, and what came of it, said beside it for a while (V60): the
// same on Files, To Check and a symbol's details.
import { useCallback, useEffect, useState } from 'react';
import { describeOpen, openInEditor, type OpenTarget } from './open.js';

/** How long "Opened in VS Code …" stays; an error stays until the next open. */
const NOTE_MS = 8000;

export function useOpenNote() {
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  useEffect(() => {
    if (!note || note.error) return;
    const timer = setTimeout(() => setNote(null), NOTE_MS);
    return () => clearTimeout(timer);
  }, [note]);
  const open = useCallback((target: OpenTarget | null) => {
    if (!target) return;
    void openInEditor(target).then((answer) =>
      setNote({ text: describeOpen(target, answer), error: !answer.ok }),
    );
  }, []);
  return { open, note };
}
