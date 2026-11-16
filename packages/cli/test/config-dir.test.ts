import { describe, expect, it } from 'vitest';
import { symbioteConfigDir } from '../src/config-dir.js';

describe('symbioteConfigDir', () => {
  it("is the app's folder on each system", () => {
    expect(symbioteConfigDir({}, 'linux', '/home/a')).toBe('/home/a/.config/symbiote');
    expect(symbioteConfigDir({ XDG_CONFIG_HOME: '/x' }, 'linux', '/home/a')).toBe('/x/symbiote');
    expect(symbioteConfigDir({}, 'darwin', '/Users/a')).toBe(
      '/Users/a/Library/Application Support/symbiote',
    );
    expect(
      symbioteConfigDir({ APPDATA: 'C:\\Users\\a\\AppData\\Roaming' }, 'win32', 'C:\\Users\\a'),
    ).toBe('C:\\Users\\a\\AppData\\Roaming\\symbiote');
    expect(symbioteConfigDir({}, 'win32', 'C:\\Users\\a')).toBe(
      'C:\\Users\\a\\AppData\\Roaming\\symbiote',
    );
  });
});
