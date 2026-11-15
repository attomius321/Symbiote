// Settings' label watch in words (HV13a, decisions 1101, 1104, 1105), pure: how often, and the
// watch's state — reading, paused while Hive is off, off, or why it cannot read.
import type { IssueWatchSetting } from '@symbiote/core';

/** An interval in seconds as a person says it: "30 s", "1 min", "1 h". */
export function everyWords(seconds: number): string {
  if (seconds % 3600 === 0) return `${seconds / 3600} h`;
  if (seconds % 60 === 0 && seconds >= 60) return `${seconds / 60} min`;
  return `${seconds} s`;
}

/** The watch row's value, its tone and its line of help. */
export function watchState(setting: IssueWatchSetting): {
  value: string;
  tone: 'ok' | 'info' | 'idle' | 'error';
  help: string;
} {
  if (setting.blocked) return { value: 'Cannot read', tone: 'error', help: setting.blocked.why };
  const read = setting.read;
  const last = !read
    ? ''
    : read.problem
      ? ` Last read failed: ${read.problem.replace(/\.$/, '')}.`
      : ` Last read: ${read.issues} labelled, ${read.letIn} let in, ${read.leftOut} left out.`;
  if (!setting.on) {
    return {
      value: 'Off',
      tone: 'idle',
      help: `Off: an issue comes in only through Start in Hive or Nucleus.${read?.problem ? last : ''}`,
    };
  }
  if (!setting.hive) {
    return {
      value: 'Paused',
      tone: 'info',
      help: 'Paused while Hive is off: nothing is read until it is on.',
    };
  }
  const project = setting.forge?.project ?? 'the repository';
  return {
    value: 'Reading',
    tone: 'ok',
    help: `Every ${everyWords(setting.every)}: the open issues labelled ${setting.label}. An issue comes in when someone who may write to ${project} set the label; anyone else’s is left out.${last}`,
  };
}

/** Saved: what the watch does now, in a line. */
export function watchSaved(setting: IssueWatchSetting): string {
  if (!setting.on) return 'Saved. The label watch is off.';
  return `Saved. Hive reads issues labelled ${setting.label} every ${everyWords(setting.every)}${setting.hive ? '' : ' once it is on'}.`;
}
