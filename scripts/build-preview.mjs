// The pictures a shared link shows (src/preview/<lang>.png, 1200 × 630): the logo, the headline of the landing page and three panel pictures, rendered in
// headless Chrome. Run `npm run build:preview` after a change of the headline or of the panel pictures; the results are committed.
import { chromium } from "playwright-core";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";

const css = readFileSync("src/css/tokens.css", "utf8");
const PANELS = ["clock_run", "ju_full", "iv_work_time"];
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
mkdirSync("src/preview", { recursive: true });
for (const file of readdirSync("src/_data/i18n").filter((f) => f.endsWith(".json"))) {
  const t = JSON.parse(readFileSync(`src/_data/i18n/${file}`, "utf8"));
  const lang = t.meta.lang;
  const panels = PANELS.map((n) => `<img src="data:image/webp;base64,${readFileSync(`src/assets/${lang}/panels/${n}.webp`, "base64")}">`).join("");
  await page.setContent(`<style>${css} body { margin: 0; width: 1200px; height: 630px; background: var(--bg); color: var(--text); font: 400 32px/1.4 var(--font-num);
      display: flex; flex-direction: column; justify-content: center; gap: 32px; padding: 0 72px; box-sizing: border-box; }
    .logo { display: flex; align-items: center; gap: 16px; font-weight: 800; }
    .logo i { width: 28px; height: 28px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #ffe2a0, #ff9a1a 55%, #b45000); }
    h1 { margin: 0; font-size: 56px; line-height: 1.15; }
    .p { display: flex; gap: 32px; } .p img { width: 256px; height: 256px; border: var(--rule) solid var(--line); }</style>
    <div class="logo"><i></i>GAMiq</div><h1>${t.hero.h1}</h1><div class="p">${panels}</div>`, { waitUntil: "load" });
  await page.screenshot({ path: `src/preview/${lang}.png` });
}
await browser.close();
