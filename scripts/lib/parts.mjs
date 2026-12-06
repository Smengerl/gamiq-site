// The printable parts of the 3D model: kind of part -> STL file in print/stl of the gamiq repository, and the fingerprint of those files.
// Used by scripts/build-model.mjs (builds the model) and scripts/sync-model.mjs (rebuilds it when the fingerprint in src/_data/drawing.json differs).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const KINDS = { back: "back_cover", side: "side_no_hooks", hook: "side_hooks", corner: "corner", cover: "corner_cover", bufu: "buffer_upper", bufl: "buffer_lower", foot: "foot", ring: "_hooks" };

export function stlHash(repo) {
  const h = createHash("sha256");
  for (const file of Object.values(KINDS)) h.update(readFileSync(resolve(repo, "print/stl", file + ".stl")));
  return h.digest("hex");
}
