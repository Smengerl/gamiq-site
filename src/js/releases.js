// The manual and the release notes, rendered here from the raw data of gamiq-releases (gamiq: docs/design/release-data.md, #796).
// The page (pages/manual.njk, pages/updates.njk) holds the head and a .rd element with data-rd="manual|updates", data-lang, data-base (the data's address)
// and its texts as JSON (#rd-ui). Everything comes from DOM nodes and textContent, never from HTML strings; only https addresses become links.
// A version is chosen with ?v=X.Y.Z. On localhost, ?data=<address> replaces the data's address (local work: ship notes export); elsewhere it is ignored.
(function () {
  var root = document.querySelector(".rd");
  if (!root) return;
  var view = root.dataset.rd, lang = root.dataset.lang, ui = JSON.parse(document.getElementById("rd-ui").textContent);
  var query = new URLSearchParams(location.search), base = root.dataset.base;
  if (query.get("data") && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) base = query.get("data");
  if (base.slice(-1) !== "/") base += "/";
  // the notes of a version are the first part of its manual page: an old address updates/?v=X leads there
  if (view === "updates" && query.get("v")) { location.replace("../manual/?" + location.search.slice(1) + location.hash); return; }
  var SCHEMA = 1;

  function el(tag, cls, kids) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    [].concat(kids === undefined ? [] : kids).forEach(function (k) { if (k !== null && k !== undefined) e.append(k); });
    return e;
  }
  function get(path) {
    return fetch(base + path, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(path + ": " + r.status);
      return r.json();
    }).then(function (d) {
      if (d.schema !== SCHEMA) throw new Error(path + ": schema " + d.schema + ", this page reads " + SCHEMA);
      return d;
    });
  }
  // a file of the language, else English (the source language); null where neither exists
  function localized(version, kind) {
    var path = version + "/" + kind + ".";
    return get(path + lang + ".json").then(function (d) { return { d: d, fallback: false }; }, function () {
      return lang === "en" ? null : get(path + "en.json").then(function (d) { return { d: d, fallback: true }; }, function () { return null; });
    });
  }
  function show() { root.replaceChildren.apply(root, [].slice.call(arguments).filter(Boolean)); }   // replaceChildren(null) would insert the text "null"
  function say(text, cls) { show(el("p", cls || "rd-state", text)); }
  function fail(e) { console.error(e); say(ui.failed, "rd-state rd-err"); }
  function fmt(text, v) { return text.replace("{v}", v); }

  // --- inline parts ---
  var tipId = 0;
  function parts(list) {
    var f = document.createDocumentFragment();
    list.forEach(function (p) {
      if (typeof p === "string") return f.append(p);
      if (p.b !== undefined) return f.append(el("b", "", p.b));
      if (p.i !== undefined) return f.append(el("i", "", p.i));
      if (p.code !== undefined) return f.append(el("code", "", p.code));
      if (p.a !== undefined) {
        if (!/^https:\/\//.test(p.href)) return f.append(p.a);   // the export refuses anything else; so does this page
        var a = el("a", "", p.a);
        a.href = p.href;
        a.rel = "noopener";
        return f.append(a);
      }
      if (p.site !== undefined) { var s = el("a", "", p.label); s.href = "../#" + encodeURIComponent(p.site); return f.append(s); }
      if (p.term !== undefined) {
        var id = "rd-note-" + (++tipId), b = el("button", "rd-note-t", [p.term + " ", el("i", "", "ⓘ")]);
        b.type = "button";
        b.setAttribute("aria-describedby", id);
        var tip = el("span", "rd-note-tip", p.note);
        tip.id = id;
        tip.setAttribute("popover", "");
        note(b, tip);
        return f.append(b, tip);
      }
    });
    return f;
  }
  // an explanation at a term: a click or tap opens it, a mouse also by hovering; a click elsewhere or Esc closes it
  function note(b, tip) {
    var timer;
    function show() {
      if (!tip.showPopover) return;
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
  }
  function textOf(list) {
    return list.map(function (p) { return typeof p === "string" ? p : p.b || p.i || p.code || p.a || p.term || p.label || ""; }).join("");
  }
  function notice(fallback) { return fallback ? el("p", "rd-fallback", ui.fallback) : null; }

  // --- the housing around a picture of the panel (frames.njk draws the same) ---
  var SIDE = '<path d="M0 17.8V5.1A5.1 5.1 0 0 1 5.1 0H17.8V6.5H6.5V17.8Z"/><rect x="17.8" y="3.4" width="64.4" height="3.1"/>';
  function picture(img, version) {
    var box = el("div", "rd-gq"), svg = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
      [0, 90, 180, 270].map(function (a) { return '<g transform="rotate(' + a + ' 50 50)">' + SIDE + "</g>"; }).join("") + "</svg>", "image/svg+xml").documentElement;
    var i = el("img");
    i.src = base + version + "/" + img.src;
    i.alt = i.title = img.alt;
    i.loading = "lazy";
    box.append(document.importNode(svg, true), i);
    return box;
  }

  // --- the manual ---
  function blocks(list, version) {
    var out = [], pics = null;
    list.forEach(function (b) {
      if (b.img) {
        if (!pics) { pics = el("div", "rd-pics"); out.push(pics); }
        pics.append(picture(b.img, version));
        return;
      }
      pics = null;
      if (b.p) out.push(el("p", "", parts(b.p)));
      else if (b.ul) out.push(el("ul", "", b.ul.map(function (x) { return el("li", "", parts(x)); })));
    });
    return out;
  }
  function chapter(c, version) {
    var pre = [], items = [], cur = null;
    c.blocks.forEach(function (b) {
      if (b.h3 !== undefined) { cur = { h3: b, rest: [] }; items.push(cur); }
      else (cur ? cur.rest : pre).push(b);
    });
    var sec = el("div", "rd-sec", el("div", "rd-sh", el("b", "", c.title)));
    sec.id = c.id;
    if (pre.length) sec.append(el("div", "rd-bub", el("div", "rd-body", blocks(pre, version))));
    if (items.length) sec.append(el("div", "rd-list", items.map(function (it) {
      var d = el("div", "rd-it", [el("b", "", it.h3.h3)].concat(blocks(it.rest, version)));
      if (it.h3.id) d.id = it.h3.id;
      return d;
    })));
    return sec;
  }
  // --- the bar of a version: back and stepper (.rtop), then one pill for the notes and one for every chapter of the manual; every pill scrolls to its part of the page ---
  function versionBar(index, version, items, noManual) {
    var box = document.querySelector(".rbar"), top = document.querySelector(".rtop"), toc = document.querySelector(".rtabs.toc");
    if (!box || !top || !toc) return null;
    var at = index.versions.findIndex(function (v) { return v.version === version; });
    function key(v, sign, label) {
      if (!v) { var off = el("a", "rb-k rb-off", sign); off.setAttribute("role", "link"); off.setAttribute("aria-disabled", "true"); off.setAttribute("aria-label", label); return off; }   // no version there: the key stays, greyed out, so the layout does not change
      var a = el("a", "rb-k", sign);
      a.href = "?v=" + encodeURIComponent(v.version);
      a.setAttribute("aria-label", label + " v" + v.version);
      return a;
    }
    var back = el("a", "rb-back", "‹ " + ui.all);
    back.href = "../updates/";
    top.replaceChildren(back, key(index.versions[at + 1], "‹", ui.prev), el("b", "rb-v", "v" + version), key(index.versions[at - 1], "›", ui.next));
    top.setAttribute("role", "navigation");
    top.setAttribute("aria-label", ui.releases);
    var short = JSON.parse(toc.getAttribute("data-short") || "{}"), n = 0;   // every pill has a number, the notes are 1, the chapters go on from 2: the pills that shrink to their number keep their meaning
    toc.replaceChildren.apply(toc, items.map(function (it) {
      var a = el("a", it.notes ? "nw" : "", [el("i", "", ++n), el("span", "", it.notes ? ui.tab_notes : short[it.id] || it.title)]);
      a.href = "#" + it.id;
      return a;
    }).concat(noManual ? el("span", "rb-none", ui.nomanual) : []));   // where the chapters would be
    toc.setAttribute("role", "navigation");
    toc.setAttribute("aria-label", fmt(ui.notes_for, version));
    box.hidden = false;
    return toc;
  }
  // a pill scrolls to its part, the pill of the part in view is marked; when the pills do not fit in one row the inactive ones show only their number.
  // On a phone the keys row slides away under the title bar when scrolling down and comes back when scrolling up; the pills stay.
  function scrollPills(toc, secs) {
    var box = toc.closest(".rbar"), pills = [].slice.call(toc.querySelectorAll("a")), narrow = matchMedia("(max-width: 640px)"), rootStyle = document.documentElement.style;
    function navh() { return parseInt(getComputedStyle(document.documentElement).getPropertyValue("--navh"), 10) || 0; }
    function hide() { return narrow.matches ? toc.offsetTop - 8 : 0; }   // what the bar hides above the pills when it has slid away
    function bar() { return navh() + box.offsetHeight - hide(); }
    function dock() {   // docked under the title bar the box turns into a bar of the whole width (CSS)
      var on = scrollY > 0 && box.getBoundingClientRect().top <= (parseFloat(getComputedStyle(box).top) || 0) + 1;
      box.classList.toggle("rb-stuck", on);
      document.documentElement.classList.toggle("rb-docked", on);
    }
    function layout() { rootStyle.setProperty("--rb-hide", hide() + "px"); rootStyle.setProperty("--rb-h", box.offsetHeight - hide() + "px"); }
    pills.forEach(function (a, i) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        history.replaceState(null, "", "#" + secs[i].id);
        scrollTo({ top: secs[i].getBoundingClientRect().top + scrollY - bar() + 1, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      });
    });
    function mark() {
      var cur = 0;
      secs.forEach(function (s, i) { if (s.getBoundingClientRect().top <= bar() + 8) cur = i; });
      pills.forEach(function (a, i) { a.classList.toggle("on", i === cur); if (i === cur) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
      toc.classList.remove("short"); if (toc.scrollWidth > toc.clientWidth) toc.classList.add("short");
      layout();
      dock();
    }
    // hysteresis: the keys row slides away after 24 px down and comes back only after 80 px up from the lowest point, so a small jerk or a rubber band does not bring it back
    var ref = scrollY;
    function slide() {
      var y = scrollY;
      if (!narrow.matches) { box.classList.remove("rb-away"); ref = y; return; }
      if (box.classList.contains("rb-away")) {
        if (y > ref) ref = y;
        else if (ref - y >= 80 || y < 120) { box.classList.remove("rb-away"); ref = y; }
      } else {
        if (y < ref) ref = y;
        else if (y - ref >= 24 && y > 120) { box.classList.add("rb-away"); ref = y; }
      }
    }
    box.addEventListener("focusin", function () { box.classList.remove("rb-away"); });
    addEventListener("scroll", function () { mark(); slide(); }, { passive: true });
    addEventListener("resize", function () { mark(); box.classList.remove("rb-away"); });
    mark();
  }
  function manual(index) {
    var version = query.get("v") || index.latest;
    if (!index.versions.some(function (v) { return v.version === version; })) return say(ui.unknown);
    return Promise.all([localized(version, "notes"), localized(version, "manual")]).then(function (res) {
      var nr = res[0], mr = res[1], secs = [], items = [], out = [];
      if (!nr && !mr) return say(ui.failed, "rd-state rd-err");
      if (nr) {
        var nb = notesBlock(index, version, nr, !!(mr && mr.fallback));
        secs.push(nb); items.push({ id: "notes", notes: true }); out.push(nb);
      }
      if (mr) {
        var m = mr.d, chapters = m.chapters.map(function (c) { return chapter(c, version); });
        m.chapters.forEach(function (c) { items.push({ id: c.id, title: c.title }); });
        secs = secs.concat(chapters);
        out.push(notice(mr.fallback), el("div", "rd-chapters", chapters));
      }
      show.apply(null, out);
      var toc = versionBar(index, version, items, !mr);
      if (toc) scrollPills(toc, secs);
      if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(function () { t.scrollIntoView(); }, 100); }
    });
  }

  // --- the release list and the release notes ---
  function kind(v) { var x = v.split("."); return x[2] !== "0" ? "patch" : x[1] === "0" ? "major" : "minor"; }
  function list(index) {
    var major = el("div", "rd-bub rd-hint", el("div", "rd-body", [el("b", "", [el("span", "rd-chip", "MAJOR"), " " + root.dataset.hint]), el("p", "", root.dataset.lead)]));
    var rows = index.versions.map(function (v, i) {
      var small = el("small", "", ""), a = el("a", "rd-row " + kind(v.version) + (i === 0 ? " now" : ""), [
        el("span", "rd-tx", [el("b", "", ["v" + v.version, kind(v.version) === "major" ? el("span", "rd-chip", "MAJOR") : null, el("span", "rd-date", v.date)]), small]),
        el("span", "rd-open", "›")]);
      a.href = "../manual/?v=" + encodeURIComponent(v.version);
      localized(v.version, "notes").then(function (r) { if (r) small.textContent = textOf(r.d.summary); });   // the summaries fill in as they arrive
      return a;
    });
    var offer = el("p", "rd-foot"), o = el("a", "", root.dataset.offer);
    o.href = "https://github.com/Smengerl/gamiq-releases/blob/main/written-offer.md";
    o.rel = "noopener";
    offer.append(o);
    show(el("div", "rd-bub", el("div", "rd-tlx", rows)), major, offer);
  }
  // the notes of a version: the first part of its manual page
  function notesBlock(index, version, r, quiet) {   // quiet: the manual below says already that the page is in English
    var n = r.d, intro = n.intro.map(function (p) { return p.slice(); });
    if (intro[0] && typeof intro[0][0] === "string") intro[0][0] = intro[0][0].replace(/^[^]*?\.\s+/, "");   // the first sentence is the headline
    if (intro[0] && intro[0][0] === "") intro.shift();
    var cards = n.sections.map(function (s) {
      return el("section", "rd-card", [el("h3", "", s.title), el("ul", "rd-tick", s.items.map(function (it) {
        return el("li", "", [it.title ? el("b", "", it.title) : null, parts(it.text)]);
      }))]);
    });
    var same = index.versions.filter(function (v) { return v.version.split(".")[0] === version.split(".")[0]; });
    var tl = el("ul", "rd-vtl", same.map(function (v) {
      var a = el("a", "", el("b", "", "v" + v.version));
      a.href = "?v=" + encodeURIComponent(v.version);
      if (v.version === version) a.setAttribute("aria-current", "page");
      return el("li", kind(v.version) + (v.version === index.latest ? " now" : "") + (v.version === version ? " cur" : ""), a);
    }));
    var aside = el("aside", "", [
      el("div", "rd-wide", [el("p", "rd-eyebrow", ui.notes_for.replace("{v}", "").trim() || "Version"), el("p", "rd-big", version), el("p", "rd-dt", n.date)]),
      el("p", "rd-eyebrow", ui.works), tl]);
    var article = el("article", "", [el("p", "rd-eyebrow rd-only", fmt(ui.notes_for, version) + " · " + n.date), el("h2", "", textOf(n.summary) + "."),
      intro.length ? el("div", "rd-lead", intro.filter(function (p) { return p.length; }).map(function (p) { return el("p", "", parts(p)); })) : null, quiet ? null : notice(r.fallback)].concat(cards));
    var block = el("div", "rd-cols", [article, aside]);
    block.id = "notes";
    return block;
  }

  say(ui.loading);
  get("index.json").then(function (index) {
    return view === "manual" ? manual(index) : list(index);
  }).catch(fail);
})();
