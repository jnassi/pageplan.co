# pageplan.co

The website for [Page Plan](https://pageplan.co), the reading planner for iPhone and iPad.
Plain HTML and one stylesheet, served by GitHub Pages from `main`.

- `/` home, `/help/`, `/privacy/`, `/app` (short link to the App Store), `/meta/` and `/spice/` (ad landing pages), `404.html`.
- Analytics: GoatCounter, no cookies. Clicks on links with `data-goatcounter-click` are counted as events.
  The script is pinned to `count.v5.js` with its SRI hash (from goatcounter.com/help/countjs-versions), on every
  page and in `assets/share-count.js`; a new page copies that tag as is. Every page carries
  `<meta name="referrer" content="origin">`, so the next page (and GoatCounter) hears "pageplan.co", not the address.
- App Store links carry `ct=` campaign tags for App Store Connect's analytics.
