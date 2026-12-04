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

  // Stages of the game type pages (setup.njk): the set-up build-up (.bd) and the roles (.rbox). While scrolled, every anchor step is one step of the stage
  // (html.stepped: windows at least 560 px high, otherwise the last step shows). A change of step: the description crosses over at once, the pictures fade out,
  // are swapped while invisible and fade in again. In the build-up the Wi-Fi line is as wide as the wider row of the step (--lw) and eases to the new width;
  // the rows get the height of the tallest step (--uh, --dh), so the frame keeps its size.
  var big = matchMedia("(min-width: 320px) and (min-height: 560px)");   // large windows and phones in portrait; landscape phones show the last step
  var resized = true;

  function makeStage(stage) {
    var anchors = [].slice.call(stage.querySelectorAll(".anchors i"));
    var bd = stage.querySelector(".bd");
    var ur = stage.querySelector(".urow");
    var dr = stage.querySelector(".drow");
    var step = -1, want = 0, swap = 0;

    // data-step is one step or, in the technical drawing, a list of steps ("2 3 4 5")
    function has(e, n) { return (" " + e.getAttribute("data-step") + " ").indexOf(" " + n + " ") >= 0; }

    function text(n) {
      [].forEach.call(stage.querySelectorAll(".sinfo .v, .rtabs [data-step], .dt [data-step]"), function (e) { e.classList.toggle("on", has(e, n)); });
    }


    // Technical drawing (drawing.njk, class dt): every change of step runs in turns: labels and texts fade out, the parts move to their new place,
    // the states and the colours cross over, the new labels and texts fade in. Without stepping or with reduced motion the step is shown at once.
    var dtc = null;
    if (stage.classList.contains("dt")) dtc = (function () {
      var svg = stage.querySelector("svg");
      var kz = +svg.getAttribute("data-pxmm"), dy = +svg.getAttribute("data-dy");
      var off = JSON.parse(svg.getAttribute("data-off"));
      var sts = [].slice.call(stage.querySelectorAll(".st"));
      var lo = stage.querySelector("#u-lo"), up = stage.querySelector("#u-up");
      var cur = -1, want = 0, busy = false;
      var ease = "cubic-bezier(.45,0,.2,1)";

      function stOf(n) {
        for (var i = 0; i < sts.length; i++) if (has(sts[i], n)) return +sts[i].getAttribute("data-state");
        return 0;
      }
      function stEl(k) { return stage.querySelector('.st[data-state="' + k + '"]'); }
      function set(sel, n) { [].forEach.call(stage.querySelectorAll(sel), function (e) { e.classList.toggle("on", has(e, n)); }); }
      function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
      function reset() {
        [].forEach.call(stage.querySelectorAll(".mv, .fk, .st, #u-up"), function (e) {
          e.getAnimations().forEach(function (a) { a.cancel(); });
          if (e.classList.contains("mv") || e.classList.contains("fk")) { e.style.opacity = ""; e.style.transform = ""; }
        });
        [].forEach.call(sts, function (e) { e.style.transition = ""; });
        lo.style.visibility = "";
      }
      var ZOOM = [1, 1, 1.18, 1.12];      // phones: the assembled states are zoomed in (the css only uses it on phones); both exploded states keep one scale
      function zoom(k) { svg.style.setProperty("--z", ZOOM[k]); }
      function show(n) {
        reset();
        var k = stOf(n);
        zoom(k);
        sts.forEach(function (e) { e.classList.toggle("on", +e.getAttribute("data-state") === k); });
        set(".ac", n);
        set(".lb, .co", n);
      }
      function quick(e, on) { e.style.transition = "none"; e.classList.toggle("on", on); e.getBoundingClientRect(); }

      // two units: the lower unit (state 2) moves down while the upper one comes in from above, and the other way round
      function stackIn() {
        var st2 = stEl(2), st3 = stEl(3);
        zoom(3);
        lo.style.visibility = "hidden";
        quick(st3, true);
        var a = st2.animate([{ transform: "translateY(0px)" }, { transform: "translateY(" + dy / 2 + "px)" }], { duration: 750, easing: ease, fill: "forwards" });
        var b = up.animate([{ transform: "translateY(" + (-dy / 2 - 90) + "px)", opacity: 0 }, { transform: "translateY(" + (-dy / 2) + "px)", opacity: 1 }], { duration: 750, easing: ease, fill: "forwards" });
        return Promise.all([a.finished, b.finished]).then(function () {
          lo.style.visibility = "";
          quick(st2, false);
          return wait(60);
        }).then(reset);
      }
      function stackOut() {
        var st2 = stEl(2), st3 = stEl(3);
        zoom(2);
        lo.style.visibility = "hidden";
        quick(st2, true);
        var a = st2.animate([{ transform: "translateY(" + dy / 2 + "px)" }, { transform: "translateY(0px)" }], { duration: 750, easing: ease, fill: "both" });
        var b = up.animate([{ transform: "translateY(" + (-dy / 2) + "px)", opacity: 1 }, { transform: "translateY(" + (-dy / 2 - 90) + "px)", opacity: 0 }], { duration: 750, easing: ease, fill: "forwards" });
        return Promise.all([a.finished, b.finished]).then(function () {
          quick(st3, false);
          return wait(60);
        }).then(reset);
      }
      // From state i to the next state j. The parts that move are shown as their own pictures (nothing in front of them: .fk) while they move,
      // so they are complete all the way; the other parts cross over between the pictures of the two states. Going back (j < i) the display leaves and
      // the inside shows first, then the parts move apart; going forward the parts move together first, then the display arrives.
      // While this runs, all pictures sit in one layer and are ordered by depth every frame (the part nearer to the viewer is drawn later),
      // so parts overlap in the order they have in the standing picture.
      var MOVING = ["back", "bufl", "foot", "bufu", "cover", "display"];
      var LIFT = 70;     // mm: the display hovers above its place while it arrives or leaves
      var uz = +svg.getAttribute("data-uz");
      var layer = svg.querySelector(".layer");
      var fks = [].slice.call(stage.querySelectorAll(".fk"));
      function exists(s, k) { return k === "display" ? s === 2 : true; }
      function pos(s, k) { return k === "display" && s < 2 ? LIFT : off[s][k]; }
      function T(mm) { return "translateY(" + (-mm * kz) + "px)"; }
      function inst(e) { return e.getAttribute("data-k") + e.getAttribute("data-i"); }
      function fade(el, a, b, ms) { return el ? el.animate([{ opacity: a }, { opacity: b }], { duration: ms, easing: "ease", fill: "both" }).finished : null; }
      // the old picture stays fully opaque until the new one, faded in on top of it, is opaque too, then it goes at once: no dip of the picture in between
      function hold(el, ms) { return el ? el.animate([{ opacity: 1, offset: 0 }, { opacity: 1, offset: .999 }, { opacity: 0, offset: 1 }], { duration: ms, fill: "both" }).finished : null; }

      function hop(i, j) {
        if (i === 2 && j === 3) return stackIn();
        if (i === 3 && j === 2) return stackOut();
        var back = j < i, from = stEl(i), to = stEl(j), done = [], running = true, phase = 1, anim2 = null;
        var fe = [].slice.call(from.querySelectorAll(".mv")), te = [].slice.call(to.querySelectorAll(".mv"));
        var fm = {}, tm = {}, all = {};
        fe.forEach(function (e) { fm[inst(e)] = e; all[inst(e)] = e.getAttribute("data-k"); });
        te.forEach(function (e) { tm[inst(e)] = e; all[inst(e)] = e.getAttribute("data-k"); });
        var movers = MOVING.filter(function (k) { return (exists(i, k) || exists(j, k)) && (exists(i, k) !== exists(j, k) || pos(i, k) !== pos(j, k)); });
        var fk = fks.filter(function (f) { return movers.indexOf(f.getAttribute("data-k")) >= 0; });

        // the pictures take part in the order by depth
        var homes = [], items = [], shown = "";
        function take(el, k, s) { homes.push({ el: el, parent: el.parentNode }); items.push({ el: el, k: k, s: s, d: +el.getAttribute("data-d"), b: 0 }); }
        function above(el, on) { items.forEach(function (e) { if (e.el === el) e.b = on ? 0.02 : 0; }); }
        fe.forEach(function (e) { take(e, e.getAttribute("data-k"), i); });
        te.forEach(function (e) { take(e, e.getAttribute("data-k"), j); });
        fk.forEach(function (f) { take(f, f.getAttribute("data-k"), "f"); });
        function curPos(k) {
          if (phase === 2 && anim2) { var p = anim2.effect.getComputedTiming().progress; return pos(i, k) + (pos(j, k) - pos(i, k)) * (p == null ? 0 : p); }
          return pos(phase === 3 ? j : i, k);
        }
        function order() {
          items.forEach(function (e) { e.key = e.d + (e.s === "f" ? curPos(e.k) : pos(e.s, e.k)) * uz + e.b; });
          var sorted = items.map(function (e, n) { return { e: e, n: n }; }).sort(function (a, b) { return a.e.key - b.e.key || a.n - b.n; }).map(function (x) { return x.e; });
          var id = sorted.map(function (e) { return items.indexOf(e); }).join();
          if (id === shown) return;
          shown = id;
          sorted.forEach(function (e) { layer.appendChild(e.el); });
        }
        function tick() { if (running) { order(); requestAnimationFrame(tick); } }

        to.style.transition = "none";
        to.classList.add("on");
        te.forEach(function (m) { m.style.opacity = 0; });
        fk.forEach(function (f) { f.style.opacity = 0; f.style.transform = T(pos(i, f.getAttribute("data-k"))); });
        order();
        tick();

        // 1. the moving parts change over to their own pictures; going back the other parts cross over too
        fk.forEach(function (f) {
          if (exists(i, f.getAttribute("data-k"))) { above(f, true); done.push(hold(fm[inst(f)], 300), fade(f, 0, 1, 300)); }
        });
        if (back) Object.keys(all).forEach(function (n) {
          if (movers.indexOf(all[n]) < 0) { above(tm[n], true); done.push(hold(fm[n], 300), fade(tm[n], 0, 1, 300)); }
        });
        order();
        return Promise.all(done).then(function () {
          // 2. the parts move
          phase = 2;
          zoom(j);
          done = [];
          fk.forEach(function (f) {
            var k = f.getAttribute("data-k");
            var a = f.animate([{ transform: T(pos(i, k)) }, { transform: T(pos(j, k)) }], { duration: 650, easing: ease, fill: "both" });
            if (!anim2) anim2 = a;
            done.push(a.finished);
            // the display arrives opaque early (it hides the inside under it), and it goes early when it leaves (the inside shows)
            if (exists(i, k) !== exists(j, k)) {
              var arrive = exists(j, k);
              done.push(f.animate([{ opacity: arrive ? 0 : 1 }, { opacity: arrive ? 1 : 0 }], { duration: arrive ? 260 : 390, delay: arrive ? 0 : 0, easing: "ease", fill: "both" }).finished);
            }
          });
          return Promise.all(done);
        }).then(function () {
          // 3. the pictures of the new state cross over
          phase = 3;
          done = [];
          fk.forEach(function (f) {
            var k = f.getAttribute("data-k");
            above(f, false);
            if (exists(j, k)) { above(tm[inst(f)], true); done.push(fade(tm[inst(f)], 0, 1, 350), hold(f, 350)); }
            else done.push(fade(f, 0, 0, 350));
          });
          if (!back) Object.keys(all).forEach(function (n) {
            if (movers.indexOf(all[n]) < 0) { above(tm[n], true); done.push(hold(fm[n], 350), fade(tm[n], 0, 1, 350)); }
          });
          order();
          return Promise.all(done);
        }).then(function () {
          running = false;
          homes.forEach(function (h) { h.parent.appendChild(h.el); });
          from.style.transition = "none";
          from.classList.remove("on");
          from.getBoundingClientRect();
          reset();
        });
      }

      function go(n) {
        want = n;
        if (n === cur || busy) return;
        if (cur < 0 || rm || !de.classList.contains("stepped") || !de.classList.contains("anim")) { show(n); cur = n; return; }
        busy = true;
        var sa = stOf(cur), sb = stOf(n), p;
        set(".lb, .co", -1);
        p = wait(280);
        if (sa !== sb) {
          p = p.then(function () { set(".ac", -1); });
          var dir = sb > sa ? 1 : -1;
          for (var s = sa; s !== sb; s += dir) (function (x, y) { p = p.then(function () { return hop(x, y); }); })(s, s + dir);
        }
        p.then(function () { set(".ac", n); return wait(450); })
          .then(function () { set(".lb, .co", n); return wait(380); })
          .then(function () { cur = n; busy = false; if (want !== cur) go(want); });
      }
      return { go: go, show: function (n) { show(n); cur = n; } };
    })();

    function apply(n) {
      step = n;
      if (dtc) { dtc.show(n); return; }
      [].forEach.call(stage.querySelectorAll(".slot"), function (e) { e.classList.toggle("in", n >= +e.getAttribute("data-first")); });
      [].forEach.call(stage.querySelectorAll(".stk .v, .rstack .v"), function (e) { e.classList.toggle("on", +e.getAttribute("data-step") === n); });
      text(n);
      if (!bd) return;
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
      if (!bd) return;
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
      if (dtc) { step = n; dtc.go(n); return; }
      if (n === step || swap) return;
      if (step < 0 || stage.classList.contains("rs") || stage.classList.contains("dt") || rm || !de.classList.contains("stepped") || !de.classList.contains("anim")) return apply(n);
      text(n);
      stage.classList.add("swap");
      swap = setTimeout(function () {
        swap = 0;
        apply(want);
        requestAnimationFrame(function () { stage.classList.remove("swap"); });
      }, 400);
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
      measure: measure,
      frame: function (on) {
        var cur = anchors.length - 1;
        if (on) {
          cur = 0;
          anchors.forEach(function (a, i) { if (a.getBoundingClientRect().top <= 67 + (innerHeight - 67) / 2) cur = i; });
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
    if (on !== was || resized) { resized = false; stages.forEach(function (g) { g.measure(); }); }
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
  function onResize() { if (foot) de.style.setProperty("--fh", foot.offsetHeight + "px"); resized = true; tile(); onScroll(); }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onResize);
  addEventListener("load", onResize);
  onResize();
  if (stages.length) requestAnimationFrame(function () { de.classList.add("anim"); });
})();
