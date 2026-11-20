// `/live` (V117c, decision 1238): Hive's Live or normal mode's, picked by mode as the Overview picks
// its body (`overview/OverviewPage.tsx`). Hive's page in Hive mode — the page's, or the `hive` part's
// when it says Hive is on — and while a Hive workspace is open with Hive off (`liveListed`, decision
// 1178); normal mode's page otherwise. Until the list and the `hive` part are read it draws neither:
// a page drawn in one mode is never drawn again in the other. The one file of `src/live/` that
// imports `src/normal-live/` (`test/live-modes.test.ts`).
import { useHive } from '../shell/hive.js';
import { Loading } from '../ui/Loading.js';
import { useWorkspaces } from '../workspaces/useWorkspaces.js';
import { NormalLivePage } from '../normal-live/NormalLivePage.js';
import { liveListed } from './live-groups.js';
import { LivePage } from './LivePage.js';
import { useLiveHive, useStreamless } from './useLive.js';

/** Which page `/live` draws; null while the parts that decide it are not read. */
export function liveMode(input: {
  hiveMode: boolean;
  hive: { on: boolean } | null;
  streamless: boolean;
  workspaces: Parameters<typeof liveListed>[1] | null;
}): 'hive' | 'normal' | null {
  if (input.hiveMode || input.hive?.on) return 'hive';
  if (input.workspaces === null || (input.hive === null && !input.streamless)) return null;
  return liveListed(false, input.workspaces) ? 'hive' : 'normal';
}

export function LiveRoute() {
  const hiveMode = useHive();
  const hive = useLiveHive();
  const streamless = useStreamless();
  const { list } = useWorkspaces();
  const mode = liveMode({ hiveMode, hive, streamless, workspaces: list?.workspaces ?? null });
  if (mode === 'hive') return <LivePage />;
  if (mode === 'normal') return <NormalLivePage />;
  return (
    <div className="live">
      <div className="live-reading">
        <Loading>Reading your workspaces</Loading>
      </div>
    </div>
  );
}
