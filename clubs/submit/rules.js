/* Rules the club form shares with the script that receives it (club-submissions.gs in
   page-plan-marketing/forms). They live apart from submit.js, which needs a page to run, so
   node can test both sides against each other (forms/test-club-form.js). */
(function (root) {
  "use strict";

  var MAX_LINK = 300;

  // What a club link looks like once it's been through new URL(v).href: lowercase https and
  // host, no user:password@, a slash after the host, and no spaces, quotes or angle brackets
  // (URL percent-encodes those). The script has no URL class, so it accepts a link only in
  // this form: SENT_LINK there is the same pattern, and a test keeps the two in step.
  var SENT_LINK = /^https:\/\/[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?(?::\d{1,5})?\/[\x21\x23-\x3B\x3D\x3F-\x7E]*$/;

  /** The club link as it is sent and stored: new URL(v).href, https only, no user or password,
      a host with a dot in it, 300 characters at most. "" when it isn't one. */
  function clubLink(value) {
    var v = value == null ? "" : String(value).trim();
    if (!v) return "";
    var u;
    try { u = new URL(v); } catch (e) { return ""; }
    if (u.protocol !== "https:" || u.username || u.password || u.hostname.indexOf(".") < 0) return "";
    return u.href.length <= MAX_LINK && SENT_LINK.test(u.href) ? u.href : "";
  }

  // An address one person could have typed: nothing that would split it into two recipients
  // or start a header when it's pasted into an email. The script checks the same pattern.
  var EMAIL = /^[^\s@,;:<>()\[\]\\"]+@[^\s@,;:<>()\[\]\\"]+\.[^\s@,;:<>()\[\]\\".]+$/;

  function validEmail(value) {
    var v = value == null ? "" : String(value);
    return v.length <= 254 && EMAIL.test(v);
  }

  // The script's reasons are short plain sentences from a fixed list. Anything else it might
  // send back (markup, a long page of text) isn't shown.
  var SAFE_REASON = /^[A-Za-z0-9 ,.:;'’()\/-]{1,120}$/;

  /** What the script answered. ok only when the answer is JSON that says ok === true: Apps
      Script answers 200 even for its own error pages and for {"ok":false}. reason is the
      script's short reason for a refusal, or "". */
  function reply(text) {
    var json = null;
    try { json = JSON.parse(text); } catch (e) { json = null; }
    if (!json || typeof json !== "object") return { ok: false, reason: "" };
    if (json.ok === true) return { ok: true, reason: "" };
    return { ok: false, reason: typeof json.reason === "string" && SAFE_REASON.test(json.reason) ? json.reason : "" };
  }

  var api = { clubLink: clubLink, validEmail: validEmail, reply: reply, SENT_LINK: SENT_LINK, EMAIL: EMAIL };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PagePlanFormRules = api;
})(this);
