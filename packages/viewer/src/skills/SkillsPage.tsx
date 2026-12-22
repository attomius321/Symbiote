import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { Skill, SkillChange } from '@symbiote/core';
import { PageAgentCapsule } from '../nucleus/Conversation.js';
import type { Route } from '../shell/pages.js';
import { useShell } from '../shell/shell-context.js';
import { ConfirmDialog } from '../ui/ConfirmDialog.js';
import { SkillsIcon } from '../ui/icons.js';
import { useInspector } from '../ui/Inspector.js';
import { Nothing, Reading } from '../ui/Nothing.js';
import { Resizer } from '../ui/Resizer.js';
import { readStored, writeStored } from '../ui/stored.js';
import { ONE_PANE, useMedia } from '../ui/useMedia.js';
import { loadWidths, saveWidth } from '../ui/widths.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { folderOf, skillPlace } from './library.js';
import { LibraryPane } from './LibraryPane.js';
import { NewSkill, type NewSkillForm } from './NewSkill.js';
import { addressOf, LIBRARY, namesOne, NEW, openOf, SCRIBE } from './open.js';
import { ScribePane } from './ScribePane.js';
import { SkillEditor } from './SkillEditor.js';
import { SkillInspector } from './SkillInspector.js';
import { deleteWords, isSkillEdited, newSkillProblems, skillGitNote } from './skills.js';
import { SkillsBar } from './SkillsBar.js';
import { SkillsList } from './SkillsList.js';
import { openInCode, useSkills } from './useSkills.js';

/** Settings' entry for the skill library (SK1, decision 427). */
const LIBRARY_SETTINGS: Route = { page: 'settings', prompt: 'skill-library' };
const VIEW_KEY = 'symbiote.viewer.skills-view';
const NOT_MADE: NewSkillForm = { name: '', description: '', where: 'checkout' };

/** The drafts without `path`'s. */
const without = (drafts: Record<string, string>, path: string) =>
  Object.fromEntries(Object.entries(drafts).filter(([p]) => p !== path));

/**
 * Skills (V41a; V119): the checkout's skills — `.claude/skills/` (Claude Code) and `.agents/skills/`
 * (Codex) — and the library's in a list, the one picked as its `SKILL.md` to change in the middle,
 * checked as one types, saved in place for the person to commit; a new one from its name and
 * description. Scribe (V41b) first in the list: its conversation, which writes skills here. Drafts
 * are kept while another skill is open; leaving with one asks first.
 */
export function SkillsPage() {
  const shell = useShell();
  const { scribe } = useWorkspaces();
  const { state, error, busy, load, change } = useSkills(scribe?.conversation?.state === 'working');
  const onePane = useMedia(ONE_PANE);
  const [open, setOpen] = useState<string | null>(null);
  /** In a narrow window, what is picked takes the list's place. */
  const [picked, setPicked] = useState(() => namesOne(window.location.search));
  /** What Improve with Scribe types in Scribe's terminal, until it is handed over (V78). */
  const [asking, setAsking] = useState<string | undefined>(undefined);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  /** A save refused because the file changed since it was read; until it is read again. */
  const [stale, setStale] = useState<{
    at: string;
    version: string;
    how: 'changed' | 'gone';
  } | null>(null);
  /** A new skill's form, kept while something else is open; why the server did not make it. */
  const [form, setForm] = useState(NOT_MADE);
  const [refused, setRefused] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  /** The text without the list and the inspector (V64), until Escape. */
  const [alone, setAlone] = useState(false);
  const [preview, setPreview] = useState(() => readStored(VIEW_KEY) === 'preview');
  const [width, setWidth] = useState(() => loadWidths().skills);
  const area = useRef<HTMLTextAreaElement>(null);

  // What the address asks for, once the skills are read.
  useEffect(() => {
    if (state && open === null) setOpen(openOf(window.location.search, state));
  }, [state, open]);

  // In a narrow window the list or what is picked in it, and nothing is open while the list shows.
  const shown = !onePane ? 'both' : picked ? 'picked' : 'list';
  const current = shown === 'list' ? undefined : state?.skills.find((skill) => skill.path === open);
  const text = current ? (drafts[current.path] ?? current.text ?? '') : '';
  const edited = useMemo(
    () => state?.skills.filter((s) => isSkillEdited(s, drafts[s.path])).map((s) => s.path) ?? [],
    [state, drafts],
  );
  const changed = current !== undefined && edited.includes(current.path);
  const canSave = changed && !busy && !current.tooLarge;
  const onlyText = alone && current !== undefined && !onePane;
  const library = state?.library;
  const inspector = useInspector('symbiote.viewer.skill', 'skill', { off: !current || onlyText });

  // Leaving with an unsaved change asks first, as Settings does (V28b).
  const setLeaveGuard = shell?.setLeaveGuard;
  useEffect(() => {
    if (edited.length === 0) return;
    const onLeave = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onLeave);
    setLeaveGuard?.({
      question: 'Leave Skills?',
      detail: `${edited.length === 1 ? 'A skill is' : `${edited.length} skills are`} changed and not saved.`,
    });
    return () => {
      window.removeEventListener('beforeunload', onLeave);
      setLeaveGuard?.(null);
    };
  }, [edited.length, setLeaveGuard]);

  const say = (words: string, failed = false) =>
    shell?.notify({ text: words, ...(failed ? { error: true } : {}) });

  const show = (at: string) => {
    setOpen(at);
    // An Improve not yet typed is not kept for a later visit to Scribe.
    if (at !== SCRIBE) setAsking(undefined);
    setPicked(true);
    setAlone(false);
    window.history.replaceState(null, '', addressOf(at));
  };
  const save = async () => {
    if (!current || !canSave) return;
    const { path, version } = current;
    const next = await change({ action: 'save', path, text, version });
    if ('problem' in next) {
      const how = /(gone|changed) since you opened it/.exec(next.problem)?.[1];
      if (how === 'gone' || how === 'changed') setStale({ at: path, version, how });
      else say(next.problem, true);
      return;
    }
    // What was typed on while it was saved is not saved yet.
    setDrafts((all) => (all[path] === text ? without(all, path) : all));
    const saved = next.skills.find((skill) => skill.path === path);
    say(`Saved. ${saved ? skillGitNote(saved.git) : ''}`.trim());
  };
  const remove = async (skill: Skill) => {
    setDeleting(false);
    const { path, version } = skill;
    const next = await change({ action: 'delete', path, version });
    if ('problem' in next) return say(next.problem, true);
    setDrafts((all) => without(all, path));
    say(`Deleted ${folderOf(skill, library)}/${skill.name}.`);
    const first = next.skills[0]?.path ?? NEW;
    setOpen(first);
    window.history.replaceState(null, '', addressOf(first));
  };
  // Where a new skill goes: the library's folder when it is picked and can take one.
  const libraryFolder = library?.exists && !library.checkout ? library.folder : undefined;
  const where = libraryFolder ? form.where : 'checkout';
  const newFolder = where === 'library' ? 'library' : '.claude/skills';
  const problems = newSkillProblems(
    form,
    (name) => state?.skills.some((s) => s.folder === newFolder && s.name === name) ?? false,
    where === 'library' ? libraryFolder : undefined,
  );
  const problem = problems.name ?? problems.description;
  /** Makes the skill and opens it. */
  const create = async () => {
    if (problem || busy) return;
    const { name, description } = form;
    setRefused(null);
    const next = await change({
      action: 'new',
      name,
      description,
      ...(where === 'library' ? { where } : {}),
    });
    if ('problem' in next) return setRefused(next.problem);
    setForm(NOT_MADE);
    const made = next.skills.find((s) => s.folder === newFolder && s.name === name);
    if (!made) return;
    show(made.path);
    say(
      `Made ${skillPlace(made, next.library)}. Write its instructions under the frontmatter, then save.`,
    );
  };
  const improve = (skill: Skill) => {
    setAsking(`Improve ${skillPlace(skill, library)}: `);
    show(SCRIBE);
  };
  /** A change to the library's git (SK1); read again after a refusal, which may follow a commit. */
  const libraryGit = async (request: SkillChange, done: string) => {
    const next = await change(request);
    if (!('problem' in next)) return say(done);
    say(next.problem, true);
    void load();
  };
  /** The skill in VS Code (V64), at the caret's line; at its first where the text is not shown. */
  const openCode = async (skill: Skill) => {
    const where = skillPlace(skill, library);
    const before = text.slice(0, area.current?.selectionStart ?? 0);
    const line = before.split(/\r\n|\r|\n/).length;
    try {
      await openInCode(skill.path, line);
      say(
        `Opened ${where} in VS Code at line ${line}.${changed ? ' It shows the file as saved.' : ''}`,
      );
    } catch (failed) {
      say(`VS Code did not open ${where}: ${(failed as Error).message}`, true);
    }
  };
  const link = async () => {
    const next = await change({ action: 'link' });
    if ('problem' in next) return say(next.problem, true);
    const commit = next.codex.git === 'new';
    say(
      `Linked: Codex reads .agents/skills, now .claude/skills.${commit ? ' The link is not committed: commit it to share it.' : ''}`,
    );
  };
  const toSettings = () => shell?.navigate(LIBRARY_SETTINGS);
  const resize = useCallback((next: number | null) => {
    setWidth(next ?? undefined);
    saveWidth('skills', next);
  }, []);

  // Ctrl+S (⌘S) saves from anywhere on the page; Escape gives the list and the inspector back, but
  // one a menu took.
  const saveNow = useRef(save);
  saveNow.current = save;
  useEffect(() => {
    if (!current || deleting) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 's' && (event.ctrlKey || event.metaKey) && !event.altKey) {
        event.preventDefault();
        void saveNow.current();
      } else if (event.key === 'Escape' && onlyText && !event.defaultPrevented) {
        setAlone(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current !== undefined, deleting, onlyText]);

  let pane: ReactNode = null;
  if (state && open === SCRIBE) {
    pane = <ScribePane state={scribe} typed={asking} onTyped={() => setAsking(undefined)} />;
  } else if (state && open === LIBRARY && library) {
    pane = (
      <LibraryPane
        library={library}
        skills={state.skills.filter((skill) => skill.folder === 'library').length}
        busy={busy}
        onCommit={(message) =>
          void libraryGit(
            { action: 'commit', message },
            library.commits === 'push' ? 'Committed and pushed.' : 'Committed.',
          )
        }
        onPush={() => void libraryGit({ action: 'push' }, 'Pushed.')}
        onPull={() => void libraryGit({ action: 'pull' }, 'Pulled.')}
        onSettings={toSettings}
      />
    );
  } else if (state && open === NEW) {
    pane = (
      <NewSkill
        form={{ ...form, where }}
        library={libraryFolder}
        problems={problems}
        refused={refused}
        onForm={(next) => {
          setForm(next);
          setRefused(null);
        }}
        onCreate={() => void create()}
        onScribe={() => show(SCRIBE)}
      />
    );
  } else if (current) {
    pane = (
      <SkillEditor
        key={current.path}
        skill={current}
        text={text}
        area={area}
        preview={preview}
        stale={stale?.at === current.path && stale.version === current.version ? stale.how : null}
        onText={(next) => setDrafts((all) => ({ ...all, [current.path]: next }))}
        onLoad={() => void load()}
        onCode={() => void openCode(current)}
      />
    );
  } else if (state && open) {
    pane = (
      <section className="pane skills-pane" aria-label="Skill">
        <Nothing icon={<SkillsIcon />} title="This skill is gone">
          <p>It was deleted or renamed outside Symbiote.</p>
        </Nothing>
      </section>
    );
  }

  return (
    <div className="page skills">
      <SkillsBar
        skill={current}
        making={open === NEW && shown !== 'list' ? { problem } : null}
        library={library}
        read={state !== null}
        busy={busy}
        changed={changed}
        preview={preview}
        onlyText={onlyText}
        shown={shown}
        inspector={inspector}
        activity={
          <PageAgentCapsule
            conversation={scribe?.conversation ?? null}
            name="Scribe"
            {...(open === SCRIBE && shown !== 'list' ? {} : { onTerminal: () => show(SCRIBE) })}
          />
        }
        onNew={() => show(NEW)}
        onDelete={() => setDeleting(true)}
        onImprove={() => current && improve(current)}
        onCode={() => current && void openCode(current)}
        onPreview={(next) => {
          setPreview(next);
          writeStored(VIEW_KEY, next ? 'preview' : 'markdown');
        }}
        onOnlyText={setAlone}
        onDiscard={() => current && setDrafts((all) => without(all, current.path))}
        onSettings={toSettings}
        onSave={() => void save()}
        onBack={() => {
          setPicked(false);
          window.history.replaceState(null, '', window.location.pathname);
        }}
      />
      {state ? (
        <div
          className={onePane ? 'panes one-pane' : 'panes'}
          style={width ? ({ '--list-width': `${width}px` } as CSSProperties) : undefined}
        >
          <SkillsList
            state={state}
            scribe={scribe?.conversation ?? null}
            open={shown === 'list' ? null : open}
            edited={edited}
            error={error}
            busy={busy}
            onePane={onePane}
            hidden={onlyText || shown === 'picked'}
            onOpen={show}
            onLink={() => void link()}
          />
          {!onlyText && (
            <Resizer
              label="Resize the list of skills"
              side="before"
              variable="--list-width"
              min={240}
              room={320}
              onResize={resize}
              onDrag={(on) => document.documentElement.classList.toggle('resizing-panes', on)}
            />
          )}
          {shown !== 'list' && pane}
          {current && !onlyText && (
            <SkillInspector state={inspector} skill={current} text={text} library={library} />
          )}
        </div>
      ) : (
        <div className="panes">
          <section className="pane" aria-label="Skills">
            {error ? (
              <div className="skills-failed" role="alert">
                <Nothing
                  icon={<SkillsIcon />}
                  title="The skills were not read"
                  action={
                    <button type="button" className="button secondary" onClick={() => void load()}>
                      Retry
                    </button>
                  }
                >
                  <p>{error}</p>
                </Nothing>
              </div>
            ) : (
              <Reading>Reading the skills…</Reading>
            )}
          </section>
        </div>
      )}
      {deleting && current && (
        <ConfirmDialog
          question={`Delete “${current.name}”?`}
          detail={deleteWords(current, library)}
          leave="Delete"
          stay="Cancel"
          busy={busy}
          onLeave={() => void remove(current)}
          onStay={() => setDeleting(false)}
        />
      )}
    </div>
  );
}
