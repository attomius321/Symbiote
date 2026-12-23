// How much of a limit is used (V91, decision 858; `ui/figures.css`).

/** How much is used, in percent; `mark`, where a limit is (Hive's pause, decision 797). */
export function Gauge({
  percent,
  mark,
  tone,
  label,
}: {
  percent: number;
  mark?: number;
  /** As the sidebar's usage (V29c): a warning from 80 % or when warned, an error at a limit. */
  tone?: 'ok' | 'high' | 'full';
  label: string;
}) {
  const clamp = (n: number) => Math.max(0, Math.min(100, n));
  return (
    <div
      className={`gauge${tone ? ` tone-${tone}` : ''}`}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamp(percent))}
    >
      <i style={{ width: `${clamp(percent)}%` }} />
      {mark !== undefined && <b style={{ left: `${clamp(mark)}%` }} />}
    </div>
  );
}
