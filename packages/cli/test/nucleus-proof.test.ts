import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { Agent, createServer, request, type Server } from 'node:http';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../../core/test/helpers/git-repo.js';
import {
  nucleusProof,
  parseStat,
  socketInode,
  type ProcReader,
  type ProvenConversation,
} from '../src/nucleus-proof.js';

// Alpha Ceph's own process (NU10, decision 1118): a call is Alpha Ceph's only when the kernel says
// its connection is held by the bridge Nucleus's Claude Code session started. Measured on Claude
// Code 2.1.325: `~/.claude/sessions/<pid>.json` names a live process's session with the kernel's
// start time; the MCP server is that process's child, its environment the session's.

const SESSION = 'fe594c5a-8f48-4107-bb76-ab36eede2a7c';
const BRIDGE_ARGS = ['/sym/dist/mcp-stdio.js', '--as', 'nucleus', '--view', '/cache/views/v.json'];
const SERVER_PORT = 45005;

/** A `/proc/<pid>/stat` line: the name may hold spaces and parentheses. */
const stat = (pid: number, ppid: number, start: number, name = 'node') =>
  `${pid} (${name}) S ${ppid} ${pid} ${pid} 0 -1 4194560 1 0 0 0 0 0 0 0 20 0 1 0 ${start} 1 1\n`;

/** One `/proc/net/tcp` row: the client's side of a 127.0.0.1 connection. */
const tcpRow = (clientPort: number, inode: string) =>
  `   1: 0100007F:${clientPort.toString(16).toUpperCase().padStart(4, '0')} 0100007F:${SERVER_PORT.toString(16).toUpperCase()} 01 00000000:00000000 00:00000000 00000000  1000        0 ${inode} 1 0000000000000000 20 4 30 10 -1\n`;
const TCP_HEAD =
  '  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode\n';

interface Proc {
  pid: number;
  ppid: number;
  start: number;
  args?: readonly string[];
  env?: Record<string, string>;
  sockets?: readonly string[];
}

/**
 * A machine as the proof reads it: processes, Claude Code's registry, the TCP table. By default,
 * Alpha Ceph's session process 100 (registered, background) with its bridge 101, a later hook 102
 * running the same command line, and a workspace agent 200 that holds the stolen key.
 */
function machine(
  over: {
    procs?: Proc[];
    registry?: Record<string, unknown>[];
    connections?: [number, string][];
  } = {},
): ProcReader {
  const procs = over.procs ?? [
    { pid: 100, ppid: 50, start: 1000, args: ['claude', 'bg-spare'] },
    {
      pid: 101,
      ppid: 100,
      start: 1001,
      args: ['/usr/bin/node', ...BRIDGE_ARGS],
      env: { CLAUDE_CODE_SESSION_ID: SESSION, SYMBIOTE_NUCLEUS_KEY: 'k' },
      sockets: ['7001'],
    },
    {
      pid: 102,
      ppid: 100,
      start: 1500,
      args: ['/usr/bin/node', ...BRIDGE_ARGS],
      env: { CLAUDE_CODE_SESSION_ID: SESSION },
      sockets: ['7002'],
    },
    {
      pid: 200,
      ppid: 1,
      start: 1200,
      args: ['/usr/bin/node', ...BRIDGE_ARGS],
      env: { CLAUDE_CODE_SESSION_ID: SESSION, SYMBIOTE_NUCLEUS_KEY: 'k' },
      sockets: ['7003'],
    },
  ];
  const registry = over.registry ?? [
    { pid: 100, sessionId: SESSION, procStart: '1000', kind: 'bg' },
    { pid: 300, sessionId: SESSION, procStart: '999', kind: 'bg' },
  ];
  const connections = over.connections ?? [
    [50001, '7001'],
    [50002, '7002'],
    [50003, '7003'],
  ];
  const files = new Map<string, string>();
  const dirs = new Map<string, string[]>();
  const links = new Map<string, string>();
  dirs.set('/proc', procs.map((p) => String(p.pid)).concat(['self', 'net']));
  for (const p of procs) {
    files.set(`/proc/${p.pid}/stat`, stat(p.pid, p.ppid, p.start));
    files.set(`/proc/${p.pid}/cmdline`, `${(p.args ?? []).join('\0')}\0`);
    files.set(
      `/proc/${p.pid}/environ`,
      Object.entries(p.env ?? {})
        .map(([k, v]) => `${k}=${v}\0`)
        .join(''),
    );
    dirs.set(`/proc/${p.pid}/task`, [String(p.pid)]);
    const children = procs.filter((c) => c.ppid === p.pid).map((c) => c.pid);
    files.set(`/proc/${p.pid}/task/${p.pid}/children`, children.map((c) => `${c} `).join(''));
    const fds = (p.sockets ?? []).map((_, i) => String(i + 10));
    dirs.set(`/proc/${p.pid}/fd`, ['0', '1', ...fds]);
    links.set(`/proc/${p.pid}/fd/0`, 'pipe:[1]');
    links.set(`/proc/${p.pid}/fd/1`, 'pipe:[2]');
    (p.sockets ?? []).forEach((inode, i) =>
      links.set(`/proc/${p.pid}/fd/${i + 10}`, `socket:[${inode}]`),
    );
  }
  dirs.set(
    '/claude/sessions',
    registry.map((_, i) => `${i}.json`),
  );
  registry.forEach((entry, i) => files.set(`/claude/sessions/${i}.json`, JSON.stringify(entry)));
  files.set(
    '/proc/net/tcp',
    TCP_HEAD + connections.map(([port, inode]) => tcpRow(port, inode)).join(''),
  );
  const missing = (path: string) => Object.assign(new Error(`ENOENT ${path}`), { code: 'ENOENT' });
  return {
    readFile: (path) =>
      files.has(path) ? Promise.resolve(files.get(path) ?? '') : Promise.reject(missing(path)),
    readdir: (path) =>
      dirs.has(path) ? Promise.resolve(dirs.get(path) ?? []) : Promise.reject(missing(path)),
    readlink: (path) =>
      links.has(path) ? Promise.resolve(links.get(path) ?? '') : Promise.reject(missing(path)),
  };
}

const proofOn = (
  proc: ProcReader,
  conversation: ProvenConversation | null = { agent: 'claude', sessionId: SESSION },
  platform: NodeJS.Platform = 'linux',
) =>
  nucleusProof({
    conversation: () => Promise.resolve(conversation),
    claudeDir: '/claude',
    bridgeArgs: BRIDGE_ARGS,
    proc,
    platform,
  });

const from = (clientPort: number) => ({ remotePort: clientPort, localPort: SERVER_PORT });

describe('nucleusProof (NU10, decision 1118)', () => {
  it("proves a call whose connection Alpha Ceph's bridge holds", async () => {
    await expect(proofOn(machine()).prove(from(50001))).resolves.toEqual({
      proven: true,
      pid: 100,
      bridge: 101,
      session: SESSION,
    });
  });

  it('does not prove a process that holds the stolen key and runs the same command line', async () => {
    const proof = await proofOn(machine()).prove(from(50003));
    expect(proof).toEqual({
      proven: false,
      why: expect.stringContaining('pid 200') as unknown,
    });
    expect(proof.proven === false && proof.why).toContain("not from Alpha Ceph's bridge (pid 101)");
  });

  it("does not prove a later child of Alpha Ceph's process (a hook, a command) made to look like its bridge", async () => {
    const proof = await proofOn(machine()).prove(from(50002));
    expect(proof.proven).toBe(false);
    expect(proof.proven === false && proof.why).toContain('pid 102');
  });

  it("does not prove a call when Claude Code's registry has no live process for the session, or two", async () => {
    const none = machine({
      registry: [{ pid: 100, sessionId: SESSION, procStart: '42', kind: 'bg' }],
    });
    await expect(proofOn(none).prove(from(50001))).resolves.toEqual({
      proven: false,
      why: "Claude Code lists no live process for Nucleus's session fe594c5a",
    });
    const two = machine({
      registry: [
        { pid: 100, sessionId: SESSION, procStart: '1000', kind: 'bg' },
        { pid: 200, sessionId: SESSION, procStart: '1200', kind: 'print' },
      ],
    });
    await expect(proofOn(two).prove(from(50001))).resolves.toEqual({
      proven: false,
      why: "Claude Code lists 2 live processes for Nucleus's session fe594c5a: pids 100, 200",
    });
  });

  it('does not prove a session process that is not a background session (a borrowed session ID)', async () => {
    const borrowed = machine({
      registry: [{ pid: 100, sessionId: SESSION, procStart: '1000', kind: 'print' }],
    });
    const proof = await proofOn(borrowed).prove(from(50001));
    expect(proof.proven === false && proof.why).toContain('print, not the background session');
  });

  it('does not prove a bridge whose environment names another session', async () => {
    const other = machine({
      procs: [
        { pid: 100, ppid: 50, start: 1000 },
        {
          pid: 101,
          ppid: 100,
          start: 1001,
          args: ['/usr/bin/node', ...BRIDGE_ARGS],
          env: { CLAUDE_CODE_SESSION_ID: 'another' },
          sockets: ['7001'],
        },
      ],
    });
    await expect(proofOn(other).prove(from(50001))).resolves.toEqual({
      proven: false,
      why: "the bridge (pid 101) runs for another session than Nucleus's",
    });
  });

  it("does not prove when Nucleus's process runs no bridge of this view", async () => {
    const elsewhere = machine({
      procs: [
        { pid: 100, ppid: 50, start: 1000 },
        {
          pid: 101,
          ppid: 100,
          start: 1001,
          args: [
            '/usr/bin/node',
            '/other/dist/mcp-stdio.js',
            '--as',
            'nucleus',
            '--view',
            '/cache/views/v.json',
          ],
          env: { CLAUDE_CODE_SESSION_ID: SESSION },
          sockets: ['7001'],
        },
      ],
    });
    await expect(proofOn(elsewhere).prove(from(50001))).resolves.toEqual({
      proven: false,
      why: "Nucleus's process (pid 100) runs no bridge of this view",
    });
  });

  it('proves nothing without a Claude Code conversation, or without /proc', async () => {
    const proc = machine();
    await expect(proofOn(proc, null).prove(from(50001))).resolves.toEqual({
      proven: false,
      why: 'Nucleus has no conversation',
    });
    await expect(proofOn(proc, { agent: 'codex' }).prove(from(50001))).resolves.toEqual({
      proven: false,
      why: "Nucleus runs on Codex: only Claude Code's process can be proven",
    });
    await expect(proofOn(proc, { agent: 'claude' }).prove(from(50001))).resolves.toEqual({
      proven: false,
      why: "Nucleus's session is not known yet",
    });
    const mac = await proofOn(proc, undefined, 'darwin').prove(from(50001));
    expect(mac.proven === false && mac.why).toContain('this system has no /proc (darwin)');
  });

  it('does not prove a call the kernel lists no connection for', async () => {
    await expect(proofOn(machine()).prove(from(59999))).resolves.toEqual({
      proven: false,
      why: 'the call has no connection the kernel lists',
    });
  });

  it("says whether Alpha Ceph's calls can be proven now, for Settings", async () => {
    await expect(proofOn(machine()).state()).resolves.toEqual({
      proven: true,
      pid: 100,
      session: SESSION,
    });
    await expect(proofOn(machine(), { agent: 'codex' }).state()).resolves.toMatchObject({
      proven: false,
    });
  });
});

describe("the proof's parsers", () => {
  it('reads the parent and start time past a name with spaces and parentheses', () => {
    expect(parseStat(stat(7, 3, 123456, 'a (b) c'))).toEqual({ ppid: 3, start: '123456' });
    expect(parseStat('nonsense')).toBeNull();
  });

  it("finds the client's socket by its port and the server's, in tcp or tcp6", () => {
    const tcp6 =
      '  sl  local_address                         remote_address                        st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode\n' +
      `   0: 0000000000000000FFFF00000100007F:C351 0000000000000000FFFF00000100007F:AFCD 01 00000000:00000000 00:00000000 00000000  1000        0 8888 1 0000000000000000 20 4 30 10 -1\n`;
    expect(socketInode([TCP_HEAD + tcpRow(50001, '7001')], from(50001))).toBe('7001');
    expect(socketInode([TCP_HEAD, tcp6], from(50001))).toBe('8888');
    expect(socketInode([TCP_HEAD + tcpRow(50001, '7001')], from(50002))).toBeUndefined();
  });
});

// The real kernel: a stand-in "Claude Code" process registers itself as Claude Code does and starts
// a stand-in bridge with this view's arguments, which calls a server; the server proves the call.
// A call from this test's own process, holding the same key, is not proven.
describe.runIf(process.platform === 'linux')('nucleusProof on this machine', () => {
  let dir: string;
  let server: Server | undefined;
  let session: ChildProcess | undefined;
  afterEach(() => {
    session?.kill();
    server?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("proves a real bridge child's call and refuses this process's own", async () => {
    dir = tempDir();
    const claudeDir = join(dir, 'claude');
    mkdirSync(join(claudeDir, 'sessions'), { recursive: true });
    const bridgeScript = join(dir, 'bridge.cjs');
    const view = join(dir, 'view.json');
    const args = [bridgeScript, '--as', 'nucleus', '--view', view];
    const calls: { remotePort: number; localPort: number; who: string }[] = [];
    const answered: Promise<void>[] = [];
    let seen: (() => void) | undefined;
    const twoCalls = new Promise<void>((resolve) => (seen = resolve));
    server = createServer((req, res) => {
      calls.push({
        remotePort: req.socket.remotePort ?? 0,
        localPort: req.socket.localPort ?? 0,
        who: String(req.headers['x-who']),
      });
      res.end('ok');
      if (calls.length === 2) seen?.();
    });
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    // Ends a stand-in once `parent`, which started it, is gone: also after a run ended by force, where
    // no `afterEach` runs. Nobody else would: the bridge is the session's child, not this process's.
    const endWith = (parent: string) =>
      `setInterval(()=>{if(process.ppid!==${parent})process.exit()},100);`;
    // The bridge keeps its connection open (keep-alive) as Node's agent does, and stays alive.
    writeFileSync(
      bridgeScript,
      `const http=require('http');const agent=new http.Agent({keepAlive:true});
http.get({host:'127.0.0.1',port:${port},path:'/',agent,headers:{'x-who':'bridge'}},r=>r.resume());
${endWith('Number(process.env.SESSION_PID)')}`,
    );
    // The session: registers itself as Claude Code does, then starts the bridge as its child.
    const sessionScript = join(dir, 'session.cjs');
    writeFileSync(
      sessionScript,
      `const fs=require('fs');const {spawn}=require('child_process');
const start=fs.readFileSync('/proc/'+process.pid+'/stat','utf8').split(') ').pop().split(' ')[19];
fs.writeFileSync(${JSON.stringify(claudeDir)}+'/sessions/'+process.pid+'.json',JSON.stringify({pid:process.pid,sessionId:'s-1',procStart:start,kind:'bg'}));
spawn(process.execPath,${JSON.stringify(args)},{stdio:'ignore',env:{...process.env,CLAUDE_CODE_SESSION_ID:'s-1',SESSION_PID:String(process.pid)}});
${endWith(String(process.pid))}`,
    );
    session = spawn(process.execPath, [sessionScript], { stdio: 'ignore' });
    // This process calls too, as a workspace agent with the stolen key would.
    answered.push(
      new Promise<void>((resolve) => {
        const agent = new Agent({ keepAlive: true });
        request(
          { host: '127.0.0.1', port, path: '/', agent, headers: { 'x-who': 'forger' } },
          (r) => {
            r.resume();
            r.on('end', resolve);
          },
        ).end();
      }),
    );
    await twoCalls;
    await Promise.all(answered);
    const proof = nucleusProof({
      conversation: () => Promise.resolve({ agent: 'claude', sessionId: 's-1' }),
      claudeDir,
      bridgeArgs: args,
    });
    const bridge = calls.find((c) => c.who === 'bridge');
    const forger = calls.find((c) => c.who === 'forger');
    const proven = bridge && (await proof.prove(bridge));
    expect(proven).toMatchObject({ proven: true, pid: session.pid });
    const refused = forger && (await proof.prove(forger));
    expect(refused).toMatchObject({ proven: false });
    expect(refused && refused.proven === false && refused.why).toContain(`pid ${process.pid}`);
    expect(readFileSync(join(claudeDir, 'sessions', `${session.pid}.json`), 'utf8')).toContain(
      's-1',
    );
    // It leaves nothing running.
    session.kill();
    const pid = proven?.proven ? proven.bridge : 0;
    await vi.waitFor(() => expect(() => process.kill(pid, 0)).toThrow('ESRCH'), 4_000);
  });
});
