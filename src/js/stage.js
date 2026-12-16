// The stage of the hero (site.css .stage): one display per game type, one large in front, the others behind it. The front moves on every 2.8 s and the
// displays run through their pictures (data-pics). It stands still while the mouse or the keyboard is in it, off screen, after the pause button and,
// for good, with reduced motion. A click on a display behind brings it to the front, on the front one it opens the page of its game type.
// Without this script the displays are a grid of links.
(function () {
  var stage = document.querySelector("[data-stage]");
  if (!stage) return;
  var items = [].slice.call(stage.querySelectorAll("li")), n = items.length, front = 0;
  function place() {
    items.forEach(function (li, i) {
      var d = (i - front + n) % n;
      li.dataset.d = d > n / 2 ? d - n : d;
    });
  }
  items.forEach(function (li, i) {
    var a = li.querySelector("a");
    a.addEventListener("click", function (e) { if (i !== front) { e.preventDefault(); front = i; place(); } });
    a.addEventListener("focus", function () { if (a.matches(":focus-visible")) { front = i; place(); } });
  });
  stage.classList.add("on");
  place();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var pause = stage.querySelector(".pause"), hover = false, keys = false, seen = true, tick = 0, shown = items.map(function () { return 0; });
  pause.hidden = false;
  pause.addEventListener("click", function () { pause.setAttribute("aria-pressed", pause.getAttribute("aria-pressed") !== "true"); });
  stage.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") hover = true; });
  stage.addEventListener("pointerleave", function () { hover = false; });
  stage.addEventListener("focusin", function (e) { keys = e.target !== pause && e.target.matches(":focus-visible"); });
  stage.addEventListener("focusout", function () { keys = false; });
  new IntersectionObserver(function (es) { seen = es[0].isIntersecting; }).observe(stage);
  setInterval(function () {
    if (!seen || hover || keys || pause.getAttribute("aria-pressed") === "true") return;
    var i = ++tick % n, a = items[i].querySelector("a"), img = a.querySelector("img"), pics = a.dataset.pics.trim().split(" ");
    shown[i] = (shown[i] + 1) % pics.length;
    var next = new Image();
    next.src = img.src.replace(/[^/]+(?=\.webp)/, pics[shown[i]]);
    next.decode().then(function () { img.src = next.src; }, function () {});
    if (tick % 4 === 0) { front = (front + 1) % n; place(); }
  }, 700);
})();
