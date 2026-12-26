// Landing page and sub pages: parallax of the background layer (dots 0.08, court 0.45 of the scroll), the court tile repeated while it
// is scrolled out of view, and (html.snap, set on every page) the dots at the right edge. Snapping itself is CSS only (site.css).
// Build-up stage of the Hardware page (html.stepped): the step follows the scroll position. Without this script the page is complete: the layer stands still, the stage shows its last step.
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

  // Stage: the technical drawing of the Hardware page (.dt). While scrolled, every anchor step is
  // one step of the stage (html.stepped: windows at least 560 px high, otherwise the last step shows).
  var big = matchMedia("(min-width: 320px) and (min-height: 560px)");   // large windows and phones in portrait; landscape phones show the last step

  function makeStage(stage) {
    var anchors = [].slice.call(stage.querySelectorAll(".anchors i"));
    var step = -1;
    var bar = stage.querySelector(".rtabs"), keep = bar && gamiq.keep(bar);

    // data-step is one step or, in the technical drawing, a list of steps ("2 3 4 5")
    function mark(sel, n) { [].forEach.call(stage.querySelectorAll(sel), function (e) { e.classList.toggle("on", gamiq.has(e, n)); }); }

    // Technical drawing (drawing.njk, class dt): drawing.js draws the unit; go(n) moves the parts to step n (without script the page shows the picture of the last step).
    var dtc = stage.classList.contains("dt") && window.gamiqDrawing ? window.gamiqDrawing(stage, rm) : null;

    function setStep(n) {
      if (dtc) { var moved = n !== step; step = n; mark(".rtabs a", n); if (moved && keep) keep(); dtc.go(n); return; }   // every frame comes here: only a new step moves the row
      if (n === step) return;
      step = n;
      mark(".rstack .v, .rtabs [data-step], .dt [data-step]", n);
      if (keep) keep();
    }

    // the tabs of the stage scroll to the step (the anchor of the step, or the target itself when the page is not stepped)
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
          var navh = gamiq.navh();
          anchors.forEach(function (a, i) { if (a.getBoundingClientRect().top <= navh + (innerHeight - navh) / 2) cur = i; });
        }
        setStep(cur);
      }
    };
  }

  var stages = [].slice.call(document.querySelectorAll(".build")).map(makeStage);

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
    rail.setAttribute("aria-label", document.body.dataset.chapters);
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

  // the last chapter and the footer fill the window together (site.css, --fh), so its end shows no rest of the chapter before
  var foot = document.querySelector("footer");
  function onResize() { if (foot) de.style.setProperty("--fh", foot.offsetHeight + "px"); tile(); onScroll(); }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onResize);
  addEventListener("load", onResize);
  onResize();
  if (stages.length) requestAnimationFrame(function () { de.classList.add("anim"); });
})();
