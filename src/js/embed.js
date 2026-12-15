// The embedded page of the release site: as high as its content, without a background or title bar of its own.
// Needs the same origin (both are on the owner's github.io); elsewhere the frame keeps its height from site.css and scrolls.
(function () {
  var frame = document.querySelector("iframe.rel");
  function fit() {
    var doc;
    try { doc = frame.contentDocument; } catch (e) { return; }
    if (!doc || !doc.body || doc.location.href === "about:blank" || doc.documentElement.dataset.fitted) return;
    doc.documentElement.dataset.fitted = "1";
    var style = doc.createElement("style");
    style.textContent = "[id]{scroll-margin-top:88px}html,body{background:transparent!important}.pg{min-height:0!important}.pg .top,.pg .intro,.pg main>p.lead,.pg main>h1:has(+p.lead){display:none!important}";
    doc.head.appendChild(style);
    [].forEach.call(doc.links, function (a) { if (a.origin !== doc.location.origin || a.pathname.indexOf("/gamiq-releases/") !== 0) a.target = "_top"; });
    new ResizeObserver(function () { frame.style.height = Math.ceil(doc.body.getBoundingClientRect().height) + "px"; }).observe(doc.body);
    if (location.hash) {
      var el = doc.getElementById(location.hash.slice(1));
      if (el) setTimeout(function () { el.scrollIntoView(); }, 100);
    }
  }
  frame.addEventListener("load", fit);
  fit();
})();
