import { createContext, type ReactNode } from 'react';

/**
 * What the window puts on every page's toolbar (V119, decision 1254), whatever the page: before its
 * title, in its middle, at its end. The shell gives it (`shell/Shell.tsx`); a page shown alone has
 * none.
 */
export interface ToolbarFrame {
  /** With the sidebar hidden: the window's buttons, the button that shows it. */
  lead?: ReactNode;
  /** An agent's ask through Symbiote (decision 1263): in place of the page's own activity. */
  middle?: ReactNode;
  /** The window's buttons, where the person has them at the right. */
  trail?: ReactNode;
}

export const ToolbarFrameContext = createContext<ToolbarFrame>({});
