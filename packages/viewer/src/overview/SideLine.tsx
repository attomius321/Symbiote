import type { ReactNode } from 'react';
import { clockClass } from '../ui/clock-words.js';

/**
 * A line of what goes on beside the Overview (V119): its sign or its time, its name and the words under
 * it, its clock at the end.
 */
export function SideLine({
  sign,
  title,
  href,
  words,
  at,
  children,
}: {
  sign: ReactNode;
  title: ReactNode;
  /** Its page; its name leads there. */
  href?: string;
  words?: ReactNode;
  at?: ReactNode;
  /** Under its words: how far it is. */
  children?: ReactNode;
}) {
  return (
    <li className="side-line">
      {sign}
      <span className="side-words">
        {href ? (
          <a className="side-name" href={href}>
            {title}
          </a>
        ) : (
          <span className="side-name">{title}</span>
        )}
        {words && <span className="side-about">{words}</span>}
      </span>
      {at !== undefined && <span className={clockClass('side-at', at)}>{at}</span>}
      {children}
    </li>
  );
}
