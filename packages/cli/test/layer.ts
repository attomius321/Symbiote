// Whether this machine lets a layer be laid over a folder, as Hive's reviewer works in one. Asked of
// the machine, not of Symbiote's code: while the code answered, a fault in it would have skipped the
// tests of the layer and failed none.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clearFolder } from '../src/clear-folder.js';

/** A program in bubblewrap mounts one folder over another, both of a user's own: Linux from 5.11 on,
 * where nothing keeps it from that (Ubuntu's AppArmor does). */
export async function laysLayers(): Promise<boolean> {
  const at = mkdtempSync(join(tmpdir(), 'symbiote-test-'));
  try {
    for (const part of ['from', 'lower', 'upper', 'work', 'merged']) mkdirSync(join(at, part));
    writeFileSync(join(at, 'from/there.txt'), 'there\n');
    const lay = [
      'mount -o rbind from lower',
      'mount -t overlay overlay merged -o userxattr,index=off,lowerdir=lower,upperdir=upper,workdir=work',
      'cat merged/there.txt',
    ].join(' && ');
    const asRoot = ['--unshare-user', '--uid', '0', '--gid', '0', '--cap-add', 'ALL'];
    const sees = ['--bind', '/', '/', '--dev-bind', '/dev', '/dev', '--proc', '/proc'];
    const { stdout } = spawnSync('bwrap', [...asRoot, ...sees, '--', 'sh', '-c', lay], {
      cwd: at,
      encoding: 'utf8',
    });
    return stdout === 'there\n';
  } finally {
    await clearFolder(at);
  }
}
