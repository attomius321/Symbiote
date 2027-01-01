import { Fragment, useEffect, useState } from 'react';
import type {
  AgentLevels,
  HiveLandingSetting,
  HiveLandsBy,
  HivePacingSetting,
  HiveReachSetting,
  HiveState,
  OrchestratorState,
} from '@symbiote/core';
import { useHive } from '../shell/hive.js';
import { useShell } from '../shell/shell-context.js';
import { Help } from '../ui/Help.js';
import { Loading } from '../ui/Loading.js';
import { StatusLabel } from '../ui/StatusLabel.js';
import { getJson } from '../ui/http.js';
import { HexagonIcon, ShieldIcon } from '../ui/icons.js';
import { plural } from '../ui/plural.js';
import { pauseWords } from '../workspaces/hive-rounds.js';
import { HiveIssues } from './HiveIssues.js';
import { TurnOffHive } from './HiveOff.js';
import {
  budgetOf,
  checkSource,
  FORGE_NAMES,
  LANDS_BY,
  pauseAtWords,
  pauseChoices,
  REACHES,
  reachHelp,
  restartChoices,
  roundChoices,
  sinceWords,
} from './hive-switch.js';
import { HiveGroup, LevelSelects, useHiveSetting, type Said } from './hive-setting.js';
import {
  GROUPS,
  GROUP_HELP,
  GROUP_NAMES,
  limitsHelp,
  limitsSaved,
  proofWords,
  savedWords,
} from './orchestrator-words.js';
import {
  Choice,
  Codes,
  Column,
  Columns,
  Group,
  Row,
  SettingsAlert,
  SettingsSection,
  Switch,
  Warned,
} from './SettingsSection.js';
import { TurnOnHive } from './TurnOnHive.js';

/** What this section keeps in `symbiote/config.json`. */
const KEYS = [
  'hive.lands',
  'hive.usage.pauseAt',
  'hive.budget',
  'hive.rounds',
  'hive.restarts',
  'hive.reviewer.*',
  'hive.classifier.*',
  'hive.issues.watch',
  'hive.issues.atOnce',
  'hive.issues.startBelowBar',
  'hive.issues.about',
  'hive.issues.lands',
  'hive.issues.answer',
  'hive.issues.labels',
  'hive.sandbox.allowedDomains',
];

/**
 * Hive Mode (V82, decision 613; V92, decision 870): Hive's switch and its settings in groups —
 * Landing, Limits, the running reviewer, Issues, Alpha Ceph — in both modes. The toolbar turns it on
 * in Hive's red, which asks first, or off in red words, which asks while Hive's work is in flight
 * (771). Kept for this repository, out of git (decision 621).
 */
export function HivePage({
  onChecks,
}: {
  /** Opens the Checks section, where the check is set (fix/settings-page). */
  onChecks: () => void;
}) {
  const on = useHive();
  const repo = useShell()?.repo ?? 'this repository';
  const [state, setState] = useState<HiveState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<Said | null>(null);
  const says = { said, onSaid: setSaid };

  // Since when it is on, and the check Hive would run: read again as it turns on or off.
  useEffect(() => {
    let live = true;
    getJson<HiveState>('/api/hive/state')
      .then((read) => live && setState(read))
      .catch(() => live && setState({ on, normal: [], flight: [] }));
    return () => {
      live = false;
    };
  }, [on]);

  return (
    <SettingsSection
      label="Hive Mode"
      line={
        on
          ? `On for ${repo}${state?.since ? ` since ${sinceWords(state.since)}` : ''}`
          : `Off for ${repo}`
      }
      actions={
        on ? (
          <TurnOffHive label="Turn Off Hive…" onError={setError} />
        ) : (
          // Asked first, always (HV4); the question's read shows its check here too (V92, 872).
          <TurnOnHive
            label="Turn On Hive Mode…"
            onError={setError}
            onAsking={(read) => {
              if (read) setState(read);
            }}
          />
        )
      }
    >
      {error && <SettingsAlert error>{error}</SettingsAlert>}
      {state?.untrusted && (
        <SettingsAlert role="note" className="hive-untrusted">
          Claude Code does not trust <code>{state.untrusted}</code>: Hive’s writers wait until it
          does. Run <code>claude</code> there once and accept; Hive starts them then.
        </SettingsAlert>
      )}
      <Columns>
        <Column>
          <HiveNote on={on} />
          <HiveGroup title="Landing" {...says}>
            <Landing check={state?.check} checkRead={state !== null} onChecks={onChecks} />
          </HiveGroup>
          <HiveGroup title="Limits" {...says}>
            <Pacing />
          </HiveGroup>
          <HiveGroup title="Running reviewer" {...says}>
            <ReviewerLevels />
            <ReviewerReach />
          </HiveGroup>
          <HiveGroup
            title="Alpha Ceph as orchestrator"
            note="What it may do while Hive mode is on."
            {...says}
          >
            <Orchestrator />
          </HiveGroup>
          <Group
            title="Files"
            beside={
              <Help label="About the files">
                <p>
                  In <code>symbiote/config.json</code>, which the repository can share:{' '}
                  {KEYS.map((key, i) => (
                    <span key={key}>
                      {i > 0 && ', '}
                      <code>{key}</code>
                    </span>
                  ))}
                  .
                </p>
              </Help>
            }
          >
            <Row name="These settings">
              <span className="settings-file">symbiote/config.json</span>
            </Row>
            <Row name="On or off" about="Never committed">
              <span className="settings-file">symbiote/hive.json</span>
            </Row>
            <Row name="What Alpha Ceph may do" about="Never committed">
              <span className="settings-file">symbiote/orchestrator.json</span>
            </Row>
          </Group>
        </Column>
        <Column>
          <HiveGroup
            title="Issues"
            note="The classifier reads each issue before Hive starts anything."
            {...says}
          >
            <HiveIssues />
          </HiveGroup>
        </Column>
      </Columns>
    </SettingsSection>
  );
}

/** What Hive does, off; on, the access it has and what off means. */
const HiveNote = ({ on }: { on: boolean }) => (
  <Group>
    <div className="group-row settings-about" role="note">
      {on ? <ShieldIcon /> : <HexagonIcon />}
      {on ? (
        <div className="group-words">
          <div className="group-name">Hive runs agents with full access to this machine.</div>
          <div className="group-about">
            It never force-pushes or deletes work. Off stops every agent, check and review; on again
            goes on where they stopped.
          </div>
        </div>
      ) : (
        <div className="group-words">
          <div className="group-name">
            Hive drives every workspace you start, from its brief to landed.
          </div>
          <div className="group-about">
            Your agents write, Symbiote runs the check, a reviewer proves defects with failing
            tests, and Hive merges and pushes. No step waits for you. Set it up here, then turn it
            on.
          </div>
        </div>
      )}
    </div>
  </Group>
);

/**
 * Landing's rows (HV8, decision 788; V92): how Hive lands — the merge queue or a pull or merge
 * request the person merges on the forge (`hive.lands`; an issue's, `hive.issues.lands`, HV10c) —,
 * the check it runs, the forge `origin` names and whether a token is found (793).
 */
function Landing({
  check,
  checkRead,
  onChecks,
}: {
  check: HiveState['check'];
  checkRead: boolean;
  onChecks: () => void;
}) {
  const { setting, busy, save } = useHiveSetting<HiveLandingSetting>('/api/hive/landing');
  const pick = (who: string, by: HiveLandsBy, to?: string) =>
    save(
      { by },
      () => `Saved. ${who} ${by === 'request' ? 'through a request' : 'through the merge queue'}.`,
      { ...(to ? { to } : {}), what: 'Lands through' },
    );
  const issues = setting?.issues ?? 'request';
  const forge = setting?.forge;
  return (
    <>
      <Row
        name="Lands through"
        about={
          setting?.by === 'request'
            ? 'A pull or merge request into the branch the workspace started from; your merge lands it.'
            : 'Into the branch the workspace started from; both branches are pushed.'
        }
      >
        <Choice
          label="Lands through"
          choices={LANDS_BY}
          value={setting?.by}
          disabled={busy || !setting}
          onPick={(by) => void pick('Hive lands', by)}
        />
      </Row>
      <Row
        name="Work from an issue"
        about={
          issues === 'request'
            ? 'A pull or merge request whatever the above says: you merge what someone else asked for. Its description starts with Closes #n.'
            : 'Through the merge queue: its merge commit says Closes #n. No person reads it before it lands.'
        }
      >
        <Choice
          label="Work from an issue lands through"
          choices={LANDS_BY}
          value={issues}
          disabled={busy || !setting}
          onPick={(by) => void pick('Work from an issue lands', by, '/api/hive/landing/issues')}
        />
      </Row>
      <Row
        name="The check"
        about={
          !checkRead ? (
            <Loading inline>Reading…</Loading>
          ) : check ? (
            `What Hive runs on every commit, from ${checkSource(check.source)}`
          ) : (
            <Warned>None is set or found: Hive turns on only with one.</Warned>
          )
        }
        under={check && <Codes of={check.commands} />}
      >
        {/* Set in its own section, the merger's and Hive's alike (fix/settings-page). */}
        <a
          className="button secondary"
          href="?prompt=checks"
          // Settings' own, not the shell's: no page is left, so nothing is asked.
          target="_self"
          onClick={(event) => {
            event.preventDefault();
            onChecks();
          }}
        >
          Open Checks
        </a>
      </Row>
      {setting && (setting.by === 'request' || forge) && (
        <Row
          name="Pull and merge requests"
          about={
            forge && (
              <>
                origin is <code>{forge.project}</code> on {FORGE_NAMES[forge.kind]}
              </>
            )
          }
          under={setting.why && <Warned>{setting.why.replace(/\.$/, '')}</Warned>}
        >
          {!setting.why && <StatusLabel tone="ok">A token is found</StatusLabel>}
        </Row>
      )}
    </>
  );
}

/**
 * Limits' rows (HV5, decisions 797–801): the usage threshold every start waits under, Hive's
 * pause now, a budget per workspace, its rounds (1358) and Alpha Ceph's restarts (1359);
 * `hive.usage.pauseAt`, `hive.budget`, `hive.rounds` and `hive.restarts`.
 */
function Pacing() {
  const { setting, busy, save } = useHiveSetting<HivePacingSetting>('/api/hive/pacing');
  const [draft, setDraft] = useState<string | null>(null);
  const what = 'Hive’s limits';
  const kept = setting?.budget ?? null;
  const budget = draft ?? kept?.toFixed(2) ?? '';
  const typed = budgetOf(budget);
  const changed = 'value' in typed && setting !== null && typed.value !== kept;
  return (
    <>
      <Row
        id="hive-pause-at"
        name="Pause by usage"
        about={
          setting?.pause
            ? `Hive is paused now: ${pauseWords(setting.pause, Date.now()).replace(/^Paused: /, '')}.`
            : setting && (!setting.read || setting.pauseAt === false)
              ? pauseAtWords(setting)
              : 'No agent starts while a window of your Claude plan is at it or over, until it resets.'
        }
      >
        <select
          aria-labelledby="hive-pause-at"
          value={setting ? String(setting.pauseAt === false ? 'off' : setting.pauseAt) : ''}
          disabled={busy || !setting}
          onChange={(event) => {
            const pauseAt = event.target.value === 'off' ? false : Number(event.target.value);
            void save(
              { pauseAt },
              () =>
                pauseAt === false
                  ? 'Saved. Hive no longer pauses by usage.'
                  : `Saved. Hive pauses at ${pauseAt} %.`,
              { what },
            );
          }}
        >
          {setting &&
            pauseChoices(setting.pauseAt).map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
        </select>
      </Row>
      <Row
        id="hive-budget-name"
        name="Budget per workspace"
        about={
          'problem' in typed ? (
            <Warned>{typed.problem}</Warned>
          ) : (
            'A workspace that reaches it stops; raise it and send a message to go on.'
          )
        }
      >
        <form
          className="settings-inline"
          onSubmit={(event) => {
            event.preventDefault();
            if (!('value' in typed)) return;
            const { value } = typed;
            void save(
              { budget: value },
              () =>
                value === null ? 'Saved. No budget.' : `Saved. The budget is $${value.toFixed(2)}.`,
              { what },
            ).then((answer) => answer && setDraft(null));
          }}
        >
          <span aria-hidden="true">$</span>
          <input
            id="hive-budget"
            className="field settings-amount"
            aria-labelledby="hive-budget-name"
            inputMode="decimal"
            placeholder="None"
            value={budget}
            disabled={busy || !setting}
            aria-invalid={'problem' in typed}
            onChange={(event) => setDraft(event.target.value)}
          />
          {changed && (
            <button type="submit" className="button secondary" disabled={busy}>
              Save
            </button>
          )}
        </form>
      </Row>
      <Row
        id="hive-rounds"
        name="Rounds per workspace"
        about="Times the check and the review may send work back before Hive stops the workspace, with why."
      >
        <select
          aria-labelledby="hive-rounds"
          value={setting ? String(setting.rounds) : ''}
          disabled={busy || !setting}
          onChange={(event) => {
            const rounds = Number(event.target.value);
            void save(
              { rounds },
              () => `Saved. Hive stops a workspace after ${plural(rounds, 'round')}.`,
              { what },
            );
          }}
        >
          {setting &&
            roundChoices(setting.rounds).map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
        </select>
      </Row>
    </>
  );
}

/** How often Alpha Ceph restarts an agent without the person (1359, 1370): with limits only (NU12). */
function Restarts() {
  const { setting, busy, save } = useHiveSetting<HivePacingSetting>('/api/hive/pacing');
  const name = 'Restarts without you';
  return (
    <Row
      id="hive-restarts"
      name={name}
      about="Times it may start a stopped workspace’s agent again for one kind of stop, with Agents on. Raise it before you leave Hive alone for a night."
    >
      <select
        aria-labelledby="hive-restarts"
        value={setting ? String(setting.restarts) : ''}
        disabled={busy || !setting}
        onChange={(event) => {
          const restarts = Number(event.target.value);
          void save(
            { restarts },
            () =>
              restarts === 0
                ? 'Saved. Every restart waits for your Confirm.'
                : `Saved. Alpha Ceph restarts an agent up to ${plural(restarts, 'time')} for each kind of stop.`,
            { what: name },
          );
        }}
      >
        {setting &&
          restartChoices(setting.restarts).map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
      </select>
    </Row>
  );
}

/**
 * The running reviewer's model and effort (HV3, decision 680; V92: here, not in its Reviewer
 * section): Claude Code's own models and levels, saved when picked (`hive.reviewer.*`).
 */
function ReviewerLevels() {
  const api = '/api/hive/reviewer';
  const { setting, busy, save } = useHiveSetting<AgentLevels>(`${api}/efforts`);
  const missing = setting !== null && !setting.agents[0];
  return (
    <Row
      name="Model and effort"
      about={
        missing ? (
          <Warned>The running reviewer needs Claude Code: it is not installed here.</Warned>
        ) : (
          'Proves defects with failing tests: a clean Claude Code, in a sandbox, in a throwaway copy of the workspace’s folder.'
        )
      }
    >
      {!missing && (
        <LevelSelects
          read={setting}
          busy={busy}
          onSave={(what, value, label) =>
            void save(
              { [what]: value || null },
              () =>
                `Saved. The next running review is asked ${what === 'model' ? 'on' : 'at'} ${label}.`,
              { to: `${api}/${what}` },
            )
          }
        />
      )}
    </Row>
  );
}

/** What the running reviewer reaches besides its folder (decision 1380): nothing, or what the
 * project's check reaches, Docker among it; `hive.reviewer.reach`. */
function ReviewerReach() {
  const { setting, busy, save } = useHiveSetting<HiveReachSetting>('/api/hive/reviewer/reach');
  const name = 'What it reaches';
  return (
    <Row name={name} about={reachHelp(setting?.reach ?? 'confined')}>
      <Choice
        label="The reviewer reaches"
        choices={REACHES}
        value={setting?.reach}
        disabled={busy || !setting}
        onPick={(reach) =>
          void save(
            { reach },
            () =>
              reach === 'check'
                ? 'Saved. The next review reaches what the check does.'
                : 'Saved. The next review is confined.',
            { what: name },
          )
        }
      />
    </Row>
  );
}

/**
 * Alpha Ceph as orchestrator: no limits, unless the person keeps them on it (NU12, decisions 1395,
 * 1397); with them, what it does without a Confirm while Hive is on, by group, all off by default
 * (NU10, 1120, 1121), and how often it restarts an agent; and whether its calls can be proven its own
 * here (1118), without which every action asks.
 */
function Orchestrator() {
  const { setting, busy, save } = useHiveSetting<OrchestratorState>('/api/hive/orchestrator');
  const name = 'No limits';
  return (
    <>
      <Row
        id="hive-no-limits"
        name={name}
        beside={
          <Help label="About no limits">
            <p>
              Claude Code still checks what Alpha Ceph runs, as in your own sessions, and refuses
              what it finds risky. On Codex the limits always hold.
            </p>
            <p>
              A text that tricks Alpha Ceph, an issue or a web page, would have your access. Turned
              off, the limits hold from its next call.
            </p>
          </Help>
        }
        about={setting ? limitsHelp(setting.limits) : <Loading inline>Reading…</Loading>}
      >
        <Switch
          labelledBy="hive-no-limits"
          on={setting?.limits === false}
          disabled={busy || !setting}
          onTurn={(on) =>
            void save({ limits: !on }, (now) => limitsSaved(now.limits, now), { what: name })
          }
        />
      </Row>
      {setting?.limits &&
        GROUPS.map((group) => (
          <Fragment key={group}>
            <Row
              id={`hive-orchestrator-${group}`}
              name={GROUP_NAMES[group]}
              about={GROUP_HELP[group]}
            >
              <Switch
                labelledBy={`hive-orchestrator-${group}`}
                on={setting.groups[group]}
                disabled={busy}
                onTurn={(on) =>
                  void save({ group, on }, (now) => savedWords(group, on, now.hive), {
                    what: GROUP_NAMES[group],
                  })
                }
              />
            </Row>
            {group === 'agents' && <Restarts />}
          </Fragment>
        ))}
      <Row
        name="Alpha Ceph’s calls"
        about={setting ? proofWords(setting.proof) : <Loading inline>Reading…</Loading>}
      >
        {setting && (
          <StatusLabel tone={setting.proof.proven ? 'ok' : 'warning'}>
            {setting.proof.proven ? 'Proven' : 'Not proven'}
          </StatusLabel>
        )}
      </Row>
    </>
  );
}
