// A merge's conflicts (V46c, decision 317; V119): each file with its regions — what the merger agent wrote in
// their place, what it kept, dropped or repeated, or the sides of a region it asks about — read top to bottom,
// the one to look at first.
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { MergeConflict, MergeEntry, MergeRegion } from '@symbiote/core';
import { DoneIcon, FileIcon, PencilIcon, WarningIcon } from '../ui/icons.js';
import { Loading } from '../ui/Loading.js';
import { plural } from '../ui/plural.js';
import { tip } from '../ui/tip.js';
import { splitPath } from './changes.js';
import { Item } from './RunItem.js';
import {
  askedRegions,
  gutterChars,
  regionFlags,
  reviewRegion,
  type LineFrom,
  type RegionFlag,
  type ResolutionFile,
  type SideKept,
} from './merges.js';

/** What a region or a file did, as its sign: every line kept, a loss or a repeat, lines of its own. */
export const FLAG_SIGNS: Record<RegionFlag['tone'], () => ReactNode> = {
  ok: DoneIcon,
  bad: WarningIcon,
  new: PencilIcon,
};

export function MergeConflicts({
  entry,
  files,
  at,
}: {
  entry: MergeEntry;
  /** As `conflictFiles` orders them. */
  files: ResolutionFile[];
  /** The file picked in the inspector: scrolled to. */
  at: { path: string } | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!at) return;
    box.current
      ?.querySelector(`[data-path="${CSS.escape(at.path)}"]`)
      ?.scrollIntoView({ block: 'start' });
  }, [at]);
  const { resolution, into, branch } = entry;
  const numbered: readonly MergeConflict[] = resolution?.regions.length
    ? resolution.regions
    : (resolution?.asked ?? []);
  const named = resolution?.needsYou ? askedRegions(resolution.needsYou) : [];
  // The gutter fits the sides' names (and the lines around's), so a branch's is not cut.
  const gutter = {
    '--conflict-gutter': gutterChars([into, branch, 'before', 'above', 'below']),
  } as CSSProperties;
  return (
    <div className="run-steps merge-conflicts" ref={box} style={gutter}>
      {entry.state === 'needs-you' && resolution?.needsYou && (
        <ol className="run-items">
          <Item name="Merger agent" state="you" words="Asks you">
            <p className="run-says">{resolution.needsYou}</p>
          </Item>
        </ol>
      )}
      {files.map((file) => {
        const { name, folder } = splitPath(file.path);
        const count = file.regions.length + file.asked.length;
        return (
          <section key={file.path} aria-label={file.path} data-path={file.path}>
            <h2 className="conflict-file" {...tip(file.path, { code: true })}>
              <FileIcon />
              {name}
              <span className="changes-folder">{folder}</span>
              {count > 0 && <span className="run-end">{plural(count, 'region')}</span>}
            </h2>
            {file.regions.length > 0 ? (
              <ol className="conflict-regions" aria-label="Its resolution">
                {file.regions.map((region, i) => (
                  <Resolved
                    key={i}
                    region={region}
                    number={numbered.indexOf(region) + 1}
                    into={into}
                    branch={branch}
                  />
                ))}
              </ol>
            ) : file.asked.length > 0 ? (
              <ol className="conflict-regions" aria-label="What it asks about">
                {file.asked.map((region, i) => {
                  const number = numbered.indexOf(region) + 1;
                  return (
                    <Asked
                      key={i}
                      region={region}
                      number={number}
                      named={named.includes(number)}
                      into={into}
                      branch={branch}
                    />
                  );
                })}
              </ol>
            ) : file.resolving ? (
              <Loading className="muted">{file.why}</Loading>
            ) : (
              <p className="muted">{file.why}</p>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** A region's number, as the agent's prompt gave it (its question names it), its line, then what is at the
 * line's end. */
function Where({
  region,
  number,
  end,
  children,
}: {
  region: MergeConflict;
  number: number;
  end?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="run-line">
      <h3>Region {number}</h3>
      <span className="run-words">Line {region.line}</span>
      {children}
      {end && <span className="run-end">{end}</span>}
    </div>
  );
}

/** At most this many dropped lines a side shows; the rest are counted. */
const DROPPED_SHOWN = 8;

/** A side's lines that are not in the resolution, or are in it rewritten. */
function Gone({
  words,
  from,
  name,
  lines,
  kind,
}: {
  words: string;
  from: 'ours' | 'theirs';
  name: string;
  lines: readonly string[];
  kind: 'dropped' | 'rewritten';
}) {
  const more = lines.length - DROPPED_SHOWN;
  return (
    <div className={`conflict-${kind}`}>
      <p className="conflict-sub">{words}</p>
      <div className="conflict-code">
        {lines.slice(0, DROPPED_SHOWN).map((text, i) => (
          <Line key={i} from={from} name={name} text={text} />
        ))}
        {more > 0 && <p className="conflict-more">And {plural(more, 'more line')}</p>}
      </div>
    </div>
  );
}

/**
 * One region of a resolution to review: what it did in words (lines dropped, kept twice, repeated from
 * just around it, written by the agent, or every line kept), the resolution with each line's side in its
 * gutter between the lines around it (muted: they stay in the file), each side's dropped lines and those
 * rewritten with their changes kept, and the conflict as git wrote it, folded.
 */
function Resolved({
  region,
  number,
  into,
  branch,
}: {
  region: MergeRegion;
  number: number;
  into: string;
  branch: string;
}) {
  const review = reviewRegion(region);
  const names: Record<LineFrom, string> = {
    ours: into,
    theirs: branch,
    both: 'both',
    base: 'before',
    new: 'new',
    blank: '',
  };
  const kept = (name: string, side: SideKept) => `${side.kept} of ${side.of} from ${name}`;
  const sides = (lines: { ours: string[]; theirs: string[] }) =>
    [
      { from: 'ours' as const, name: into, lines: lines.ours },
      { from: 'theirs' as const, name: branch, lines: lines.theirs },
    ].filter((side) => side.lines.length > 0);
  return (
    <li>
      <Where
        region={region}
        number={number}
        end={
          <span {...tip('The lines of each side it kept')}>
            Kept {kept(into, review.kept.ours)}, {kept(branch, review.kept.theirs)}
          </span>
        }
      />
      <ul className="conflict-flags">
        {regionFlags(review, into, branch).map(({ tone, text }) => {
          const Sign = FLAG_SIGNS[tone];
          return (
            <li key={text} className={`is-${tone}`}>
              <Sign />
              {text}
            </li>
          );
        })}
      </ul>
      {region.note && <p className="run-says">“{region.note}”</p>}
      <div className="conflict-code" aria-label="Written in its place">
        <Around lines={region.around?.before} where="above" />
        {review.lines.map((line, i) => (
          <Line
            key={i}
            from={line.from}
            name={names[line.from]}
            text={line.text}
            twice={line.twice}
            repeats={line.repeats}
          />
        ))}
        <Around lines={region.around?.after} where="below" />
      </div>
      {sides(review.dropped).map((side) => (
        <Gone key={side.from} kind="dropped" words={`Dropped from ${side.name}`} {...side} />
      ))}
      {sides(review.rewritten).map((side) => (
        <Gone
          key={side.from}
          kind="rewritten"
          words={`Rewritten from ${side.name}, its changes kept`}
          {...side}
        />
      ))}
      <details className="conflict-raw">
        <summary>The conflict</summary>
        <Sides region={region} into={into} branch={branch} />
      </details>
    </li>
  );
}

/**
 * A region the merger agent asks about (fix/merge-viewer-on-conflict): marked when its question names it,
 * the lines around it and its sides, open.
 */
function Asked({
  region,
  number,
  named,
  into,
  branch,
}: {
  region: MergeConflict;
  number: number;
  named: boolean;
  into: string;
  branch: string;
}) {
  const around = (lines: string[] | undefined, where: 'above' | 'below') =>
    lines?.some((line) => line.trim() !== '') ? (
      <div className="conflict-code">
        <Around lines={lines} where={where} />
      </div>
    ) : null;
  return (
    <li>
      <Where region={region} number={number}>
        {named && <span className="conflict-asked">It asks about this one</span>}
      </Where>
      {around(region.around?.before, 'above')}
      <Sides region={region} into={into} branch={branch} />
      {around(region.around?.after, 'below')}
    </li>
  );
}

/** A region's sides, as git wrote them. */
function Sides({ region, into, branch }: { region: MergeConflict; into: string; branch: string }) {
  return (
    <>
      <div className="conflict-sides">
        <Side label={into} lines={region.ours} />
        <Side label={branch} lines={region.theirs} />
        {region.base && region.base.length > 0 && <Side label="Before both" lines={region.base} />}
      </div>
      {region.base?.length === 0 && (
        <p className="conflict-sub">Both sides added here, nothing before</p>
      )}
    </>
  );
}

function Side({ label, lines }: { label: string; lines: string[] }) {
  return (
    <figure>
      <figcaption>{label}</figcaption>
      <pre>
        {lines.length === 0 || (lines.length === 1 && lines[0] === '') ? ' ' : lines.join('\n')}
      </pre>
    </figure>
  );
}

/** The lines just above or below a region, which stay in the file: muted, named in the gutter. */
function Around({ lines, where }: { lines: string[] | undefined; where: 'above' | 'below' }) {
  return (lines ?? []).map((text, i) => (
    <Line key={`${where} ${i}`} from="around" name={text.trim() === '' ? '' : where} text={text} />
  ));
}

/** A line of a resolution, a dropped one, or one just around it: its side in the gutter; a copy past a
 * side's own, or of a line around, said at its end. */
function Line({
  from,
  name,
  text,
  twice,
  repeats,
}: {
  from: LineFrom | 'around';
  name: string;
  text: string;
  twice?: true | undefined;
  repeats?: 'above' | 'below' | undefined;
}) {
  return (
    <div className={`conflict-line from-${from}${twice || repeats ? ' is-copy' : ''}`}>
      <span className="conflict-from" {...tip(name || undefined)}>
        {name}
      </span>
      <code>{text}</code>
      {twice && <span className="conflict-tag">kept twice</span>}
      {repeats && <span className="conflict-tag">also just {repeats}</span>}
    </div>
  );
}
