// The live release data this site renders (gamiq-releases, #796): every version in official/index.json has its notes, the latest has a manual in every
// language, the chapters that links of this site name exist, and what src/js/releases.js reads is in the format it knows (schema 1, https links only).
// Needs the network; run it by hand before a deploy of this site, and after the data changed (the page shows an error instead of a half page otherwise).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.RELEASES_DATA || "https://smengerl.github.io/gamiq-releases/official/").replace(/\/?$/, "/");
const langs = JSON.parse(readFileSync("src/_data/gamiq-languages.json", "utf8")).codes;
let bad = 0;
const err = (m) => { console.error(m); bad++; };
const get = async (p) => {
  const r = await fetch(BASE + p, { cache: "no-store" }).catch((e) => ({ ok: false, status: e.message }));
  if (!r.ok) return null;
  const d = await r.json();
  if (d.schema !== 1) err(`${p}: schema ${d.schema}, this site reads 1`);
  return d;
};
const hrefs = (x, p) => { for (const part of Array.isArray(x) ? x : Object.values(x || {})) if (part && typeof part === "object") { if (part.href && !/^https:\/\//.test(part.href)) err(`${p}: address that is not https: ${part.href}`); hrefs(part, p); } };

// the chapters of the manual that links of this site name ("manual/#faq")
const chapters = new Set();
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".html")) for (const m of readFileSync(p, "utf8").matchAll(/href="(?:\.\.\/)*manual\/#([^"]+)"/g)) chapters.add(m[1]); } };
walk("_site");

const index = await get("index.json");
if (!index) { console.error(`${BASE}index.json: not there`); process.exit(1); }
if (index.latest !== index.versions[0]?.version) err("index.json: latest is not the first version");
for (const v of index.versions) {
  const p = `${v.version}/notes.en.json`;
  const n = await get(p);
  if (!n) err(`${p}: not there (every version has its notes in the source language)`);
  else hrefs(n, p);
}
for (const lang of langs) {
  const p = `${index.latest}/manual.${lang}.json`;
  const m = await get(p);
  if (!m) { err(`${p}: not there`); continue; }
  hrefs(m, p);
  const ids = new Set(m.chapters.map((c) => c.id));
  for (const c of chapters) if (!ids.has(c)) err(`${p}: no chapter #${c}, which a link of this site names`);
}
console.log(bad ? `release data: ${bad} problem(s)` : `release data: ${index.versions.length} versions, the manual of ${index.latest} in ${langs.length} languages, ${chapters.size} chapter links ok`);
process.exit(bad ? 1 : 0);
