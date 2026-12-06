// Technical drawing of the Hardware page (drawing.njk, class dt): the steps of the chapter, the poses of the parts and of the camera, and who shows them.
// With WebGL (and motion allowed) the 3D scene (scene3d.js, loaded when the chapter comes near the window) draws the poses and moves between them while the page scrolls;
// otherwise, and until it has loaded, the still picture of the step is shown (drawing/step-<n>.webp, made from the same scene by scripts/build-stills.mjs).
// chapters.js calls window.gamiqDrawing(stage, reducedMotion) once and then show(n) (at once) or go(n) (animated) when the step changes.
(function () {
  "use strict";
  var SELF = document.currentScript && document.currentScript.src;      // the 3D scene lies next to this script (same version suffix)

  // steps: state of the offsets (0 exploded, 1 frame closed, 2 assembled), the part kinds in the accent colour, display / rings / sensor mark shown, two units stacked
  var STEPS = [
    { state: 0, hl: [], display: 0, ring: 0, sensor: 0, stack: 0, cam: { az: -45, el: 35.3, zoom: 1, x: 0, y: 0, z: -45 } },
    { state: 1, hl: ["back", "side", "hook", "corner"], display: 0, ring: 0, sensor: 0, stack: 0, cam: { az: -28, el: 38, zoom: 1.45, x: 0, y: 0, z: -25 } },
    { state: 1, hl: ["back"], display: 0, ring: 0, sensor: 0, stack: 0, cam: { az: -50, el: 58, zoom: 1.4, x: 0, y: 0, z: -50 } },
    { state: 2, hl: ["display"], display: 1, ring: 0, sensor: 0, stack: 0, cam: { az: -45, el: 42, zoom: 1.5, x: 0, y: 0, z: -25 } },
    { state: 2, hl: ["bufu", "bufl"], display: 1, ring: 0, sensor: 0, stack: 0, cam: { az: -45, el: 26, zoom: 2.1, x: 120, y: -120, z: -10 } },
    { state: 2, hl: ["cover"], display: 1, ring: 0, sensor: 0, stack: 0, cam: { az: 45, el: 26, zoom: 2.1, x: 120, y: 120, z: -10 } },
    { state: 2, hl: ["bufu", "bufl", "ring"], display: 1, ring: 1, sensor: 1, stack: 0, cam: { az: 0, el: 20, zoom: 1.8, x: 135, y: 0, z: -35 } },
    { state: 2, hl: [], display: 1, ring: 1, sensor: 0, stack: 1, cam: { az: -38, el: 32, zoom: 1.3, x: 0, y: 0, z: -45 } }
  ];
  // (az: turn about the vertical axis in degrees, 0 = looking at the side with the hooks, -45 = at the near corner; el: tilt; zoom: 1 = the whole exploded unit in view; x y z: the point looked at, mm.
  //  Used by the 3D scene only; it moves from step to step with the parts.)
  // while the parts come together (and the other way round): when each kind starts, in ms; the display arrives last
  var DELAY = { back: 0, foot: 0, bufl: 70, cover: 140, bufu: 210, display: 420 };
  var DISPLAY_KEY = -50;
  var GROUPS = { display: 1, bufu: 2, bufl: 3, cover: 4 };
  var MOVE = 650, FADE = 260, CAMT = 1300;

  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }

  function rgb(css) {
    var m = String(css).trim();
    if (m.charAt(0) === "#") {
      if (m.length === 4) m = "#" + m[1] + m[1] + m[2] + m[2] + m[3] + m[3];
      return [parseInt(m.slice(1, 3), 16), parseInt(m.slice(3, 5), 16), parseInt(m.slice(5, 7), 16)];
    }
    var n = m.match(/[\d.]+/g) || [0, 0, 0];
    return [+n[0], +n[1], +n[2]];
  }
  function mix(a, b, f) { return [a[0] * f + b[0] * (1 - f), a[1] * f + b[1] * (1 - f), a[2] * f + b[2] * (1 - f)]; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // the colours of the 3D scene from the tokens: three tones, the LED dot, the line; the normal and the accent version
  function colours() {
    var st = getComputedStyle(document.documentElement);
    var t = function (n) { return rgb(st.getPropertyValue("--" + n)); };
    var bg = t("bg"), text = t("text"), muted = t("muted"), accent = t("accent");
    return {
      n: { tone: [mix(muted, bg, 0.46), mix(muted, bg, 0.27), mix(muted, bg, 0.11), mix(muted, bg, 0.55)], line: muted },
      a: { tone: [mix(accent, bg, 0.80), mix(accent, bg, 0.54), mix(accent, bg, 0.30), accent], line: mix(accent, text, 0.4) }
    };
  }

  window.gamiqDrawing = function (stage, reduced) {
    var box = stage.querySelector(".dsvg"), img = stage.querySelector(".dfall");
    if (!box) return null;
    var D = JSON.parse(box.getAttribute("data-scene"));
    var stills = box.getAttribute("data-stills");
    var g3 = null;
    var cur = poseOf(STEPS.length - 1), want = -1, shown = -1, busy = false, token = 0, raf = 0;

    function has(e, n) { return (" " + e.getAttribute("data-step") + " ").indexOf(" " + n + " ") >= 0; }
    function cards(n) { [].forEach.call(stage.querySelectorAll(".co"), function (e) { e.classList.toggle("on", n >= 0 && has(e, n)); }); }

    // the pose of a step: z offset (mm) of every kind, the share of each kind in the accent colour, opacity and height of display, rings, sensor mark, the stack (0 one unit, 1 two), the camera
    function poseOf(n) {
      var s = STEPS[n], off = D.offsets[s.state], p = { z: {}, hl: {}, dispA: s.display, dispZ: s.display ? 0 : D.lift, ringA: s.ring, senA: s.sensor, stack: s.stack, cam: s.cam };
      D.instances.forEach(function (i) { p.z[i.kind] = off[i.kind] || 0; p.hl[i.kind] = 0; });
      s.hl.forEach(function (k) { p.hl[k] = 1; });
      return p;
    }

    function draw() { if (g3) g3.draw(cur); }

    // from a pose to another: the parts move one after the other (the display arrives last, leaves first), highlights and extras fade, the camera moves
    function blend(from, to, ms, dir) {
      var maxd = 0;
      for (var k in DELAY) if (DELAY[k] > maxd) maxd = DELAY[k];
      var p = { z: {}, hl: {}, dispA: 0, dispZ: 0, ringA: 0, senA: 0, stack: 0, cam: {} };
      var t = Math.max(0, ms);
      var f = function (k, dur) {
        var d = DELAY[k] || 0;
        d = dir >= 0 ? d : maxd - d;
        return ease(clamp((t - d) / dur));
      };
      for (var k in to.z) p.z[k] = lerp(from.z[k], to.z[k], f(k, MOVE));
      for (var h in to.hl) p.hl[h] = lerp(from.hl[h], to.hl[h], ease(clamp(t / FADE)));
      var fd = f("display", MOVE);
      p.dispA = lerp(from.dispA, to.dispA, ease(clamp(fd * 2)));
      p.dispZ = lerp(from.dispZ, to.dispZ, fd);
      p.ringA = lerp(from.ringA, to.ringA, ease(clamp(t / FADE)));
      p.senA = lerp(from.senA, to.senA, ease(clamp(t / FADE)));
      p.stack = lerp(from.stack, to.stack, ease(clamp(t / (MOVE + 300))));
      var fc = ease(clamp(t / CAMT));
      for (var c in to.cam) p.cam[c] = c === "zoom" ? Math.exp(lerp(Math.log(from.cam[c]), Math.log(to.cam[c]), fc)) : lerp(from.cam[c], to.cam[c], fc);
      return p;
    }
    function total(a, b) {
      var moves = a.stack !== b.stack || a.dispA !== b.dispA;
      for (var k in b.z) if (a.z[k] !== b.z[k]) moves = true;
      return Math.max(moves ? 210 + MOVE + 220 : FADE + 80, CAMT + 80);
    }

    function play(n) {
      var from = cur, to = poseOf(n), dir = n > shown ? 1 : -1, t0 = 0, dur = total(from, to), id = ++token;
      busy = true;
      cards(-1);
      return new Promise(function (done) {
        function tick(now) {
          if (id !== token) return done();
          if (!t0) t0 = now;
          var ms = now - t0;
          cur = blend(from, to, ms, dir);
          draw();
          if (ms < dur) raf = requestAnimationFrame(tick);
          else { cur = to; draw(); done(); }
        }
        raf = requestAnimationFrame(tick);
      });
    }

    function show(n) {
      token++;
      busy = false;
      shown = want = n;
      cur = poseOf(n);
      cards(n);
      if (img) img.src = stills + n + ".webp";
      draw();
    }

    function go(n) {
      want = n;
      if (n === shown) return;
      if (reduced || !g3 || shown < 0) return show(n);
      if (busy) return;
      var to = n;
      play(to).then(function () {
        busy = false;
        shown = to;
        if (want !== shown) return go(want);
        cards(shown);
      });
    }

    // WebGL and motion allowed: the 3D scene takes over from the still picture
    function upgrade() {
      if (reduced || !SELF || !window.IntersectionObserver || !box.getAttribute("data-model")) return;
      try { var t = document.createElement("canvas"); if (!(t.getContext("webgl2") || t.getContext("webgl"))) return; } catch (e) { return; }
      var io = new IntersectionObserver(function (es) {
        if (!es[0].isIntersecting) return;
        io.disconnect();
        var s = document.createElement("script");
        s.src = SELF.replace(/drawing\.js/, "scene3d.js");
        s.onload = function () {
          window.gamiq3d.create({
            box: stage.querySelector(".stage"), data: D, palette: colours(), modelUrl: new URL(box.getAttribute("data-model"), document.baseURI).href,
            label: { alt: box.getAttribute("data-label") || "" }
          }).then(function (g) { g3 = g; stage.classList.add("d3on"); draw(); }, function () { });
        };
        document.head.appendChild(s);
      }, { rootMargin: "400px" });
      io.observe(stage);
    }

    // for scripts/build-stills.mjs: a picture of a step from the scene (w x h css pixels at density dpr), null while the scene has not loaded
    window.gamiqStills = function (n, w, h, dpr) { return g3 ? g3.snap(poseOf(n), w, h, dpr) : null; };

    cards(STEPS.length - 1);
    upgrade();
    return { show: show, go: go };
  };
})();
