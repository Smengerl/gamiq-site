// Records what src/assets and src/css/tokens.css were synced from: the gamiq commit and the fingerprints of the pictures, of the tokens and of the STL files
// (scripts/lib/gamiq.mjs). Runs last in `npm run sync`. gamiq compares them with its own tree (`python3 -m ship sitecheck`, and weekly).
import { readFileSync, writeFileSync } from "node:fs";
import { head, picturesHash, repo, sha256, tokenBlock } from "./lib/gamiq.mjs";
const block = tokenBlock(readFileSync(`${repo}/platform/frontend/tokens.css`, "utf8"));
if (!block) { console.error("Cannot record the sync: tokens.css has an unexpected format."); process.exit(1); }
const state = { gamiq: head(), pictures: picturesHash(`${repo}/docs/design/site-pictures`), tokens: sha256(block), stl: picturesHash(`${repo}/print/stl`) };
writeFileSync("src/sync.json", JSON.stringify(state, null, 2) + "\n");
console.log("sync recorded:", state.gamiq.slice(0, 8));
