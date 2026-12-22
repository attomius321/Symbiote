// What the details say of what is picked (V112d, decisions 1174, 1245), drawn once for both modes
// (V119): its title, its state and where it goes, then its sections, as an inspector's. The words are
// the mode's (`live-card.ts`, `normal-live/normal-card.ts`), and so is what they are read from. The
// page draws them beside the canvas (`Inspector`), or the canvas over itself (`LiveOver`).
import { Fragment, useRef, type ReactNode } from 'react';
import { CloseIcon, StoppedIcon } from '../ui/icons.js';
import { StatusLabel, type StatusTone } from '../ui/StatusLabel.js';
import { tip } from '../ui/tip.js';
import { useRimmed } from '../ui/useRimmed.js';
import type {
  LiveJumpWords,
  LivePickedWords,
  LiveRow,
  LiveSection,
  LiveTone,
} from './live-spec.js';
import { Since, STATION_SIGNS, STATION_STATES, TONE_SIGNS, Waited } from './LiveNodes.js';
import { SaidLines } from './LiveSaid.js';

/** A tone as a status's sign takes it. */
const STATUS: Record<LiveTone, StatusTone> = {
  run: 'run',
  ok: 'ok',
  fail: 'error',
  info: 'info',
  idle: 'idle',
  you: 'you',
};

/** Since when: a clock while it runs, else how long ago. */
const Time = ({ at, runs }: { at: string; runs: boolean }) =>
  runs ? <Since at={at} clock /> : <Waited at={at} />;

function Row<K>({ row, onPick }: { row: LiveRow<K>; onPick: (pick: K) => void }) {
  const Sign = TONE_SIGNS[row.tone];
  const inner = (
    <>
      <Sign />
      <span className="live-row-words" {...tip(row.words)}>
        {row.words}
      </span>
      {(row.end ?? row.since) && (
        <span className="live-row-end">
          {row.end ?? <Time at={row.since!} runs={row.tone === 'run'} />}
        </span>
      )}
    </>
  );
  return (
    <li>
      {row.pick !== undefined ? (
        <button type="button" className="live-row" onClick={() => onPick(row.pick!)}>
          {inner}
        </button>
      ) : (
        <span className="live-row">{inner}</span>
      )}
    </li>
  );
}

function sectionBody<K>(section: LiveSection<K>, onPick: (pick: K) => void): ReactNode {
  switch (section.kind) {
    case 'steps':
      return (
        <ol className="step-list live-steps">
          {section.steps.map((step) => {
            const Sign = STATION_SIGNS[step.state];
            return (
              <li key={step.name} data-state={step.state}>
                <button
                  type="button"
                  className="live-step"
                  aria-pressed={step.shown}
                  aria-label={`${step.name}, ${STATION_STATES[step.state]}`}
                  onClick={() => onPick(step.pick)}
                >
                  <Sign />
                  <span className="step-name">{step.name}</span>
                  {step.end && <span className="step-end">{step.end}</span>}
                </button>
              </li>
            );
          })}
        </ol>
      );
    case 'said':
      return (
        <>
          {section.lead && <p className="live-picked-lead">{section.lead}</p>}
          {section.more && <p className="live-picked-more muted small">{section.more}</p>}
          {section.lines.length > 0 ? (
            <SaidLines lines={section.lines} />
          ) : (
            !section.lead && section.none && <p className="muted">{section.none}</p>
          )}
        </>
      );
    case 'rows':
      return section.rows.length > 0 ? (
        <ul className="live-rows">
          {section.rows.map((row, i) => (
            <Row key={i} row={row} onPick={onPick} />
          ))}
        </ul>
      ) : (
        section.none && <p className="muted">{section.none}</p>
      );
    case 'facts':
      return (
        <>
          {section.facts.length > 0 && (
            <dl className="fact-list">
              {section.facts.map(({ name, value }) => (
                <Fragment key={name}>
                  <dt>{name}</dt>
                  <dd {...tip(value)}>{value}</dd>
                </Fragment>
              ))}
            </dl>
          )}
          {section.words && <p className="live-picked-more">{section.words}</p>}
        </>
      );
    case 'text':
      return <p className="live-picked-text">{section.text}</p>;
    case 'meters':
      return section.meters.map((meter) => (
        <div key={meter.name} className="live-meter">
          <span>{meter.name}</span>
          <span className="live-row-end">{meter.value}</span>
          <div
            className={meter.high ? 'gauge tone-high' : 'gauge plain'}
            role="meter"
            aria-label={meter.name}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={meter.percent}
          >
            <i style={{ width: `${Math.min(100, meter.percent)}%` }} />
            {meter.mark !== undefined && <b style={{ left: `${meter.mark}%` }} />}
          </div>
        </div>
      ));
  }
}

/** Another pick's details start at their top, where the last one's were scrolled. */
function fromTheTop(section: HTMLElement | null) {
  section?.parentElement?.scrollTo(0, 0);
}

/** The details' words: see the file's head. `onClose`: the core picked again; none where it is. */
export function LivePicked<K, J extends LiveJumpWords>({
  card,
  onPick,
  onClose,
}: {
  card: LivePickedWords<K, J>;
  onPick: (pick: K) => void;
  onClose?: () => void;
}) {
  const { title, branch, state, about, jumps, sections } = card;
  return (
    <>
      <section className="inspector-section live-picked-top" ref={fromTheTop}>
        <div className="live-picked-head">
          <h2>{title}</h2>
          {onClose && (
            <button
              type="button"
              className="icon-button"
              aria-label="Close"
              {...tip('Close', { keys: 'Esc' })}
              onClick={onClose}
            >
              <CloseIcon />
            </button>
          )}
        </div>
        {branch && <p className="live-picked-branch">{branch}</p>}
        <p className="live-picked-state">
          <StatusLabel
            tone={STATUS[state.tone]}
            {...(state.stopped ? { icon: <StoppedIcon /> } : {})}
          >
            {state.word}
          </StatusLabel>
          {state.since && (
            <span className="live-row-end">
              <Time at={state.since} runs={state.tone === 'run'} />
            </span>
          )}
        </p>
        {about && <p className="live-picked-about">{about}</p>}
        {jumps.length > 0 && (
          <div className="live-jumps">
            {jumps.map((jump) => (
              <a
                key={jump.href}
                className={jump.next ? 'button' : 'button secondary'}
                data-jump={jump.kind}
                href={jump.href}
                {...(jump.external ? { target: '_blank', rel: 'noreferrer' } : {})}
                {...(jump.keys ? tip(jump.label, { keys: jump.keys }) : {})}
              >
                {jump.label}
              </a>
            ))}
          </div>
        )}
      </section>
      {sections.map((section) => (
        <section key={section.label} className="inspector-section" aria-label={section.label}>
          <h3 className="section-head">
            {section.label}
            {(section.end ?? section.since) && (
              <span className="end muted">
                {section.end}
                {section.since && <Since at={section.since} clock />}
              </span>
            )}
          </h3>
          {sectionBody(section, onPick)}
        </section>
      ))}
    </>
  );
}

/**
 * The details over the canvas, a card of glass, where the window has no room for them beside it: at
 * the side of the map what is picked is not at, so it stays in sight.
 */
export function LiveOver({ side, children }: { side: 'left' | 'right'; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  return (
    <aside ref={useRimmed(box)} className="live-over over" aria-label="Details" data-side={side}>
      <div className="live-over-body">{children}</div>
    </aside>
  );
}
