// A merge step by step (V93, proof 05; V119, as drawn): approved, merged, the merger agent's answer, the check
// with its commands and what the running one writes, landed.
import type { MergeEntry } from '@symbiote/core';
import { mergeLog, useLogTail } from './log-stream.js';
import { lastLines } from './merge-log.js';
import type { MergePageWords, MergeStep } from './merge-steps.js';
import { Item, RunCommands } from './RunItem.js';

/** The lines of a failed command shown under it: a summary of failures fits; its log has them all. */
const FAILED_LINES = 12;

export function MergeSteps({
  entry,
  page,
  onLog,
}: {
  entry: MergeEntry;
  page: MergePageWords;
  /** Shows its log, at the check's command pressed. */
  onLog: (command: number) => void;
}) {
  const working = entry.state === 'checking' || entry.state === 'resolving';
  const tail = useLogTail(working ? entry.id : undefined, mergeLog(entry.id));
  const failed = entry.check?.ok === false && entry.check.output;
  const under = ({ name, state }: MergeStep) => {
    if (name === 'Merger agent' && state === 'run' && tail.length > 0) {
      return (
        <div className="group run-group is-running">
          <pre className="run-wrote" aria-label="The last lines it wrote">
            {tail.join('\n')}
          </pre>
        </div>
      );
    }
    if (name !== 'Check') return null;
    return (
      <RunCommands
        commands={page.commands}
        wrote={failed ? lastLines(failed, FAILED_LINES) : tail}
        onOpen={onLog}
      />
    );
  };
  return (
    <div className="run-steps">
      <ol className="run-items" aria-label="Its steps">
        {page.steps.map((step) => (
          <Item
            key={step.name}
            name={step.name}
            state={step.state}
            words={step.words}
            end={step.at}
          >
            {step.says && (
              <p className="run-says">{step.name === 'Approved' ? `“${step.says}”` : step.says}</p>
            )}
            {under(step)}
          </Item>
        ))}
      </ol>
    </div>
  );
}
