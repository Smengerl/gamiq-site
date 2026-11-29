// Pages other than the home page, once per language: the paths are the same in every language. Imprint and privacy stay stubs until the preconditions of #472 are settled.
// The game type pages (games.js) are sub pages too: tpl "game" selects pages/game.njk, gi is the index of the game type.
import languages from "./languages.js";
import games from "./games.js";
const slugs = ["features", "faq", "hardware", "licences", "imprint", "privacy"];
const pages = [...slugs.map((slug) => ({ slug })), ...games.map((g, gi) => ({ slug: g.slug, tpl: "game", gi }))];
export default languages.flatMap((L) => pages.map((p) => ({ L, ...p })));
