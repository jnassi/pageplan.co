/* pageplan.co/add: the first share links, with the plan spelled out in the query string
   (?t=Title&a=Author&p=400&d=2026-12-31&tag=club:TGBC&g=GoogleId&rd=STOP~DAY~LABEL). New shares
   use pageplan.co/s#CODE; these still open. Read by the same rules as the apps (SharedPlan.swift,
   SharedPlan.kt): text is cleaned (/assets/share-code.js cleanText), only club, screen and class
   tags count (repeats dropped, 10 at most), and a reading dated after the read-by date is dropped.
   A file of its own, not inline, so the page's Content-Security-Policy can refuse inline script. */
(function () {
  "use strict";
  var Code = window.PagePlanShareCode;
  var q = new URLSearchParams(location.search);
  function $(id) { return document.getElementById(id); }
  function get(name) { return Code.cleanText(q.get(name)); }
  function own(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
  function parseDay(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function wholeNumber(s) { return /^[+-]?\d+$/.test(s) ? Number(s) : NaN; }

  // The kinds a link may carry. Library and custom tags are the sender's own business.
  var KINDS = { club: "Book club", screen: "Movie/Show", school: "Class" };
  var MAX_TAGS = 10, MAX_STOPS = 60;

  var title = get("t").slice(0, 300);
  var dueDay = get("d");
  // A real day, 2000 to 2100, as the apps require.
  if (!title || Code.dayNumber(dueDay) == null) { $("missing").hidden = false; return; }
  var due = parseDay(dueDay);

  var author = get("a").slice(0, 300);
  var pages = wholeNumber(get("p"));
  if (!(pages >= 1 && pages <= 20000)) pages = null;
  var readOnDue = get("r") === "1";

  // The tab's title stays "A reading plan for you": the book's name goes on the page only.
  $("title").textContent = title;
  $("author").textContent = author;
  $("pages").textContent = pages ? pages + " pages" : "";
  $("tile").textContent = (Array.from(title)[0] || "").toUpperCase();

  var chips = $("chips"), seenTags = new Set();
  q.getAll("tag").forEach(function (raw) {
    if (chips.children.length >= MAX_TAGS) return;
    var i = raw.indexOf(":"), kind = raw.slice(0, i), name = Code.cleanText(raw.slice(i + 1)).slice(0, 100);
    if (i < 1 || !own(KINDS, kind) || !name) return;  // own: "constructor:x" is not a kind
    var id = kind + ":" + name.toLowerCase();         // the apps' idea of the same tag (BookTag.id)
    if (seenTags.has(id)) return;
    seenTags.add(id);
    var chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = KINDS[kind] + ": " + name;
    chips.appendChild(chip);
  });

  var g = get("g");
  var coverSrc = Code.isGoogleId(g)
    ? Code.coverUrl("https://books.google.com/books/content?id=" + encodeURIComponent(g) + "&printsec=frontcover&img=1&zoom=1") : "";
  if (coverSrc) {
    var cover = $("cover");
    cover.onload = function () {
      // Google answers a missing cover with a tiny "no image" picture: keep the letter tile.
      if (cover.naturalWidth < 40) return;
      cover.hidden = false;
      $("tile").hidden = true;
    };
    cover.src = coverSrc;
  }

  // The app's math: today counts; the last reading day is the due date, or the day before it.
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var last = new Date(due); if (!readOnDue) last.setDate(last.getDate() - 1);
  var daysLeft = Math.max(Math.round((last - today) / 86400000) + 1, 0);
  var dueText = due.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  var daysText = daysLeft === 1 ? "1 reading day left." : daysLeft + " reading days left.";

  if (daysLeft === 0) {
    $("perDay").textContent = "Due " + due.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    $("when").textContent = "That date has passed, but Page Plan can plan to a new one.";
    $("due").textContent = "";
  } else if (pages) {
    var perDay = Math.ceil(pages / daysLeft);
    $("perDay").textContent = perDay;
    $("unit").textContent = perDay === 1 ? "page a day" : "pages a day";
    $("when").textContent = "if you start today.";
    $("due").textContent = "Due " + dueText + " · " + daysText;
  } else {
    $("perDay").textContent = daysLeft;
    $("unit").textContent = daysLeft === 1 ? "reading day" : "reading days";
    $("when").textContent = "Due " + dueText + ".";
    $("due").textContent = "Add your copy's length and Page Plan works out your pages, percent or minutes a day.";
  }

  // Reading assignments (rd=STOP~YYYY-MM-DD~LABEL, only with p): "Ch. 1–8 · p. 120 · Jan 12".
  // A bad one is dropped and the rest still count: a stop outside the book, a day that isn't
  // one, or a day after the read-by date (on it is fine).
  var stops = $("stops");
  if (pages) q.getAll("rd").forEach(function (raw) {
    if (stops.children.length >= MAX_STOPS) return;
    var parts = raw.split("~"), stop = wholeNumber(parts[0].trim()), dayText = parts[1] || "";
    if (!(stop >= 1 && stop <= pages) || Code.dayNumber(dayText) == null || dayText.trim() > dueDay) return;
    var day = parseDay(dayText.trim());
    var label = Code.cleanText(parts.slice(2).join("~")).slice(0, 100);
    var li = document.createElement("li");
    var left = document.createElement("span"), right = document.createElement("span");
    left.textContent = label || "Through p. " + stop;
    right.textContent = (label ? "p. " + stop + " · " : "") + day.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    li.appendChild(left); li.appendChild(right);
    stops.appendChild(li);
  });
  stops.hidden = !stops.children.length;

  $("plan").hidden = false;
})();
