// Records what src/assets and src/css/tokens.css were synced from: the gamiq commit and the fingerprints of the pictures, of the tokens and of the STL files
// (scripts/lib/gamiq.mjs). Runs last in `npm run sync`. gamiq compares them with its own tree (`python3 -m ship sitecheck`, gate 17 of a release).
// The STL fingerprint is recorded only when the 3D model here was built from those files: a sync without the model step must not call it current (gamiq#789).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { head, picturesHash, repo, sha256, tokenBlock } from "./lib/gamiq.mjs";
import { KINDS, stlHash } from "./lib/parts.mjs";
const block = tokenBlock(readFileSync(`${repo}/platform/frontend/tokens.css`, "utf8"));
if (!block) { console.error("Cannot record the sync: tokens.css has an unexpected format."); process.exit(1); }
const state = { gamiq: head(), pictures: picturesHash(`${repo}/docs/design/site-pictures`), tokens: sha256(block) };
const model = JSON.parse(readFileSync("src/_data/drawing.json", "utf8")).stl;
if (Object.values(KINDS).every((k) => existsSync(`${repo}/print/stl/${k}.stl`)) && stlHash(repo) === model) state.stl = picturesHash(`${repo}/print/stl`);
else console.warn("the 3D model was not built from these STL files: no STL fingerprint recorded (gamiq#593)");
writeFileSync("src/sync.json", JSON.stringify(state, null, 2) + "\n");
console.log("sync recorded:", state.gamiq.slice(0, 8));
