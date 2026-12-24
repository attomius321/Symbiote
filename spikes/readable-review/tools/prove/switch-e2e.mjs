// The switch in the browser tests: in each node program (Symbiote's server too), and a door for the page's own notes.
import { appendFileSync } from 'node:fs';
import http from 'node:http';
const on = Number(process.env.BREAK ?? 0),
  log = process.env.BREAK_HITS,
  who = process.env.TEST_PARALLEL_INDEX ?? '-',
  last = new Map();
const note = (ids) => {
  const t = Date.now();
  const some = ids.filter((id) => t - (last.get(id) ?? 0) > 700);
  if (!some.length) return;
  for (const id of some) last.set(id, t);
  try {
    appendFileSync(`${log}/hits-${who}.txt`, `${t}\t${some.join(',')}\n`);
  } catch {}
};
globalThis.__m = (id) => {
  if (log) note([id]);
  return id === on;
};
if (log || process.env.BREAK_DOOR) {
  const emit = http.Server.prototype.emit;
  http.Server.prototype.emit = function (name, req, res, ...rest) {
    if (name === 'request' && req.url === '/__hits') {
      let b = '';
      req.on('data', (d) => (b += d));
      req.on('end', () => {
        if (log) {
          const t = Date.now();
          try {
            appendFileSync(`${log}/hits-${who}.txt`, `${t}\t${b}\n`);
          } catch {}
        }
        res.writeHead(204);
        res.end();
      });
      return true;
    }
    return emit.call(this, name, req, res, ...rest);
  };
}
