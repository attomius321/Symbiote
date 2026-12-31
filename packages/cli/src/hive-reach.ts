// What a review reaches besides its own folder (`hive.reviewer.reach`, decisions 1380–1386), in words:
// to the reviewer, who chooses what to run by it, and to the person, on a defect that a confined run
// did not prove. How it is done is `hive-folder.ts`'s.
import type { HiveReviewReach } from '@symbiote/core';
import type { ReviewFolder } from './hive-folder.js';

/** Told to a confined reviewer. */
const CONFINED = `Your commands, and Symbiote's runs of your tests, are confined: no network, no server of this machine and no Docker, whatever your instructions say of it. What needs one of them you can only read. Say in "ran" what that was, and show a defect there by a test that needs none of them, if one can.`;

/** Told to one that reaches what the check does: the person's own programs are there too. */
const REACHING = `Your commands, and Symbiote's runs of your tests, reach what the project's check reaches, whatever your instructions say of it: the network, the servers that run on this machine, and what its programs offer on a socket, Docker among them. So run what the change touches, with a database or a container where it needs one, instead of only reading it.

What you write in files is thrown away. What you ask of a running program is not, and the person's own work runs there too:
- Start containers, databases and servers of your own, on free ports, each named \`{name}\` or starting with that.
- Stop, change or remove nothing that you did not start.
- Remove all that you started before you answer. A test you report starts by itself what it needs, waits until that answers, and removes it, also when it fails. Symbiote runs it twice: only one that fails both times is a proof.
- Docker's daemon sees this folder as the writer has it, without what you wrote in it, and what a container writes there stays: mount no folder of this machine that a container writes in. Copy files into the container instead (a build, \`docker cp\`): those are taken as you see them.`;

/** What a reviewer is told of its reach, after what it is asked (decision 1384); `name` is for what it
 * starts, so that it and the person know it again. */
export const reachPrompt = (reach: HiveReviewReach, name: string) =>
  reach === 'check' ? REACHING.replace('{name}', name) : CONFINED;

/** The same for the review's log; nothing where it is confined, as reviews are. */
export const reachLine = (reach: HiveReviewReach, name: string) =>
  reach === 'check'
    ? `It reaches what the check does: the network, this machine’s servers and Docker. What it starts there is named ${name}.\n`
    : '';

/**
 * Said of a test that was run confined and showed neither that the defect is there nor that it is not
 * (decision 1385). Whether that was the confinement nobody can tell from its output, so this is what
 * holds: how it ran, and the setting, where that would change it.
 */
export function confinedWords(folder: Pick<ReviewFolder, 'copied'>, issue: boolean): string {
  const none = 'no network, no server of this machine, no Docker.';
  if (issue) return `It ran confined, as every review of an issue’s work: ${none}`;
  if (folder.copied !== undefined)
    return `It ran confined, as every review in a copy of the workspace’s folder: ${none}`;
  return `It ran confined: ${none} Settings → Hive Mode → Running reviewer can let it reach them.`;
}
