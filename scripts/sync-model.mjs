// Part of `npm run sync`: rebuilds the 3D model (scripts/build-model.mjs) when the STL files of the gamiq repository changed, and the still pictures
// (scripts/build-stills.mjs) when anything they are made from changed (lib/drawing-hash.mjs). Nothing runs when nothing changed.
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { stlHash } from "./lib/parts.mjs";
import { repo } from "./lib/gamiq.mjs";
import { inputsHash } from "./lib/drawing-hash.mjs";

// the repository goes along as argument, else build-model.mjs takes the sibling checkout and ignores GAMIQ_REPO (#118)
const run = (script) => { const r = spawnSync("node", [script, repo], { stdio: "inherit" }); if (r.status) process.exit(r.status); };
const json = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {});

if (json("src/_data/drawing.json").stl !== stlHash(repo) || !existsSync("src/model/unit.glb")) run("scripts/build-model.mjs");
else console.log("model: up to date");

const stale = json("src/_data/stills.json").hash !== inputsHash();
if (stale) { run("scripts/build-stills.mjs"); } else console.log("stills: up to date");
