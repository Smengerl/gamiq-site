// The fingerprint of everything the still pictures of the Hardware page (src/drawing/step-<n>.webp) are made from: the model, the scene, the scene data,
// the steps with their camera poses (the STEPS block of drawing.js) and the colour tokens. scripts/build-stills.mjs records it in src/_data/stills.json,
// scripts/check-site.mjs compares it, so a change of one of them without new pictures fails `npm run check`.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const FILES = ["src/model/unit.glb", "src/js/scene3d.js", "src/_data/drawing.json", "src/css/tokens.css"];

export function stepsBlock() {
  const s = readFileSync("src/js/drawing.js", "utf8");
  const a = s.indexOf("var STEPS = ["), b = s.indexOf("\n  ];", a);
  if (a < 0 || b < 0) throw new Error("drawing.js: STEPS block not found");
  return s.slice(a, b);
}

export const stepCount = () => (stepsBlock().match(/^\s*\{ state:/gm) || []).length;

export function inputsHash() {
  const h = createHash("sha256");
  for (const f of FILES) h.update(f + "\n").update(readFileSync(f)).update("\n");
  h.update(stepsBlock());
  return h.digest("hex");
}
