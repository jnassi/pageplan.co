/* Search and filter chips for /clubs/ and /movies/ (pages built by page-plan-marketing/site/build-listings.js).

   Everything it needs is already on the page: each entry in the list carries data-search (the
   fields a search matches, one per line) and one data- attribute per chip group (data-meets,
   data-kind, data-month). It only shows and hides those entries. It loads nothing, stores nothing
   and sends nothing anywhere. Without it the controls stay hidden and the whole list shows.

   Search matches the way the apps' Browse does: a case- and accent-insensitive "contains" on any
   one field (curly quotes count as straight ones, so a phone's "Reese’s" finds "Reese's"). Chips
   in different groups combine; "All" in a group means that group doesn't filter. */
(function () {
  "use strict";
  var box = document.querySelector("[data-filter]");
  var list = document.querySelector("[data-items]");
  if (!box || !list || !String.prototype.normalize) return;

  var input = box.querySelector("input[type=search]");
  var clear = box.querySelector("[data-clear]");
  var count = box.querySelector("[data-count]");
  var empty = document.querySelector("[data-empty]");
  var groups = Array.prototype.slice.call(box.querySelectorAll(".filter-group"));

  function fold(s) {
    return String(s).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, "\"").replace(/\s+/g, " ").trim();
  }

  var entries = Array.prototype.slice.call(list.children).map(function (li) {
    return { li: li, fields: (li.getAttribute("data-search") || "").split("\n").map(fold) };
  });
  var total = entries.length;

  function chosen() {
    return groups.map(function (g) {
      var on = g.querySelector("[aria-pressed=true]");
      return { key: g.getAttribute("data-key"), value: on ? on.getAttribute("data-value") : "" };
    }).filter(function (c) { return c.value; });
  }

  function noun(n) { return n === 1 ? box.getAttribute("data-one") : box.getAttribute("data-many"); }

  function update() {
    var raw = input.value.replace(/\s+/g, " ").trim();
    var q = fold(raw);
    var chips = chosen();
    var shown = 0;
    entries.forEach(function (e) {
      var match = (!q || e.fields.some(function (f) { return f.indexOf(q) >= 0; })) &&
        chips.every(function (c) { return (e.li.getAttribute("data-" + c.key) || "").split(" ").indexOf(c.value) >= 0; });
      e.li.hidden = !match;
      if (match) shown++;
    });
    var filtering = !!q || chips.length > 0;
    count.textContent = filtering ? shown + " of " + total + " " + noun(total) : total + " " + noun(total);
    clear.hidden = !filtering;
    list.hidden = shown === 0;
    if (empty) {
      empty.hidden = shown > 0;
      empty.textContent = shown > 0 ? "" : box.getAttribute("data-none") +
        (q ? " “" + raw + "”" + (chips.length ? " with these filters." : ".") : " these filters.");
    }
  }

  function reset() {
    input.value = "";
    groups.forEach(function (g) {
      Array.prototype.forEach.call(g.querySelectorAll("button"), function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-value") ? "false" : "true"); });
    });
    update();
    input.focus();
  }

  input.addEventListener("input", update);
  input.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && input.value) { ev.preventDefault(); input.value = ""; update(); }
  });
  clear.addEventListener("click", reset);
  groups.forEach(function (g) {
    g.addEventListener("click", function (ev) {
      var b = ev.target.closest("button");
      if (!b || !g.contains(b)) return;
      Array.prototype.forEach.call(g.querySelectorAll("button"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      update();
    });
  });

  box.hidden = false;
  update();
})();
