// The 3D model of the Hardware page: one mesh per kind of part, from the STL files in print/stl of the gamiq repository (default ../gamiq, or the path given as argument),
// written as src/model/unit.glb (welded, quantised, meshopt compressed). The parts lie at their assembled places; the instances (rotation about z), the offsets of the steps
// and the display slab are data of src/_data/drawing.json (scripts/build-sprites.py) and of scene3d.src.js. Generated, do not edit.
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { weld, quantize, meshopt } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(process.argv[2] || resolve(here, "../../gamiq"));
const out = resolve(here, "../src/model/unit.glb");
// kind of part -> STL file (the same kinds as scripts/build-sprites.py)
const KINDS = { back: "back_cover", side: "side_no_hooks", hook: "side_hooks", corner: "corner", cover: "corner_cover", bufu: "buffer_upper", bufl: "buffer_lower", foot: "foot", ring: "_hooks" };

function stl(file) {
  const b = readFileSync(resolve(repo, "print/stl", file + ".stl"));
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const n = dv.getUint32(80, true);
  if (b.length === 84 + n * 50) {
    const p = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) p[i * 9 + k] = dv.getFloat32(84 + i * 50 + 12 + k * 4, true);
    return p;
  }
  const v = [...b.toString("latin1").matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].flatMap((m) => [+m[1], +m[2], +m[3]]);
  return new Float32Array(v);
}

const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene();
let tris = 0;
for (const [kind, file] of Object.entries(KINDS)) {
  const pos = stl(file);
  tris += pos.length / 9;
  const prim = doc.createPrimitive().setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(pos).setBuffer(buf));
  scene.addChild(doc.createNode(kind).setMesh(doc.createMesh(kind).addPrimitive(prim)));
}
await MeshoptEncoder.ready;
await doc.transform(weld({ tolerance: 0.001 }), quantize({ quantizePosition: 14 }), meshopt({ encoder: MeshoptEncoder, level: "high" }));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, await io.writeBinary(doc));
console.log("unit.glb:", tris, "triangles,", readFileSync(out).length, "bytes");
