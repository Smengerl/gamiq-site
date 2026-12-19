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

test("the manual: chapters from the data, the version in its head, a bar with one button per chapter", async () => {
  const t = await open("de/manual/");
  await t.page.waitForSelector(".rd-sec");
  assert.equal(await t.page.locator(".rd-version, .rd-lead").evaluateAll((e) => e.filter((x) => x.closest(".rd-cols") === null).length), 0, "no line between the notes and the chapters");
  assert.deepEqual(await t.page.locator(".rtabs.toc a").evaluateAll((a) => a.map((x) => x.getAttribute("href"))), ["#notes", "#every-start", "#faq"], "the notes are the first part of the page: one pill for them and one for every chapter, all scroll");
  assert.match(await t.page.locator(".rtabs.toc a.on").innerText(), /Neuerungen/, "at the top the notes are marked");
  assert.deepEqual(await t.page.locator(".rtabs.toc a i").allInnerTexts(), ["1", "2", "3"], "the notes are number 1, the chapters go on from 2");
  assert.equal(await t.page.locator("h1").innerText(), "GAMiq Handbuch");
  assert.equal(await t.page.locator(".rtop .rb-back").getAttribute("href"), "../updates/");
  assert.equal(await t.page.locator(".rd-cols#notes").count(), 1, "the notes of the version stand above the chapters");
  assert.equal(await t.page.locator(".rbar .rtop").count(), 1, "keys and pills are one panel");
  assert.equal(await t.page.locator(".rbar").evaluate((e) => getComputedStyle(e).position + " " + getComputedStyle(e).backgroundColor), "sticky rgb(10, 10, 10)", "the whole panel stays under the title bar and covers what scrolls beneath");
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
  assert.match(await u.page.locator(".rtabs.toc").innerText(), /keine Anleitung/, "the hint stands in the bar where the chapter pills would be");
  assert.doesNotMatch(await u.page.locator(".rd").innerText(), /keine Anleitung/);
  assert.equal(await u.page.locator(".rtabs.toc a").count(), 1, "a version without a manual has only the notes pill");
  assert.equal(await u.page.locator(".rtop .rb-k.rb-off").count(), 0);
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
  assert.equal(await t.page.locator("nav .links > a[aria-current]").innerText(), "Anleitung");
  assert.equal(await t.page.locator("h1").innerText(), "GAMiq Handbuch");
  assert.equal(await t.page.locator(".rd-chips").count(), 0, "the means of the check are in the data but not shown");
  assert.equal(await t.page.locator(".rd-vtl li").count(), 2, "4.1.0 and 4.0.0 share the MAJOR version 4");
  assert.equal(await t.page.locator(".rtop a.rb-k[href]").getAttribute("href"), "?v=4.0.0", "the stepper goes to the version before");
  assert.equal(await t.page.locator(".rtop .rb-k.rb-off").count(), 1, "the latest version has no next: the key stays, greyed out");
  assert.equal(await t.page.locator(".rtop .rb-k.rb-off").getAttribute("aria-disabled"), "true");
  assert.equal(await t.page.locator(".rtop .rb-k.rb-off").getAttribute("href"), null, "a greyed key leads nowhere");
  assert.notEqual(await t.page.locator(".rtop .rb-k.rb-off").evaluate((e) => getComputedStyle(e).visibility), "hidden");
  await t.close();
});

test("the bar of a version is a box in the text and a bar of the whole width once it is docked under the title bar", async () => {
  const t = await open("de/manual/?v=4.1.0");
  await t.page.waitForSelector(".rd-cols");
  assert.equal(await t.page.locator(".rbar.rb-stuck").count(), 0, "at the top it is a box");
  await t.page.evaluate(() => scrollTo({ top: 600, behavior: "instant" }));
  await t.page.waitForSelector(".rbar.rb-stuck");
  assert.equal(await t.page.locator("html.rb-docked").count(), 1, "the title bar gives its strong line to the bar");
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

test("an old address of a version page leads to the manual page; every pill scrolls, none changes the page", async () => {
  const t = await open("de/updates/?v=4.1.0");
  await t.page.waitForURL(/\/de\/manual\/\?v=4\.1\.0/);
  await t.page.waitForSelector(".rd-cols");
  await t.page.locator(".rtabs.toc a", { hasText: "Fragen" }).click();
  await t.page.waitForFunction(() => location.hash === "#faq");
  assert.match(t.page.url(), /\/de\/manual\/\?v=4\.1\.0#faq$/, "the same page, only the part changes");
  await t.page.locator(".rtabs.toc a", { hasText: "Neuerungen" }).click();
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
  await t.page.locator(".rd-note-t").click();
  await t.page.locator(".rd-note-tip:popover-open").waitFor();
  await t.close();
});

test("the address of the data is replaced only on localhost", async () => {
  const t = await open("de/manual/?data=https://evil.example/official/");
  await t.page.waitForSelector(".rd-sec");   // read from the fixed address (the fixtures), the parameter is ignored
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
