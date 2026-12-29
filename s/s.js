/* pageplan.co/s#CODE: decodes the plan in the #fragment (see /assets/share-code.js), looks the
   book up on Google Books when the link carries only its id, and works out the pace, all in the
   browser. A file of its own, not inline, so the page's Content-Security-Policy can refuse inline script. */

// Google Books key for the lookup. Public by design: it is limited to pageplan.co and the Books API,
// and lives in its own Google Cloud project ("Page Plan Web") so its quota is separate from the apps'.
// Empty: keyless calls (one Google-wide daily quota that can run out).
const BOOKS_KEY = "AIzaSyCzZ0sBr0UTnNqXJayphHMUg3HFHJc8kv4";

(function () {
  "use strict";
  var Code = window.PagePlanShareCode;
  var KINDS = { club: "Book club", screen: "Movie/Show", school: "Class" };
  function $(id) { return document.getElementById(id); }

  // A new link pasted into this tab: start over.
  window.addEventListener("hashchange", function () { location.reload(); });

  var code = location.hash.replace(/^#/, "");
  var plan = Code.decode(code);
  if (!plan) { $(Code.problem(code) === "newer" ? "newer" : "missing").hidden = false; return; }

  function parseDay(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }

  // The tab's title stays "A reading plan for you": the book's name goes on the page only, never
  // into the title (which analytics and browser history would both pick up).
  function showBook(title, author) {
    var h = $("title");
    h.className = "";
    h.textContent = title;
    $("author").textContent = author || "";
    $("tile").textContent = (Array.from(title)[0] || "").toUpperCase();
  }

  $("pages").textContent = plan.pages ? plan.pages + " pages" : "";
  var seenTags = new Set();
  plan.tags.forEach(function (t) {
    var id = t.kind + ":" + t.name.toLowerCase();  // the apps' idea of the same tag (BookTag.id): shown once
    if (seenTags.has(id)) return;
    seenTags.add(id);
    var chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = KINDS[t.kind] + ": " + t.name;
    $("chips").appendChild(chip);
  });

  var cover = $("cover");
  function showCover(address) {
    var src = Code.coverUrl(address);  // Google Books or Open Library over https, or no cover
    if (!src) return;
    cover.onload = function () {
      // Google answers a missing cover with a tiny "no image" picture: keep the letter tile.
      if (cover.naturalWidth < 40) return;
      cover.hidden = false;
      $("tile").hidden = true;
    };
    cover.src = src;
  }

  function text(v) { return typeof v === "string" ? v : ""; }

  function lookUp() {
    var h = $("title");
    h.className = "loading";
    h.textContent = "";
    var spin = document.createElement("span");
    spin.className = "spinner";
    spin.setAttribute("aria-hidden", "true");
    h.appendChild(spin);
    h.appendChild(document.createTextNode("Looking up the book…"));
    $("tile").textContent = "";
    $("lookupErr").hidden = true;
    var url = "https://www.googleapis.com/books/v1/volumes/" + encodeURIComponent(plan.googleBooksId) +
      (BOOKS_KEY ? "?key=" + encodeURIComponent(BOOKS_KEY) : "");
    fetch(url)
      .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.json(); })
      .then(function (data) {
        // Google's answer is treated like the link: only text, cleaned, and a cover only from Google.
        var v = (data && data.volumeInfo) || {};
        var title = Code.cleanText(Code.fullTitle(text(v.title), text(v.subtitle))).slice(0, 300);
        if (!text(v.title) || !title) throw new Error("no title");
        var authors = Array.isArray(v.authors) ? v.authors.filter(function (a) { return typeof a === "string"; }) : [];
        showBook(title, Code.cleanText(authors.join(", ")).slice(0, 300));
        var links = v.imageLinks && typeof v.imageLinks === "object" ? v.imageLinks : {};
        var thumb = text(links.thumbnail) || text(links.smallThumbnail);
        if (thumb && cover.hidden) showCover(thumb.replace(/&edge=curl/g, ""));
      })
      .catch(function () {
        showBook("This book", "");
        $("tile").textContent = "?";
        $("lookupErr").hidden = false;
      });
  }
  $("retry").addEventListener("click", lookUp);

  if (plan.title) {
    showBook(plan.title, plan.author);
  } else {
    lookUp();
  }
  if (plan.googleBooksId) {
    showCover("https://books.google.com/books/content?id=" + encodeURIComponent(plan.googleBooksId) + "&printsec=frontcover&img=1&zoom=1");
  }

  // The app's math: today counts; the last reading day is the due date, or the day before it.
  var due = parseDay(plan.date), pages = plan.pages;
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var last = new Date(due); if (!plan.readOnDueDate) last.setDate(last.getDate() - 1);
  var daysLeft = Math.max(Math.round((last - today) / 86400000) + 1, 0);
  var dueText = due.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  var daysText = daysLeft === 1 ? "1 reading day left." : daysLeft + " reading days left.";

  if (daysLeft === 0) {
    $("perDay").textContent = "Due " + due.toLocaleDateString(undefined, { month: "short", day: "numeric" });
    $("when").textContent = "That date has passed, but Page Plan can plan to a new one.";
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

  // Reading assignments: "Ch. 1–8 · p. 120 · Jan 12", or "Through p. 250" without a label.
  var stops = $("stops");
  plan.assignments.forEach(function (a) {
    var li = document.createElement("li");
    var left = document.createElement("span"), right = document.createElement("span");
    left.textContent = a.label || "Through p. " + a.stop;
    right.textContent = (a.label ? "p. " + a.stop + " · " : "") +
      parseDay(a.date).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    li.appendChild(left); li.appendChild(right);
    stops.appendChild(li);
  });
  stops.hidden = !plan.assignments.length;

  // Open this book in Page Plan: pageplan://s#CODE, the app's own link (2.1). A page can't open the
  // app with a link to its own site. An iPad's Safari says it's a Mac, but a Mac has no touch screen.
  var ua = navigator.userAgent;
  var android = /Android/.test(ua);
  var apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if ((android || apple) && /^[A-Za-z0-9_-]+$/.test(code)) {
    $("open").href = "pageplan://s#" + code;
    $("openNote").textContent = android
      ? "Needs the latest version. If it doesn\u2019t open, update Page Plan, then tap the link you were sent."
      : "Needs the latest version. If Safari says the address is invalid, get or update Page Plan in the App Store, or long-press the link you were sent and choose Open in \u201cPage Plan\u201d.";
    $("openApp").hidden = false;
    $("haveIt").hidden = true;
    // Android does nothing at all when no app answers: go on to the Android page. Not on an iPhone:
    // Safari puts up a message either way ("Open in Page Plan?", or that the address is invalid), the
    // page can't tell which, and moving on would take the question away.
    if (android) $("open").addEventListener("click", function () {
      var left = false;
      function leave() { left = true; }
      document.addEventListener("visibilitychange", leave);
      window.addEventListener("pagehide", leave);
      window.addEventListener("blur", leave);  // the app, or a "Leave the browser?" question, is in front
      setTimeout(function () {
        document.removeEventListener("visibilitychange", leave);
        window.removeEventListener("pagehide", leave);
        window.removeEventListener("blur", leave);
        if (!left && document.visibilityState === "visible") location.href = "/android/";
      }, 1500);
    });
  }

  $("plan").hidden = false;
})();
