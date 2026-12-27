// The bar of a version on the manual page (releases.js calls it once the page is rendered): the keys row (back, stepper, version) and the pills of the notes
// and of every chapter; a pill scrolls to its part, the pill of the part in view is marked, the box docks under the title bar as a bar of the whole width (site CSS .rbar)
// and on a phone the keys row slides away while scrolling down. Call: gamiqVersionBar({ index, version, items, noManual, secs, ui, el, href }): items = [{ id, title, notes }],
// secs = their elements, ui = the texts (rd), el = releases.js's element builder, href(path, version) = its address builder (it keeps ?data= on localhost).
window.gamiqVersionBar = function (c) {
  var index = c.index, version = c.version, ui = c.ui, el = c.el, href = c.href;
  function versionBar() {
    var box = document.querySelector(".rbar"), top = document.querySelector(".rtop"), toc = document.querySelector(".rbar .rtabs");
    if (!box || !top || !toc) return null;
    var at = index.versions.findIndex(function (v) { return v.version === version; });
    function key(v, sign, label) {
      if (!v) { var off = el("span", "rb-k rb-off", sign); off.setAttribute("aria-hidden", "true"); return off; }   // no version there: the key stays, greyed out, so the layout does not change
      var a = el("a", "rb-k", sign);
      a.href = href("", v.version);
      a.addEventListener("click", function () { if (document.querySelector('.rbar .rtabs a.on[href="#notes"]')) a.href = href("", v.version) + "#notes"; });   // stepping through the notes stays in them
      a.setAttribute("aria-label", label + " v" + v.version);
      return a;
    }
    var back = el("a", "rb-back", "‹ " + ui.all);
    back.href = href("../updates/");
    top.replaceChildren(back, key(index.versions[at + 1], "‹", ui.prev), el("b", "rb-v", "v" + version), key(index.versions[at - 1], "›", ui.next));
    top.setAttribute("role", "navigation");
    top.setAttribute("aria-label", ui.releases);
    var short = JSON.parse(toc.getAttribute("data-short") || "{}"), n = 0;   // every pill has a number and its word; a row wider than the window scrolls
    toc.replaceChildren.apply(toc, c.items.map(function (it) {
      var a = el("a", it.notes ? "nw" : "", [el("i", "", ++n), el("span", "", it.notes ? ui.tab_notes : short[it.id] || it.title)]);
      a.href = "#" + it.id;
      return a;
    }).concat(c.noManual ? el("span", "rb-none", ui.nomanual) : []));   // where the chapters would be
    toc.setAttribute("role", "navigation");
    toc.setAttribute("aria-label", ui.notes_for.replace("{v}", version));
    box.hidden = false;
    return toc;
  }
  // a pill scrolls to its part, the pill of the part in view is marked and kept inside the row: on a phone it scrolls sideways, a wide window wraps it.
  // On a phone the keys row slides away under the title bar when scrolling down and comes back when scrolling up; the pills stay.
  function scrollPills(toc, secs) {
    var box = toc.closest(".rbar"), pills = [].slice.call(toc.querySelectorAll("a")), narrow = matchMedia("(max-width: 640px)"), rootStyle = document.documentElement.style;
    function hide() { return narrow.matches ? toc.offsetTop - 8 : 0; }   // what the bar hides above the pills when it has slid away
    var GAP = 20;   // the room between the bar and the heading a jump ends at (scroll-margin-top, releases.css)
    // the lower edge of the docked bar, with the keys row slid away or not
    function bar(away) { return gamiq.navh() + box.offsetHeight - (away ? hide() : 0); }
    function dock() {   // docked under the title bar the box turns into a bar of the whole width (CSS)
      var on = scrollY > 0 && box.getBoundingClientRect().top <= (parseFloat(getComputedStyle(box).top) || 0) + 1;
      box.classList.toggle("rb-stuck", on);
      document.documentElement.classList.toggle("rb-docked", on);
    }
    function layout() { rootStyle.setProperty("--rb-hide", hide() + "px"); rootStyle.setProperty("--rb-h", box.offsetHeight - hide() + "px"); }
    pills.forEach(function (a, i) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        history.replaceState(null, "", "#" + secs[i].id);
        // the keys row is as slide() will leave it at the target: a jump down slides it away, a jump up brings it back
        var top = secs[i].getBoundingClientRect().top + scrollY - GAP, y = scrollY, was = box.classList.contains("rb-away");
        var to = top - bar(false), away = narrow.matches && to > 120 && (to > y ? was || to - y >= 24 : was && y - to < 80);
        scrollTo({ top: top - bar(away) + 1, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      });
    });
    var shown = -1;
    function mark() {
      var cur = 0;
      secs.forEach(function (s, i) { if (s.getBoundingClientRect().top <= bar(box.classList.contains("rb-away")) + GAP + 16) cur = i; });
      if (cur !== shown) {
        shown = cur;
        pills.forEach(function (a, i) { a.classList.toggle("on", i === cur); if (i === cur) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
        var p = pills[cur];   // the row only, never the page: scrollIntoView would move both
        if (p) toc.scrollTo({ left: p.offsetLeft - toc.offsetLeft - (toc.clientWidth - p.offsetWidth) / 2 });
      }
      layout();
      dock();
    }
    // hysteresis: the keys row slides away after 24 px down and comes back only after 80 px up from the lowest point, so a small jerk or a rubber band does not bring it back
    var ref = scrollY;
    function slide() {
      var y = scrollY;
      if (!narrow.matches) { box.classList.remove("rb-away"); ref = y; return; }
      if (box.classList.contains("rb-away")) {
        if (y > ref) ref = y;
        else if (ref - y >= 80 || y < 120) { box.classList.remove("rb-away"); ref = y; }
      } else {
        if (y < ref) ref = y;
        else if (y - ref >= 24 && y > 120) { box.classList.add("rb-away"); ref = y; }
      }
    }
    box.addEventListener("focusin", function () { box.classList.remove("rb-away"); });
    addEventListener("scroll", function () { slide(); mark(); }, { passive: true });
    addEventListener("resize", function () { mark(); box.classList.remove("rb-away"); });
    mark();
  }
  var toc = versionBar();
  if (toc) scrollPills(toc, c.secs);
};
