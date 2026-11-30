// Copies the :root token block of the phone page into src/css/tokens.css. The font-face of that file is a digits-only subset and stays behind.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { repo, tokenBlock } from "./lib/gamiq.mjs";
if (!existsSync(`${repo}/platform/frontend/tokens.css`)) {
	console.error(`Cannot sync tokens: ${repo}/platform/frontend/tokens.css does not exist.\nCheck out the gamiq repository at ../gamiq or set GAMIQ_REPO to its path.`);
	process.exit(1);
}
const src = readFileSync(`${repo}/platform/frontend/tokens.css`, "utf8");
const block = tokenBlock(src);
if (!block) {
	console.error(`Cannot sync tokens: ${repo}/platform/frontend/tokens.css has an unexpected format.`);
	process.exit(1);
}
let sha;
try {
	sha = execFileSync("git", ["-C", repo, "rev-parse", "--short", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
} catch {
	console.error(`Cannot sync tokens: ${repo} is not a readable git checkout, or git is unavailable.`);
	process.exit(1);
}
writeFileSync("src/css/tokens.css", `/* Synced from gamiq platform/frontend/tokens.css at ${sha} by scripts/sync-tokens.mjs. Do not edit. */\n${block}\n`);
console.log("tokens synced from", sha);
