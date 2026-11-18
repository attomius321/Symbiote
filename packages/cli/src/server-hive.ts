// The view server's Hive mode (V82, HV4): `/api/hive`, what turning it on or off concerns, and
// Nucleus's conversation following it.
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  NUCLEUS_NAMES,
  type HiveState,
  type HiveStep,
  type NucleusBusy,
  type WorkspaceSummary,
} from '@symbiote/core';
import { parseHiveChange } from './server-requests.js';
import { WorkspaceRefused } from './workspace-record.js';
import type { HiveRecord } from './hive.js';
import type { RepositoryOptions, ServerContext, ViewServerOptions } from './server-context.js';
import { answer, json, type ServerHttp } from './server-http.js';

/** When Hive was turned on, while on (V92); a record that cannot say is none. */
export async function sinceOf(hive: HiveRecord): Promise<string | undefined> {
  return hive.since?.().catch(() => undefined);
}

/** Hive's steps that turning it off stops or leaves running (HV4, decision 771). */
const IN_FLIGHT: ReadonlySet<HiveStep> = new Set<HiveStep>([
  'writing',
  'checking',
  'reviewing',
  'landing',
]);

/** Why Hive cannot switch while Nucleus is busy, after its name (decision 1152). */
const BUSY_WORDS: Record<NucleusBusy, string> = {
  answering: 'is answering: wait for its turn to end, or stop it in its terminal',
  dialog: 'waits on a dialog in its terminal: answer it first',
  confirm: 'waits for your Confirm: answer it first',
};

/** The words the page's own asks and starts of Nucleus hold (V18c): one at a time. */
const NUCLEUS_ASKED = 'Nucleus is being asked';

/** Hive mode read and set, and what it concerns. */
export function serverHive(
  {
    options,
    repository,
    log,
    mcp,
    busy: busyWords,
  }: Pick<ServerContext, 'log' | 'mcp' | 'busy'> & {
    options: Pick<ViewServerOptions, 'hive' | 'hiveTrust' | 'issueQueue'>;
    repository: Pick<RepositoryOptions, 'nucleus' | 'workspaces'> | undefined;
  },
  { written }: Pick<ServerHttp, 'written'>,
) {
  /**
   * The reset of Nucleus's conversation after the last switch, while it runs (decision 1152): the
   * next switch waits for it, or it would read its lock as Nucleus answering, or find no
   * conversation mid-reset and leave the new one under the wrong name.
   */
  let following: Promise<void> | null = null;

  /** Whether Hive mode is on; a record that cannot be read is off. */
  async function hiveOn(): Promise<boolean> {
    return (await options.hive?.on().catch(() => false)) ?? false;
  }

  /** `GET /api/hive`: `{ on }`; `POST { on }`: Hive mode turned on or off (V82). */
  async function hiveApi(
    req: IncomingMessage,
    res: ServerResponse,
    hive: HiveRecord,
  ): Promise<void> {
    if (req.method === 'GET') {
      const [on, since] = await Promise.all([hive.on(), sinceOf(hive)]);
      return json(res, 200, { on, ...(since ? { since } : {}) });
    }
    return written(req, res, parseHiveChange, ({ on }) =>
      answer(res, async () => {
        // Not while a workspace is in normal mode (HV4, decision 772): every open one is Hive's.
        const { normal } = on ? await hiveState() : { normal: [] };
        if (normal.length > 0) {
          const one = normal.length === 1;
          throw new WorkspaceRefused(
            `Hive cannot turn on while ${one ? 'a workspace is' : 'workspaces are'} in normal mode: ${normal.map((w) => w.branch).join(', ')}. Land ${one ? 'it' : 'them'} or clean ${one ? 'it' : 'them'} up first`,
            409,
          );
        }
        // Nor while Nucleus is busy under the other name (decision 1152, amends 750): the switch
        // ends its conversation, and no work in progress is cut off.
        await following;
        const nucleus = await nucleusBusy(on);
        if (nucleus) {
          throw new WorkspaceRefused(
            `Hive cannot turn ${on ? 'on' : 'off'} while ${nucleus.name} ${BUSY_WORDS[nucleus.busy]}`,
            409,
          );
        }
        await hive.set(on);
        // After the answer: the arrival does not wait on an agent's start.
        const reset: Promise<void> = nucleusFollows(on)
          .catch((error: unknown) =>
            log.log.warn({ err: error }, "Nucleus's conversation did not follow Hive"),
          )
          .finally(() => {
            if (following === reset) following = null;
          });
        following = reset;
        // HV7a: on, the folder Claude Code does not trust, before any writer starts.
        const untrusted = on ? await options.hiveTrust?.().catch(() => null) : null;
        return { on, ...(untrusted ? { untrusted } : {}) };
      }),
    );
  }

  /**
   * What turning Hive on or off concerns (HV4, decisions 771, 772): the open workspaces started in
   * normal mode and not merged, and Hive's writing, checking, reviewing or landing.
   */
  async function hiveState(): Promise<
    Pick<HiveState, 'normal' | 'flight' | 'waiting' | 'classifying' | 'nucleus'>
  > {
    const [list, queue, nucleus] = await Promise.all([
      repository?.workspaces?.list(),
      // HV13b: the queue's issues, which Hive off pauses (decision 1112).
      options.issueQueue?.waiting().catch(() => null),
      // Decision 1152: Nucleus busy under the name the switch would end.
      hiveOn().then((on) => nucleusBusy(!on)),
    ]);
    const open = list?.workspaces ?? [];
    const named = (w: WorkspaceSummary) => (w.title ? { title: w.title } : {});
    return {
      ...(queue?.waiting?.length ? { waiting: queue.waiting } : {}),
      ...(queue?.classifying ? { classifying: queue.classifying } : {}),
      ...(nucleus ? { nucleus } : {}),
      normal: open
        .filter((w) => !w.hive && !w.merged)
        .map((w) => ({ branch: w.branch, ...named(w) })),
      flight: open.flatMap((w) =>
        w.hive && IN_FLIGHT.has(w.hive.step)
          ? [
              {
                branch: w.branch,
                step: w.hive.step,
                ...named(w),
                // HV8: waiting for the person's merge on the forge, which Hive off leaves open.
                ...(w.hive.request?.state === 'open'
                  ? { request: { forge: w.hive.request.forge, number: w.hive.request.number } }
                  : {}),
              },
            ]
          : [],
      ),
    };
  }

  /**
   * Nucleus's conversation as it keeps Hive from turning `on` (decision 1152): one under the other
   * mode's name that is answering, on a dialog, or whose Confirm waits for the person or is being
   * done; undefined when none, at rest, or already the mode's. A lapsed ask does not count: a late
   * yes is Symbiote's to do, not the conversation's.
   */
  async function nucleusBusy(on: boolean): Promise<HiveState['nucleus']> {
    const nucleus = repository?.nucleus;
    if (!nucleus) return undefined;
    const { conversation } = await nucleus.state();
    const name = conversation?.name ?? NUCLEUS_NAMES.off;
    if (!conversation || name === (on ? NUCLEUS_NAMES.hive : NUCLEUS_NAMES.off)) return undefined;
    const busy: NucleusBusy | null =
      conversation.state === 'working' || busyWords.has(NUCLEUS_ASKED)
        ? 'answering'
        : conversation.state === 'needs-you'
          ? 'dialog'
          : mcp
                ?.asks()
                .asks.some(
                  (ask) => ask.by.via === 'nucleus' && (!ask.stage || ask.stage === 'doing'),
                )
            ? 'confirm'
            : null;
    return busy ? { name, busy } : undefined;
  }

  /**
   * Nucleus's conversation follows Hive mode (V86, decisions 750, 1152): one started under the
   * other name ends and the next opens under the new one (Alpha Ceph told what Hive does). Hive
   * does not switch while it is busy; one busy since is kept, its page's note as decision 686's.
   * One at a time with the page's own starts.
   */
  async function nucleusFollows(on: boolean): Promise<void> {
    const nucleus = repository?.nucleus;
    if (!nucleus) return;
    const { conversation } = await nucleus.state();
    const name = on ? NUCLEUS_NAMES.hive : NUCLEUS_NAMES.off;
    if (!conversation || (conversation.name ?? NUCLEUS_NAMES.off) === name) return;
    // Busy since the switch was let through: kept (decision 686's note).
    if (await nucleusBusy(on)) return;
    busyWords.add(NUCLEUS_ASKED);
    try {
      await nucleus.renew();
      await nucleus.open({});
    } finally {
      busyWords.delete(NUCLEUS_ASKED);
    }
  }

  /**
   * Settled once Nucleus's conversation has followed the last switch (fix/flaky-e2e-specs): until
   * then there is none to prove a call of Alpha Ceph's own process by.
   */
  function followed(): Promise<void> {
    return following ?? Promise.resolve();
  }

  return { hiveApi, hiveState, hiveOn, followed };
}

export type ServerHive = ReturnType<typeof serverHive>;
