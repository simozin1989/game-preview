'use strict';
const LIVES_MAX = 5, LIFE_MIN = 20;
/* ---------------- save ---------------- */
const Save = {
  d: { level: 0, coins: 200, lives: LIVES_MAX, lifeT: 0, stars: {}, sound: true, music: true, vibe: true, boost: { hint: 3, zap: 2 }, daily: '', dayIdx: 0, ach: {}, st: { groups: 0, wins: 0, perfect: 0, mystery: 0, boosts: 0, chests: 0, penguins: 0, sleighs: 0 } },
  load() { try { const s = JSON.parse(localStorage.getItem('neonunplug')); if (s) this.d = Object.assign(this.d, s, { boost: Object.assign(this.d.boost, s.boost || {}) }); } catch (e) {} this.regen(); },
  save() { try { localStorage.setItem('neonunplug', JSON.stringify(this.d)); } catch (e) {} },
  regen() { const d = this.d, now = Date.now(); if (d.lives >= LIVES_MAX) { d.lifeT = 0; return; } if (!d.lifeT) d.lifeT = now;
    const n = Math.floor((now - d.lifeT) / (LIFE_MIN * 60000)); if (n > 0) { d.lives = Math.min(LIVES_MAX, d.lives + n); d.lifeT = d.lives >= LIVES_MAX ? 0 : d.lifeT + n * LIFE_MIN * 60000; } },
  nextLife() { if (this.d.lives >= LIVES_MAX) return 'Full'; const ms = LIFE_MIN * 60000 - (Date.now() - this.d.lifeT); const m = Math.max(0, Math.floor(ms / 60000)), s = Math.max(0, Math.floor(ms / 1000) % 60); return m + ':' + String(s).padStart(2, '0'); }
};
Save.load();
const today = () => { const t = new Date(); return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); };
const buzz = (ms) => { if (Save.d.vibe && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} };

/* ---------------- audio: generated sfx + ambient music ---------------- */
const Snd = {
  ctx: null, master: null, musicGain: null, musicOn: false,
  ac() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }); this.master = this.ctx.createGain(); this.master.gain.value = 0.9; const cp = this.ctx.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 4; this.master.connect(cp).connect(this.ctx.destination); } catch (e) {} }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; },
  tone(f1, f2, dur, type = 'sine', vol = 0.1, delay = 0) {
    if (!Save.d.sound) return; const a = this.ac(); if (!a) return; const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol, freq, q = 1) {
    if (!Save.d.sound) return; const a = this.ac(); if (!a) return; this.nb = this.nb || {}; const key = Math.round(dur * 20); let b = this.nb[key];
    if (!b) { b = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; this.nb[key] = b; }
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
    s.buffer = b; s.connect(f).connect(g).connect(this.master); s.start();
  },
  combo: 0,
  pop() { const p = 520 + Math.min(this.combo, 24) * 22; this.tone(p * 1.6, p * 0.6, 0.08, 'sine', 0.07); this.noise(0.05, 0.05, 2600 + Math.random() * 1800, 2); },
  shot() { this.tone(900, 1500, 0.04, 'triangle', 0.018); },
  bubble() { const f = 300 + Math.random() * 500; this.tone(f, f * 2.6, 0.12, 'sine', 0.05); },
  launch() { this.tone(260, 620, 0.16, 'triangle', 0.08); this.noise(0.12, 0.03, 1200); },
  land() { this.tone(700, 520, 0.1, 'sine', 0.07); this.tone(1400, 1200, 0.08, 'sine', 0.03, 0.03); },
  tap() { this.tone(660, 480, 0.06, 'sine', 0.08); },
  nope() { this.tone(220, 160, 0.14, 'square', 0.04); },
  coin() { this.tone(1320, 1320, 0.08, 'square', 0.03); this.tone(1760, 1760, 0.15, 'square', 0.03, 0.07); },
  boom() { this.noise(0.6, 0.22, 300, 0.7); this.tone(140, 40, 0.5, 'sine', 0.2); },
  star(i) { const f = [784, 988, 1175][i]; this.tone(f, f, 0.3, 'triangle', 0.08); this.tone(f * 2, f * 2, 0.2, 'sine', 0.03, 0.05); },
  win() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, f, 0.32, 'triangle', 0.07, i * 0.08)); },
  lose() { [440, 392, 330, 262].forEach((f, i) => this.tone(f, f * 0.97, 0.4, 'triangle', 0.07, i * 0.17)); },
  startMusic() {
    if (this.musicOn || !Save.d.music) return; const a = this.ac(); if (!a) return; this.musicOn = true;
    // NEON UNPLUG music: calm "night drive" synthwave. Warm filtered pad, echoing arpeggio, soft sub bass, whisper hats.
    // 3 moods rotate every 16 bars so the music keeps changing while you play.
    const out = a.createGain(); out.gain.value = 0; out.connect(this.master); this.musicGain = out;
    out.gain.linearRampToValueAtTime(0.11, a.currentTime + 6); // soft and low: background only
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300; lp.connect(out);
    const rev = a.createConvolver(), len = Math.floor(a.sampleRate * 2.2), ir = a.createBuffer(1, len, a.sampleRate);
    { const d = ir.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    rev.buffer = ir; const wet = a.createGain(); wet.gain.value = 0.55; rev.connect(wet).connect(lp);
    const bus = a.createGain(); bus.gain.value = 0.55; bus.connect(lp); bus.connect(rev);
    const dl = a.createDelay(1), fb = a.createGain(), dlo = a.createGain(); fb.gain.value = 0.3; dlo.gain.value = 0.25; dl.connect(fb).connect(dl); dl.connect(dlo).connect(bus);
    const f = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const MOODS = [
      { bpm: 58, ch: [[50, 57, 60, 64, 65], [46, 53, 57, 60, 62], [41, 48, 52, 57, 60], [48, 55, 59, 62, 64]], arp: [0, 2, 3, 4, 3, 2, 1, 2] }, // Dm9 Bbmaj9 Fmaj7 Cmaj9
      { bpm: 54, ch: [[45, 52, 55, 60, 64], [41, 48, 52, 57, 60], [43, 50, 53, 59, 62], [40, 47, 52, 55, 59]], arp: [0, 1, 2, 3, 4, 3, 2, 3] }, // Am7 Fmaj7 G Em7
      { bpm: 60, ch: [[49, 56, 59, 64, 68], [45, 52, 56, 61, 64], [47, 54, 57, 62, 66], [42, 49, 52, 57, 61]], arp: [1, 3, 4, 2, 3, 4, 2, 0] }, // C#m9 Amaj9 Bsus F#m9
    ];
    const pad = (t, notes, dur) => { const g = a.createGain(), fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 2; fl.frequency.setValueAtTime(380, t); fl.frequency.linearRampToValueAtTime(800, t + dur * 0.5); fl.frequency.linearRampToValueAtTime(400, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045, t + 1.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.2); fl.connect(g).connect(bus);
      notes.slice(1, 4).forEach((m) => [-7, 7].forEach(det => { const o = a.createOscillator(); o.type = 'triangle'; o.frequency.value = f(m); o.detune.value = det; o.connect(fl); o.start(t); o.stop(t + dur + 1.3); })); };
    const arp = (t, m, v) => { const o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.value = f(m + 12);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); o.connect(g); g.connect(bus); g.connect(dl); o.start(t); o.stop(t + 0.5); };
    const bass = (t, m, d) => { const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = f(m - 12); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.1, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(bus); o.start(t); o.stop(t + d + 0.05); };
    const hat = (t, v) => { if (!this.nb2) { const b = a.createBuffer(1, a.sampleRate * 0.05, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 4; this.nb2 = b; }
      const s = a.createBufferSource(), hp = a.createBiquadFilter(), g = a.createGain(); hp.type = 'highpass'; hp.frequency.value = 7000; g.gain.value = v; s.buffer = this.nb2; s.connect(hp).connect(g).connect(bus); s.start(t); };
    let bar = 0, mood = Math.floor(Math.random() * MOODS.length), next = a.currentTime + 0.3;
    const schedule = () => { if (!this.musicOn) return;
      while (next < a.currentTime + 2.5) { if (bar && bar % 16 === 0) mood = (mood + 1) % MOODS.length; const M = MOODS[mood], beat = 60 / M.bpm, ch = M.ch[bar % 4];
        dl.delayTime.setValueAtTime(beat * 0.75, next); pad(next, ch, beat * 4);
        bass(next, ch[0], beat * 1.8); bass(next + beat * 2.5, ch[0], beat * 1.3);
        if (bar % 16 >= 2) M.arp.forEach((n, k) => { if (k % 2 === 0) arp(next + k * beat / 2, ch[n], k % 4 === 0 ? 0.03 : 0.02); });
        
        next += beat * 4; bar++; }
      this.musicTimer = setTimeout(schedule, 700); };
    schedule();
  },
  stopMusic() { this.musicOn = false; clearTimeout(this.musicTimer); if (this.musicGain) { try { this.musicGain.gain.value = 0; this.musicGain.disconnect(); } catch (e) {} this.musicGain = null; } }
};


/* ---------------- Ads: AdMob (test units) with an in-browser preview ---------------- */
const AD_IDS = { banner: 'ca-app-pub-3940256099942544/9214589741', inter: 'ca-app-pub-3940256099942544/1033173712', reward: 'ca-app-pub-3940256099942544/5224354917' };
const Ads = {
  native: null, wins: 0, lastInter: 0, bannerOn: false,
  async init() {
    const P = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob;
    if (!P) return; this.native = P;
    try { await P.initialize({ initializeForTesting: true }); this.prepInter(); this.prepReward(); } catch (e) { this.native = null; }
  },
  prepInter() { if (this.native) this.native.prepareInterstitial({ adId: AD_IDS.inter, isTesting: true }).catch(() => {}); },
  prepReward() { if (this.native) this.native.prepareRewardVideoAd({ adId: AD_IDS.reward, isTesting: true }).catch(() => {}); },
  room(px) { const g = document.getElementById('game'); if (!g) return; g.style.height = px ? 'calc(100% - ' + px + 'px)' : '100%'; document.documentElement.style.setProperty('--ad', (px || 0) + 'px'); [40, 300].forEach(t => setTimeout(() => { window.dispatchEvent(new Event('resize')); if (window.game && game.scale) game.scale.refresh(); }, t)); },
  showBanner() {
    if (this.bannerOn) return; this.bannerOn = true;
    if (this.native && !this.sizeHook) { this.sizeHook = true; this.native.addListener('bannerAdSizeChanged', (i) => this.room(this.bannerOn ? (i && i.height) || 0 : 0)); }
    if (this.native) { this.native.showBanner({ adId: AD_IDS.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: true }).catch(() => {}); return; }
    let b = document.getElementById('mockBanner'); if (!b) { b = document.createElement('div'); b.id = 'mockBanner';
      b.style.cssText = 'position:fixed;left:50%;bottom:0;transform:translateX(-50%);width:min(100%,468px);height:56px;background:#fff;border-top:1px solid #ccc;display:flex;align-items:center;gap:10px;padding:0 10px;box-sizing:border-box;font:600 14px Arial;color:#222;z-index:9';
      b.innerHTML = '<span style="background:#f5b400;color:#fff;font-size:11px;padding:2px 5px;border-radius:3px">Test Ad</span><span style="flex:1">AdMob banner (test) — 320×50 adaptive</span><span style="background:#1a73e8;color:#fff;padding:6px 12px;border-radius:4px">Open</span>';
      document.body.appendChild(b); } b.style.display = 'flex'; this.room(56);
  },
  hideBanner() { if (!this.bannerOn) return; this.bannerOn = false; if (this.native) { this.native.removeBanner().catch(() => {}); this.room(0); return; } const b = document.getElementById('mockBanner'); if (b) b.style.display = 'none'; this.room(0); },
  mockFull(title, secs, closable) {
    return new Promise(res => { const o = document.createElement('div');
      o.style.cssText = 'position:fixed;inset:0;background:#202124;color:#fff;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;font:600 18px Arial;gap:14px';
      o.innerHTML = '<div style="position:absolute;top:14px;left:14px;background:#f5b400;padding:3px 8px;border-radius:3px;font-size:13px">Test Ad</div><div style="font-size:26px">' + title + '</div><div style="opacity:.7">This is an AdMob test ad preview</div><div id="mc" style="position:absolute;top:12px;right:16px;font-size:16px"></div>';
      document.body.appendChild(o); let t = secs; const c = o.querySelector('#mc');
      const tick = () => { if (t > 0) { c.textContent = (closable ? 'Close in ' : 'Reward in ') + t; t--; setTimeout(tick, 1000); return; }
        c.innerHTML = '<span style="background:#fff;color:#202124;border-radius:50%;padding:4px 10px;cursor:pointer">✕</span>'; c.onclick = () => { o.remove(); res(true); }; };
      tick(); });
  },
  async interstitial() {
    const now = Date.now(); if (now - this.lastInter < 45000) return; this.lastInter = now;
    if (this.native) { try { await this.native.showInterstitial(); } catch (e) {} this.prepInter(); return; }
    await this.mockFull('Interstitial Ad', 3, true);
  },
  async rewarded() { // resolves true when the reward is earned
    if (this.native) { return new Promise(async res => { let got = false; const h1 = await this.native.addListener('onRewardedVideoAdReward', () => { got = true; });
      const h2 = await this.native.addListener('onRewardedVideoAdDismissed', () => { h1.remove(); h2.remove(); this.prepReward(); res(got); });
      try { await this.native.showRewardVideoAd(); } catch (e) { h1.remove(); h2.remove(); this.prepReward(); res(false); } }); }
    return this.mockFull('Rewarded Ad', 5, false);
  }
};
Ads.init();

/* ---------------- engagement: 1 daily local notification at the time the player usually opens the game + Google Play in-app rating ----------------
   Native plugins (Capacitor build): @capacitor/local-notifications, @capacitor-community/in-app-review. In the browser both are silent no-ops. */
const Engage = {
  P(n) { return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins[n]; },
  MSG: [['⚡ Your daily gift is ready!', 'Tap to claim free coins and boosters.'], ['🧩 A new neon cube is waiting', 'Can you unplug every arrow today?'], ['🔥 Keep your streak alive', 'One quick puzzle, just 2 minutes.'],
    ['💡 Free hint inside', 'Your brain workout for today is ready.'], ['🌈 New glow world unlocked', 'Come see the next level!'], ['🏆 You are close to a new award', 'Play one level to claim it.'], ['✨ Relax with a calm puzzle', 'Unplug, breathe, repeat.']],
  async schedule() { const LN = this.P('LocalNotifications'); if (!LN || !Save.d.notifOk || Save.d.notif === false) return;
    try { const now = new Date(); await LN.cancel({ notifications: [{ id: 1001 }] }).catch(() => {});
      const list = []; for (let d = 1; d <= 7; d++) { const t = new Date(now); t.setDate(now.getDate() + d); t.setSeconds(0, 0); const m = this.MSG[(now.getDate() + d) % this.MSG.length];
        list.push({ id: 1000 + d, title: m[0], body: m[1], schedule: { at: t }, autoCancel: true }); }
      await LN.cancel({ notifications: list.map(n => ({ id: n.id })) }).catch(() => {}); await LN.schedule({ notifications: list }); } catch (e) {} },
  // ask permission only after the first win (much higher accept rate), then re-plan on every open: same clock time as this visit
  async afterWin(level) { const LN = this.P('LocalNotifications');
    if (LN && !Save.d.notifAsked && Save.d.notif !== false) { Save.d.notifAsked = 1; Save.save(); try { const r = await LN.requestPermissions(); Save.d.notifOk = r.display === 'granted' ? 1 : 0; Save.d.notif = !!Save.d.notifOk; Save.save(); } catch (e) {} }
    this.schedule();
    if (!Save.d.rated && (level === 5 || level === 15 || level === 40) ) setTimeout(() => window.openRate && window.openRate(), 900); },
  async review() { const R = this.P('InAppReview'); Save.d.rated = 1; Save.save(); if (R) { try { await R.requestReview(); return; } catch (e) {} }
    window.open('https://play.google.com/store/apps/details?id=' + (window.APP_ID || ''), '_system'); },
  ids() { return [1, 2, 3, 4, 5, 6, 7].map(d => ({ id: 1000 + d })); },
  // Settings switch: ON asks Android permission (if not granted yet) and plans the reminders; OFF cancels them all
  async setEnabled(on) { const LN = this.P('LocalNotifications'); Save.d.notif = on; Save.save(); if (!LN) return;
    if (!on) { try { await LN.cancel({ notifications: this.ids() }); } catch (e) {} return; }
    try { const r = await LN.requestPermissions(); Save.d.notifOk = r.display === 'granted' ? 1 : 0; Save.save(); if (!Save.d.notifOk) { Save.d.notif = false; Save.save(); window.toast && window.toast('Allow notifications in Android settings'); } } catch (e) {}
    this.schedule(); },
  onOpen() { if (Save.d.notif === undefined) Save.d.notif = true; this.schedule(); },
};
