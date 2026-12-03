// tracker.js
// Runs on every page of the website. On a visitor's FIRST arrival it saves
// where they came from, before they click around and the referrer is lost.
// The contact form then sends this saved data along with the submission.

(function () {
  var COOKIE = 'ku_first_touch';
  var NINETY_DAYS = 60 * 60 * 24 * 90;

  function readCookie() {
    var match = document.cookie.match(new RegExp('(?:^|; )' + COOKIE + '=([^;]*)'));
    if (!match) return null;
    try { return JSON.parse(decodeURIComponent(match[1])); } catch (e) { return null; }
  }

  function writeCookie(value) {
    var cookie = COOKIE + '=' + encodeURIComponent(JSON.stringify(value)) +
      '; path=/; max-age=' + NINETY_DAYS + '; SameSite=Lax';
    // On the real site, a cookie on ".kingursa.com" is shared by
    // kingursa.com AND ursaindex.kingursa.com, so the source survives a
    // visitor moving between the two (localStorage would not).
    if (location.hostname.endsWith('kingursa.com')) cookie += '; domain=.kingursa.com';
    document.cookie = cookie;
  }

  function captureFirstTouch() {
    if (readCookie()) return; // already have their first touch: keep it

    var params = new URLSearchParams(location.search);
    writeCookie({
      // DEMO ONLY: a link can't fake document.referrer, so the demo page
      // passes a pretend referrer in ?demo_referrer=. Real visits use the real one.
      referrer: params.get('demo_referrer') || document.referrer || '',
      utm_source: params.get('utm_source') || '',
      utm_medium: params.get('utm_medium') || '',
      utm_campaign: params.get('utm_campaign') || '',
      landing_page: location.pathname,
      first_seen_at: new Date().toISOString()
    });
  }

  window.KUTracker = {
    getAttribution: function () { return readCookie() || {}; },
    reset: function () { document.cookie = COOKIE + '=; path=/; max-age=0'; }
  };

  captureFirstTouch();
})();
