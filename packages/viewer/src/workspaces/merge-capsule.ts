// A merge in the toolbar's middle (V119, decision 1263), on its own page and on its branch's workspace: how
// it goes in a line, how far its check is; opened, what it does and where its target is. Pure: tested in
// `test/merge-steps.test.ts`.
import type { MergeEntry } from '@symbiote/core';
import { clockWords, timeOfDay } from '../ui/clock-words.js';
import { plural } from '../ui/plural.js';
import type { CapsuleModel } from './capsule-words.js';
import { checkProgress, checkTime, expectedCheck, ordinal } from './merge-steps.js';
import { failedCheck, heldBy, listed, mergeState, toReview } from './merges.js';

const short = (sha: string) => sha.slice(0, 7);
const firstLine = (text: string) => text.split('\n')[0] ?? text;

export function mergeCapsule(
  entry: MergeEntry,
  /** The queue, with what landed: the last check that passed says how long this one takes. */
  entries: readonly MergeEntry[],
  now: number,
): CapsuleModel {
  const { state, into, check, conflicts = [], resolution, merge, message } = entry;
  const model = (
    tone: CapsuleModel['tone'],
    word: string,
    detail: string | undefined,
    { title = word, ...more }: Partial<CapsuleModel>,
  ): CapsuleModel => ({
    tone,
    word,
    ...(detail ? { detail } : {}),
    title,
    ...more,
    keys: [],
    merge: true,
  });
  const files = plural(conflicts.length, 'file');
  switch (state) {
    case 'queued': {
      const before = entries.filter((e) => e.state !== 'landed').indexOf(entry);
      const held = heldBy(entry, entries);
      return model(
        'idle',
        'Queued',
        before > 0 ? `${ordinal(before + 1)} in the queue` : `into ${into}`,
        {
          title: held ? `Another merge holds ${into}` : 'It waits its turn',
          says:
            held ??
            (before > 0
              ? `${plural(before, 'merge')} ${before === 1 ? 'goes' : 'go'} first.`
              : entry.recheck && merge
                ? `Its check runs again on ${short(merge)}, in a moment.`
                : 'It starts in a moment.'),
        },
      );
    }
    case 'merging':
      return model('run', 'Merging', `into ${into}`, {
        title: `Merging into ${into}`,
        says:
          entry.strategy === 'fast-forward'
            ? `${into} is to move to ${short(entry.head)}, with no merge commit.`
            : `It merges ${short(entry.head)} into ${into}, in a worktree of its own.`,
        note: `${into} moves only once it is checked.`,
      });
    case 'resolving':
      return model('run', 'Resolving conflicts', files, {
        title: `Resolving conflicts with ${into}`,
        says: `The merger agent answers each region that conflicts in ${listed(conflicts)}.`,
        note: `You review what it wrote before ${into} moves.`,
      });
    case 'checking': {
      const command = check?.commands[check.steps?.length ?? 0];
      const expected = check && expectedCheck(entries, check.commands);
      const at = checkTime(entry, expected, now);
      const progress = checkProgress(entry, entries, now);
      const ran = check?.started ? clockWords(now - Date.parse(check.started)) : undefined;
      const about = at?.split(' of ~')[1];
      return model('run', 'Checking the merge', command, {
        ...(at ? { at } : {}),
        ...(progress !== undefined ? { progress } : {}),
        says: `It runs ${command ?? 'its check'}${ran ? `, for ${ran}${about ? ` of about ${about}` : ''}` : ''}.`,
        note: `${into} moves only if it passes.`,
      });
    }
    case 'ready':
      return model('you', 'Ready to land', `into ${into}`, {
        title: `Ready to land in ${into}`,
        says: mergeState(entry).text,
        note: `${into} moves when you land it.`,
      });
    case 'needs-you':
      if (toReview(entry)) {
        return model(
          'you',
          'Review the resolution',
          plural(resolution?.regions.length ?? 0, 'region'),
          {
            title: 'The merger agent resolved the conflicts',
            says: mergeState(entry).text,
            note: `${into} moves once you approve.`,
          },
        );
      }
      if (resolution?.needsYou) {
        return model('you', 'Asks you', firstLine(resolution.needsYou), {
          title: 'The merger agent asks you',
          says: resolution.needsYou,
          note: 'With your answer, it resolves the conflicts again.',
        });
      }
      if (entry.behind) {
        return model(
          'you',
          'Cannot fast-forward',
          `${into} has ${plural(entry.behind, 'more commit')}`,
          { says: mergeState(entry).text, note: `${into} did not move.` },
        );
      }
      if (conflicts.length > 0) {
        return model('you', 'Conflicts', `with ${into} in ${files}`, {
          title: `Conflicts with ${into}`,
          says: listed(conflicts),
          note: `${into} did not move.`,
        });
      }
      return model('you', 'Needs you', message && firstLine(message), {
        ...(message ? { says: message } : {}),
        note: `${into} did not move.`,
      });
    case 'failed': {
      const ran = check && failedCheck(check);
      if (check?.ok === false) {
        return model('error', 'Check failed', check.failed, {
          title: 'The check failed on the merge',
          says: ran ?? mergeState(entry).text,
          note: `${into} did not move.`,
        });
      }
      return model('error', 'Failed', message && firstLine(message), {
        title: 'The merge failed',
        ...(message ? { says: message } : {}),
        note: `${into} did not move.`,
      });
    }
    case 'landed':
      return model('ok', 'Landed', `in ${into}`, {
        ...(entry.landed ? { at: timeOfDay(entry.landed) } : {}),
        title: `Landed in ${into}`,
        says: mergeState(entry)
          .text.replace(/^Landed: /, '')
          .replace(/, checked in [^,]+/, ''),
      });
  }
}
