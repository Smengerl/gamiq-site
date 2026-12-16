// The languages are those of gamiq's languages.json (copied by `npm run sync`, gamiq docs/dev/languages.md), the default first.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
const dir = join(dirname(fileURLToPath(import.meta.url)), "i18n");
const { codes, default: first } = JSON.parse(readFileSync(join(dir, "..", "gamiq-languages.json"), "utf8"));
export default [first, ...codes.filter((c) => c !== first)].map((c) => {
  const t = JSON.parse(readFileSync(join(dir, `${c}.json`), "utf8"));   // a listed language without its texts fails the build
  return { lang: c, name: t.meta.name, t, isDefault: c === first };
});
