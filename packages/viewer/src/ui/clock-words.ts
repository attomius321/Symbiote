// A running time on a clock, in words (V117a, from `workspaces/hive-live.ts`, which re-exports it):
// shared by Hive's words and Live's engine, which imports nothing of Hive's. Pure.

/** A running time on a clock: "0:42", "4:12", "1:02:03". */
export function clockWords(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const s = String(total % 60).padStart(2, '0');
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}:${s}`;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${s}`;
}
