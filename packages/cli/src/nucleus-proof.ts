// Alpha Ceph's own process (NU10, decision 1118): whether a call to Symbiote's MCP comes from the
// bridge that Nucleus's Claude Code session started, as the kernel and Claude Code say it, not from
// a process that holds Nucleus's key (SC1's key is readable by every process of the user: its MCP
// file, `/proc/<bridge>/environ`). Proven at each call, nothing kept: Claude Code's registry names
// the one live background process of Nucleus's session (its start time the kernel's), its oldest
// child running this view's bridge is the bridge, that bridge's environment names the session,
// and the request's socket is the bridge's. Anything else is "not proven", with why.
import { readdir, readFile, readlink } from 'node:fs/promises';
import { join } from 'node:path';

/** What the proof reads of the system: `/proc` and Claude Code's registry; a fake one in tests. */
export interface ProcReader {
  readFile(path: string): Promise<string>;
  readdir(path: string): Promise<string[]>;
  readlink(path: string): Promise<string>;
}

const realProc: ProcReader = {
  readFile: (path) => readFile(path, 'utf8'),
  readdir: (path) => readdir(path),
  readlink: (path) => readlink(path),
};

/** A call's connection as the server sees it: the client's port, and the server's own. */
export interface Peer {
  remotePort: number;
  localPort: number;
}

/** Nucleus's conversation, as its record names it. */
export interface ProvenConversation {
  agent: 'claude' | 'codex';
  sessionId?: string;
}

export type Proof =
  { proven: true; pid: number; bridge: number; session: string } | { proven: false; why: string };

export interface ProofOptions {
  /** Nucleus's conversation now (its record), or null for none. */
  conversation: () => Promise<ProvenConversation | null>;
  /** Claude Code's folder: `CLAUDE_CONFIG_DIR`, else `~/.claude` (`sessions/` in it). */
  claudeDir: string;
  /**
   * The arguments this view gives Nucleus's bridge after its program (`page-agent.ts`): the
   * bridge's script, `--as nucleus`, `--view <this view's record>`.
   */
  bridgeArgs: readonly string[];
  proc?: ProcReader;
  platform?: NodeJS.Platform;
}

/** A process as `/proc/<pid>/stat` says: its parent and its start time (clock ticks since boot). */
interface Stat {
  ppid: number;
  start: string;
}

/** `/proc/<pid>/stat`'s parent and start time; the name before them may hold spaces and `)`. */
export function parseStat(text: string): Stat | null {
  const end = text.lastIndexOf(')');
  if (end < 0) return null;
  const fields = text
    .slice(end + 1)
    .trim()
    .split(/\s+/);
  // After the name: state, ppid, … starttime is the 20th (`proc(5)`'s field 22).
  const ppid = Number(fields[1]);
  const start = fields[19];
  if (!Number.isInteger(ppid) || start === undefined) return null;
  return { ppid, start };
}

/** A port as `/proc/net/tcp` writes it: four hex digits, upper case. */
const hexPort = (port: number) => port.toString(16).toUpperCase().padStart(4, '0');

/**
 * The socket inode of the connection from `clientPort` to `serverPort` on this machine, from
 * `/proc/net/tcp` and `tcp6` (the client's side: its local port the client's); undefined if none.
 */
export function socketInode(tables: readonly string[], peer: Peer): string | undefined {
  const local = `:${hexPort(peer.remotePort)}`;
  const remote = `:${hexPort(peer.localPort)}`;
  for (const table of tables) {
    for (const line of table.split('\n').slice(1)) {
      const f = line.trim().split(/\s+/);
      if (f.length < 10) continue;
      if (f[1]?.endsWith(local) && f[2]?.endsWith(remote) && f[9] && f[9] !== '0') return f[9];
    }
  }
  return undefined;
}

/** A NUL-separated list (`cmdline`, `environ`). */
const nulList = (text: string) => text.split('\0').filter((part) => part !== '');

/** The first eight characters of a session's ID, as the person sees it. */
const short = (id: string) => id.slice(0, 8);

/** Claude Code's registry entry for a live process (`<claudeDir>/sessions/<pid>.json`). */
interface Registered {
  pid: number;
  kind: string;
}

/** Whether calls are Alpha Ceph's own (decision 1118). */
export interface NucleusProof {
  prove(peer: Peer): Promise<Proof>;
  /** Whether Alpha Ceph's calls can be proven here now, without a call: Settings' row. */
  state(): Promise<{ proven: true; pid: number; session: string } | { proven: false; why: string }>;
}

/** Alpha Ceph's proof over `/proc` and Claude Code's registry. */
export function nucleusProof({
  conversation,
  claudeDir,
  bridgeArgs,
  proc = realProc,
  platform = process.platform,
}: ProofOptions): NucleusProof {
  const no = (why: string) => ({ proven: false as const, why });

  async function statOf(pid: number): Promise<Stat | null> {
    try {
      return parseStat(await proc.readFile(`/proc/${pid}/stat`));
    } catch {
      return null;
    }
  }

  /** The live processes Claude Code's registry names for `session`, start times checked. */
  async function registered(session: string): Promise<Registered[]> {
    const folder = join(claudeDir, 'sessions');
    let files: string[];
    try {
      files = (await proc.readdir(folder)).filter((f) => f.endsWith('.json'));
    } catch {
      return [];
    }
    const live: Registered[] = [];
    for (const file of files) {
      let entry: Record<string, unknown>;
      try {
        const value = JSON.parse(await proc.readFile(join(folder, file))) as unknown;
        if (!value || typeof value !== 'object') continue;
        entry = value as Record<string, unknown>;
      } catch {
        continue;
      }
      if (entry.sessionId !== session || typeof entry.pid !== 'number') continue;
      const stat = await statOf(entry.pid);
      // A PID reused since: its start time is not the one Claude Code wrote.
      if (!stat || stat.start !== String(entry.procStart)) continue;
      live.push({ pid: entry.pid, kind: String(entry.kind) });
    }
    return live;
  }

  /** The process Claude Code runs Nucleus's session in, or why there is none to trust. */
  async function sessionProcess(): Promise<
    { pid: number; session: string } | { proven: false; why: string }
  > {
    if (platform !== 'linux') {
      return no(`this system has no /proc (${platform}): only Linux can prove a process`);
    }
    const now = await conversation().catch(() => null);
    if (!now) return no('Nucleus has no conversation');
    if (now.agent !== 'claude') {
      return no("Nucleus runs on Codex: only Claude Code's process can be proven");
    }
    const session = now.sessionId;
    if (!session) return no("Nucleus's session is not known yet");
    const live = await registered(session);
    if (live.length === 0) {
      return no(`Claude Code lists no live process for Nucleus's session ${short(session)}`);
    }
    if (live.length > 1) {
      return no(
        `Claude Code lists ${live.length} live processes for Nucleus's session ${short(session)}: pids ${live.map((l) => l.pid).join(', ')}`,
      );
    }
    const [one] = live as [Registered];
    if (one.kind !== 'bg') {
      return no(
        `Nucleus's session ${short(session)} runs in pid ${one.pid}, ${one.kind}, not the background session Symbiote starts`,
      );
    }
    return { pid: one.pid, session };
  }

  /** The direct children of `pid`, from every thread's `children` file. */
  async function childrenOf(pid: number): Promise<number[]> {
    let tasks: string[];
    try {
      tasks = await proc.readdir(`/proc/${pid}/task`);
    } catch {
      return [];
    }
    const children = new Set<number>();
    for (const task of tasks) {
      try {
        const text = await proc.readFile(`/proc/${pid}/task/${task}/children`);
        for (const child of text.trim().split(/\s+/)) {
          if (/^\d+$/.test(child)) children.add(Number(child));
        }
      } catch {
        // A thread that ended meanwhile.
      }
    }
    return [...children];
  }

  /** Whether `pid`'s arguments after its program are this view's Nucleus bridge's. */
  async function isBridge(pid: number): Promise<boolean> {
    try {
      const args = nulList(await proc.readFile(`/proc/${pid}/cmdline`)).slice(1);
      return args.length === bridgeArgs.length && args.every((arg, i) => arg === bridgeArgs[i]);
    } catch {
      return false;
    }
  }

  /** The oldest live child of `pid` running this view's bridge (Claude Code starts it first). */
  async function bridgeOf(pid: number): Promise<number | undefined> {
    let oldest: { pid: number; start: bigint } | undefined;
    for (const child of await childrenOf(pid)) {
      const stat = await statOf(child);
      if (!stat || stat.ppid !== pid || !(await isBridge(child))) continue;
      const start = BigInt(stat.start);
      if (!oldest || start < oldest.start) oldest = { pid: child, start };
    }
    return oldest?.pid;
  }

  async function environOf(pid: number): Promise<Map<string, string>> {
    const vars = new Map<string, string>();
    try {
      for (const pair of nulList(await proc.readFile(`/proc/${pid}/environ`))) {
        const at = pair.indexOf('=');
        if (at > 0) vars.set(pair.slice(0, at), pair.slice(at + 1));
      }
    } catch {
      // Unreadable: no session said.
    }
    return vars;
  }

  async function holds(pid: number, inode: string): Promise<boolean> {
    let fds: string[];
    try {
      fds = await proc.readdir(`/proc/${pid}/fd`);
    } catch {
      return false;
    }
    for (const fd of fds) {
      try {
        if ((await proc.readlink(`/proc/${pid}/fd/${fd}`)) === `socket:[${inode}]`) return true;
      } catch {
        // Closed meanwhile.
      }
    }
    return false;
  }

  /** Which process holds `inode`, for the person's Confirm: "pid 4242 (node …)"; scanned on a refusal only. */
  async function holderOf(inode: string): Promise<string | undefined> {
    let pids: string[];
    try {
      pids = (await proc.readdir('/proc')).filter((p) => /^\d+$/.test(p));
    } catch {
      return undefined;
    }
    for (const pid of pids) {
      if (!(await holds(Number(pid), inode))) continue;
      let command = '';
      try {
        command = nulList(await proc.readFile(`/proc/${pid}/cmdline`))
          .slice(0, 4)
          .join(' ')
          .slice(0, 120);
      } catch {
        // Ended meanwhile.
      }
      return `pid ${pid}${command ? ` (${command})` : ''}`;
    }
    return undefined;
  }

  /** The bridge of Nucleus's live session, its session checked, or why not. */
  async function liveBridge(): Promise<
    { pid: number; bridge: number; session: string } | { proven: false; why: string }
  > {
    const found = await sessionProcess();
    if ('proven' in found) return found;
    const bridge = await bridgeOf(found.pid);
    if (bridge === undefined) {
      return no(`Nucleus's process (pid ${found.pid}) runs no bridge of this view`);
    }
    const said = (await environOf(bridge)).get('CLAUDE_CODE_SESSION_ID');
    if (said !== found.session) {
      return no(`the bridge (pid ${bridge}) runs for another session than Nucleus's`);
    }
    return { ...found, bridge };
  }

  return {
    async prove(peer) {
      const live = await liveBridge();
      if ('proven' in live) return live;
      const tables: string[] = [];
      for (const table of ['/proc/net/tcp', '/proc/net/tcp6']) {
        try {
          tables.push(await proc.readFile(table));
        } catch {
          // No IPv6 here.
        }
      }
      const inode = socketInode(tables, peer);
      if (!inode) return no('the call has no connection the kernel lists');
      if (await holds(live.bridge, inode)) {
        return { proven: true, pid: live.pid, bridge: live.bridge, session: live.session };
      }
      const holder = await holderOf(inode);
      return no(
        `the call came from ${holder ?? 'a process'}, not from Alpha Ceph's bridge (pid ${live.bridge})`,
      );
    },
    async state() {
      const live = await liveBridge();
      if ('proven' in live) return live;
      return { proven: true, pid: live.pid, session: live.session };
    },
  };
}
