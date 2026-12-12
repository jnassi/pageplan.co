/* The pageplan.co/add share link, built the way the app builds it (SharedPlan.url in
   page-plan-ios): t, a, p, d, tag=club:<name>, g, then one rd=STOP~YYYY-MM-DD~LABEL per
   reading assignment. Values are percent-encoded, spaces as %20 and "+" as %2B (forms read
   "+" as a space). Empty optional values are left out; rd only rides along with p. */
(function (root) {
  "use strict";

  function enc(value) {
    // encodeURIComponent already gives %20 and %2B; keep ":" readable, as the app does (club:TGBC).
    return encodeURIComponent(String(value)).replace(/%3A/gi, ":");
  }

  function clean(value) {
    return value == null ? "" : String(value).trim();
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
        if (!stop || stop > pages || !validDay(day)) return;
        parts.push("rd=" + enc(stop + "~" + day + (label ? "~" + label : "")));
      });
    }
    return "https://pageplan.co/add/?" + parts.join("&");
  }

  var api = { buildShareLink: buildShareLink, encodeValue: enc };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PagePlanShareLink = api;
})(this);
