// What the pages do in a browser. The built site (_site, `npm run build` first) is served at the address it has live; the raw data of the release
// pages (gamiq-releases, #796) is answered from test/fixtures/official in the format of gamiq's ship/notes/export.py.
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";

const ORIGIN = "https://smengerl.github.io";
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png" };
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
    if (url.pathname.startsWith("/gamiq-releases/official/")) {
      const data = join("test", "fixtures", url.pathname.slice("/gamiq-releases/".length));
      if (!existsSync(data)) return route.fulfill({ status: 404, body: "" });
      return route.fulfill({ contentType: extname(data) === ".json" ? "application/json" : "image/png", body: readFileSync(data), headers: { "access-control-allow-origin": "*" } });
    }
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

test("the language menu opens by click only, stays open while the mouse moves down to it, and Escape closes it", async () => {
  const t = await open("de/hardware/");
  const button = t.page.locator("nav .lang-dd .dd-t"), menu = t.page.locator("nav .lang-dd ul");
  await button.hover();
  await t.page.waitForTimeout(250);
  assert.equal(await menu.isVisible(), false, "hovering does not open it");
  await button.click();
  await menu.waitFor({ state: "visible" });
  const b = await button.boundingBox();
  await t.page.mouse.move(b.x + b.width / 2, b.y + b.height + 40);
  assert.equal(await menu.isVisible(), true);
  await t.page.keyboard.press("Escape");
  assert.equal(await menu.isVisible(), false);
  await t.close();
});

test("a narrow title bar shows every entry whole", async () => {
  for (const lang of ["de", "es"]) {
    const t = await open(`${lang}/`, { viewport: { width: 320, height: 640 } });
    const cut = await t.page.locator("nav .links").evaluate((row) => [...row.children].filter((e) => e.getBoundingClientRect().right > innerWidth).length);
    assert.equal(cut, 0, lang);
    await t.close();
  }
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

test("the manual: chapters from the data, the version in its head, a bar with one button per chapter", async () => {
  const t = await open("de/manual/");
  await t.page.waitForSelector(".rd-sec");
  assert.deepEqual(await t.page.locator(".rbar .rtabs a").evaluateAll((a) => a.map((x) => x.getAttribute("href"))), ["#every-start", "#faq", "#notes"], "one pill for every chapter and, last, one for the notes, all scroll");
  assert.match(await t.page.locator(".rbar .rtabs a.on").innerText(), /Vor dem Spiel/, "the page starts with use");
  assert.deepEqual(await t.page.locator(".rbar .rtabs a i").allInnerTexts(), ["1", "2", "3"]);
  assert.equal(await t.page.locator("h1").innerText(), "GAMiq Handbuch");
  assert.equal(await t.page.locator(".rtop .rb-back").getAttribute("href"), "../updates/");
  assert.equal(await t.page.locator(".rd-chapters + .rd-cols#notes").count(), 1, "the notes of the version stand below the chapters");
  assert.equal(await t.page.locator("#step-one").count(), 1, "an item keeps the anchor of the data");
  assert.equal(await t.page.locator(".rd-gq img").getAttribute("src"), "https://smengerl.github.io/gamiq-releases/official/4.1.0/img/pic.png");
  assert.equal(await t.page.locator(".rd a", { hasText: "Write to us" }).getAttribute("href"), "../#kontakt", "a link to the website is built here, not written in the data");
  assert.equal(await t.page.locator(".rd-fallback").count(), 0, "the German manual exists");
  assert.doesNotMatch(await t.page.locator(".rd").innerText(), /\bnull\b/, "an absent part leaves no text behind");
  await t.close();
});

test("a language without a file shows English and says so; a version without a manual says that", async () => {
  const t = await open("fr/manual/");
  await t.page.waitForSelector(".rd-sec");
  assert.equal(await t.page.locator(".rd-fallback").count(), 1);
  assert.equal(await t.page.locator(".rd-sh b").first().innerText(), "Every start");
  await t.close();
  const u = await open("de/manual/?v=4.0.0");
  await u.page.waitForSelector(".rd-cols");
  assert.match(await u.page.locator(".rbar .rtabs").innerText(), /kein Handbuch/, "the hint stands in the bar where the chapter pills would be");
  assert.equal(await u.page.locator(".rbar .rtabs a").count(), 1, "a version without a manual has only the notes pill");
  await u.close();
});

test("the updates: all versions newest first, a row opens the release (without a display of its checks), the manual of that version and the versions of the same MAJOR", async () => {
  const t = await open("de/updates/");
  await t.page.waitForSelector(".rd-row");
  assert.deepEqual(await t.page.locator(".rd-row .rd-tx b").evaluateAll((b) => b.map((x) => x.firstChild.textContent)), ["v4.1.0", "v4.0.0", "v3.0.0"]);
  await t.page.locator(".rd-tx small", { hasText: "Schnelleres Koppeln" }).waitFor();
  assert.match(await t.page.locator(".rd-hint").innerText(), /MAJOR.*\n+.*erste Zahl/s);
  assert.equal(await t.page.locator(".rd-foot a").getAttribute("href"), "https://github.com/Smengerl/gamiq-releases/blob/main/written-offer.md");
  assert.equal(await t.page.locator("nav .links > a[aria-current]").innerText(), "Updates", "the overview marks Updates in the title bar");
  await t.page.locator(".rd-row", { hasText: "v4.1.0" }).click();
  await t.page.waitForSelector(".rd-cols");
  const url = new URL(t.page.url());
  assert.equal(url.pathname.replace(/^.*\/de\//, "/de/"), "/de/manual/", "a version is a page of the manual from the first moment");
  assert.equal(url.search, "?v=4.1.0");
  assert.equal(await t.page.locator("nav .links > a[aria-current]").innerText(), "Handbuch");
  assert.equal(await t.page.locator("h1").innerText(), "GAMiq Handbuch");
  assert.equal(await t.page.locator(".rd-vtl li").count(), 2, "4.1.0 and 4.0.0 share the MAJOR version 4");
  assert.equal(await t.page.locator(".rtop a.rb-k[href]").getAttribute("href"), "?v=4.0.0", "the stepper goes to the version before");
  assert.equal(await t.page.locator(".rtop .rb-k.rb-off").count(), 1, "the latest version has no next: the key stays, greyed out");
  assert.equal(await t.page.locator(".rtop .rb-k.rb-off").getAttribute("href"), null, "a greyed key leads nowhere");
  await t.close();
});

test("the bar of a version is a box in the text and a bar of the whole width once it is docked under the title bar", async () => {
  const t = await open("de/manual/?v=4.1.0");
  await t.page.waitForSelector(".rd-cols");
  assert.equal(await t.page.locator(".rbar.rb-stuck").count(), 0, "at the top it is a box");
  await t.page.evaluate(() => scrollTo({ top: 600, behavior: "instant" }));
  await t.page.waitForSelector(".rbar.rb-stuck");
  assert.equal(await t.page.locator(".rbar").evaluate((e) => Math.round(parseFloat(getComputedStyle(e, "::before").width)) === innerWidth), true, "the docked bar spans the window");
  await t.page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await t.page.waitForSelector(".rbar:not(.rb-stuck)");
  await t.close();
});

test("on a phone the keys row slides away after a scroll down and comes back only after a clear scroll up", async () => {
  const t = await open("de/manual/?v=4.1.0");
  await t.page.setViewportSize({ width: 375, height: 812 });
  await t.page.waitForSelector(".rd-cols");
  const to = (y) => t.page.evaluate((y) => new Promise((r) => { scrollTo({ top: y, behavior: "instant" }); setTimeout(r, 150); }), y);
  const away = () => t.page.locator(".rbar").evaluate((e) => e.classList.contains("rb-away"));
  await to(300);
  assert.equal(await away(), true, "it slides away after a scroll down");
  await to(280);
  assert.equal(await away(), true, "a small move up does not bring it back");
  await to(450);
  await to(400);
  assert.equal(await away(), true, "not after 50 px up either");
  await to(360);
  assert.equal(await away(), false, "after 90 px up from the lowest point it comes back");
  await t.close();
});

test("on a phone every pill keeps its words and the marked one stays inside the row", async () => {
  const t = await open("de/manual/");
  await t.page.setViewportSize({ width: 320, height: 700 });
  await t.page.waitForSelector(".rd-cols");
  const hidden = await t.page.locator(".rbar .rtabs a span").evaluateAll((a) => a.filter((x) => !x.offsetWidth).length);
  assert.equal(hidden, 0, "no pill shrinks to a bare number");
  await t.page.locator(".rbar .rtabs a", { hasText: "Neuerungen" }).click();
  await t.page.waitForFunction(() => {
    const a = document.querySelector(".rbar .rtabs a.on"), r = a.getBoundingClientRect(), row = a.parentElement.getBoundingClientRect();
    return /Neuerungen/.test(a.textContent) && r.left >= row.left - 1 && r.right <= row.right + 1;
  });
  await t.close();
});

test("an old address of a version page leads to the manual page; every pill scrolls, none changes the page", async () => {
  const t = await open("de/updates/?v=4.1.0");
  await t.page.waitForURL(/\/de\/manual\/\?v=4\.1\.0/);
  await t.page.waitForSelector(".rd-cols");
  await t.page.locator(".rbar .rtabs a", { hasText: "Fragen" }).click();
  await t.page.waitForFunction(() => location.hash === "#faq");
  assert.match(t.page.url(), /\/de\/manual\/\?v=4\.1\.0#faq$/, "the same page, only the part changes");
  await t.page.locator(".rbar .rtabs a", { hasText: "Neuerungen" }).click();
  await t.page.waitForFunction(() => location.hash === "#notes");
  assert.match(t.page.url(), /\/de\/manual\/\?v=4\.1\.0#notes$/);
  await t.close();
});

test("the data is shown as text only: no script, no non-https link, an explanation opens by click", async () => {
  const t = await open("de/updates/?v=3.0.0");
  await t.page.waitForSelector(".rd-cols");
  assert.equal(await t.page.locator(".rd img").count(), 0, "markup in the data stays text");
  assert.match(await t.page.locator(".rd-card").innerText(), /<img src=x onerror=alert\(2\)>/);
  assert.equal(await t.page.locator('.rd a[href^="javascript:"]').count(), 0);
  assert.equal(await t.page.locator('.rd-card a[href="https://example.org/"]').count(), 1);
  await t.page.locator(".note-t").click();
  await t.page.locator(".note-tip:popover-open").waitFor();
  await t.close();
});

test("the address of the data is replaced only on localhost", async () => {
  const t = await open("de/manual/?data=https://evil.example/official/");
  await t.page.waitForSelector(".rd-sec");   // read from the fixed address (the fixtures), the parameter is ignored
  await t.close();
});

test("the explanation at a federation's name opens by click and by hovering, and closes again", async () => {
  const t = await open("de/basketball/");
  const term = t.page.locator(".facts .note-t"), tip = t.page.locator(".note-tip:popover-open");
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

test("a game page: the first Tab skips the title bar, pictures that open large have a name, narrow buttons keep their words", async () => {
  const t = await open("de/basketball/", { viewport: { width: 320, height: 700 } });
  await t.page.keyboard.press("Tab");
  assert.equal(await t.page.evaluate(() => document.activeElement.textContent), "Zum Inhalt");
  await t.page.keyboard.press("Enter");
  assert.equal(await t.page.evaluate(() => location.hash + document.activeElement.id), "#mainmain");
  const names = await t.page.locator('[role="button"][tabindex="0"]').evaluateAll((a) => a.map((x) => x.getAttribute("aria-label")));
  assert.ok(names.length && names.every((n) => /^Vergrößern: ./.test(n)), names.join(" | "));
  const bare = await t.page.locator(".rtabs a span").evaluateAll((a) => a.filter((x) => getComputedStyle(x).display === "none").length);
  assert.equal(bare, 0);
  await t.close();
});

test("on a phone the hardware chapter keeps its marked button inside the row", async () => {
  const t = await open("de/hardware/", { viewport: { width: 390, height: 844 } });
  const inside = () => t.page.waitForFunction(() => [...document.querySelectorAll(".build .rtabs")].every((b) => {
    const a = b.querySelector("a.on").getBoundingClientRect(), r = b.getBoundingClientRect();
    return a.left >= r.left - 1 && a.right <= r.right + 1;
  }), null, { timeout: 3000 });
  await inside();
  const last = t.page.locator(".build .rtabs").first().locator("a").last();
  await last.click();
  await inside();
  await t.close();
});
