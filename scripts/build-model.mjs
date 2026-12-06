// The 3D model of the Hardware page: one mesh per kind of part, from the STL files in print/stl of the gamiq repository (default ../gamiq, or the path given as argument),
// written as src/model/unit.glb (welded, quantised, meshopt compressed), and the data of the scene (instances = places and rotations of the parts, offsets of the poses, stack,
// sensor mark) as src/_data/drawing.json, with the hash of the STL files it was made from (stl). The parts lie at their assembled places. Generated, do not edit.
// (the pictures of the steps are made from the scene by scripts/build-stills.mjs)
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { weld, quantize, meshopt } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(process.argv[2] || resolve(here, "../../gamiq"));
const out = resolve(here, "../src/model/unit.glb");
const data = resolve(here, "../src/_data/drawing.json");
// kind of part -> STL file
const KINDS = { back: "back_cover", side: "side_no_hooks", hook: "side_hooks", corner: "corner", cover: "corner_cover", bufu: "buffer_upper", bufl: "buffer_lower", foot: "foot", ring: "_hooks" };

// the instances of the kinds: id, rotation about z in steps of 90 degrees (the STL corner lies at (-,+) = far in the view, 1 = left, 2 = near, 3 = right); display and rings have no STL (purchased parts)
const INSTANCES = [
  ["back", "back", 0], ["side-fr", "side", 0], ["side-fl", "side", 1], ["hook-nr", "hook", 0], ["hook-nl", "hook", 3],
  ["corner-f", "corner", 0], ["corner-l", "corner", 1], ["corner-n", "corner", 2], ["corner-r", "corner", 3],
  ["cover-f", "cover", 0], ["cover-l", "cover", 1], ["cover-n", "cover", 2], ["cover-r", "cover", 3],
  ["bufu-f", "bufu", 0], ["bufu-l", "bufu", 1], ["bufu-n", "bufu", 2], ["bufu-r", "bufu", 3],
  ["bufl-f", "bufl", 0], ["bufl-l", "bufl", 1], ["bufl-n", "bufl", 2], ["bufl-r", "bufl", 3],
  ["foot-r", "foot", 0], ["foot-f", "foot", 1], ["foot-l", "foot", 2], ["foot-n", "foot", 3],
  ["display", "display", 0], ["ring-nr", "ring", 0]
];
// offsets along z (mm) of the kinds per state: 0 exploded, 1 frame closed, 2 assembled; two units stacked: STACK apart; the display arrives from LIFT above
const OFFSETS = [{ back: -75, cover: 55, bufu: 112, bufl: -120, foot: -170 }, { back: 0, cover: 55, bufu: 112, bufl: -120, foot: -170 }, {}];
const STACK = 90, LIFT = 70;
const SENSOR = [[30, -50], [52, -50], [52, -36], [30, -36]];      // controller board with the orientation sensor on the back cover (schematic position, x y in mm)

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

const hash = createHash("sha256");
for (const file of Object.values(KINDS)) hash.update(readFileSync(resolve(repo, "print/stl", file + ".stl")));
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
writeFileSync(data, JSON.stringify({
  stl: hash.digest("hex"), stack: STACK, lift: LIFT, offsets: OFFSETS, sensorXY: SENSOR,
  instances: INSTANCES.map(([id, kind, rot]) => ({ id, kind, rot }))
}) + "\n");
console.log("unit.glb:", tris, "triangles,", readFileSync(out).length, "bytes");
