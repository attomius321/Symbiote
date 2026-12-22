import { describe, expect, it } from 'vitest';
import { menuLines, type MenuAction } from '../src/ui/menu-lines.js';

// V119: the ⋯ menu's groups are parted by a line, whatever actions the state leaves out.
const act = (label: string): MenuAction => ({ label });

describe('menuLines', () => {
  it('keeps a line between two groups', () => {
    const lines = [act('New Terminal'), null, act('Clean Up…')];
    expect(menuLines(lines)).toEqual(lines);
  });

  it('has none at its ends, nor two together, where a group is empty', () => {
    const only = act('Copy the Prompt');
    expect(menuLines([null, null, only, null, null, act('Stop'), null])).toEqual([
      only,
      null,
      act('Stop'),
    ]);
    expect(menuLines([null, null])).toEqual([]);
  });
});
