// The helpers the page scripts share (loaded first): window.gamiq.
window.gamiq = {
  ease: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
  clamp: function (t) { return t < 0 ? 0 : t > 1 ? 1 : t; },
  lerp: function (a, b, t) { return a + (b - a) * t; },
  // data-step is one step or a list of steps ("2 3 4 5"): does e show step n
  has: function (e, n) { return (" " + e.getAttribute("data-step") + " ").indexOf(" " + n + " ") >= 0; },
  // the height of the title bar (--navh, site.css), in px
  navh: function () { return parseInt(getComputedStyle(document.documentElement).getPropertyValue("--navh"), 10) || 0; },
  // A row of buttons (.rtabs) keeps its words; where it does not fit it scrolls sideways (a wide window wraps it). Call the returned
  // function when the active button changes: it is brought into the row, without moving the page.
  keep: function (bar) {
    return function () {
      var on = bar.querySelector("a.on");
      if (!on) return;
      var a = on.getBoundingClientRect(), r = bar.getBoundingClientRect();
      if (a.left < r.left || a.right > r.right) bar.scrollLeft += a.left - r.left - (r.width - a.width) / 2;
    };
  }
};
