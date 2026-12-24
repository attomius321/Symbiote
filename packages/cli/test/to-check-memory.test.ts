import { describe, expect, it } from 'vitest';
import { turns } from '../src/to-check-memory.js';

describe('turns (V120)', () => {
  it('has a run alone once those at work have ended, and others wait for it', async () => {
    const said: string[] = [];
    const ends = new Map<string, () => void>();
    const { beside, alone } = turns();
    const run = (name: string) => () => {
      said.push(`${name} starts`);
      return new Promise<string>((end) => {
        ends.set(name, () => {
          said.push(`${name} ends`);
          end(name);
        });
      });
    };
    const settled = () => new Promise((done) => setTimeout(done, 5));
    const all = [beside(run('a')), beside(run('b')), alone(run('c')), beside(run('d'))];
    const last = alone(run('e'));
    for (const name of ['b', 'a', 'c', 'e', 'd']) {
      await settled();
      ends.get(name)?.();
    }
    await settled();
    ends.get('e')?.();
    expect(await Promise.all([...all, last])).toEqual(['a', 'b', 'c', 'd', 'e']);
    const [c, d, e] = ['c', 'd', 'e'].map((name) => said.indexOf(`${name} starts`));
    expect(said.slice(0, 4)).toEqual(['a starts', 'b starts', 'b ends', 'a ends']);
    expect(said.slice(4, 6)).toEqual(['c starts', 'c ends']);
    expect(c).toBeLessThan(Math.min(d ?? 0, e ?? 0));
    // Neither of the other two ran while the other did.
    expect(said.slice(6)).toHaveLength(4);
    expect(said[7]).toBe(said[6]?.replace('starts', 'ends'));
  });

  it('starts none beside another while memory is short', async () => {
    let isShort = true;
    const said: string[] = [];
    const { beside } = turns(() => isShort);
    const run = (name: string) => () =>
      new Promise<void>((end) => {
        said.push(`${name} starts`);
        setTimeout(() => (said.push(`${name} ends`), end()), 30);
      });
    await Promise.all([beside(run('a')), beside(run('b'))]);
    expect(said.splice(0)).toEqual(['a starts', 'a ends', 'b starts', 'b ends']);
    const all = [beside(run('a')), beside(run('b')), beside(run('c'))];
    isShort = false;
    await Promise.all(all);
    // The other two came as soon as there was room.
    expect(said.lastIndexOf('c starts')).toBeLessThan(said.indexOf('b ends'));
  });

  it('goes on after a run that fails', async () => {
    const { beside, alone } = turns();
    await expect(alone(() => Promise.reject(new Error('no')))).rejects.toThrow('no');
    await expect(beside(() => Promise.reject(new Error('nor this')))).rejects.toThrow('nor this');
    expect(await alone(() => Promise.resolve(1))).toBe(1);
    expect(await beside(() => Promise.resolve(2))).toBe(2);
  });
});
