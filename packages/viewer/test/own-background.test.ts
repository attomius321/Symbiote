import { describe, expect, it } from 'vitest';
import { pictureIn } from '../src/settings/own-background.js';

const file = (name: string, type: string) => new File(['x'], name, { type });

describe('a picture among what is dropped or pasted (V119, decision 1261)', () => {
  it('is the first file that is one', () => {
    const files = [
      file('notes.md', 'text/markdown'),
      file('a.png', 'image/png'),
      file('b.jpg', 'image/jpeg'),
    ];
    expect(pictureIn(files)?.name).toBe('a.png');
  });

  it('is none where nothing is: text pasted, a folder, a file of another kind', () => {
    expect(pictureIn([])).toBeNull();
    expect(pictureIn(undefined)).toBeNull();
    expect(pictureIn([file('notes.md', 'text/markdown')])).toBeNull();
  });
});
