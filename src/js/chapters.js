// Landing page and sub pages: parallax of the background layer (dots 0.08, court 0.45 of the scroll), the court tile repeated while it
// is scrolled out of view, and (html.snap, set on every page) the dots at the right edge. Snapping itself is CSS only (site.css).
// Build-up stage of the game type pages (html.stepped): the step follows the scroll position. Without this script the page is complete: the layer stands still, the stage shows its last step.
(function () {
  var de = document.documentElement;
  var rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var dots = document.querySelector(".bgl .dots");
  var cl = document.querySelector(".bgl .cl");
  var secs = de.classList.contains("snap") ? [].slice.call(document.querySelectorAll(".hero, .pghead, section")) : [];
  var links = [];
  var tick = 0;

  function tile() {
    if (!cl) return;
    var h = cl.firstElementChild.getBoundingClientRect().height;
    if (!h) return;
    var need = Math.ceil(((de.scrollHeight - innerHeight) * 0.45 + innerHeight) / h) + 1;
    while (cl.children.length < need) cl.appendChild(cl.firstElementChild.cloneNode(true));
    while (cl.children.length > need) cl.removeChild(cl.lastElementChild);
  }

  // Stages: the roles of a game type page (.rs) and the technical drawing of the Hardware page (.dt). While scrolled, every anchor step is
  // one step of the stage (html.stepped: windows at least 560 px high, otherwise the last step shows).
  var big = matchMedia("(min-width: 320px) and (min-height: 560px)");   // large windows and phones in portrait; landscape phones show the last step

  function makeStage(stage) {
    var anchors = [].slice.call(stage.querySelectorAll(".anchors i"));
    var step = -1;

    // data-step is one step or, in the technical drawing, a list of steps ("2 3 4 5")
    function has(e, n) { return (" " + e.getAttribute("data-step") + " ").indexOf(" " + n + " ") >= 0; }

    function mark(sel, n) { [].forEach.call(stage.querySelectorAll(sel), function (e) { e.classList.toggle("on", has(e, n)); }); }

    // Technical drawing (drawing.njk, class dt): drawing.js draws the unit; go(n) moves the parts to step n (without script the page shows the picture of the last step).
    var dtc = stage.classList.contains("dt") && window.gamiqDrawing ? window.gamiqDrawing(stage, rm) : null;

    function setStep(n) {
      if (dtc) { step = n; mark(".rtabs a", n); dtc.go(n); return; }
      if (n === step) return;
      step = n;
      mark(".rstack .v, .rtabs [data-step], .dt [data-step]", n);
    }

    // the tabs of the roles stage scroll to the step of their role (the anchor of the step, or the role itself when the page is not stepped)
    [].forEach.call(stage.querySelectorAll(".rtabs a"), function (a) {
      a.addEventListener("click", function (e) {
        var i = +a.getAttribute("data-step");
        var t = de.classList.contains("stepped") ? anchors[i] : document.getElementById(a.getAttribute("href").slice(1));
        if (!t) return;
        e.preventDefault();
        t.scrollIntoView({ behavior: rm ? "auto" : "smooth", block: "start" });
      });
    });

    return {
      el: stage,
      frame: function (on) {
        var cur = anchors.length - 1;
        if (on) {
          cur = 0;
          anchors.forEach(function (a, i) { if (a.getBoundingClientRect().top <= parseInt(getComputedStyle(de).getPropertyValue("--navh"), 10) + (innerHeight - parseInt(getComputedStyle(de).getPropertyValue("--navh"), 10)) / 2) cur = i; });
        }
        setStep(cur);
      }
    };
  }

  var stages = [].slice.call(document.querySelectorAll(".build")).map(makeStage);

  // Set-ups of a game type page (.tb): the buttons switch in place.
  [].forEach.call(document.querySelectorAll(".tb"), function (tb) {
    function show(n) {
      [].forEach.call(tb.querySelectorAll(".slot"), function (e) { e.classList.toggle("in", n >= +e.getAttribute("data-first")); });
      [].forEach.call(tb.querySelectorAll(".stk .v, .sinfo .v, .rtabs a"), function (e) { e.classList.toggle("on", +e.getAttribute("data-step") === n); });
    }
    [].forEach.call(tb.querySelectorAll(".rtabs a"), function (a) {
      a.addEventListener("click", function (e) { e.preventDefault(); show(+a.getAttribute("data-step")); fitTabs(); });
    });
    tb.classList.add("js");
    show(0);
  });

  // A button bar that does not fit in one row shows numbers only, and the title of the active button. Its width changes with the
  // layout of its chapter (the scroll stage sets in after the first paint), so every bar is watched.
  function fitTabs() {
    [].forEach.call(document.querySelectorAll(".rtabs:not(.toc)"), function (bar) {
      bar.classList.remove("short");
      if (bar.scrollWidth > bar.clientWidth) bar.classList.add("short");
    });
  }

  // Pictures of the game type pages open large on a tap (they keep their frame).
  var zoomable = [].slice.call(document.querySelectorAll(".tb .gq, .tb .dev, .rstack .gq, .rstack .dev"));
  if (zoomable.length) {
    var box = document.createElement("dialog");
    box.className = "zoom";
    document.body.appendChild(box);
    box.addEventListener("click", function () { box.close(); });
    zoomable.forEach(function (el) {
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      function open() {
        var c = el.cloneNode(true), b = document.createElement("button");
        c.removeAttribute("tabindex"); c.removeAttribute("role");
        b.textContent = "×"; b.autofocus = true; b.setAttribute("aria-label", "Close");
        box.replaceChildren(b, c);
        box.showModal();
      }
      el.addEventListener("click", open);
      el.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    });
  }

  function stageFrame() {
    var on = big.matches && de.classList.contains("snap");
    var was = de.classList.contains("stepped");
    de.classList.toggle("stepped", on);
    if (on !== was) tile();   // the stepped chapters change the page height
    stages.forEach(function (g) { g.frame(on); });
    // a stage fills the screen: snapping becomes mandatory (CSS on phones), so that a swipe moves exactly one step
    var fill = on && stages.some(function (g) { var r = g.el.getBoundingClientRect(); return r.top <= 70 && r.bottom >= innerHeight - 2; });
    de.classList.toggle("snapstage", fill);
  }

  function frame() {
    tick = 0;
    var y = scrollY;
    if (!rm) {
      if (dots) dots.style.backgroundPositionY = (-y * 0.08 % 8) + "px";   // the pattern repeats every 8 px, so it covers the window at every scroll position
      if (cl) cl.style.transform = "translateY(" + (-y * 0.45) + "px)";
    }
    if (stages.length) stageFrame();
    var cur = 0;
    secs.forEach(function (s, i) { if (s.getBoundingClientRect().top <= innerHeight / 2) cur = i; });
    links.forEach(function (a, i) { a.classList.toggle("on", i === cur); });
  }

  if (secs.length > 1) {
    var rail = document.createElement("nav");
    rail.className = "rail";
    rail.setAttribute("aria-label", "Chapters");
    secs.forEach(function (s, i) {
      if (!s.id) s.id = "kap" + i;
      var h = s.querySelector("h1, h2");
      var a = document.createElement("a");
      a.href = "#" + s.id;
      a.setAttribute("aria-label", h ? h.textContent.trim() : s.id);
      rail.appendChild(a);
      links.push(a);
    });
    document.body.appendChild(rail);
  }

  function onScroll() { if (!tick) tick = requestAnimationFrame(frame); }
  // Film strip of the hero (site.css .strip): scrolls 32 px/s to the left, endlessly over a copy of the row (hidden from screen readers);
  // stops while the pointer is on it, the keyboard is in it or a finger moves it, and goes on 3 s after the last touch. Off screen it rests.
  var strip = document.querySelector("[data-strip]");
  if (strip && !rm) (function () {
    var row = strip.firstElementChild, first = row.firstElementChild;
    [].slice.call(row.children).forEach(function (e) {
      var c = e.cloneNode(true);
      c.setAttribute("aria-hidden", "true");
      [].forEach.call(c.querySelectorAll("img"), function (i) { i.alt = ""; });
      row.appendChild(c);
    });
    var copy = row.children[row.children.length / 2];
    var pos = 0, set = -1, last = 0, hold = 0, hover = false, seen = true;
    function span() { return copy.offsetLeft - first.offsetLeft; }
    function step(now) {
      var dt = last ? Math.min(now - last, 100) : 0;
      last = now;
      if (!hover && now > hold) {
        pos += dt * 0.032;
        if (pos >= span()) pos -= span();
        set = pos;
        strip.scrollLeft = pos;
      }
      if (seen) requestAnimationFrame(step); else last = 0;
    }
    strip.addEventListener("scroll", function () {
      if (Math.abs(strip.scrollLeft - set) < 2) return;
      pos = strip.scrollLeft;
      if (pos >= span()) { pos -= span(); strip.scrollLeft = pos; }
      set = pos;
      hold = performance.now() + 3000;
    }, { passive: true });
    strip.addEventListener("mouseenter", function () { hover = true; });
    strip.addEventListener("mouseleave", function () { hover = false; });
    strip.addEventListener("focusin", function () { hover = true; });
    strip.addEventListener("focusout", function () { hover = false; });
    strip.addEventListener("pointerdown", function () { hold = performance.now() + 3000; });
    new IntersectionObserver(function (es) {
      var was = seen;
      seen = es[0].isIntersecting;
      if (seen && !was) requestAnimationFrame(step);
    }).observe(strip);
    requestAnimationFrame(step);
  })();

  // the last chapter and the footer fill the window together (site.css, --fh), so its end shows no rest of the chapter before
  var foot = document.querySelector("footer");
  function onResize() { if (foot) de.style.setProperty("--fh", foot.offsetHeight + "px"); fitTabs(); tile(); onScroll(); }
  if (window.ResizeObserver) { var ro = new ResizeObserver(fitTabs); [].forEach.call(document.querySelectorAll(".rtabs:not(.toc)"), function (b) { ro.observe(b); }); }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onResize);
  addEventListener("load", onResize);
  onResize();
  if (stages.length) requestAnimationFrame(function () { de.classList.add("anim"); });
})();
