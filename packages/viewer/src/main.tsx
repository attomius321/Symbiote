import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// The bundled fonts (V29b; Inter since V119, decision 1258): served by Symbiote, fetched per script
// as the page uses it. On a Mac the page's text is in the system's own, and Inter is never fetched.
import '@fontsource-variable/inter';
import '@fontsource-variable/geist-mono';
import '@xyflow/react/dist/style.css';
import './styles.css';
import { App } from './diff/App.js';
import { isHive, showTabIcon } from './shell/hive.js';
import { reportPageErrors } from './ui/report.js';
import { pageKey } from './ui/page-key.js';
import { Tooltips } from './ui/Tooltip.js';
import { KeyNotice } from './ui/KeyNotice.js';

// The open token out of the address first (SC1): traded for the page key before any write waits.
void pageKey();

// The page's errors go to Symbiote's logs (LG1), from its first script on; a `?graph=` page (a
// graph file, the measure scripts) has no server to tell.
// Hive mode's S in the tab (V82): the server marked the page; the tab's icon is the page's own.
if (isHive()) showTabIcon(true);

const reportError = new URLSearchParams(window.location.search).has('graph')
  ? undefined
  : reportPageErrors();

/**
 * The page draws once its fonts' Latin faces are in (from Symbiote's own server, in milliseconds),
 * or after `FONT_WAIT_MS`: its first frame is in Inter, not the browser's default font for a
 * moment.
 */
const FONT_WAIT_MS = 1_000;
const fonts = Promise.all([
  ...(document.documentElement.dataset.platform === 'mac'
    ? []
    : [document.fonts.load("13px 'Inter Variable'")]),
  document.fonts.load("13px 'Geist Mono Variable'"),
]).catch(() => undefined);

const root = document.getElementById('root');
if (!root) throw new Error('missing #root');
const shown = root;
void Promise.race([fonts, new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS))]).then(() => {
  createRoot(
    shown,
    reportError
      ? { onUncaughtError: (error, info) => reportError(error, info.componentStack) }
      : {},
  ).render(
    <StrictMode>
      <App />
      <Tooltips />
      <KeyNotice />
    </StrictMode>,
  );
});
