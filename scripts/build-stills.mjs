// The still pictures of the Hardware page: one per step of the technical drawing (src/drawing/step-<n>.webp), rendered from the site's own 3D scene
// (scene3d.js, model, camera pose of each step in drawing.js) in headless Chrome, so they can never differ from the 3D view. They are the fallback without
// WebGL or with reduced motion, the picture before the scene has loaded, and the exploded view (step 0) of the landing page.
// Needs Google Chrome (playwright-core drives the installed one, nothing is downloaded). Records size and the fingerprint of the inputs in src/_data/stills.json.
// Run by `npm run sync` when the inputs changed, or by hand: npm run build:stills. Generated, do not edit.
import { chromium } from "playwright-core";
import sharp from "sharp";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { inputsHash, stepCount } from "./lib/drawing-hash.mjs";

const W = 1200, H = 750, DPR = 1, PAGE = `/${JSON.parse(readFileSync(new URL("../src/_data/gamiq-languages.json", import.meta.url), "utf8")).default}/hardware/`;
const N = stepCount();
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".png": "image/png" };

mkdirSync("src/drawing", { recursive: true });
// the templates need the size of the pictures: record it first, the fingerprint when the pictures exist
writeFileSync("src/_data/stills.json", JSON.stringify({ w: W, h: H, exploded: { w: W, h: H }, hash: "" }, null, 2) + "\n");
const build = spawnSync("npx", ["eleventy"], { stdio: "inherit" });
if (build.status) process.exit(build.status);

const server = createServer((req, res) => {
  let p = normalize(decodeURIComponent(req.url.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  if (p.endsWith("/")) p += "index.html";
  const f = join("_site", p);
  if (!existsSync(f)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(f)] || "application/octet-stream" }).end(readFileSync(f));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}${PAGE}`;
let exploded;

let browser;
try {
  browser = await chromium.launch({ channel: "chrome", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 }, colorScheme: "light", reducedMotion: "no-preference" })).newPage();
  page.on("pageerror", (e) => console.error("page:", e.message));
  await page.goto(url, { waitUntil: "load" });
  await page.evaluate(() => document.querySelector("#details").scrollIntoView());   // the scene loads when the chapter comes near the window
  await page.waitForSelector(".dt.d3on", { timeout: 60000 });
  for (let n = 0; n < N; n++) {
    const png = await page.evaluate(([i, w, h, d]) => window.gamiqStills(i, w, h, d), [n, W, H, DPR]);
    if (!png) throw new Error(`step ${n}: the scene gave no picture`);
    await sharp(Buffer.from(png.split(",")[1], "base64")).webp({ quality: 84, effort: 6 }).toFile(`src/drawing/step-${n}.webp`);
    console.log(`step-${n}.webp`);
  }
  // The landing page shows the exploded view as large as the 3D unit: step 0 at twice the density, without its empty margins.
  const big = await page.evaluate(([w, h]) => window.gamiqStills(0, w, h, 2), [W, H]);
  if (!big) throw new Error("exploded view: the scene gave no picture");
  exploded = await sharp(Buffer.from(big.split(",")[1], "base64")).trim().webp({ quality: 84, effort: 6 }).toFile("src/drawing/exploded.webp");
  console.log("exploded.webp");
} finally {
  if (browser) await browser.close();
  server.close();
}
writeFileSync("src/_data/stills.json", JSON.stringify({ w: W, h: H, exploded: { w: exploded.width, h: exploded.height }, hash: inputsHash() }, null, 2) + "\n");
console.log(`stills: ${N} pictures, ${W}x${H}`);
