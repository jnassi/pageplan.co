/* pageplan.co/clubs/submit: the book club submission form, its live preview and share link. */

// The Google Apps Script web app's /exec URL (see page-plan-marketing/forms/README.md).
// Empty: the form says "Submissions open soon", and the preview and link still work.
const SUBMIT_URL = "https://script.google.com/macros/s/AKfycbyTzbJD7aHCj7ev54DfFWc8_vmZuC22PjFVAOI7pp8YsSWBHrVHFl_tdFkRJ13b-t0w/exec";

// Google Books key for the book search (the same website key as /s/s.js: limited to pageplan.co and
// the Books API). Empty: keyless calls, which often hit Google's shared daily quota (429).
const BOOKS_KEY = "AIzaSyCzZ0sBr0UTnNqXJayphHMUg3HFHJc8kv4";

(function () {
  "use strict";

  var loadedAt = Date.now();
  var MAX_MEETINGS = 20;
  var buildCompactLink = window.PagePlanShareLink.buildCompactLink;
  var Rules = window.PagePlanFormRules;      // the link, email and reply rules shared with the script
  var coverUrl = window.PagePlanShareCode.coverUrl;  // covers only from Google Books or Open Library

  function $(id) { return document.getElementById(id); }
  function val(id) { return $(id).value.trim(); }

  // ---- Dates: plain YYYY-MM-DD strings in the reader's own calendar, as the app does. ----
  function dayString(date) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
  }
  function parseDay(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getDate() === +m[3] && d.getMonth() === +m[2] - 1 ? d : null;
  }
  function addDays(s, n) {
    var d = parseDay(s);
    if (!d) return "";
    d.setDate(d.getDate() + n);
    return dayString(d);
  }
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var todayStr = dayString(today);
  var maxDay = new Date(today); maxDay.setFullYear(maxDay.getFullYear() + 2);
  var maxStr = dayString(maxDay);
  $("readBy").min = todayStr;
  $("readBy").max = maxStr;

  function niceDay(s, weekday) {
    var d = parseDay(s);
    return d ? d.toLocaleDateString(undefined, weekday ? { weekday: "short", month: "short", day: "numeric" } : { month: "short", day: "numeric" }) : "";
  }

  function pagesValue() {
    var raw = val("pages");
    if (!raw) return null;
    var n = Number(raw);
    return Number.isInteger(n) && n >= 1 && n <= 20000 ? n : NaN;
  }

  // ---- How you meet: city only for In person / Both. ----
  function meetValue() {
    var picked = document.querySelector("input[name=meet]:checked");
    return picked ? picked.value : "";
  }
  document.querySelectorAll("input[name=meet]").forEach(function (r) {
    r.addEventListener("change", function () {
      $("cityField").hidden = meetValue() === "Online";
      update();
    });
  });

  // ---- Club link: add https:// when someone types a bare domain. ----
  $("clubLink").addEventListener("blur", function () {
    var v = this.value.trim();
    if (v && !/^[a-z][a-z0-9+.-]*:/i.test(v) && /^[^\s/]+\.[^\s/]+/.test(v)) this.value = "https://" + v;
    update();
  });
  // The link is sent the way new URL() writes it (https only, no user:password@): Rules.clubLink.

  // ---- Book: Google Books search, or typed in. ----
  var book = { mode: "search", id: "", title: "", author: "", thumb: "" };
  var searchTimer = null, searchAbort = null, searchSeq = 0;

  function setMode(mode) {
    book.mode = mode;
    $("searchMode").hidden = mode !== "search";
    $("pickedField").hidden = mode !== "picked";
    $("manualMode").hidden = mode !== "manual";
    if (mode !== "picked") { book.id = ""; book.thumb = ""; $("googleBooksId").value = ""; }
    if (mode === "manual") { $("bookTitle").value = $("bookTitle").value || book.title || $("bookSearch").value.trim(); $("bookTitle").focus(); }
    if (mode === "search") { $("bookSearch").focus(); }
    update();
  }
  $("toManual").addEventListener("click", function () { setMode("manual"); });
  $("toSearch").addEventListener("click", function () { setMode("search"); });
  $("changeBook").addEventListener("click", function () { book.title = ""; book.author = ""; setMode("search"); });
  $("bookTitle").addEventListener("input", update);
  $("bookAuthor").addEventListener("input", update);

  $("bookSearch").addEventListener("input", function () {
    clearTimeout(searchTimer);
    var q = this.value.trim();
    if (q.length < 2) { clearResults(""); return; }
    searchTimer = setTimeout(function () { search(q); }, 350);
  });
  $("bookSearch").addEventListener("keydown", function (e) {
    if (e.key === "Enter") e.preventDefault();  // don't submit the form from the search box
    if (e.key === "ArrowDown") { var first = $("results").querySelector("button"); if (first) { e.preventDefault(); first.focus(); } }
  });
  $("results").addEventListener("keydown", function (e) {
    var buttons = Array.prototype.slice.call($("results").querySelectorAll("button"));
    var i = buttons.indexOf(document.activeElement);
    if (i < 0) return;
    if (e.key === "ArrowDown" && i < buttons.length - 1) { e.preventDefault(); buttons[i + 1].focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); (i > 0 ? buttons[i - 1] : $("bookSearch")).focus(); }
  });

  function clearResults(status) {
    $("results").textContent = "";
    $("bookSearch-status").textContent = status;
  }

  // Google Books first, as the app does. Keyless calls share one Google-wide daily quota that
  // runs out (429), so Open Library is the backup when Google fails or finds nothing. Open Library
  // results carry no Google id, so their links have no cover (the app drops "ol:" ids too).
  function search(q) {
    var compact = q.replace(/[\s-]/g, "");
    var isbn = /^(\d{9}[\dXx]|\d{13})$/.test(compact) ? compact : "";
    var google = "https://www.googleapis.com/books/v1/volumes?q=" + encodeURIComponent(isbn ? "isbn:" + isbn : q) + "&maxResults=8&printType=books" +
      (BOOKS_KEY ? "&key=" + encodeURIComponent(BOOKS_KEY) : "");
    var openLibrary = "https://openlibrary.org/search.json?q=" + encodeURIComponent(isbn ? "isbn:" + isbn : q) +
      "&limit=8&fields=key,title,subtitle,author_name,number_of_pages_median,first_publish_year,cover_i";
    if (searchAbort) searchAbort.abort();
    searchAbort = typeof AbortController === "function" ? new AbortController() : null;
    var opts = searchAbort ? { signal: searchAbort.signal } : {};
    var seq = ++searchSeq;
    $("bookSearch-status").textContent = "Searching…";
    function getJSON(url) {
      return fetch(url, opts).then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.json(); });
    }
    getJSON(google)
      .then(function (data) { return (data.items || []).map(fromGoogle).filter(Boolean); })
      .catch(function (err) { if (err && err.name === "AbortError") throw err; return []; })
      .then(function (results) {
        if (results.length) return results;
        return getJSON(openLibrary).then(function (data) { return (data.docs || []).map(fromOpenLibrary).filter(Boolean); });
      })
      .then(function (results) { if (seq === searchSeq) showResults(results); })
      .catch(function (err) {
        if (err && err.name === "AbortError") return;
        if (seq === searchSeq) clearResults("Book search isn’t answering right now. Try again, or type it in.");
      });
  }

  function fromGoogle(item) {
    var v = item.volumeInfo || {};
    if (!v.title) return null;
    return { id: item.id, title: v.title + (v.subtitle ? ": " + v.subtitle : ""), author: (v.authors || []).join(", "),
             year: (v.publishedDate || "").slice(0, 4), pages: v.pageCount > 0 ? v.pageCount : null,
             thumb: coverUrl(v.imageLinks && v.imageLinks.smallThumbnail) };
  }

  function fromOpenLibrary(doc) {
    if (!doc.title) return null;
    return { id: "", title: doc.title + (doc.subtitle ? ": " + doc.subtitle : ""), author: (doc.author_name || []).slice(0, 3).join(", "),
             year: doc.first_publish_year ? String(doc.first_publish_year) : "",
             pages: doc.number_of_pages_median > 0 ? doc.number_of_pages_median : null,
             thumb: doc.cover_i ? coverUrl("https://covers.openlibrary.org/b/id/" + encodeURIComponent(doc.cover_i) + "-M.jpg") : "" };
  }

  function showResults(results) {
    var list = $("results");
    list.textContent = "";
    results.forEach(function (r) {
      var title = r.title, author = r.author, year = r.year, pages = r.pages, thumb = r.thumb;

      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button";
      b.className = "result";
      if (thumb) {
        var img = document.createElement("img");
        img.src = thumb; img.alt = ""; img.loading = "lazy";
        b.appendChild(img);
      } else {
        var no = document.createElement("span"); no.className = "noimg"; b.appendChild(no);
      }
      var text = document.createElement("span");
      var strong = document.createElement("strong"); strong.textContent = title;
      var small = document.createElement("small");
      small.textContent = [author, year, pages ? pages + " pages" : ""].filter(Boolean).join(" · ");
      text.appendChild(strong); text.appendChild(small);
      b.appendChild(text);
      b.addEventListener("click", function () { pick(r.id, title, author, pages, thumb, year); });
      li.appendChild(b);
      list.appendChild(li);
    });
    var n = list.children.length;
    $("bookSearch-status").textContent = n ? (n === 1 ? "1 match. Pick yours." : n + " matches. Pick yours.") : "No matches. Try other words, or type it in.";
  }

  function pick(id, title, author, pages, thumb, year) {
    book.id = /^[A-Za-z0-9_-]{1,64}$/.test(id || "") ? id : "";
    book.title = title.slice(0, 300);
    book.author = author.slice(0, 300);
    book.thumb = thumb;
    $("googleBooksId").value = book.id;
    $("pages").value = pages || "";
    $("pickedTitle").textContent = book.title;
    $("pickedMeta").textContent = [book.author, year].filter(Boolean).join(" · ");
    var img = $("pickedCover");
    img.hidden = !thumb;
    if (thumb) img.src = thumb;
    clearResults("");
    $("bookSearch").value = "";
    setMode("picked");  // keeps the id and cover; search and manual modes clear them
    $("changeBook").focus();
  }

  function bookTitle() { return book.mode === "manual" ? val("bookTitle") : book.mode === "picked" ? book.title : ""; }
  function bookAuthor() { return book.mode === "manual" ? val("bookAuthor") : book.mode === "picked" ? book.author : ""; }

  // ---- Meetings (reading assignments). ----
  var meetingSeq = 0;
  function meetingRows() { return Array.prototype.slice.call($("meetings").children); }

  function nextLabel(label) {
    var m = /^(.*?)(\d+)(\D*)$/.exec(label || "");
    return m ? m[1] + (parseInt(m[2], 10) + 1) + m[3] : "";
  }

  function addMeeting(prefill) {
    if (meetingRows().length >= MAX_MEETINGS) return;
    var n = ++meetingSeq;
    var li = document.createElement("li");
    li.className = "meeting";
    li.innerHTML =
      '<div class="m-label"><label for="mLabel' + n + '">What to read</label>' +
      '<input type="text" id="mLabel' + n + '" class="m-l" maxlength="100" placeholder="Ch. 1–8"></div>' +
      '<div><label for="mStop' + n + '">Stop page</label>' +
      '<input type="number" id="mStop' + n + '" class="m-s" inputmode="numeric" min="1" max="20000" step="1"></div>' +
      '<div><label for="mDate' + n + '">Date</label>' +
      '<input type="date" id="mDate' + n + '" class="m-d"></div>' +
      '<button type="button" class="btn remove">Remove</button>' +
      '<p class="err" id="mErr' + n + '"></p>';
    li.querySelectorAll("input").forEach(function (input) {
      input.setAttribute("aria-describedby", "mErr" + n);
      input.addEventListener("input", update);
    });
    li.querySelector(".m-d").min = todayStr;
    li.querySelector(".m-d").max = maxStr;
    if (prefill) {
      li.querySelector(".m-l").value = prefill.label || "";
      li.querySelector(".m-d").value = prefill.date || "";
    }
    li.querySelector(".remove").addEventListener("click", function () {
      var i = meetingRows().indexOf(li);
      li.remove();
      var rest = meetingRows(), next = rest[i] || rest[i - 1];
      if (next) next.querySelector("input").focus(); else $("addMeeting").focus();
      $("meetings-status").textContent = "Meeting removed.";
      renumberMeetings();
      update();
    });
    $("meetings").appendChild(li);
    $("meetings-status").textContent = "";
    renumberMeetings();
    li.querySelector(prefill && prefill.label ? ".m-s" : ".m-l").focus();
    update();
  }

  function renumberMeetings() {
    var rows = meetingRows();
    rows.forEach(function (row, i) { row.querySelector(".remove").setAttribute("aria-label", "Remove meeting " + (i + 1)); });
    $("addMeeting").textContent = rows.length ? "Add another" : "Add a meeting";
    $("addMeeting").disabled = rows.length >= MAX_MEETINGS;
    if (rows.length >= MAX_MEETINGS) $("meetings-status").textContent = "That’s the most meetings a listing can have (" + MAX_MEETINGS + ").";
  }

  $("addMeeting").addEventListener("click", function () {
    var rows = meetingRows(), last = rows[rows.length - 1];
    if (!last) { addMeeting(null); return; }
    var lastDate = last.querySelector(".m-d").value;
    addMeeting({ label: nextLabel(last.querySelector(".m-l").value.trim()), date: lastDate ? addDays(lastDate, 7) : "" });
  });

  function readMeetings() {
    return meetingRows().map(function (row) {
      return {
        row: row,
        label: row.querySelector(".m-l").value.trim(),
        stopRaw: row.querySelector(".m-s").value.trim(),
        date: row.querySelector(".m-d").value.trim()
      };
    }).filter(function (m) { return m.label || m.stopRaw || m.date; });
  }

  // ---- Validation. Errors show after the first submit, then update as you type. ----
  var showErrors = false;

  function validate() {
    var errors = [];  // [fieldId, message]
    function need(id, msg) { errors.push([id, msg]); }

    var club = val("clubName");
    if (!club) need("clubName", "Add your club’s name.");
    if (val("description").length > 200) need("description", "Keep the description to 200 characters.");
    var meet = meetValue();
    if (!meet) need("meet", "Choose how your club meets.");
    if (meet !== "Online" && val("city").length > 80) need("city", "Keep the city or region to 80 characters.");
    var link = val("clubLink");
    if (link && !Rules.clubLink(link)) need("clubLink", "Enter a full web address, starting with https://");

    if (!val("organizerName")) need("organizerName", "Add your name.");
    var email = val("organizerEmail");
    if (!email) need("organizerEmail", "Add your email, so we can confirm your listing.");
    else if (!Rules.validEmail(email)) need("organizerEmail", "That email doesn’t look right.");

    if (!bookTitle()) need(book.mode === "manual" ? "bookTitle" : "bookSearch",
      book.mode === "manual" ? "Add the book’s title." : "Search for your book and pick it, or type it in.");
    var pages = pagesValue();
    if (Number.isNaN(pages)) need("pages", "Pages should be a whole number from 1 to 20,000.");

    var readBy = val("readBy"), due = parseDay(readBy);
    if (!readBy) need("readBy", "Add your meeting date.");
    else if (!due) need("readBy", "Enter a real date.");
    else if (readBy < todayStr) need("readBy", "Pick today or a later date.");
    else if (readBy > maxStr) need("readBy", "Pick a date within two years.");

    var meetingErrors = [];
    readMeetings().forEach(function (m) {
      var problems = [], stop = Number(m.stopRaw);
      if (!m.stopRaw) problems.push("add the stop page");
      else if (!Number.isInteger(stop) || stop < 1 || stop > 20000) problems.push("the stop page should be a whole number");
      else if (pages && stop > pages) problems.push("the stop page is past the book’s " + pages + " pages");
      if (!m.date) problems.push("add the date");
      else if (!parseDay(m.date) || m.date < todayStr) problems.push("pick today or a later date");
      else if (due && m.date > readBy) problems.push("the date is after your finish date");
      if (problems.length) meetingErrors.push([m.row, problems]);
    });
    if (val("notes").length > 500) need("notes", "Keep notes to 500 characters.");
    return { errors: errors, meetingErrors: meetingErrors };
  }

  var ERROR_SLOT = { bookSearch: "book-err", bookTitle: "book-err" };
  var FIELDS = ["clubName", "description", "meet", "city", "clubLink", "organizerName", "organizerEmail", "bookSearch", "bookTitle", "pages", "readBy", "notes"];

  function paintErrors(result) {
    FIELDS.forEach(function (id) {
      var slot = $(ERROR_SLOT[id] || id + "-err");
      if (slot) slot.textContent = "";
      var el = id === "meet" ? null : $(id);
      if (el) el.removeAttribute("aria-invalid");
    });
    result.errors.forEach(function (e) {
      var slot = $(ERROR_SLOT[e[0]] || e[0] + "-err");
      if (slot) slot.textContent = e[1];
      if (e[0] !== "meet") $(e[0]).setAttribute("aria-invalid", "true");
    });
    meetingRows().forEach(function (row) {
      row.querySelector(".err").textContent = "";
      row.querySelectorAll("input").forEach(function (i) { i.removeAttribute("aria-invalid"); });
    });
    result.meetingErrors.forEach(function (me) {
      var row = me[0], i = meetingRows().indexOf(row) + 1, text = me[1].join("; ");
      row.querySelector(".err").textContent = "Meeting " + i + ": " + text.charAt(0).toUpperCase() + text.slice(1) + ".";
      if (/stop page/.test(text)) row.querySelector(".m-s").setAttribute("aria-invalid", "true");
      if (/date/.test(text)) row.querySelector(".m-d").setAttribute("aria-invalid", "true");
    });
  }

  // ---- Preview and share link. ----
  function cleanMeetings(pages) {
    return readMeetings().map(function (m) { return { label: m.label, stop: Number(m.stopRaw), date: m.date }; })
      .filter(function (m) {
        return Number.isInteger(m.stop) && m.stop >= 1 && m.stop <= (pages || 20000) && parseDay(m.date);
      })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.stop - b.stop; });
  }

  var currentLink = "";

  function update() {
    var club = val("clubName"), meet = meetValue(), city = meet === "Online" ? "" : val("city");
    var title = bookTitle(), author = bookAuthor(), pages = pagesValue();
    if (Number.isNaN(pages)) pages = null;
    var readBy = parseDay(val("readBy")) ? val("readBy") : "";
    var meetings = cleanMeetings(pages);

    $("pvClub").textContent = club || "Your club";
    $("pvWhere").textContent = [meet, city].filter(Boolean).join(" · ");
    $("pvTitle").textContent = title || "Your book";
    $("pvAuthor").textContent = author;
    var desc = val("description");
    $("pvDesc").hidden = !desc;
    $("pvDesc").textContent = desc;
    var due = $("pvDue");
    due.textContent = "";
    if (readBy) {
      due.appendChild(document.createTextNode("Finish by " + niceDay(readBy, true)));
      if (pages) { var s = document.createElement("span"); s.textContent = " · " + pages + " pages"; due.appendChild(s); }
    } else if (pages) {
      due.textContent = pages + " pages";
    }

    var tile = $("pvTile"), cover = $("pvCover");
    tile.textContent = (title || "?").charAt(0).toUpperCase();
    if (book.mode === "picked" && book.thumb) {
      if (cover.getAttribute("src") !== book.thumb) cover.src = book.thumb;
      cover.hidden = false; tile.hidden = true;
    } else {
      cover.hidden = true; tile.hidden = false;
    }

    var list = $("pvMeetings");
    list.textContent = "";
    meetings.forEach(function (m) {
      var li = document.createElement("li");
      var a = document.createElement("span"); a.textContent = m.label || "Through p. " + m.stop;
      var b = document.createElement("span"); b.textContent = (m.label ? "p. " + m.stop + " · " : "") + niceDay(m.date, false);
      li.appendChild(a); li.appendChild(b);
      list.appendChild(li);
    });
    list.hidden = !meetings.length;

    currentLink = buildCompactLink({ title: title, author: author, pages: pages, date: readBy, club: club,
                                     googleBooksId: book.mode === "picked" ? book.id : "", readings: meetings });
    var code = $("shareLink");
    code.textContent = currentLink || "Pick a book and a date to see your link.";
    code.classList.toggle("muted", !currentLink);
    $("copy").disabled = !currentLink;
    $("rdNote").hidden = !(readMeetings().length && !pages);

    if (showErrors) paintErrors(validate());
  }

  ["clubName", "description", "city", "clubLink", "organizerName", "organizerEmail", "pages", "readBy", "notes"].forEach(function (id) {
    $(id).addEventListener("input", update);
    $(id).addEventListener("change", update);
  });

  $("copy").addEventListener("click", function () {
    if (!currentLink) return;
    function done(ok) {
      $("copyStatus").textContent = ok ? "Copied." : "Select the link and copy it.";
      setTimeout(function () { $("copyStatus").textContent = ""; }, 3000);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(currentLink).then(function () { done(true); }, function () { done(fallbackCopy()); });
    } else {
      done(fallbackCopy());
    }
  });
  function fallbackCopy() {
    var ta = document.createElement("textarea");
    ta.value = currentLink; ta.setAttribute("readonly", ""); ta.style.position = "absolute"; ta.style.left = "-10000px";
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  // ---- Submit. ----
  var submitBtn = $("submit");
  if (!SUBMIT_URL) {
    submitBtn.disabled = true;
    submitBtn.textContent = "Submissions open soon";
    $("sendNote").textContent = "The preview and share link work now.";
  }

  $("form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!SUBMIT_URL || submitBtn.disabled) return;
    showErrors = true;
    var result = validate();
    paintErrors(result);
    var count = result.errors.length + result.meetingErrors.length;
    if (count) {
      $("summary").textContent = count === 1 ? "One thing to fix before sending." : count + " things to fix before sending.";
      var first = result.errors.length ? (result.errors[0][0] === "meet" ? document.querySelector("input[name=meet]") : $(result.errors[0][0]))
                                       : result.meetingErrors[0][0].querySelector("input");
      if (first) first.focus();
      return;
    }
    $("summary").textContent = "";

    var pages = pagesValue();
    var meet = meetValue();
    var payload = {
      kind: "club",
      clubName: val("clubName"),
      description: val("description"),
      meet: meet,
      city: meet === "Online" ? "" : val("city"),
      clubLink: Rules.clubLink(val("clubLink")),
      organizerName: val("organizerName"),
      organizerEmail: val("organizerEmail"),
      bookTitle: bookTitle(),
      author: bookAuthor(),
      googleBooksId: book.mode === "picked" ? book.id : "",
      pages: pages || "",
      readBy: val("readBy"),
      assignments: cleanMeetings(pages),
      notes: val("notes"),
      shareLink: currentLink,
      leaveBlank: $("leaveBlank").value,  // the hidden field people never see; the script drops anything that fills it
      loadedAt: loadedAt,
      sentAt: Date.now()
    };

    submitBtn.disabled = true;
    submitBtn.textContent = "Sending…";
    $("sendNote").textContent = "";
    fetch(SUBMIT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },  // a "simple" request: no CORS preflight to Apps Script
      body: JSON.stringify(payload),
      redirect: "follow"
    }).then(function (res) {
      return res.text();
    }).then(function (text) {
      // Sent only when the script says so. Apps Script answers 200 for {"ok":false} and for its
      // own error pages too, so the status alone proves nothing.
      var answer = Rules.reply(text);
      if (!answer.ok) {
        failed(answer.reason ? answer.reason + " If that doesn’t seem right, email help@pageplan.co."
                             : "Try again in a few minutes, or email help@pageplan.co.");
        return;
      }
      $("form").hidden = true;
      $("thanks").hidden = false;
      $("thanks").focus();
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({ path: "club-submit", title: "Club submitted", event: true });
      }
    }).catch(function () {
      failed("Check your connection and try again, or email help@pageplan.co.");
    });

    function failed(what) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Submit for review";
      $("sendNote").textContent = "That didn’t go through. " + what;
    }
  });

  update();
})();
