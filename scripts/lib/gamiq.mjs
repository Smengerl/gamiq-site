// What the sync takes from the gamiq repository, and the fingerprints of it. gamiq (ship/sitecheck.py) computes the same
// fingerprints from its own tree and compares them with src/sync.json of this repository: that is how a change of gamiq
// that the site has not taken yet is found (gamiq#546). Change a rule here and there together.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

export const repo = resolve(process.env.GAMIQ_REPO || "../gamiq");
export const sha256 = (data) => createHash("sha256").update(data).digest("hex");

/** The :root block of tokens.css, the part the site copies. */
export function tokenBlock(src) {
  const start = src.indexOf(":root {");
  const lastToken = src.indexOf("--bubble-shadow", start);
  const end = lastToken < 0 ? -1 : src.indexOf("}", lastToken);
  return start < 0 || lastToken < 0 || end < 0 ? null : src.slice(start, end + 1);
}

/** One hash over every file of the folder (left out: dot files such as .DS_Store, gamiq counts the tracked files; site.sha, the stamp of the sources the pictures
 * were made from, which changes while they stay, gamiq#789): "relative/path sha256-of-content" per line, sorted by path. */
export function picturesHash(dir) {
  const lines = [];
  const walk = (d) => { for (const f of readdirSync(d).sort()) { if (f.startsWith(".") || f === "site.sha") continue; const p = join(d, f); statSync(p).isDirectory() ? walk(p) : lines.push(`${p.slice(dir.length + 1).split("\\").join("/")} ${sha256(readFileSync(p))}`); } };
  walk(dir);
  return sha256(lines.sort().join("\n") + "\n");
}

export const head = () => execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
