// Technical drawing of the Hardware page (drawing.njk, class dt): draws the parts of a unit on a canvas and moves them while the page scrolls through the steps.
// The parts are pictures (src/drawing/<id>.webp, scripts/build-sprites.py): red = tone of the area, green = line, alpha = the part. Here they are coloured with the site tokens
// (the same maths as palette() in build-sprites.py), a highlight is the accent colour version drawn over the normal one.
// The parts overlap as seen from the camera: they are drawn from far to near (key + height), every frame while they move; two stacked units are drawn one after the other.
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

  window.gamiqDrawing = function (stage, reduced) {
    var cv = stage.querySelector(".dcv");
    var sheet = stage.querySelector(".dsheet");
    if (!cv || !cv.getContext) return null;
    var D = JSON.parse(cv.getAttribute("data-scene"));
    var base = cv.getAttribute("data-dir");
    var ctx = cv.getContext("2d");
    var K = D.k, SC = D.scene;
    var imgs = {}, vars = {}, loaded = 0, ready = false, g3 = null, palette = null;
    var cur = poseOf(STEPS.length - 1), want = -1, shown = -1, busy = false, raf = 0, token = 0;

    function has(e, n) { return (" " + e.getAttribute("data-step") + " ").indexOf(" " + n + " ") >= 0; }
    function cards(n) { [].forEach.call(stage.querySelectorAll(".co"), function (e) { e.classList.toggle("on", n >= 0 && has(e, n)); }); }

    // the pose of a step: z offset (mm) of every kind, the share of each kind in the accent colour, opacity and height of display, rings, sensor mark, and the stack (0 one unit, 1 two)
    function poseOf(n) {
      var s = STEPS[n], off = D.offsets[s.state], p = { z: {}, hl: {}, dispA: s.display, dispZ: s.display ? 0 : D.lift, ringA: s.ring, senA: s.sensor, stack: s.stack, cam: s.cam };
      D.instances.forEach(function (i) { p.z[i.kind] = off[i.kind] || 0; p.hl[i.kind] = 0; });
      s.hl.forEach(function (k) { p.hl[k] = 1; });
      return p;
    }

    function colours() {
      var st = getComputedStyle(document.documentElement);
      var t = function (n) { return rgb(st.getPropertyValue("--" + n)); };
      var bg = t("bg"), text = t("text"), muted = t("muted"), accent = t("accent");
      return {
        n: { tone: [mix(muted, bg, 0.46), mix(muted, bg, 0.27), mix(muted, bg, 0.11), mix(muted, bg, 0.55)], line: muted, lw: 0.9 },
        a: { tone: [mix(accent, bg, 0.80), mix(accent, bg, 0.54), mix(accent, bg, 0.30), accent], line: mix(accent, text, 0.4), lw: 1 },
        accent: accent
      };
    }

    function colour(img, pal, gid) {
      var w = img.naturalWidth, h = img.naturalHeight;
      var c = document.createElement("canvas");
      c.width = w; c.height = h;
      var x = c.getContext("2d");
      x.drawImage(img, 0, 0);
      var d = x.getImageData(0, 0, w, h), a = d.data;
      for (var i = 0; i < a.length; i += 4) {
        if (!a[i + 3]) continue;
        if (gid && a[i + 2] !== gid) { a[i + 3] = 0; continue; }
        var tc = pal.tone[a[i] > 3 ? 1 : a[i]], g = a[i + 1] / 255 * pal.lw;
        a[i] = tc[0] * (1 - g) + pal.line[0] * g;
        a[i + 1] = tc[1] * (1 - g) + pal.line[1] * g;
        a[i + 2] = tc[2] * (1 - g) + pal.line[2] * g;
      }
      x.putImageData(d, 0, 0);
      return c;
    }

    function build() {
      var col = colours();
      D.instances.forEach(function (i) { vars[i.id] = { n: colour(imgs[i.id], col.n), a: colour(imgs[i.id], col.a) }; });
      // the assembled picture: one canvas, and the accent version of each part that gets a highlight (blue channel of the sprite)
      var g = {};
      for (var k in GROUPS) g[k] = colour(imgs.assembled, col.a, GROUPS[k]);
      vars.assembled = { n: colour(imgs.assembled, col.n), g: g };
      D.accent = col.accent;
      palette = col;
      ready = true;
      sheet.classList.add("live");
      size();
      upgrade();
    }

    // WebGL and no reduced motion: the 3D scene (scene3d.js, loaded when the chapter comes near the window) takes over from this canvas; it draws the same poses
    function upgrade() {
      if (reduced || !SELF || !window.IntersectionObserver || !cv.getAttribute("data-model")) return;
      try { var t = document.createElement("canvas"); if (!(t.getContext("webgl2") || t.getContext("webgl"))) return; } catch (e) { return; }
      var io = new IntersectionObserver(function (es) {
        if (!es[0].isIntersecting) return;
        io.disconnect();
        var s = document.createElement("script");
        s.src = SELF.replace(/drawing\.js/, "scene3d.js");
        s.onload = function () {
          window.gamiq3d.create({
            box: stage.querySelector(".stage"), data: D, palette: palette, modelUrl: new URL(cv.getAttribute("data-model"), document.baseURI).href,
            label: { alt: cv.getAttribute("aria-label") || "" }
          }).then(function (g) { g3 = g; stage.classList.add("d3on"); draw(); }, function () { });
        };
        document.head.appendChild(s);
      }, { rootMargin: "400px" });
      io.observe(stage);
    }

    // size of the canvas: the scene is fitted into the box (contain), sharp on high density screens
    var W = 0, H = 0, sc = 1, ox = 0, oy = 0;
    function size() {
      var r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!r.width || !r.height) return;
      var w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
      if (w !== cv.width || h !== cv.height) { cv.width = w; cv.height = h; }
      W = w; H = h;
      sc = Math.min(W / SC[2], H / SC[3]);
      ox = (W - SC[2] * sc) / 2; oy = (H - SC[3] * sc) / 2;
      draw();
    }

    // one unit: the parts from far to near
    function unit(p, dz, alpha, ring) {
      // assembled: the parts overlap at the corners as seen from the camera, in a way no order of drawing can show: one picture of the whole unit
      if (p.dispA === 1 && p.dispZ === 0 && D.instances.every(function (i) { return i.kind === "display" || i.kind === "ring" || !p.z[i.kind]; })) {
        var A = D.assembled, V = vars.assembled;
        var ax = ox + (A.x - SC[0]) * sc, ay = oy + (A.y - SC[1] - dz * K) * sc;
        ctx.globalAlpha = alpha;
        ctx.drawImage(V.n, ax, ay, A.w * sc, A.h * sc);
        for (var k in GROUPS) if (p.hl[k] > 0) { ctx.globalAlpha = alpha * p.hl[k]; ctx.drawImage(V.g[k], ax, ay, A.w * sc, A.h * sc); }
        ctx.globalAlpha = 1;
        D.instances.forEach(function (i) {
          if (i.kind !== "ring" || !ring || p.ringA <= 0) return;
          var v = vars[i.id], x = ox + (i.x - SC[0]) * sc, y = oy + (i.y - SC[1] - dz * K) * sc;
          ctx.globalAlpha = alpha * p.ringA * (1 - p.stack);      // not on stacked units: the rings would show through the frame above
          ctx.drawImage(v.n, x, y, i.w * sc, i.h * sc);
          if (p.hl.ring > 0) { ctx.globalAlpha = alpha * p.ringA * (1 - p.stack) * p.hl.ring; ctx.drawImage(v.a, x, y, i.w * sc, i.h * sc); }
        });
        ctx.globalAlpha = 1;
        return;
      }
      var list = D.instances.filter(function (i) { return (i.kind !== "display" || p.dispA > 0) && (i.kind !== "ring" || (ring && p.ringA > 0)); });
      var item = function (i) {
        var z = (i.kind === "display" ? p.dispZ : p.z[i.kind]) + dz;
        // the display lies on the back, under the corner covers and buffers that reach over its edge: its centre would put it in front of them
        return { i: i, z: z, key: (i.kind === "display" ? DISPLAY_KEY : i.key) + z };
      };
      list = list.map(item).sort(function (a, b) { return a.key - b.key; });
      list.forEach(function (it) {
        var i = it.i, v = vars[i.id];
        var a = alpha * (i.kind === "display" ? p.dispA : i.kind === "ring" ? p.ringA : 1);
        var x = ox + (i.x - SC[0]) * sc, y = oy + (i.y - SC[1] - it.z * K) * sc, w = i.w * sc, h = i.h * sc;
        if (a <= 0) return;
        ctx.globalAlpha = a;
        ctx.drawImage(v.n, x, y, w, h);
        var hl = p.hl[i.kind] || 0;
        if (hl > 0) { ctx.globalAlpha = a * hl; ctx.drawImage(v.a, x, y, w, h); }
      });
      ctx.globalAlpha = 1;
    }

    function draw() {
      if (g3) { g3.draw(cur); return; }
      if (!ready || !W) return;
      var p = cur;
      ctx.clearRect(0, 0, W, H);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      var s = p.stack;
      // the lower unit goes down by half the stack height, the upper one comes in from above
      unit(p, -D.stack / 2 * s, 1, true);
      if (s > 0) unit(p, D.stack / 2 + (1 - s) * 70, s, true);
      if (p.senA > 0) {
        ctx.save();
        ctx.globalAlpha = p.senA;
        ctx.strokeStyle = "rgb(" + D.accent.map(Math.round).join(",") + ")";
        ctx.lineWidth = Math.max(1.4, 1.4 * sc * 1.2);
        ctx.setLineDash([4 * sc * 3, 3 * sc * 3]);
        ctx.beginPath();
        D.sensor.forEach(function (q, n) { var x = ox + (q[0] - SC[0]) * sc, y = oy + (q[1] - SC[1]) * sc; if (n) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
    }

    // from a pose to another: the parts move one after the other (the display arrives last, leaves first), highlights and extras fade
    function lerp(a, b, t) { return a + (b - a) * t; }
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
      draw();
    }

    function go(n) {
      want = n;
      if (n === shown) return;
      if (reduced || !ready || shown < 0) return show(n);
      if (busy) return;
      var to = n;
      play(to).then(function () {
        busy = false;
        shown = to;
        if (want !== shown) return go(want);
        cards(shown);
      });
    }

    var todo = D.instances.length + 1;
    D.instances.concat([{ id: "assembled" }]).forEach(function (i) {
      var im = new Image();
      im.onload = function () { imgs[i.id] = im; if (++loaded === todo) build(); };
      im.src = base + i.id + ".webp";
    });
    if (window.ResizeObserver) new ResizeObserver(size).observe(cv); else addEventListener("resize", size);
    cards(STEPS.length - 1);

    return { show: show, go: go };
  };
})();
