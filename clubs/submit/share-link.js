/* Share links for the club form. buildCompactLink is the one the form shows: pageplan.co/s#CODE,
   the compact form the apps share (see /assets/share-code.js, which must load first in the page).
   buildShareLink is the older pageplan.co/add link, kept for tests and reference: the apps still open it.

   The pageplan.co/add share link, built the way the app builds it (SharedPlan.url in
   page-plan-ios): t, a, p, d, tag=club:<name>, g, then one rd=STOP~YYYY-MM-DD~LABEL per
   reading assignment. Values are percent-encoded, spaces as %20 and "+" as %2B (forms read
   "+" as a space). Empty optional values are left out; rd only rides along with p, and never
   dated after d (readers drop those). Text goes through share-code.js cleanText first, as in
   the compact encoder: no control, zero-width-space or bidi characters in a link. */
(function (root) {
  "use strict";

  function enc(value) {
    // encodeURIComponent already gives %20 and %2B; keep ":" readable, as the app does (club:TGBC).
    return encodeURIComponent(String(value)).replace(/%3A/gi, ":");
  }

  var shareCode = typeof module !== "undefined" && module.exports
    ? require("../../assets/share-code.js") : root.PagePlanShareCode;

  function clean(value) {
    return shareCode.cleanText(value);
  }

  function validDay(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(clean(value));
  }

  function validPages(value) {
    var n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= 20000 ? n : null;
  }

  /** plan: {title, author, pages, date, club, googleBooksId, readings: [{stop, date, label}]}.
      Returns "" when the link would be missing its title or date. */
  function buildShareLink(plan) {
    plan = plan || {};
    var title = clean(plan.title), date = clean(plan.date);
    if (!title || !validDay(date)) return "";
    var pages = validPages(plan.pages);
    var parts = ["t=" + enc(title)];
    var author = clean(plan.author);
    if (author) parts.push("a=" + enc(author));
    if (pages) parts.push("p=" + pages);
    parts.push("d=" + date);
    var club = clean(plan.club);
    if (club) parts.push("tag=" + enc("club:" + club));
    var g = clean(plan.googleBooksId);
    if (/^[A-Za-z0-9_-]{1,64}$/.test(g)) parts.push("g=" + g);
    if (pages) {
      (plan.readings || []).forEach(function (r) {
        var stop = validPages(r && r.stop), day = clean(r && r.date), label = clean(r && r.label);
        if (!stop || stop > pages || !validDay(day) || day > date) return;
        parts.push("rd=" + enc(stop + "~" + day + (label ? "~" + label : "")));
      });
    }
    return "https://pageplan.co/add/?" + parts.join("&");
  }

  /** Same plan fields as buildShareLink; returns https://pageplan.co/s#CODE, or "" without a title
      or date. A Google id stands in for the title and author (the app looks the book up). */
  function buildCompactLink(plan) {
    plan = plan || {};
    if (!clean(plan.title) || !validDay(plan.date)) return "";
    var club = clean(plan.club);
    var code = shareCode.encode({
      googleBooksId: plan.googleBooksId, title: plan.title, author: plan.author, pages: plan.pages, date: clean(plan.date),
      tags: club ? [{ kind: "club", name: club }] : [], assignments: plan.readings || []
    });
    return code ? shareCode.BASE + code : "";
  }

  var api = { buildShareLink: buildShareLink, buildCompactLink: buildCompactLink, encodeValue: enc };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PagePlanShareLink = api;
})(this);
