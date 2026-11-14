// V110: the agents' permission mode on Settings' Workspace agents page, in words.
import { describe, expect, it } from 'vitest';
import {
  PERMISSION_CHOICES,
  permissionNotes,
  permissionSaved,
} from '../src/settings/permission-setting.js';
import { PERMISSION_LABELS } from '../src/workspaces/run-choices.js';

const F = 'symbiote/config.json';

describe("the permission mode's choices (V110)", () => {
  it('offers the modes a start offers, by the Start page’s names, in its order', () => {
    expect(PERMISSION_CHOICES.map((c) => [c.mode, c.label])).toEqual(
      Object.entries(PERMISSION_LABELS),
    );
  });

  it("says what each does in one short sentence, from Claude Code's own words", () => {
    expect(PERMISSION_CHOICES.map((c) => c.says)).toEqual([
      'Asks before every edit, and before commands your settings do not allow.',
      'Edits freely and runs file commands (rm, mv, cp, sed…) unasked; asks for other commands.',
      'Claude decides what is safe: it approves routine actions and checks in on risky ones.',
    ]);
    for (const { says } of PERMISSION_CHOICES) expect(says.length).toBeLessThanOrEqual(100);
  });

  it('says what a save does: the next starts, unless one picks its own', () => {
    expect(permissionSaved('auto')).toBe(
      'Saved. Workspaces started from now on run in Auto, unless a start picks another mode.',
    );
    expect(permissionSaved('default')).toContain('run in Ask,');
  });

  it("says nothing more by default; Hive's Auto while it is on; a mode the file sets that starts do not use", () => {
    expect(permissionNotes({ file: F, permissionMode: 'default' }, false)).toEqual([]);
    expect(permissionNotes({ file: F, permissionMode: 'acceptEdits' }, true)).toEqual([
      "Hive mode is on: its workspaces' agents run in Auto whatever this says.",
    ]);
    expect(
      permissionNotes({ file: F, permissionMode: 'default', unlisted: 'plan' }, false),
    ).toEqual([
      'symbiote/config.json sets agent.permissionMode to plan, which Symbiote does not start agents in: starts use Ask until you pick a mode here.',
    ]);
  });
});
