// Symbiote's folder for settings on this system: the skill library's (SK1), the app's too.
import { posix, win32 } from 'node:path';

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Symbiote's folder for settings on this system: the app's too (`configDir`,
 * packages/desktop/src/state.ts).
 */
export function symbioteConfigDir(env: Env, platform: NodeJS.Platform, home: string): string {
  if (platform === 'win32') {
    return win32.join(env.APPDATA ?? win32.join(home, 'AppData', 'Roaming'), 'symbiote');
  }
  if (platform === 'darwin') return posix.join(home, 'Library', 'Application Support', 'symbiote');
  return posix.join(env.XDG_CONFIG_HOME ?? posix.join(home, '.config'), 'symbiote');
}
