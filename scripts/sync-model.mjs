// Part of `npm run sync`: rebuilds the 3D model (scripts/build-model.mjs) when the STL files of the gamiq repository changed, and the still pictures
// (scripts/build-stills.mjs) when anything they are made from changed (lib/drawing-hash.mjs). Nothing runs when nothing changed.
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { repo } from "./lib/gamiq.mjs";
import { inputsHash } from "./lib/drawing-hash.mjs";

const run = (script) => { const r = spawnSync("node", [script], { stdio: "inherit" }); if (r.status) process.exit(r.status); };
const json = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {});

const KINDS = ["back_cover", "side_no_hooks", "side_hooks", "corner", "corner_cover", "buffer_upper", "buffer_lower", "foot", "_hooks"];   // same as build-model.mjs
const h = createHash("sha256");
for (const k of KINDS) h.update(readFileSync(resolve(repo, "print/stl", k + ".stl")));
if (json("src/_data/drawing.json").stl !== h.digest("hex") || !existsSync("src/model/unit.glb")) run("scripts/build-model.mjs");
else console.log("model: up to date");

const stale = json("src/_data/stills.json").hash !== inputsHash();
if (stale) { run("scripts/build-stills.mjs"); } else console.log("stills: up to date");
