#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  REPO_ROOT, parseJsonl, isMessage, sessionTitle, timeSpan, fmtBytes,
  loadRedactEntries, makeRedactor, scanForSecrets, leftoverEntries,
} from './common.mjs';

const USAGE = `Usage: node tools/transcripts/render.mjs <session.jsonl> [options]
  --no-redact        keep everything verbatim (redaction is ON by default)
  --redact           accepted for clarity, same as the default
  --full-harness     also render bookkeeping records (api requests, snapshots) as raw JSON
  --out <dir>        output directory (default: <repo>/transcripts-out)
  --collapse <n>     collapse tool calls, tool results and injected context longer than n chars (default 1500)`;

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const input = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out' && args[i - 1] !== '--collapse');
if (!input || flag('--help')) { console.log(USAGE); process.exit(input ? 0 : 1); }
if (flag('--no-redact') && flag('--redact')) { console.error('Pick one of --redact and --no-redact.'); process.exit(1); }

const REDACT_ON = !flag('--no-redact');
const FULL = flag('--full-harness');
const COLLAPSE = Number(opt('--collapse', 1500));
const OUT_DIR = path.resolve(opt('--out', path.join(REPO_ROOT, 'transcripts-out')));

const entries = REDACT_ON ? loadRedactEntries() : [];
const { redact, counts: redactCounts } = makeRedactor(entries, { genericHex: REDACT_ON });
const R = (s) => redact(String(s ?? ''));

const { records, bad } = parseJsonl(input);
if (bad) console.warn(`warning: ${bad} unparseable line(s) skipped`);

const ENVELOPE = new Set(['parentUuid', 'isSidechain', 'userType', 'entrypoint', 'cwd', 'sessionId', 'session_id', 'version', 'gitBranch', 'uuid', 'timestamp']);
const BOOKKEEPING = new Set([
  'file-history-snapshot', 'file-history-delta', 'last-prompt', 'mode', 'permission-mode', 'session-owner',
  'bridge-session', 'api-request', 'api-request-blob', 'api-request-route', 'api-request-shape', 'atis-latch',
  'ai-title', 'tools-used', 'custom-title', 'agent-name', 'cost-state',
]);

const toolNames = new Map();
for (const r of records) {
  if (r.type !== 'assistant' || !Array.isArray(r.message?.content)) continue;
  for (const b of r.message.content) if (b.id && (b.type === 'tool_use' || b.type === 'server_tool_use')) toolNames.set(b.id, b.name);
}

// ---- intermediate representation ----
const text = (s) => ({ k: 'text', s: R(s) });
const code = (s) => ({ k: 'code', s: R(s) });
const note = (s) => ({ k: 'note', s: R(s) });
const image = (mediaType, data) => ({ k: 'img', mediaType, data });
const details = (summary, parts, open = false) => ({ k: 'details', summary: R(summary), parts, open });
const json = (v) => code(JSON.stringify(v, null, 2));
const preview = (s) => R(s).replace(/\s+/g, ' ').trim().slice(0, 100);
const size = (s) => `${s.length} chars, ${s.split('\n').length} lines`;
const withCollapse = (label, s) => (s.length > COLLAPSE ? details(`${label}: ${preview(s)} (${size(s)})`, [code(s)]) : code(s));

function stripEnvelope(r) {
  const o = {};
  for (const [k, v] of Object.entries(r)) if (!ENVELOPE.has(k)) o[k] = v;
  return o;
}

function callPart(b) {
  const fields = Object.entries(b.input ?? {}).map(([key, v]) => (
    typeof v === 'string'
      ? { key, value: R(v), kind: v.includes('\n') || v.length > 120 ? 'block' : 'inline' }
      : { key, value: R(JSON.stringify(v, null, 2)), kind: 'block' }
  ));
  const total = fields.reduce((n, f) => n + f.value.length, 0);
  return { k: 'call', name: R(b.name), id: R(b.id), server: b.type === 'server_tool_use', fields, total, collapse: total > COLLAPSE };
}

function resultPart(b) {
  const parts = [];
  const c = b.content;
  if (typeof c === 'string') parts.push(c.length > COLLAPSE ? details(`output: ${preview(c)} (${size(c)})`, [code(c)]) : code(c));
  else if (Array.isArray(c)) {
    for (const x of c) {
      if (x.type === 'text') parts.push(x.text.length > COLLAPSE ? details(`output: ${preview(x.text)} (${size(x.text)})`, [code(x.text)]) : code(x.text));
      else if (x.type === 'image' && x.source?.data) parts.push(image(x.source.media_type, x.source.data));
      else if (x.type === 'tool_reference') parts.push(note(`[tool_reference: ${x.tool_name}]`));
      else parts.push(json(x));
    }
  } else if (c != null) parts.push(json(c));
  if (!parts.length) parts.push(note('[empty result]'));
  return { k: 'result', name: R(toolNames.get(b.tool_use_id) ?? 'unknown tool'), id: R(b.tool_use_id), isError: !!b.is_error, parts };
}

function blockParts(content, { collapseText = false, label = 'text' } = {}) {
  if (typeof content === 'string') return [collapseText ? withCollapse(label, content) : text(content)];
  const out = [];
  for (const b of content ?? []) {
    switch (b.type) {
      case 'text': out.push(collapseText ? withCollapse(label, b.text) : text(b.text)); break;
      case 'thinking':
        out.push(b.thinking ? details('thinking', [text(b.thinking)]) : note('[thinking block: text not stored in the transcript, signature only]'));
        break;
      case 'redacted_thinking': out.push(note('[redacted thinking block]')); break;
      case 'tool_use': case 'server_tool_use': out.push(callPart(b)); break;
      case 'tool_result': out.push(resultPart(b)); break;
      case 'advisor_tool_result': out.push(details('advisor result (encrypted or redacted by the API)', [json(b.content)])); break;
      case 'image':
        if (b.source?.data) out.push(image(b.source.media_type, b.source.data));
        else out.push(json(b));
        break;
      default: out.push(details(`unrecognised block: ${b.type}`, [json(b)]));
    }
  }
  return out;
}

const COUNTS = { msg: 0, call: 0, result: 0, events: 0 };
const omitted = new Map();
const rendered = [];

for (const r of records) {
  const time = r.timestamp ?? null;
  if (isMessage(r)) {
    COUNTS.msg++;
    const content = r.message?.content;
    if (r.type === 'user') {
      const toolOnly = Array.isArray(content) && content.length && content.every((b) => b.type === 'tool_result');
      const role = toolOnly ? 'tool result' : r.isMeta ? 'user (harness-injected)' : 'user';
      rendered.push({ msg: COUNTS.msg, role, cls: toolOnly ? 'result' : r.isMeta ? 'meta' : 'user', time, parts: blockParts(content, { collapseText: !!r.isMeta, label: 'injected text' }), side: r.isSidechain });
    } else {
      rendered.push({ msg: COUNTS.msg, role: 'assistant', cls: 'assistant', time, model: r.message?.model, parts: blockParts(content), side: r.isSidechain });
    }
    continue;
  }
  if (r.type === 'attachment') {
    const a = r.attachment ?? {};
    COUNTS.events++;
    if (a.type === 'queued_command') {
      const from = a.origin?.name ? ` from ${a.origin.name}` : '';
      rendered.push({ role: `queued prompt delivered${from}`, cls: 'queued', time, parts: [withCollapse('prompt', String(a.prompt ?? '')), details('origin', [json(a.origin ?? {})])], event: true });
    } else if (Array.isArray(r.rendered) && r.rendered.length) {
      const body = r.rendered.map((x) => x.content).join('\n\n');
      rendered.push({ role: `attachment: ${a.type} (${r.renderedRole ?? 'system'})`, cls: 'attach', time, parts: [withCollapse('context', body)], event: true });
    } else {
      const raw = JSON.stringify(a);
      rendered.push({ role: `attachment: ${a.type}`, cls: 'attach', time, parts: [note(`payload not rendered (${raw.length} chars JSON). Use --full-harness for the raw record.`), ...(FULL ? [details('raw record', [json(stripEnvelope(r))])] : [])], event: true });
    }
    continue;
  }
  if (r.type === 'system') {
    COUNTS.events++;
    const body = typeof r.content === 'string' ? r.content : null;
    rendered.push({ role: `system: ${r.subtype ?? 'event'}`, cls: 'system', time, parts: body ? [withCollapse('content', body), details('raw record', [json(stripEnvelope(r))])] : [details('raw record', [json(stripEnvelope(r))])], event: true });
    continue;
  }
  if (r.type === 'queue-operation') {
    COUNTS.events++;
    rendered.push({ role: `queue ${r.operation ?? ''}`.trim(), cls: 'queued', time, parts: r.content ? [withCollapse('queued content', String(r.content))] : [note('[no content]')], event: true });
    continue;
  }
  if (BOOKKEEPING.has(r.type)) {
    omitted.set(r.type, (omitted.get(r.type) ?? 0) + 1);
    if (FULL) { COUNTS.events++; rendered.push({ role: `raw: ${r.type}`, cls: 'attach', time, parts: [details('raw record', [json(r)])], event: true }); }
    continue;
  }
  COUNTS.events++;
  rendered.push({ role: `record: ${r.type}`, cls: 'system', time, parts: [details('raw record', [json(stripEnvelope(r))])], event: true });
}

// ---- emitters ----
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtTime = (t) => (t ? t.replace('T', ' ').replace(/\.\d+Z$/, 'Z') : '');

const CSS = `
:root{--ink:#1d1f23;--muted:#6b7280;--line:#e3e5e8;--bg:#fafaf8;--user:#2563eb;--asst:#374151;--tool:#b45309;--res:#6b7280}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:980px;margin:0 auto;padding:32px 20px 80px}
h1{font-size:22px;margin:0 0 6px}.meta{color:var(--muted);font-size:13px}
.banner{background:#fff7e6;border:1px solid #f0d9a8;border-radius:6px;padding:12px 14px;margin:16px 0;font-size:13.5px}
.banner.off{background:#fdecec;border-color:#f3b8b8}
table{border-collapse:collapse;font-size:13px;margin:8px 0}td,th{border:1px solid var(--line);padding:3px 8px;text-align:left}
article,aside{background:#fff;border:1px solid var(--line);border-left:4px solid var(--asst);border-radius:6px;margin:14px 0;padding:10px 14px}
article.user{border-left-color:var(--user)}article.meta,aside{border-left-color:#c4c7cc;background:#f6f6f4}
article.result{border-left-color:var(--res);background:#fcfcfb}
.hd{display:flex;gap:10px;align-items:baseline;font-size:12px;color:var(--muted);margin-bottom:6px}
.role{font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:var(--asst)}.user .role{color:var(--user)}.result .role{color:var(--res)}
pre{margin:6px 0;white-space:pre-wrap;word-break:break-word;font:13px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace}
pre.txt{font:15px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
pre.code{background:#f3f4f2;border:1px solid var(--line);border-radius:4px;padding:8px 10px}
.call,.res{border:1px solid #ecd9bd;border-left:3px solid var(--tool);background:#fffdf8;border-radius:4px;padding:6px 10px;margin:8px 0}
.res{border-color:var(--line);border-left-color:var(--res);background:#fbfbfa}
.call .k{font:12px ui-monospace,Consolas,monospace;color:var(--tool)}
.call>.ph,.res>.ph,summary{font-size:12.5px;color:var(--muted)}.ph b{color:var(--ink);font-family:ui-monospace,Consolas,monospace}
details{margin:6px 0}summary{cursor:pointer}.note{color:var(--muted);font-style:italic;font-size:13px;margin:4px 0}
.err{color:#b91c1c}img{max-width:100%;border:1px solid var(--line);border-radius:4px}
aside .role{font-weight:600;color:var(--muted)}`;

const htmlParts = (parts) => parts.map(htmlPart).join('');
function htmlPart(p) {
  switch (p.k) {
    case 'text': return `<pre class="txt">${esc(p.s)}</pre>`;
    case 'code': return `<pre class="code">${esc(p.s)}</pre>`;
    case 'note': return `<div class="note">${esc(p.s)}</div>`;
    case 'img': return `<img alt="embedded image" src="data:${esc(p.mediaType ?? 'image/png')};base64,${p.data}">`;
    case 'details': return `<details${p.open ? ' open' : ''}><summary>${esc(p.summary)}</summary>${htmlParts(p.parts)}</details>`;
    case 'call': {
      const head = `<div class="ph">${p.server ? 'SERVER TOOL CALL' : 'TOOL CALL'} <b>${esc(p.name)}</b> <span>${esc(p.id)}</span></div>`;
      const body = p.fields.map((f) => (f.kind === 'inline'
        ? `<div><span class="k">${esc(f.key)}:</span> ${esc(f.value)}</div>`
        : `<div><span class="k">${esc(f.key)}:</span><pre class="code">${esc(f.value)}</pre></div>`)).join('');
      const inner = p.collapse
        ? `<details><summary>${head.replace(/<\/?div[^>]*>/g, '')} (${p.total} chars)</summary>${body}</details>`
        : head + body;
      return `<div class="call" data-part="call">${inner}</div>`;
    }
    case 'result':
      return `<div class="res" data-part="result"><div class="ph">TOOL RESULT <b>${esc(p.name)}</b> <span>${esc(p.id)}</span>${p.isError ? ' <span class="err">ERROR</span>' : ''}</div>${htmlParts(p.parts)}</div>`;
    default: return '';
  }
}

function htmlEntry(e) {
  const when = e.time ? `<span title="${esc(e.time)}">${esc(fmtTime(e.time))}</span>` : '';
  if (e.event) {
    return `<aside class="event ${e.cls}"><details><summary><span class="role">${esc(e.role)}</span> ${when}</summary>${htmlParts(e.parts)}</details></aside>`;
  }
  const model = e.model ? ` <span>${esc(e.model)}</span>` : '';
  const side = e.side ? ' <span>(subagent)</span>' : '';
  return `<article class="msg ${e.cls}" id="m${e.msg}" data-msg="${e.msg}"><div class="hd"><span>#${e.msg}</span><span class="role">${esc(e.role)}</span>${when}${model}${side}</div>${htmlParts(e.parts)}</article>`;
}

// markdown: all content sits in fenced blocks so raw text is never interpreted
const fence = (s) => {
  const runs = s.match(/`+/g) ?? [];
  return '`'.repeat(Math.max(3, ...runs.map((x) => x.length + 1)));
};
const mdBlock = (s) => { const f = fence(s); return `${f}text\n${s}\n${f}\n`; };
const mdParts = (parts) => parts.map(mdPart).join('\n');
function mdPart(p) {
  switch (p.k) {
    case 'text': case 'code': return mdBlock(p.s);
    case 'note': return `_${p.s}_\n`;
    case 'img': return `_[embedded image, ${p.mediaType ?? 'unknown type'}, ${p.data.length} base64 chars; shown in the HTML variant only]_\n`;
    case 'details': return `<details><summary>${esc(p.summary)}</summary>\n\n${mdParts(p.parts)}\n</details>\n`;
    case 'call': {
      const body = p.fields.map((f) => `**${f.key}:**\n${mdBlock(f.value)}`).join('\n');
      const head = `${p.server ? 'SERVER TOOL CALL' : 'TOOL CALL'} \`${p.name}\` (${p.id})`;
      const inner = p.collapse ? `<details><summary>${esc(head)}, ${p.total} chars</summary>\n\n${body}\n</details>` : `**${head}**\n\n${body}`;
      return `<!-- call ${p.id} -->\n${inner}\n`;
    }
    case 'result':
      return `<!-- result ${p.id} -->\n**TOOL RESULT** \`${p.name}\` (${p.id})${p.isError ? ' **ERROR**' : ''}\n\n${mdParts(p.parts)}\n`;
    default: return '';
  }
}
function mdEntry(e) {
  const when = e.time ? ` · ${fmtTime(e.time)}` : '';
  if (e.event) return `<details><summary><em>${esc(e.role)}</em>${when}</summary>\n\n${mdParts(e.parts)}\n</details>\n`;
  const model = e.model ? ` · ${e.model}` : '';
  return `<!-- msg:${e.msg}:${e.role} -->\n### [${e.msg}] ${e.role.toUpperCase()}${when}${model}${e.side ? ' (subagent)' : ''}\n\n${mdParts(e.parts)}\n`;
}

// ---- header ----
const title = sessionTitle(input, records) ?? path.basename(input, '.jsonl');
const sessionId = path.basename(input, '.jsonl');
const { start, end } = timeSpan(records);
const cwd = records.find((r) => r.cwd)?.cwd ?? 'unknown';
const typeCounts = {};
for (const r of records) typeCounts[r.type] = (typeCounts[r.type] ?? 0) + 1;

const redactionLines = REDACT_ON
  ? [
      'Redaction: ON. This file is a verbatim rendering of the session transcript with the exceptions below.',
      `Configured exact strings: ${entries.length ? entries.map((e) => e.label).join(', ') : 'none (no TRANSCRIPT_REDACT env var and no redact.local.txt)'}. Any standalone 32-character hex string is also replaced, because the assignment access key has that shape.`,
      `Replaced in this file: ${redactCounts.size ? [...redactCounts].map(([l, n]) => `${l} x${n}`).join(', ') : 'nothing'}.`,
      'Why: the transcript contains credentials and personal contact details that should not be published. Each replacement is a bracketed REDACTED tag naming what it replaced. Nothing else was edited.',
    ]
  : ['Redaction: OFF. This file is verbatim and may contain the assignment access key, phone number and other secrets. Do not publish it.'];
const imageCount = (JSON.stringify(rendered).match(/"k":"img"/g) ?? []).length;
if (imageCount) redactionLines.push(`${imageCount} embedded image(s) are shown as stored in the HTML file and cannot be redacted. Review them before publishing.`);
const omittedLine = omitted.size
  ? `Bookkeeping records not rendered (no conversational content): ${[...omitted].map(([t, n]) => `${t} x${n}`).join(', ')}. Pass --full-harness to include them.`
  : 'No bookkeeping records were omitted.';
const metaLines = [
  `Session id: ${sessionId}`,
  `Source file: ${path.basename(input)} (${fmtBytes(fs.statSync(input).size)}), working directory ${cwd}`,
  `Time span (UTC): ${start ?? '?'} to ${end ?? '?'}`,
  `Messages rendered: ${COUNTS.msg} (user ${typeCounts.user ?? 0}, assistant ${typeCounts.assistant ?? 0}), in file order. Context and system events rendered: ${COUNTS.events}.`,
  `Collapsed sections hold the full text. Threshold ${COLLAPSE} characters.`,
];

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(R(title))} - transcript</title><style>${CSS}</style></head><body><main>
<h1>${esc(R(title))}</h1>
<div class="meta">${metaLines.map((l) => esc(R(l))).join('<br>')}</div>
<div class="banner${REDACT_ON ? '' : ' off'}">${redactionLines.map((l) => esc(l)).join('<br>')}<br>${esc(omittedLine)}</div>
${rendered.map(htmlEntry).join('\n')}
</main></body></html>
`;

const md = `# ${R(title)}

${metaLines.map((l) => R(l)).join('  \n')}

> ${redactionLines.join('  \n> ')}  
> ${omittedLine}

All message text sits in fenced blocks so it is shown exactly as stored.

---

${rendered.map(mdEntry).join('\n')}`;

// ---- safety checks before writing ----
let failed = false;
if (REDACT_ON) {
  for (const [name, out] of [['html', html], ['md', md]]) {
    const left = leftoverEntries(out, entries);
    if (left.length) { console.error(`REFUSING TO WRITE: ${name} still contains configured redact string(s): ${left.join(', ')}`); failed = true; }
  }
}
if (failed) process.exit(2);

fs.mkdirSync(OUT_DIR, { recursive: true });
const slug = `${(title).replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 40)}-${sessionId.slice(0, 8)}${REDACT_ON ? '' : '.UNREDACTED'}`;
const htmlPath = path.join(OUT_DIR, `${slug}.html`);
const mdPath = path.join(OUT_DIR, `${slug}.md`);
fs.writeFileSync(htmlPath, html);
fs.writeFileSync(mdPath, md);

// ---- verify by reading the written files back ----
const jsonlMsgs = records.filter(isMessage).length;
const jsonlCalls = records.filter(isMessage).reduce((n, r) => n + (Array.isArray(r.message?.content) ? r.message.content.filter((b) => b.type === 'tool_use' || b.type === 'server_tool_use').length : 0), 0);
const jsonlResults = records.filter(isMessage).reduce((n, r) => n + (r.type === 'user' && Array.isArray(r.message?.content) ? r.message.content.filter((b) => b.type === 'tool_result').length : 0), 0);
const readHtml = fs.readFileSync(htmlPath, 'utf8');
const readMd = fs.readFileSync(mdPath, 'utf8');
const htmlMsgs = (readHtml.match(/<article class="msg /g) ?? []).length;
const mdMarks = [...readMd.matchAll(/^<!-- msg:(\d+):/gm)].map((m) => Number(m[1]));
const mdSequential = mdMarks.every((n, i) => n === i + 1);
const htmlCalls = (readHtml.match(/data-part="call"/g) ?? []).length;
const htmlResults = (readHtml.match(/data-part="result"/g) ?? []).length;
const mdCalls = (readMd.match(/^<!-- call /gm) ?? []).length;
const mdResults = (readMd.match(/^<!-- result /gm) ?? []).length;

console.log(`wrote ${htmlPath} (${fmtBytes(readHtml.length)})`);
console.log(`wrote ${mdPath} (${fmtBytes(readMd.length)})`);
console.log(`JSONL user+assistant records: ${jsonlMsgs} | HTML messages: ${htmlMsgs} | MD messages: ${mdMarks.length} (sequence ${mdSequential ? 'ok' : 'BROKEN'})`);
console.log(`JSONL tool calls: ${jsonlCalls} | HTML: ${htmlCalls} | MD: ${mdCalls}`);
console.log(`JSONL tool results: ${jsonlResults} | HTML: ${htmlResults} | MD: ${mdResults}`);
const ok = jsonlMsgs === htmlMsgs && jsonlMsgs === mdMarks.length && mdSequential
  && jsonlCalls === htmlCalls && jsonlCalls === mdCalls && jsonlResults === htmlResults && jsonlResults === mdResults;
console.log(ok ? 'counts: MATCH' : 'counts: MISMATCH');
if (REDACT_ON) console.log(`redacted: ${redactCounts.size ? [...redactCounts].map(([l, n]) => `${l} x${n}`).join(', ') : 'nothing'}; configured exact strings: ${entries.length}`);
if (REDACT_ON && !entries.length) console.warn('warning: no exact redact strings configured. Only generic 32-hex redaction ran. See README.');

for (const [name, out] of [['html', readHtml], ['md', readMd]]) {
  const found = scanForSecrets(out.replace(/src="data:[^"]*"/g, 'src=""'));
  if (found.length) console.warn(`WARNING ${name}: secret-shaped strings remain: ${found.map((f) => `${f.name} x${f.count}`).join(', ')}`);
  else console.log(`scan ${name}: no secret-shaped strings`);
}
process.exit(ok ? 0 : 3);
