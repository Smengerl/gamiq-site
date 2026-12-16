// An explanation at a term (.note-t, its text in the popover aria-describedby names): a click or tap opens it, a mouse also by
// hovering; a click elsewhere or Esc closes it. Without popover support the text simply stands in line.
(function () {
  document.querySelectorAll(".note-t").forEach(function (b) {
    var tip = document.getElementById(b.getAttribute("aria-describedby")), timer;
    if (!tip.showPopover) return;
    function show() {
      clearTimeout(timer);
      if (!tip.matches(":popover-open")) tip.showPopover();
      var r = b.getBoundingClientRect(), width = document.documentElement.clientWidth;
      tip.style.top = r.bottom + scrollY + 4 + "px";
      tip.style.left = Math.max(8, Math.min(r.left, width - tip.offsetWidth - 8)) + scrollX + "px";
    }
    function leave(e) {
      if (e.pointerType === "mouse") timer = setTimeout(function () { if (tip.matches(":popover-open")) tip.hidePopover(); }, 200);
    }
    b.addEventListener("click", show);
    b.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") show(); });
    b.addEventListener("pointerleave", leave);
    tip.addEventListener("pointerenter", function () { clearTimeout(timer); });
    tip.addEventListener("pointerleave", leave);
  });
})();
