// Key parity of all language files, like firmware/lang of the gamiq repository: same keys, same array lengths, no empty text.
import { readdirSync, readFileSync } from "node:fs";
const dir = "src/_data/i18n";
const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
const wanted = JSON.parse(readFileSync("src/_data/gamiq-languages.json", "utf8")).codes.map((c) => `${c}.json`);
const stray = [...wanted.filter((f) => !files.includes(f)).map((f) => `${f} is missing`), ...files.filter((f) => !wanted.includes(f)).map((f) => `${f} is of a language gamiq does not list`)];
if (stray.length) { console.error(`i18n: ${stray.join(", ")}`); process.exit(1); }
const flat = (o, p = "", acc = {}) => {
  if (Array.isArray(o)) { acc[p + ".#"] = o.length; o.forEach((v, i) => flat(v, `${p}[${i}]`, acc)); }
  else if (o && typeof o === "object") for (const k of Object.keys(o)) flat(o[k], p ? `${p}.${k}` : k, acc);
  else acc[p] = o;
  return acc;
};
const all = Object.fromEntries(files.map((f) => [f, flat(JSON.parse(readFileSync(`${dir}/${f}`, "utf8")))]));
let bad = 0;
const ref = all[files[0]];
for (const f of files) {
  const m = all[f];
  for (const k of Object.keys(ref)) if (!(k in m)) { console.error(`${f}: missing ${k}`); bad++; }
  for (const k of Object.keys(m)) if (!(k in ref)) { console.error(`${f}: extra ${k}`); bad++; }
  for (const [k, v] of Object.entries(m)) if (v === "") { console.error(`${f}: empty ${k}`); bad++; }
}
// Every game type of src/_data/games.json (synced from gamiq) has its texts games.<slug> (card, roles, page), and no texts are left of one that is gone.
const slugs = JSON.parse(readFileSync("src/_data/games.json", "utf8")).map((g) => g.slug);
for (const f of files) {
  const t = JSON.parse(readFileSync(`${dir}/${f}`, "utf8"));
  for (const s of slugs) for (const k of ["card", "roles", "page"]) if (!t.games?.[s]?.[k]) { console.error(`${f}: no texts games.${s}.${k} for the game type ${s}`); bad++; }
  for (const s of Object.keys(t.games || {})) if (!slugs.includes(s)) { console.error(`${f}: games.${s} is no game type of games.json`); bad++; }
}
console.log(bad ? `i18n: ${bad} problem(s)` : `i18n: ${files.length} languages, ${Object.keys(ref).length} keys, ${slugs.length} game types, parity ok`);
process.exit(bad ? 1 : 0);
