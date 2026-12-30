import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CodeMap, FileKind } from '@symbiote/monitor';
import { Help } from '../ui/Help.js';
import { Inspector, InspectorButton, useInspector } from '../ui/Inspector.js';
import { MoreActions } from '../ui/MoreActions.js';
import { Nothing, Reading, Unread } from '../ui/Nothing.js';
import { PageHead } from '../ui/PageHead.js';
import { getJson, postJson } from '../ui/http.js';
import { ChevronIcon, MonitorIcon } from '../ui/icons.js';
import { keyIsTaken } from '../ui/keys.js';
import { useShell } from '../shell/shell-context.js';
import { CodeList, type Ranked } from './CodeList.js';
import {
  codeTree,
  count,
  counted,
  crumbs,
  HEAT,
  KINDS,
  kindsLabel,
  type CodeNode,
  type Colour,
} from './codemap.js';
import { ALL_FILES, Details, spotOfNode, type Spot } from './Details.js';
import { NoCommits } from '../setup/NoCommits.js';
import { useUnborn } from '../setup/useUnborn.js';
import { TreemapView } from './TreemapView.js';
import type { Tile } from './treemap.js';

const API = '/api/monitor';

const COLOURS: readonly { value: Colour; label: string }[] = [
  { value: 'lines', label: 'Lines' },
  { value: 'kind', label: 'Kind' },
];

/**
 * The Monitor page (RM1; V119): where the checked-out commit's code is. A treemap of the folder in
 * view, zoomed by a click; back by Back, the path at its foot, Backspace or Escape. The toolbar names
 * the folder, how much is counted in it, which kinds of file count and what a file's colour says; the
 * inspector has the numbers of what is pointed at or picked, and the ranked list. The folder is in the
 * address (`?path=`).
 */
export function MonitorPage({ path = '' }: { path?: string | undefined }) {
  const shell = useShell();
  const unborn = useUnborn();
  const [map, setMap] = useState<CodeMap | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Counts up with each Try Again. */
  const [round, setRound] = useState(0);
  const [kinds, setKinds] = useState<ReadonlySet<FileKind>>(() => new Set(['source']));
  const [colour, setColour] = useState<Colour>('lines');
  const [ranked, setRanked] = useState<Ranked>('files');
  const [hovered, setHovered] = useState<Spot | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [opened, setOpened] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    getJson<CodeMap>(API)
      .then((read) => live && setMap(read))
      .catch((failed: unknown) => live && setError((failed as Error).message));
    return () => {
      live = false;
    };
  }, [round]);

  const tree = useMemo(() => (map ? codeTree(map.files, kinds) : null), [map, kinds]);
  const trail = useMemo(() => (tree ? crumbs(tree, path) : []), [tree, path]);
  const node = trail.at(-1);
  const index = useMemo(() => {
    const nodes = new Map<string, CodeNode>();
    const walk = (n: CodeNode) => {
      nodes.set(n.path, n);
      n.children?.forEach(walk);
    };
    if (tree) walk(tree);
    return nodes;
  }, [tree]);
  /** Each kind's lines, in the menu of kinds. */
  const totals = useMemo(() => {
    const lines = new Map<FileKind, number>();
    for (const file of map?.files ?? [])
      lines.set(file.kind, (lines.get(file.kind) ?? 0) + file.code);
    return lines;
  }, [map]);
  const inspector = useInspector('symbiote.viewer.monitor-details', 'monitor', { off: !node });

  const go = useCallback(
    (to: string) => {
      setSelected(null);
      setHovered(null);
      setOpened(null);
      shell?.navigate({ page: 'monitor', ...(to ? { path: to } : {}) });
    },
    [shell],
  );

  // Backspace goes up a folder; Escape lets go of the file picked, else goes up (RM2). Over the page
  // the inspector is closed by it first (Inspector.tsx). The list's pop-up, which keeps the focus after
  // a pick in it, has no use for either.
  const up = trail.at(-2);
  const over = inspector.shown && inspector.floats;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { ctrlKey, metaKey, altKey, target } = event;
      const inPopUp = target instanceof HTMLSelectElement && !(ctrlKey || metaKey || altKey);
      if ((keyIsTaken(event) && !inPopUp) || (event.key === 'Escape' && over)) return;
      if (event.key === 'Escape' && selected) setSelected(null);
      else if ((event.key === 'Backspace' || event.key === 'Escape') && up) go(up.path);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [up, selected, go, over]);

  const toggle = (kind: FileKind) =>
    setKinds((on) => {
      const next = new Set(on);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });

  const pickFile = (file: string) => {
    setOpened(null);
    setSelected(file === selected ? null : file);
    if (file !== selected) inspector.ask();
  };
  const pickTile = (tile: Tile) => {
    if (tile.type === 'file') pickFile(tile.path);
    else if (tile.path !== node?.path) go(tile.path);
  };
  const pickNode = (picked: CodeNode) => {
    if (picked.children) go(picked.path);
    else pickFile(picked.path);
  };
  const hoverTile = (tile: Tile | null) => {
    const file = tile && index.get(tile.path)?.file;
    setHovered(
      tile && {
        id: tile.id,
        name: tile.name,
        path: tile.path,
        lines: tile.lines,
        files: tile.files,
        folder: tile.type === 'frame' || tile.type === 'folder',
        more: tile.type === 'more',
        ...(file && tile.type === 'file' ? { file } : {}),
      },
    );
  };

  const open = async (file: string) => {
    setOpened(null);
    try {
      const result = await postJson<{ line: number; moved: boolean }>(`${API}/open`, {
        path: file,
      });
      setOpened({ text: result.moved ? `Opened, at line ${result.line} now.` : 'Opened.' });
    } catch (failed) {
      setOpened({ text: (failed as Error).message, error: true });
    }
  };

  const selectedNode = selected ? index.get(selected) : undefined;
  const shown = hovered ?? (selectedNode ? spotOfNode(selectedNode) : null);

  return (
    <div className="page monitor">
      <PageHead
        title={node?.path ? node.name : 'Monitor'}
        beside={<MonitorHelp />}
        line={node ? counted(node, kinds) : error ? undefined : null}
        back={
          up && {
            label: `Back to ${up.name || ALL_FILES}`,
            onBack: () => go(up.path),
            keys: 'Backspace',
          }
        }
        actions={
          !error && (
            <>
              <MoreActions
                label="What counts"
                words={kindsLabel(kinds)}
                actions={KINDS.map(({ kind, label }) => ({
                  label,
                  checked: kinds.has(kind),
                  keys: count(totals.get(kind) ?? 0),
                  onSelect: () => toggle(kind),
                }))}
              />
              <span className="scopes" role="group" aria-label="Colour">
                {COLOURS.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    className={colour === value ? 'scope active' : 'scope'}
                    data-words={label}
                    aria-pressed={colour === value}
                    onClick={() => setColour(value)}
                  >
                    {label}
                  </button>
                ))}
              </span>
            </>
          )
        }
        end={error ? undefined : <InspectorButton state={inspector} />}
      />
      <div className="panes">
        {map && tree && node ? (
          <>
            <section className="pane monitor-place" aria-label="The map">
              {node.files > 0 ? (
                <TreemapView
                  node={node}
                  colour={colour}
                  tips={!inspector.shown}
                  hovered={hovered?.id ?? null}
                  selected={selected}
                  onHover={hoverTile}
                  onPick={pickTile}
                />
              ) : (
                <Nothing icon={<MonitorIcon />} title={counted(node, kinds)}>
                  <p>Pick the kinds of file to count in the toolbar.</p>
                </Nothing>
              )}
              <div className="monitor-foot">
                <Legend colour={colour} kinds={kinds} />
                {trail.length > 1 && <Crumbs trail={trail} onGo={go} />}
              </div>
            </section>
            <Inspector state={inspector} label="Numbers" className="monitor-numbers" min={300}>
              <Details
                spot={shown}
                folder={node}
                total={tree.lines}
                kinds={kinds}
                commit={map}
                picked={selectedNode?.file ? selectedNode.path : null}
                opened={opened}
                onOpen={(file) => void open(file)}
              />
              <CodeList
                key={node.path}
                node={node}
                ranked={ranked}
                onRank={setRanked}
                hovered={hovered?.id ?? null}
                selected={selected}
                onHover={(row) => setHovered(row && spotOfNode(row))}
                onPick={pickNode}
              />
            </Inspector>
          </>
        ) : (
          <div className="pane">
            {error && unborn ? (
              <NoCommits>The Monitor shows the files of the commit checked out.</NoCommits>
            ) : error ? (
              <Unread
                icon={<MonitorIcon />}
                title="The files cannot be read"
                why={error}
                onAgain={() => {
                  setError(null);
                  setRound((n) => n + 1);
                }}
              />
            ) : (
              <Reading>Reading the commit’s files…</Reading>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const MonitorHelp = () => (
  <Help label="About the Monitor">
    <p>
      Where this checkout’s code is: every file of the commit checked out, its area in the picture
      its lines of code, the ones that are not blank and not only a comment.
    </p>
    <p>
      Click a folder to go in; Back, Backspace or Escape goes up a folder, the path at the foot to
      any folder above. The list ranks the same numbers; the line in it is where half of the code is
      reached.
    </p>
    <p>
      The more lines a file has, the stronger its colour: from 250 lines of code, from 500 and from
      1,000. Kind gives each kind of file a colour of its own instead.
    </p>
  </Help>
);

/** What the colours say: the steps of a file's lines, or the kinds that count. */
function Legend({ colour, kinds }: { colour: Colour; kinds: ReadonlySet<FileKind> }) {
  const last = HEAT.length - 1;
  const steps =
    colour === 'lines'
      ? [
          { swatch: '', label: `Under ${count(HEAT[0])}` },
          ...HEAT.map((bound, i) => ({
            swatch: `heat-${i + 1}`,
            label: i === last ? `${count(bound)} or more` : count(bound),
          })),
        ]
      : KINDS.filter(({ kind }) => kinds.has(kind)).map(({ kind, label }) => ({
          swatch: `kind-${kind}`,
          label,
        }));
  const title = colour === 'lines' ? 'Lines in a file' : 'Kind of file';
  if (steps.length === 0) return null;
  return (
    <div className={`monitor-legend by-${colour}`} role="group" aria-label={title}>
      <span className="muted">{title}</span>
      {steps.map(({ swatch, label }) => (
        <span key={label} className="monitor-legend-step">
          <span className={`monitor-swatch ${swatch}`} aria-hidden="true" />
          {label}
        </span>
      ))}
    </div>
  );
}

/** Where the folder in view is (RM2, decision 334): the ones above it to go to, as Finder's path bar. */
function Crumbs({ trail, onGo }: { trail: readonly CodeNode[]; onGo: (folder: string) => void }) {
  return (
    <nav className="monitor-crumbs" aria-label="Folder in view">
      {trail.map((folder, i) =>
        i === trail.length - 1 ? (
          <span key={folder.path} aria-current="page">
            {folder.name}
          </span>
        ) : (
          <span key={folder.path}>
            <button type="button" onClick={() => onGo(folder.path)}>
              {folder.name || ALL_FILES}
            </button>
            <ChevronIcon open={false} />
          </span>
        ),
      )}
    </nav>
  );
}
