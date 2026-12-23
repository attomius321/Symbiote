// The tests a change's agent is asked for (V120, decisions 1304 and 1309): the places where Symbiote
// broke its code and no test failed, as a verdict holds them and as the agent reads them.
import type { AskedTest, CheckPlace } from '@symbiote/core';
import { fillPrompt } from './prompt-text.js';

export function askedTests(places: readonly CheckPlace[]): AskedTest[] {
  return places.map(({ id, path, from, name, tries }) => ({
    id,
    path,
    line: from,
    ...(name === undefined ? {} : { name }),
    // Where no test runs any of it, that is what there is to say.
    breaks: tries.some((t) => t.tests > 0) ? tries.map((t) => `\`${t.code}\` ${t.said}`) : [],
  }));
}

/** The places file by file, a line each. */
export function askedList(tests: readonly AskedTest[]): string {
  return [...new Set(tests.map((test) => test.path))]
    .map((path) => {
      const here = tests.filter((test) => test.path === path);
      return [path, ...here.map(lineOf)].join('\n');
    })
    .join('\n\n');
}

function lineOf({ line, name, breaks }: AskedTest): string {
  const last = breaks.at(-1);
  const what =
    last === undefined
      ? 'no test runs it'
      : breaks.length === 1
        ? last
        : `${breaks.slice(0, -1).join(', ')}, and ${last}`;
  return `- line ${line}${name === undefined ? '' : `, ${name}`}: ${what}`;
}

/** What the agent is told: `prompt` (`check.tests`) with the places in it. */
export const askText = (
  tests: readonly AskedTest[],
  { branch, head, prompt }: { branch: string; head: string; prompt: string },
): string => fillPrompt(prompt, { branch, at: head.slice(0, 7), places: askedList(tests) });
