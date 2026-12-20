// Writes src/js/scene3d.js from scripts/scene3d.src.js (Three.js bundled, no CDN); check-site.mjs compares against the same build.
import { writeFileSync } from "node:fs";
import { SCENE_OUT, sceneBundle } from "./lib/scene-build.mjs";

writeFileSync(SCENE_OUT, sceneBundle());
