// A change's findings under its workspace on the Overview (V119, decision 1268): enough to see whether to
// look now. The first errors in core's words, its warnings summed by rule. Pure.
import type { RuleId, WorkspaceFindings } from '@symbiote/core';
import { findingMessage } from '../diff/finding-message.js';
import { plural } from '../ui/plural.js';

export interface FindingLine {
  tone: 'error' | 'warning';
  words: string;
  /** The code its words name. */
  names: string[];
}

/** A rule's findings, in words that can be counted. */
const RULES: Record<RuleId, [one: string, many: string]> = {
  'orphan-added': ['unused addition', 'unused additions'],
  'signature-changed': ['changed signature', 'changed signatures'],
  'removed-still-referenced': ['removal still in use', 'removals still in use'],
  'exported-api-changed': ['public API change', 'public API changes'],
};

/**
 * What to say of a change's findings; nothing when it was not analyzed, or has none. Once it was
 * checked (V120), its errors alone: its review begins with what no test holds, not with warnings.
 */
export function findingLines(
  found: WorkspaceFindings['graphs'][number] | undefined,
  checked = false,
): FindingLine[] {
  if (!found) return [];
  const { errors, first = [], rules = {} } = found;
  const warnings = checked ? 0 : found.warnings;
  const lines: FindingLine[] = first
    .filter((finding) => finding.severity === 'error')
    .map(({ message, names }) => ({ tone: 'error', words: findingMessage(message), names }));
  const more = errors - lines.length;
  if (more > 0) {
    const words = lines.length > 0 ? `${more} more ${more === 1 ? 'error' : 'errors'}` : null;
    lines.push({ tone: 'error', words: words ?? plural(errors, 'error'), names: [] });
  }
  const alone = first.find((finding) => finding.severity === 'warning');
  if (alone && warnings === 1) {
    lines.push({ tone: 'warning', words: findingMessage(alone.message), names: alone.names });
  } else if (warnings > 0) {
    const by = (Object.entries(rules) as [RuleId, number][]).map(
      ([rule, count]) => `${count} ${RULES[rule][count === 1 ? 0 : 1]}`,
    );
    const words = [plural(warnings, 'warning'), by.join(', ')].filter(Boolean).join(': ');
    lines.push({ tone: 'warning', words, names: [] });
  }
  return lines;
}
