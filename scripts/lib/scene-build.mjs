// The one definition of how the 3D scene is bundled: `npm run build:scene` writes it, `npm run check` builds it again and compares.
import { buildSync } from "esbuild";

export const SCENE_ENTRY = "scripts/scene3d.src.js";
export const SCENE_OUT = "src/js/scene3d.js";

/** The bundle text of the scene source (nothing is written). */
export const sceneBundle = () =>
  buildSync({ entryPoints: [SCENE_ENTRY], bundle: true, minify: true, format: "iife", legalComments: "none", write: false }).outputFiles[0].text;
