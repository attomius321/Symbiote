// AR3: what the context costs — each request's dollars charged to what it carried.
// Usage: node context.mjs <sessions.jsonl> <out.json>
// For each main (non-subagent) session, in order:
//   - a request's cache reads are charged to every item already in the context, by its size;
//   - its cache writes to the items added since the previous request;
//   - uncached input over 20,000 tokens is a cache miss (the cache expired or was dropped);
//   - its output to "the model's output".
// An item's size: the first request's context (system prompt, tools, CLAUDE.md, start prompt), a
// prompt's or a tool result's characters / r (r fitted per session from the requests' growth), or
// the model's output tokens. A compaction or a context that shrinks by 30 % starts the items again.
import { readFileSync, writeFileSync } from 'node:fs';
import { toolCategory } from './categories.mjs';
import { price } from './prices.mjs';

const [file, out, only] = process.argv.slice(2);
const keep = only ? new RegExp(only) : null; // e.g. 'Symbiote-worktrees-' for the workspaces' writers
const sessions = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

function promptCategory(text) {
  if (/^You are starting a new/.test(text)) return 'prompt: start';
  if (/^<task-notification>/.test(text)) return 'prompt: background job ended';
  if (/^Symbiote ran the check|^A reviewer with a clean context|^You ended your turn with|^Symbiote merged /.test(text)) return "prompt: Symbiote's message";
  if (/^<agent-message|^\[Subagent hand-back\]/.test(text)) return 'prompt: subagent hand-back';
  if (/^Approved the|^Address this review/.test(text)) return 'prompt: verdict';
  if (/^<command-name>|^<local-command/.test(text)) return 'prompt: slash command';
  return "prompt: the person's";
}

/** chars per token for one session: Σ characters added / Σ tokens the context grew by. */
function fitRatio(ev) {
  let chars = 0;
  let tokens = 0;
  let prev = null;
  let added = 0;
  for (const e of ev) {
    if (e[0] === 'q') {
      const ctx = e[4] + e[6] + e[7] + e[8];
      if (prev && added > 2000) {
        const grew = ctx - prev.ctx - prev.out;
        if (grew > 0) {
          chars += added;
          tokens += grew;
        }
      }
      prev = { ctx, out: e[5] };
      added = 0;
    } else if (e[0] === 'r') added += e[3];
    else if (e[0] === 'p' || e[0] === 'm') added += e[2];
    else if (e[0] === 'k') added += e[3];
  }
  return tokens > 20000 ? chars / tokens : 2.3;
}

const total = {}; // category → { read, write, miss, out, n, tokens }
const perDir = {};
const misses = [];
const ratios = [];
const add = (acc, cat, k, v) => {
  const t = (acc[cat] ??= { read: 0, write: 0, miss: 0, out: 0, n: 0, tokens: 0 });
  t[k] += v;
};

for (const s of sessions) {
  if (s.sub || (keep && !keep.test(s.dir))) continue;
  const r = fitRatio(s.ev);
  ratios.push(r);
  const tools = {};
  let items = []; // [category, tokens]
  let fresh = []; // added since the previous request
  let prev = null;
  let prevTs = null;
  const dirAcc = (perDir[s.dir] ??= {});
  for (const e of s.ev) {
    if (e[0] === 'u') {
      tools[e[1]] = [e[2], e[3]];
      if (prev && (e[2] === 'Edit' || e[2] === 'Write')) prev.written += e[3].chars ?? 0;
    }
    else if (e[0] === 'r') {
      const [name, sum] = tools[e[2]] ?? ['?', {}];
      const cat = toolCategory(name, sum);
      fresh.push([cat, e[3] / r]);
      add(total, cat, 'n', 1);
      add(total, cat, 'tokens', e[3] / r);
    } else if (e[0] === 'p') fresh.push([promptCategory(e[3]), e[2] / r]);
    else if (e[0] === 'm') fresh.push(['system reminders', e[2] / r]);
    else if (e[0] === 'k') fresh.push([e[2] === 'nested_memory' ? 'nested CLAUDE.md files' : 'attachments (reminders, listings)', e[3] / r]);
    else if (e[0] === 'c') {
      items = [];
      fresh = [];
      prev = null;
    } else if (e[0] === 'q') {
      const [, ts, model, , input, output, cacheRead, w5, w1] = e;
      const p = price(model);
      if (!p) continue;
      const ctx = input + cacheRead + w5 + w1;
      if (!prev || ctx < prev.ctx * 0.7) {
        // The first request, or after a compaction or clearing: one item for everything carried.
        items = [[prev ? 'after a compaction' : 'start: system, tools, CLAUDE.md, start prompt', ctx]];
        fresh = [];
        const cost = (cacheRead * p.cacheRead + w5 * p.input * 1.25 + w1 * p.input * 2 + input * p.input) / 1e6;
        add(total, items[0][0], 'write', cost);
        add(dirAcc, items[0][0], 'write', cost);
      } else {
        if (prev.out) {
          // The previous request's output stays in the context: its thinking, the file contents it
          // wrote (Edit/Write inputs), and the rest (text, commands, other tool inputs).
          const written = Math.min(prev.out - prev.thinking, prev.written / r);
          if (prev.thinking) fresh.push(["the model's output kept: thinking", prev.thinking]);
          if (written > 0) fresh.push(["the model's output kept: file contents written", written]);
          const rest = prev.out - prev.thinking - Math.max(0, written);
          if (rest > 0) fresh.push(["the model's output kept: text and commands", rest]);
        }
        // reads: over the items before this request's new ones
        const readUsd = (cacheRead * p.cacheRead) / 1e6;
        const sumOld = items.reduce((a, x) => a + x[1], 0) || 1;
        for (const [cat, tok] of items) {
          add(total, cat, 'read', (readUsd * tok) / sumOld);
          add(dirAcc, cat, 'read', (readUsd * tok) / sumOld);
        }
        const writeUsd = (w5 * p.input * 1.25 + w1 * p.input * 2) / 1e6;
        const sumNew = fresh.reduce((a, x) => a + x[1], 0) || 1;
        for (const [cat, tok] of fresh) {
          add(total, cat, 'write', (writeUsd * tok) / sumNew);
          add(dirAcc, cat, 'write', (writeUsd * tok) / sumNew);
        }
        if (input > 20000) {
          const missUsd = (input * p.input) / 1e6;
          add(total, 'cache miss (input not cached)', 'miss', missUsd);
          add(dirAcc, 'cache miss (input not cached)', 'miss', missUsd);
          misses.push({ dir: s.dir, at: ts, input, gapMin: prevTs ? (Date.parse(ts) - Date.parse(prevTs)) / 6e4 : null, usd: missUsd, nextWrite: null });
        } else if (input) {
          const u = (input * p.input) / 1e6;
          for (const [cat, tok] of fresh) add(total, cat, 'write', (u * tok) / sumNew);
        }
        items.push(...fresh);
        fresh = [];
      }
      const outUsd = (output * p.output) / 1e6;
      add(total, "the model's output (generated)", 'out', outUsd);
      add(dirAcc, "the model's output (generated)", 'out', outUsd);
      prev = { ctx, out: output, thinking: e[10] ?? 0, written: 0 };
      prevTs = ts;
    }
  }
}

const rows = Object.entries(total)
  .map(([cat, t]) => ({ cat, usd: +(t.read + t.write + t.miss + t.out).toFixed(2), read: +t.read.toFixed(2), write: +t.write.toFixed(2), miss: +t.miss.toFixed(2), out: +t.out.toFixed(2), n: t.n, ktokens: Math.round(t.tokens / 1000) }))
  .sort((a, b) => b.usd - a.usd);
ratios.sort((a, b) => a - b);
writeFileSync(out, JSON.stringify({ rows, perDir, misses, ratioMedian: ratios[ratios.length >> 1] }, null, 1));
const sum = rows.reduce((a, x) => a + x.usd, 0);
console.log('total $', sum.toFixed(0), 'chars/token median', ratios[ratios.length >> 1].toFixed(2));
for (const x of rows) console.log(String(x.usd.toFixed(0)).padStart(6), (((100 * x.usd) / sum).toFixed(1) + '%').padStart(6), String(x.n).padStart(6), String(x.ktokens).padStart(7) + 'k', x.cat);
