// An explanation at a term (.note-t, its text in the popover aria-describedby names): a click or tap opens it, a mouse also by
// hovering; a click elsewhere or Esc closes it. Without popover support the text simply stands in line.
// Delegated on the document: the release pages (releases.js) add their terms later.
(function () {
  var timer;
  function find(el) {   // the term and its popover, whichever of the two the element is in
    var b = el.closest(".note-t"), tip = b ? document.getElementById(b.getAttribute("aria-describedby")) : el.closest(".note-tip");
    return tip && tip.showPopover ? { b: b, tip: tip } : null;
  }
  function open(b, tip) {
    clearTimeout(timer);
    if (!tip.matches(":popover-open")) tip.showPopover();
    var r = b.getBoundingClientRect(), width = document.documentElement.clientWidth;
    tip.style.top = r.bottom + scrollY + 4 + "px";
    tip.style.left = Math.max(8, Math.min(r.left, width - tip.offsetWidth - 8)) + scrollX + "px";
  }
  document.addEventListener("click", function (e) { var n = find(e.target); if (n && n.b) open(n.b, n.tip); });
  document.addEventListener("pointerover", function (e) {
    var n = e.pointerType === "mouse" && find(e.target);
    if (!n) return;
    if (n.b) open(n.b, n.tip); else clearTimeout(timer);
  });
  document.addEventListener("pointerout", function (e) {
    var n = e.pointerType === "mouse" && find(e.target);
    if (n) timer = setTimeout(function () { if (n.tip.matches(":popover-open")) n.tip.hidePopover(); }, 200);
  });
})();
