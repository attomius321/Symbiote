import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import { claudeConfigFile, claudeTrust, trustIn } from '../src/claude-trust.js';

// HV7a (decisions 1097, 1098): Claude Code's trust read without writing anything of the person's:
// `projects[<folder>].hasTrustDialogAccepted` in its config file, keyed by the main checkout.

let dir: string;
beforeEach(() => {
  dir = tempDir();
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const config = (projects: Record<string, unknown>) => JSON.stringify({ numStartups: 3, projects });

describe("Claude Code's trust", () => {
  it('is its config file in the home folder, or in CLAUDE_CONFIG_DIR', () => {
    expect(claudeConfigFile({}, '/home/a')).toBe('/home/a/.claude.json');
    expect(claudeConfigFile({ CLAUDE_CONFIG_DIR: '/c' }, '/home/a')).toBe('/c/.claude.json');
    expect(claudeConfigFile({ CLAUDE_CONFIG_DIR: ' ' }, '/home/a')).toBe('/home/a/.claude.json');
  });

  it("is the folder's own entry: a parent's does not count; unknown when it cannot be read", () => {
    const text = config({
      '/home/a/repo': { hasTrustDialogAccepted: true },
      '/home/a/new': { hasTrustDialogAccepted: false },
      '/': { hasTrustDialogAccepted: true },
    });
    expect(trustIn(text, ['/home/a/repo'])).toBe('trusted');
    expect(trustIn(text, ['/home/a/new'])).toBe('untrusted');
    expect(trustIn(text, ['/home/a/other'])).toBe('untrusted');
    // The main checkout's trust is a worktree's.
    expect(trustIn(text, ['/home/a/repo', '/home/a/repo.worktrees/feature-x'])).toBe('trusted');
    expect(trustIn(text, ['/home/a/new', '/home/a/repo'])).toBe('trusted');
    expect(trustIn('{"projects":', ['/home/a/repo'])).toBe('unknown');
    expect(trustIn('{"numStartups":1}', ['/home/a/repo'])).toBe('unknown');
    expect(trustIn('[]', ['/home/a/repo'])).toBe('unknown');
  });

  it('says the folder not trusted, read again when the file changes; nothing written', async () => {
    const file = join(dir, '.claude.json');
    const repo = join(dir, 'loc');
    mkdirSync(repo);
    writeFileSync(file, config({ [join(dir, 'other')]: { hasTrustDialogAccepted: true } }));
    const before = statSync(file).mtimeMs;
    const trust = claudeTrust({ file, folders: [repo] });
    expect(await trust.untrusted()).toBe(repo);
    // The person trusts it in Claude Code.
    writeFileSync(file, config({ [repo]: { hasTrustDialogAccepted: true } }));
    expect(await trust.untrusted()).toBeNull();
    expect(readFileSync(file, 'utf8')).toBe(config({ [repo]: { hasTrustDialogAccepted: true } }));
    expect(statSync(file).mtimeMs).toBeGreaterThanOrEqual(before);
    // No file (the e2e suite's fake Claude Code), or one cut while Claude Code writes it: unknown,
    // which holds nothing.
    rmSync(file);
    expect(await trust.untrusted()).toBeNull();
    writeFileSync(file, '{"projects":{');
    expect(await trust.untrusted()).toBeNull();
  });
});
