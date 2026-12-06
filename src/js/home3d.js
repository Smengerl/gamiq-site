// The 3D unit of the landing page chapter Hardware (#hardware, home-blocks.njk): it flies in from the right, exploded and turning, and puts itself together in the last moment before the chapter has reached its place;
// assembled it lies behind the text, and it leaves to the left, still assembled. The scene (scene3d.js, loaded when the chapter comes near the window) is the one of the Hardware page;
// without WebGL, with reduced motion or before it has loaded the still picture (the exploded view, drawing/step-0.webp) stays.
(function () {
  "use strict";
  var SELF = document.currentScript && document.currentScript.src;
  var sec = document.getElementById("hardware"), box = sec && sec.querySelector(".hw3d");
  if (!box || !SELF || !window.IntersectionObserver) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try { var t = document.createElement("canvas"); if (!(t.getContext("webgl2") || t.getContext("webgl"))) return; } catch (e) { return; }

  var D = JSON.parse(box.getAttribute("data-scene")), g3 = null, queued = 0;
  var ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var clamp = function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; };

  // The unit comes in exploded, assembles while the chapter scrolls to its place (where the page snaps: the chapter at the top of the window), stays assembled behind the text,
  // and explodes again while it leaves. t = 0 when the chapter enters at the bottom of the window, 1 when it has left at the top; rest = the t of the snap place.
  function rest() {
    var r = sec.getBoundingClientRect(), vh = window.innerHeight, top = document.querySelector("nav, header") ? document.querySelector("nav, header").getBoundingClientRect().height : 0;
    return (vh - top) / (vh + r.height);
  }
  function pose(t, a) {
    var off = D.offsets[0], p = { z: {}, hl: {}, ringA: 0, senA: 0, stack: 0 };
    var e = 1 - ease(clamp((t - a + 0.09) / 0.09));      // 1 exploded, 0 assembled: it comes in exploded and puts itself together in the last moment before the snap place, then leaves assembled
    D.instances.forEach(function (i) { p.z[i.kind] = (off[i.kind] || 0) * e; p.hl[i.kind] = 0; });
    p.dispA = 1 - e; p.dispZ = D.lift * e;
    var inn = ease(clamp(t / (a * 0.8))), out = ease(clamp((t - a - 0.03) / (1 - a - 0.03)));
    p.cam = { az: -45 + 90 * (t - a), el: 33, zoom: 1, x: 0, y: 0, z: -45, px: 0.95 * (1 - inn) - 1.05 * out };
    return p;
  }
  function progress() {
    var r = sec.getBoundingClientRect(), vh = window.innerHeight;
    return clamp((vh - r.top) / (vh + r.height));
  }
  function frame() { queued = 0; if (g3) g3.draw(pose(progress(), rest())); }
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
        g3 = g; sec.classList.add("d3on"); frame();
        addEventListener("scroll", schedule, { passive: true });
        addEventListener("resize", schedule);
      }, function () { });
    };
    document.head.appendChild(s);
  }, { rootMargin: "400px" });
  io.observe(sec);
})();
