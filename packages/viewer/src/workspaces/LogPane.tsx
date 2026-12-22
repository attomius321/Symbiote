// All a merge or a Hive run wrote (V46a, decisions 314, 316, 700; V119): its steps and everything they
// printed, in a read-only terminal (xterm.js, the agent terminal's chunk and colours) that follows its end
// unless scrolled up; a new run brings it back there (fix/merge-viewer-on-conflict). It fills its pane, dark
// in both themes, as a workspace's terminal.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { IMarker, Terminal } from '@xterm/xterm';
import type { LogLine } from '@symbiote/core';
import { BackIcon } from '../ui/icons.js';
import { Reading } from '../ui/Nothing.js';
import { tip } from '../ui/tip.js';
import { followLog, type LogSource } from './log-stream.js';
import { commandAt, logText, NO_TEXT, stepName, stepRuns, type LogState } from './merge-log.js';
import { TERMINAL_FONT, TERMINAL_FONT_SIZE, TERMINAL_THEME } from './terminal.js';

export function LogPane({
  id,
  source,
  state,
  label,
  at,
  nothing,
  back,
}: {
  /** The log's identity: a new one is read from its start. */
  id: string;
  source: LogSource;
  state: LogState;
  /** What it is the log of. */
  label: string;
  /** The check's command it opens at, by its place among them; else at its end. */
  at?: number | undefined;
  /** In its place while nothing was written, where nothing may ever be; without, it is being read. */
  nothing?: ReactNode;
  /** The way back to the step it was opened from: over the log, with the steps to go to. */
  back?: { label: string; onBack: () => void } | undefined;
}) {
  const [lines, setLines] = useState<LogLine<string>[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef<{ term: Terminal | null; markers: (IMarker | undefined)[] }>({
    term: null,
    markers: [],
  });
  const now = useRef(state);
  now.current = state;
  const wanted = useRef(at);

  const goTo = (heading: number) => {
    const { term, markers } = shown.current;
    const line = markers[heading]?.line ?? -1;
    if (term && line >= 0) term.scrollToLine(line);
  };

  useEffect(() => {
    // Another log: its lines alone.
    setLines([]);
    let gone = false;
    let observer: ResizeObserver | null = null;
    let text = NO_TEXT;
    let all: LogLine<string>[] = [];
    // What arrived before the terminal loaded: written once it has.
    let waiting: { text: string; heading: boolean }[] | null = [];
    const write = (words: string, heading: boolean) => {
      const { term, markers } = shown.current;
      if (!term) {
        waiting?.push({ text: words, heading });
        return;
      }
      // Once parsed, the heading is the line above the cursor.
      term.write(words, heading ? () => markers.push(term.registerMarker(-1)) : undefined);
    };
    /** Once what came is drawn, at the command it was opened for. */
    const settle = () => {
      const { term } = shown.current;
      if (!term || all.length === 0 || wanted.current === undefined) return;
      const heading = commandAt(all, now.current, wanted.current);
      wanted.current = undefined;
      if (heading !== undefined) term.write('', () => goTo(heading));
    };
    const stop = followLog(source, (read) => {
      // Lines came before: a run among those after them is a new one.
      const begun = all.length > 0;
      for (const line of read) {
        const made = logText(line, text);
        text = made.state;
        if (made.text !== '') write(made.text, made.heading === true);
        // Scrolled up in the last run, the person would not see this one start.
        if (begun && 'run' in line) {
          shown.current.term?.write('', () => shown.current.term?.scrollToBottom());
        }
      }
      if (read.length === 0) return;
      all = [...all, ...read];
      setLines(all);
      settle();
    });

    void (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import('@xterm/xterm'),
        import('@xterm/addon-fit'),
        import('@xterm/xterm/css/xterm.css'),
        // Its cell is measured from the font it is given: loaded first.
        document.fonts.load(`${TERMINAL_FONT_SIZE}px ${TERMINAL_FONT}`),
      ]);
      const element = box.current;
      if (gone || !element) return;
      const term = new Terminal({
        allowTransparency: true,
        theme: TERMINAL_THEME,
        fontFamily: TERMINAL_FONT,
        fontSize: TERMINAL_FONT_SIZE,
        disableStdin: true,
        cursorBlink: false,
        convertEol: true,
        scrollback: 10_000,
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(element);
      fit.fit();
      // Nothing is typed here: no cursor.
      term.write('\x1b[?25l');
      shown.current.term = term;
      for (const { text: words, heading } of waiting ?? []) write(words, heading);
      waiting = null;
      settle();
      observer = new ResizeObserver(() => fit.fit());
      observer.observe(element);
    })();

    return () => {
      gone = true;
      stop();
      observer?.disconnect();
      shown.current.term?.dispose();
      shown.current = { term: null, markers: [] };
    };
    // A new log is read again from its start; its address is the id's.
  }, [id]);

  const runs = stepRuns(lines, state);
  const headings = (steps: (typeof runs)[number]['steps']) =>
    steps.flatMap((step) =>
      step.index === undefined ? [] : [{ index: step.index, name: stepName(step) }],
    );
  const options = (steps: (typeof runs)[number]['steps']) =>
    headings(steps).map(({ index, name }) => (
      <option key={index} value={index}>
        {name}
      </option>
    ));
  const many = runs.flatMap((run) => headings(run.steps)).length > 1;
  return (
    <section
      className="log-pane"
      aria-label={label}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !back) return;
        event.stopPropagation();
        back.onBack();
      }}
    >
      {back && (
        <header className="log-bar">
          <button
            type="button"
            className="icon-button plain"
            aria-label={back.label}
            autoFocus
            {...tip(back.label, { keys: 'Esc', side: 'bottom' })}
            onClick={back.onBack}
          >
            <BackIcon />
          </button>
          <h2>{label}</h2>
          {many && (
            <select
              aria-label="Go to a step"
              value=""
              onChange={(event) => goTo(Number(event.target.value))}
            >
              <option value="" disabled hidden>
                Go to
              </option>
              {runs.length > 1
                ? runs.map((run, i) => (
                    <optgroup key={i} label={run.why ? `Run ${i + 1}, ${run.why}` : `Run ${i + 1}`}>
                      {options(run.steps)}
                    </optgroup>
                  ))
                : options(runs[0]?.steps ?? [])}
            </select>
          )}
        </header>
      )}
      <div className="log-screen" role="log" aria-label="What it wrote">
        <div ref={box} className="log-fit" />
        {lines.length === 0 && (nothing ?? <Reading>Reading its log…</Reading>)}
      </div>
    </section>
  );
}
