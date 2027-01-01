// New Goal, New Workspace in Hive mode (V92, decision 871): the check Hive will run, under Done when,
// and how Hive runs the goal — its four steps with this repository's facts, then its rounds, budget and
// pause — from what Settings' Hive mode page sets.
import { Fragment, useEffect, useState } from 'react';
import type { HiveState } from '@symbiote/core';
import { dollars } from '../overview/words.js';
import { reviewerWords, useHiveSettings } from '../overview/HiveOverview.js';
import { Group, Row } from '../ui/Group.js';
import { getJson } from '../ui/http.js';
import { WarningIcon } from '../ui/icons.js';
import { plural } from '../ui/plural.js';
import { checkFile } from './brief.js';

/**
 * What a start in Hive says of the repository (`/api/hive/state`): the check Hive would run
 * (undefined while read, null when none is set) and the folder Claude Code does not trust (HV7a).
 */
export function useHiveStart(on: boolean): {
  check: HiveState['check'] | null | undefined;
  untrusted?: string;
} {
  const [read, setRead] = useState<{ check: HiveState['check'] | null; untrusted?: string }>();
  useEffect(() => {
    if (!on) return;
    let live = true;
    getJson<HiveState>('/api/hive/state')
      .then(
        (state) =>
          live &&
          setRead({
            check: state.check ?? null,
            ...(state.untrusted ? { untrusted: state.untrusted } : {}),
          }),
      )
      .catch(() => live && setRead({ check: null }));
    return () => {
      live = false;
    };
  }, [on]);
  return read ?? { check: undefined };
}

/**
 * The folder Claude Code does not trust (HV7a, decision 1098), said before the writer starts:
 * Hive holds its start until the person trusts it, then starts it by itself.
 */
export function HiveTrustLine({ folder }: { folder: string | undefined }) {
  if (!folder) return null;
  return (
    <p className="start-said warned" role="note">
      <WarningIcon />
      <span>
        Claude Code does not trust <code>{folder}</code>: the writer waits until it does. Run{' '}
        <code>claude</code> there once and accept; Hive starts it then.
      </span>
    </p>
  );
}

/** A check's commands in a sentence: "`npm ci`, `npm run lint` and `npm test`". */
export function CommandWords({ commands }: { commands: readonly string[] }) {
  return commands.map((command, i) => (
    <Fragment key={command}>
      {i > 0 && (i === commands.length - 1 ? ' and ' : ', ')}
      <code>{command}</code>
    </Fragment>
  ));
}

/** Hive's check, under Done when: its commands and where from; none, said with the warning's sign. */
export function HiveCheckLine({ check }: { check: HiveState['check'] | null | undefined }) {
  if (check === undefined) return null;
  if (check === null) {
    return (
      <p className="start-said warned" role="note" aria-label="Hive’s check">
        <WarningIcon />
        <span>
          No check is set: Hive reviews each commit without one. Set <code>merge.checks</code> in{' '}
          <code>symbiote/config.json</code>.
        </span>
      </p>
    );
  }
  return (
    <p className="start-said" role="note" aria-label="Hive’s check">
      <span>
        Hive runs <CommandWords commands={check.commands} /> on each commit, from{' '}
        {checkFile(check.source)}.
      </span>
    </p>
  );
}

/** How Hive runs the goal (decision 871): its steps with this repository's facts, then its limits. */
export function HiveHow({
  check,
  into,
}: {
  check: HiveState['check'] | null | undefined;
  /** The branch it starts from, where it lands. */
  into: string;
}) {
  const { pacing, landing, reviewer } = useHiveSettings();
  const reviewerName = reviewerWords(reviewer)?.split(', ')[0] ?? 'The reviewer';
  return (
    <>
      <Group title="How Hive runs it">
        <Row name="Write" about="In its own worktree. Hive answers its questions." />
        <Row
          name="Check"
          about={
            check
              ? `${plural(check.commands.length, 'command')} on each commit. Failures go back.`
              : 'No check is set: Hive reviews without one.'
          }
        />
        <Row name="Review" about={`${reviewerName} proves defects with failing tests.`} />
        <Row
          name="Land"
          about={
            landing?.by === 'request'
              ? `A pull request into ${into}. Your merge lands it.`
              : `Merge queue into ${into}, then both pushed.`
          }
        />
      </Group>
      <Group title="Limits">
        <Row name="Rounds">
          <span className="start-value">{pacing?.rounds}</span>
        </Row>
        <Row name="Budget">
          <span className="start-value">
            {pacing?.budget != null ? dollars(pacing.budget) : 'None'}
          </span>
        </Row>
        <Row name="Pauses at">
          <span className="start-value">
            {pacing?.pauseAt === false ? 'Never' : `${pacing?.pauseAt ?? 90} % of usage`}
          </span>
        </Row>
      </Group>
    </>
  );
}
