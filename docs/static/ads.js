/* ads.js - the one switch for web ads on every game page.
   Today: provider is null, so the bar under each game promotes our own Google Play games.
   Later: set provider to a function that fills the given element with the ad network's banner,
   e.g.  provider: (el) => { el.innerHTML = '<ins ...></ins>'; (window.adsbygoogle = window.adsbygoogle || []).push({}); }
   The Google Play button then stays in the info sheet and the side panel. */
window.WEB_ADS = { provider: null };
