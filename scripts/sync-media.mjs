// Copies panel renders and phone screenshots from the gamiq repository and makes web photos. Originals stay there.
// Pictures that show text are made per language: src/assets/<lang>/panels (WebP, one round dot per pixel, see CELL/DOT) and src/assets/<lang>/phone; the languages are the files in src/_data/i18n/.
// Panel renders: golden/red-<lang> of the game; the folder must exist for every language, else the sync fails.
// Phone screenshots: gamiq renders the web UI in German only, so every language gets the same file for now (listed in src/assets/untranslated.json).
// tablet_mini.png and tablet_midi.png in src/assets/<lang>/phone are not copied from there: they are the real page at 820 px width (all parts side by side), cropped, kept in this repository (German texts).
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
const repo = resolve(process.env.GAMIQ_REPO || "../gamiq");
const out = "src/assets";
// Panel pictures: every pixel of the 64 x 64 matrix becomes a round dot in a cell of CELL px, DOT is the dot diameter relative to the cell.
const CELL = 8, DOT = 7 / 8, UNLIT = 14, LIMIT_KB = 40;
const langs = readdirSync("src/_data/i18n").filter(f => f.endsWith(".json")).map(f => JSON.parse(readFileSync(`src/_data/i18n/${f}`, "utf8")).meta.lang).sort();
const bb = "games/basketball/golden/red-{lang}", cc = "games/colourcycle/golden/red-{lang}", tb = "games/timebar/golden/red-{lang}", iv = "games/intervaltimer/golden/red-{lang}";
const panels = {
  shot_ready: `${bb}/run_24.png`, shot_run: `${bb}/run_13.png`, shot_expired: `${bb}/expired_lit.png`,
  clock_ready: `${bb}/clock_ready.png`, clock_run: `${bb}/clock_running_home.png`, clock_last: `${bb}/clock_last_5s.png`,
  clock_end: `${bb}/clock_period_end.png`, clock_ot: `${bb}/clock_overtime.png`,
  score: `${bb}/score_game.png`, score_rise: `${bb}/score_rise.png`, home: `${bb}/score_single_home.png`, guest: `${bb}/score_single_guest.png`,
  cc1: `${cc}/cc_five_lane1.png`, cc2: `${cc}/cc_five_lane2.png`, cc3: `${cc}/cc_five_lane3.png`, cc4: `${cc}/cc_five_lane4.png`, cc5: `${cc}/cc_five_lane5.png`, cc_big: `${cc}/cc_run_big.png`,
  tb_timer: `${tb}/tb_timer_run.png`, tb_timer_pause: `${tb}/tb_timer_pause.png`, tb_timer_done: `${tb}/tb_timer_done.png`,
  tb_countdown: `${tb}/tb_countdown_run.png`, tb_countdown_alarm: `${tb}/tb_countdown_alarm.png`, tb_countdown_done: `${tb}/tb_countdown_done.png`,
  iv_prep_combi: `${iv}/iv_prep_combi.png`, iv_work_combi: `${iv}/iv_work_combi.png`, iv_rest_combi: `${iv}/iv_rest_combi.png`,
  iv_work_time: `${iv}/iv_work_time.png`, iv_rest_time: `${iv}/iv_rest_time.png`, iv_work_rounds: `${iv}/iv_work_rounds.png`, iv_rest_rounds: `${iv}/iv_rest_rounds.png`,
};
const phone = {
  shot: "games/basketball/docs/ui/web-basketball-shot-running.png", game: "games/basketball/docs/ui/web-basketball-game-running.png",
  score: "games/basketball/docs/ui/web-basketball-score-on.png", cc: "games/colourcycle/docs/ui/web-colourcycle-cycle-running.png",
  tb: "games/timebar/docs/ui/web-timebar-bar-running.png", iv: "games/intervaltimer/docs/ui/web-intervaltimer-session-work.png", pair: "docs/design/target-ui/web-pairing.png", roles: "docs/design/target-ui/web-games-job.png",
};
const photo = "print/photos/fully_assembled_stacked.png";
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
const want = (path, lang) => `${repo}/${path.replace("{lang}", lang)}`;
const missing = langs.flatMap(lang => [...Object.values(panels).map(p => p.replace("{lang}", lang)), ...Object.values(phone), photo]).filter((path, i, all) => all.indexOf(path) === i).filter(path => !existsSync(`${repo}/${path}`));
if (missing.length) {
  console.error(`Cannot sync media: missing files in ${repo}:\n${missing.map(path => `  ${path}`).join("\n")}\nCheck out the complete gamiq repository at ../gamiq or set GAMIQ_REPO to its path.`);
  process.exit(1);
}
mkdirSync(`${out}/photos`, { recursive: true });
for (const lang of langs) {
  mkdirSync(`${out}/${lang}/panels`, { recursive: true });
  mkdirSync(`${out}/${lang}/phone`, { recursive: true });
  for (const [n, p] of Object.entries(panels)) await dots(want(p, lang), `${out}/${lang}/panels/${n}.webp`);
  for (const [n, p] of Object.entries(phone)) copyFileSync(want(p, lang), `${out}/${lang}/phone/${n}.png`);
}
// Pictures that show text in German on pages of another language: listed for the check (npm run check prints them).
const german = [...Object.keys(phone), "tablet_mini", "tablet_midi"].map(n => `phone/${n}.png`);
writeFileSync(`${out}/untranslated.json`, JSON.stringify(Object.fromEntries(langs.filter(l => l !== "de").map(l => [l, german])), null, 2) + "\n");
await sharp(`${repo}/${photo}`).resize(1200).jpeg({ quality: 78 }).toFile(`${out}/photos/stacked.jpg`);
const big = sizes.filter(([, b]) => b > LIMIT_KB * 1024);
console.log(`panel pictures: ${sizes.length}, largest ${Math.round(Math.max(...sizes.map(([, b]) => b)) / 1024)} KB, total ${Math.round(sizes.reduce((a, [, b]) => a + b, 0) / 1024)} KB`);
if (big.length) { console.error(`Over ${LIMIT_KB} KB:\n${big.map(([f, b]) => `  ${f} ${Math.round(b / 1024)} KB`).join("\n")}`); process.exit(1); }
console.log(`media synced for ${langs.join(", ")}`);
