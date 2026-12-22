/** Hive's steps (V88, decision 818), as Hive Control draws them. */
export const HIVE_STAGES = ['Write', 'Check', 'Review', 'Land'] as const;

/** Normal mode's steps; Plan and Your OK only when Plan first is on (the normal kit). */
export const NORMAL_STAGES = ['Plan', 'Your OK', 'Build', 'Review', 'Merge'] as const;

/** "A, B and C". */
const list = (words: readonly string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/**
 * The stage track (V88, decision 818; V119, decision 1257): a workspace's steps as marks in a row,
 * those before `at` done, the one at `at` in progress, the person's (`state: 'you'`; V89, decision
 * 826) or failed (`state: 'bad'`), the rest to come; `at` past the last, all done. Its words are its
 * accessible name (`ui/status.css`).
 */
export function StageTrack({
  steps,
  at,
  state = 'now',
}: {
  steps: readonly string[];
  at: number;
  state?: 'now' | 'you' | 'bad';
}) {
  const done = steps.slice(0, Math.min(at, steps.length));
  const current = steps[at];
  const later = steps.slice(at + 1);
  const label =
    current === undefined
      ? `${list(done)} done`
      : [
          done.length > 0 && `${list(done)} done`,
          `${current} ${state === 'bad' ? 'failed' : state === 'you' ? 'waits for you' : 'now'}`,
          later.length > 0 && `${list(later)} to come`,
        ]
          .filter(Boolean)
          .join(', ');
  return (
    <span className="stage-track" role="img" aria-label={label}>
      {steps.map((step, i) => (
        <span
          key={step}
          className={`stage-step ${i < at ? 'done' : i === at ? state : 'todo'}`}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}
