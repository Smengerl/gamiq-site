// Film strip of the landing page's hero (home-blocks.njk): every panel picture of every game type in src/_data/games.json, one game type after
// the other in turn, so neighbours differ. Each entry: slug (texts t.games[slug]), r (index of the role, t.games[slug].roles.rows[r]), n (picture).
import { readFileSync } from "node:fs";
const games = JSON.parse(readFileSync("src/_data/games.json", "utf8"));
const lists = games.map((g) => g.roles.flatMap((r, i) => r.p.map((n) => ({ slug: g.slug, r: i, n }))));
const strip = [];
for (let i = 0; i < Math.max(...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i]) strip.push(l[i]);
export default strip;
