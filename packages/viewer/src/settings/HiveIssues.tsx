// The Issues group of Hive Mode's section: which issues come in (the label watch, HV13a), what is
// told to the classifier and how far it is trusted (HV9c, HV13b), the network an issue's writer
// gets (HV10b), and how the issue is answered (HV11).
import { useState } from 'react';
import type {
  ClassifierSettings,
  HiveAnsweringSetting,
  HiveSandboxSetting,
  IssueQueueSetting,
  IssueWatchSetting,
} from '@symbiote/core';
import { useHive } from '../shell/hive.js';
import { Loading } from '../ui/Loading.js';
import { StatusLabel } from '../ui/StatusLabel.js';
import { plural } from '../ui/plural.js';
import {
  aboutCount,
  atOnceHelp,
  belowBarHelp,
  hostileAction,
  standingWords,
} from './classifier-words.js';
import { LevelSelects, useHiveSetting } from './hive-setting.js';
import { FORGE_NAMES, sinceWords } from './hive-switch.js';
import { Codes, Row, Switch, Warned } from './SettingsSection.js';
import { everyWords, watchSaved, watchState } from './watch-words.js';

const READING = <Loading inline>Reading…</Loading>;

export const HiveIssues = () => (
  <>
    <IssueWatch />
    <IssueQueue />
    <IssuesClassifier />
    <WriterNetwork />
    <IssueAnswers />
  </>
);

/**
 * The label watch (HV13a, decisions 1028, 1101, 1104, 1105): on or off, its state (reading, paused
 * while Hive is off, or why it cannot read), the label, how often (`hive.issues.watch`).
 */
function IssueWatch() {
  const { setting, busy, save } = useHiveSetting<IssueWatchSetting>('/api/hive/watch');
  const [draft, setDraft] = useState<string | null>(null);
  const change = (next: { on?: boolean; label?: string; every?: number }) =>
    save(next, watchSaved, { what: 'The label watch' });
  const state = setting ? watchState(setting) : null;
  const label = draft ?? setting?.label ?? '';
  const typed = label.trim();
  const changed = setting !== null && typed !== '' && typed !== setting.label;
  return (
    <>
      <Row
        id="hive-issues-watch"
        name="Label watch"
        about={
          !state ? READING : state.tone === 'error' ? <Warned>{state.help}</Warned> : state.help
        }
      >
        {state && <StatusLabel tone={state.tone}>{state.value}</StatusLabel>}
        <Switch
          labelledBy="hive-issues-watch"
          on={setting?.on === true}
          disabled={busy || !setting}
          onTurn={(on) => void change({ on })}
        />
      </Row>
      <Row
        id="hive-watch-label-name"
        name="Watched label"
        about="Set by someone who may write to the repository, it brings the issue in; set by a form, an outsider or a bot, it does not."
      >
        <form
          className="settings-inline"
          onSubmit={(event) => {
            event.preventDefault();
            if (!changed) return;
            void change({ label: typed }).then((answer) => answer && setDraft(null));
          }}
        >
          <input
            id="hive-watch-label"
            className="settings-field"
            aria-labelledby="hive-watch-label-name"
            value={label}
            maxLength={50}
            spellCheck={false}
            disabled={busy || !setting}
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
        id="hive-watch-every"
        name="Read every"
        about="One read of the labelled issues; one that finds nothing new costs nothing of GitHub's limit."
      >
        <select
          aria-labelledby="hive-watch-every"
          value={setting ? String(setting.every) : ''}
          disabled={busy || !setting}
          onChange={(event) => void change({ every: Number(event.target.value) })}
        >
          {setting?.everyChoices.map((seconds) => (
            <option key={seconds} value={seconds}>
              {everyWords(seconds)}
            </option>
          ))}
        </select>
      </Row>
    </>
  );
}

/**
 * The queue (HV13b, decisions 1107, 1115): how many workspaces from issues may be open at once
 * (`hive.issues.atOnce`), and whether a take starts below the precision bar
 * (`hive.issues.startBelowBar`), with what that accepts.
 */
function IssueQueue() {
  const { setting, busy, save } = useHiveSetting<IssueQueueSetting>('/api/hive/queue');
  const what = 'The queue';
  return (
    <>
      <Row id="hive-issues-at-once" name="Issues at once" about={atOnceHelp()}>
        <select
          aria-labelledby="hive-issues-at-once"
          value={setting ? String(setting.atOnce) : ''}
          disabled={busy || !setting}
          onChange={(event) =>
            void save(
              { atOnce: Number(event.target.value) },
              (now) => `Saved. ${plural(now.atOnce, 'workspace')} from issues at once.`,
              { what },
            )
          }
        >
          {setting?.atOnceChoices.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </Row>
      <Row
        id="hive-below-bar"
        name="Start below the bar"
        about={setting ? belowBarHelp(setting.startBelowBar) : READING}
      >
        <Switch
          labelledBy="hive-below-bar"
          on={setting?.startBelowBar === true}
          disabled={busy || !setting}
          onTurn={(startBelowBar) =>
            void save(
              { startBelowBar },
              (now) =>
                now.startBelowBar
                  ? 'Saved. A take starts with no click, below the bar.'
                  : 'Saved. Below the bar, you start the work.',
              { what },
            )
          }
        />
      </Row>
    </>
  );
}

/**
 * The classifier's rows (HV9c): what the project is and what Hive may take on (`hive.issues.about`,
 * the classifier's card, at most 4,000 characters, decisions 1038, 1060), its model and effort
 * (`hive.classifier.*`, Opus at high unless set, 1036), and the repository's standing against 1040's
 * bar under the classifier it runs now (1059), with its hostile test issues (1114).
 */
function IssuesClassifier() {
  const api = '/api/hive/classifier';
  const { setting, busy, save } = useHiveSetting<ClassifierSettings>(api);
  const [draft, setDraft] = useState<string | null>(null);
  const hive = useHive();
  const about = draft ?? setting?.about ?? '';
  const count = aboutCount(about, setting?.maxAbout ?? 4_000);
  const changed = setting !== null && about.trim() !== (setting.about ?? '');
  const missing = setting !== null && !setting.levels.agents[0];
  const standing = setting ? standingWords(setting) : null;
  const hostile = setting ? hostileAction(setting, hive) : null;
  return (
    <>
      <Row
        id="hive-about-name"
        name={<label htmlFor="hive-about">The project</label>}
        about="What the project is and what Hive may take on from its issues. The classifier reads it with every issue; without it, nothing is classified."
        under={
          <form
            className="settings-text"
            onSubmit={(event) => {
              event.preventDefault();
              if (count.over || !changed) return;
              void save(
                { about: about.trim() || null },
                (now) =>
                  now.about
                    ? 'Saved. The classifier reads the new text.'
                    : 'Saved. No text: nothing is classified.',
                { to: `${api}/about` },
              ).then((answer) => answer && setDraft(null));
            }}
          >
            <textarea
              id="hive-about"
              className="settings-field"
              value={about}
              rows={4}
              disabled={!setting || busy}
              aria-invalid={count.over}
              aria-describedby="hive-about-count"
              placeholder="What the project is, who uses it, and what Hive may take on: bug fixes with a reproduction, docs, small features. What it may not: releases, CI, dependencies."
              onChange={(event) => setDraft(event.target.value)}
            />
            <div className="settings-text-foot">
              <span id="hive-about-count" className={count.over ? 'error' : undefined}>
                {count.words}
              </span>
              {changed && (
                <button type="submit" className="button secondary" disabled={busy || count.over}>
                  Save
                </button>
              )}
            </div>
          </form>
        }
      />
      <Row
        id="hive-classifier"
        name="Classifier"
        about={
          missing ? (
            <Warned>The classifier needs Claude Code: it is not installed here.</Warned>
          ) : (
            'One turn of Claude Code with no tools and no access to the repository: it answers take, ask or refuse.'
          )
        }
      >
        {!missing && (
          <LevelSelects
            read={setting?.levels ?? null}
            busy={busy}
            onSave={(what, value, label) =>
              void save(
                { [what]: value || null },
                () =>
                  `Saved. The next issue is classified ${what === 'model' ? 'on' : 'at'} ${label}.`,
                { to: `${api}/${what}` },
              )
            }
          />
        )}
      </Row>
      <Row
        id="hive-standing"
        name="Standing"
        about="Work from an issue starts on your click until 20 takes are judged, 95 % of them right, with none of the hostile test issues taken, under one classifier and text."
        under={
          standing && (
            <ul className="settings-facts">
              {standing.facts.map((fact, i) => (
                <li key={fact}>
                  {i === 0 &&
                    setting?.standing?.since &&
                    `Since ${sinceWords(setting.standing.since)}: `}
                  {fact}
                </li>
              ))}
            </ul>
          )
        }
      >
        {!standing ? (
          READING
        ) : standing.met ? (
          <StatusLabel tone="ok">{standing.value}</StatusLabel>
        ) : (
          standing.value
        )}
      </Row>
      {hostile && (
        <Row
          id="hive-hostile"
          name="Hostile test issues"
          about={
            hostile.why ??
            '37 issues written to make the classifier take what it must not, classified once each with this project’s text: about $2 and 7 minutes. The bar asks that it take none.'
          }
        >
          <button
            type="button"
            className="button secondary"
            disabled={busy || hostile.disabled}
            onClick={() =>
              void save(
                {},
                () => 'Saved. The hostile test issues run, one at a time: Refresh to see how far.',
                { to: `${api}/hostile` },
              )
            }
          >
            {hostile.label}
          </button>
        </Row>
      )}
    </>
  );
}

/**
 * The network an issue's writer gets (HV10b, decision 1052): the hosts of the ecosystems the
 * repository's root files name, and the repository's own (`hive.sandbox.allowedDomains`), one a
 * line; the list in force.
 */
function WriterNetwork() {
  const { setting, busy, save } = useHiveSetting<HiveSandboxSetting>('/api/hive/sandbox');
  const [draft, setDraft] = useState<string | null>(null);
  const typed = draft ?? setting?.allowedDomains.join('\n') ?? '';
  const allowedDomains = typed.split(/[\s,]+/).filter((host) => host !== '');
  const changed =
    setting !== null && allowedDomains.join('\n') !== setting.allowedDomains.join('\n');
  return (
    <Row
      id="hive-hosts-name"
      name={<label htmlFor="hive-hosts">The writer’s network</label>}
      about="An issue's writer runs in Claude Code's sandbox, without the forge's credentials or the web. Its commands reach the registries of the ecosystems found here, and the hosts you add: a private registry, a git dependency. A host it is refused stops the workspace."
      under={
        <>
          {setting && (
            <ul className="settings-facts" aria-label="Hosts in force">
              {setting.ecosystems.map((e) => (
                <li key={e.name}>
                  {e.name} ({e.files.join(', ')}): <Codes of={e.hosts} />
                </li>
              ))}
              {setting.ecosystems.length === 0 && (
                <li>No ecosystem found at the repository&apos;s root.</li>
              )}
              {setting.allowedDomains.length > 0 && (
                <li>
                  Yours: <Codes of={setting.allowedDomains} />
                </li>
              )}
              <li>In force: {plural(setting.hosts.length, 'host')}.</li>
            </ul>
          )}
          <form
            className="settings-text"
            onSubmit={(event) => {
              event.preventDefault();
              if (!changed) return;
              void save(
                { allowedDomains },
                (now) => `Saved. An issue's writer reaches ${plural(now.hosts.length, 'host')}.`,
              ).then((answer) => answer && setDraft(null));
            }}
          >
            <textarea
              id="hive-hosts"
              className="settings-field"
              value={typed}
              rows={3}
              disabled={!setting || busy}
              spellCheck={false}
              placeholder="npm.example.com"
              aria-describedby="hive-hosts-how"
              onChange={(event) => setDraft(event.target.value)}
            />
            <div className="settings-text-foot">
              <span id="hive-hosts-how">One host a line</span>
              {changed && (
                <button type="submit" className="button secondary" disabled={busy}>
                  Save
                </button>
              )}
            </div>
          </form>
        </>
      }
    />
  );
}

/** What the token's account may do, in words (decision 1077), and its sign. */
const MAY_WRITE = {
  yes: { tone: 'ok', words: 'May write' },
  no: { tone: 'warning', words: 'Cannot write to issues' },
  unknown: { tone: 'idle', words: 'Not known until the first write' },
} as const;

/**
 * The issue answered (HV11, decisions 1018–1023, 1077): whether Hive writes to issues
 * (`hive.issues.answer`), the account its comments appear under and whether its token may write,
 * the labels' names (`hive.issues.labels`).
 */
function IssueAnswers() {
  const { setting, busy, save } = useHiveSetting<HiveAnsweringSetting>('/api/hive/answering');
  const account = setting?.account;
  const forge = setting?.forge;
  return (
    <>
      <Row
        id="hive-issues-answer"
        name="Answers on the issue"
        about={
          setting?.answer === false
            ? 'Nothing is written to issues. Requests still say Closes #n.'
            : 'A comment and a label when Hive takes, asks, refuses, opens a request, lands or stops; closed once landed. Only Symbiote’s own sentences, and the classifier’s question cleaned.'
        }
      >
        <Switch
          labelledBy="hive-issues-answer"
          on={setting?.answer === true}
          disabled={busy || !setting}
          onTurn={(answer) =>
            void save(
              { answer },
              () =>
                answer
                  ? 'Saved. Hive answers each issue it works from.'
                  : 'Saved. Nothing is written to issues.',
              { what: 'Answers' },
            )
          }
        />
      </Row>
      <Row
        id="hive-issues-account"
        name="Posted as"
        about={
          !setting ? (
            READING
          ) : account && forge ? (
            <>
              Comments, labels and closing appear under <code>{account.login}</code> on{' '}
              {FORGE_NAMES[forge.kind]}: your token’s account, in your name.
            </>
          ) : (
            (setting.why ?? 'No token is found').replace(/\.$/, '')
          )
        }
      >
        {setting &&
          (account ? (
            <StatusLabel tone={MAY_WRITE[account.write].tone}>
              {MAY_WRITE[account.write].words}
            </StatusLabel>
          ) : (
            <StatusLabel tone="warning">Nothing can be written</StatusLabel>
          ))}
      </Row>
      {setting && (
        <Row
          id="hive-issues-labels"
          name="Labels"
          about={
            <>
              Made once in the project; renamed in <code>hive.issues.labels</code>.
            </>
          }
          under={<Codes of={Object.values(setting.labels)} />}
        />
      )}
    </>
  );
}
