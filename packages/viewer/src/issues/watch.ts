// The label watch's verdicts on the Issues page (HV13a, decision 1105), pure: a row's chip and the
// card's line, from `/api/issues/watch`.
import type { IssueWatchVerdict } from '@symbiote/core';

/** `GET /api/issues/watch`: the label watched and each issue's verdict. */
export const WATCH_ADDRESS = '/api/issues/watch';

/** A row's chip: Let in or Left out, and why in its tip. */
export function verdictChip(verdict: IssueWatchVerdict): {
  word: string;
  tone: 'ok' | 'idle';
  tip: string;
} {
  if (verdict.verdict === 'let-in') {
    return {
      word: 'Let in',
      tone: 'ok',
      tip: `Labelled ${verdict.label} by ${verdict.by} (${verdict.access})`,
    };
  }
  return {
    word: 'Left out',
    tone: 'idle',
    tip:
      verdict.why === 'bot'
        ? `Labelled by a bot, ${verdict.by}: who asked it is not known`
        : `Labelled by ${verdict.by}, who has no write access`,
  };
}

/** The card's line: who set the label, their access, what the watch did. */
export function verdictLine(verdict: IssueWatchVerdict): string {
  const who = `${verdict.by} (${verdict.access === 'none' ? 'no access' : verdict.access})`;
  if (verdict.verdict === 'let-in') {
    return `Let in by the label watch: ${who} labelled it ${verdict.label}.`;
  }
  return verdict.why === 'bot'
    ? `Left out by the label watch: a bot, ${verdict.by}, labelled it ${verdict.label}; who asked it is not known.`
    : `Left out by the label watch: ${who} labelled it ${verdict.label}, without write access.`;
}
