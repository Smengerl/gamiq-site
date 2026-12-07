// Copies the pictures of the site from the gamiq repository (docs/design/site-pictures, made by `ui_doc.py site`, gamiq#531) and resizes them. Originals stay there.
// The manifest of that folder names every picture and language; this script keeps no list of its own. Pictures that show text exist per language: src/assets/<lang>/panels
// (WebP, one round dot per pixel, see CELL/DOT), src/assets/<lang>/phone (web UI at 390 px) and tablet_*.png there (web UI at 820 px, scaled to half size); the languages are the files in src/_data/i18n/.
// A language of the site that the manifest lacks fails the sync; pictures that are not translated are listed in src/assets/untranslated.json (empty when all are).
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
const repo = resolve(process.env.GAMIQ_REPO || "../gamiq");
const out = "src/assets";
// Panel pictures: every pixel of the 64 x 64 matrix becomes a round dot in a cell of CELL px, DOT is the dot diameter relative to the cell.
const CELL = 8, DOT = 7 / 8, UNLIT = 14, LIMIT_KB = 40;
const langs = readdirSync("src/_data/i18n").filter(f => f.endsWith(".json")).map(f => JSON.parse(readFileSync(`src/_data/i18n/${f}`, "utf8")).meta.lang).sort();
const sizes = [];
async function dots(src, dest) {
  const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = info.width, r = (CELL * DOT / 2).toFixed(2);
  let circles = "";
  for (let y = 0; y < info.height; y++) for (let x = 0; x < px; x++) {
    const i = (y * px + x) * 3, [R, G, B] = [data[i], data[i + 1], data[i + 2]];
    const lit = R + G + B > 3 * UNLIT;
    circles += `<circle cx="${(x + 0.5) * CELL}" cy="${(y + 0.5) * CELL}" r="${r}" fill="${lit ? `rgb(${R},${G},${B})` : `rgb(${UNLIT},${UNLIT},${UNLIT})`}"/>`;
  }
  const size = px * CELL;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="#000"/>${circles}</svg>`;
  const buf = await sharp(Buffer.from(svg)).webp({ lossless: true }).toBuffer();
  writeFileSync(dest, buf);
  sizes.push([dest, buf.length]);
}
const pics = `${repo}/docs/design/site-pictures`;
if (!existsSync(`${pics}/manifest.json`)) {
  console.error(`Cannot sync media: ${pics}/manifest.json does not exist (made by ui_doc.py site, gamiq#531).\nCheck out the complete gamiq repository at ../gamiq or set GAMIQ_REPO to its path.`);
  process.exit(1);
}
const manifest = JSON.parse(readFileSync(`${pics}/manifest.json`, "utf8"));
const panels = Object.keys(manifest.panels), phone = Object.keys(manifest.phone), tablet = Object.keys(manifest.tablet);
const lacking = langs.filter(l => !manifest.languages.includes(l));
const missing = langs.filter(l => !lacking.includes(l)).flatMap(l => [...panels.map(n => `${pics}/${l}/panels/${n}.png`), ...phone.map(n => `${pics}/${l}/phone/${n}.png`), ...tablet.map(n => `${pics}/${l}/tablet/${n}.png`)]).filter(f => !existsSync(f));
if (lacking.length || missing.length) {
  console.error(`Cannot sync media from ${repo}:${lacking.length ? `\n  no pictures for the language(s) ${lacking.join(", ")} in the manifest` : ""}${missing.map(f => `\n  missing ${f}`).join("")}`);
  process.exit(1);
}
const tabletSizes = {};
for (const lang of langs) {
  mkdirSync(`${out}/${lang}/panels`, { recursive: true });
  mkdirSync(`${out}/${lang}/phone`, { recursive: true });
  for (const n of panels) await dots(`${pics}/${lang}/panels/${n}.png`, `${out}/${lang}/panels/${n}.webp`);
  for (const n of phone) copyFileSync(`${pics}/${lang}/phone/${n}.png`, `${out}/${lang}/phone/${n}.png`);
  for (const n of tablet) {
    const info = await sharp(`${pics}/${lang}/tablet/${n}.png`).resize({ width: 615 }).png({ palette: true }).toFile(`${out}/${lang}/phone/${n}.png`);
    tabletSizes[n] = { w: info.width, h: info.height };
  }
}
// Pictures that show text in German on pages of another language: listed for the check (npm run check prints them).
writeFileSync(`${out}/untranslated.json`, "{}\n");   // every language has its own pictures now (gamiq#531)
const big = sizes.filter(([, b]) => b > LIMIT_KB * 1024);
console.log(`panel pictures: ${sizes.length}, largest ${Math.round(Math.max(...sizes.map(([, b]) => b)) / 1024)} KB, total ${Math.round(sizes.reduce((a, [, b]) => a + b, 0) / 1024)} KB`);
if (big.length) { console.error(`Over ${LIMIT_KB} KB:\n${big.map(([f, b]) => `  ${f} ${Math.round(b / 1024)} KB`).join("\n")}`); process.exit(1); }
// The game types of the site (the manifest's `games`, made from each game type's game.json in gamiq, docs/dev/game-registry.md there), with the size of
// each tablet picture as it was made here: src/_data/games.json, the one list the pages, the cards and the navigation are built from.
const games = manifest.games.map((g) => ({ ...g, setups: g.setups.map((s) => s.ctl.kind === "tablet" ? { ctl: { ...s.ctl, ...tabletSizes[s.ctl.n] } } : s) }));
// The order of the cards, the menu and the pages is the site's choice: the named ones first, the others as the manifest has them.
const FIRST = ["basketball", "judo"];
const rank = (g) => { const i = FIRST.indexOf(g.slug); return i < 0 ? FIRST.length : i; };
games.sort((a, b) => rank(a) - rank(b));
writeFileSync("src/_data/games.json", JSON.stringify(games, null, 2) + "\n");
console.log(`game types: ${games.map((g) => g.slug).join(", ")}`);
console.log(`media synced for ${langs.join(", ")}`);
