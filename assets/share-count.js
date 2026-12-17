/* Visit counting for the share page (/s) and the not-found page: the page is counted, the
   address someone arrived with never is.

   Left alone, GoatCounter's count.js sends more than the path: the query string (q), the page
   title (t) and the referring address (r). The plan rides in the link's #fragment, which
   count.js never sends; this file makes sure nothing else about a visit says more than "the
   share page was viewed". It loads count.js itself, with its own counting switched off, and then:
     - the path and title are fixed (data-path on this script's tag, and TITLE below);
     - q is always blank, and r loses everything from its "?" or "#" on;
     - if count.js ever stops looking the way this expects, nothing is counted at all.
   Clicks on the page's buttons (data-goatcounter-click) are still counted, by name only.
   The page also carries <meta name="referrer" content="origin">, so the next page a visitor
   opens is told "pageplan.co", not the link. */
(function () {
  "use strict";

  var me = document.currentScript;
  var PATH = (me && me.getAttribute("data-path")) || "/s/";
  var TITLE = (me && me.getAttribute("data-title")) || "A reading plan for you";

  // Before count.js runs: no_onload stops it from counting on its own.
  window.goatcounter = { no_onload: true, path: PATH, title: TITLE };

  function whenParsed(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);
    else fn();
  }

  function start() {
    var gc = window.goatcounter;
    if (!gc || typeof gc.get_data !== "function" || typeof gc.count !== "function") return;
    var getData = gc.get_data;
    gc.get_data = function (vars) {
      var data = getData.call(gc, vars);
      data.q = "";
      data.r = String(data.r || "").split(/[?#]/)[0];
      if (!data.e) { data.p = PATH; data.t = TITLE; }  // a page view (events keep their button's name)
      return data;
    };

    function count() { gc.count(); }
    // As count.js does on its own: wait until the page is actually being looked at.
    if (!("visibilityState" in document) || document.visibilityState === "visible") {
      count();
    } else {
      document.addEventListener("visibilitychange", function seen() {
        if (document.visibilityState !== "visible") return;
        document.removeEventListener("visibilitychange", seen);
        count();
      });
    }
    if (typeof gc.bind_events === "function") gc.bind_events();
  }

  var script = document.createElement("script");
  script.async = true;
  // A fixed version, checked by hash: a changed file won't run (and then nothing is counted).
  // v5 is the first with get_data, which start() needs. Hash from goatcounter.com/help/countjs-versions.
  script.src = "https://gc.zgo.at/count.v5.js";
  script.crossOrigin = "anonymous";
  script.integrity = "sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ";
  script.setAttribute("data-goatcounter", "https://pageplan.goatcounter.com/count");
  script.addEventListener("load", function () { whenParsed(start); });
  document.head.appendChild(script);
})();
