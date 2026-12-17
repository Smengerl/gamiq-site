// The stage of the hero (site.css .stage): one display per game type, one large in front, the others behind it. Only the front display changes its
// picture: it shows SCREENS pictures of its game type (data-pics, 1.2 s each), then the next game type comes to the front. It stands still while the mouse or the keyboard is in it, off screen, after the pause button and,
// for good, with reduced motion. A click on a display behind brings it to the front, on the front one it opens the page of its game type.
// Without this script the displays are a grid of links.
(function () {
  var stage = document.querySelector("[data-stage]");
  if (!stage) return;
  var items = [].slice.call(stage.querySelectorAll("li")), n = items.length, front = 0, phase = 0, SCREENS = 3;
  function place() {
    items.forEach(function (li, i) {
      var d = (i - front + n) % n;
      li.dataset.d = d > n / 2 ? d - n : d;
    });
  }
  items.forEach(function (li, i) {
    var a = li.querySelector("a");
    a.addEventListener("click", function (e) { if (i !== front) { e.preventDefault(); front = i; phase = 0; place(); } });
    a.addEventListener("focus", function () { if (a.matches(":focus-visible")) { front = i; phase = 0; place(); } });
  });
  stage.classList.add("on");
  place();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var pause = stage.querySelector(".pause"), hover = false, keys = false, seen = true,
    // the picture a display starts with is one of its pictures: go on from there, so that every step shows another one
    shown = items.map(function (li) { var a = li.querySelector("a"); return Math.max(0, a.dataset.pics.trim().split(" ").indexOf(li.querySelector("img").src.split("/").pop().replace(".webp", ""))); });
  pause.hidden = false;
  pause.addEventListener("click", function () { pause.setAttribute("aria-pressed", pause.getAttribute("aria-pressed") !== "true"); });
  stage.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") hover = true; });
  stage.addEventListener("pointerleave", function () { hover = false; });
  stage.addEventListener("focusin", function (e) { keys = e.target !== pause && e.target.matches(":focus-visible"); });
  stage.addEventListener("focusout", function () { keys = false; });
  new IntersectionObserver(function (es) { seen = es[0].isIntersecting; }).observe(stage);
  setInterval(function () {
    if (!seen || hover || keys || pause.getAttribute("aria-pressed") === "true") return;
    if (phase >= SCREENS - 1) { front = (front + 1) % n; phase = 0; place(); return; }
    phase++;
    var a = items[front].querySelector("a"), img = a.querySelector("img"), pics = a.dataset.pics.trim().split(" ");
    shown[front] = (shown[front] + 1) % pics.length;
    var next = new Image();
    next.src = img.src.replace(/[^/]+(?=\.webp)/, pics[shown[front]]);
    next.decode().then(function () { img.src = next.src; }, function () {});
  }, 1200);
})();
