// The pages of the release site this site shows or links exist, with the chapters named in links (gamiq#794). Needs the network and reads the built
// site (_site): run after `npm run check`. It runs before a deploy (pages.yml), not in the check of a pull request.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const RELEASES = "https://smengerl.github.io/gamiq-releases/";
const links = new Map(); // address -> the chapters that links name in it
const add = (url, chapter) => { if (!links.has(url)) links.set(url, new Set()); if (chapter) links.get(url).add(chapter); };
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith(".html")) {
      const h = readFileSync(p, "utf8");
      for (const m of h.matchAll(/(?:src|href)="(https:\/\/smengerl\.github\.io\/gamiq-releases\/[^"#]*)/g)) add(m[1]);
    }
  }
};
walk("_site");
// "manual/#faq" is a link to a chapter of the framed manual: that chapter has to be in the manual of the language.
for (const lang of readdirSync("_site").filter((d) => statSync(join("_site", d)).isDirectory())) {
  let home, manual;
  try { home = readFileSync(join("_site", lang, "index.html"), "utf8"); manual = readFileSync(join("_site", lang, "manual", "index.html"), "utf8"); } catch { continue; }
  const src = /<iframe class="rel" src="([^"]+)"/.exec(manual)?.[1];
  for (const m of home.matchAll(/href="manual\/#([^"]+)"/g)) add(src, m[1]);
}
let bad = links.size ? 0 : 1;
if (!links.size) console.error("no link into the release site found");
for (const [url, chapters] of links) {
  if (!url.startsWith(RELEASES)) continue;
  const r = await fetch(url).catch((e) => ({ ok: false, status: e.message }));
  const body = r.ok ? await r.text() : "";
  if (!r.ok) { console.error(`${url}: ${r.status}`); bad++; continue; }
  for (const c of chapters) if (!body.includes(`id="${c}"`)) { console.error(`${url}: no chapter #${c}`); bad++; }
}
console.log(bad ? `release links: ${bad} problem(s)` : `release links: ${links.size} pages ok`);
process.exit(bad ? 1 : 0);
