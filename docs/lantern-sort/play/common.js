'use strict';
const LIVES_MAX = 5, LIFE_MIN = 20;
/* ---------------- save ---------------- */
const Save = {
  d: { level: 0, coins: 200, lives: LIVES_MAX, lifeT: 0, stars: {}, sound: true, music: true, vibe: true, boost: { hint: 3, undo: 5, rope: 2, shuffle: 2 }, daily: '', dayIdx: 0, ach: {}, st: { groups: 0, wins: 0, perfect: 0, mystery: 0, boosts: 0, chests: 0 } },
  load() { try { const s = JSON.parse(localStorage.getItem('lantern')); if (s) this.d = Object.assign(this.d, s, { boost: Object.assign(this.d.boost, s.boost || {}) }); } catch (e) {} this.regen(); },
  save() { try { localStorage.setItem('lantern', JSON.stringify(this.d)); } catch (e) {} },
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
    // soft festival lullaby: warm pad + plucked pentatonic melody + gentle bass, through a small reverb
    const out = a.createGain(); out.gain.value = 0; out.connect(this.master); this.musicGain = out;
    out.gain.linearRampToValueAtTime(0.32, a.currentTime + 4);
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(out);
    const rev = a.createConvolver(), len = Math.floor(a.sampleRate * 1.2), ir = a.createBuffer(1, len, a.sampleRate);
    { const d = ir.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    rev.buffer = ir; const wet = a.createGain(); wet.gain.value = 0.45; rev.connect(wet).connect(lp);
    const bus = a.createGain(); bus.gain.value = 0.6; bus.connect(lp); bus.connect(rev);
    const f = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const chords = [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]]; // C  Am  F  G
    const scale = [60, 62, 64, 67, 69, 72, 74, 76, 79];
    const phrases = [[4, -1, 3, 2, -1, 3, 4, -1], [5, 4, 3, -1, 2, -1, 3, -1], [2, 3, 4, -1, 5, -1, 4, 3], [3, -1, 2, 1, -1, 0, -1, -1],
      [4, 5, 6, -1, 5, 4, -1, 3], [2, -1, 3, 4, -1, 3, 2, -1], [1, 2, 3, -1, 4, -1, 2, -1], [1, -1, 0, -1, -1, -1, -1, -1]];
    const beat = 60 / 72; let bar = 0, next = a.currentTime + 0.3;
    const pad = (t, notes) => notes.forEach((m, i) => { [0].forEach(det => { const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = f(m + 12); o.detune.value = det;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + 1.4); g.gain.linearRampToValueAtTime(0.05, t + beat * 3); g.gain.linearRampToValueAtTime(0.0001, t + beat * 4 + 0.8);
      o.connect(g).connect(bus); o.start(t); o.stop(t + beat * 4 + 1); }); });
    const pluck = (t, m, v = 0.11) => { const o = a.createOscillator(), g = a.createGain(), fl = a.createBiquadFilter(); o.type = 'triangle';
      o.frequency.value = f(m); fl.type = 'lowpass'; fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(700, t + 0.6);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
      o.connect(fl); fl.connect(g).connect(bus); o.start(t); o.stop(t + 1.4); };
    const bass = (t, m) => { const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = f(m - 12); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + beat * 1.8); o.connect(g).connect(bus); o.start(t); o.stop(t + beat * 2); };
    const schedule = () => { if (!this.musicOn) return;
      while (next < a.currentTime + 2.5) { const ch = chords[bar % 4], ph = phrases[bar % 8]; pad(next, ch); bass(next, ch[0]); bass(next + beat * 2, ch[0] + 7);
        ph.forEach((n, k) => { if (n >= 0) pluck(next + k * beat / 2, scale[n], k % 2 ? 0.07 : 0.1); });
        if (bar % 8 === 7) pluck(next + beat * 3.5, 84, 0.04);
        next += beat * 4; bar++; }
      this.musicTimer = setTimeout(schedule, 700); };
    schedule();
  },
  stopMusic() { this.musicOn = false; clearTimeout(this.musicTimer); if (this.musicGain) { try { this.musicGain.gain.value = 0; this.musicGain.disconnect(); } catch (e) {} this.musicGain = null; } }
};


/* ---------------- Ads: AdMob (test units) with an in-browser preview ---------------- */
const AD_IDS = { banner: 'ca-app-pub-0000000000000000/0000000000', inter: 'ca-app-pub-0000000000000000/0000000000', reward: 'ca-app-pub-0000000000000000/0000000000' };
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
