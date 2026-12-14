#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  PROJECTS_DIR, parseJsonl, isMessage, sessionTitle, firstUserMessage, timeSpan,
  fmtBytes, loadRedactEntries, makeRedactor,
} from './common.mjs';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node tools/transcripts/list.mjs [--all] [--project <substring>] [--no-redact]');
  console.log('Default project filter matches folders containing "gm-assignment" or "generalmachines".');
  process.exit(0);
}
const flag = (name) => args.includes(name);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const filter = opt('--project');
const { redact } = makeRedactor(flag('--no-redact') ? [] : loadRedactEntries(), { genericHex: !flag('--no-redact') });

const rows = [];
for (const dir of fs.readdirSync(PROJECTS_DIR)) {
  const full = path.join(PROJECTS_DIR, dir);
  if (!fs.statSync(full).isDirectory()) continue;
  const matches = filter ? dir.includes(filter) : /gm-assignment|generalmachines/i.test(dir);
  if (!flag('--all') && !matches) continue;
  for (const f of fs.readdirSync(full)) {
    if (!f.endsWith('.jsonl')) continue;
    const file = path.join(full, f);
    const { records } = parseJsonl(file);
    const id = path.basename(f, '.jsonl');
    const subDir = path.join(full, id, 'subagents');
    const subagents = fs.existsSync(subDir) ? fs.readdirSync(subDir).filter((n) => n.endsWith('.jsonl')).length : 0;
    const { start, end } = timeSpan(records);
    rows.push({
      project: dir, id, file, title: sessionTitle(file, records), size: fs.statSync(file).size,
      messages: records.filter(isMessage).length, subagents, start, end,
      first: firstUserMessage(records),
    });
  }
}
rows.sort((a, b) => (a.start || '').localeCompare(b.start || ''));

if (!rows.length) { console.log('No sessions found under ' + PROJECTS_DIR); process.exit(0); }
for (const r of rows) {
  const preview = redact(r.first).replace(/\s+/g, ' ').slice(0, 110);
  console.log(`${r.title || '(untitled)'}  [${r.id}]`);
  console.log(`  project:  ${r.project}`);
  console.log(`  time:     ${r.start} -> ${r.end}`);
  console.log(`  size:     ${fmtBytes(r.size)}, ${r.messages} user/assistant records, ${r.subagents} subagent transcript(s)`);
  console.log(`  first:    ${preview}`);
  console.log(`  render:   node tools/transcripts/render.mjs "${r.file}"`);
}
