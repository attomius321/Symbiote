// What every section of Settings is made of (V119, decisions 1254, 1255): its toolbar over one pane,
// its groups of rows in a column or two, and the lines that say what is wrong or what a save did.
import { createContext, useContext, useId, type ReactNode } from 'react';
import { PageHead } from '../ui/PageHead.js';
import { DoneIcon, FailedIcon, WarningIcon } from '../ui/icons.js';

/** What Settings gives each of its sections. */
export interface SettingsFrame {
  /** To the page before Settings. */
  onBack: () => void;
  /** Over the section's groups: what is wrong with the settings as they were read. */
  alerts?: ReactNode;
}

export const SettingsFrameContext = createContext<SettingsFrame>({ onBack: () => undefined });

/**
 * A section of Settings: its name on the toolbar with the way back to the page before Settings, what
 * can be done to all of it at the right, its groups under it. The list is `SettingsPage`'s, in the
 * sidebar's place.
 */
export function SettingsSection({
  label,
  title = label,
  beside,
  line,
  actions,
  reading,
  className,
  children,
}: {
  /** The region's name. */
  label: string;
  /** The toolbar's title. */
  title?: string;
  /** On the title's line, after it: its state, its "?". */
  beside?: ReactNode;
  line?: ReactNode;
  actions?: ReactNode;
  /** In place of its groups while there is nothing to show yet: a pane's `Reading`. */
  reading?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const { onBack, alerts } = useContext(SettingsFrameContext);
  return (
    <section
      className={`page under settings-editor${className ? ` ${className}` : ''}`}
      aria-label={label}
    >
      <PageHead
        title={title}
        beside={beside}
        line={line}
        back={{ label: 'Back', onBack }}
        actions={actions}
      />
      <div className="panes">
        <div className="pane">
          {reading || (
            <div className="settings-form">
              {alerts}
              {children}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Groups beside each other where the window has room for two, else under one another; a lone one
 * keeps its half. Each `Column`'s groups follow one another whatever the other's height.
 */
export const Columns = ({ children }: { children: ReactNode }) => (
  <div className="settings-columns">{children}</div>
);

export const Column = ({ children }: { children: ReactNode }) => (
  <div className="settings-column">{children}</div>
);

/**
 * What is set, and beside it what belongs to it: a prompt and what is filled into it, an agent and
 * its file. One over the other where the window is narrow.
 */
export const Pair = ({
  label,
  className,
  children,
}: {
  /** Its name, where it is a part of its section. */
  label?: string | undefined;
  className?: string;
  children: ReactNode;
}) => {
  const classes = className ? `settings-pair ${className}` : 'settings-pair';
  return label === undefined ? (
    <div className={classes}>{children}</div>
  ) : (
    <section className={classes} aria-label={label}>
      {children}
    </section>
  );
};

/** A group of rows: its name over it, what holds for all of it under it. */
export function Group({
  title,
  beside,
  note,
  role,
  className,
  children,
}: {
  title?: string;
  /** On the title's line, after it: its "?". */
  beside?: ReactNode;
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
  beside,
  about,
  under,
  region = false,
  className,
  children,
}: {
  name: ReactNode;
  /** The name's id, for its control. */
  id?: string;
  /** After the name: its "?". */
  beside?: ReactNode;
  about?: ReactNode;
  /** Under the name's words: what is wrong, what a save did. */
  under?: ReactNode;
  /** A region of its own, by its name; a group of controls otherwise. */
  region?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const own = useId();
  const nameId = id ?? own;
  return (
    <div
      className={`group-row${className ? ` ${className}` : ''}`}
      role={region ? 'region' : 'group'}
      aria-labelledby={nameId}
    >
      <div className="group-words">
        <div className="group-name">
          <span id={nameId}>{name}</span>
          {beside}
        </div>
        {about && <div className="group-about">{about}</div>}
        {under}
      </div>
      {children && <div className="group-end">{children}</div>}
    </div>
  );
}

/** A segmented control: one of a few, each a word. */
export function Choice<T extends string | boolean>({
  label,
  choices,
  value,
  disabled = false,
  onPick,
}: {
  label: string;
  choices: readonly { value: T; label: string }[];
  value: T | undefined;
  disabled?: boolean;
  onPick: (value: T) => void;
}) {
  return (
    <span className="scopes box" role="group" aria-label={label}>
      {choices.map((choice) => (
        <button
          key={choice.label}
          type="button"
          className={value === choice.value ? 'scope active' : 'scope'}
          data-words={choice.label}
          aria-pressed={value === choice.value}
          disabled={disabled}
          onClick={() => onPick(choice.value)}
        >
          {choice.label}
        </button>
      ))}
    </span>
  );
}

/** On or off, by its row's name. */
export function Switch({
  labelledBy,
  on,
  disabled = false,
  onTurn,
}: {
  /** The id of the row's name. */
  labelledBy: string;
  on: boolean;
  disabled?: boolean;
  onTurn: (on: boolean) => void;
}) {
  return (
    <input
      type="checkbox"
      role="switch"
      aria-labelledby={labelledBy}
      checked={on}
      disabled={disabled}
      onChange={(event) => onTurn(event.target.checked)}
    />
  );
}

/** What is wrong, over a section's groups or in one of them: the sign and its words. */
export function SettingsAlert({
  error = false,
  role = 'alert',
  className,
  children,
}: {
  /** Something could not be read or done; a warning otherwise. */
  error?: boolean;
  /** A note is said where it stands, and not at once. */
  role?: 'alert' | 'note';
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={['settings-alert', error && 'error', className].filter(Boolean).join(' ')}
      role={role}
    >
      {error ? <FailedIcon /> : <WarningIcon />}
      <span>{children}</span>
    </div>
  );
}

/** Words that say something is wrong in a line of a row or a note, after their sign. */
export const Warned = ({ children }: { children: ReactNode }) => (
  <span className="settings-sign">
    <WarningIcon />
    <span>{children}</span>
  </span>
);

/** Names, commands or hosts as they are written, one after another. */
export const Codes = ({ of }: { of: readonly string[] }) => (
  <span className="settings-codes">
    {of.map((code) => (
      <code key={code}>{code}</code>
    ))}
  </span>
);

/** What a save said, where it was pressed; `children`: what to do about it. */
export function SaveSaid({
  text,
  error = false,
  children,
}: {
  text: string;
  error?: boolean | undefined;
  children?: ReactNode;
}) {
  return (
    <p className={`settings-notice${error ? ' error' : ''}`} role="status">
      {error ? <FailedIcon /> : <DoneIcon />}
      <span>
        {text}
        {children}
      </span>
    </p>
  );
}
