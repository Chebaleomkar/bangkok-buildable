import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..', '..');
export const PROJECTS_DIR = process.env.CLAUDE_PROJECTS_DIR || path.join(os.homedir(), '.claude', 'projects');
export const REDACT_FILE = path.join(HERE, 'redact.local.txt');

const HEX32 = /(?<![0-9A-Za-z])[0-9a-fA-F]{32}(?![0-9A-Za-z])/g;

const SECRET_SHAPES = [
  ['32-hex string', HEX32],
  ['sk- style API key', /\bsk-[A-Za-z0-9_-]{20,}/g],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}/g],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{10,}/g],
  ['AWS access key id', /\bAKIA[0-9A-Z]{16}\b/g],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}/g],
  ['JWT', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
  ['private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
];

export function parseJsonl(file) {
  const text = fs.readFileSync(file, 'utf8');
  const records = [];
  let bad = 0;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      records.push(JSON.parse(line));
    } catch {
      bad++;
    }
  }
  return { records, bad };
}

export const isMessage = (r) => r.type === 'user' || r.type === 'assistant';

export function userText(r) {
  const c = r.message?.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  return '';
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function patternFor(value) {
  const digits = value.replace(/\D/g, '');
  const looksLikePhone = digits.length >= 7 && /^[+\d\s().-]+$/.test(value);
  if (looksLikePhone) {
    const body = [...digits].map(escapeRe).join('[\\s().-]{0,2}');
    return new RegExp(`\\+?${body}`, 'g');
  }
  return new RegExp(escapeRe(value), 'gi');
}

// Entries are "label=value", one per line in the file, ";" separated in the env var.
// A line without "=" is a bare value labelled "secret".
export function loadRedactEntries() {
  const raw = [];
  if (process.env.TRANSCRIPT_REDACT) raw.push(...process.env.TRANSCRIPT_REDACT.split(/[;\n]/));
  if (fs.existsSync(REDACT_FILE)) raw.push(...fs.readFileSync(REDACT_FILE, 'utf8').split(/\r?\n/));
  const entries = [];
  for (const line of raw) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    const label = eq > 0 ? t.slice(0, eq).trim() : 'secret';
    const value = (eq > 0 ? t.slice(eq + 1) : t).trim();
    if (value.length < 4) continue;
    entries.push({ label, value, re: patternFor(value), count: 0 });
  }
  return entries;
}

export function makeRedactor(entries, { genericHex = true } = {}) {
  const counts = new Map();
  const bump = (label, n) => counts.set(label, (counts.get(label) || 0) + n);
  const redact = (text) => {
    if (typeof text !== 'string' || !text) return text;
    let out = text;
    for (const e of entries) {
      out = out.replace(e.re, () => {
        bump(e.label, 1);
        return `[REDACTED: ${e.label}]`;
      });
    }
    if (genericHex) {
      out = out.replace(HEX32, () => {
        bump('32-hex string', 1);
        return '[REDACTED: 32-hex string]';
      });
    }
    return out;
  };
  return { redact, counts };
}

export function scanForSecrets(text) {
  const found = [];
  for (const [name, re] of SECRET_SHAPES) {
    const n = (text.match(re) || []).length;
    if (n) found.push({ name, count: n });
  }
  return found;
}

export function leftoverEntries(text, entries) {
  return entries.filter((e) => { e.re.lastIndex = 0; return e.re.test(text); }).map((e) => e.label);
}

export function sessionTitle(file, records) {
  const sidecar = path.join(path.dirname(file), path.basename(file, '.jsonl'), 'custom-title.json');
  try {
    return JSON.parse(fs.readFileSync(sidecar, 'utf8')).customTitle;
  } catch {}
  for (let i = records.length - 1; i >= 0; i--) {
    if (records[i].type === 'custom-title' && records[i].customTitle) return records[i].customTitle;
  }
  for (let i = records.length - 1; i >= 0; i--) {
    if (records[i].type === 'ai-title' && records[i].aiTitle) return records[i].aiTitle;
  }
  return null;
}

export function firstUserMessage(records) {
  for (const r of records) {
    if (r.type !== 'user' || r.isMeta) continue;
    const t = userText(r).trim();
    if (t && !t.startsWith('<system-reminder>')) return t;
  }
  return '';
}

export function timeSpan(records) {
  const ts = records.map((r) => r.timestamp).filter(Boolean).sort();
  return { start: ts[0] || null, end: ts[ts.length - 1] || null };
}

export const fmtBytes = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(0) + ' KB');
