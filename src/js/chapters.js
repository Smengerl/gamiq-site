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

  // Build-up stage (setup.njk): while scrolled, every anchor step adds a unit or device (html.stepped: large windows only, otherwise the last step shows).
  var stage = document.querySelector(".build");
  var anchors = stage ? [].slice.call(stage.querySelectorAll(".anchors i")) : [];
  var big = matchMedia("(min-width: 900px) and (min-height: 640px)");
  var step = -1, resized = true;

  // A change of step: the description crosses over at once, the units and devices fade out, are swapped while invisible and fade in again (html.stepped);
  // otherwise the step is applied at once. The Wi-Fi line is as wide as the wider row of the step (--lw) and eases to the new width; the rows get
  // the height of the tallest step (--uh, --dh), so the frame keeps its size.
  var want = 0, swap = 0;
  var ur = stage ? stage.querySelector(".urow") : null;
  var dr = stage ? stage.querySelector(".drow") : null;
  var bd = stage ? stage.querySelector(".bd") : null;

  function text(n) {
    [].forEach.call(stage.querySelectorAll(".sinfo .v"), function (e) { e.classList.toggle("on", +e.getAttribute("data-step") === n); });
  }

  function apply(n) {
    step = n;
    [].forEach.call(stage.querySelectorAll(".slot"), function (e) { e.classList.toggle("in", n >= +e.getAttribute("data-first")); });
    [].forEach.call(stage.querySelectorAll(".stk .v"), function (e) { e.classList.toggle("on", +e.getAttribute("data-step") === n); });
    text(n);
    if (!de.classList.contains("stepped")) { bd.style.removeProperty("--lw"); return; }
    var w = 0;
    [ur, dr].forEach(function (r) {
      var sum = 0;
      [].forEach.call(r.querySelectorAll(".slot.in"), function (e) { sum += e.offsetWidth; });
      w = Math.max(w, sum);
    });
    bd.style.setProperty("--lw", Math.max(0, w - 16) + "px");
  }

  function measure() {
    if (!de.classList.contains("stepped")) { bd.style.removeProperty("--uh"); bd.style.removeProperty("--dh"); return; }
    var keep = step, uh = 0, dh = 0, an = de.classList.contains("anim");
    de.classList.remove("anim");
    bd.style.removeProperty("--uh"); bd.style.removeProperty("--dh");
    for (var n = 0; n < anchors.length; n++) {
      apply(n);
      uh = Math.max(uh, ur.offsetHeight); dh = Math.max(dh, dr.offsetHeight);
    }
    bd.style.setProperty("--uh", uh + "px"); bd.style.setProperty("--dh", dh + "px");
    apply(keep < 0 ? 0 : keep);
    bd.offsetWidth;
    if (an) de.classList.add("anim");
  }

  function setStep(n) {
    want = n;
    if (n === step || swap) return;
    if (step < 0 || rm || !de.classList.contains("stepped") || !de.classList.contains("anim")) return apply(n);
    text(n);
    stage.classList.add("swap");
    swap = setTimeout(function () {
      swap = 0;
      apply(want);
      requestAnimationFrame(function () { stage.classList.remove("swap"); });
    }, 260);
  }

  function stageFrame() {
    var on = big.matches && de.classList.contains("snap");
    var was = de.classList.contains("stepped");
    de.classList.toggle("stepped", on);
    if (on !== was || resized) { resized = false; measure(); }
    var cur = anchors.length - 1;
    if (on) {
      cur = 0;
      anchors.forEach(function (a, i) { if (a.getBoundingClientRect().top <= 67 + (innerHeight - 67) / 2) cur = i; });
    }
    setStep(cur);
  }

  function frame() {
    tick = 0;
    var y = scrollY;
    if (!rm) {
      if (dots) dots.style.transform = "translateY(" + (-y * 0.08) + "px)";
      if (cl) cl.style.transform = "translateY(" + (-y * 0.45) + "px)";
    }
    if (stage) stageFrame();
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
  function onResize() { resized = true; tile(); onScroll(); }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onResize);
  addEventListener("load", onResize);
  onResize();
  if (stage) requestAnimationFrame(function () { de.classList.add("anim"); });
})();
