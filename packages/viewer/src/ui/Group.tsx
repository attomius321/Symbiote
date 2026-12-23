// A group of rows on a raised ground (V119, decision 1255; its look in `lists.css`), as the settings of a
// Mac are: Settings, and how a new workspace runs.
import { useId, type ReactNode } from 'react';

/** A group of rows: its name over it, what holds for all of it under it. */
export function Group({
  title,
  beside,
  end,
  note,
  role,
  className,
  children,
}: {
  title?: string;
  /** On the title's line, after it: its "?". */
  beside?: ReactNode;
  /** At the end of the title's line, muted. */
  end?: ReactNode;
  note?: ReactNode;
  role?: 'group';
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      className={className}
      {...(title ? { 'aria-labelledby': id } : {})}
      {...(role ? { role } : {})}
    >
      {title && (
        <h2 className="group-title">
          <span id={id}>{title}</span>
          {beside}
          {end && <span className="end">{end}</span>}
        </h2>
      )}
      <div className="group">{children}</div>
      {note && <div className="group-note">{note}</div>}
    </section>
  );
}

/** A row of a group: its name and what it does, its control or its value at the end. */
export function Row({
  name,
  id,
  control,
  about,
  className,
  children,
}: {
  name: ReactNode;
  /** The name's id, for a control that is named by it. */
  id?: string;
  /** The id of its control, which the name labels. */
  control?: string;
  about?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={className ? `group-row ${className}` : 'group-row'}>
      <div className="group-words">
        {control ? (
          <label className="group-name" htmlFor={control} {...(id ? { id } : {})}>
            {name}
          </label>
        ) : (
          <span className="group-name" {...(id ? { id } : {})}>
            {name}
          </span>
        )}
        {about && <div className="group-about">{about}</div>}
      </div>
      {children && <div className="group-end">{children}</div>}
    </div>
  );
}
