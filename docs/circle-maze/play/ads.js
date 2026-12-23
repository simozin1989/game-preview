// AdMob wrapper. Real ad units; Google UMP consent is enforced before ANY ad request.
// Bottom placement: real NATIVE ad (small template) via the native-ad bundle - never a banner.
// Interstitial: max 2 per session, 2 min gap, only between levels. Rewarded: optional, behind a confirm popup.
(function () {
  var T = { nativeAd: 'ca-app-pub-0000000000000000/0000000000', inter: 'ca-app-pub-0000000000000000/0000000000', reward: 'ca-app-pub-0000000000000000/0000000000' };
  function plug() { return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob; }
  var ready = null, lastInter = Date.now(), interCount = 0, rewardCount = 0, nativeFeed = null;
  var rewardReady = false, rewardPreparing = null, lastRewardRequest = null;
  function logAd(m, e) { try { console.log('[Ads] ' + m + (e ? ' ' + JSON.stringify(e) : '')); } catch (x) {} }

  /* ---------------- consent (UMP): fail closed ---------------- */
  var consentDone = null, consentInfo = null, privacyRow = null;
  function canRequestAds() { return !!(consentInfo && consentInfo.canRequestAds === true); }
  function debugParams() {
    // ump-debug.json is generated only for debug builds (android/app/src/debug/assets);
    // in release the fetch 404s and no debug geography is ever sent.
    return fetch('ump-debug.json', { cache: 'no-store' }).then(function (r) {
      return r && r.ok ? r.json() : null;
    }).catch(function () { return null; }).then(function (d) {
      var p = {};
      if (d && typeof d.debugGeography === 'number') {
        p.debugGeography = d.debugGeography;
        p.testDeviceIdentifiers = Array.isArray(d.testDeviceIdentifiers) ? d.testDeviceIdentifiers : [];
        logAd('consent debug geography=' + d.debugGeography + ' testDevices=' + p.testDeviceIdentifiers.length);
      }
      return p;
    });
  }
  function applyConsentInfo(info) {
    consentInfo = info || null;
    logAd('consent status=' + (info && info.status) + ' canRequestAds=' + (info && info.canRequestAds) + ' privacyOptions=' + (info && info.privacyOptionsRequirementStatus));
    syncPrivacyRow();
    return canRequestAds();
  }
  function consent() {
    if (consentDone) return consentDone;
    var a = plug();
    if (!a || typeof a.requestConsentInfo !== 'function') return (consentDone = Promise.resolve(false));
    consentDone = debugParams().then(function (p) {
      return a.requestConsentInfo(p);
    }).then(function (info) {
      var granted = applyConsentInfo(info);
      if (info && info.status === 'REQUIRED' && info.isConsentFormAvailable && typeof a.showConsentForm === 'function') {
        return a.showConsentForm().then(function (r) {
          logAd('consent form closed status=' + (r && r.status));
          return applyConsentInfo(r || info);
        }).catch(function (e) { logAd('consent form failed', e); return false; });
      }
      return granted;
    }).catch(function (e) { logAd('consent request failed', e); return false; });
    return consentDone;
  }
  function refreshConsent() {
    consentDone = null; ready = null;
    return consent().then(function (ok) {
      if (!ok) return false;
      ready = null;
      return init();
    });
  }
  function init() {
    if (ready) return ready;
    var a = plug(); if (!a) return (ready = Promise.resolve(false));
    ready = consent().then(function (ok) {
      if (!ok) { logAd('SDK init skipped: no consent'); return false; }
      return a.initialize({}).then(function () { return true; });
    }).catch(function (e) { logAd('initialize failed', e); return false; });
    return ready;
  }

  /* ---------------- privacy options entry (wrapper-injected, settings modal) ---------------- */
  function ensurePrivacyRow() {
    if (privacyRow) return privacyRow;
    var modal = document.getElementById('settings-modal');
    if (!modal) return null;
    var host = modal.querySelector('.scrollrows') || modal.querySelector('.space-y-3') || modal.querySelector('.card') || modal;
    var row = document.createElement('div');
    row.setAttribute('data-ump-privacy-row', '1');
    row.style.cssText = 'display:none;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;margin-top:8px;border-radius:14px;background:rgba(255,255,255,0.10);font-size:12px;font-weight:700;color:inherit;';
    var label = document.createElement('span');
    label.textContent = 'Privacy options';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'ump-privacy-options';
    btn.textContent = 'Open';
    btn.setAttribute('aria-label', 'Privacy options');
    btn.style.cssText = 'padding:6px 12px;border-radius:10px;border:0;background:#6366f1;color:#fff;font-size:12px;font-weight:700;cursor:pointer;';
    btn.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); openPrivacyOptions(); });
    row.appendChild(label);
    row.appendChild(btn);
    host.appendChild(row);
    privacyRow = row;
    return row;
  }
  function syncPrivacyRow() {
    var row = ensurePrivacyRow();
    if (!row) return;
    var req = !!(consentInfo && consentInfo.privacyOptionsRequirementStatus === 'REQUIRED');
    row.style.display = req ? 'flex' : 'none';
  }
  function openPrivacyOptions() {
    var a = plug();
    if (!a || typeof a.showPrivacyOptionsForm !== 'function') return;
    a.showPrivacyOptionsForm().then(function () {
      logAd('privacy options closed');
      return refreshConsent();
    }).then(function (ok) {
      logAd('consent after privacy options canRequestAds=' + ok);
      if (ok && nativeIntent && !nativeFeed) startNativeAttempt(0);
    }).catch(function (e) { logAd('privacy options failed', e); });
  }

  /* ---------------- native (bottom) ad ---------------- */
  var nativeLoaded = false, nativeRetries = 0, nativeIntent = false, screenWatched = false;
  function gameScreenActive() {
    var g = document.getElementById('gameplay-screen');
    if (g) return !g.classList.contains('hidden');
    if (document.body && document.body.classList) return document.body.classList.contains('ingame');
    return true;
  }
  function watchGameScreen() {
    if (screenWatched) return;
    screenWatched = true;
    var target = document.getElementById('gameplay-screen') || document.body;
    if (!target || !window.MutationObserver) return;
    new MutationObserver(function () {
      if (nativeIntent && !nativeFeed && gameScreenActive()) startNativeAttempt(0);
    }).observe(target, { attributes: true, attributeFilter: ['class'] });
  }
  function preloadRewarded() {
    if (rewardCount >= 2) return Promise.resolve(false);
    var a = plug(); if (!a) return Promise.resolve(false);
    if (rewardReady) return Promise.resolve(true);
    if (rewardPreparing) return rewardPreparing;
    rewardPreparing = init().then(function (ok) {
      if (!ok || !canRequestAds()) return false;
      return a.prepareRewardVideoAd({ adId: T.reward, isTesting: false }).then(function () { rewardReady = true; return true; }).catch(function () { return false; });
    }).then(function (v) { rewardPreparing = null; return v; });
    return rewardPreparing;
  }
  function startNative() {
    nativeIntent = true;
    if (!gameScreenActive()) { watchGameScreen(); logAd('native ad deferred: waiting for game screen'); return; }
    startNativeAttempt(0);
  }
  function startNativeAttempt(delayMs) {
    var el = document.getElementById('native-ad-slot');
    if (!el || !window.AdmobNative) return;
    setTimeout(function () {
      init().then(function (ok) {
        logAd('initialize ok=' + ok);
        if (!ok || !canRequestAds()) { scheduleNativeRetry(); return; }
        window.AdmobNative.NativeAdFeed.create({
          feedId: 'bottom',
          template: window.AdmobNative.NativeAdTemplate.Small,
          adId: T.nativeAd,
          isTesting: false,
          style: { backgroundColor: '#f6ecd6', borderColor: '#6e3a14', borderWidth: 3, cornerRadius: 14, headlineColor: '#2f2a26', headlineFontSize: 15, bodyColor: '#6b6258', bodyFontSize: 12, callToActionBackgroundColor: '#e8830f', callToActionBorderColor: '#8a3a08', callToActionTextColor: '#ffffff', callToActionFontSize: 14 }
        }).then(function (feed) {
          nativeFeed = feed;
          feed.attach('main', el);
          feed.addListener('nativeAdLoaded', function () { nativeLoaded = true; nativeRetries = 0; logAd('nativeAdLoaded'); }).catch(function () {});
          feed.addListener('nativeAdFailedToLoad', function (e) { nativeLoaded = false; logAd('nativeAdFailedToLoad', e); scheduleNativeRetry(); }).catch(function () {});
          setInterval(function () {
            if (!nativeFeed || document.hidden || !canRequestAds()) return;
            nativeFeed.reload('main').catch(function (e) { logAd('reload failed', e); });
          }, 90000);
        }).catch(function (e) { logAd('feed create failed', e); scheduleNativeRetry(); });
      });
    }, delayMs);
  }
  function scheduleNativeRetry() {
    nativeRetries++;
    var wait = Math.min(60000, 10000 * nativeRetries);
    logAd('retry native in ' + wait + 'ms (attempt ' + nativeRetries + ')');
    setTimeout(function () {
      if (nativeLoaded) return;
      if (nativeFeed) { nativeFeed.reload('main').catch(function () {}); }
      else { startNativeAttempt(0); }
    }, wait);
  }

  window.Ads = {
    startNative: startNative,
    reloadNative: function () { if (nativeFeed && canRequestAds()) nativeFeed.reload('main').catch(function (e) { logAd('level reload failed', e); }); },
    pauseNative: function () { if (nativeFeed) { try { nativeFeed.pause(); } catch (e) {} } },
    resumeNative: function () { if (nativeFeed) { try { nativeFeed.resume(); } catch (e) {} } },
    canRequestAds: canRequestAds,
    interstitial: function () {
      var a = plug(); if (!a) return Promise.resolve(false);
      if (interCount >= 2 || Date.now() - lastInter < 120000) return Promise.resolve(false);
      return init().then(function (ok) {
        if (!ok || !canRequestAds()) return false;
        return a.prepareInterstitial({ adId: T.inter, isTesting: false }).then(function () { return a.showInterstitial(); }).then(function () { interCount++; lastInter = Date.now(); return true; });
      }).catch(function () { return false; });
    },
    rewarded: function () {
      if (rewardCount >= 2) return Promise.resolve('capped'); // max 2 rewarded per session
      var a = plug();
      if (!a) return new Promise(function (r) { setTimeout(function () { rewardCount++; r(true); }, 900); }); // web preview only
      // show only for THIS tap - a cancelled/navigated-away request never displays the ad.
      var req = { cancelled: false };
      lastRewardRequest = req;
      return preloadRewarded().then(function (ok) {
        if (!ok) return false;
        if (!canRequestAds()) return false;
        if (req.cancelled || lastRewardRequest !== req) return 'cancelled';
        rewardReady = false;
        return a.showRewardVideoAd().then(function (r) { rewardCount++; return !!r; });
      }).catch(function () { return false; }).then(function (v) {
        if (v !== 'cancelled') preloadRewarded(); // keep one ready for the next opt-in tap
        return v;
      });
    },
    rewardedLeft: function () { return Math.max(0, 2 - rewardCount); },
    preloadRewarded: function () { return preloadRewarded(); },
    cancelRewarded: function () { if (lastRewardRequest) lastRewardRequest.cancelled = true; }
  };
  // Consent is requested as the app opens, so the first ad request can never beat the UMP flow.
  if (plug()) { try { consent(); } catch (e) {} }
  // Native ad starts only when the game screen is entered - never on the splash/home screen.
})();
