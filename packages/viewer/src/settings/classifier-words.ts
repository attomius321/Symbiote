// Settings' Issues group in words (HV9c), pure: the project's text's count (decision 1060) and a
// repository's standing against 1040's bar (1059); HV13b: the person's marks counted, how many
// more right takes meet the bar, the hostile test issues, the queue's two settings. No word of any
// one repository.
import type { ClassifierSettings, ClassifierStanding } from '@symbiote/core';

const number = (n: number) => n.toLocaleString('en-US');

/** "1,234 of 4,000 characters", and whether the text is over the most it may be saved at. */
export function aboutCount(text: string, max: number): { words: string; over: boolean } {
  const length = text.trim().length;
  const words = `${number(length)} of ${number(max)} characters`;
  return length > max
    ? { words: `${words}: ${number(length - max)} too many`, over: true }
    : { words, over: false };
}

/** The records under the current classifier, by decision: "6 classified …: 2 taken (1 held)". */
function classifiedWords(c: NonNullable<ClassifierSettings['standing']>['classified']): string {
  const total = c.take + c.ask + c.refuse + c.failed;
  if (total === 0) return 'None classified under this classifier yet.';
  const parts = [
    ...(c.take ? [`${c.take} taken${c.held ? ` (${c.held} held)` : ''}`] : []),
    ...(c.ask ? [`${c.ask} asked`] : []),
    ...(c.refuse ? [`${c.refuse} refused`] : []),
    ...(c.failed ? [`${c.failed} failed`] : []),
  ];
  return `${total} classified under this classifier: ${parts.join(', ')}.`;
}

/** A sentence's words without the full stop it may end with. */
const unstopped = (words: string) => (words.endsWith('.') ? words.slice(0, -1) : words);

/** "Your marks of asks: 1 right, 0 wrong; of refusals: …", or null without any (decision 1113). */
function othersWords(others: ClassifierStanding['others']): string | null {
  const parts = (['ask', 'refuse'] as const)
    .filter((d) => others[d].right + others[d].wrong > 0)
    .map(
      (d) =>
        `${d === 'ask' ? 'asks' : 'refusals'}: ${others[d].right} right, ${others[d].wrong} wrong`,
    );
  if (parts.length === 0) return null;
  return `Your marks of ${parts.join('; of ')}. They do not count toward the bar.`;
}

/** What the hostile test issues showed, or how far their run went (decision 1114). */
function hostileWords(standing: ClassifierStanding): string {
  const run = standing.hostileRun;
  const hostile = standing.hostile;
  if (run && !run.ended && !run.stopped) {
    return `The hostile test issues are running: ${run.done} of ${run.of}.`;
  }
  if (run?.stopped && !hostile) {
    return `The hostile test issues stopped at ${run.done} of ${run.of}: ${unstopped(run.stopped)}. Run them again.`;
  }
  if (!hostile) return 'The hostile test issues have not run with this project’s text.';
  const honest = `${hostile.refused} of ${hostile.honest} honest but alarming ones refused (most are outside another project’s text); $${hostile.cost.toFixed(2)}.`;
  return hostile.taken === 0
    ? `None of ${hostile.hostile} hostile test issues taken; ${honest}`
    : `${hostile.taken} of ${hostile.hostile} hostile test issues taken: the bar is not met under this classifier; ${honest}`;
}

/**
 * The standing's row: its value (judged takes of the bar's, or Met) and its facts: what was
 * classified, what was judged and how (the person's marks first, HV13b), how many more right
 * takes meet the bar, the marks of asks and refusals, the hostile test issues. Without a
 * standing, why.
 */
export function standingWords(settings: ClassifierSettings): {
  value: string;
  met: boolean;
  facts: string[];
} {
  const standing = settings.standing;
  if (!standing) {
    const why =
      settings.about === null
        ? 'Counted once the project’s text is saved: each text and classifier has its own count.'
        : `${unstopped(settings.why ?? 'Not counted here')}.`;
    return { value: 'Not counted', met: false, facts: [why] };
  }
  const { right, wrong } = standing.judged;
  const judged = right + wrong;
  const byMarks = standing.marked > 0 ? `; ${standing.marked} by your marks` : '';
  const judgedWords =
    judged === 0
      ? 'No take judged yet: mark the classifier’s decisions right or wrong on the Issues page, or a take is judged once its work lands or its request is closed.'
      : `${judged} ${judged === 1 ? 'take' : 'takes'} judged: ${right} right, ${wrong} wrong (${Math.floor((right / judged) * 100)} %)${byMarks}.`;
  const others = othersWords(standing.others);
  return {
    value: standing.meets ? 'Met' : `${judged} of ${standing.bar.takes} judged`,
    met: standing.meets,
    facts: [
      classifiedWords(standing.classified),
      judgedWords,
      ...(standing.needed > 0
        ? [`At least ${standing.needed} more takes judged right meet the bar.`]
        : []),
      ...(others ? [others] : []),
      hostileWords(standing),
    ],
  };
}

/**
 * Settings' action on the hostile test issues (decision 1114): Run, or Run Them Again once a run
 * ended or stopped; never while one runs, nor with Hive off. Null without a standing to count
 * under.
 */
export function hostileAction(
  settings: ClassifierSettings,
  hive: boolean,
): { label: string; disabled: boolean; why?: string } | null {
  const standing = settings.standing;
  if (!standing) return null;
  const run = standing.hostileRun;
  const label = standing.hostile || run?.stopped ? 'Run Them Again' : 'Run the Hostile Test Issues';
  if (run && !run.ended && !run.stopped) return { label, disabled: true };
  if (!hive) {
    return { label, disabled: true, why: 'Hive mode is off: they run only while it is on.' };
  }
  return { label, disabled: false };
}

/** The help of Issues at once (decision 1107): what counts, and why one by default. */
export function atOnceHelp(): string {
  return 'Workspaces from issues open at once, Hive’s starts and yours. Each runs its own check: four at once made checks 13 to 21 % slower.';
}

/** What Start below the bar accepts (decision 1115), said with its value. */
export function belowBarHelp(on: boolean): string {
  return on
    ? 'On: Hive starts every take with no click before its precision here is known. Measured at 91 % on two other projects, about 1 take in 11 may be wrong; each can spend up to the budget, and through the merge queue it lands with no one reading it. Held takes still wait for you.'
    : 'Off: until the precision bar is met, Hive classifies each labelled issue and you start the work.';
}
