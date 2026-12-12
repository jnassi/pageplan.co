/* Compact share links (Page Plan 2.0, #17 follow-up): https://pageplan.co/s#<CODE>.
   CODE is base64url (no padding) of a small binary plan, the same bytes the iOS and Android apps
   write (SharedPlan.swift / SharedPlan.kt). The code rides in the #fragment, so it never reaches a
   server: nothing is stored or logged. Big-endian; "str" is one length byte, then UTF-8.

     type     1 byte   0x01 = plan v1 (anything else is rejected)
     flags    1 byte   bit0 Google id, bit1 pages, bit2 read on the due date, bit3 title + author
     [str googleBooksId]  [str title, str author]  [uint16 pages]
     uint16 due (days since 2000-01-01)
     uint8 tagCount, then (uint8 kind 1 club / 2 screen / 3 school, str name)
     uint8 assignmentCount (0 without pages), then (uint16 stop, uint16 due, str label)

   With a Google id the title and author are left out: the receiver looks the volume up. */
(function (root) {
  "use strict";

  var TYPE_PLAN = 1;
  var F_GOOGLE = 1, F_PAGES = 2, F_READ_ON_DUE = 4, F_TITLE = 8;
  var KIND_CODES = { club: 1, screen: 2, school: 3 };
  var KIND_NAMES = { 1: "club", 2: "screen", 3: "school" };
  var MAX_TAGS = 10, MAX_ASSIGNMENTS = 60, MAX_PAGES = 20000;
  var GOOGLE_ID = /^[A-Za-z0-9_-]{1,64}$/;
  var EPOCH = Date.UTC(2000, 0, 1);

  // ---- Days since 2000-01-01, as plain calendar days (no time zones). ----
  function dayNumber(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s == null ? "" : s).trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 2000 || y > 2100) return null;
    var t = Date.UTC(y, mo - 1, d), check = new Date(t);
    if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
    return Math.round((t - EPOCH) / 86400000);
  }

  function dayString(n) {
    var d = new Date(EPOCH + n * 86400000), y = d.getUTCFullYear();
    if (y < 2000 || y > 2100) return null;
    return y + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
  }

  // ---- UTF-8 and base64url. ----
  function utf8(s) { return new TextEncoder().encode(s); }

  /** UTF-8 bytes of s, cut at a character boundary to at most max bytes. */
  function truncated(s, max) {
    var bytes = utf8(s);
    if (bytes.length <= max) return bytes;
    var end = max;
    while (end > 0 && (bytes[end] & 0xC0) === 0x80) end--;  // don't split a character
    return bytes.slice(0, end);
  }

  function toBase64url(bytes) {
    var bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromBase64url(code) {
    if (typeof code !== "string" || !/^[A-Za-z0-9_-]*$/.test(code) || code.length % 4 === 1) return null;
    var b64 = code.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    var bin;
    try { bin = atob(b64); } catch (e) { return null; }
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function clean(v) { return v == null ? "" : String(v).trim(); }

  function validPages(v) {
    var n = Number(v);
    return Number.isInteger(n) && n >= 1 && n <= MAX_PAGES ? n : null;
  }

  /** plan: {googleBooksId, title, author, pages, date (YYYY-MM-DD), readOnDueDate,
      tags: [{kind: "club"|"screen"|"school", name}], assignments: [{stop, date, label}]}.
      Returns the CODE, or "" when the plan has no due date or no book (neither id nor title). */
  function encode(plan) {
    plan = plan || {};
    var due = dayNumber(plan.date);
    if (due == null) return "";
    var g = clean(plan.googleBooksId);
    if (!GOOGLE_ID.test(g)) g = "";  // Open Library "ol:" keys and junk are not Google ids
    var title = clean(plan.title);
    var withTitle = !g;
    if (withTitle && !title) return "";
    var pages = validPages(plan.pages);

    var out = [];
    function u8(n) { out.push(n & 0xFF); }
    function u16(n) { out.push((n >> 8) & 0xFF, n & 0xFF); }
    function str(s, max) { var b = truncated(s, max); u8(b.length); for (var i = 0; i < b.length; i++) out.push(b[i]); }

    u8(TYPE_PLAN);
    u8((g ? F_GOOGLE : 0) | (pages ? F_PAGES : 0) | (plan.readOnDueDate ? F_READ_ON_DUE : 0) | (withTitle ? F_TITLE : 0));
    if (g) str(g, 64);
    if (withTitle) { str(title, 200); str(clean(plan.author), 100); }
    if (pages) u16(pages);
    u16(due);

    var tags = (plan.tags || []).filter(function (t) { return t && KIND_CODES[t.kind] && clean(t.name); }).slice(0, MAX_TAGS);
    u8(tags.length);
    tags.forEach(function (t) { u8(KIND_CODES[t.kind]); str(clean(t.name), 100); });

    var stops = !pages ? [] : (plan.assignments || []).filter(function (a) {
      var stop = validPages(a && a.stop);
      return stop && stop <= pages && dayNumber(a.date) != null;
    }).slice(0, MAX_ASSIGNMENTS);
    u8(stops.length);
    stops.forEach(function (a) { u16(Number(a.stop)); u16(dayNumber(a.date)); str(clean(a.label), 100); });

    return toBase64url(out);
  }

  /** The plan in a CODE, or null for anything that isn't a valid v1 plan. Never throws. */
  function decode(code) {
    try { return decodeBytes(fromBase64url(clean(code))); } catch (e) { return null; }
  }

  function decodeBytes(bytes) {
    if (!bytes) return null;
    var pos = 0;
    var text = new TextDecoder("utf-8", { fatal: true });
    function need(n) { if (pos + n > bytes.length) throw new Error("short"); }
    function u8() { need(1); return bytes[pos++]; }
    function u16() { need(2); var n = (bytes[pos] << 8) | bytes[pos + 1]; pos += 2; return n; }
    function str() { var n = u8(); need(n); var s = text.decode(bytes.subarray(pos, pos + n)); pos += n; return s; }
    function day() { var s = dayString(u16()); if (!s) throw new Error("date"); return s; }

    if (u8() !== TYPE_PLAN) return null;
    var flags = u8();
    var plan = { googleBooksId: "", title: "", author: "", pages: null, date: "",
                 readOnDueDate: !!(flags & F_READ_ON_DUE), tags: [], assignments: [] };
    if (flags & F_GOOGLE) {
      plan.googleBooksId = str();
      if (!GOOGLE_ID.test(plan.googleBooksId)) return null;
    }
    if (flags & F_TITLE) {
      plan.title = str().trim();
      plan.author = str().trim();
      if (!plan.title) return null;
    }
    if (!plan.googleBooksId && !plan.title) return null;  // no book to show
    if (flags & F_PAGES) {
      plan.pages = u16();
      if (plan.pages < 1 || plan.pages > MAX_PAGES) return null;
    }
    plan.date = day();

    var tagCount = u8();
    if (tagCount > MAX_TAGS) return null;
    for (var i = 0; i < tagCount; i++) {
      var kind = KIND_NAMES[u8()], name = str().trim();
      if (!kind || !name) return null;
      plan.tags.push({ kind: kind, name: name });
    }

    var count = u8();
    if (count > MAX_ASSIGNMENTS || (count && !plan.pages)) return null;
    for (var j = 0; j < count; j++) {
      var stop = u16(), date = day(), label = str().trim();
      if (stop < 1 || stop > plan.pages) return null;
      plan.assignments.push({ stop: stop, date: date, label: label });
    }
    return pos === bytes.length ? plan : null;
  }

  /** "newer" when CODE is well-formed base64url for a type this page doesn't know (a listing,
      an invite), "bad" for anything else that won't decode, "" when it decodes. */
  function problem(code) {
    if (decode(code)) return "";
    var bytes = fromBase64url(clean(code));
    return bytes && bytes.length && bytes[0] !== TYPE_PLAN ? "newer" : "bad";
  }

  // ---- The app's title cleanup for a looked-up Google volume (GoogleBooks.swift fullTitle). ----
  function isClubLabel(text) {
    return /^(an? )?(reese[’']?s|oprah[’']?s|gma|good morning america|today show|read with jenna)( book club)?( pick| selection)?( \(.*\))?$/i.test(text);
  }

  function withoutEdition(text) {
    var edition = /[\s:,-]*\(?\s*(\d+(st|nd|rd|th)\s*(anniversary)?|anniversary|deluxe|collector'?s|special|movie tie-in|tie-in|illustrated|media tie-in)(\s+(edition|ed\.?))?\s*\)?$/i;
    var result = text.trim(), m;
    while ((m = edition.exec(result)) && m[0].length) result = result.slice(0, m.index).trim();
    return result;
  }

  function fullTitle(title, subtitle) {
    var base = String(title || "");
    var colon = base.lastIndexOf(":");
    if (colon >= 0 && isClubLabel(base.slice(colon + 1).trim())) base = base.slice(0, colon).trim();
    var cleaned = withoutEdition(base);
    var t = cleaned || base;
    var sub = String(subtitle || "").trim();
    if (!sub) return t;
    if (/^(an? )?(novel|novella|memoir|thriller|mystery|romance|story|novel in stories)( \(.*\))?$/i.test(sub)) return t;
    if (isClubLabel(sub) || !withoutEdition(sub)) return t;
    return t + ": " + sub;
  }

  var api = { encode: encode, decode: decode, problem: problem, fullTitle: fullTitle,
              dayNumber: dayNumber, dayString: dayString, BASE: "https://pageplan.co/s#" };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PagePlanShareCode = api;
})(this);
