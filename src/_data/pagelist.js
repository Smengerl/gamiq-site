// Pages other than the home page, once per language: the paths are the same in every language. Imprint and privacy stay stubs until the preconditions of #472 are settled.
// The game type pages (games.json, synced from gamiq) are sub pages too: tpl "game" selects pages/game.njk, gi is the index of the game type.
import languages from "./languages.js";
import { readFileSync } from "node:fs";
const games = JSON.parse(readFileSync(new URL("./games.json", import.meta.url), "utf8"));
const slugs = ["features", "system", "manual", "updates", "hardware", "licences", "imprint", "privacy"];
const pages = [...slugs.map((slug) => ({ slug })), ...games.map((g, gi) => ({ slug: g.slug, tpl: "game", gi }))];
// pg: the texts of the page in the language: games.<slug>.page of a game type's page, pg_<slug> of the others (none: a stub page)
export default languages.flatMap((L) => pages.map((p) => ({ L, ...p, pg: p.tpl === "game" ? L.t.games?.[p.slug]?.page : L.t["pg_" + p.slug] })));
