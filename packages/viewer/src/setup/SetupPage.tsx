// Set Up Project (NU11), at `/setup`: a new repository's first commit, a GitHub repository for it and the
// push, on New Workspace's layout: what is committed in the pane, where it goes beside it. Nothing is
// written before the button, whose effects are said under it; what a step could not do stays to be done.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { RepositorySetup, SetupAccount, SetupDone, SetupLeftOut } from '@symbiote/core';
import { useShell } from '../shell/shell-context.js';
import { Choice, Switch } from '../settings/SettingsSection.js';
import { Group, Row } from '../ui/Group.js';
import { getJson, postJson } from '../ui/http.js';
import {
  CommitIcon,
  DoneIcon,
  FailedIcon,
  FileIcon,
  FolderIcon,
  WarningIcon,
} from '../ui/icons.js';
import { keyIsTaken } from '../ui/keys.js';
import { Loading } from '../ui/Loading.js';
import { Nothing, Reading, Unread } from '../ui/Nothing.js';
import { PageHead } from '../ui/PageHead.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { documentSize } from '../workspaces/documents.js';
import { FAILED_STEP, LEFT_OUT, setupStep, type SetupForm } from './setup.js';

const API = '/api/setup';

/** The server's words, begun as a sentence. */
const sentence = (words: string) => `${words.charAt(0).toUpperCase()}${words.slice(1)}`;

export function SetupPage({ onLeave }: { onLeave: () => void }) {
  const shell = useShell();
  const [setup, setSetup] = useState<RepositorySetup | null>(null);
  const [unread, setUnread] = useState<string | null>(null);
  const [account, setAccount] = useState<SetupAccount | null>(null);
  const [form, setForm] = useState<SetupForm | null>(null);
  const [running, setRunning] = useState(false);
  /** What this page did, its presses together. */
  const [done, setDone] = useState<SetupDone>({});
  const [refused, setRefused] = useState<string | null>(null);
  const busy = useRef(false);

  const read = useCallback(
    () =>
      getJson<RepositorySetup>(API).then(
        (answer) => {
          setUnread(null);
          setSetup(answer);
          setForm(
            (now) =>
              now ?? {
                message: 'Initial commit',
                github: false,
                name: answer.name,
                visibility: 'private',
                push: true,
              },
          );
        },
        (error: unknown) => setUnread((error as Error).message),
      ),
    [],
  );
  useEffect(() => {
    // The folder as it is now: read again as the window is back, but not under a set-up.
    const again = () => void (busy.current || read());
    again();
    window.addEventListener('focus', again);
    return () => window.removeEventListener('focus', again);
  }, [read]);

  // Whose account: a network call, asked only where a repository may be made.
  const needsAccount = setup !== null && !setup.origin && !done.repository;
  useEffect(() => {
    if (!needsAccount) return;
    let live = true;
    getJson<SetupAccount>(`${API}/github`)
      .catch((error: unknown) => ({ why: (error as Error).message }))
      .then((answer) => live && setAccount(answer))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [needsAccount]);

  const step = setup && form ? setupStep(setup, form, account) : null;
  const run = async () => {
    if (!step || step.waits || busy.current) return;
    busy.current = true;
    setRunning(true);
    setRefused(null);
    const before: SetupDone = { ...done };
    delete before.failed;
    try {
      const now = await postJson<SetupDone>(API, step.request);
      setDone({ ...before, ...now });
    } catch (error) {
      setDone(before);
      setRefused((error as Error).message);
    }
    await read();
    busy.current = false;
    setRunning(false);
  };
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) void latest.current();
      else if (event.key === 'Escape' && !keyIsTaken(event)) onLeave();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onLeave]);

  const edit = (change: Partial<SetupForm>) => setForm((now) => now && { ...now, ...change });
  const branch = setup?.branch ?? 'HEAD';
  // Once there is a commit nothing is called off by leaving.
  const away = setup && !setup.first ? 'Close' : 'Cancel';
  const line = !setup
    ? null
    : setup.first
      ? `${setup.name} has no commits yet`
      : setup.origin
        ? setup.upstream
          ? `${branch} is on ${setup.upstream}`
          : `${branch} was never pushed to origin`
        : `${setup.name} has no remote named origin`;

  return (
    <section className="page start-page setup-page" aria-label="Set Up Project">
      <PageHead
        title="Set Up Project"
        line={unread ? undefined : line}
        actions={
          <>
            <button
              type="button"
              className="button secondary"
              {...tip(away, { side: 'bottom', keys: 'Esc' })}
              onClick={onLeave}
            >
              {away}
            </button>
            {step && (
              <button
                type="button"
                className="button"
                disabled={step.waits !== undefined || running}
                {...tip(step.waits ?? (running ? undefined : step.label), {
                  side: 'bottom',
                  keys: step.waits ? undefined : 'Ctrl+Enter',
                })}
                onClick={() => void run()}
              >
                {running ? <Loading inline>Setting up…</Loading> : step.label}
              </button>
            )}
          </>
        }
      />
      <div className="panes">
        {!setup || !form ? (
          <div className="pane">
            {unread ? (
              <Unread
                icon={<CommitIcon />}
                title="The folder cannot be read"
                why={unread}
                onAgain={() => void read()}
              />
            ) : (
              <Reading>Reading the folder…</Reading>
            )}
          </div>
        ) : !step ? (
          <div className="pane">
            <Nothing
              icon={<CommitIcon />}
              title={`${setup.name} Is Set Up`}
              action={
                <button type="button" className="button" onClick={() => shell?.startWorkspace()}>
                  New Workspace
                </button>
              }
            >
              <Did done={done} />
              {setup.upstream && !done.pushed && (
                <p>
                  {branch} has its commits, and is pushed to {setup.upstream}.
                </p>
              )}
            </Nothing>
          </div>
        ) : (
          <>
            <section className="pane" aria-label="The first commit">
              <div className="start-form">
                {(refused ?? done.failed) && (
                  <div className="group start-error" role="alert">
                    <div className="group-row">
                      <FailedIcon />
                      <pre>
                        {done.failed
                          ? `${FAILED_STEP[done.failed.step]}: ${done.failed.why}`
                          : sentence(refused ?? '')}
                      </pre>
                    </div>
                  </div>
                )}
                {setup.first ? (
                  <FirstCommit
                    first={setup.first}
                    message={form.message}
                    onMessage={(message) => edit({ message })}
                  />
                ) : (
                  <div className="setup-did">
                    <h2>
                      {done.commit
                        ? `${branch} has its first commit`
                        : setup.origin
                          ? `Push ${branch}`
                          : 'A repository on GitHub'}
                    </h2>
                    <Did done={done} />
                    <p>
                      {done.commit && 'Workspaces can start from it. '}
                      {setup.origin
                        ? `Pushed to origin, ${branch} has a copy away from this computer.`
                        : 'A repository on GitHub keeps a copy away from this computer, and Issues and pull requests come with it.'}
                    </p>
                  </div>
                )}
              </div>
            </section>
            <aside className="inspector start-run" aria-label="Where it goes">
              <div className="inspector-body">
                <Commits setup={setup} />
                {setup.origin ? (
                  <Group title="Origin">
                    <Row name="Address">
                      <span className="start-value" {...tip(setup.origin, { code: true })}>
                        {setup.origin}
                      </span>
                    </Row>
                    {setup.first && (
                      <Row name="Push to it" id="setup-push">
                        <Switch
                          labelledBy="setup-push"
                          on={form.push}
                          disabled={running}
                          onTurn={(push) => edit({ push })}
                        />
                      </Row>
                    )}
                  </Group>
                ) : (
                  <GitHub
                    form={form}
                    edit={edit}
                    account={account}
                    offered={setup.first !== undefined}
                    running={running}
                    problem={form.github || !setup.first ? step.waits : undefined}
                  />
                )}
                <p className="group-note setup-next" aria-live="polite">
                  {step.next}
                </p>
              </div>
            </aside>
          </>
        )}
      </div>
    </section>
  );
}

/** What was done here: the commit, the repository, the push. */
function Did({ done: { commit, repository, pushed } }: { done: SetupDone }) {
  if (!commit && !repository && !pushed) return null;
  return (
    <ul className="setup-steps">
      {commit && (
        <li>
          <DoneIcon />
          <span>
            {commit.files === 0 ? 'An empty commit' : plural(commit.files, 'file')} in{' '}
            <code>{commit.sha.slice(0, 7)}</code>
          </span>
        </li>
      )}
      {repository && (
        <li>
          <DoneIcon />
          <span>
            <a className="link" href={repository.url} target="_blank" rel="noreferrer">
              {repository.project}
            </a>{' '}
            on GitHub, {repository.visibility}
          </span>
        </li>
      )}
      {pushed && (
        <li>
          <DoneIcon />
          <span>Pushed to {pushed}</span>
        </li>
      )}
    </ul>
  );
}

/** The message, what stays out and why, and the files. */
function FirstCommit({
  first,
  message,
  onMessage,
}: {
  first: NonNullable<RepositorySetup['first']>;
  message: string;
  onMessage: (message: string) => void;
}) {
  const more = first.count - first.files.length;
  return (
    <>
      <div className="start-field setup-message">
        <label htmlFor="setup-message">Message</label>
        <input
          id="setup-message"
          className="field"
          type="text"
          value={message}
          onChange={(event) => onMessage(event.target.value)}
        />
      </div>
      {first.leftOut.length > 0 && <LeftOut leftOut={first.leftOut} />}
      <Group
        title={first.count === 0 ? 'Files' : plural(first.count, 'file')}
        {...(first.count > 0 ? { end: documentSize(first.bytes) } : {})}
        className="setup-files"
      >
        {first.count === 0 ? (
          <p className="setup-none">
            The folder is empty: the commit is empty too, and gives branches a place to start.
          </p>
        ) : (
          <ul>
            {first.files.map((file) => (
              <li key={file} className="changes-file">
                <FileIcon />
                <Path path={file} />
              </li>
            ))}
            {more > 0 && (
              <li className="changes-file muted">and {more.toLocaleString('en')} more</li>
            )}
          </ul>
        )}
      </Group>
    </>
  );
}

/** A path as the changes' rows draw one: its name, then its folder. */
function Path({ path }: { path: string }) {
  const at = path.replace(/\/$/, '').lastIndexOf('/') + 1;
  return (
    <>
      <span className="changes-name">{path.slice(at)}</span>
      {at > 0 && <span className="changes-folder">{path.slice(0, at - 1)}</span>}
    </>
  );
}

function LeftOut({ leftOut }: { leftOut: readonly SetupLeftOut[] }) {
  return (
    <Group
      title="Left out"
      note="Written in .gitignore, so git leaves them out from now on."
      className="setup-left"
    >
      {leftOut.flatMap(({ why, paths }) =>
        paths.map((path) => (
          <Row
            key={path}
            name={
              <span className="setup-path">
                {why === 'secret' ? (
                  <WarningIcon />
                ) : path.endsWith('/') ? (
                  <FolderIcon />
                ) : (
                  <FileIcon />
                )}
                <Path path={path} />
              </span>
            }
          >
            {LEFT_OUT[why]}
          </Row>
        )),
      )}
    </Group>
  );
}

/** The branch, and who git says commits. */
function Commits({ setup: { branch, author, first } }: { setup: RepositorySetup }) {
  return (
    <Group
      title="Commit"
      note={
        first &&
        !author && (
          <div className="setup-author">
            <p className="start-said error">
              <FailedIcon />
              <span>Git does not know who commits. Run these in a terminal, then come back:</span>
            </p>
            <pre>
              {
                'git config --global user.name "Your Name"\ngit config --global user.email you@example.com'
              }
            </pre>
          </div>
        )
      }
    >
      <Row name="Branch">
        <span className="start-value">{branch ?? 'Detached'}</span>
      </Row>
      {author && (
        <Row name="Author">
          <span className="start-value" {...tip(`${author.name} <${author.email}>`)}>
            {author.name}
          </span>
        </Row>
      )}
    </Group>
  );
}

/** A GitHub repository: whether to make one (with the first commit), its name and who can read it. */
function GitHub({
  form,
  edit,
  account,
  offered,
  running,
  problem,
}: {
  form: SetupForm;
  edit: (change: Partial<SetupForm>) => void;
  account: SetupAccount | null;
  /** There is a commit to make without it: a switch asks. */
  offered: boolean;
  running: boolean;
  problem: string | undefined;
}) {
  const none = account !== null && 'why' in account;
  const on = !none && (form.github || !offered);
  return (
    <Group
      title="GitHub"
      {...(account && 'login' in account ? { end: account.login } : {})}
      note={
        none ? (
          <p className={offered ? 'start-said' : 'start-said error'}>
            {!offered && <FailedIcon />}
            <span>{sentence(account.why)}</span>
          </p>
        ) : (
          on &&
          account &&
          problem && (
            <p id="setup-name-wrong" className="start-said error">
              <FailedIcon />
              <span>{sentence(problem)}</span>
            </p>
          )
        )
      }
    >
      {offered && (
        <Row name="Make a repository" id="setup-github">
          <Switch
            labelledBy="setup-github"
            on={on}
            disabled={none || running}
            onTurn={(github) => edit({ github })}
          />
        </Row>
      )}
      {(on || !offered) && (
        <>
          <Row name="Name" control="setup-name" className="start-branch">
            <input
              id="setup-name"
              className="field"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={form.name}
              disabled={none || running}
              aria-invalid={on && problem !== undefined && account !== null}
              onChange={(event) => edit({ name: event.target.value })}
            />
          </Row>
          <Row name="Who can read it">
            <Choice
              label="Who can read it"
              choices={[
                { value: 'private', label: 'Private' },
                { value: 'public', label: 'Public' },
              ]}
              value={form.visibility}
              disabled={none || running}
              onPick={(visibility) => edit({ visibility })}
            />
          </Row>
        </>
      )}
    </Group>
  );
}
