// The Monitor's inspector says the numbers of one thing at a time (RM1; V119): of what is under the
// pointer, else of the file picked, else of the folder in view.
import { Fragment, type ReactNode } from 'react';
import type { CodeFile, CodeMap, FileKind } from '@symbiote/monitor';
import { tip } from '../ui/tip.js';
import {
  concentration,
  count,
  folderFacts,
  folderWithin,
  shareWords,
  type CodeNode,
} from './codemap.js';

/** A tile's or a row's node, or a folder's smaller files. */
export interface Spot {
  id: string;
  name: string;
  path: string;
  lines: number;
  files: number;
  folder: boolean;
  more: boolean;
  file?: CodeFile;
}

export const spotOfNode = (node: CodeNode): Spot => ({
  id: node.path,
  name: node.name,
  path: node.path,
  lines: node.lines,
  files: node.files,
  folder: !!node.children,
  more: false,
  ...(node.file ? { file: node.file } : {}),
});

/** The root's name: no folder's. */
export const ALL_FILES = 'All files';

/** Why a file is set aside, in words. */
const ASIDE: Record<NonNullable<CodeFile['aside']>, string> = {
  binary: 'not text',
  lockfile: "a package manager's lockfile",
  generated: 'linguist-generated in .gitattributes',
  vendored: 'linguist-vendored in .gitattributes',
  ignored: 'left out by .symbioteignore or its defaults',
  minified: 'minified',
};

type Fact = [name: string, value: ReactNode];

/** The facts of a file, of a folder inside the one in view, or of a folder's smaller files. */
function spotFacts(spot: Spot, folder: CodeNode, total: number, kinds: ReadonlySet<FileKind>) {
  const { file } = spot;
  // A chain of folders is one name (`src/main/java`): what holds it is what is before all of it.
  const holder = spot.more
    ? spot.path
    : spot.folder
      ? spot.path.slice(0, Math.max(0, spot.path.length - spot.name.length - 1))
      : folderWithin(spot.path, '');
  const facts: Fact[] = [
    ['Folder', holder || ALL_FILES],
    ['Lines', count(spot.lines)],
  ];
  if (file) {
    facts.push(
      ['Not counted', `${count(file.comments)} of comments, ${count(file.blank)} blank`],
      ['Language', file.language],
    );
  } else facts.push(['Files', count(spot.files)]);
  facts.push(['Share', shareWords(spot.lines, folder, total, kinds)]);
  if (file?.aside) facts.push(['Set aside', ASIDE[file.aside]]);
  return facts;
}

export function Details({
  spot,
  folder,
  total,
  kinds,
  commit,
  picked,
  opened,
  onOpen,
}: {
  /** Under the pointer, or picked. */
  spot: Spot | null;
  /** The folder in view. */
  folder: CodeNode;
  /** The lines of all the kinds on. */
  total: number;
  kinds: ReadonlySet<FileKind>;
  commit: Pick<CodeMap, 'commit' | 'branch'>;
  /** The file picked: it opens in the editor from here. */
  picked: string | null;
  /** How the last opening went. */
  opened: { text: string; error?: boolean } | null;
  onOpen: (file: string) => void;
}) {
  const facts: Fact[] = spot
    ? spotFacts(spot, folder, total, kinds)
    : [
        ...folderFacts(concentration(folder)),
        [
          'Commit',
          <span key="commit" className="monitor-commit" {...tip(commit.commit, { code: true })}>
            {commit.branch ? `${commit.branch}, ` : ''}
            {commit.commit.slice(0, 7)}
          </span>,
        ],
      ];
  const actsOn = picked !== null && spot?.path === picked ? picked : null;
  return (
    <section className="inspector-section monitor-details" aria-label="Details" aria-live="polite">
      <h2 className="section-head">
        <span className="monitor-details-name">{spot ? spot.name : folder.name || ALL_FILES}</span>
        {actsOn && (
          <span className="end">
            {opened && !opened.error && (
              <span className="muted" role="status">
                {opened.text}
              </span>
            )}
            <button
              type="button"
              className="link"
              aria-label="Open in VS Code"
              {...tip('Open in VS Code')}
              onClick={() => onOpen(actsOn)}
            >
              Open
            </button>
          </span>
        )}
      </h2>
      <dl className="fact-list">
        {facts.map(([name, value]) => (
          <Fragment key={name}>
            <dt>{name}</dt>
            <dd {...(typeof value === 'string' ? tip(value) : {})}>{value}</dd>
          </Fragment>
        ))}
      </dl>
      {actsOn && opened?.error && (
        <p className="error inspector-words" role="status">
          {opened.text}
        </p>
      )}
    </section>
  );
}
