// The 3D unit of the landing page chapter Hardware (#hardware, home-blocks.njk): it flies in from the right, exploded and turning, and puts itself together in the last moment before it has arrived;
// assembled it lies behind the text, and it leaves to the left, still assembled. The flights run by the clock, not by the scroll position: the scroll position only says where the unit has to go,
// so it never stops half way. In the two-column layout the flights are short, equally long both ways, and the unit fades while it flies. The scene (scene3d.js, loaded when the chapter comes near the window) is the one of the Hardware page;
// without WebGL or with reduced motion the still picture (the exploded view, drawing/exploded.webp) stays. Where the scene can be shown the still is hidden at once (class d3on),
// so it never flashes up before the scene; it comes back only if the scene fails to load.
(function () {
  "use strict";
  var SELF = document.currentScript && document.currentScript.src;
  var sec = document.getElementById("hardware"), box = sec && sec.querySelector(".hw3d");
  if (!box || !SELF || !window.IntersectionObserver) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try { var t = document.createElement("canvas"); if (!(t.getContext("webgl2") || t.getContext("webgl"))) return; } catch (e) { return; }

  sec.classList.add("d3on");
  var fail = function () { sec.classList.remove("d3on"); };
  var D = JSON.parse(box.getAttribute("data-scene")), g3 = null, queued = 0;
  var IN_MS = 1400, OUT_MS = 1000;      // a whole flight in and out on phones
  // Two columns: a calm, short flight, the same both ways. The unit moves only SHIFT window widths and fades on the way, so it is gone before it could race over a wide screen.
  var WIDE = window.matchMedia("(min-width: 701px)"), WIDE_MS = 1200, SHIFT = 0.22;
  var sine = function (t) { return (1 - Math.cos(Math.PI * t)) / 2; };
  var ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var clamp = function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; };

  // The path of the unit: t = 0 away on the right (before the chapter), t = a at its place behind the text, t = 1 away on the left (after the chapter).
  // a = share of the path up to the place, from the heights of window and chapter.
  function pad() { return parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0; }
  function rest() {
    var r = sec.getBoundingClientRect(), vh = window.innerHeight;
    return (vh - pad()) / (vh + r.height);
  }
  function pose(t, a) {
    var off = D.offsets[0], p = { z: {}, hl: {}, ringA: 0, senA: 0, stack: 0 };
    var e = 1 - ease(clamp((t - a + 0.09) / 0.09));      // 1 exploded, 0 assembled: it comes in exploded and puts itself together in the last moment before the snap place, then leaves assembled
    D.instances.forEach(function (i) { p.z[i.kind] = (off[i.kind] || 0) * e; p.hl[i.kind] = 0; });
    p.dispA = 1 - e; p.dispZ = D.lift * e;
    var inn = ease(clamp(t / (a * 0.8))), out = ease(clamp((t - a - 0.03) / (1 - a - 0.03)));
    var px = 0.95 * (1 - inn) - 1.05 * out;
    p.fade = 1;
    if (WIDE.matches) {
      var near = clamp(t < a ? t / a : (1 - t) / (1 - a));      // 0 away, 1 at its place
      px = (t < a ? SHIFT : -SHIFT) * (1 - sine(near));
      p.fade = sine(clamp((near - 0.25) / 0.6));                // gone over the last quarter of the way
    }
    p.cam = { az: -45 + 90 * (t - a), el: 33, zoom: 1, x: 0, y: 0, z: -45, px: px };
    return p;
  }
  // Where the unit has to be. dist = how far the window is from the chapter's snap place (> 0 before it, < 0 after it; a chapter taller than the window is at its place while it fills it).
  // Coming within the reach of the snap (half a window) calls the unit in; moving away from the place sends it off.
  var inside = null, last = 0;
  function target(a) {
    var r = sec.getBoundingClientRect(), view = window.innerHeight - pad(), d = r.top - pad();
    var dist = d > 0 ? d : Math.min(0, d + Math.max(0, r.height - view)), far = Math.abs(dist);
    if (far <= 8) inside = true;
    else if (far >= view / 2) inside = false;
    else if (inside === null) inside = true;
    else if (Math.abs(far - last) > 2) inside = far < last;
    else return inside ? a : dist > 0 ? 0 : 1;   // too small a move to tell the direction
    last = far;
    return inside ? a : dist > 0 ? 0 : 1;
  }
  var t = null, then = 0;
  function frame(now) {
    queued = 0;
    if (!g3) return;
    var a = rest(), to = target(a), dt = then ? Math.min(now - then, 50) : 16;
    if (t === null) t = to === a ? 0 : to;       // loaded at the chapter: fly in
    var left = !(t < a || (t === a && to < a));                  // on the way to or from the left side
    var speed = left ? (1 - a) / (WIDE.matches ? WIDE_MS : OUT_MS) : a / (WIDE.matches ? WIDE_MS : IN_MS);
    t = to > t ? Math.min(to, t + speed * dt) : Math.max(to, t - speed * dt);
    var p = pose(t, a);
    box.style.opacity = p.fade;
    g3.draw(p);
    then = 0;
    if (t !== to) { then = now; schedule(); }
  }
  function schedule() { if (!queued) queued = requestAnimationFrame(frame); }

  var io = new IntersectionObserver(function (es) {
    if (!es[0].isIntersecting) return;
    io.disconnect();
    var s = document.createElement("script");
    s.src = SELF.replace(/home3d\.js/, "scene3d.js");
    s.onload = function () {
      window.gamiq3d.create({
        box: box, data: D, palette: window.gamiq3d.colours(), modelUrl: new URL(box.getAttribute("data-model"), document.baseURI).href,
        label: { alt: box.getAttribute("data-label") || "" },
        view: function (wide) { return wide ? { sx: 0.25, sy: 0, zs: 0.95 } : { sx: 0, sy: 0, zs: 1 }; }     // wide windows: the right half; phones: the middle, behind the text
      }).then(function (g) {
        g3 = g; schedule();
        addEventListener("scroll", schedule, { passive: true });
        addEventListener("resize", schedule);
      }, fail);
    };
    s.onerror = fail;
    document.head.appendChild(s);
  }, { rootMargin: "1200px" });
  io.observe(sec);
})();
