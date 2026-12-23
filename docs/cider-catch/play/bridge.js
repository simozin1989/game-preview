/* Capacitor → wrapperBridge adapter for Cider Catch (APK/AAB only; in a browser it does nothing).
   AdMob (@capacitor-community/admob 9) with UMP consent first, banner overlay, interstitial + rewarded,
   daily local notification at the last-open time (inexact), share sheet, Play links, privacy form. */
(function () {
  var C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var P = function (n) { return C.Plugins && C.Plugins[n]; };
  var AD = { banner: 'ca-app-pub-3940256099942544/9214589741', inter: 'ca-app-pub-3940256099942544/1033173712', reward: 'ca-app-pub-3940256099942544/5224354917' };
  var A = null, ready = { inter: false, reward: false }, started = false;
  var done = function (id, ok) { try { window.__adDone && window.__adDone(id, ok); } catch (e) {} };
  function load(k) { if (!A) return; if (k === 'inter') { ready.inter = false; A.prepareInterstitial({ adId: AD.inter }).catch(function () {}); } else { ready.reward = false; A.prepareRewardVideoAd({ adId: AD.reward }).catch(function () {}); } }
  var bannerTry = 0;
  function banner() { if (!A) return; A.showBanner({ adId: AD.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0 }).then(function () { bannerTry = 0; }).catch(function () { setTimeout(banner, Math.min(60000, 5000 * ++bannerTry)); }); }
  async function initAds() {
    A = P('AdMob'); if (!A) return;
    try { var ci = await Promise.race([A.requestConsentInfo(), new Promise(function (_, j) { setTimeout(function () { j('timeout'); }, 10000); })]);
      if (ci && ci.isConsentFormAvailable && ci.status === 'REQUIRED') ci = await A.showConsentForm();
      if (ci && ci.canRequestAds === false) { A = null; return; }
      if (ci && ci.privacyOptionsRequirementStatus === 'REQUIRED' && window.__privacyRequired) window.__privacyRequired();
    } catch (e) {}
    try { await Promise.race([A.initialize({ initializeForTesting: false }), new Promise(function (_, j) { setTimeout(function () { j('timeout'); }, 15000); })]); } catch (e) { A = null; return; }
    started = true;
    try {
      A.addListener('interstitialAdLoaded', function () { ready.inter = true; }); A.addListener('onRewardedVideoAdLoaded', function () { ready.reward = true; });
      A.addListener('interstitialAdFailedToLoad', function () { setTimeout(function () { load('inter'); }, 30000); });
      A.addListener('onRewardedVideoAdFailedToLoad', function () { setTimeout(function () { load('reward'); }, 30000); });
      A.addListener('bannerAdSizeChanged', function (i) { var h = i && i.height || 0; if (h > 0) document.documentElement.style.setProperty('--adh', (h + 16) + 'px'); dispatchEvent(new Event('resize')); });
      A.addListener('bannerAdFailedToLoad', function () { setTimeout(banner, Math.min(60000, 5000 * ++bannerTry)); });
    } catch (e) {}
    load('inter'); load('reward'); banner();
  }
  /* daily reminder: 7 one-shot inexact notifications at this visit's clock time, re-planned on every open */
  var MSG = [['🧃 Your daily gift is ready!', 'Tap to claim free refills.'], ['🥤 The bottle is waiting', 'Can you pour a Perfect Pour today?'], ['🔥 Keep your gift streak', 'One quick pour, 1 minute.'],
    ['🍋 Fresh lemonade level', 'Come catch the next drink!'], ['⭐ So close to 3 stars', 'Try one more pour.'], ['🎁 Free refills inside', 'Your daily gift grows every day.'], ['😌 Time for a calm pour', 'Relax, catch, fill the glass.']];
  async function reminders(on) {
    var LN = P('LocalNotifications'); if (!LN) return;
    var ids = [1, 2, 3, 4, 5, 6, 7].map(function (d) { return { id: 1000 + d }; });
    try { await LN.cancel({ notifications: ids }); } catch (e) {}
    if (!on) return;
    try { var r = await LN.checkPermissions(); if (r.display !== 'granted') r = await LN.requestPermissions(); if (r.display !== 'granted') return;
      var now = new Date(), list = [];
      for (var d = 1; d <= 7; d++) { var t = new Date(now); t.setDate(now.getDate() + d); t.setSeconds(0, 0); var m = MSG[(now.getDate() + d) % MSG.length];
        list.push({ id: 1000 + d, title: m[0], body: m[1], schedule: { at: t, allowWhileIdle: false }, isExactNotification: false, autoCancel: true }); }
      await LN.schedule({ notifications: list });
    } catch (e) {}
  }
  window.wrapperBridge = {
    nativeSplash: false,
    showInter: function (id) { if (!A || !started || !ready.inter) { load('inter'); done(id, false); return; }
      A.addListener('interstitialAdDismissed', function () { load('inter'); done(id, true); }).then(function (h) { A.showInterstitial().catch(function () { h.remove(); load('inter'); done(id, false); }); }); },
    showRw: function (id) { if (!A || !started || !ready.reward) { load('reward'); done(id, false); return; }
      var got = false, h1, h2;
      A.addListener('onRewardedVideoAdReward', function () { got = true; }).then(function (h) { h1 = h; return A.addListener('onRewardedVideoAdDismissed', function () { h1 && h1.remove(); h2 && h2.remove(); load('reward'); done(id, got); }); })
        .then(function (h) { h2 = h; A.showRewardVideoAd().catch(function () { h1 && h1.remove(); h2 && h2.remove(); load('reward'); done(id, false); }); }); },
    setReminders: function (on) { reminders(!!on); },
    share: function (text) { var S = P('Share'); if (S) S.share({ text: text, dialogTitle: 'Cider Catch' }).catch(function () {}); },
    openUrl: function (u) { window.open(u, '_system'); },
    privacy: function () { A && A.showPrivacyOptionsForm && A.showPrivacyOptionsForm().catch(function () {}); },
    setBg: function () {}, ready: function () {}
  };
  var go = function () { initAds(); try { var on = JSON.parse(localStorage.getItem('cidercatch_simozin_v1') || '{}').rem; if (on !== false) reminders(true); } catch (e) {} };
  if (document.readyState === 'complete') setTimeout(go, 600); else addEventListener('load', function () { setTimeout(go, 600); });
})();
