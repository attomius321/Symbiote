// "Symbiote checked" (V120, decision 1307), in the inspector beside To Check: what it saw itself, a
// line each, with links to where. Never what an agent says.
import { useState, type ReactNode } from 'react';
import type { ReviewFile, ToCheckResult } from '@symbiote/core';
import { DoneIcon, FailedIcon, IdleIcon } from '../ui/icons.js';
import { tip } from '../ui/tip.js';
import type { ShowLine } from './CheckPlace.js';
import { checkFacts, type CheckFact, type CheckSite } from './check-facts.js';
import { fileAt } from './file-diff.js';

const SIGNS: Record<CheckFact['tone'], () => ReactNode> = {
  error: FailedIcon,
  idle: IdleIcon,
  ok: DoneIcon,
};

/** How many places a fact names before "more". */
const FIRST = 3;

interface Links {
  /** The change's files: a line of another is not on Files. */
  files: readonly ReviewFile[];
  /** Shows a line of the change on Files. */
  onOpen: ShowLine;
  onNewTests: () => void;
}

export function CheckFacts({ result, ...links }: { result: ToCheckResult } & Links) {
  return (
    <section className="inspector-section">
      <h2 className="section-head">Symbiote checked</h2>
      <ul className="check-facts">
        {checkFacts(result).map((fact) => (
          <Fact key={fact.words} fact={fact} {...links} />
        ))}
      </ul>
    </section>
  );
}

function Fact({
  fact: { tone, words, note, code, tip: more, sites = [], item },
  files,
  onOpen,
  onNewTests,
}: { fact: CheckFact } & Links) {
  const [all, setAll] = useState(false);
  const Sign = SIGNS[tone];
  const shown = all ? sites : sites.slice(0, FIRST);
  return (
    <li>
      <Sign />
      <div>
        <p {...tip(more)}>
          {words}
          {item === 'new' && tone !== 'ok' && (
            <>
              {' '}
              <button type="button" className="link" onClick={onNewTests}>
                Show
              </button>
            </>
          )}
        </p>
        {note && <p className={`check-note${code ? ' mono' : ''}`}>{note}</p>}
        {sites.length > 0 && (
          <ul className="check-sites">
            {shown.map((site) => (
              <li key={`${site.at.path}:${site.at.line}:${site.words}`}>
                <Site site={site} {...(fileAt(files, site.at) ? { onOpen } : {})} />
              </li>
            ))}
            {shown.length < sites.length && (
              <li>
                <button type="button" className="link" onClick={() => setAll(true)}>
                  {sites.length - shown.length} more
                </button>
              </li>
            )}
          </ul>
        )}
      </div>
    </li>
  );
}

/** Where it is; `onOpen` absent: in no file of the change. */
function Site({
  site: { words, code, tip: more, at },
  onOpen,
}: {
  site: CheckSite;
  onOpen?: ShowLine;
}) {
  const where = tip(more ?? `${at.path}, line ${at.line}`);
  const face = code ? ' mono' : '';
  if (!onOpen)
    return (
      <span className={`check-site${face}`} {...where}>
        {words}
      </span>
    );
  return (
    <button
      type="button"
      className={`check-site link${face}`}
      {...where}
      onClick={() => onOpen(at)}
    >
      {words}
    </button>
  );
}
