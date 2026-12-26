// Checks of the build: internal links and their #anchors resolve, images exist, every page has lang, one h1, no skipped heading level and a description, size budget of the page without images.
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { sceneBundle, SCENE_OUT } from "./lib/scene-build.mjs";
import { inputsHash, stepCount } from "./lib/drawing-hash.mjs";
import { sha256, tokenBlock } from "./lib/gamiq.mjs";
const root = "_site";
const pages = [];
// Chapters of the manual that links of this site name; the manual page renders them from the release data (src/js/releases.js), so they are not in its HTML.
// `npm run check:releases` checks them against the live data.
const EMBEDDED = ["every-start", "faq"];
const walk = (dir, ext) => readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(ext)).map((f) => join(dir, f));
pages.push(...walk(root, ".html"));
let bad = 0;
const err = (m) => { console.error(m); bad++; };
const html = new Map(pages.map((p) => [resolve(p), readFileSync(p, "utf8")]));
for (const p of pages) {
  const h = readFileSync(p, "utf8");
  if (!/<html lang="[a-z]{2}"/.test(h)) err(`${p}: no lang`);
  if (p !== join(root, "index.html") && (h.match(/<h1[ >]/g) || []).length !== 1) err(`${p}: needs exactly one h1`);
  for (const m of h.matchAll(/(?:src|href)="([^"#?]+)(?:[#?][^"]*)?"/g)) {
    const u = m[1];
    if (/^(https?:|mailto:)/.test(u)) continue;
    // the error page is served at any depth: its links start with the path of the site
    let t = u.startsWith("/gamiq-site/") ? resolve(root, u.slice("/gamiq-site/".length)) : resolve(dirname(p), u);
    if (existsSync(t) && statSync(t).isDirectory()) t = join(t, "index.html");
    if (!existsSync(t)) err(`${p}: broken link ${u}`);
  }
  // a link with #name has a target of that name on the page it goes to (pages of this site only; the version of a release page is a query, not an anchor)
  for (const m of h.matchAll(/<a\b[^>]*?\bhref="([^"#?]*)(?:\?[^"#]*)?#([^"]+)"/g)) {
    const [, u, name] = m;
    if (/^(https?:|mailto:)/.test(u) || /^v\d/.test(name)) continue;
    let t = u === "" ? resolve(p) : u.startsWith("/gamiq-site/") ? resolve(root, u.slice("/gamiq-site/".length)) : resolve(dirname(p), u);
    if (existsSync(t) && statSync(t).isDirectory()) t = join(t, "index.html");
    const target = html.get(t);
    const known = target?.includes(`id="${name}"`) || (target?.includes('data-rd="manual"') && EMBEDDED.includes(name));
    if (target !== undefined && !known) err(`${p}: no target for ${u}#${name}`);
  }
  // headings go down one level at a time, and every page of a language says what it is (search results, shared links)
  let level = 0;
  for (const m of h.replace(/<script[\s\S]*?<\/script>/g, "").matchAll(/<h([1-6])[ >]/g)) { if (level && +m[1] > level + 1) err(`${p}: heading h${m[1]} follows h${level}`); level = +m[1]; }
  if (p !== join(root, "index.html") && p !== join(root, "404.html") && !/<meta name="description" content="[^"]+">/.test(h)) err(`${p}: no description`);
  const og = /<meta property="og:image" content="[^"]*\/(preview\/[^"]+)">/.exec(h);
  if (og && !existsSync(join(root, og[1]))) err(`${p}: no ${og[1]}; run npm run build:preview`);
  const kb = Buffer.byteLength(h) / 1024;
  if (kb > 100) err(`${p}: ${kb.toFixed(0)} KB of HTML, budget 100`);
}
// Every template starts with a comment ({# ... #}) that names its task, inputs and where it is included from (after optional front matter).
const njk = walk("src", ".njk");
for (const p of njk) {
  const body = readFileSync(p, "utf8").replace(/^---\n[\s\S]*?\n---\n/, "");
  if (!/^\{#-?\s/.test(body)) err(`${p}: no header comment ({# task, inputs, included from #})`);
}
// What the assets were synced from (scripts/sync-state.mjs): gamiq compares it with its own tree.
try {
  const s = JSON.parse(readFileSync("src/sync.json", "utf8"));
  for (const k of ["gamiq", "pictures", "tokens"]) if (!/^[0-9a-f]{40,64}$/.test(s[k] || "")) err(`src/sync.json: ${k} is not a hash; run npm run sync`);
  // One source of the look (gamiq#944): the copy of the tokens is the one that was synced, not edited here.
  if (sha256(tokenBlock(readFileSync("src/css/tokens.css", "utf8")) ?? "") !== s.tokens) err("src/css/tokens.css differs from what was synced; change it in gamiq and run npm run sync");
} catch { err("src/sync.json is missing or not JSON; run npm run sync"); }
// The 3D bundle is committed: it matches its source (the same build as `npm run build:scene`, scripts/lib/scene-build.mjs).
if (sceneBundle() !== readFileSync(SCENE_OUT, "utf8")) err(`${SCENE_OUT} does not match scripts/scene3d.src.js; run npm run build:scene`);
// The still pictures of the Hardware page are made from the 3D scene (scripts/build-stills.mjs): they exist and are not older than their inputs.
try {
  const st = JSON.parse(readFileSync("src/_data/stills.json", "utf8"));
  for (let n = 0; n < stepCount(); n++) if (!existsSync(`src/drawing/step-${n}.webp`)) err(`src/drawing/step-${n}.webp is missing; run npm run build:stills`);
  if (!existsSync("src/drawing/exploded.webp")) err("src/drawing/exploded.webp is missing; run npm run build:stills");
  if (st.hash !== inputsHash()) err("the still pictures are older than the 3D model, the scene, the steps or the tokens; run npm run sync (or npm run build:stills)");
} catch (e) { err(`src/_data/stills.json: ${e.message}; run npm run build:stills`); }
console.log(bad ? `site: ${bad} problem(s)` : `site: ${pages.length} pages ok`);
process.exit(bad ? 1 : 0);
