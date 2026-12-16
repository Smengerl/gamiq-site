// The embedded page of the release site: as high as its content, without a background or title bar of its own.
// Needs the same origin (both are on the owner's github.io); elsewhere the frame keeps its height from site.css and scrolls.
(function () {
  var frame = document.querySelector("iframe.rel");
  // A version page has its own address: …/updates/#v4.9.0 opens it, and opening it in the frame sets the address.
  var VERSION = /\/(\d+\.\d+\.\d+)\/notes\.html$/, wanted = /^#v(\d+\.\d+\.\d+)$/.exec(location.hash);
  if (wanted && /\/official\//.test(frame.src)) frame.src = frame.src.replace(/index\.html$|$/, "") + wanted[1] + "/notes.html";
  // Table of contents of the manual: one button per chapter of the embedded page, the chapter in view is marked and named.
  var toc = document.querySelector(".rtabs.toc");
  function contents(doc) {
    if (!toc) return;
    var secs = [].filter.call(doc.querySelectorAll(".sec[id]"), function (s) { return s.querySelector(".sh b"); });
    toc.replaceChildren.apply(toc, secs.map(function (s, i) {
      var a = document.createElement("a"), n = document.createElement("i"), t = document.createElement("span");
      a.href = "#" + s.id; n.textContent = i + 1; t.textContent = JSON.parse(toc.getAttribute("data-short"))[s.id] || s.querySelector(".sh b").textContent;
      a.append(n, t);
      a.addEventListener("click", function (e) { e.preventDefault(); scrollTo({ top: top(s) - bar() + 1, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); });
      return a;
    }));
    toc.hidden = !secs.length;
    function top(s) { return frame.getBoundingClientRect().top + scrollY + s.getBoundingClientRect().top; }
    function bar() { return toc.getBoundingClientRect().height + (parseInt(getComputedStyle(document.documentElement).getPropertyValue("--navh"), 10) || 0); }
    function mark() {
      var cur = 0;
      secs.forEach(function (s, i) { if (top(s) - scrollY <= bar() + 8) cur = i; });
      [].forEach.call(toc.children, function (a, i) { a.classList.toggle("on", i === cur); });
    }
    function size() {
      toc.classList.remove("short");
      if (toc.scrollWidth > toc.clientWidth) toc.classList.add("short");
      mark();
    }
    addEventListener("scroll", mark, { passive: true });
    addEventListener("resize", size);
    size();
  }
  // The updates page: below the versions, what a club has to know (the hint) and, apart from it, the legal text (the written offer), folded.
  function boxes(doc, style) {
    var offer = doc.getElementById("written-offer"), hint = document.getElementById("rel-hint");
    if (!offer || !hint) return;
    offer.before(doc.importNode(hint.content, true));
    var fold = doc.createElement("details");
    fold.open = location.hash === "#written-offer";
    fold.append(doc.importNode(document.getElementById("rel-offer").content, true), offer.querySelector(".body"));
    offer.replaceChildren(fold);
    var title = fold.querySelector(".body > b");
    if (title) title.remove();   // the summary names it
    style.textContent += ".pg .hint{margin-top:32px}.pg .hint .body>b{display:flex;flex-wrap:wrap;align-items:center;gap:var(--sp-3);color:var(--text);font-size:var(--fs-18)}"
      + ".pg .hint .chip{margin:0}.pg #written-offer{border-top:var(--stroke) solid var(--panel-line);background:var(--bg)}"
      + "#written-offer summary{box-sizing:border-box;min-height:var(--touch);padding:var(--sp-3) var(--sp-4);cursor:pointer;color:var(--muted);font-size:var(--fs-15)}";
  }
  function fit() {
    var doc;
    try { doc = frame.contentDocument; } catch (e) { return; }
    if (!doc || !doc.body || doc.location.href === "about:blank" || doc.documentElement.dataset.fitted) return;
    doc.documentElement.dataset.fitted = "1";
    var version = VERSION.exec(doc.location.pathname);
    if (/\/official\//.test(doc.location.pathname)) history.replaceState(null, "", version ? "#v" + version[1] : location.pathname);
    var style = doc.createElement("style");
    // no own head, edges or heading size: the site's page head stands above, the text starts where the site's text starts
    style.textContent = "[id]{scroll-margin-top:112px}html,body{background:transparent!important}.pg{min-height:0!important}"
      + ".pg .intro,.pg main>p.lead,.pg main>h1:has(+p.lead),.pg main>h1:has(+div.lead),.pg main>h1+div.lead{display:none!important}"
      + ".pg main{max-width:none!important;margin:0!important;padding:0!important}.pg main:not(.rel)>*{max-width:46em}"
      + ".pg .sec .sh b{font:800 " + getComputedStyle(document.documentElement).getPropertyValue("--fs-36") + "/1.15 var(--font-num)}";
    doc.head.appendChild(style);
    boxes(doc, style);
    contents(doc);
    [].forEach.call(doc.links, function (a) { if (a.origin !== doc.location.origin || a.pathname.indexOf("/gamiq-releases/") !== 0) a.target = "_top"; });
    new ResizeObserver(function () { frame.style.height = Math.ceil(doc.body.getBoundingClientRect().height) + "px"; }).observe(doc.body);
    if (location.hash) {
      var el = doc.getElementById(location.hash.slice(1));
      if (el) setTimeout(function () { el.scrollIntoView(); }, 100);
    }
  }
  frame.addEventListener("load", fit);
  fit();
})();
