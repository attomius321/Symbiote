import { memo, useMemo, type CSSProperties, type RefObject } from 'react';
import { linePieces, markdownLines, type LineKind } from './markdown-lines.js';

/**
 * A skill's `SKILL.md` (V64, decision 460): the text area, its words transparent, over a drawn copy
 * of the same text with its line numbers and Markdown's marks. Both are one font, padding and wrap,
 * and the copy's pieces join back into each line (`markdown-lines.ts`), so a caret, a selection and
 * a wrapped line fall where the copy draws them.
 */
export function SkillText({
  name,
  text,
  area,
  onText,
}: {
  name: string;
  text: string;
  /** The text area, for the caret's line (Open in VS Code). */
  area: RefObject<HTMLTextAreaElement | null>;
  onText: (text: string) => void;
}) {
  const lines = useMemo(() => markdownLines(text), [text]);
  // The numbers' column fits the last line's number, two digits at least.
  const digits = Math.max(2, String(lines.length).length);
  return (
    <div className="skills-code" style={{ '--digits': digits } as CSSProperties}>
      <div className="skills-code-body">
        <div className="skills-code-lines" aria-hidden="true">
          {lines.map((line, i) => (
            <CodeLine key={i} n={i + 1} text={line.text} kind={line.kind} />
          ))}
        </div>
        <textarea
          ref={area}
          aria-label={`${name} SKILL.md`}
          value={text}
          spellCheck={false}
          onChange={(event) => onText(event.target.value)}
        />
      </div>
    </div>
  );
}

/** A line of the drawn copy: drawn again only when its text or its place changes. */
const CodeLine = memo(function CodeLine({
  n,
  text,
  kind,
}: {
  n: number;
  text: string;
  kind: LineKind;
}) {
  return (
    <div className={`skills-code-line ${kind}`}>
      <span className="skills-code-number">{n}</span>
      <span className="skills-code-text">
        {linePieces(text, kind).map((piece, i) => (
          <span key={i} className={piece.kind ? `md-${piece.kind}` : undefined}>
            {piece.text}
          </span>
        ))}
      </span>
    </div>
  );
});
