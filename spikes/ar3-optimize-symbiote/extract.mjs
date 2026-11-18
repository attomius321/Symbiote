// AR3: every session of Claude Code's transcripts since a date, as compact event lists.
// Read only: ~/.claude/projects/<cwd, every non-alphanumeric as ->/<session>.jsonl and
// <session>/subagents/agent-*.jsonl (+ .meta.json). Usage:
//   node extract.mjs <out.jsonl> <from ISO> <to ISO> <folder prefix>...
// One line per session file: { dir, session, sub, meta, title, events, costState }.
// Events, in file order:
//   ['q', ts, model, effort, input, output, cacheRead, cw5m, cw1h, usd]  a request (once per message id)
//   ['u', toolUseId, name, summary]                                     a tool call the request made
//   ['r', ts, toolUseId, chars, isError]                                 a tool's result, its size
//   ['p', ts, chars, text]                                               a prompt (not a tool result)
//   ['m', ts, chars]  a system reminder Claude Code added;  ['k', ts, type, chars]  an attachment
//   (the request's 11th field: its thinking tokens)
//   ['n', ts, toolUseId, status, exit]  a background job ended (its notification queued)
//   ['c', ts] a compaction;  ['a', ts] an away summary;  ['d', ts, ms] a turn's duration
import { createReadStream, readdirSync, statSync, existsSync, readFileSync, createWriteStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { usd } from './prices.mjs';

const root = join(homedir(), '.claude', 'projects');
const [out, from, to, ...prefixes] = process.argv.slice(2);
const sink = createWriteStream(out);

const textOf = (c) =>
  typeof c === 'string'
    ? c
    : Array.isArray(c)
      ? c.map((x) => (x?.type === 'text' ? x.text : x?.type === 'image' ? '[image]' : '')).join('')
      : '';

/** A tool call in a few words: the command, the file, the pattern, the subagent. */
function summary(name, input = {}) {
  switch (name) {
    case 'Bash':
      return { cmd: String(input.command ?? '').slice(0, 400), chars: String(input.command ?? '').length, bg: !!input.run_in_background };
    case 'Read':
    case 'Edit':
    case 'Write':
    case 'NotebookEdit':
      return { path: input.file_path ?? input.notebook_path ?? '', ...(input.offset ? { offset: input.offset } : {}), ...(input.limit ? { limit: input.limit } : {}), ...(name !== 'Read' ? { chars: String(input.new_string ?? input.content ?? '').length } : {}) };
    case 'Grep':
    case 'Glob':
      return { pattern: String(input.pattern ?? '').slice(0, 120), path: input.path ?? '' };
    case 'Agent':
    case 'Task':
      return { type: input.subagent_type ?? '', model: input.model ?? '', desc: String(input.description ?? '').slice(0, 80), bg: !!input.run_in_background, promptChars: String(input.prompt ?? '').length };
    case 'Skill':
      return { skill: input.skill ?? '' };
    default:
      return {};
  }
}

async function readFile(file) {
  const ev = [];
  const seen = new Set();
  let title = null;
  let costState = null;
  let first = null;
  const rl = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line) continue;
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    const ts = o.timestamp;
    if (o.type === 'custom-title') title = o.customTitle;
    // A background job's end, as Claude Code queued it for the model.
    if (o.type === 'queue-operation' && o.operation === 'enqueue' && /<task-notification>/.test(o.content ?? '')) {
      const id = /<tool-use-id>([^<]+)</.exec(o.content)?.[1];
      if (id && (!ts || (ts >= from && ts <= to))) ev.push(['n', ts, id, /<status>([^<]+)</.exec(o.content)?.[1] ?? '', /exit code (\d+)/.exec(o.content)?.[1] ?? null]);
    }
    if (o.type === 'cost-state') costState = { usd: o.totalCostUSD, ms: o.totalDuration, api: o.totalAPIDuration, tool: o.totalToolDuration, models: Object.keys(o.modelUsage ?? {}) };
    if (ts && (ts < from || ts > to)) continue;
    if (o.type === 'assistant' && o.message?.usage) {
      const id = o.message.id ?? o.uuid;
      const m = o.message.model ?? '?';
      if (!seen.has(id) && m !== '<synthetic>') {
        seen.add(id);
        const u = o.message.usage;
        const cw = u.cache_creation ?? {};
        const w5 = cw.ephemeral_5m_input_tokens ?? 0;
        const w1 = cw.ephemeral_1h_input_tokens ?? Math.max(0, (u.cache_creation_input_tokens ?? 0) - w5);
        const b = { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite5m: w5, cacheWrite1h: w1 };
        const thinking = u.output_tokens_details?.thinking_tokens ?? 0;
        ev.push(['q', ts, m, o.effort ?? null, b.input, b.output, b.cacheRead, w5, w1, +usd(m, b).toFixed(5), thinking]);
      }
      for (const x of o.message.content ?? []) if (x?.type === 'tool_use') ev.push(['u', x.id, x.name, summary(x.name, x.input)]);
    } else if (o.type === 'user') {
      const c = o.message?.content;
      if (Array.isArray(c) && c.some((x) => x?.type === 'tool_result')) {
        for (const x of c) if (x?.type === 'tool_result') ev.push(['r', ts, x.tool_use_id, textOf(x.content).length, !!x.is_error]);
      } else if (o.isMeta) {
        ev.push(['m', ts, textOf(c).length]);
      } else {
        const t = textOf(c);
        if (first === null) first = t.slice(0, 200);
        ev.push(['p', ts, t.length, t.slice(0, 160)]);
      }
      if (o.isCompactSummary) ev.push(['c', ts]);
    } else if (o.type === 'attachment' && o.attachment && o.attachment.type !== 'prompt_snapshot') {
      // What Claude Code adds to the context beside the messages: nested CLAUDE.md files, reminders.
      const a = o.attachment;
      const chars = a.type === 'nested_memory' ? String(a.content?.content ?? '').length : JSON.stringify(a).length;
      ev.push(['k', ts, a.type, chars]);
    } else if (o.type === 'system') {
      if (o.subtype === 'compact_boundary') ev.push(['c', ts]);
      else if (o.subtype === 'away_summary') ev.push(['a', ts]);
      else if (o.subtype === 'turn_duration') ev.push(['d', ts, o.durationMs ?? 0]);
    }
  }
  return { title, costState, first, ev };
}

let files = 0;
for (const dir of readdirSync(root).sort()) {
  if (!prefixes.some((p) => dir.startsWith(p))) continue;
  const full = join(root, dir);
  for (const f of readdirSync(full)) {
    const p = join(full, f);
    if (f.endsWith('.jsonl')) {
      if (statSync(p).mtime.toISOString() < from) continue;
      const r = await readFile(p);
      if (!r.ev.some((e) => e[0] === 'q')) continue;
      sink.write(JSON.stringify({ dir, session: f.slice(0, -6), sub: null, meta: null, ...r }) + '\n');
      files++;
    } else if (statSync(p).isDirectory() && existsSync(join(p, 'subagents'))) {
      for (const s of readdirSync(join(p, 'subagents'))) {
        if (!s.endsWith('.jsonl')) continue;
        const sp = join(p, 'subagents', s);
        if (statSync(sp).mtime.toISOString() < from) continue;
        const metaFile = sp.replace(/\.jsonl$/, '.meta.json');
        let meta = null;
        try {
          meta = JSON.parse(readFileSync(metaFile, 'utf8'));
        } catch {}
        const r = await readFile(sp);
        if (!r.ev.some((e) => e[0] === 'q')) continue;
        sink.write(JSON.stringify({ dir, session: f, sub: s.slice(0, -6), meta, ...r }) + '\n');
        files++;
      }
    }
  }
}
sink.end();
console.log(files, 'session files');
