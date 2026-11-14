// The agents' permission mode on Settings' Workspace agents page (V110, decision 1090), in words.
// Pure.
import type { AgentSetting, PermissionMode } from '@symbiote/core';
import { PERMISSION_LABELS } from '../workspaces/run-choices.js';

/**
 * What each mode does, beside its choice: Claude Code 2.1.325's own words for them ("default — ask
 * before every edit", "accept edits — edit freely, ask for commands", "auto — Claude decides what
 * is safe"; "auto mode approves routine actions automatically and only checks in on risky ones"),
 * kept true to what each does: Accept edits runs rm, mv, cp and sed unasked
 * (fix/default-permission-mode).
 */
const SAYS: Record<PermissionMode, string> = {
  default: 'Asks before every edit, and before commands your settings do not allow.',
  acceptEdits:
    'Edits freely and runs file commands (rm, mv, cp, sed…) unasked; asks for other commands.',
  auto: 'Claude decides what is safe: it approves routine actions and checks in on risky ones.',
};

/** The choices, in the Start page's order and by its names. */
export const PERMISSION_CHOICES: readonly { mode: PermissionMode; label: string; says: string }[] =
  (Object.keys(PERMISSION_LABELS) as PermissionMode[]).map((mode) => ({
    mode,
    label: PERMISSION_LABELS[mode],
    says: SAYS[mode],
  }));

/** What a save says: the starts from now on, unless one picks its own. */
export function permissionSaved(mode: PermissionMode): string {
  return `Saved. Workspaces started from now on run in ${PERMISSION_LABELS[mode]}, unless a start picks another mode.`;
}

/**
 * What else holds, under the choice: Hive's writers run in Auto whatever it says (decision 773); a
 * mode the file sets that Symbiote does not start agents in, which starts ignore.
 */
export function permissionNotes(setting: AgentSetting, hive: boolean): string[] {
  return [
    ...(hive ? ["Hive mode is on: its workspaces' agents run in Auto whatever this says."] : []),
    ...(setting.unlisted
      ? [
          `${setting.file} sets agent.permissionMode to ${setting.unlisted}, which Symbiote does not start agents in: starts use ${PERMISSION_LABELS[setting.permissionMode]} until you pick a mode here.`,
        ]
      : []),
  ];
}
