// The 3D scene of the technical drawing (Hardware page): the parts of a unit from src/model/unit.glb (scripts/build-model.mjs), drawn with Three.js as flat tones and light edges,
// moved by the poses that drawing.js computes for the steps; the camera is part of the pose (turn, tilt, zoom and target per step), the view is not free. Source of src/js/scene3d.js (npm run build:scene, esbuild); do not edit the bundle.
// window.gamiq3d.create({ box, data, modelUrl, palette, label }) -> Promise of { draw(pose) } (o.view(wide) -> {sx, sy, zs} places the subject in the box): box = the element of the canvas, data = src/_data/drawing.json (instances with kind and rot,
// stack, lift, sensor), palette = the token colours. It rejects when WebGL is not available (the picture of drawing.js stays).
import {
  WebGLRenderer, Scene, OrthographicCamera, Mesh, Group, LineLoop, LineDashedMaterial, BufferGeometry, BufferAttribute, EdgesGeometry, ShaderMaterial,
  MeshBasicMaterial, CanvasTexture, BoxGeometry, Vector3, Vector2, Color, ColorManagement, LinearSRGBColorSpace, Box3, Matrix4
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";

ColorManagement.enabled = false;      // the colours are the ones of the page (sRGB values), written to the canvas as they are

const LIGHT = new Vector3(0.5, -0.3, 0.8).normalize();       // the light of the line art: the three tones
const EDGE = 25;                                              // degrees: edges between faces that bend more than this are drawn (rounded corners included)
const DISPLAY = { half: 128, bottom: -8, top: 6 };            // the LED panel (purchased part)
const HOME = new Vector3(1, -1, 1).normalize();               // direction to the camera of the default view: the isometric view of the drawing (the zoom 1 of the camera poses is this view with everything in)
const LINE_PX = 0.8;                                          // width of the edges in css pixels

function rgb(a) { return new Color(a[0] / 255, a[1] / 255, a[2] / 255); }
function mixc(a, b, t) { return new Color().copy(a).lerp(b, t); }

// geometry of a part: flat (not indexed) with the tone of every face as an attribute, and its edges
function prepare(src) {
  src.updateWorldMatrix(true, false);
  const g0 = src.geometry, p = g0.attributes.position, v = new Vector3();
  const idx = g0.index, n = idx ? idx.count : p.count;
  const pos = new Float32Array(n * 3), tone = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(src.matrixWorld);
    pos.set([v.x, v.y, v.z], i * 3);
  }
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (let i = 0; i < n; i += 3) {
    a.fromArray(pos, i * 3); b.fromArray(pos, i * 3 + 3); c.fromArray(pos, i * 3 + 6);
    const s = b.sub(a).cross(c.sub(a)).normalize().dot(LIGHT);
    tone.fill(s > 0.66 ? 0 : s > 0.4 ? 1 : 2, i, i + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("tone", new BufferAttribute(tone, 1));
  g.computeBoundingBox();
  return g;
}

function displayGeometry() {
  const h = DISPLAY.half, g = new BoxGeometry(2 * h, 2 * h, DISPLAY.top - DISPLAY.bottom).toNonIndexed();
  g.translate(0, 0, (DISPLAY.top + DISPLAY.bottom) / 2);
  const nrm = g.attributes.normal, tone = new Float32Array(nrm.count);
  for (let i = 0; i < nrm.count; i += 3) {
    const s = new Vector3().fromBufferAttribute(nrm, i).dot(LIGHT);
    tone.fill(s > 0.66 ? 0 : s > 0.4 ? 1 : 2, i, i + 3);
  }
  g.setAttribute("tone", new BufferAttribute(tone, 1));
  g.computeBoundingBox();
  return g;
}

function toneMaterial() {
  return new ShaderMaterial({
    uniforms: { c0: { value: new Color() }, c1: { value: new Color() }, c2: { value: new Color() }, opacity: { value: 1 } },
    vertexShader: "attribute float tone; varying float vT; void main() { vT = tone; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform float opacity; varying float vT; void main() { vec3 c = vT < 0.5 ? c0 : (vT < 1.5 ? c1 : c2); gl_FragColor = vec4(c, opacity); }",
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2
  });
}

// colours of the scene from the site tokens: three tones, the LED dot, the line; the normal and the accent version
function parseColour(css) {
  let m = String(css).trim();
  if (m.charAt(0) === "#") {
    if (m.length === 4) m = "#" + m[1] + m[1] + m[2] + m[2] + m[3] + m[3];
    return [parseInt(m.slice(1, 3), 16), parseInt(m.slice(3, 5), 16), parseInt(m.slice(5, 7), 16)];
  }
  const n = m.match(/[\d.]+/g) || [0, 0, 0];
  return [+n[0], +n[1], +n[2]];
}
function mix(a, b, f) { return [a[0] * f + b[0] * (1 - f), a[1] * f + b[1] * (1 - f), a[2] * f + b[2] * (1 - f)]; }
function colours() {
  const st = getComputedStyle(document.documentElement);
  const t = function (n) { return parseColour(st.getPropertyValue("--" + n)); };
  const bg = t("bg"), text = t("text"), muted = t("muted"), accent = t("accent");
  return {
    n: { tone: [mix(muted, bg, 0.46), mix(muted, bg, 0.27), mix(muted, bg, 0.11), mix(muted, bg, 0.55)], line: muted },
    a: { tone: [mix(accent, bg, 0.80), mix(accent, bg, 0.54), mix(accent, bg, 0.30), accent], line: mix(accent, text, 0.4) }
  };
}

window.gamiq3d = {
  colours: colours,
  create: function (o) {
    return new Promise(function (resolve, reject) {
      const D = o.data, P = o.palette, box = o.box;
      let renderer;
      try {
        renderer = new WebGLRenderer({ antialias: true, alpha: true });
      } catch (e) { return reject(e); }
      renderer.outputColorSpace = LinearSRGBColorSpace;
      renderer.setClearColor(0x000000, 0);
      const cv = renderer.domElement;
      cv.className = "d3cv";
      cv.setAttribute("role", "img");
      cv.setAttribute("aria-label", o.label.alt);
      const scene = new Scene();
      const cam = new OrthographicCamera(-1, 1, 1, -1, 1, 4000);
      cam.up.set(0, 0, 1);

      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(o.modelUrl, function (gltf) {
        gltf.scene.updateMatrixWorld(true);
        const geo = {}, edges = {};
        gltf.scene.traverse(function (m) {
          if (m.isMesh) { geo[m.name || m.parent.name] = prepare(m); }
        });
        geo.display = displayGeometry();
        Object.keys(geo).forEach(function (k) {
          const e = new LineSegmentsGeometry().fromEdgesGeometry(new EdgesGeometry(geo[k], EDGE));
          edges[k] = e;
        });

        // palette: tones of the normal and the accent colours, lines
        const nrm = { tone: P.n.tone.map(rgb), line: rgb(P.n.line) }, acc = { tone: P.a.tone.map(rgb), line: rgb(P.a.line) };
        const kinds = {};
        D.instances.forEach(function (i) { kinds[i.kind] = 1; });
        kinds.display = 1;

        // one unit: the parts as meshes with their edges; materials per kind
        function makeUnit() {
          const root = new Group(), mats = {}, lines = {}, items = [];
          Object.keys(kinds).forEach(function (k) {
            mats[k] = toneMaterial();
            lines[k] = new LineMaterial({ color: 0xffffff, linewidth: LINE_PX, worldUnits: false, transparent: true });
          });
          function add(kind, rot, id) {
            const g = new Group();
            g.add(new Mesh(geo[kind], kind === "display" ? [mats[kind], mats[kind], mats[kind], mats[kind], dispTop, mats[kind]] : mats[kind]));
            g.add(new LineSegments2(edges[kind], lines[kind]));
            g.rotation.z = rot * Math.PI / 2;
            root.add(g);
            items.push({ g, kind, id });
          }
          // top face of the display: the LED matrix (64 x 64 dots)
          const dc = document.createElement("canvas");
          dc.width = dc.height = 1024;
          const dispTop = new MeshBasicMaterial({ map: new CanvasTexture(dc), transparent: true });
          dispTop.map.anisotropy = 8;
          D.instances.forEach(function (i) { add(i.kind, i.rot || 0, i.id); });
          return { root, mats, lines, items, dc, dispTop, hl: {}, dotHl: -1 };
        }
        const units = [makeUnit(), makeUnit()];
        units.forEach(function (u) { scene.add(u.root); });

        // the dashed mark of the orientation sensor on the back cover (an overlay)
        const sp = new BufferGeometry().setFromPoints(D.sensorXY.map(function (q) { return new Vector3(q[0], q[1], -49); }));
        const sensor = new LineLoop(sp, new LineDashedMaterial({ color: 0xffffff, dashSize: 6, gapSize: 4, depthTest: false, transparent: true }));
        sensor.computeLineDistances();
        sensor.renderOrder = 10;
        scene.add(sensor);

        // the extent of all poses: the view is fitted to it and never moves by itself while the steps change
        const ext = new Box3();
        D.instances.forEach(function (i) {
          const b = geo[i.kind].boundingBox.clone(), r = new Matrix4().makeRotationZ((i.rot || 0) * Math.PI / 2);
          b.applyMatrix4(r);
          D.offsets.forEach(function (off) {
            const z = off[i.kind] || 0;
            [-D.stack / 2, D.stack / 2 + 70].forEach(function (dz) { ext.expandByPoint(new Vector3(b.min.x, b.min.y, b.min.z + z + dz)); ext.expandByPoint(new Vector3(b.max.x, b.max.y, b.max.z + z + dz)); });
          });
        });
        const centre = ext.getCenter(new Vector3());
        const view = { hw: 1, half: 1, sx: 0, sy: 0, zs: 1 };
        let last = null;
        // size of the canvas (css pixels, density) and the window of the camera; card = the subject sits beside the callout card (wide windows: to the right of it) or above it (phones)
        function layout(w, h, dpr, card) {
          renderer.setPixelRatio(dpr);
          renderer.setSize(w, h, false);
          // half height / width of the extent seen along the default view
          const m = new Matrix4().lookAt(HOME.clone().multiplyScalar(1500), new Vector3(), new Vector3(0, 0, 1)).invert();
          let hx = 0, hy = 0;
          for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) {
            const p = new Vector3(x ? ext.max.x : ext.min.x, y ? ext.max.y : ext.min.y, z ? ext.max.z : ext.min.z).sub(centre).applyMatrix4(m);
            hx = Math.max(hx, Math.abs(p.x)); hy = Math.max(hy, Math.abs(p.y));
          }
          const asp = w / h, pad = 1.04;
          const half = Math.max(hy * pad, hx * pad / asp), hw = half * asp;
          const wide = window.matchMedia("(min-width: 701px)").matches;
          view.hw = hw; view.half = half;
          view.sx = card && wide ? 0.17 : 0; view.sy = 0;
          view.zs = card && !wide ? 0.62 : 1;      // phones: the camera poses zoom less (the window is narrow)
          if (card && o.view) { const v = o.view(wide); view.sx = v.sx; view.sy = v.sy; view.zs = v.zs; }     // another place of the subject (the landing page)
          const res = new Vector2(w * dpr, h * dpr);
          units.forEach(function (u) { Object.keys(u.lines).forEach(function (k) { u.lines[k].resolution.copy(res); u.lines[k].linewidth = LINE_PX * dpr; }); });
        }
        function fit() {
          const r = box.getBoundingClientRect();
          if (!r.width || !r.height) return;
          layout(r.width, r.height, Math.min(window.devicePixelRatio || 1, 2), true);
          if (last) draw(last);
          render();
        }

        // a picture (PNG data URL) of a pose, framed in the middle, w x h css pixels at density dpr: the still pictures (scripts/build-stills.mjs); the view is restored afterwards
        function snap(p, w, h, dpr) {
          const keep = last;
          layout(w, h, dpr, false);
          draw(p);
          render();
          const url = cv.toDataURL("image/png");
          fit();
          if (keep) draw(keep);
          return url;
        }

        let want = 0;
        function render() { renderer.render(scene, cam); want = 0; }
        function later() { if (!want) want = requestAnimationFrame(render); }

        // the LED matrix of the display, in the tone of its colours
        function dots(u, hl) {
          if (Math.abs(hl - u.dotHl) < 0.004) return;
          u.dotHl = hl;
          const x = u.dc.getContext("2d"), n = 64, s = u.dc.width / n;
          const bg = mixc(nrm.tone[0], acc.tone[0], hl), dot = mixc(rgb(P.n.tone[3]), rgb(P.a.tone[3]), hl);
          x.fillStyle = "#" + bg.getHexString();
          x.fillRect(0, 0, u.dc.width, u.dc.height);
          x.fillStyle = "#" + dot.getHexString();
          for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.beginPath(); x.arc((i + 0.5) * s, (j + 0.5) * s, s * 0.34, 0, 7); x.fill(); }
          u.dispTop.map.needsUpdate = true;
        }

        // a pose of drawing.js: height per kind, share of the accent colour per kind, display, rings, sensor mark, stack
        function setUnit(u, p, dz, alpha) {
          u.root.visible = alpha > 0;
          if (alpha <= 0) return;
          Object.keys(u.mats).forEach(function (k) {
            const h = p.hl[k] || 0, m = u.mats[k].uniforms;
            for (let t = 0; t < 3; t++) m["c" + t].value.copy(nrm.tone[t]).lerp(acc.tone[t], h);
            const a = alpha * (k === "display" ? p.dispA : k === "ring" ? p.ringA * (1 - p.stack) : 1);
            m.opacity.value = a;
            u.mats[k].transparent = a < 1;
            const lm = u.lines[k];
            lm.color.copy(nrm.line).lerp(acc.line, h);
            lm.opacity = a * (h > 0 ? 1 : 0.9);
            lm.needsUpdate = true;
            if (k === "display") { u.dispTop.opacity = a; dots(u, h); }
          });
          u.items.forEach(function (it) {
            it.g.position.z = (it.kind === "display" ? p.dispZ : p.z[it.kind] || 0) + dz;
            it.g.visible = it.kind === "display" ? p.dispA > 0 : it.kind === "ring" ? p.ringA * (1 - p.stack) > 0 : true;
          });
        }

        function draw(p) {
          const s = p.stack;
          setUnit(units[0], p, -D.stack / 2 * s, 1);
          setUnit(units[1], p, D.stack / 2 + (1 - s) * 70, s);
          sensor.visible = p.senA > 0;
          sensor.material.opacity = p.senA;
          sensor.material.color.copy(acc.line);
          sensor.position.z = -D.stack / 2 * s;
          const c = p.cam, el = c.el * Math.PI / 180, az = c.az * Math.PI / 180, tg = new Vector3(c.x, c.y, c.z);
          cam.position.set(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)).multiplyScalar(1500).add(tg);
          cam.lookAt(tg);
          // the zoom narrows the window around the subject (not around the optical axis): the subject stays beside the card
          const zoom = Math.max(1, c.zoom * view.zs), hw = view.hw / zoom, hh = view.half / zoom;
          cam.zoom = 1;
          const sx = view.sx + (c.px || 0);       // px: extra shift of the subject to the right, in widths of the window (the landing page moves it in and out)
          cam.left = -hw - sx * 2 * hw; cam.right = hw - sx * 2 * hw;
          cam.top = hh - view.sy * 2 * hh; cam.bottom = -hh - view.sy * 2 * hh;
          cam.updateProjectionMatrix();
          last = p;
          later();
        }

        box.insertBefore(cv, box.firstChild);
        if (window.ResizeObserver) new ResizeObserver(fit).observe(box); else addEventListener("resize", fit);
        fit();
        resolve({ draw: draw, fit: fit, snap: snap });
      }, undefined, reject);
    });
  }
};
