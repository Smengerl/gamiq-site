// The helpers the page scripts share (loaded first): window.gamiq.
window.gamiq = {
  ease: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
  clamp: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
  lerp: function (a, b, t) { return a + (b - a) * t; },
  // data-step is one step or a list of steps ("2 3 4 5"): does e show step n
  has: function (e, n) { return (" " + e.getAttribute("data-step") + " ").indexOf(" " + n + " ") >= 0; },
  // the height of the title bar (--navh, site.css), in px
  navh: function () { return parseInt(getComputedStyle(document.documentElement).getPropertyValue("--navh"), 10) || 0; },
  // A row of buttons (.rtabs) that does not fit in one row shows numbers only, and the title of the active button (class short). Its width follows the layout of
  // its chapter (the scroll stage sets in after the first paint), so it is watched; call the returned function when the buttons change (the active one).
  fit: function (bar) {
    function fit() { bar.classList.remove("short"); if (bar.scrollWidth > bar.clientWidth) bar.classList.add("short"); }
    if (window.ResizeObserver) new ResizeObserver(fit).observe(bar);
    fit();
    return fit;
  }
};
