/* Lantern Sort: Sky Festival — Three.js rope-sorting puzzle. */
import * as THREE from 'three';
import { EffectComposer } from './lib/pp/EffectComposer.js';
import { RenderPass } from './lib/pp/RenderPass.js';
import { UnrealBloomPass } from './lib/pp/UnrealBloomPass.js';
import { OutputPass } from './lib/pp/OutputPass.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const COLS = [0xff3b30, 0xff8c1a, 0xffd21f, 0x34d058, 0x2f8cff, 0xa45cff, 0xff5cb4];
const GOLD = 0xffc83a;

/* ---------------- festivals: one per 10 levels ---------------- */
const FEST = [
  { name: 'Lantern Town', sky: ['#0b0f3a', '#2a1f5e', '#f08a5a'], fx: 'embers', shape: 'round', town: 'pagoda', glow: '#ffb060' },
  { name: 'Lotus Lake', sky: ['#06223a', '#14506e', '#f2b27a'], fx: 'fireflies', shape: 'lotus', town: 'hills', water: true, glow: '#ffd2a0' },
  { name: 'Snow Village', sky: ['#0d1a3a', '#2c4a7a', '#b8d0f0'], fx: 'snow', shape: 'tall', town: 'cabins', glow: '#ffe2b0' },
  { name: 'Marrakech Souk', sky: ['#1a0d2e', '#5a1f3a', '#ff9a4a'], fx: 'embers', shape: 'star', town: 'medina', metal: true, glow: '#ffc070' },
  { name: 'Cherry Blossom', sky: ['#1e1040', '#5a2a6e', '#ffb0c8'], fx: 'petals', shape: 'round', town: 'temple', glow: '#ffc0d8' },
  { name: 'Harbor Lights', sky: ['#04102a', '#0e3460', '#ff8a6a'], fx: 'fireflies', shape: 'diamond', town: 'harbor', water: true, glow: '#ffd090' },
  { name: 'Aurora Peaks', sky: ['#020a1a', '#0a2a3a', '#2a6a5a'], fx: 'snow', shape: 'tall', town: 'peaks', aurora: true, glow: '#b0ffe0' }
];
const fest = (i) => FEST[Math.floor(i / 10) % FEST.length];

/* ---------------- levels: generator + solver (every level is solvable) ---------------- */
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function lvlParams(i) {
  const hard = i % 10 === 9;
  const K = Math.min(6, 2 + Math.floor(i / 3)), G = i < 3 ? 3 : 4, C = Math.min(9, G + 2 + Math.floor(i / 10)), empty = i < 20 && !hard ? 2 : 1;
  const maxFill = 7 - empty, mm = Math.max(1, Math.min(i < 8 ? 1 : i < 20 ? 2 : 3, Math.floor(maxFill * (C - 1) / (K * G))));
  const total = K * mm * G, filled = Math.min(maxFill, Math.max(Math.min(K, maxFill), Math.ceil(total / (C - 1))));
  return { K, G, m: mm, C, R: filled + empty, fill: filled, hard, mystery: i >= 7 ? Math.min(0.38, 0.12 + i * 0.006 + (hard ? 0.08 : 0)) : 0,
    lock: i >= 11 && (i % 3 === 2 || hard) ? Math.min(3, 1 + Math.floor(i / 25)) : 0, gold: i >= 15 && i % 2 === 1 };
}
const runLen = (r) => { if (!r.length) return 0; const c = r[r.length - 1]; let n = 0; for (let k = r.length - 1; k >= 0 && r[k] === c; k--) n++; return n; };
function legalMoves(st, P) {
  const out = [], R = st.r.length, lk = (i) => st.lockR === i && st.got < st.need;
  for (let a = 0; a < R; a++) { const A = st.r[a]; if (!A.length || lk(a)) continue; const c = A[A.length - 1], n = runLen(A);
    for (let b = 0; b < R; b++) { if (a === b || lk(b)) continue; const B = st.r[b];
      if (B.length && B[B.length - 1] !== c) continue; if (!B.length && n === A.length) continue; if (P.C - B.length < n) continue; out.push([a, b, n]); } }
  return out;
}
function applyMove(st, mv, P) {
  const r = st.r.map(x => x.slice()), [a, b, n] = mv; r[b].push(...r[a].splice(r[a].length - n, n));
  let got = st.got, col = 0; while (runLen(r[b]) >= P.G) { r[b].splice(r[b].length - P.G, P.G); got++; col++; }
  return { r, got, need: st.need, lockR: st.lockR, col };
}
function solve(st, P, limit = 30000) {
  const seen = new Set(), path = []; let nodes = 0;
  const dfs = (s) => { if (s.r.every(x => !x.length)) return true; if (++nodes > limit) return false;
    const k = s.r.map(x => x.join('')).join('|') + (s.got >= s.need ? '#' : ''); if (seen.has(k)) return false; seen.add(k);
    const ms = legalMoves(s, P).map(m => ({ m, ns: applyMove(s, m, P) })).sort((x, y) => y.ns.col - x.ns.col || runLen(y.ns.r[y.m[1]]) - runLen(x.ns.r[x.m[1]]));
    for (const { m, ns } of ms) { path.push(m); if (dfs(ns)) return true; path.pop(); } return false; };
  return dfs(st) ? path.slice() : null;
}
function makeLevel(i) {
  const P = lvlParams(i), rand = rng(7919 * (i + 3));
  for (let tries = 0; tries < 400; tries++) {
    const bag = []; for (let k = 0; k < P.K; k++) for (let j = 0; j < P.m * P.G; j++) bag.push(k);
    for (let j = bag.length - 1; j > 0; j--) { const t = Math.floor(rand() * (j + 1)); [bag[j], bag[t]] = [bag[t], bag[j]]; }
    const r = Array.from({ length: P.R }, () => []); let ri = 0;
    for (const c of bag) { let g = 0; while (r[ri % P.fill].length >= P.C - 1 && g++ < 50) ri++; r[ri % P.fill].push(c); ri++; }
    if (r.some(x => runLen(x) >= P.G)) continue;
    const st = { r, got: 0, need: P.lock, lockR: P.lock ? P.fill - 1 : -1 };
    const sol = solve(st, P); if (!sol) continue;
    if (i > 2 && sol.length < Math.min(5 + i, 14) && tries < 300) continue;
    return { P, st, myst: r.map(x => x.map((_, k) => k < x.length - 1 && rand() < P.mystery)) };
  }
  return makeLevel(0);
}

/* ---------------- tiny tween engine ---------------- */
const tweens = [];
const ease = { out: t => 1 - (1 - t) ** 3, inout: t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, back: t => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  bounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; }, lin: t => t };
function tween(dur, fn, { delay = 0, e = 'out', done } = {}) { const tw = { t0: performance.now() + delay, dur, fn, e: ease[e], done }; tweens.push(tw); return tw; }
function runTweens(now) { for (let k = tweens.length - 1; k >= 0; k--) { const tw = tweens[k]; if (now < tw.t0) continue; const p = Math.min(1, (now - tw.t0) / tw.dur); tw.fn(tw.e(p), p); if (p >= 1) { tweens.splice(k, 1); tw.done && tw.done(); } } }
const wait = (ms) => new Promise(r => setTimeout(r, ms));

/* ---------------- renderer / scene ---------------- */
const host = $('#game');
const LOWEND = (navigator.hardwareConcurrency || 4) <= 4 || /Android [4-8]\./.test(navigator.userAgent);
let QUALITY = LOWEND ? 1 : 2; // 2 = bloom + full sharpness, 1 = no bloom + full sharpness, 0 = no bloom + slightly lower resolution
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
const dpr = () => Math.min(window.devicePixelRatio || 1, QUALITY === 0 ? 1.75 : 2.5);
renderer.setPixelRatio(dpr()); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
renderer.outputColorSpace = THREE.SRGBColorSpace; host.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200); camera.position.set(0, 0, 30);
scene.add(new THREE.HemisphereLight(0xbfc8ff, 0x3a2050, 0.9));
const moonLight = new THREE.DirectionalLight(0xfff0d8, 1.4); moonLight.position.set(6, 10, 12); scene.add(moonLight);
const warm = new THREE.PointLight(0xffa860, 60, 40, 1.6); warm.position.set(0, -2, 8); scene.add(warm);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(512, 512, { samples: 4, type: THREE.HalfFloatType })); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.45, 0.82); composer.addPass(bloom); composer.addPass(new OutputPass());
let VW = 1, VH = 1; // visible world size at z=0
function resize() {
  const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight; renderer.setPixelRatio(dpr()); renderer.setSize(w, h); composer.setPixelRatio(dpr()); composer.setSize(w, h);
  bloom.resolution.set(w / 3, h / 3); camera.aspect = w / h;
  // keep the board (about 10.5 x 17 units) in view on any screen
  const needW = 10.8, needH = 21; const fovV = THREE.MathUtils.degToRad(camera.fov);
  const dist = Math.max(needH / 2 / Math.tan(fovV / 2), needW / 2 / (Math.tan(fovV / 2) * camera.aspect)); camera.position.z = dist; camera.updateProjectionMatrix();
  VH = 2 * Math.tan(fovV / 2) * dist; VW = VH * camera.aspect;
}
addEventListener('resize', resize);

/* backdrop: sky gradient + stars + moon + town silhouettes, rebuilt per festival */
const back = new THREE.Group(); scene.add(back);
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; }
function buildBackdrop(F) {
  back.clear();
  const sky = canvasTex(1024, 2048, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, F.sky[0]); gr.addColorStop(0.55, F.sky[1]); gr.addColorStop(1, F.sky[2]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.8 + 0.1})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h * 0.62, Math.random() * 2.6 + 0.6, 0, 7); g.fill(); }
    if (F.aurora) for (let k = 0; k < 3; k++) { const ag = g.createLinearGradient(0, 120 + k * 60, 0, 420 + k * 60); ag.addColorStop(0, 'rgba(80,255,170,0)'); ag.addColorStop(0.5, `rgba(${80 + k * 40},255,${170 + k * 20},.35)`); ag.addColorStop(1, 'rgba(80,255,170,0)');
      g.fillStyle = ag; g.beginPath(); g.moveTo(0, 200 + k * 50); for (let x = 0; x <= w; x += 16) g.lineTo(x, 200 + k * 50 + Math.sin(x * 0.02 + k) * 60); g.lineTo(w, 520); g.lineTo(0, 520); g.fill(); } });
  const skyM = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: sky, depthWrite: false })); skyM.position.z = -60; skyM.scale.set(80, 120, 1); back.add(skyM);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), new THREE.MeshBasicMaterial({ color: 0xfff4d6 })); moon.position.set(8, 17, -40); back.add(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe9b8, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.set(16, 16, 1); halo.position.copy(moon.position); back.add(halo);
  const town = (far) => canvasTex(2048, 1024, (g, w, h) => { g.scale(2, 2); w = 1024; h = 512; g.fillStyle = far ? 'rgba(40,24,70,.9)' : '#160b24';
    g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, (far ? 250 : 330) + Math.sin(x * (far ? 0.006 : 0.011) + (far ? 1 : 3)) * (far ? 60 : 30)); g.lineTo(w, h); g.fill();
    if (far) return; const rnd = rng(F.name.length * 31);
    for (let x = 20; x < w - 40;) { const bw = 60 + rnd() * 80, bh = 90 + rnd() * 130, y = 380 - bh; g.fillStyle = '#160b24'; g.fillRect(x, y, bw, h - y);
      if (F.town === 'medina') { g.beginPath(); g.arc(x + bw / 2, y, bw / 2.4, Math.PI, 0); g.fill(); } else if (F.town === 'cabins') { g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x + bw / 2, y - 40); g.lineTo(x + bw + 10, y); g.fill(); g.fillStyle = '#e8f0ff'; g.fillRect(x - 10, y - 4, bw + 20, 6); }
      else { g.beginPath(); g.moveTo(x - 16, y); g.quadraticCurveTo(x + bw / 2, y - 10, x + bw / 2, y - 36); g.quadraticCurveTo(x + bw / 2, y - 10, x + bw + 16, y); g.fill(); }
      for (let wy = y + 18; wy < 470; wy += 34) for (let wx = x + 10; wx < x + bw - 14; wx += 24) if (rnd() < 0.6) { g.fillStyle = `rgba(255,${170 + rnd() * 70 | 0},90,${0.55 + rnd() * 0.45})`; g.fillRect(wx, wy, 10, 14); }
      g.fillStyle = '#160b24'; x += bw + 6 + rnd() * 20; } });
  [[-34, 0.75, true], [-24, 0.9, false]].forEach(([z, s, far]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: town(far), transparent: true, depthWrite: false }));
    m.position.set(0, -16 + (far ? 2 : 0), z); m.scale.set(70 * s, 35 * s, 1); m.userData.par = far ? 0.25 : 0.5; back.add(m); });
  if (F.water) { const wm = new THREE.Mesh(new THREE.PlaneGeometry(80, 18), new THREE.MeshStandardMaterial({ color: 0x0a2040, roughness: 0.15, metalness: 0.6, transparent: true, opacity: 0.85 })); wm.rotation.x = -Math.PI / 2.3; wm.position.set(0, -15, -14); back.add(wm); }
  // strings of festival bulbs hanging across the sky
  const bulbs = []; for (let k = 0; k < 3; k++) { const z = -7 - k * 5, y0 = 11.5 - k * 0.8, span = 16 + k * 8, n = 22 + k * 6;
    for (let j = 0; j <= n; j++) { const u = j / n, x = -span / 2 + u * span, y = y0 - Math.sin(u * Math.PI) * (2.2 + k * 0.6); bulbs.push([x, y, z]); } }
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 10, 10), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length); const m4 = new THREE.Matrix4(), cl = new THREE.Color();
  const pal = [F.glow, '#ff5a5a', '#ffd24a', '#7ad0ff', '#ff8ad0'];
  bulbs.forEach((b, j) => { m4.makeTranslation(...b); im.setMatrixAt(j, m4); cl.set(pal[j % pal.length]).multiplyScalar(2.2); im.setColorAt(j, cl); }); im.userData.twinkle = true; back.add(im);
  const wire = new THREE.LineBasicMaterial({ color: 0x1a0f2a }); for (let k = 0; k < 3; k++) { const pts = bulbs.filter(b => b[2] === -7 - k * 5).map(b => new THREE.Vector3(b[0], b[1] + 0.12, b[2])); back.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire)); }
  // 3D pagodas / towers framing the scene
  [[-8.6, -14, 1], [8.8, -15, 0.85], [-12, -26, 1.2], [12.5, -24, 1.1]].forEach(([x, z, s]) => back.add(tower(F, x, z, s)));
  scene.fog = new THREE.Fog(new THREE.Color(F.sky[1]), 22, 75);
  buildFx(F); warm.color.set(F.glow);
}
function tower(F, x, z, s) {
  const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x1c1030, roughness: 0.9 }), roofM = new THREE.MeshStandardMaterial({ color: F.metal ? 0x5a2a18 : 0x2a1430, roughness: 0.7 });
  const win = new THREE.MeshBasicMaterial({ color: new THREE.Color(F.glow).multiplyScalar(1.6), toneMapped: false });
  const tiers = F.town === 'medina' ? 2 : 3;
  for (let k = 0; k < tiers; k++) { const w = 3.2 - k * 0.7, h = 2.2, y = -9 + k * 2.6;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), dark); body.position.y = y; g.add(body);
    for (let q = -1; q <= 1; q += 2) { const wm = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.6), win); wm.position.set(q * w * 0.25, y + 0.1, w / 2 + 0.01); g.add(wm); }
    if (F.town === 'medina') { const dome = new THREE.Mesh(new THREE.SphereGeometry(w * 0.55, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), roofM); dome.position.y = y + h / 2; g.add(dome); }
    else { const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.95, 1.2, 4, 1, true), roofM); roof.rotation.y = Math.PI / 4; roof.position.y = y + h / 2 + 0.45; g.add(roof);
      const eave = new THREE.Mesh(new THREE.BoxGeometry(w * 1.45, 0.12, w * 1.45), roofM); eave.position.y = y + h / 2 - 0.05; g.add(eave);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a3a').multiplyScalar(2), toneMapped: false })); lamp.position.set(w * 0.7, y + h / 2 - 0.4, w * 0.7); g.add(lamp); } }
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.4, 6), roofM); spire.position.y = -9 + tiers * 2.6 + 0.4; g.add(spire);
  g.position.set(x, 0, z); g.scale.setScalar(s); return g;
}
const glowTex = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
/* ambient particles: far sky lanterns + per-festival weather */
let fx = [];
function buildFx(F) {
  fx.forEach(p => scene.remove(p.obj)); fx = [];
  const add = (n, col, size, spread, vy, sway, zr) => { const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * spread; pos[i * 3 + 1] = (Math.random() - 0.5) * 40; pos[i * 3 + 2] = zr[0] + Math.random() * (zr[1] - zr[0]); seed[i] = Math.random() * 100; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const m = new THREE.PointsMaterial({ map: glowTex, color: col, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    const obj = new THREE.Points(g, m); scene.add(obj); fx.push({ obj, seed, vy, sway }); };
  add(40, 0xffa050, 1.4, 60, 0.6, 0.3, [-30, -12]); // distant sky lanterns rising
  if (F.fx === 'snow') add(LOWEND ? 70 : 120, 0xffffff, 0.35, 40, -1.4, 0.8, [-6, 6]);
  if (F.fx === 'petals') add(90, 0xffa0c8, 0.5, 40, -1.0, 1.4, [-6, 6]);
  if (F.fx === 'fireflies') add(60, 0xd8ff80, 0.4, 36, 0.2, 1.2, [-4, 6]);
  if (F.fx === 'embers') add(60, 0xffb060, 0.35, 36, 0.8, 0.6, [-4, 6]);
}
function stepFx(dt, t) { for (const p of fx) { const a = p.obj.geometry.attributes.position; for (let i = 0; i < a.count; i++) { let y = a.getY(i) + p.vy * dt; if (y > 22) y = -22; if (y < -22) y = 22; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t * 0.8 + p.seed[i]) * p.sway * dt); } a.needsUpdate = true; } }

/* ---------------- lantern meshes ---------------- */
const ribTex = canvasTex(512, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.22)'; for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 7, h); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4); });
ribTex.wrapS = THREE.RepeatWrapping;
const starTex = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(40,20,0,.75)';
  for (let y = 16; y < h; y += 32) for (let x = (y / 32 % 2) * 16; x < w; x += 32) { g.beginPath(); for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, r = k % 2 ? 4 : 9; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); } });
starTex.wrapS = THREE.RepeatWrapping;
const profiles = {
  round: [[0, -1], [0.55, -0.92], [0.92, -0.5], [1, 0], [0.92, 0.5], [0.55, 0.92], [0, 1]],
  tall: [[0, -1], [0.5, -0.98], [0.72, -0.7], [0.75, 0], [0.72, 0.7], [0.5, 0.98], [0, 1]],
  lotus: [[0, -1], [0.7, -0.9], [1, -0.4], [0.95, 0.15], [0.6, 0.7], [0.35, 1], [0, 1]],
  diamond: [[0, -1], [0.3, -0.75], [0.95, 0], [0.3, 0.75], [0, 1]],
  star: [[0, -1], [0.45, -0.95], [0.8, -0.55], [0.85, 0], [0.8, 0.55], [0.45, 0.95], [0, 1]]
};
const geoCache = {};
function lanternGeo(shape) { if (geoCache[shape]) return geoCache[shape]; const pts = profiles[shape].map(([x, y]) => new THREE.Vector2(x * 0.62, y * 0.62));
  const curve = new THREE.SplineCurve(pts); const g = new THREE.LatheGeometry(curve.getPoints(28), shape === 'diamond' ? 8 : 24); return (geoCache[shape] = g); }
const capGeo = new THREE.CylinderGeometry(0.3, 0.34, 0.14, 20), tasselGeo = new THREE.ConeGeometry(0.09, 0.42, 8);
const metalMat = new THREE.MeshStandardMaterial({ color: 0xd8a040, metalness: 0.85, roughness: 0.3, emissive: 0x2a1600 });
const qTex = canvasTex(256, 256, (g) => { g.fillStyle = '#e8e0f0'; g.font = '700 192px Fredoka, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 128, 140); });
function makeLantern(c, hidden, F, gold) {
  const grp = new THREE.Group(), col = gold ? GOLD : COLS[c];
  const mat = new THREE.MeshStandardMaterial({ color: col, map: F.metal ? starTex : ribTex, emissive: col, emissiveIntensity: hidden ? 0.05 : 0.55, roughness: F.metal ? 0.35 : 0.6, metalness: F.metal || gold ? 0.55 : 0.05 });
  if (hidden) { mat.color.set(0x4a4258); mat.emissive.set(0x2a2438); }
  paper(mat, Math.random() * 50);
  const body = new THREE.Mesh(lanternGeo(F.shape), mat); grp.add(body);
  const top = new THREE.Mesh(capGeo, metalMat); top.position.y = 0.64; grp.add(top); const bot = top.clone(); bot.position.y = -0.64; grp.add(bot);
  const tas = new THREE.Mesh(tasselGeo, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.4 })); tas.position.y = -0.98; tas.rotation.x = Math.PI; grp.add(tas);
  const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: col, transparent: true, opacity: hidden ? 0 : 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); gl.scale.set(2.4, 2.4, 1); gl.position.z = -0.2; grp.add(gl);
  let q = null; if (hidden) { q = new THREE.Sprite(new THREE.SpriteMaterial({ map: qTex, transparent: true, depthTest: false })); q.scale.set(0.8, 0.8, 1); q.position.z = 0.7; grp.add(q); }
  grp.userData = { c, hidden, mat, gl, q, gold, base: 0.42, phase: Math.random() * 6 };
  return grp;
}
function setLit(l, F) { const u = l.userData; if (!u.hidden) return; u.hidden = false; const col = u.gold ? GOLD : COLS[u.c];
  tween(380, (p) => { l.scale.x = Math.abs(Math.cos(p * Math.PI)) * 0.98 + 0.02; if (p > 0.5 && u.q) { l.remove(u.q); u.q = null; u.mat.color.set(col); u.mat.emissive.set(col); u.mat.emissiveIntensity = 0.42; u.gl.material.opacity = 0.35; } }, { e: 'lin', done: () => l.scale.x = 1 }); }

/* ---------------- game state ---------------- */
const U = { uTime: { value: 0 } };
function paper(mat, seed) {
  mat.onBeforeCompile = (sh) => { sh.uniforms.uTime = U.uTime; sh.uniforms.uSeed = { value: seed };
    sh.fragmentShader = 'uniform float uTime; uniform float uSeed;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float ndv = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
      float core = pow(ndv, 1.7);
      float flick = 0.9 + 0.07 * sin(uTime * 11.0 + uSeed) + 0.04 * sin(uTime * 23.0 + uSeed * 2.3);
      totalEmissiveRadiance *= (0.2 + 1.9 * core) * flick;
      diffuseColor.rgb *= 0.75 + 0.35 * core;`); };
  mat.customProgramCacheKey = () => 'paper'; return mat;
}
const G = { idx: 0, P: null, st: null, myst: null, L: [], ropes: [], beam: null, sel: null, anim: false, over: true, hist: [], got: 0, total: 0, boostsUsed: 0, extra: false, F: FEST[0], board: new THREE.Group(), hintTw: null };
scene.add(G.board);
const S = () => Math.min(1.6, 10.2 / Math.max(5, G.st.r.length)); // rope spacing
const ropeX = (i) => (i - (G.st.r.length - 1) / 2) * S();
const lanH = () => Math.min(1.5, 11.4 / G.P.C), BEAM_Y = 5.7;
const slotY = (k) => BEAM_Y - 1.0 - k * lanH();
function clearBoard() { G.board.clear(); G.L = []; G.ropes = []; }
function buildBoard() {
  clearBoard(); const R = G.st.r.length, w = R * S() + 1.2, sc = Math.min(1, lanH() / 1.5) * 0.92;
  const wood = canvasTex(512, 64, (g, W2, H2) => { const gr = g.createLinearGradient(0, 0, 0, H2); gr.addColorStop(0, '#d99a52'); gr.addColorStop(0.5, '#a8642a'); gr.addColorStop(1, '#6b3a14'); g.fillStyle = gr; g.fillRect(0, 0, W2, H2);
    g.strokeStyle = 'rgba(60,30,10,.35)'; g.lineWidth = 2; for (let y = 8; y < H2; y += 11) { g.beginPath(); g.moveTo(0, y); for (let x = 0; x < W2; x += 20) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 2); g.stroke(); } });
  G.beam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, 0.7), new THREE.MeshStandardMaterial({ map: wood, roughness: 0.7 })); G.beam.position.set(0, BEAM_Y + 0.25, 0); G.board.add(G.beam);
  [-w / 2 + 0.3, w / 2 - 0.3].forEach(x => { const n = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), metalMat); n.position.set(x, BEAM_Y + 0.28, 0.36); G.board.add(n); });
  for (let i = 0; i < R; i++) addRope(i);
  G.st.r.forEach((rope, i) => rope.forEach((c, k) => { const l = makeLantern(c, G.myst[i][k], G.F, G.P.gold && c === G.P.K - 1); l.scale.setScalar(sc); l.userData.sc = sc;
    l.position.set(ropeX(i), 14 + k * 1.2, 0); G.board.add(l); G.L[i].push(l);
    const y = slotY(k); tween(700 + k * 60 + i * 50, (p) => l.position.y = 14 + k * 1.2 + (y - 14 - k * 1.2) * p, { e: 'bounce' }); }));
  if (G.st.lockR >= 0) buildLock();
}
function addRope(i) {
  const len = G.P.C * lanH() + 0.6, m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 6), new THREE.MeshStandardMaterial({ color: 0xd8b37a, roughness: 0.9 }));
  const piv = new THREE.Group(); piv.position.set(ropeX(i), BEAM_Y, -0.05); m.position.y = -len / 2; piv.add(m); G.board.add(piv); G.ropes[i] = piv; G.L[i] = G.L[i] || [];
}
function buildLock() {
  const i = G.st.lockR, h = G.P.C * lanH() + 0.2, w = S() * 0.82;
  const tex = canvasTex(128, 512, (g, W2, H2) => { g.fillStyle = '#a8642a'; g.fillRect(0, 0, W2, H2); g.fillStyle = '#7a4416'; for (let y = 60; y < H2; y += 110) g.fillRect(0, y, W2, 10); g.strokeStyle = 'rgba(60,30,10,.4)'; for (let x = 10; x < W2; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 4, H2); g.stroke(); } });
  const plank = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.4), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })); plank.position.set(ropeX(i), BEAM_Y - h / 2 - 0.3, 1.2);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.3), metalMat); lock.position.set(0, 0, 0.3); plank.add(lock);
  const num = new THREE.Sprite(new THREE.SpriteMaterial({ map: numTex(G.st.need), depthTest: false })); num.scale.set(0.8, 0.8, 1); num.position.set(0, -0.05, 0.5); plank.add(num);
  G.board.add(plank); G.lock = plank;
}
function numTex(n) { return canvasTex(128, 128, (g) => { g.fillStyle = '#5a2e0a'; g.font = '700 84px Fredoka, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 64, 70); }); }

/* ---------------- Lumi, the lantern spirit ---------------- */
const lumi = new THREE.Group(); scene.add(lumi);
{ const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 24), paper(new THREE.MeshStandardMaterial({ color: 0xffc860, emissive: 0xffa030, emissiveIntensity: 0.9, roughness: 0.5 }), 3)); body.scale.y = 0.92; lumi.add(body);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.7, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a2a').multiplyScalar(1.6), toneMapped: false })); flame.position.y = 0.78; lumi.add(flame);
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x2a1406 }), hiM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyes = []; [-0.2, 0.2].forEach(x => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), eyeM); e.position.set(x, 0.06, 0.55); e.scale.z = 0.5; const h = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), hiM); h.position.set(0.03, 0.04, 0.06); e.add(h); lumi.add(e); eyes.push(e); });
  const blush = new THREE.MeshBasicMaterial({ color: 0xff6a6a, transparent: true, opacity: 0.55 }); [-0.34, 0.34].forEach(x => { const b = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), blush); b.position.set(x, -0.1, 0.57); lumi.add(b); });
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 6, 12, Math.PI), eyeM); mouth.position.set(0, -0.12, 0.6); mouth.rotation.z = Math.PI; lumi.add(mouth);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb050, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.set(3.4, 3.4, 1); halo.position.z = -0.3; lumi.add(halo);
  lumi.userData = { eyes, mouth, flame, halo, mood: 0, look: 0, hop: 0, base: new THREE.Vector3(4.2, 7.1, 1.5) }; }
function lumiSay(mood) { const u = lumi.userData; u.mood = mood; if (mood === 1) { u.hop = 1; } u.mouth.rotation.z = mood < 0 ? 0 : Math.PI; u.mouth.position.y = mood < 0 ? -0.2 : -0.12; }
function lumiLook(x) { lumi.userData.look = Math.max(-1, Math.min(1, (x - lumi.position.x) / 5)); }

/* ---------------- input ---------------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit = new THREE.Vector3();
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (G.over || G.anim) return; const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera); if (!ray.ray.intersectPlane(plane, hit)) return; if (hit.y > BEAM_Y + 1 || hit.y < slotY(G.P.C) - 1.5) return;
  const i = Math.round(hit.x / S() + (G.st.r.length - 1) / 2); if (i < 0 || i >= G.st.r.length || Math.abs(hit.x - ropeX(i)) > S() * 0.6) return; tapRope(i);
});
const locked = (i) => G.st.lockR === i && G.got < G.st.need;
function tapRope(i) {
  Snd.ac(); clearHint();
  if (G.sel === null) { const A = G.st.r[i]; if (locked(i) || !A.length) { nudge(i); return; } select(i); return; }
  if (G.sel === i) { deselect(); return; }
  const a = G.sel, A = G.st.r[a], n = runLen(A), c = A[A.length - 1], B = G.st.r[i];
  if (locked(i) || (B.length && B[B.length - 1] !== c) || G.P.C - B.length < n) { nudge(i); Snd.nope(); deselect(); return; }
  doMove(a, i, n);
}
function select(i) { G.sel = i; lumiLook(ropeX(i)); const arr = G.L[i], n = runLen(G.st.r[i]); for (let k = arr.length - n; k < arr.length; k++) { const l = arr[k], y0 = l.position.y; l.userData.lift = true;
  tween(160, (p) => l.position.y = y0 - 0.45 * p, { e: 'back' }); l.userData.mat.emissiveIntensity = 0.9; } Snd.tone(880, 1046, 0.12, 'sine', 0.07); buzz(6); }
function deselect() { if (G.sel === null) return; G.L[G.sel].forEach((l, k) => { const y0 = l.position.y, y1 = slotY(k); l.userData.lift = false; l.userData.mat.emissiveIntensity = l.userData.hidden ? 0.05 : 0.42; tween(150, (p) => l.position.y = y0 + (y1 - y0) * p); }); G.sel = null; }
function nudge(i) { (G.L[i] || []).forEach(l => { const x0 = l.position.x; tween(260, (p) => l.position.x = x0 + Math.sin(p * Math.PI * 6) * 0.12 * (1 - p), { e: 'lin' }); }); buzz(20); }
const NOTES = [523, 587, 659, 784, 880, 1046, 1175, 1318];
function doMove(a, b, n) {
  G.hist.push({ r: G.st.r.map(x => x.slice()), myst: G.myst.map(x => x.slice()) }); G.sel = null; G.anim = true; Snd.combo = 0;
  const moved = G.L[a].splice(G.L[a].length - n, n); G.st.r[b].push(...G.st.r[a].splice(G.st.r[a].length - n, n)); G.myst[a].splice(G.myst[a].length - n, n);
  const base = G.L[b].length; moved.forEach(() => G.myst[b].push(false)); G.L[b].push(...moved);
  moved.forEach((l, k) => { const p0 = l.position.clone(), p1 = new THREE.Vector3(ropeX(b), slotY(base + k), 0), mid = p0.clone().lerp(p1, 0.5); mid.y = Math.max(p0.y, p1.y) + 2.2; mid.z = 2.5;
    l.userData.lift = false; l.userData.mat.emissiveIntensity = 0.42;
    tween(360, (t) => { const u = 1 - t; l.position.set(u * u * p0.x + 2 * u * t * mid.x + t * t * p1.x, u * u * p0.y + 2 * u * t * mid.y + t * t * p1.y, u * u * p0.z + 2 * u * t * mid.z + t * t * p1.z); l.rotation.z = Math.sin(t * Math.PI) * 0.4 * Math.sign(p1.x - p0.x); },
      { delay: k * 50, e: 'inout', done: () => { l.rotation.z = 0; Snd.tone(NOTES[(base + k) % 8], NOTES[(base + k) % 8], 0.22, 'triangle', 0.06); } }); });
  setTimeout(() => { revealTop(a); collect(b); }, 360 + n * 50 + 40);
}
function revealTop(i) { const arr = G.L[i], l = arr[arr.length - 1]; if (l && l.userData.hidden) { G.myst[i][arr.length - 1] = false; setLit(l, G.F); Snd.coin(); Save.d.st.mystery++; } }
async function collect(b) {
  if (runLen(G.st.r[b]) < G.P.G) { G.anim = false; afterMove(); return; }
  const Gn = G.P.G, c = G.st.r[b][G.st.r[b].length - 1]; G.st.r[b].splice(G.st.r[b].length - Gn, Gn); G.myst[b].splice(G.myst[b].length - Gn, Gn);
  const fly = G.L[b].splice(G.L[b].length - Gn, Gn), gold = fly[0].userData.gold; Snd.win(); buzz(35); burst(fly[0].position, COLS[c], 40);
  fly.forEach((l, k) => { const p0 = l.position.clone(), dx = (Math.random() - 0.5) * 6; l.userData.mat.emissiveIntensity = 1.3; l.userData.gl.material.opacity = 0.7;
    tween(2600, (t) => { l.position.set(p0.x + dx * t + Math.sin(t * 9 + k) * 0.3 * t, p0.y + t * 22, p0.z - t * 18); l.rotation.z = Math.sin(t * 7 + k) * 0.25; l.scale.setScalar(l.userData.sc * (1 - t * 0.55)); },
      { delay: k * 90, e: 'inout', done: () => G.board.remove(l) }); });
  G.got++; G.st.got = G.got; Save.d.st.groups++; lumiSay(1); if (G.got === G.total) zoomPunch(); if (gold) { Save.d.coins += 5; toast('+5 coins'); } updateGoal(true);
  if (G.lock && G.got >= G.st.need) unlockRope();
  await wait(650); revealTop(b); G.anim = false; if (G.got >= G.total) win(); else afterMove();
}
function afterMove() { if (G.over) return; if (!legalMoves(G.st, G.P).length) setTimeout(() => { if (!G.over && !G.anim && !legalMoves(G.st, G.P).length) fail(); }, 450); }
function unlockRope() { const pl = G.lock; G.lock = null; Snd.boom(); shake(0.25); const y0 = pl.position.y; tween(800, (p) => { pl.position.y = y0 - p * 24; pl.rotation.z = p * 0.8; }, { e: 'back', done: () => G.board.remove(pl) }); }
let shakeT = 0, zoomK = 0; const shake = (s) => shakeT = s;
function zoomPunch() { tween(1400, (p) => zoomK = Math.sin(p * Math.PI) * 0.09, { e: 'inout' }); }

/* sparks */
const sparks = [];
function burst(pos, col, n) { const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), v = [];
  for (let i = 0; i < n; i++) { p[i * 3] = pos.x; p[i * 3 + 1] = pos.y; p[i * 3 + 2] = pos.z + 0.5; const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 5; v.push([Math.cos(a) * s, Math.sin(a) * s + 2, (Math.random() - 0.5) * 3]); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.PointsMaterial({ map: glowTex, color: col, size: 0.55, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const o = new THREE.Points(g, m); scene.add(o); sparks.push({ o, v, life: 1.1 }); }
function stepSparks(dt) { for (let k = sparks.length - 1; k >= 0; k--) { const s = sparks[k]; s.life -= dt; const a = s.o.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) { s.v[i][1] -= 6 * dt; a.setXYZ(i, a.getX(i) + s.v[i][0] * dt, a.getY(i) + s.v[i][1] * dt, a.getZ(i) + s.v[i][2] * dt); } a.needsUpdate = true;
  s.o.material.opacity = Math.max(0, s.life); if (s.life <= 0) { scene.remove(s.o); sparks.splice(k, 1); } } }

/* ---------------- boosters ---------------- */
function refreshBoosts() { $$('.boost').forEach(b => { const k = b.dataset.b, n = Save.d.boost[k] || 0, bd = b.querySelector('.badge'); bd.textContent = n || '+'; bd.classList.toggle('free', !n); }); }
$$('.boost').forEach(b => b.addEventListener('click', () => useBoost(b.dataset.b)));
async function useBoost(k) {
  if (G.over || G.anim) return; Snd.tap();
  if (!Save.d.boost[k]) { const ok = await Ads.rewarded(); if (ok) { Save.d.boost[k] = 1; Save.save(); refreshBoosts(); } return; }
  deselect(); let ok = false;
  if (k === 'undo' && G.hist.length) { const h = G.hist.pop(); rebuildFrom(h.r, h.myst); ok = true; }
  if (k === 'hint') { const sol = solve({ r: G.st.r.map(x => x.slice()), got: G.got, need: G.st.need, lockR: G.st.lockR }, G.P, 40000); if (sol && sol.length) { showHint(sol[0]); ok = true; } else toast('Try Undo or Shuffle'); }
  if (k === 'rope' && !G.extra) { G.extra = true; G.st.r.push([]); G.myst.push([]); rebuildFrom(G.st.r, G.myst); ok = true; }
  if (k === 'shuffle') { const all = G.st.r.flat(); for (let j = all.length - 1; j > 0; j--) { const t = Math.floor(Math.random() * (j + 1)); [all[j], all[t]] = [all[t], all[j]]; }
    const R = G.st.r.length, r = Array.from({ length: R }, () => []); let ri = 0;
    for (const c of all) { let g = 0; while ((r[ri % R].length >= G.P.C - 1 || locked(ri % R)) && g++ < 60) ri++; r[ri % R].push(c); ri++; }
    if (locked(G.st.lockR)) { r[G.st.lockR] = G.st.r[G.st.lockR].slice(); }
    rebuildFrom(r, r.map(x => x.map(() => false))); ok = true; }
  if (ok) { Save.d.boost[k]--; Save.d.st.boosts++; G.boostsUsed++; Save.save(); refreshBoosts(); checkAch(); } else Snd.nope();
}
function rebuildFrom(r, myst) { G.st.r = r.map(x => x.slice()); G.myst = myst.map(x => x.slice()); const lock = G.lock; buildBoard(); if (!lock && G.lock) { G.board.remove(G.lock); G.lock = null; } }
function showHint([a, b]) { clearHint(); const src = G.L[a].slice(G.L[a].length - runLen(G.st.r[a])); const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff36a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.scale.set(2.2, 2.2, 1); ring.position.set(ropeX(b), slotY(G.L[b].length), 0.5); G.board.add(ring);
  G.hintTw = { ring, src }; tween(2400, (p) => { const s = 0.6 + 0.4 * Math.sin(p * Math.PI * 8); ring.material.opacity = s; src.forEach(l => l.userData.mat.emissiveIntensity = 0.42 + s * 0.9); }, { e: 'lin', done: clearHint }); }
function clearHint() { if (!G.hintTw) return; G.board.remove(G.hintTw.ring); G.hintTw.src.forEach(l => l.userData.mat.emissiveIntensity = l.userData.hidden ? 0.05 : 0.42); G.hintTw = null; }

/* ---------------- HUD / screens ---------------- */
function show(id) { $$('.screen').forEach(s => s.classList.toggle('on', s.id === id)); }
function openOver(id) { $('#' + id).classList.add('on'); }
function closeOver(id) { $('#' + id).classList.remove('on'); }
$$('[data-close]').forEach(b => b.addEventListener('click', () => { Snd.tap(); b.closest('.screen').classList.remove('on'); }));
$$('[data-open]').forEach(b => b.addEventListener('click', () => { Snd.tap(); const id = b.dataset.open; if (id === 'ach') renderAch(); if (id === 'daily') renderDaily(); if (id === 'festivals') renderFest(); if (id === 'settings') renderSettings(); openOver(id); }));
let shownCoins = null;
function setCoins() { const to = Save.d.coins; if (shownCoins === null || to < shownCoins) { shownCoins = to; $('#coins').textContent = to; $('#coinsH').textContent = to; return; }
  const from = shownCoins; shownCoins = to; tween(700, (p) => { const v = Math.round(from + (to - from) * p); $('#coins').textContent = v; $('#coinsH').textContent = v; }); }
function coinFly(n, fromEl) { const target = $('#hud').style.display !== 'none' ? $('#coins') : $('#coinsH'); const tr = target.getBoundingClientRect(), fr = fromEl.getBoundingClientRect();
  for (let k = 0; k < Math.min(12, n); k++) { const c = document.createElement('div'); c.className = 'flycoin'; document.body.appendChild(c); const x0 = fr.left + fr.width / 2 + (Math.random() - .5) * 80, y0 = fr.top + fr.height / 2 + (Math.random() - .5) * 40;
    c.style.left = x0 + 'px'; c.style.top = y0 + 'px'; tween(650, (p) => { c.style.left = x0 + (tr.left - x0) * p + 'px'; c.style.top = y0 + (tr.top - y0) * p - Math.sin(p * Math.PI) * 120 + 'px'; c.style.transform = `scale(${1 - p * 0.4})`; },
      { delay: k * 55, e: 'inout', done: () => { c.remove(); Snd.tone(1320 + k * 40, 1320 + k * 40, 0.06, 'square', 0.02); } }); } }
function toast(m, ms = 1500) { const t = $('#toast'); t.textContent = m; t.style.opacity = 1; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.opacity = 0, ms); }
function banner(m, col = '#ffd84a') { const b = $('#banner'); b.textContent = m; b.style.color = col; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); }
function updateGoal(bump) { $('#goalTxt').textContent = G.got + ' / ' + G.total; const ic = $('#goalIcons').children;
  for (let k = 0; k < ic.length; k++) { const on = k < G.got; ic[k].classList.toggle('on', on); if (on && !ic[k].style.background.includes('rgb')) { const c = '#' + COLS[k % 7].toString(16).padStart(6, '0'); ic[k].style.background = `linear-gradient(90deg, ${c}, #fff6d0 50%, ${c})`; } }
  setCoins(); if (bump) Save.save(); }
function renderSettings() { $$('.sw').forEach(s => { s.classList.toggle('on', !!Save.d[s.dataset.k]); s.onclick = () => { Save.d[s.dataset.k] = !Save.d[s.dataset.k]; Save.save(); s.classList.toggle('on'); Snd.tap();
  if (s.dataset.k === 'music') Save.d.music ? Snd.startMusic() : Snd.stopMusic(); }; }); }

const ACH = [
  ['first', '🏮', 'Light the first lantern', () => Save.d.level, 1, 20], ['l10', '🎐', 'Finish 10 levels', () => Save.d.level, 10, 60], ['l50', '🏯', 'Finish 50 levels', () => Save.d.level, 50, 250],
  ['g50', '✨', 'Release 50 lantern groups', () => Save.d.st.groups, 50, 60], ['g300', '🌌', 'Release 300 lantern groups', () => Save.d.st.groups, 300, 200],
  ['p10', '⭐', 'Get 3 stars 10 times', () => Save.d.st.perfect, 10, 100], ['m25', '❓', 'Reveal 25 mystery lanterns', () => Save.d.st.mystery, 25, 80],
  ['b10', '💡', 'Use 10 boosters', () => Save.d.st.boosts, 10, 40], ['c3', '🎁', 'Open 3 treasure chests', () => Save.d.st.chests, 3, 80], ['f3', '🎆', 'Visit 3 festivals', () => Math.floor(Save.d.level / 10) + 1, 3, 150]
];
function achReady() { return ACH.some(([id, , , v, goal]) => !Save.d.ach[id] && v() >= goal); }
function checkAch() { $('#achDot').style.display = achReady() ? 'block' : 'none'; }
function renderAch() { const L = $('#achList'); L.innerHTML = '';
  ACH.forEach(([id, ic, nm, v, goal, rew]) => { const cur = Math.min(goal, v()), done = Save.d.ach[id], el = document.createElement('div'); el.className = 'item';
    el.innerHTML = `<div class="ic">${ic}</div><div style="flex:1"><div class="nm">${nm}</div><div class="pb"><i style="width:${cur / goal * 100}%"></i></div></div>`;
    const b = document.createElement('button'); b.className = 'mini'; b.textContent = done ? '✓' : cur >= goal ? '+' + rew : cur + '/' + goal; b.disabled = done || cur < goal;
    b.onclick = () => { Save.d.ach[id] = 1; Save.d.coins += rew; Save.save(); Snd.coin(); setCoins(); renderAch(); checkAch(); }; el.appendChild(b); L.appendChild(el); }); }
const DAYS = [['50', 'coins', () => Save.d.coins += 50], ['💡1', 'hint', () => Save.d.boost.hint++], ['100', 'coins', () => Save.d.coins += 100], ['↶2', 'undo', () => Save.d.boost.undo += 2],
  ['150', 'coins', () => Save.d.coins += 150], ['➕1', 'rope', () => Save.d.boost.rope++], ['300 + 🎁', 'big gift', () => { Save.d.coins += 300; Save.d.boost.shuffle++; Save.d.boost.hint++; }]];
const todayS = () => { const t = new Date(); return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); };
function renderDaily() { const D = $('#days'); D.innerHTML = ''; const can = Save.d.daily !== todayS();
  DAYS.forEach(([v, lab], k) => { const el = document.createElement('div'); el.className = 'day' + (k === 6 ? ' big' : '') + (k < Save.d.dayIdx ? ' got' : '') + (k === Save.d.dayIdx && can ? ' today' : ''); el.innerHTML = `Day ${k + 1}<b>${v}</b>${lab}`; D.appendChild(el); });
  const b = $('#claimDaily'); b.disabled = !can; b.style.opacity = can ? 1 : 0.5; b.textContent = can ? 'Claim' : 'Come back tomorrow'; }
$('#claimDaily').addEventListener('click', () => { if (Save.d.daily === todayS()) return; DAYS[Save.d.dayIdx][2](); Save.d.dayIdx = (Save.d.dayIdx + 1) % 7; Save.d.daily = todayS(); Save.save(); Snd.coin(); setCoins(); refreshBoosts(); renderDaily(); $('#dailyDot').style.display = 'none'; });
function renderFest() { const L = $('#festList'); L.innerHTML = ''; FEST.forEach((F, k) => { const open = Save.d.level >= k * 10, el = document.createElement('div'); el.className = 'item';
  el.innerHTML = `<div class="ic" style="background:linear-gradient(${F.sky[2]},${F.sky[1]})">${open ? '🏮' : '🔒'}</div><div style="flex:1"><div class="nm">${F.name}</div><div style="font-size:14px;opacity:.8">Levels ${k * 10 + 1}–${k * 10 + 10}</div></div>`; L.appendChild(el); }); }

/* ---------------- flow ---------------- */
let homeLanterns = [];
function goHome() {
  G.over = true; clearBoard(); $('#hud').style.display = 'none'; $('#boosters').style.display = 'none'; show('home');
  G.F = fest(Save.d.level); buildBackdrop(G.F); $('#chapter').textContent = 'Chapter ' + (Math.floor(Save.d.level / 10) + 1) + ' · ' + G.F.name;
  $('#playBtn').textContent = 'Level ' + (Save.d.level + 1); setCoins();
  const ch = Save.d.level % 5; $('#chestFill').style.width = ch / 5 * 100 + '%'; $('#chestTxt').textContent = 'Treasure chest ' + ch + '/5';
  $('#dailyDot').style.display = Save.d.daily !== todayS() ? 'block' : 'none'; checkAch();
  lumiSay(0); lumi.userData.base.set(3.6, 5.0, 2.5); homeLanterns = []; for (let k = 0; k < 7; k++) { const l = makeLantern(k, false, G.F, false); l.scale.setScalar(0.95); l.position.set(-4.8 + k * 1.6, 8.4 - (k % 2) * 0.9, -1); l.userData.home = k; G.board.add(l); homeLanterns.push(l); }
  Ads.showBanner();
}
$('#playBtn').addEventListener('click', () => { Snd.tap(); Snd.startMusic(); startLevel(Save.d.level); });
function startLevel(i) {
  homeLanterns = [];
  G.idx = i; const prevF = G.F; G.F = fest(i); if (prevF !== G.F || !back.children.length) buildBackdrop(G.F);
  const L = makeLevel(i); Object.assign(G, { P: L.P, st: L.st, myst: L.myst, sel: null, anim: false, over: false, hist: [], got: 0, boostsUsed: 0, extra: false, lock: null });
  G.total = G.st.r.reduce((a, x) => a + x.length, 0) / G.P.G; buildBoard(); lumiSay(0); lumi.userData.base.set(-4.75, -6.1, 1.5);
  show(''); $('#hud').style.display = 'block'; $('#boosters').style.display = 'flex'; $('#lvl').textContent = (G.P.hard ? '🔥 ' : '') + 'Level ' + (i + 1);
  const gi = $('#goalIcons'); gi.innerHTML = ''; for (let k = 0; k < G.total; k++) { const d = document.createElement('div'); d.className = 'gi'; gi.appendChild(d); } updateGoal(); refreshBoosts();
  if (G.P.hard) banner('HARD LEVEL', '#ff7a5a'); else if (i % 10 === 0 && i > 0) banner(G.F.name);
  const intro = { 0: ['Welcome!', 'Tap a rope to pick up the lanterns at its end, then tap another rope to hang them there.<br><br>Make a group of 3 of the same color to release them into the sky!'],
    3: ['Groups of 4', 'From now on a group needs <b>4 lanterns</b> of the same color.'], 7: ['Mystery Lanterns', 'Dark lanterns with a <b>?</b> light up when they reach the end of a rope.'],
    11: ['Locked Rope', 'A wooden plank locks a rope. Release the shown number of groups to break it open!'], 15: ['Golden Lanterns', 'Golden lanterns give <b>+5 coins</b> for every group you release.'] }[i];
  if (intro && !Save.d['seen' + i]) { Save.d['seen' + i] = 1; Save.save(); $('#nmTitle').textContent = intro[0]; $('#nmBody').innerHTML = intro[1]; openOver('newmech'); }
  Ads.showBanner();
}
async function win() {
  if (G.over) return; G.over = true; const stars = G.boostsUsed === 0 ? 3 : G.boostsUsed < 3 ? 2 : 1, reward = (20 + stars * 10) * (G.P.hard ? 2 : 1);
  Save.d.level = Math.max(Save.d.level, G.idx + 1); Save.d.coins += reward; Save.d.st.wins++; if (stars === 3) Save.d.st.perfect++; Save.save();
  for (let k = 0; k < 7; k++) setTimeout(() => { burst(new THREE.Vector3((Math.random() - 0.5) * 9, 2 + Math.random() * 6, 1), COLS[k % 7], 70); Snd.noise(0.35, 0.1, 700); shake(0.08); }, k * 240);
  Ads.wins++; const inter = G.idx >= 2 && Ads.wins % 2 === 0; await wait(1700); if (inter) await Ads.interstitial();
  $('#winCoins').textContent = '+' + reward; $$('#win .star').forEach((s, k) => { s.classList.remove('in'); s.style.opacity = k < stars ? 1 : 0.25; setTimeout(() => { s.classList.add('in'); if (k < stars) Snd.star(k); }, 300 + k * 260); });
  $('#x2Btn').disabled = false; $('#x2Btn').style.opacity = 1; $('#x2Btn').dataset.r = reward; openOver('win'); checkAch(); setTimeout(() => { coinFly(reward / 5, $('#winCoins')); setTimeout(setCoins, 500); }, 900);
}
$('#nextBtn').addEventListener('click', () => { Snd.tap(); closeOver('win'); if (Save.d.level % 5 === 0) openChest(); else startLevel(Save.d.level); });
$('#x2Btn').addEventListener('click', async () => { const b = $('#x2Btn'); if (b.disabled) return; const ok = await Ads.rewarded(); if (ok) { Save.d.coins += +b.dataset.r; Save.save(); setCoins(); Snd.coin(); b.disabled = true; b.style.opacity = 0.5; } });
function openChest() { const rew = [['💡', 'hint'], ['↶', 'undo'], ['➕', 'rope'], ['🔀', 'shuffle']]; const a = rew[Math.floor(Math.random() * 4)], coins = 100;
  Save.d.boost[a[1]]++; Save.d.coins += coins; Save.d.st.chests++; Save.save(); $('#chestItems').innerHTML = `+${coins} coins<br>${a[0]} +1 ${a[1]}`; openOver('chest'); Snd.win();
  const once = () => { $('#chest').removeEventListener('transitionend', once); }; $('#chest [data-close]').onclick = () => { closeOver('chest'); startLevel(Save.d.level); }; }
function fail() { G.over = true; lumiSay(-1); Snd.lose(); buzz([60, 40, 60]); openOver('fail'); }
$('#ropeAdBtn').addEventListener('click', async () => { const ok = await Ads.rewarded(); if (!ok) return; closeOver('fail'); G.over = false; G.extra = false; Save.d.boost.rope++; useBoost('rope'); });
$('#undoFailBtn').addEventListener('click', () => { if (!G.hist.length) return; closeOver('fail'); G.over = false; let h; for (let k = 0; k < 3 && G.hist.length; k++) h = G.hist.pop(); rebuildFrom(h.r, h.myst); });
$('#retryBtn').addEventListener('click', () => { closeOver('fail'); startLevel(G.idx); });
$('#pauseBtn').addEventListener('click', () => { if (G.over) return; Snd.tap(); G.over = true; openOver('pause'); });
$('#resumeBtn').addEventListener('click', () => { closeOver('pause'); G.over = false; });
$('#restartBtn').addEventListener('click', () => { closeOver('pause'); startLevel(G.idx); });
$('#quitBtn').addEventListener('click', () => { closeOver('pause'); goHome(); });

/* ---------------- loop ---------------- */
let last = performance.now(); const perf = { n: 0, acc: -4, low: 0 };
function frame(now) {
  if (document.hidden) { last = now; requestAnimationFrame(frame); return; }
  const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000; last = now; U.uTime.value = t; runTweens(now); stepFx(dt, t); stepSparks(dt);
  // ropes sway; lanterns hang from them and flicker
  G.ropes.forEach((piv, i) => { piv.rotation.z = Math.sin(t * 1.1 + i * 0.9) * 0.012; });
  G.L.forEach((arr, i) => arr.forEach((l, k) => { const u = l.userData; if (!u.lift && !G.anim) l.position.x += (ropeX(i) + Math.sin(t * 1.1 + i * 0.9) * 0.012 * (BEAM_Y - l.position.y) - l.position.x) * 0.2;
    l.rotation.z = l.rotation.z * 0.9 + Math.sin(t * 1.6 + i * 0.7 + k * 0.5) * 0.004; if (!u.hidden) u.gl.material.opacity = (QUALITY === 2 ? 0.3 : 0.45) + Math.sin(t * 3 + u.phase) * 0.06; }));
  { const u = lumi.userData; u.hop = Math.max(0, u.hop - dt * 1.6); const hop = Math.sin((1 - u.hop) * Math.PI) * (u.hop > 0 ? 1.1 : 0);
    lumi.position.set(u.base.x + Math.sin(t * 0.9) * 0.15, u.base.y + Math.sin(t * 2.1) * 0.18 + hop, u.base.z); lumi.rotation.y = u.hop > 0 ? (1 - u.hop) * Math.PI * 2 : u.look * 0.5;
    const blink = (t % 3.7) < 0.12 ? 0.15 : 1; u.eyes.forEach(e => { e.scale.y = blink * (u.mood < 0 ? 0.6 : 1); e.position.x = Math.sign(e.position.x) * 0.2 + u.look * 0.06; });
    u.flame.scale.set(1 + Math.sin(t * 13) * 0.08, 1 + Math.sin(t * 9) * 0.15, 1); u.halo.material.opacity = (u.mood < 0 ? 0.25 : 0.55) + Math.sin(t * 4) * 0.08; lumi.scale.setScalar(u.base.z > 2 ? 1.25 : 0.8); u.look *= 0.985; }
  back.children.forEach(m => { if (m.userData.twinkle && m.instanceColor) { m.material.color.setScalar(0.85 + Math.sin(t * 2.4) * 0.15); } });
  homeLanterns.forEach((l, k) => { l.position.y = 8.4 - (k % 2) * 0.9 + Math.sin(t * 1.2 + k) * 0.25; l.rotation.z = Math.sin(t * 1.4 + k) * 0.12; l.rotation.y = t * 0.4 + k; });
  back.children.forEach(m => { if (m.userData.par) m.position.x = Math.sin(t * 0.05) * m.userData.par; });
  if (shakeT > 0) { shakeT -= dt; camera.position.x = (Math.random() - 0.5) * shakeT; camera.position.y = (Math.random() - 0.5) * shakeT; } else { camera.position.x = Math.sin(t * 0.25) * 0.15; camera.position.y = 0.4 + Math.cos(t * 0.2) * 0.1; }
  camera.zoom = 1 + zoomK; camera.updateProjectionMatrix();
  camera.lookAt(0, 0.4, 0); if (QUALITY === 2) composer.render(); else renderer.render(scene, camera);
  // adaptive quality: if the phone can't hold ~50 fps, drop bloom, then resolution
  perf.n++; perf.acc += dt; if (perf.acc > 3) { const fps = perf.n / perf.acc; perf.n = 0; perf.acc = 0; perf.low = fps < 45 ? perf.low + 1 : 0; if (perf.low >= 2 && QUALITY > 0 && !document.hidden) { QUALITY--; perf.low = 0; resize(); } }
  requestAnimationFrame(frame);
}
document.fonts && document.fonts.load('700 32px Fredoka').catch(() => {});
resize(); goHome(); refreshBoosts(); requestAnimationFrame(frame); $('#loading').remove();
window.__G = G;
const closeAll = () => $$('.screen').forEach(x => x.classList.remove('on'));
window.__api = { tapRope, solve, legalMoves,
  startLevel: (i) => { closeAll(); startLevel(i); closeOver('newmech'); },
  autoStep: () => { if (G.over) return G.got >= G.total ? 'won' : 'over'; if (G.anim) return 'wait';
    const sol = solve({ r: G.st.r.map(x => x.slice()), got: G.got, need: G.st.need, lockR: G.st.lockR }, G.P, 40000); if (!sol || !sol.length) return 'stuck';
    tapRope(sol[0][0]); tapRope(sol[0][1]); return 'move'; },
  storeShot: (n) => { closeAll(); Ads.wins = 0; Ads.lastInter = Date.now(); const lv = [8, 24, 33, -1, 12, -2][n];
    if (lv === -1) { goHome(); return; } if (lv === -2) { goHome(); renderDaily(); openOver('daily'); return; }
    startLevel(lv); closeOver('newmech'); if (n === 4) setTimeout(() => { G.got = G.total; win(); }, 600);
    if (n === 1) setTimeout(() => { const s = solve({ r: G.st.r.map(x => x.slice()), got: 0, need: G.st.need, lockR: G.st.lockR }, G.P, 40000); if (s) select(s[0][0]); }, 900); },
  iconShot: () => { closeAll(); $('#hud').style.display = 'none'; $('#boosters').style.display = 'none'; clearBoard(); homeLanterns = [];
    const l = makeLantern(0, false, G.F, false); l.scale.setScalar(4.2); l.position.set(-0.6, 0.6, 6); G.board.add(l); lumi.userData.base.set(2.2, -1.6, 8); lumiSay(1); Ads.hideBanner(); }
};
