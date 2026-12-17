// What the pages do in a browser. The built site (_site, `npm run build` first) is served at the address it has live, so that the frame
// pages are on the same origin as the release pages, as in production; those are replaced by a small stand-in with the structure
// src/js/embed.js relies on (gamiq: ship/tests/test_site_contract.py holds the real pages to the same structure).
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";

const ORIGIN = "https://smengerl.github.io";
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png" };
const MANUAL = `<!doctype html><html lang="de"><head><title>m</title></head><body><div class="pg"><main>
<p class="lead intro">Intro of the release site</p>
<section class="sec" id="every-start"><div class="sh"><b>Every start</b></div><p>a</p></section>
<section class="sec" id="faq"><div class="sh"><b>Questions</b></div><p><a href="https://example.org/">away</a></p></section>
<section class="bub" id="written-offer"><div class="body"><b>Offer</b><p>the legal text</p></div></section>
</main></div></body></html>`;

let browser;
before(async () => { browser = await chromium.launch({ channel: "chrome" }); });
after(async () => { await browser?.close(); });

async function open(path, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce", ...options });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    if (url.pathname.startsWith("/gamiq-releases/")) return route.fulfill({ contentType: TYPES[".html"], body: MANUAL });
    let file = join("_site", url.pathname.replace(/^\/gamiq-site\//, ""));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) return route.fulfill({ status: 404, body: "" });
    let body = readFileSync(file);
    // a real navigation to mailto: opens the mail program of the computer the test runs on: the page keeps the address instead
    if (extname(file) === ".html") body = body.toString().replace('location.href = "mailto:', 'window.mail = "mailto:');
    return route.fulfill({ contentType: TYPES[extname(file)] || "application/octet-stream", body });
  });
  await page.goto(`${ORIGIN}/gamiq-site/${path}`);
  return { page, errors, close: async () => { assert.deepEqual(errors, []); await context.close(); } };
}

test("the contact form prepares a mail with what was typed and sends nothing itself", async () => {
  const t = await open("de/");
  assert.ok((await t.page.content()).includes('window.mail = "mailto:'), "the form's script is not the one this test knows: it would open the mail program");
  await t.page.fill("#f1", "TSV Test");
  await t.page.fill("#f2", "2");
  await t.page.fill("#f3", "a & b");
  await t.page.click("#cf button[type=submit]");
  const url = await t.page.evaluate(() => window.mail);
  assert.match(url, /^mailto:[^?]+@[^?]+\?subject=/);
  assert.ok(decodeURIComponent(url).endsWith("&body=TSV Test\n2\n\na & b"), url);
  await t.close();
});

test("the stage turns, stops on the pause button, and a display behind comes to the front before it opens", async () => {
  const t = await open("de/", { reducedMotion: "no-preference" });
  const front = t.page.locator('.stage li[data-d="0"] a');
  const first = await front.getAttribute("href");
  await t.page.waitForFunction((h) => document.querySelector('.stage li[data-d="0"] a').getAttribute("href") !== h, first);
  await t.page.locator(".stage .pause").click();
  await t.page.mouse.move(0, 0);
  const held = await front.getAttribute("href");
  await t.page.waitForTimeout(3500);
  assert.equal(await front.getAttribute("href"), held);
  const behind = t.page.locator('.stage li[data-d="1"] a');
  const href = await behind.getAttribute("href");
  const box = await behind.boundingBox();
  await t.page.mouse.click(box.x + box.width - 8, box.y + box.height / 3);   // its free edge, beside the front one
  assert.equal(await front.getAttribute("href"), href);
  assert.match(t.page.url(), /\/de\/$/);
  await t.page.waitForTimeout(700);
  await front.click();
  await t.page.waitForURL(`**/de/${href}`);
  await t.close();
});

// every language of gamiq's list, by its own name
const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const languageNames = json("../src/_data/gamiq-languages.json").codes.map((c) => json(`../src/_data/i18n/${c}.json`).meta.name);

test("the language menu names every language, marks the page's own and leads to the same page", async () => {
  const t = await open("de/hardware/", { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  const button = t.page.locator("nav .lang-dd .dd-t"), menu = t.page.locator("nav .lang-dd ul");
  assert.equal(await button.innerText(), "DE");
  assert.ok((await t.page.locator("nav").first().boundingBox()).height < 130, "the title bar takes two rows");
  await button.tap();
  await menu.waitFor({ state: "visible" });
  assert.deepEqual(await menu.locator("a").allInnerTexts(), languageNames);
  assert.equal(await menu.locator("[aria-current]").innerText(), "Deutsch");
  const box = await menu.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 390, "the menu stays on the screen");
  await menu.getByText("English").tap();
  await t.page.waitForURL("**/en/hardware/");
  await t.close();
});

test("the language menu opens by click only and hangs right under its button, in a one-row and a two-row header", async () => {
  for (const width of [1280, 800]) {
    const t = await open("de/hardware/", { viewport: { width, height: 800 } });
    const button = t.page.locator("nav .lang-dd .dd-t"), menu = t.page.locator("nav .lang-dd ul");
    await button.hover();
    await t.page.waitForTimeout(250);
    assert.equal(await menu.isVisible(), false, `${width}: hovering does not open it`);
    await button.click();
    await menu.waitFor({ state: "visible" });
    const b = await button.boundingBox(), m = await menu.boundingBox();
    assert.ok(Math.abs(m.y - (b.y + b.height)) <= 2, `${width}: the menu starts at the button's lower edge (${m.y} vs ${b.y + b.height})`);
    assert.ok(Math.abs(m.x + m.width - (b.x + b.width)) <= 2, `${width}: it ends at the button's right edge`);
    await t.page.mouse.move(b.x + b.width / 2, b.y + b.height + 40);
    assert.equal(await menu.isVisible(), true, `${width}: moving down to the menu keeps it open`);
    await t.page.keyboard.press("Escape");
    assert.equal(await menu.isVisible(), false, `${width}: Escape closes it`);
    await t.close();
  }
});

test("a narrow title bar says that there is more and scrolls there", async () => {
  const t = await open("de/", { viewport: { width: 360, height: 740 } });
  const right = t.page.locator("nav .more-r"), left = t.page.locator("nav .more-l"), row = t.page.locator("nav .links");
  await t.page.waitForSelector("nav .more-r.on");
  assert.equal(await left.evaluate((e) => e.classList.contains("on")), false);
  await right.click();
  await t.page.waitForSelector("nav .more-l.on");
  assert.ok((await row.evaluate((e) => e.scrollLeft)) > 0);
  await t.close();
});

test("on a touch screen a tap opens the menu of the game types and a tap elsewhere closes it", async () => {
  const t = await open("de/", { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  const button = t.page.locator("nav .links .dd-t");
  const menu = t.page.locator("nav .links .dd ul");
  assert.equal(await menu.isVisible(), false);
  await button.tap();
  await menu.waitFor({ state: "visible" });
  assert.equal(await button.getAttribute("aria-expanded"), "true");
  await t.page.touchscreen.tap(20, 780);   // below the open menu
  await menu.waitFor({ state: "hidden" });
  assert.equal(await button.getAttribute("aria-expanded"), "false");
  await t.close();
});

test("a picture of a game type page opens large, by tap and by keyboard, and closes again", async () => {
  const t = await open("de/basketball/");
  const picture = t.page.locator('[role="button"].gq:visible, [role="button"].dev:visible').first();
  await picture.click();
  await t.page.waitForSelector("dialog.zoom[open]");
  await t.page.keyboard.press("Escape");
  await t.page.waitForSelector("dialog.zoom[open]", { state: "detached" });
  await picture.press("Enter");
  await t.page.waitForSelector("dialog.zoom[open]");
  await t.page.locator("dialog.zoom button").click();
  await t.page.waitForSelector("dialog.zoom[open]", { state: "detached" });
  await t.close();
});

test("the manual in its frame: chapter buttons, no second head, the height of its content, links away leave the frame", async () => {
  const t = await open("de/manual/");
  await t.page.waitForSelector(".rtabs.toc a");
  assert.deepEqual(await t.page.locator(".rtabs.toc a").evaluateAll((a) => a.map((x) => x.getAttribute("href"))), ["#every-start", "#faq"]);
  const inner = t.page.frameLocator("iframe.rel");
  assert.equal(await inner.locator(".intro").isVisible(), false);
  assert.equal(await inner.locator("a").getAttribute("target"), "_top");
  await t.page.waitForFunction(() => { const f = document.querySelector("iframe.rel"); return Math.abs(f.getBoundingClientRect().height - f.contentDocument.body.getBoundingClientRect().height) <= 1; });
  await t.close();
});

test("below the versions: the hint about the first number, then the written offer, folded", async () => {
  const t = await open("de/updates/");
  const frame = t.page.frameLocator("iframe.rel");
  const offer = frame.locator("#written-offer");
  await frame.locator(".hint + #written-offer").waitFor();
  assert.match(await frame.locator(".hint").innerText(), /MAJOR.*\n+.*erste Zahl/s);
  assert.equal(await offer.getByText("the legal text").isVisible(), false);
  await offer.locator("summary").click();
  await offer.getByText("the legal text").waitFor();
  await t.close();
});

test("the address of a version opens its page in the frame of the updates", async () => {
  const t = await open("de/updates/#v2.1.0");
  await t.page.waitForFunction(() => document.querySelector("iframe.rel").contentDocument?.location.pathname.endsWith("/official/de/2.1.0/notes.html"));
  await t.page.waitForFunction(() => location.hash === "#v2.1.0");
  await t.close();
});

test("the explanation at a federation's name opens by click and by hovering, and closes again", async () => {
  const t = await open("de/basketball/");
  const term = t.page.locator(".note-t"), tip = t.page.locator(".note-tip:popover-open");
  assert.equal(await tip.count(), 0);
  await term.click();
  await tip.waitFor();
  await t.page.keyboard.press("Escape");
  await tip.waitFor({ state: "detached" });
  await t.page.mouse.move(0, 0);
  await term.hover();
  await tip.waitFor();
  await t.page.mouse.move(0, 700);
  await tip.waitFor({ state: "detached" });
  await t.close();
});
