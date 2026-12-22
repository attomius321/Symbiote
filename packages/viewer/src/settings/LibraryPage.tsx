import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LibraryCommits,
  LibraryProbe,
  LibraryState,
  SkillChange,
  SkillsState,
} from '@symbiote/core';
import { Help } from '../ui/Help.js';
import { Reading } from '../ui/Nothing.js';
import { getJson, postJson } from '../ui/http.js';
import { tip } from '../ui/tip.js';
import { probeText } from '../skills/library.js';
import {
  Choice,
  Column,
  Columns,
  Group,
  Row,
  SaveSaid,
  SettingsSection,
} from './SettingsSection.js';

const API = '/api/skills';
/** How long typing rests before Symbiote looks at the folder typed. */
const PROBE_MS = 250;

const SOURCES = [
  { value: false, label: 'A Folder' },
  { value: true, label: 'Clone a Repository' },
] as const;

const COMMITS: readonly { value: LibraryCommits; label: string; note: string }[] = [
  {
    value: 'none',
    label: 'Leave Git to Me',
    note: 'Symbiote writes the files; you commit them where the library is.',
  },
  {
    value: 'commit',
    label: 'Commit',
    note: "The Skills page commits the library's changes, and only those, with your message.",
  },
  {
    value: 'push',
    label: 'Commit and Push',
    note: 'The Skills page commits them, then pushes; it pulls too, fast-forward only.',
  },
];

/**
 * The skill library (SK1, decision 427): one folder of skills outside the repository, for every
 * repository on this machine; kept in Symbiote's config folder, not the project's. What is at the
 * folder typed is said before it is saved; a missing one is made only when Save says so.
 */
export function LibraryPage({ name }: { /** The section's name in the list. */ name: string }) {
  /** The library as the server has it: undefined while it is read, null when none is set. */
  const [library, setLibrary] = useState<LibraryState | null | undefined>(undefined);
  const [clone, setClone] = useState(false);
  const [folder, setFolder] = useState('');
  const [url, setUrl] = useState('');
  const [commits, setCommits] = useState<LibraryCommits>('none');
  const [probe, setProbe] = useState<LibraryProbe | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  /** The library read again, the form as it is set. */
  const took = useCallback((state: SkillsState) => {
    const next = state.library ?? null;
    setLibrary(next);
    setFolder(next?.folder ?? '');
    setCommits(next?.commits ?? 'none');
    setClone(false);
    setUrl('');
  }, []);
  useEffect(() => {
    let current = true;
    getJson<SkillsState>(API)
      .then((state) => {
        if (current) took(state);
      })
      .catch((failed: unknown) => {
        if (!current) return;
        setLibrary(null);
        setNotice({
          text: `The library could not be read: ${(failed as Error).message}`,
          error: true,
        });
      });
    return () => {
      current = false;
    };
  }, [took]);

  // What is at the folder typed, once typing rests; an older answer never replaces a newer one.
  const asked = useRef(0);
  useEffect(() => {
    const typed = folder.trim();
    const ask = ++asked.current;
    if (typed === '') {
      setProbe(null);
      return;
    }
    const timer = setTimeout(() => {
      getJson<LibraryProbe>(`${API}/library?folder=${encodeURIComponent(typed)}`)
        .then((answer) => {
          if (ask === asked.current) setProbe(answer);
        })
        .catch(() => {
          if (ask === asked.current) setProbe(null);
        });
    }, PROBE_MS);
    return () => clearTimeout(timer);
  }, [folder]);

  const said = probe ? probeText(probe, clone) : null;
  const save = said?.save ?? null;
  const ready = !busy && folder.trim() !== '' && save !== null && (!clone || url.trim() !== '');

  const change = async (request: SkillChange, done: string) => {
    setBusy(true);
    try {
      const state = await postJson<SkillsState>(API, request);
      took(state);
      setNotice({
        text:
          request.action === 'library' && state.library && state.library.folder !== folder.trim()
            ? `${done} The library is ${state.library.folder}.`
            : done,
      });
    } catch (failed) {
      setNotice({ text: (failed as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  };
  const onSave = () =>
    void change(
      {
        action: 'library',
        folder: folder.trim(),
        commits,
        ...(clone ? { url: url.trim() } : {}),
        ...(save === 'create' ? { create: true } : {}),
      },
      clone ? 'Cloned and saved.' : 'Saved: the Skills page lists its skills.',
    );

  return (
    <SettingsSection
      label={name}
      reading={library === undefined && <Reading>Reading the library…</Reading>}
      beside={
        <Help label="About the skill library">
          A plain folder, or one in a git repository: each skill a folder with its SKILL.md. Kept in
          Symbiote&apos;s settings on this machine, not in the project. No agent reads the library
          from there: it is where you keep and write them.
        </Help>
      }
    >
      <Columns>
        <Column>
          <Group note="One folder of skills outside this repository, for every repository you open on this machine: the Skills page lists them beside the checkout's, and Scribe writes them.">
            <Row name="Source" region>
              <Choice label="Source" choices={SOURCES} value={clone} onPick={setClone} />
            </Row>
            {clone && (
              <Row
                name={<label htmlFor="library-url">Repository</label>}
                about="Cloned into the folder; the library is its skills folder when it has one"
                region
                className="settings-wide-field"
              >
                <input
                  id="library-url"
                  className="settings-field"
                  value={url}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="git@github.com:you/skills.git"
                  onChange={(event) => setUrl(event.target.value)}
                />
              </Row>
            )}
            <Row
              name={<label htmlFor="library-folder">{clone ? 'Clone into' : 'Folder'}</label>}
              about={
                said && (
                  <span className={`library-probe${said.error ? ' error' : ''}`}>{said.text}</span>
                )
              }
              region
              className="settings-wide-field"
            >
              <input
                id="library-folder"
                className="settings-field"
                value={folder}
                autoComplete="off"
                spellCheck={false}
                placeholder="~/skills"
                onChange={(event) => setFolder(event.target.value)}
              />
            </Row>
            <Row name="Commits" about={COMMITS.find((c) => c.value === commits)?.note} region>
              <Choice label="Commits" choices={COMMITS} value={commits} onPick={setCommits} />
            </Row>
          </Group>
          <div className="settings-actions">
            {notice && <SaveSaid text={notice.text} error={notice.error} />}
            {library && (
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                {...tip('The folder and its skills stay as they are')}
                onClick={() =>
                  void change({ action: 'forget' }, 'Forgotten: the folder stays as it is.')
                }
              >
                Forget
              </button>
            )}
            <button type="button" className="button" disabled={!ready} onClick={onSave}>
              {save === 'create' ? 'Make the Folder and Save' : clone ? 'Clone and Save' : 'Save'}
            </button>
          </div>
        </Column>
      </Columns>
    </SettingsSection>
  );
}
