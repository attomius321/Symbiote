import { useContext, type ReactNode } from 'react';
import { BackIcon } from './icons.js';
import { ToolbarFrameContext } from './toolbar-frame.js';
import { tip } from './tip.js';

/**
 * A page's toolbar (V119, decision 1254; its head from V72, decision 509): Back where the page has
 * one, its title with what goes beside it (its "?"), a muted line under it, what goes on in the
 * middle, its views and its commands at the right. One line of 52 px on every page (`ui/page.css`);
 * the window's own parts around it (`ToolbarFrame`).
 */
export function PageHead({
  title,
  titleId,
  beside,
  line,
  back,
  activity,
  actions,
  end,
  className,
}: {
  title: ReactNode;
  /** The title's id, for the region it names. */
  titleId?: string;
  /** On the title's line, after it. */
  beside?: ReactNode;
  /** Under the title, muted, cut to one line; null while it is read: its room is kept, so the title
   * stands where it stays. */
  line?: ReactNode;
  /** Out of what was opened from another page: its address, or what goes back where the page has none
   * for it. `keys`: what does the same. */
  back?:
    | { label: string; onBack: () => void; keys?: string }
    | { label: string; href: string }
    | undefined;
  /** What goes on here, in the middle (`Capsule`); an agent's ask takes its place. */
  activity?: ReactNode;
  /** At the toolbar's right: views, then commands. */
  actions?: ReactNode;
  /** After the actions: what must not move while they change, page to page (V76c); false or null on
   * a page that has none now, and nothing keeps its place. */
  end?: ReactNode;
  /** The page's own class: its rules and its tests find the toolbar by it. */
  className?: string;
}) {
  const frame = useContext(ToolbarFrameContext);
  const middle = frame.middle ?? activity;
  return (
    <header className={className ? `page-head ${className}` : 'page-head'}>
      {frame.lead}
      {back && 'href' in back ? (
        <a
          className="icon-button plain page-back"
          href={back.href}
          aria-label={back.label}
          {...tip(back.label, { side: 'bottom' })}
        >
          <BackIcon />
        </a>
      ) : (
        back && (
          <button
            type="button"
            className="icon-button plain page-back"
            aria-label={back.label}
            {...tip(back.label, { side: 'bottom', keys: back.keys })}
            onClick={back.onBack}
          >
            <BackIcon />
          </button>
        )
      )}
      <div className="page-title">
        <div className="page-name-line">
          <h1 id={titleId}>{title}</h1>
          {beside}
        </div>
        {line !== undefined && <div className="page-line">{line ?? '\u00a0'}</div>}
      </div>
      {middle}
      {actions && <div className="page-actions">{actions}</div>}
      {end && <div className="page-end">{end}</div>}
      {frame.trail}
    </header>
  );
}
