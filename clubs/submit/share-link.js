/* The club form's share link: pageplan.co/s#CODE, the link the apps share (see
   /assets/share-code.js, which must load first in the page). Text goes through share-code.js
   cleanText, as in the encoder: no control, zero-width-space or bidi characters in a link. */
(function (root) {
  "use strict";

  var shareCode = typeof module !== "undefined" && module.exports
    ? require("../../assets/share-code.js") : root.PagePlanShareCode;

  function clean(value) {
    return shareCode.cleanText(value);
  }

  function validDay(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(clean(value));
  }

  /** plan: {title, author, pages, date, club, googleBooksId, readings: [{stop, date, label}]}.
      Returns https://pageplan.co/s#CODE, or "" without a title or date. A Google id stands in
      for the title and author (the app looks the book up). */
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

  var api = { buildCompactLink: buildCompactLink };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PagePlanShareLink = api;
})(this);
