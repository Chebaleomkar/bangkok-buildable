#!/usr/bin/env node
// Checks every link in research/rules.json ("links" arrays) and writes a table.
// No dependencies. Needs Node 18+ (global fetch, TextDecoder).
//
//   node research/check-links.mjs                       print the table
//   node research/check-links.mjs --out research/link-check.md
//   node research/check-links.mjs --rules path/to/rules.json
//   node research/check-links.mjs --url <url> [--url <url> ...]   check ad-hoc URLs only
//
// Each distinct address is fetched once (the #fragment is not sent to servers):
//   1. HEAD, following up to 8 redirects by hand.
//   2. If HEAD is refused or gives no type, a GET with "Range: bytes=0-4095".
//   3. PDF: first bytes must be "%PDF-"; the whole file is then fetched once to count pages
//      (best effort: counts "/Type /Page" objects and "/Count" entries).
//   4. HTML: the page text is kept (decoded using the declared charset) so clause text can be found.
// Each link is then judged on its fragment:
//   #page=N            N must not be past the last page.
//   #:~:text=<phrase>  the decoded phrase must occur in the page text (a "text fragment":
//                      Chrome, Edge and Safari scroll to and highlight that clause).
// Flags: status not 200/206; type not PDF/HTML; redirect to a homepage or login page; a
// Cloudflare "Attention Required" page; an archive link that is not a web.archive.org snapshot of
// the same address as another link in the rule; an archive whose page count differs from the
// live copy. A network or Cloudflare block on a government host is BLOCKED, and counts as
// acceptable only when the same rule has an archive link that passed.

import { readFileSync, writeFileSync } from "node:fs";
import https from "node:https";
import http from "node:http";
import { inflateSync } from "node:zlib";

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const rulesPath = opt("--rules") ?? new URL("./rules.json", import.meta.url);
const outPath = opt("--out");
const adhoc = args.flatMap((a, i) => (a === "--url" ? [args[i + 1]] : []));

const UA = "Mozilla/5.0 (compatible; rule-link-check/1.0)";
const TIMEOUT_MS = 120000;
const GOV_HOSTS = /\.go\.th$/;

const stripFragment = (u) => { const i = u.indexOf("#"); return i < 0 ? u : u.slice(0, i); };
const fragmentOf = (u) => { const i = u.indexOf("#"); return i < 0 ? "" : u.slice(i + 1); };
const fragmentPage = (f) => { const m = /(?:^|&)page=(\d+)/.exec(f); return m ? Number(m[1]) : null; };
const fragmentText = (f) => {
  const m = /:~:text=([^&]+)/.exec(f);
  if (!m) return null;
  try { return decodeURIComponent(m[1].split(",")[0]); } catch { return null; }
};
const squash = (s) => s.replace(/[\s ​]+/g, "");
// "same address" ignoring scheme, "www.", fragment and %-encoding case
const sameAddress = (a, b) => {
  const n = (u) => { try { const x = new URL(stripFragment(u)); return x.hostname.replace(/^www\./, "") + decodeURI(x.pathname) + x.search; } catch { return u; } };
  return n(a) === n(b);
};

// web.archive.org rate-limits (HTTP 429): send its requests one at a time, with a pause, and
// retry with a growing wait.
let archiveQueue = Promise.resolve();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Uses node:https rather than fetch(): web.archive.org answers 429 to Node's built-in fetch
// but not to node:https.
function rawHop(url, method, extra) {
  const u = new URL(url);
  const mod = u.protocol === "http:" ? http : https;
  return new Promise((resolve, reject) => {
    const req = mod.request(u, { method, headers: { "user-agent": UA, accept: "*/*", ...extra } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({
        status: res.statusCode,
        headers: { get: (k) => { const v = res.headers[k.toLowerCase()]; return v === undefined ? null : Array.isArray(v) ? v.join(", ") : v; } },
        arrayBuffer: async () => { const b = Buffer.concat(chunks); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); },
      }));
      res.on("error", reject);
      if (method === "HEAD") res.resume();
    });
    req.setTimeout(TIMEOUT_MS, () => req.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })));
    req.on("error", (e) => reject(Object.assign(new Error(e.message), { cause: e })));
    req.end();
  });
}
async function hop(url, method, extra = {}) {
  if (new URL(url).hostname !== "web.archive.org") return rawHop(url, method, extra);
  const run = async () => {
    for (let attempt = 0; ; attempt++) {
      await sleep(1500);
      const res = await rawHop(url, method, extra);
      if ((res.status === 429 || res.status === 503) && attempt < 5) { await sleep(15000 * (attempt + 1)); continue; }
      return res;
    }
  };
  const p = archiveQueue.then(run, run);
  archiveQueue = p.catch(() => {});
  return p;
}

async function follow(startUrl, method, extra) {
  const chain = [];
  let url = startUrl;
  for (let n = 0; n < 9; n++) {
    const res = await hop(url, method, extra);
    chain.push(res.status);
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) { url = new URL(loc, url).href; continue; }
    return { res, url, chain };
  }
  throw new Error("too many redirects");
}

const isCloudflare = (body, res) =>
  res.headers.get("cf-mitigated") === "challenge" ||
  /Attention Required|Just a moment\.\.\.|cf-browser-verification|Enable JavaScript and cookies/i.test(body);

function htmlText(buf, contentType) {
  let cs = /charset=([\w-]+)/i.exec(contentType ?? "")?.[1];
  if (!cs) cs = /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.subarray(0, 4096).toString("latin1"))?.[1] ?? "utf-8";
  let html;
  try { html = new TextDecoder(cs).decode(buf); } catch { html = buf.toString("utf8"); }
  return html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ");
}


// Best-effort page count without a PDF library: the largest /Count on a /Type /Pages node, or the
// number of /Type /Page objects. Newer PDFs keep these inside compressed "object streams", so those
// are inflated first.
function pdfPageCount(buf) {
  let text = buf.toString("latin1");
  const extra = [];
  for (const m of text.matchAll(/\/Type\s*\/ObjStm/g)) {
    const s0 = text.indexOf("stream", m.index);
    if (s0 < 0) continue;
    let start = s0 + 6; if (text[start] === "\r") start++; if (text[start] === "\n") start++;
    const end = text.indexOf("endstream", start);
    if (end < 0) continue;
    try { extra.push(inflateSync(buf.subarray(start, end)).toString("latin1")); } catch { /* not Flate */ }
  }
  text += "\n" + extra.join("\n");
  const kids = (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  const counts = [...text.matchAll(/\/Type\s*\/Pages[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages/g)].map((m) => Number(m[1] ?? m[2]));
  const declared = counts.length ? Math.max(...counts) : [...text.matchAll(/\/Count\s+(\d+)/g)].reduce((a, m) => Math.max(a, Number(m[1])), 0);
  return Math.max(kids, declared) || null;
}

const cache = new Map();
function fetchInfo(target) {
  if (!cache.has(target)) cache.set(target, fetchInfoUncached(target));
  return cache.get(target);
}

async function fetchInfoUncached(target) {
  const out = { status: null, finalUrl: target, type: "", pages: null, text: null, flags: [], blocked: false, note: "" };
  try {
    let r = await follow(target, "HEAD").catch(() => null);
    if (!r || r.res.status >= 400 || !r.res.headers.get("content-type")) r = await follow(target, "GET", { range: "bytes=0-4095" });
    out.status = r.res.status;
    out.finalUrl = r.url;
    out.type = (r.res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (r.chain.length > 1) out.note = `redirects: ${r.chain.join(">")}`;
    if ([200, 206, 403, 503].includes(out.status)) {
      const full = await follow(out.finalUrl, "GET");
      const buf = Buffer.from(await full.res.arrayBuffer());
      const ctype = full.res.headers.get("content-type") ?? out.type;
      const head = buf.subarray(0, 4096).toString("latin1");
      if (isCloudflare(head, full.res)) { out.blocked = true; out.flags.push("Cloudflare challenge page"); }
      else if (out.type.includes("pdf")) {
        if (!head.startsWith("%PDF-")) out.flags.push("PDF type but no %PDF header");
        out.pages = pdfPageCount(buf);
      } else if (out.type.includes("html")) out.text = htmlText(buf, ctype);
    }
    if (![200, 206].includes(out.status)) {
      out.flags.push(`HTTP ${out.status}`);
      if ([403, 503, 451].includes(out.status)) out.blocked = true;
    }
    if ([200, 206].includes(out.status)) {
      if (!/pdf|html/.test(out.type)) out.flags.push(`unexpected type ${out.type || "none"}`);
      const fu = new URL(out.finalUrl), su = new URL(target);
      if (fu.pathname.replace(/\/+$/, "") === "" && su.pathname.replace(/\/+$/, "") !== "") out.flags.push("redirects to a homepage");
      if (/login|signin|sign-in|logon/i.test(fu.pathname + fu.search) && !/login|signin/i.test(su.pathname)) out.flags.push("redirects to a login page");
    }
  } catch (e) {
    out.flags.push(`network: ${e?.cause?.code ?? e?.name ?? "error"}`);
    out.status = out.status ?? 0;
    try { if (GOV_HOSTS.test(new URL(target).hostname)) out.blocked = true; } catch {}
  }
  return out;
}

function judgeLink(url) {
  const info = cache.get(stripFragment(url)).__done;
  const flags = [...info.flags];
  const frag = fragmentOf(url);
  const page = fragmentPage(frag);
  if (page && info.pages && page > info.pages) flags.push(`#page=${page} is past the last page (${info.pages})`);
  if (page && !info.pages && info.type.includes("pdf") && !info.blocked) flags.push("page count unknown");
  const phrase = fragmentText(frag);
  if (phrase && info.text != null && !squash(info.text).includes(squash(phrase))) flags.push(`clause text not found on the page: "${phrase.slice(0, 40)}"`);
  if (phrase && info.text == null && !info.blocked && info.status === 200) flags.push("text fragment on a non-HTML page");
  return { info, flags };
}

const esc = (s) => String(s).replace(/\|/g, "\\|");
const short = (s, n = 88) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

async function main() {
  let rows = [];
  if (adhoc.length) rows = adhoc.map((u) => ({ rule: "-", kind: "adhoc", url: u }));
  else {
    const rules = JSON.parse(readFileSync(rulesPath, "utf8"));
    for (const r of rules) {
      const links = r.links ?? [];
      if (!links.length) rows.push({ rule: r.id, kind: "MISSING", url: "" });
      for (const l of links) rows.push({ rule: r.id, kind: l.kind, url: l.url });
      if (links.length && !links.some((l) => l.kind === "official")) rows.push({ rule: r.id, kind: "MISSING", url: "", why: "no official link" });
    }
  }

  const targets = [...new Set(rows.filter((r) => r.url).map((r) => stripFragment(r.url)))];
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < targets.length) {
      const t = targets[next++];
      const p = fetchInfo(t);
      const info = await p;
      p.__done = info; // keep the resolved value reachable synchronously
      cache.get(t).__done = info;
    }
  }));

  const byRule = new Map();
  for (const r of rows) { if (!byRule.has(r.rule)) byRule.set(r.rule, []); byRule.get(r.rule).push(r); }
  for (const r of rows) {
    if (r.kind === "MISSING") { r.flags = [r.why ?? "no links array"]; r.verdict = "FAIL"; continue; }
    const j = judgeLink(r.url);
    r.res = j.info; r.flags = j.flags;
  }
  for (const r of rows) {
    if (r.kind !== "archive" || !r.res) continue;
    const m = /^https:\/\/web\.archive\.org\/web\/(\d{4,14})(?:[a-z]{2}_)?\/(https?:\/\/.+)$/i.exec(stripFragment(r.url));
    if (!m) { r.flags.push("not a web.archive.org/web/<timestamp>/<address> link"); continue; }
    try {
      const fin = new URL(r.res.finalUrl);
      if (fin.hostname !== "web.archive.org" || !fin.pathname.startsWith("/web/")) r.flags.push(`archive link lands off archive.org (${fin.hostname}); it is not a backup`);
    } catch { r.flags.push("archive link has no final address"); }
    const sib = (byRule.get(r.rule) ?? []).find((x) => x.kind !== "archive" && x.url && sameAddress(x.url, m[2]));
    if (!sib) { r.flags.push("archives an address that no other link in this rule uses"); continue; }
    if (sib.res?.pages && r.res.pages && sib.res.pages !== r.res.pages) r.flags.push(`page count differs from the live copy (${r.res.pages} vs ${sib.res.pages})`);
    if (fragmentOf(sib.url) !== fragmentOf(r.url)) r.flags.push("archive link points at a different page/clause than the live link");
  }
  for (const r of rows) {
    if (r.verdict) continue;
    if (!r.flags.length) { r.verdict = "PASS"; continue; }
    const archiveOk = (byRule.get(r.rule) ?? []).some((x) => x.kind === "archive" && x.res && !x.flags.length);
    r.verdict = r.kind === "official" && r.res.blocked && archiveOk && r.flags.every((f) => /Cloudflare|HTTP (403|503|451)|network:/.test(f))
      ? "BLOCKED (archive link verified instead)" : "FAIL";
  }

  const count = (f) => rows.filter(f).length;
  const pass = count((r) => r.verdict === "PASS"), blocked = count((r) => r.verdict.startsWith("BLOCKED")), fail = count((r) => r.verdict === "FAIL");
  const L = [];
  L.push("# Link check", "");
  L.push(`Generated by \`node research/check-links.mjs --out research/link-check.md\` on ${new Date().toISOString().slice(0, 10)}. Input: the \`links\` arrays in \`research/rules.json\`.`, "");
  L.push(`**Result: ${pass} pass, ${blocked} blocked from this network (archive link verified instead), ${fail} fail, out of ${rows.length} links (${targets.length} distinct addresses).**`, "");
  L.push("How each link is judged:", "",
    "- The address must answer 200 (or 206), as a PDF or a web page. A PDF must start with `%PDF-`. Redirects are followed; a redirect to a homepage or a login page, or a Cloudflare challenge page, is a flag.",
    "- `#page=N` must not be past the last page of the PDF (pages counted from the file itself, best effort).",
    "- `#:~:text=…` (a clause pointer for web pages) must match text that is really on the page.",
    "- The `#:~:text=` links (Regulation No. 33) scroll to and highlight the clause only when opened by a real click in a browser that supports text fragments. The script can check that the phrase is on the page, not that the browser scrolls to it; opened by a script, a pasted address or an embedded view they open the top of the page.",
    "- An archive link must stay on `web.archive.org` after redirects (a redirect to the live site is a FAIL), and should use the `id_` form (`/web/<timestamp>id_/<address>`), which serves the archived file itself.",
    "- An archive link must be a `web.archive.org/web/<timestamp>/` copy of the address used by another link in the same rule, with the same `#page`/clause pointer, and the same page count as the live copy.",
    "- Government sites (`*.go.th`) that refuse this network show as BLOCKED. They count as acceptable only when that rule's archive link passed. The page numbers for these were taken from the archived copy of the same file.", "");
  L.push("| Rule | Kind | Link | Status | Type | Pages | Result |", "|---|---|---|---|---|---|---|");
  for (const r of rows) {
    const c = r.res;
    const fin = c && stripFragment(c.finalUrl) !== stripFragment(r.url) ? ` → ${short(c.finalUrl, 60)}` : "";
    const why = r.flags.length ? ` (${r.flags.join("; ")})` : "";
    L.push(`| ${esc(r.rule)} | ${r.kind} | ${esc(short(r.url))}${esc(fin)} | ${c ? c.status : "-"} | ${c ? esc(c.type || "-") : "-"} | ${c?.pages ?? "-"} | ${esc(r.verdict + why)} |`);
  }
  L.push("");
  const text = L.join("\n");
  if (outPath) writeFileSync(outPath, text); else console.log(text);
  console.error(`pass ${pass}, blocked ${blocked}, fail ${fail}, of ${rows.length}`);
  process.exitCode = fail ? 1 : 0;
}

main();
