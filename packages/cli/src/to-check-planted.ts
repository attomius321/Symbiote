// What `symbiote to-check` puts into a project's copy (V120): the switch in each rewritten file, the
// setup file that tells it which test runs, and what a browser run needs. Text, because it runs in the
// project's own modules, not in Symbiote's.
import { BREAK_SWITCH } from '@symbiote/core';

/** Where the pages of a browser run say which breaks they reached. */
export const HITS_PATH = '/__symbiote_breaks';
/** A break noted this long ago is noted again: by a page, which has to leave its network quiet for
 * half a second now and then (`networkidle`), and by a program. */
const PAGE_AGAIN_MS = 700;
const AGAIN_MS = 50;
/** On a busy machine a page's note came 0.4 s after its code ran, and another test may run by then.
 * So the page says when that was. Further off than this, its test has set its clock. */
const LATE_MS = 5_000;

/**
 * The switch as each rewritten file carries it, on one line: a program a test starts has no setup
 * file, and a page has no environment. In Node which break is on and the notes' file come from the
 * environment, in a page it stands in the browser's name: `Break/12`, `Break/12_40` for several at
 * once, `Break/off` for none; `0` among them says to note which are reached. A page that does not say
 * it is not Symbiote's, and its server would answer a note with an error. Where there are neither
 * files nor a page (Next's edge), a line written out is the note. There nothing may name what only
 * Node's `process` has, or the app is not built, nor ask for it, or it does not start.
 *
 * What runs `once`, as its file is loaded, holds for all that comes after: a page notes it again with
 * whatever it notes later, and `12!` tells the door that it stands in the server from then on.
 */
export const PRELUDE = [
  `globalThis.${BREAK_SWITCH}??=(()=>{`,
  `const node=globalThis.process,env=node?.env;let fs;`,
  `try{fs=node?.getBuiltinModule?.('node:fs')}catch{}`,
  `const page=/ Break\\/(\\w+)/.exec(globalThis.navigator?.userAgent)?.[1];`,
  `const said=(fs?env.SYMBIOTE_BREAK:page??env?.SYMBIOTE_BREAK)??'off';`,
  `const on=new Set(said.split('_').map(Number));`,
  `if(fs){const seen=new Set(),notes=env.SYMBIOTE_BREAK_NOTES;`,
  `return(id)=>{if(notes&&!seen.has(id)){seen.add(id);`,
  `try{fs.appendFileSync(notes,id+'\\t'+(env.SYMBIOTE_BREAK_TEST??'')+'\\n')}catch{}}return on.has(id)}}`,
  `const last=new Map(),loaded=new Set();let fresh=[];`,
  `const tell=(ids)=>page?fetch('${HITS_PATH}',{method:'POST',body:ids+'@'+Date.now(),keepalive:true}).catch(()=>{})`,
  `:console.log('${HITS_PATH} '+ids);`,
  // Again after a while: a page, or a server, may stand there for several tests.
  `const note=(id)=>{const now=Date.now();`,
  `if(now-(last.get(id)??-1e3)<=(page?${PAGE_AGAIN_MS}:${AGAIN_MS}))return false;last.set(id,now);`,
  `if(fresh.push(id)===1)queueMicrotask(()=>{const ids=fresh.join(',');fresh=[];tell(ids)});return true};`,
  `return(id,once)=>{if(on.has(0)&&note(once&&!page?id+'!':id)&&page)once?loaded.add(id):loaded.forEach(note);`,
  `return on.has(id)}})();`,
].join('');

/** The setup file's name, in the folder of the project's Vitest: `vitest` is found from there. */
export const SETUP_NAME = '.symbiote-break-setup.mjs';

/**
 * Runs before each test file: which break is on, as the runner provides it, and with `notes` which
 * test reaches which break. A break reached outside a test, or by tests that run at the same time,
 * belongs to the whole file; so does what a file does as it is loaded, whichever test loads it. `F`
 * says the file, `*` that its tests are not told apart. Outside Node nothing is noted, nor said.
 */
export const SETUP = `import { afterEach, beforeEach, inject } from 'vitest';
const { on = 0, notes } = inject('symbioteBreak') ?? {};
const { env } = process;
env.SYMBIOTE_BREAK = String(on);
if (!notes) {
  delete env.SYMBIOTE_BREAK_NOTES;
  globalThis.${BREAK_SWITCH} = (id) => id === on;
} else {
  const { appendFileSync } = process.getBuiltinModule?.('node:fs') ?? {};
  const file = \`\${notes}/\${process.pid}-\${Math.random().toString(36).slice(2)}.txt\`;
  const write = (line) => {
    try {
      appendFileSync(file, \`\${line}\\n\`);
    } catch {}
  };
  const seen = new Set();
  let test = '';
  let named = false;
  env.SYMBIOTE_BREAK_NOTES = file;
  env.SYMBIOTE_BREAK_TEST = '';
  globalThis.${BREAK_SWITCH} = (id, once) => {
    const line = \`\${id}\\t\${once ? '' : test}\`;
    if (!seen.has(line)) {
      seen.add(line);
      write(line);
    }
    return id === on;
  };
  beforeEach(({ task }) => {
    if (!named) write(\`F\\t\${task.file.id}\`);
    named = true;
    if (task.concurrent) write('*');
    test = env.SYMBIOTE_BREAK_TEST = task.id;
  });
  afterEach(() => {
    test = env.SYMBIOTE_BREAK_TEST = '';
  });
}
`;

/** Two marks a browser run leaves beside its notes: a page came by a server with the door in it, and
 * the server's own command builds the app. */
export const PAGES_NAME = 'pages';
export const BUILDS_NAME = 'builds';

/**
 * Loaded first in every Node program of a browser run (`node --import`): the switch for the servers,
 * and a door in them for what the pages note. A page says its worker in the browser's name. A note is
 * a line `<time>\t<breaks>`, in a file for each worker, `-` for a server that they share; a program's
 * ends with its number. There `12!` says that a break stands in the program from then on: it ran as
 * its file was loaded, or as the program started. `*` is a request: what stands there answers it.
 */
export const DOOR = `import { appendFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
const { env } = process;
const on = new Set((env.SYMBIOTE_BREAK ?? '0').split('_').map(Number));
const notes = env.SYMBIOTE_BREAK_DOOR;
const write = (who, ids, at = 0) => {
  const now = Date.now();
  const time = at <= now && now - at <= ${LATE_MS} ? at : now;
  try {
    appendFileSync(\`\${notes}/\${who}.txt\`, \`\${time}\\t\${ids}\\n\`);
  } catch {}
};
const own = env.TEST_PARALLEL_INDEX ?? '-';
const last = new Map();
const isDue = (what) => {
  const now = Date.now();
  if (now - (last.get(what) ?? 0) <= ${AGAIN_MS}) return false;
  last.set(what, now);
  return true;
};
const isOn = (id, once) => {
  if (notes && isDue(id)) write(own, \`\${id}\${once || !isOn.answers ? '!' : ''}\\t\${process.pid}\`);
  return on.has(id);
};
globalThis.${BREAK_SWITCH} = isOn;
if (notes) {
  const { log } = console;
  console.log = (...said) => {
    const [line] = said;
    const ids = typeof line === 'string' ? line.split('${HITS_PATH} ')[1] : undefined;
    if (ids === undefined) log.apply(console, said);
    else write(own, \`\${ids}\\t\${process.pid}\`);
  };
  let pages = false;
  for (const { prototype } of [http.Server, https.Server]) {
    const { emit } = prototype;
    prototype.emit = function (name, req, res, ...rest) {
      const asks = name === 'request' || name === 'upgrade';
      const who = asks ? / Break\\/\\w+ Worker\\/([\\w-]+)/.exec(req.headers['user-agent'] ?? '')?.[1] : undefined;
      if (who !== undefined && !pages) {
        pages = true;
        try {
          writeFileSync(\`\${notes}/${PAGES_NAME}\`, '');
        } catch {}
      }
      if (who === undefined || req.url !== '${HITS_PATH}') {
        if (asks) {
          isOn.answers = true;
          // Each request may be another test's: what it runs is noted anew.
          last.clear();
          write(who ?? own, \`*\\t\${process.pid}\`);
        }
        return emit.call(this, name, req, res, ...rest);
      }
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        const [ids, at] = body.split('@');
        write(who, ids, Number(at));
        res.writeHead(204).end();
      });
      return true;
    };
  }
}
`;

/** The browser runs' configuration, beside the project's own. */
export const CONFIG_NAME = '.symbiote-break.playwright.config.ts';

/**
 * The project's Playwright configuration, for one run of Symbiote's: the break in the browser's name,
 * also where a test gives it another (`test.use(devices['iPhone 13'])`, a window or a browser of its
 * own), a report to read, no second tries. A server's command does not build again what is built; its
 * last part is the server, whatever it is called. What listens on its port already is not the broken
 * app.
 */
export const playwrightConfig = (
  config: string,
  module = '@playwright/test',
): string => `import { appendFileSync, writeFileSync } from 'node:fs';
import { chromium, test } from '${module}';
import * as own from './${config}';
const found = own.default?.default ?? own.default ?? own;
const { env } = process;
const notes = env.SYMBIOTE_BREAK_DOOR;
// What a worker loads with its test files, all of its tests use.
if (notes && env.TEST_WORKER_INDEX !== undefined) {
  globalThis.${BREAK_SWITCH}.answers = true;
  appendFileSync(\`\${notes}/\${env.TEST_PARALLEL_INDEX}.txt\`, \`\${Date.now()}\\ttests\\t\${process.pid}\\n\`);
}
const limit = Number(env.SYMBIOTE_BREAK_LIMIT ?? 0);
const timed = (ms) => (limit > 0 ? { timeout: Math.min(ms || Infinity, limit) } : {});
const apart = env.SYMBIOTE_BREAK_EACH ? { fullyParallel: true } : {};
const said = \` Break/\${env.SYMBIOTE_BREAK ?? '0'} Worker/\${env.TEST_PARALLEL_INDEX ?? '-'}\`;
const chrome = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36';
const named = (of) => (typeof of?.userAgent !== 'string' || of.userAgent.endsWith(said) ? of : { ...of, userAgent: of.userAgent + said });
const use = (of) => ({ ...named({ ...of, userAgent: of?.userAgent ?? found.use?.userAgent ?? chrome }), trace: 'off', screenshot: 'off', video: 'off' });
const naming = (tests) => {
  const { extend, use } = tests;
  tests.use = (options) => use(named(options));
  tests.extend = (fixtures) => naming(extend(named(fixtures)));
  return tests;
};
naming(test);
const { launch, launchPersistentContext } = chromium;
chromium.launch = async function (options) {
  const browser = await launch.call(this, options);
  const { newContext } = browser;
  browser.newContext = function (options) {
    return newContext.call(this, named(options));
  };
  return browser;
};
chromium.launchPersistentContext = function (folder, options) {
  return launchPersistentContext.call(this, folder, named(options));
};
const other = ({ use: of }) => /firefox|webkit/.test(of?.browserName ?? of?.defaultBrowserType ?? found.use?.browserName ?? '');
const served = (server) => {
  const parts = String(server.command).split('&&');
  const starts = parts.filter((part, i) => i === parts.length - 1 || !/\\bbuild\\b/.test(part));
  if (starts.length < parts.length && notes) writeFileSync(\`\${notes}/${BUILDS_NAME}\`, '');
  const command = env.SYMBIOTE_BREAK_BUILT ? starts.join('&&').trim() : server.command;
  return { ...server, command, reuseExistingServer: false };
};
export default {
  ...found,
  ...timed(found.timeout ?? 30_000),
  ...apart,
  retries: 0,
  forbidOnly: false,
  outputDir: env.SYMBIOTE_BREAK_OUT,
  reporter: [['line'], ['json', { outputFile: env.SYMBIOTE_BREAK_REPORT }]],
  use: use(found.use),
  ...(found.webServer ? { webServer: Array.isArray(found.webServer) ? found.webServer.map(served) : served(found.webServer) } : {}),
  ...(found.projects
    ? { projects: found.projects.filter((p) => !other(p)).map((p) => ({ ...p, ...(p.timeout ? timed(p.timeout) : {}), ...apart, retries: 0, use: use(p.use) })) }
    : {}),
};
`;
