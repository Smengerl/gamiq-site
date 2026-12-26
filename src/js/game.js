// The game type pages: the lead's "More", the set-up and role buttons, and the pictures that open large. Without this script everything shows at once.
(function () {
  // Lead paragraph: "More" unfolds the further paragraphs and goes away.
  var how = document.getElementById("how"), moreBtn = document.querySelector(".more-i");
  if (how && moreBtn) {
    how.hidden = true;
    moreBtn.hidden = false;
    moreBtn.addEventListener("click", function () { how.hidden = false; moreBtn.hidden = true; moreBtn.setAttribute("aria-expanded", "true"); });
  }

  // Set-ups and roles (.tb, .rs): the buttons switch in place, the page does not scroll.
  [].forEach.call(document.querySelectorAll(".tb, .rs"), function (tb) {
    var keep = gamiq.keep(tb.querySelector(".rtabs"));
    function show(n) {
      [].forEach.call(tb.querySelectorAll(".slot"), function (e) { e.classList.toggle("in", n >= +e.getAttribute("data-first")); });
      [].forEach.call(tb.querySelectorAll(".stk .v, .sinfo .v, .rstack .v, .rtabs a"), function (e) { e.classList.toggle("on", +e.getAttribute("data-step") === n); });
      keep();
    }
    [].forEach.call(tb.querySelectorAll(".rtabs a"), function (a) {
      a.addEventListener("click", function (e) { e.preventDefault(); show(+a.getAttribute("data-step")); });
    });
    tb.classList.add("js");
    show(0);
  });

  // Pictures open large on a tap (they keep their frame).
  var zoomable = [].slice.call(document.querySelectorAll(".tb .gq, .tb .dev, .rstack .gq, .rstack .dev"));
  if (zoomable.length) {
    var box = document.createElement("dialog");
    box.className = "zoom";
    document.body.appendChild(box);
    box.addEventListener("click", function () { box.close(); });
    zoomable.forEach(function (el) {
      el.tabIndex = 0;
      el.setAttribute("role", "button");
      // most pictures carry no alt: the caption under them, or the title of their role, says what they show
      var fig = el.closest("figure"), cap = fig && fig.querySelector("figcaption"), role = el.closest(".rstack .v"), pic = el.querySelector("img");
      var tab = role && role.closest(".rs").querySelector('.rtabs a[data-step="' + role.getAttribute("data-step") + '"] span');
      var what = (cap || tab || {}).textContent || pic && pic.alt;
      el.setAttribute("aria-label", document.body.dataset.zoom + (what ? ": " + what : ""));
      function open() {
        var c = el.cloneNode(true), b = document.createElement("button");
        c.removeAttribute("tabindex"); c.removeAttribute("role"); c.removeAttribute("aria-label");
        b.textContent = "×"; b.autofocus = true; b.setAttribute("aria-label", document.body.dataset.close);
        box.replaceChildren(b, c);
        box.showModal();
      }
      el.addEventListener("click", open);
      el.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    });
  }
})();
