// Hive mode's Overview (V91, decisions 856–857; V119): the stopped workspaces called out with why, those in
// flight on their stage tracks, landed today; beside them the day in numbers, the limits Hive keeps (pacing,
// budget) and today's events.
import { Fragment, useEffect, useMemo, useState } from 'react';
import type {
  AgentLevels,
  HiveLandingSetting,
  HivePacingSetting,
  WorkKind,
  WorkspaceDay,
  WorkspaceHive,
} from '@symbiote/core';
import { TurnOffHive } from '../settings/HiveOff.js';
import { runHref } from '../workspaces/tab-address.js';
import { useShell } from '../shell/shell-context.js';
import { AGENT_NAMES as USAGE_AGENTS, shownWindows, usageTone } from '../shell/usage.js';
import { useUsage } from '../shell/useUsage.js';
import { timeOfDay } from '../ui/clock-words.js';
import { Gauge } from '../ui/Gauge.js';
import { getJson } from '../ui/http.js';
import { PausedIcon, StoppedIcon } from '../ui/icons.js';
import { Inspector, InspectorButton, useInspector } from '../ui/Inspector.js';
import { Loading } from '../ui/Loading.js';
import { PageHead } from '../ui/PageHead.js';
import { plural } from '../ui/plural.js';
import { StageTrack } from '../ui/StageTrack.js';
import { tip } from '../ui/tip.js';
import { useNow, useSecondsWhile } from '../workspaces/clock.js';
import { liveWords } from '../workspaces/hive-live.js';
import { landingLine } from '../workspaces/hive-rounds.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { hiveSteps } from '../workspaces/workspace-steps.js';
import { workspaceName } from '../workspaces/workspaces.js';
import { activityText } from '../workspaces/workspace-next.js';
import { modelName } from '../workspaces/run-choices.js';
import { isToday } from '../ui/day.js';
import { hiveFeed } from './feed.js';
import {
  flightRows,
  hiveFigures,
  landedRows,
  stoppedRows,
  type FlightRow,
  type HiveFigures,
  type LandedRow,
  type StoppedRow,
} from './hive-overview.js';
import { Since } from '../workspaces/Since.js';
import { Feed } from './parts.js';
import { NoCommits } from '../setup/NoCommits.js';
import { useUnborn } from '../setup/useUnborn.js';
import { useDay } from './useDay.js';
import { dollars, medianWords, resetsWords, windowName } from './words.js';

/** How many stopped workspaces are called out before "and N more" (decision 857). */
const STOPPED_SHOWN = 3;

/**
 * The running reviewer's model and level (HV3, decision 680): the project's, else Symbiote's
 * default, as Settings reads them (`GET /api/hive/reviewer/efforts`).
 */
export function reviewerWords(levels: AgentLevels | null): string | null {
  if (!levels) return null;
  const agent = levels.agents[0];
  const model = levels.model ?? agent?.defaultModel?.id;
  const effort = levels.effort ?? agent?.efforts?.default;
  if (!model && !effort) return null;
  return [model ? modelName(model) : 'Default model', effort].filter(Boolean).join(', ');
}

/**
 * Hive's settings the Limits show, read once (Settings changes them; decision 851); Start's in Hive
 * mode too (V92).
 */
export function useHiveSettings() {
  const [pacing, setPacing] = useState<HivePacingSetting | null>(null);
  const [landing, setLanding] = useState<HiveLandingSetting | null>(null);
  const [reviewer, setReviewer] = useState<AgentLevels | null>(null);
  useEffect(() => {
    let live = true;
    getJson<HivePacingSetting>('/api/hive/pacing')
      .then((read) => live && setPacing(read))
      .catch(() => {});
    getJson<HiveLandingSetting>('/api/hive/landing')
      .then((read) => live && setLanding(read))
      .catch(() => {});
    getJson<AgentLevels>('/api/hive/reviewer/efforts')
      .then((read) => live && setReviewer(read))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return { pacing, landing, reviewer };
}

export function HiveOverview() {
  const shell = useShell();
  const state = useWorkspaces();
  const { day, today } = useDay(state);
  const workspaces = useMemo(() => state.list?.workspaces ?? [], [state.list]);
  const { pacing, landing, reviewer } = useHiveSettings();
  const side = useInspector('symbiote.viewer.overview', 'overview');

  const flight = useMemo(() => flightRows(workspaces, day), [workspaces, day]);
  const stopped = useMemo(() => stoppedRows(workspaces), [workspaces]);
  const landed = useMemo(
    () => landedRows(day, workspaces).filter((row) => isToday(row.at, today)),
    [day, workspaces, today],
  );
  const unborn = useUnborn();
  const figures = hiveFigures(workspaces, day, today);
  const feed = hiveFeed(day, workspaces, today);
  const by = landing?.by === 'request' ? 'through a pull request' : 'through the merge queue';

  return (
    <div className="page overview under" data-mode="hive">
      <PageHead
        className="overview-head"
        title="Overview"
        line={day && landing ? `Hive lands in ${day.into ?? 'its start branch'} ${by}` : null}
        actions={
          <>
            <TurnOffHive
              label="Turn Off Hive…"
              onError={(text) => text && shell?.notify({ text, error: true })}
            />
            {!unborn && (
              <button
                type="button"
                className="button"
                {...tip('Give Hive a goal: it drives the workspace to landed', { keys: 'n' })}
                onClick={() => shell?.startWorkspace()}
              >
                New Goal
              </button>
            )}
          </>
        }
        end={<InspectorButton state={side} />}
      />
      <div className="panes">
        <section className="pane" aria-label="Hive’s work">
          {unborn ? (
            <NoCommits>Hive starts a goal from a commit, and there is none.</NoCommits>
          ) : (
            <div className="hive-pane">
              {stopped.slice(0, STOPPED_SHOWN).map((row) => (
                <StoppedCard key={row.branch} row={row} />
              ))}
              {stopped.length > STOPPED_SHOWN && (
                <p className="overview-more">
                  And {plural(stopped.length - STOPPED_SHOWN, 'more stopped workspace')} in the
                  sidebar
                </p>
              )}
              <Flight rows={flight} />
              <Landed rows={landed} read={day !== null} />
            </div>
          )}
        </section>
        <Inspector state={side} label="The day" className="overview-side" min={300}>
          <Today figures={figures} read={day !== null} />
          <Limits pacing={pacing} landing={landing} reviewer={reviewer} day={day} />
          <section className="inspector-section" aria-label="Earlier today">
            <h2 className="section-head">
              Earlier today
              <span className="end">
                <a className="link" href="/workspace-history">
                  History
                </a>
              </span>
            </h2>
            <Feed items={feed} read={day !== null} />
          </section>
        </Inspector>
      </div>
    </div>
  );
}

/** A workspace Hive stopped, called out with why (decision 857). */
function StoppedCard({ row }: { row: StoppedRow }) {
  const why = row.note
    ? `${row.note.charAt(0).toUpperCase()}${row.note.slice(1)}`
    : 'Hive cannot go on';
  return (
    <section className="stopped-card" aria-label={`Stopped: ${row.title}`}>
      <StoppedIcon />
      <div>
        <h2>{row.title}</h2>
        <p {...tip(why)}>
          Stopped after {row.round} of {plural(row.rounds, 'round')}. {why}
        </p>
      </div>
      {/* Its Run tab's address (V92): the shell opens it in place. */}
      <a
        className="button secondary"
        href={runHref(row.branch)}
        {...tip('Its run: each round, what failed')}
      >
        Read Why
      </a>
    </section>
  );
}

/** What Hive writes, checks, reviews and lands now; of more than one kind, one can be picked. */
function Flight({ rows }: { rows: readonly FlightRow[] }) {
  const [kind, setKind] = useState<WorkKind | 'all'>('all');
  const kinds = [...new Set(rows.flatMap(({ workspace: w }) => (w.kind ? [w.kind] : [])))];
  const shown = kind === 'all' ? rows : rows.filter((row) => row.workspace.kind === kind);
  return (
    <section aria-label="In flight">
      <header className="overview-group">
        <h2>In flight</h2>
        {kinds.length > 1 && (
          <select
            aria-label="Which kinds"
            value={kind}
            onChange={(event) => setKind(event.target.value as WorkKind | 'all')}
          >
            <option value="all">All kinds</option>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        )}
      </header>
      {shown.length === 0 ? (
        <p className="overview-none">Nothing in flight. A new goal starts a workspace.</p>
      ) : (
        <table className="overview-table tall">
          <colgroup>
            <col />
            <col className="col-stage" />
            <col className="col-round" />
            <col className="col-time" />
            <col className="col-spend" />
          </colgroup>
          <thead>
            <tr>
              <th>Workspace</th>
              <th>Stage</th>
              <th className="num">Round</th>
              <th className="num">Time</th>
              <th className="num">Spend</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <FlightTableRow key={row.workspace.branch} row={row} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Each step in flight in a word, as the proof says it. */
const STEP_WORDS: Partial<Record<WorkspaceHive['step'], string>> = {
  writing: 'Writing',
  checking: 'Checking',
  reviewing: 'Reviewing',
  landing: 'Landing',
};

/** A workspace in flight on its stage track: what runs now, its round, time and spend. */
function FlightTableRow({ row }: { row: FlightRow }) {
  const { workspace, hive, spend } = row;
  const model = hiveSteps(hive);
  const now = useSecondsWhile(hive.live !== undefined);
  const live = liveWords(hive, now || Date.now());
  const doing = workspace.activity?.doing;
  const head = (live?.head ?? STEP_WORDS[hive.step] ?? model.word).replace(
    / (\d+)\/(\d+)$/,
    ' $1 of $2',
  );
  // What runs now, as recorded: the check's command, what the reviewer runs, the writer's tool, the
  // landing's state; how long the command has run is in its tip.
  const words = live
    ? [head, live.detail?.replace(/^Bash: /, '')].filter(Boolean).join(': ')
    : hive.step === 'landing'
      ? landingLine(hive.landing, hive.request)
      : doing && 'tool' in doing
        ? activityText(doing)
        : head;
  const name = workspaceName(workspace);
  return (
    <tr>
      <td>
        <a
          href={`/?branch=${encodeURIComponent(workspace.branch)}`}
          {...tip([name, workspace.branch, words, live?.time].filter(Boolean).join('\n'))}
        >
          {name}
        </a>
        <small>{words}</small>
      </td>
      <td>
        <StageTrack steps={model.steps} at={model.at} state={model.mark} />
      </td>
      <td className="num">
        {hive.round} of {hive.rounds}
      </td>
      <td className="num">
        <Since since={workspace.created} />
      </td>
      <td className="num">{spend ? dollars(spend.total) : ''}</td>
    </tr>
  );
}

/** What landed today, or was answered. */
function Landed({ rows, read }: { rows: readonly LandedRow[]; read: boolean }) {
  return (
    <section aria-label="Landed today">
      <header className="overview-group">
        <h2>Landed today</h2>
      </header>
      {rows.length === 0 ? (
        <p className="overview-none">
          {read ? 'Nothing landed yet today.' : <Loading inline>Reading the day…</Loading>}
        </p>
      ) : (
        <table className={`overview-table ${rows.some(sentOf) ? 'sent' : ''}`}>
          <colgroup>
            <col className="col-landed" />
            <col />
            <col className="col-commit" />
            <col className="col-spend" />
            <col className="col-time" />
          </colgroup>
          <thead>
            <tr>
              <th>Workspace</th>
              <th>Rounds</th>
              <th>Commit</th>
              <th className="num">Spend</th>
              <th className="num">Landed</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.branch}>
                <td>
                  <span {...tip(`${row.title}\n${row.branch}`)}>{row.title}</span>
                </td>
                <td className="muted">{roundsOf(row)}</td>
                <td className="muted">
                  {row.merge && <code>{row.merge.slice(0, 7)}</code>} {sentOf(row)}
                </td>
                <td className="num">{dollars(row.spend)}</td>
                <td className="num muted">{timeOfDay(row.at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** "2 rounds, 1 defect"; a spike's report has none. */
const roundsOf = ({ answered, rounds, defects }: LandedRow) =>
  answered
    ? 'Answered'
    : [plural(rounds, 'round'), defects > 0 && plural(defects, 'defect')]
        .filter(Boolean)
        .join(', ');

/** Its request, or that it is not on the remote: pushed is as it should be. */
const sentOf = ({ request, pushed }: LandedRow) =>
  request ?? (pushed === false ? 'not pushed' : '');

/** The day in numbers (decision 856's five figures, less what the tables show). */
function Today({ figures, read }: { figures: HiveFigures; read: boolean }) {
  const { landed, defects, timeToLand, spend } = figures;
  const week = landed.perDay.reduce((sum, count) => sum + count, 0);
  const facts: [string, string][] = [
    [
      'Landed',
      landed.today === 0
        ? 'None yet'
        : `${landed.today}, ${landed.notPushed === 0 ? 'all pushed' : `${landed.notPushed} not pushed`}`,
    ],
    ['This week', plural(week, 'landing')],
    [
      'Defects',
      defects.today === 0
        ? 'None found'
        : `${defects.today} proven by ${defects.today === 1 ? 'a failing test' : 'failing tests'}`,
    ],
    ...(timeToLand.medianMs !== null
      ? ([['To land', `${medianWords(timeToLand.medianMs)}, the median`]] as [string, string][])
      : []),
    [
      'Spend',
      [
        dollars(spend.today),
        spend.perLanding !== null
          ? `${dollars(spend.perLanding)} a landing`
          : spend.workspaces > 0 && `in ${plural(spend.workspaces, 'workspace')}`,
      ]
        .filter(Boolean)
        .join(', '),
    ],
  ];
  return (
    <section className="inspector-section" aria-label="Today">
      <h2 className="section-head">Today</h2>
      {read ? (
        <dl className="fact-list">
          {facts.map(([name, value]) => (
            <Fragment key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </Fragment>
          ))}
        </dl>
      ) : (
        <Loading inline>Reading the day…</Loading>
      )}
    </section>
  );
}

/** Hive's limits (HV5): usage against where it pauses, the budget, rounds, reviewer, landing. */
function Limits({
  pacing,
  landing,
  reviewer,
  day,
}: {
  pacing: HivePacingSetting | null;
  landing: HiveLandingSetting | null;
  reviewer: AgentLevels | null;
  day: WorkspaceDay | null;
}) {
  const report = useUsage();
  const now = useNow();
  const claude = report?.subscriptions.find((s) => s.agent === 'claude');
  const pauseAt = pacing?.pauseAt;
  // Hive's round cap as its records say it (HV2): no setting holds it.
  const rounds = day?.hive[0]?.rounds;
  const facts: [string, string | null][] = [
    [
      'Budget',
      pacing && (pacing.budget === null ? 'None' : `${dollars(pacing.budget)} a workspace`),
    ],
    ['Rounds', rounds === undefined ? null : `${rounds} at most`],
    ['Reviewer', reviewerWords(reviewer)],
    ['Lands by', landing && (landing.by === 'request' ? 'A pull request' : 'The merge queue')],
  ];
  return (
    <section className="inspector-section" aria-label="Limits">
      <h2 className="section-head">
        Limits
        <span className="end">
          <a className="link" href="/settings">
            Settings
          </a>
        </span>
      </h2>
      {pacing?.pause && (
        <p className="overview-paused">
          <PausedIcon />
          Hive waits for usage before it starts an agent
        </p>
      )}
      {claude ? (
        shownWindows(claude).map((w) => {
          const name = `${USAGE_AGENTS.claude} usage, ${w.minutes === 300 ? '5 hours' : windowName(w.minutes).toLowerCase()}`;
          const resets = resetsWords(w, now);
          const help = [
            typeof pauseAt === 'number'
              ? `Hive pauses at ${pauseAt} %`
              : pauseAt === false && 'Hive does not pause for usage',
            resets && `${resets.charAt(0).toUpperCase()}${resets.slice(1)}`,
          ].filter(Boolean);
          return (
            <div key={w.minutes} className="overview-limit">
              <p>
                {name}
                <b>{Math.round(w.usedPercent)} %</b>
              </p>
              <Gauge
                percent={w.usedPercent}
                {...(typeof pauseAt === 'number' ? { mark: pauseAt } : {})}
                tone={usageTone(w.usedPercent, claude.limited, w.warning)}
                label={`${name}: ${Math.round(w.usedPercent)} % used`}
              />
              {help.length > 0 && <small>{help.join('. ')}</small>}
            </div>
          );
        })
      ) : (
        <p className="muted">
          {report?.off ? 'Usage is not read here.' : 'Claude’s usage is not read yet.'}
        </p>
      )}
      <dl className="fact-list">
        {facts.map(
          ([name, value]) =>
            value && (
              <Fragment key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </Fragment>
            ),
        )}
      </dl>
    </section>
  );
}
