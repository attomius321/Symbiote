// Deleting a folder that programs wrote in: a review's layer (the kernel keeps an unreadable folder in
// it), a copy that To Check ran a change in.
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { clearFolder } from '../src/clear-folder.js';

describe('clearFolder', () => {
  it('deletes what was made unreadable, among much else', async () => {
    const folder = tempDir();
    for (let i = 0; i < 300; i++) {
      for (let j = 0; j < 10; j++) mkdirSync(join(folder, `${i}/${j}`), { recursive: true });
      if (i % 50 > 0) continue;
      mkdirSync(join(folder, `${i}/locked/inner`), { recursive: true });
      writeFileSync(join(folder, `${i}/locked/inner/file.txt`), 'kept from everybody\n');
      chmodSync(join(folder, `${i}/locked/inner`), 0);
      chmodSync(join(folder, `${i}/locked`), 0);
    }
    await clearFolder(folder);
    expect(existsSync(folder)).toBe(false);
  });

  it('leaves what a link leads to as it is', async () => {
    const [folder, beside] = [tempDir(), tempDir()];
    writeFileSync(join(beside, 'file.txt'), 'the person’s\n');
    chmodSync(beside, 0o755);
    symlinkSync(beside, join(folder, 'link'));
    symlinkSync(folder, join(beside, 'to-it'));
    await clearFolder(join(beside, 'to-it'));
    expect(existsSync(join(folder, 'link/file.txt'))).toBe(true);
    await clearFolder(folder);
    expect(existsSync(folder)).toBe(false);
    expect(readFileSync(join(beside, 'file.txt'), 'utf8')).toBe('the person’s\n');
    expect(statSync(beside).mode & 0o777).toBe(0o755);
  });

  it('is content where there is none', async () => {
    await clearFolder(join(tempDir(), 'none'));
  });
});
