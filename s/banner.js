/* pageplan.co/s#CODE: hands the share link to Safari's Smart App Banner, so its Open button starts
   Page Plan with this book filled in, the way tapping the link in Messages does. A page can't open
   the app from a link to itself (iOS and Android both refuse a link to the site you're on), so the
   banner is Safari's way in from here, whatever version is installed (the page's own button,
   pageplan://s#CODE in s.js, needs 2.1). Runs in <head>, right after the banner's meta tag, so Safari
   sees the link before it draws the banner. Only a code in the share-link alphabet goes in, so
   nothing from the address can add another banner setting. Safari only; other browsers ignore it. */
(function () {
  "use strict";
  var meta = document.querySelector('meta[name="apple-itunes-app"]');
  var code = location.hash.replace(/^#/, "");
  if (!meta || !/^[A-Za-z0-9_-]{1,2000}$/.test(code)) return;
  meta.setAttribute("content", "app-id=6833728486, app-argument=https://pageplan.co/s#" + code);
})();
