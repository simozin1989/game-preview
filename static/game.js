/* game.js - the page around one game: bottom bar, info sheet, and no "test ad" words inside the game. */
{
  const $ = (q) => document.querySelector(q), f = $('#play'), bar = $('#bar');
  const link = (id, from) => `https://play.google.com/store/apps/details?id=${id}&referrer=utm_source%3Dweb_arcade%26utm_medium%3D${from}%26utm_campaign%3D${G.slug}`;
  const app = G.live ? G : G.others[Math.floor(Math.random() * G.others.length)];
  if (window.WEB_ADS && WEB_ADS.provider) { bar.textContent = ''; WEB_ADS.provider(bar); }
  else { $('#bi').src = `../${app.slug}/icon.jpg`; $('#bt').textContent = app.name; $('#bs').textContent = G.live ? 'Full game, free on Android' : 'Free on Google Play'; $('#bg').href = link(app.id, 'bar'); }
  document.querySelectorAll('[data-play]').forEach((a) => (a.href = link(a.dataset.play, 'panel')));
  $('#info').onclick = () => document.body.classList.toggle('open');
  $('#shut').onclick = () => document.body.classList.remove('open');
  addEventListener('keydown', (e) => e.key === 'Escape' && document.body.classList.remove('open'));
  /* the games carry previews of the app's ads; on the web they show our own message instead */
  const words = [[/native ad \(test\)|test banner ad|ad banner \(test\)|test rewarded ad|test ad space|rewarded test ad|interstitial test ad|test ad|ad banner/gi, 'Simozin Games'], [/admob (test )?(banner|ad)[^<\n]*|\(browser preview[^)]*\)|(interstitial|rewarded video) ?\(preview\)|sponsored app goes here|your (interstitial|rewarded) ad goes here\.?/gi, 'Free on Google Play']];
  const fix = (n) => { if (n.nodeType === 3) { if (/SCRIPT|STYLE/.test(n.parentNode?.nodeName)) return; let t = n.data; for (const [r, w] of words) t = t.replace(r, w); if (t !== n.data) n.data = t; } else if (n.childNodes) n.childNodes.forEach(fix); };
  const ready = () => { const d = f.contentDocument; if (!d || !d.body || d.__ok) return; d.__ok = 1; const st = d.createElement('style'); st.textContent = 'div.native{visibility:hidden!important}'; d.head.append(st); fix(d.body); new MutationObserver((m) => m.forEach((x) => x.type === 'characterData' ? fix(x.target) : x.addedNodes.forEach(fix))).observe(d.body, { childList: true, subtree: true, characterData: true }); f.focus(); };
  f.addEventListener('load', ready); ready();
}
