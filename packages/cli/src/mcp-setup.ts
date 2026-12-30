// Symbiote's MCP: a new project set up (NU11), `set_up_repository`: Nucleus's way to a first commit
// and a GitHub repository, its shell reading only (decision 1340). Always on the person's Confirm
// (1341), whose words say every effect, for the folder they were made from (1344).
import type { RepositorySetup, SetupDone, SetupRequest, SetupVisibility } from '@symbiote/core';
import type { McpAsking, McpContext, McpRead } from './mcp-context.js';
import type { McpLookup } from './mcp-lookup.js';
import { ToolProblem, words } from './mcp-tools.js';
import { SETTING_UP } from './repo-setup.js';

const plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

/** "a, b and c"; past `most`, "a, b, c and 4 more". */
function some(names: readonly string[], most: number, of = names.length): string {
  const shown = names.slice(0, most);
  const more = of - shown.length;
  const last = more > 0 ? `${more} more` : shown.pop();
  return shown.length > 0 ? `${shown.join(', ')} and ${last}` : (last ?? '');
}

/** What the Confirm asks: each effect, in the order it is done. */
function askedWords(setup: RepositorySetup, request: SetupRequest, login: string): string {
  const branch = setup.branch ?? 'the branch';
  const { first, origin } = setup;
  const steps: string[] = [];
  if (first) {
    const message = `"${(request.message ?? '').split('\n')[0]}"`;
    const left = first.leftOut.flatMap((one) => one.paths);
    steps.push(
      first.count === 0
        ? `make an empty first commit on ${branch}, ${message}`
        : `make the first commit on ${branch}, ${message}: ${plural(first.count, 'file')} (${some(first.files, 3, first.count)})${
            left.length > 0 ? `, leaving out ${some(left, 4)} by .gitignore` : ''
          }`,
    );
  }
  if (request.github) {
    const { name, visibility } = request.github;
    steps.push(
      `make the ${visibility} GitHub repository ${login}/${name}${
        visibility === 'public' ? ', which anyone can read' : ''
      }`,
    );
  }
  if (request.push) steps.push(`push ${branch} to ${request.github ? 'it' : `origin (${origin})`}`);
  const text = steps.join('; ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const FAILED: Record<NonNullable<SetupDone['failed']>['step'], string> = {
  commit: 'The commit',
  repository: 'Making the GitHub repository',
  origin: 'Adding origin',
  push: 'The push',
};

/** What was done and what was not, once a step failed. */
function failedWords({ commit, repository, failed }: SetupDone): string {
  const done = [
    ...(commit ? [`the first commit (${commit.sha.slice(0, 7)})`] : []),
    ...(repository ? [`the GitHub repository ${repository.url}`] : []),
  ];
  if (!failed) return '';
  return `${done.length > 0 ? `Not all was done. Done: ${done.join(', ')}.` : 'Nothing was done.'} ${
    FAILED[failed.step]
  } failed: ${failed.why.replace(/\.$/, '')}.${done.length > 0 ? ' Call again for the rest.' : ''}`;
}

/** The set-up's tool: it always asks. */
export function mcpSetup(
  { exclusive }: Pick<McpContext, 'exclusive'>,
  { service }: Pick<McpLookup, 'service'>,
) {
  const reads: Record<string, McpRead> = {};
  const asking: Record<string, McpAsking> = {
    async set_up_repository(args) {
      const repository = service('setup');
      const { github, push } = args;
      if (github !== undefined && github !== 'private' && github !== 'public')
        throw new ToolProblem('github: private or public');
      if (push !== undefined && typeof push !== 'boolean')
        throw new ToolProblem('push: true or false');
      const message =
        args.message === undefined
          ? 'Initial commit'
          : words(args, 'message', "the commit's message", 20_000);
      const name =
        args.name === undefined ? undefined : words(args, 'name', "the repository's name", 100);
      const setup = await repository.read();
      const { first, origin, upstream } = setup;
      if (github && origin)
        throw new ToolProblem(`origin is already ${origin}: leave github out to push to it`);
      if (!first && origin && upstream) {
        throw new ToolProblem(
          `Nothing to set up: ${setup.branch ?? 'HEAD'} has commits and is pushed to ${upstream}`,
        );
      }
      if (!first && !origin && !github) {
        throw new ToolProblem(
          'There is a commit already, and no origin: pass github to make a GitHub repository, if the person wants one',
        );
      }
      if (first && !setup.author) {
        throw new ToolProblem(
          'git does not know who commits: the person runs git config --global user.name "Their Name" and git config --global user.email them@example.com, then ask again',
        );
      }
      let login = '';
      if (github) {
        const account = await repository.account();
        if ('why' in account) throw new ToolProblem(account.why);
        ({ login } = account);
      }
      const request: SetupRequest = {
        id: setup.id,
        ...(first ? { message } : {}),
        ...(github
          ? { github: { name: name ?? setup.name, visibility: github satisfies SetupVisibility } }
          : {}),
        ...((github ?? origin) && push !== false ? { push: true } : {}),
      };
      return {
        words: askedWords(setup, request, login),
        holds: setup.id,
        act: async () => {
          const done = await exclusive(SETTING_UP, () => repository.run(request));
          if (done.failed) throw new ToolProblem(failedWords(done));
          return done;
        },
      };
    },
  };
  return { reads, asking };
}
