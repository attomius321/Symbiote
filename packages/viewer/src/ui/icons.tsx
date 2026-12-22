import { useId, type ReactNode } from 'react';
import { useHive } from '../shell/hive.js';
import { iconCells } from './hive-art.js';
import mark from './mark.png';
import markLarge from './mark-96.png';
import markHive from './mark-hive.png';
import markHiveLarge from './mark-hive-96.png';
import { tip } from './tip.js';

/**
 * Symbiote's icons (V119, decision 1257; V29's before): its own line drawings on a 20-unit grid, one
 * 1.5 weight, round ends, in the text's colour; filled only where a shape carries a state (the signs,
 * below). Not SF Symbols: Apple's licence keeps those for apps on its systems. Inline SVG, so no
 * icon library is bundled; each is decorative (`aria-hidden`), named by the control that holds it.
 */
function Icon({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

// ---- The pages ----

/** The Overview: a tray, what came in for the person. */
export const OverviewIcon = () => (
  <Icon>
    <path d="M2.7 11.1 5 5.4A2.2 2.2 0 0 1 7.1 4h5.8A2.2 2.2 0 0 1 15 5.4l2.3 5.7v2.7a2.2 2.2 0 0 1-2.2 2.2H4.9a2.2 2.2 0 0 1-2.2-2.2z" />
    <path d="M2.9 11.1h3.7c.4 1.7 1.7 2.7 3.4 2.7s3-1 3.4-2.7h3.7" />
  </Icon>
);

/** Live: something sends. */
export const OrbitIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="1.8" fill="currentColor" stroke="none" />
    <path d="M6.9 13.1a4.4 4.4 0 0 1 0-6.2M13.1 6.9a4.4 4.4 0 0 1 0 6.2M4.4 15.6a7.9 7.9 0 0 1 0-11.2M15.6 4.4a7.9 7.9 0 0 1 0 11.2" />
  </Icon>
);

/** Nucleus, and Alpha Ceph in Hive mode (V119, decision 1266): a nucleus and its orbits. */
export const NucleusIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="1.7" fill="currentColor" stroke="none" />
    <ellipse cx="10" cy="10" rx="7.9" ry="3.3" transform="rotate(38 10 10)" />
    <ellipse cx="10" cy="10" rx="7.9" ry="3.3" transform="rotate(-38 10 10)" />
  </Icon>
);

/** Git: a branch that comes back. */
export const GitIcon = () => (
  <Icon>
    <circle cx="6" cy="4.7" r="1.9" />
    <circle cx="6" cy="15.3" r="1.9" />
    <circle cx="14.3" cy="6.7" r="1.9" />
    <path d="M6 6.6v6.8M14.3 8.6c0 2.7-2.4 3.1-4.7 3.5-2 .3-3.6.6-3.6 1.6" />
  </Icon>
);

/** Skills: a book. */
export const SkillsIcon = () => (
  <Icon>
    <path d="M4.4 15.2V5.3a2.4 2.4 0 0 1 2.4-2.4h7.7a1 1 0 0 1 1 1v10H5.9a1.6 1.6 0 0 0 0 3.2h9.6" />
    <path d="M8 6.2h4.4" />
  </Icon>
);

/** The Monitor: its map of files. */
export const MonitorIcon = () => (
  <Icon>
    <rect x="2.6" y="3.4" width="14.8" height="13.2" rx="2.8" />
    <path d="M10.6 3.4v13.2M10.6 10.4h6.8" />
  </Icon>
);

/** Issues: an issue as both forges draw one. */
export const IssuesIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.2" />
    <circle cx="10" cy="10" r="2.1" fill="currentColor" stroke="none" />
  </Icon>
);

/** History, and how long something took: a clock. */
export const HistoryIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.2" />
    <path d="M10 5.9V10l2.7 1.8" />
  </Icon>
);

/** Settings: eight soft teeth. */
export const SettingsIcon = () => (
  <Icon>
    <path d="M8.39 4.17L8.69 2.36Q10.00 1.90 11.31 2.36L11.61 4.17L12.98 4.74L14.47 3.67Q15.73 4.27 16.33 5.53L15.26 7.02L15.83 8.39L17.64 8.69Q18.10 10.00 17.64 11.31L15.83 11.61L15.26 12.98L16.33 14.47Q15.73 15.73 14.47 16.33L12.98 15.26L11.61 15.83L11.31 17.64Q10.00 18.10 8.69 17.64L8.39 15.83L7.02 15.26L5.53 16.33Q4.27 15.73 3.67 14.47L4.74 12.98L4.17 11.61L2.36 11.31Q1.90 10.00 2.36 8.69L4.17 8.39L4.74 7.02L3.67 5.53Q4.27 4.27 5.53 3.67L7.02 4.74Z" />
    <circle cx="10" cy="10" r="2.5" />
  </Icon>
);

// ---- The window and its panes ----

/** The sidebar: hides or shows it. */
export const SidenavIcon = () => (
  <Icon>
    <rect x="2.4" y="4" width="15.2" height="12" rx="3" />
    <path d="M7.6 4v12" />
    <path d="M4.4 7h1.3M4.4 9.2h1.3M4.4 11.4h1.3" strokeWidth="1.1" />
  </Icon>
);

/** The inspector, at the right: hides or shows it. */
export const ChangesIcon = () => (
  <Icon>
    <rect x="2.4" y="4" width="15.2" height="12" rx="3" />
    <path d="M12.4 4v12" />
    <path d="M14.3 7h1.3M14.3 9.2h1.3M14.3 11.4h1.3" strokeWidth="1.1" />
  </Icon>
);

/** Split (V89): the agent and a shell side by side. */
export const SplitIcon = () => (
  <Icon>
    <rect x="2.4" y="4" width="15.2" height="12" rx="3" />
    <path d="M10 4v12" />
  </Icon>
);

/** Over the main area (V64). */
export const ExpandIcon = () => (
  <Icon>
    <path d="M11.8 3.8h4.4v4.4M8.2 16.2H3.8v-4.4M16 4l-4.8 4.8M4 16l4.8-4.8" />
  </Icon>
);

/** Back from over the main area (V64). */
export const CollapseIcon = () => (
  <Icon>
    <path d="M16.2 8.6h-4.8V3.8M3.8 11.4h4.8v4.8M11.6 8.4l4.6-4.6M8.4 11.6l-4.6 4.6" />
  </Icon>
);

/** The ⋯ menu: a page’s commands without a button of their own. */
export const MoreIcon = () => (
  <Icon>
    <circle cx="4.6" cy="10" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="10" cy="10" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="15.4" cy="10" r="1.5" fill="currentColor" stroke="none" />
  </Icon>
);

/** Back. */
export const BackIcon = () => (
  <Icon>
    <path d="M12.3 4 6.4 10l5.9 6" />
  </Icon>
);

/** Into: the arrow to a merge’s target (V69). */
export const ForwardIcon = () => (
  <Icon>
    <path d="M3.8 10h12.4M11.2 5l5 5-5 5" />
  </Icon>
);

/** Onward: Start Workspace’s (V93). */
export const ArrowRightIcon = () => (
  <Icon>
    <path d="M3.8 10h12.4M11.2 5l5 5-5 5" />
  </Icon>
);

/** The one before. */
export const ArrowUpIcon = () => (
  <Icon>
    <path d="m4.4 12.6 5.6-5.4 5.6 5.4" />
  </Icon>
);

/** The one after. */
export const ArrowDownIcon = () => (
  <Icon>
    <path d="m4.4 7.4 5.6 5.4 5.6-5.4" />
  </Icon>
);

/** Close, remove, clear. */
export const CloseIcon = () => (
  <Icon>
    <path d="m5 5 10 10M15 5 5 15" />
  </Icon>
);

/** Add. */
export const PlusIcon = () => (
  <Icon>
    <path d="M10 3.6v12.8M3.6 10h12.8" />
  </Icon>
);

/** Less: Live’s zoom (V112c). */
export const MinusIcon = () => (
  <Icon>
    <path d="M3.6 10h12.8" />
  </Icon>
);

/** Fit the canvas (V112c). */
export const FitIcon = () => (
  <Icon>
    <path d="M3.6 7.4V5.6a2 2 0 0 1 2-2h1.8M12.6 3.6h1.8a2 2 0 0 1 2 2v1.8M16.4 12.6v1.8a2 2 0 0 1-2 2h-1.8M7.4 16.4H5.6a2 2 0 0 1-2-2v-1.8" />
  </Icon>
);

/** Find. */
export const SearchIcon = () => (
  <Icon>
    <circle cx="8.6" cy="8.6" r="5.3" />
    <path d="m12.6 12.6 4 4" />
  </Icon>
);

/** A filter at a list’s foot. */
export const FilterIcon = () => (
  <Icon>
    <path d="M3.4 6h13.2M5.8 10h8.4M8.2 14h3.6" />
  </Icon>
);

/** Picked, in a list or a menu. */
export const CheckIcon = () => (
  <Icon>
    <path d="m4.4 10.6 3.8 4 7.4-9" />
  </Icon>
);

/** Read again (V115). */
export const RefreshIcon = () => (
  <Icon>
    <path d="M16.3 10a6.3 6.3 0 1 1-1.9-4.5l1.9 1.8" />
    <path d="M16.5 3.6v3.9h-3.9" />
  </Icon>
);

/** Open elsewhere. */
export const ExternalIcon = () => (
  <Icon>
    <path d="M8.4 5H6.2A2.2 2.2 0 0 0 4 7.2v6.6A2.2 2.2 0 0 0 6.2 16h6.6a2.2 2.2 0 0 0 2.2-2.2v-2.2M11.4 3.8h4.8v4.8M16 4l-6.4 6.4" />
  </Icon>
);

/** Help (V37). */
export const HelpIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.2" />
    <path d="M7.9 8.1a2.1 2.1 0 1 1 3.3 1.8c-.8.5-1.2.9-1.2 1.7" />
    <circle cx="10" cy="13.7" r="0.95" fill="currentColor" stroke="none" />
  </Icon>
);

/** As it reads, not as it is written (V119): a skill's preview. */
export const EyeIcon = () => (
  <Icon>
    <path d="M2.2 10S5 4.9 10 4.9 17.8 10 17.8 10 15 15.1 10 15.1 2.2 10 2.2 10z" />
    <circle cx="10" cy="10" r="2.4" />
  </Icon>
);

/** Not on the canvas (V107). */
export const EyeOffIcon = () => (
  <Icon>
    <path d="M8.1 5.1a7.6 7.6 0 0 1 1.9-.2c5 0 7.8 5.1 7.8 5.1a13 13 0 0 1-2 2.6M12.9 14.5a7.6 7.6 0 0 1-2.9.6c-5 0-7.8-5.1-7.8-5.1a13.4 13.4 0 0 1 3.2-3.6M8.3 8.3a2.4 2.4 0 0 0 3.4 3.4M3.6 3.6l12.8 12.8" />
  </Icon>
);

// ---- Work ----

/** A terminal (V61): where one answers a workspace’s agent. */
export const TerminalIcon = () => (
  <Icon>
    <rect x="2.4" y="3.6" width="15.2" height="12.8" rx="3" />
    <path d="m5.6 7.4 2.5 2.1-2.5 2.1M9.7 12h3.4" />
  </Icon>
);

/** The Thread: what was said. */
export const ThreadIcon = () => (
  <Icon>
    <path d="M10 3.4c4.3 0 7.5 2.6 7.5 6.1s-3.2 6.1-7.5 6.1c-.8 0-1.6-.1-2.3-.3-1 .8-2.4 1.4-3.9 1.4.7-.8 1.1-1.7 1.2-2.6-1.6-1.1-2.5-2.7-2.5-4.6 0-3.5 3.2-6.1 7.5-6.1z" />
  </Icon>
);

/** The Activity: what was done. */
export const ActivityIcon = () => (
  <Icon>
    <path d="M2.6 10h3l2.2-5.6 4.4 11.2L14.4 10h3" />
  </Icon>
);

/** Send a reply. */
export const SendIcon = () => (
  <Icon>
    <path d="M10 16V4.4M5 9.2 10 4.2l5 5" />
  </Icon>
);

/** Files for a brief: a clip. */
export const AttachIcon = () => (
  <Icon>
    <path d="m15.6 9.3-5.8 5.8a3.6 3.6 0 0 1-5.1-5.1l6.3-6.3a2.4 2.4 0 0 1 3.4 3.4l-6.2 6.2a1.2 1.2 0 0 1-1.7-1.7l5.3-5.3" />
  </Icon>
);

/** An image dropped on the agent’s terminal (V36). */
export const ImageIcon = () => (
  <Icon>
    <rect x="2.6" y="3.8" width="14.8" height="12.4" rx="2.6" />
    <circle cx="7.2" cy="8" r="1.4" />
    <path d="m17.2 12.6-2.7-2.7a1.4 1.4 0 0 0-2 0L6.2 16.2" />
  </Icon>
);

/** A file. */
export const FileIcon = () => (
  <Icon>
    <path d="M5 3h6.3L15 6.7V15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
    <path d="M11 3.2V7h3.8" />
  </Icon>
);

/** A text: a document of a brief, a skill’s SKILL.md. */
export const DocumentsIcon = () => (
  <Icon>
    <path d="M5 3h6.3L15 6.7V15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
    <path d="M11 3.2V7h3.8M7.8 10.2h4.4M7.8 13h4.4" />
  </Icon>
);

/** A stash: changes put away (V119). */
export const StashIcon = () => (
  <Icon>
    <path d="M3 5.6A1.4 1.4 0 0 1 4.4 4.2h11.2A1.4 1.4 0 0 1 17 5.6v1.6a.6.6 0 0 1-.6.6H3.6a.6.6 0 0 1-.6-.6z" />
    <path d="M4.2 7.8v5.8a2 2 0 0 0 2 2h7.6a2 2 0 0 0 2-2V7.8M8.2 11h3.6" />
  </Icon>
);

/** A folder. */
export const FolderIcon = () => (
  <Icon>
    <path d="M2.6 6.2A2.2 2.2 0 0 1 4.8 4h2.6l1.8 1.9h6a2.2 2.2 0 0 1 2.2 2.2v5.7a2.2 2.2 0 0 1-2.2 2.2H4.8a2.2 2.2 0 0 1-2.2-2.2z" />
    <path d="M2.8 8.6h14.4" />
  </Icon>
);

/** A branch. */
export const BranchIcon = () => (
  <Icon>
    <circle cx="6" cy="4.7" r="1.9" />
    <circle cx="6" cy="15.3" r="1.9" />
    <circle cx="14.3" cy="6.7" r="1.9" />
    <path d="M6 6.6v6.8M14.3 8.6c0 2.7-2.4 3.1-4.7 3.5-2 .3-3.6.6-3.6 1.6" />
  </Icon>
);

/** A commit (V73). */
export const CommitIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="3.1" />
    <path d="M2.6 10h4.3M13.1 10h4.3" />
  </Icon>
);

/** A merge. */
export const MergeIcon = () => (
  <Icon>
    <circle cx="5.6" cy="4.7" r="1.9" />
    <circle cx="5.6" cy="15.3" r="1.9" />
    <circle cx="14.6" cy="11.2" r="1.9" />
    <path d="M5.6 6.6v6.8M5.6 6.8c.4 3 3 4.4 7.1 4.4" />
  </Icon>
);

/** A pull or merge request, and its forge. */
export const PullRequestIcon = () => (
  <Icon>
    <circle cx="5.6" cy="4.7" r="1.9" />
    <circle cx="5.6" cy="15.3" r="1.9" />
    <circle cx="14.4" cy="15.3" r="1.9" />
    <path d="M5.6 6.6v6.8M14.4 13.4V8.2a2.6 2.6 0 0 0-2.6-2.6H9.6M11.4 3.6l-2 2 2 2" />
  </Icon>
);

/** Push. */
export const PushIcon = () => (
  <Icon>
    <path d="M10 13V3.4M6.2 7.2 10 3.4l3.8 3.8M4 16.4h12" />
  </Icon>
);

/** Pull, or save a file from here. */
export const DownloadIcon = () => (
  <Icon>
    <path d="M10 3v9.4M6.2 8.8 10 12.6l3.8-3.8M4 16.4h12" />
  </Icon>
);

/** Fetch: ask the remote. */
export const FetchIcon = () => (
  <Icon>
    <path d="M3.8 9.2a6.4 6.4 0 0 1 11.3-3.1M16.2 10.8a6.4 6.4 0 0 1-11.3 3.1" />
    <path d="M15.4 2.9v3.4H12M4.6 17.1v-3.4H8" />
  </Icon>
);

/** A comment on a file (V60). */
export const CommentIcon = () => (
  <Icon>
    <path d="M4.8 3.6h10.4a2.2 2.2 0 0 1 2.2 2.2v6a2.2 2.2 0 0 1-2.2 2.2H9.4l-3.6 2.9V14h-1a2.2 2.2 0 0 1-2.2-2.2v-6a2.2 2.2 0 0 1 2.2-2.2z" />
  </Icon>
);

/** Write, or files not committed (V79). */
export const PencilIcon = () => (
  <Icon>
    <path d="m4 16 .8-3.4 8-8a1.8 1.8 0 0 1 2.6 2.6l-8 8z" />
    <path d="m11.6 5.8 2.6 2.6" />
  </Icon>
);

/** Delete a worktree, a branch, a skill (V55). */
export const TrashIcon = () => (
  <Icon>
    <path d="M3.8 5.6h12.4M8 5.4V4.2A1.2 1.2 0 0 1 9.2 3h1.6A1.2 1.2 0 0 1 12 4.2v1.2M5.2 5.8l.7 9.4A2 2 0 0 0 7.9 17h4.2a2 2 0 0 0 2-1.8l.7-9.4" />
  </Icon>
);

/** Copy. */
export const CopyIcon = () => (
  <Icon>
    <rect x="7" y="7" width="10" height="10" rx="2.4" />
    <path d="M13 7V5.4A2.4 2.4 0 0 0 10.6 3H5.4A2.4 2.4 0 0 0 3 5.4v5.2A2.4 2.4 0 0 0 5.4 13H7" />
  </Icon>
);

/** Save a skill (V64). */
export const SaveIcon = () => (
  <Icon>
    <path d="M5 3h8.2L17 6.8V15a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
    <path d="M6.6 16.8V12h6.8v4.8M7 3.2v3.4h5" />
  </Icon>
);

/** Back to what it was (V62). */
export const ResetIcon = () => (
  <Icon>
    <path d="M3.7 10a6.3 6.3 0 1 0 1.9-4.5L3.7 7.3" />
    <path d="M3.5 3.6v3.9h3.9" />
  </Icon>
);

/** Open in VS Code (V93). */
export const EditorIcon = () => (
  <Icon>
    <path d="M7 5.6 2.8 10 7 14.4M13 5.6l4.2 4.4-4.2 4.4" />
  </Icon>
);

/** Code: an activity’s implementation (V73). */
export const CodeIcon = () => (
  <Icon>
    <path d="M7 5.6 2.8 10 7 14.4M13 5.6l4.2 4.4-4.2 4.4" />
  </Icon>
);

/** Tests (V73). */
export const FlaskIcon = () => (
  <Icon>
    <path d="M7.8 3h4.4M8.6 3v4.6l-4 6.8A1.8 1.8 0 0 0 6.2 17h7.6a1.8 1.8 0 0 0 1.6-2.6l-4-6.8V3" />
    <path d="M6.2 12.4h7.6" />
  </Icon>
);

/** Debugging (V73). */
export const BugIcon = () => (
  <Icon>
    <rect x="6.5" y="6.8" width="7" height="9.6" rx="3.5" />
    <path d="M7.7 7a2.3 2.3 0 0 1 4.6 0M10 10v6.2M6.5 11.6H3.4M16.6 11.6h-3.1M7 14.6l-2.6 1.6M13 14.6l2.6 1.6M7 9 4.4 7.2M13 9l2.6-1.8" />
  </Icon>
);

/** Other tools an agent used (V73). */
export const WrenchIcon = () => (
  <Icon>
    <path d="M12.9 3.3a4.3 4.3 0 0 0-5 5.7l-4.6 4.6a2.2 2.2 0 0 0 3.1 3.1L11 12.1a4.3 4.3 0 0 0 5.7-5l-2.6 2.5-2.5-.6-.7-2.6z" />
  </Icon>
);

/** The web (NU2). */
export const GlobeIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.2" />
    <ellipse cx="10" cy="10" rx="3.1" ry="7.2" />
    <path d="M2.8 10h14.4" />
  </Icon>
);

/** Symbiote’s tools, as an agent calls them (NU2). */
export const PlugIcon = () => (
  <Icon>
    <path d="M7.2 2.8v4M12.8 2.8v4M4.8 6.8h10.4v2.4a5.2 5.2 0 0 1-10.4 0zM10 14.4v2.8" />
  </Icon>
);

/** A Confirm the person was asked (NU2). */
export const ShieldIcon = () => (
  <Icon>
    <path d="M10 2.8 15.8 5v4.6c0 3.7-2.4 6.2-5.8 7.6-3.4-1.4-5.8-3.9-5.8-7.6V5z" />
    <path d="m7.4 9.9 1.9 1.9 3.4-3.9" />
  </Icon>
);

/** Checks: what must pass (V64). */
export const ChecksIcon = () => (
  <Icon>
    <path d="m3 5.2 1.4 1.4L7 3.8M3 12.8l1.4 1.4L7 11.4M10.4 5.4H17M10.4 13H17" />
  </Icon>
);

/** A group’s Check on Live. */
export const ListChecksIcon = () => (
  <Icon>
    <path d="m3 5.2 1.4 1.4L7 3.8M3 12.8l1.4 1.4L7 11.4M10.4 5.4H17M10.4 13H17" />
  </Icon>
);

/** Work to look at (V48). */
export const ReviewIcon = () => (
  <Icon>
    <path d="M2.2 10S5 4.9 10 4.9 17.8 10 17.8 10 15 15.1 10 15.1 2.2 10 2.2 10z" />
    <circle cx="10" cy="10" r="2.4" />
  </Icon>
);

/** Approved. */
export const ApprovedIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.2" />
    <path d="m6.9 10.3 2.2 2.2 4-4.9" />
  </Icon>
);

/** Answered with a report, no commits (V91). */
export const AnsweredIcon = () => (
  <Icon>
    <path d="M10 3.4c4.3 0 7.5 2.6 7.5 6.1s-3.2 6.1-7.5 6.1c-.8 0-1.6-.1-2.3-.3-1 .8-2.4 1.4-3.9 1.4.7-.8 1.1-1.7 1.2-2.6-1.6-1.1-2.5-2.7-2.5-4.6 0-3.5 3.2-6.1 7.5-6.1z" />
    <path d="m7.3 9.5 1.9 1.9 3.5-3.9" />
  </Icon>
);

/** What an agent asked (V73). */
export const QuestionIcon = () => (
  <Icon>
    <path d="M10 3.4c4.3 0 7.5 2.6 7.5 6.1s-3.2 6.1-7.5 6.1c-.8 0-1.6-.1-2.3-.3-1 .8-2.4 1.4-3.9 1.4.7-.8 1.1-1.7 1.2-2.6-1.6-1.1-2.5-2.7-2.5-4.6 0-3.5 3.2-6.1 7.5-6.1z" />
    <path d="M8.4 7.8A1.7 1.7 0 1 1 11 9.3c-.6.4-1 .7-1 1.3" />
    <circle cx="10" cy="12.6" r="0.8" fill="currentColor" stroke="none" />
  </Icon>
);

/** A notice. */
export const BellIcon = () => (
  <Icon>
    <path d="M10 3.2a4.5 4.5 0 0 0-4.5 4.5c0 3.6-1.5 4.7-1.5 5.7h12c0-1-1.5-2.1-1.5-5.7A4.5 4.5 0 0 0 10 3.2zM8.4 15.7a1.7 1.7 0 0 0 3.2 0" />
  </Icon>
);

/** A time taken (V91). */
export const ClockIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.2" />
    <path d="M10 5.9V10l2.7 1.8" />
  </Icon>
);

/** What was spent (V91). */
export const CoinsIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.2" />
    <path d="M12.1 7.7c-.3-.8-1.1-1.2-2.1-1.2-1.2 0-2.1.6-2.1 1.6 0 2.4 4.3 1.1 4.3 3.6 0 1.1-1 1.8-2.2 1.8-1.1 0-2-.5-2.3-1.3M10 5.2v9.6" />
  </Icon>
);

/** A plan’s usage, Hive’s limits. */
export const GaugeIcon = () => (
  <Icon>
    <path d="M4.6 15a7.2 7.2 0 1 1 10.8 0" />
    <path d="m10 10.4 3-3.4" />
    <circle cx="10" cy="10.8" r="1.3" fill="currentColor" stroke="none" />
  </Icon>
);

/** Start. */
export const PlayIcon = () => (
  <Icon>
    <path d="M6.2 4.3v11.4a.8.8 0 0 0 1.2.7l9-5.7a.8.8 0 0 0 0-1.4l-9-5.7a.8.8 0 0 0-1.2.7z" />
  </Icon>
);

/** Stop. */
export const StopIcon = () => (
  <Icon>
    <rect x="5" y="5" width="10" height="10" rx="2" fill="currentColor" stroke="none" />
  </Icon>
);

/** Turning Hive off (V91). */
export const PowerIcon = () => (
  <Icon>
    <path d="M10 3v6.4M14.3 5.4a6.6 6.6 0 1 1-8.6 0" />
  </Icon>
);

/** An issue the classifier refused (HV9c). */
export const RefusedIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.2" />
    <path d="m5 5 10 10" />
  </Icon>
);

/** A person (V117c). */
export const PersonIcon = () => (
  <Icon>
    <circle cx="10" cy="7" r="3.2" />
    <path d="M3.9 16.4c.7-3 3.1-4.6 6.1-4.6s5.4 1.6 6.1 4.6" />
  </Icon>
);

/** A label. */
export const TagIcon = () => (
  <Icon>
    <path d="M3.4 4.9v4.4c0 .5.2 1 .6 1.4l5.9 5.9a1.9 1.9 0 0 0 2.7 0l4-4a1.9 1.9 0 0 0 0-2.7L10.7 4a2 2 0 0 0-1.4-.6H4.9a1.5 1.5 0 0 0-1.5 1.5z" />
    <circle cx="7" cy="7" r="1.2" fill="currentColor" stroke="none" />
  </Icon>
);

/** A queue. */
export const ListOrderedIcon = () => (
  <Icon>
    <path d="M3.6 5.4h12.8M3.6 10h12.8M3.6 14.6h7.6" />
  </Icon>
);

/** The classifier: weighs. */
export const ScaleIcon = () => (
  <Icon>
    <path d="M10 3.4v13.2M6.6 16.6h6.8M4.2 6h11.6M4.2 6l-2 5.2a2.2 2.2 0 0 0 4 0zM15.8 6l-2 5.2a2.2 2.2 0 0 0 4 0z" />
  </Icon>
);

/** A review’s graph. */
export const GraphIcon = () => (
  <Icon>
    <rect x="2.6" y="7.6" width="5" height="4.8" rx="1.4" />
    <rect x="12.4" y="3.4" width="5" height="4.8" rx="1.4" />
    <rect x="12.4" y="11.8" width="5" height="4.8" rx="1.4" />
    <path d="M7.6 10c2.6 0 2.2-4.2 4.8-4.2M7.6 10c2.6 0 2.2 4.2 4.8 4.2" />
  </Icon>
);

// ---- New Workspace and Settings ----

/** A Feature: something added. */
export const SparkIcon = () => (
  <Icon>
    <rect x="3.2" y="3.2" width="13.6" height="13.6" rx="3.6" />
    <path d="M10 6.8v6.4M6.8 10h6.4" />
  </Icon>
);

/** A Fix. */
export const FixIcon = () => (
  <Icon>
    <path d="M12.9 3.3a4.3 4.3 0 0 0-5 5.7l-4.6 4.6a2.2 2.2 0 0 0 3.1 3.1L11 12.1a4.3 4.3 0 0 0 5.7-5l-2.6 2.5-2.5-.6-.7-2.6z" />
  </Icon>
);

/** A Refactor. */
export const RefactorIcon = () => (
  <Icon>
    <path d="M7 5.6 2.8 10 7 14.4M13 5.6l4.2 4.4-4.2 4.4" />
  </Icon>
);

/** A Chore. */
export const ChoreIcon = () => (
  <Icon>
    <path d="m3 5.2 1.4 1.4L7 3.8M3 12.8l1.4 1.4L7 11.4M10.4 5.4H17M10.4 13H17" />
  </Icon>
);

/** A Spike. */
export const SpikeIcon = () => (
  <Icon>
    <path d="M11.4 2.8 4.8 11h4.4l-.8 6.2L15.2 9h-4.4z" />
  </Icon>
);

/** The agent. */
export const AgentIcon = () => (
  <Icon>
    <rect x="4" y="6.6" width="12" height="9" rx="2.8" />
    <path d="M10 6.6V3.8M2.2 10v2.4M17.8 10v2.4" />
    <circle cx="7.8" cy="11" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="12.2" cy="11" r="1.1" fill="currentColor" stroke="none" />
  </Icon>
);

/** The model. */
export const ModelIcon = () => (
  <Icon>
    <rect x="5" y="5" width="10" height="10" rx="2.4" />
    <rect x="8" y="8" width="4" height="4" rx="1" />
    <path d="M8 2.8V5M12 2.8V5M8 15v2.2M12 15v2.2M2.8 8H5M2.8 12H5M15 8h2.2M15 12h2.2" />
  </Icon>
);

/** The effort. */
export const EffortIcon = () => (
  <Icon>
    <path d="M11.4 2.8 4.8 11h4.4l-.8 6.2L15.2 9h-4.4z" />
  </Icon>
);

/** The permissions. */
export const PermissionIcon = () => (
  <Icon>
    <path d="M10 2.8 15.8 5v4.6c0 3.7-2.4 6.2-5.8 7.6-3.4-1.4-5.8-3.9-5.8-7.6V5z" />
    <path d="M10 2.8v14.4" />
  </Icon>
);

/** Plan first: a list to agree on. */
export const PlanIcon = () => (
  <Icon>
    <path d="M7.6 5.4h8.8M7.6 10h8.8M7.6 14.6h8.8" />
    <circle cx="4.2" cy="5.4" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="4.2" cy="10" r="1.1" fill="currentColor" stroke="none" />
    <circle cx="4.2" cy="14.6" r="1.1" fill="currentColor" stroke="none" />
  </Icon>
);

/** Plan without: no wait. */
export const PlanWithoutIcon = () => (
  <Icon>
    <circle cx="10" cy="11" r="6.2" />
    <path d="M8.2 2.6h3.6M10 11V7.8M3.4 3.4l13.2 13.2" />
  </Icon>
);

/** Branch name back to the title’s. */
export const ShuffleIcon = () => (
  <Icon>
    <path d="M3 14h1.6c1.2 0 2.2-.5 2.9-1.5l4.2-5.9A3.4 3.4 0 0 1 14.6 5H17M3 5h1.6c1 0 2 .4 2.7 1.2M17 14h-2.4c-1.1 0-2.1-.5-2.8-1.4M14.8 2.8 17 5l-2.2 2.2M14.8 11.8 17 14l-2.2 2.2" />
  </Icon>
);

/** The brief’s advice. */
export const AdviceIcon = () => (
  <Icon>
    <path d="M7.4 13.2c-.2-1-.8-1.7-1.4-2.4a5 5 0 1 1 8 0c-.6.7-1.2 1.4-1.4 2.4zM7.8 15.4h4.4M8.8 17.4h2.4" />
  </Icon>
);

/** A subscription. */
export const SubscriptionIcon = () => (
  <Icon>
    <rect x="2.6" y="4.6" width="14.8" height="10.8" rx="2.4" />
    <path d="M2.8 8.4h14.4M5.4 12.2h3" />
  </Icon>
);

/** The goal as Markdown: Markdown’s own mark. */
export const MarkdownIcon = () => (
  <Icon>
    <rect x="2.2" y="4.6" width="15.6" height="10.8" rx="2.4" />
    <path d="M5 12.4V7.8l2.2 2.4 2.2-2.4v4.6M13.6 7.8v4.4M11.8 10.6l1.8 1.8 1.8-1.8" />
  </Icon>
);

/** Scribe, who writes with the person (V64): a pen over its line. */
export const SparklesIcon = () => (
  <Icon>
    <path d="m4 13.4.8-3.2 7-7a1.7 1.7 0 0 1 2.4 2.4l-7 7z" />
    <path d="M4 16.8h12" />
  </Icon>
);

/** Where the review is. */
export const WhereIcon = () => (
  <Icon>
    <path d="M10 17.4c3.4-3.2 5.4-5.9 5.4-8.7a5.4 5.4 0 1 0-10.8 0c0 2.8 2 5.5 5.4 8.7z" />
    <circle cx="10" cy="8.6" r="2" />
  </Icon>
);

/** symbiote/AGENTS.md, what an agent reads on a review. */
export const AgentsFileIcon = () => (
  <Icon>
    <path d="M5 3h6.3L15 6.7V15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
    <path d="M11 3.2V7h3.8M7.8 10.2h4.4M7.8 13h2.4" />
  </Icon>
);

/** Appearance: half light, half dark. */
export const AppearanceIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.2" />
    <path d="M10 2.8a7.2 7.2 0 0 1 0 14.4z" fill="currentColor" />
  </Icon>
);

/** Keys. */
export const KeyboardIcon = () => (
  <Icon>
    <rect x="2.2" y="5" width="15.6" height="10" rx="2.4" />
    <path d="M5.4 8.2h.01M8.4 8.2h.01M11.6 8.2h.01M14.6 8.2h.01M7 11.8h6" />
  </Icon>
);

/** Hive mode (V82): a cell of the hive. */
export const HexagonIcon = () => (
  <Icon>
    <path d="M10 2.6 16.4 6.3v7.4L10 17.4l-6.4-3.7V6.3z" />
  </Icon>
);

/** A danger ahead (V82). */
export const DangerIcon = () => (
  <Icon>
    <path d="M8.7 3.9a1.5 1.5 0 0 1 2.6 0l5.9 10.6a1.5 1.5 0 0 1-1.3 2.2H4.1a1.5 1.5 0 0 1-1.3-2.2zM10 7.8v3.6" />
    <circle cx="10" cy="14" r="0.95" fill="currentColor" stroke="none" />
  </Icon>
);

/** What cannot be done as picked (V67). */
export const AlertIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.2" />
    <path d="M10 6.3v4.5" />
    <circle cx="10" cy="13.6" r="0.95" fill="currentColor" stroke="none" />
  </Icon>
);

// ---- The signs: a state's shape ----

/**
 * A state's sign (V119, decision 1257): filled, in the state's colour, each a shape of its own, so none
 * is told by its colour alone; its word stands beside it (`StatusLabel`), or a tooltip names it.
 */
function Sign({ name, children }: { name: string; children: ReactNode }) {
  return (
    <svg
      className={`icon sign sign-${name}`}
      viewBox="0 0 20 20"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Waits for the person: a dot, as an unread message has. */
export const WaitingIcon = () => (
  <Sign name="wait">
    <circle className="ground" cx="10" cy="10" r="4.6" />
  </Sign>
);

/** Asks the person something: a question. */
export const AskIcon = () => (
  <Sign name="ask">
    <circle className="ground" cx="10" cy="10" r="8" />
    <path className="mark" d="M7.9 8a2.2 2.2 0 1 1 3.4 1.9c-.8.5-1.3.9-1.3 1.8" strokeWidth="1.7" />
    <circle className="mark-dot" cx="10" cy="14.1" r="1.1" />
  </Sign>
);

/** Done, passed, merged: a check. */
export const DoneIcon = () => (
  <Sign name="ok">
    <circle className="ground" cx="10" cy="10" r="8" />
    <path className="mark" d="m6.4 10.4 2.6 2.6 4.8-5.8" strokeWidth="1.8" />
  </Sign>
);

/** Failed: a cross. */
export const FailedIcon = () => (
  <Sign name="error">
    <circle className="ground" cx="10" cy="10" r="8" />
    <path className="mark" d="m7.2 7.2 5.6 5.6M12.8 7.2l-5.6 5.6" strokeWidth="1.8" />
  </Sign>
);

/** Stopped, and it takes a person to go on: an octagon. */
export const StoppedIcon = () => (
  <Sign name="stopped">
    <path className="ground" d="M6.9 2.2h6.2l4.7 4.7v6.2l-4.7 4.7H6.9l-4.7-4.7V6.9z" />
    <path className="mark" d="M10 6v4.8" strokeWidth="1.9" />
    <circle className="mark-dot" cx="10" cy="13.7" r="1.15" />
  </Sign>
);

/** Warns: a triangle. */
export const WarningIcon = () => (
  <Sign name="warn">
    <path
      className="ground"
      d="M8.6 3.1a1.6 1.6 0 0 1 2.8 0l6.4 11.6a1.6 1.6 0 0 1-1.4 2.4H3.6a1.6 1.6 0 0 1-1.4-2.4z"
    />
    <path className="mark" d="M10 7.2v4.2" strokeWidth="1.8" />
    <circle className="mark-dot" cx="10" cy="14" r="1.1" />
  </Sign>
);

/** A note: something to know, nothing to do: an "i" in a ring. */
export const NoteIcon = () => (
  <Sign name="note">
    <circle className="ring" cx="10" cy="10" r="6.9" />
    <circle className="dot" cx="10" cy="6.8" r="1" />
    <path className="bars" d="M10 9.6v3.8" />
  </Sign>
);

/** Paused, not running: two bars in a ring. */
export const PausedIcon = () => (
  <Sign name="paused">
    <circle className="ring" cx="10" cy="10" r="6.9" />
    <path className="bars" d="M8.2 7.6v4.8M11.8 7.6v4.8" />
  </Sign>
);

/** Not yet, not run: a ring. */
export const IdleIcon = () => (
  <Sign name="idle">
    <circle className="ring" cx="10" cy="10" r="6.6" />
  </Sign>
);

/** Where it stands now, in a row of steps: a ring and its core. */
export const NowIcon = () => (
  <Sign name="now">
    <circle className="ring" cx="10" cy="10" r="6.6" />
    <circle className="ground" cx="10" cy="10" r="3.3" />
  </Sign>
);

/** The system's wheel: eight spokes, each fainter than the next. */
const SPOKES = Array.from({ length: 8 }, (_, i) => (
  <path
    key={i}
    d="M10 2.6v4"
    opacity={(0.22 + (i / 7) * 0.78).toFixed(2)}
    transform={`rotate(${i * 45} 10 10)`}
  />
));

/**
 * Under way: the wheel, turning a spoke at a time wherever it is drawn (`.icon.spin`, loading.css;
 * still without motion). For a count or a past event, `RunningIcon`, which stands still
 * (fix/static-loadings).
 */
export const SpinIcon = () => (
  <svg className="icon wheel spin" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    {SPOKES}
  </svg>
);

/** In progress, standing still: a count of what works, or that something started. */
export const RunningIcon = () => (
  <svg className="icon wheel" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    {SPOKES}
  </svg>
);

/** Open or folded (a folder, a group, More): down when open, right when folded. */
export const ChevronIcon = ({ open }: { open: boolean }) => (
  <Icon className={open ? 'chevron open' : 'chevron'}>
    <path d="m7.7 4 5.9 6-5.9 6" />
  </Icon>
);

/**
 * Symbiote's mark (V61): the person's S, cut round from `scripts/desktop/logo.png` by
 * `scripts/desktop/icon.mjs`, at 64 px for 32 on screen, 96 for 48 (V63). Never 16: V39's koi S did
 * not read there. On the questions, the projects window's start and an empty Symbiote; the window
 * itself has none, as a Mac app's (V119). Crimson while Hive mode is on (V82, decision 616).
 */
export function SymbioteMark({ size = 32 }: { size?: 32 | 48 | 56 }) {
  const hive = useHive();
  return (
    <img
      className="symbiote-mark"
      src={size === 32 ? (hive ? markHive : mark) : hive ? markHiveLarge : markLarge}
      alt=""
      width={size}
      height={size}
      draggable={false}
    />
  );
}

/**
 * The agents' marks (V53, decision 395): which agent works, before what it does. Filled, in their
 * vendors' colours in both themes, and named, unlike the icons above: the mark alone says it.
 * Claude's spark and OpenAI's blossom for Codex are Simple Icons' (CC0); the marks are their makers'.
 */
export const ClaudeMark = () => (
  <svg
    className="agent-mark claude"
    viewBox="0 0 24 24"
    fill="#d97757"
    role="img"
    aria-label="Claude Code"
    {...tip('Claude Code')}
  >
    <path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.682 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z" />
  </svg>
);

/** Codex's: OpenAI's blossom, in OpenAI's own colours, white on the dark theme, black on the light. */
export const CodexMark = () => (
  <svg
    className="agent-mark codex"
    viewBox="0 0 24 24"
    fill="var(--openai)"
    role="img"
    aria-label="Codex"
    {...tip('Codex')}
  >
    <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
  </svg>
);

/** A hexagon's corners, a point up, for an SVG `points`. */
const hexagon = (x: number, y: number, r: number) =>
  Array.from({ length: 6 }, (_, k) => {
    const a = ((k * 60 - 90) * Math.PI) / 180;
    return `${(x + r * Math.cos(a)).toFixed(2)},${(y + r * Math.sin(a)).toFixed(2)}`;
  }).join(' ');

/** The icon's cells, made once: the Mind's core and first ring (`iconCells`). */
const MIND_CELLS = iconCells().map((cell) => ({
  ...cell,
  plate: hexagon(cell.x, cell.y, cell.plate),
  chamber: hexagon(cell.x, cell.y, cell.chamber),
}));

/**
 * The Hive Mind of Hive's arrival (decision 666), small and still — its core and first ring,
 * gunmetal plates lit from the upper left, crimson chambers, the core white-hot. In its own colours
 * (`--art-icon-*`, `hive.css`). Alpha Ceph's in the sidebar until V119 (decision 1266), Live's now.
 */
export function HiveMindIcon() {
  const id = useId();
  return (
    <svg className="icon hive-mind-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}metal`} x1="0.2" y1="0" x2="0.8" y2="1">
          <stop className="metal-lit" />
          <stop className="metal" offset="0.5" />
          <stop className="metal-deep" offset="1" />
        </linearGradient>
        <radialGradient id={`${id}lamp`}>
          <stop className="lamp-hot" />
          <stop className="lamp" offset="0.5" />
          <stop className="glow" offset="1" />
        </radialGradient>
        <radialGradient id={`${id}core`}>
          <stop className="white" />
          <stop className="spec" offset="0.45" />
          <stop className="lamp" offset="1" />
        </radialGradient>
      </defs>
      {MIND_CELLS.map((cell) => (
        <g key={`${cell.x},${cell.y}`}>
          <polygon className="plate" points={cell.plate} fill={`url(#${id}metal)`} />
          <polygon
            className="chamber"
            points={cell.chamber}
            fill={`url(#${id}${cell.core ? 'core' : 'lamp'})`}
          />
        </g>
      ))}
    </svg>
  );
}
