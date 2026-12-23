/* Neon Unplug — glowing neon tubes wrap a dark glass cube; tap a tube to slide it out (only if its lane is clear). */
import * as THREE from 'three';
import { EffectComposer } from './lib/pp/EffectComposer.js';
import { RenderPass } from './lib/pp/RenderPass.js';
import { UnrealBloomPass } from './lib/pp/UnrealBloomPass.js';
import { OutputPass } from './lib/pp/OutputPass.js';
import { RoomEnvironment } from './lib/RoomEnvironment.js';
import { RoundedBoxGeometry } from './lib/RoundedBoxGeometry.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const NEON = [0xff2bd6, 0x22e4ff, 0xffe14d, 0x3dff8a, 0xff7a2b, 0xa66bff, 0xff4d6d];

/* ---------------- tween ---------------- */
const tweens = []; const ease = { out: t => 1 - (1 - t) ** 3, inout: t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2, in: t => t * t, lin: t => t, back: t => { const c = 1.7; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; } };
function tween(dur, fn, { delay = 0, e = 'out', done } = {}) { const tw = { t0: performance.now() + delay, dur, fn, e: ease[e], done }; tweens.push(tw); return tw; }
function runTweens(now) { for (let k = tweens.length - 1; k >= 0; k--) { const tw = tweens[k]; if (!tw || now < tw.t0) continue; const p = Math.min(1, (now - tw.t0) / tw.dur); tw.fn(tw.e(p), p); if (p >= 1) { tweens.splice(tweens.indexOf(tw), 1); tw.done && tw.done(); } } }
const wait = (ms) => new Promise(r => setTimeout(r, ms));
function rng(seed) { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* ---------------- renderer: crisp first (soft shadows + env reflections, learned from mrdoob's racing kit), bloom only a touch ---------------- */
const host = $('#game'); const LOWEND = (navigator.hardwareConcurrency || 4) <= 4;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2.5)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; host.appendChild(renderer.domElement);
const scene = new THREE.Scene();
// clean backdrop so the cube is the only thing you read: soft violet glow behind it, dark edges
scene.background = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const g = c.getContext('2d'); const r = g.createRadialGradient(256, 470, 20, 256, 470, 620);
  r.addColorStop(0, '#2e1a68'); r.addColorStop(0.45, '#140c38'); r.addColorStop(1, '#04020c'); g.fillStyle = r; g.fillRect(0, 0, 512, 1024); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; }
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200); camera.position.set(0, 0, 16);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(512, 512, { samples: 4, type: THREE.HalfFloatType })); composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.25, 0.92); composer.addPass(bloom); composer.addPass(new OutputPass());
let QUALITY = LOWEND ? 1 : 2; const perf = { n: 0, acc: -3, low: 0 };
scene.add(new THREE.HemisphereLight(0xb8b0ff, 0x1a0f40, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(5, 9, 11); key.castShadow = true; key.shadow.mapSize.setScalar(LOWEND ? 1024 : 2048); key.shadow.radius = 4; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; scene.add(key);
const rim = new THREE.DirectionalLight(0xff4fd8, 1.2); rim.position.set(-8, 2, -6); scene.add(rim);
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t; }
const glowTex = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
function resize() { const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight; renderer.setSize(w, h); composer.setSize(w, h); composer.setPixelRatio(renderer.getPixelRatio()); bloom.resolution.set(w / 2, h / 2); camera.aspect = w / h; camera.updateProjectionMatrix(); fitCam();
  document.documentElement.style.setProperty('--z', Math.max(0.72, Math.min(1.45, w / 405, h / 780)).toFixed(3)); } // whole UI scales to the device
addEventListener('resize', resize);

/* ---------------- backdrop: synthwave grid + stars + distant skyline ---------------- */
const back = new THREE.Group(); scene.add(back); back.visible = false; // the busy synthwave city was hiding the cube
{ const grid = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(0xff2bd6) } },
    vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU=position.xy; vec4 w=modelMatrix*vec4(position,1.); vD=length(w.xz); gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'uniform float t; uniform vec3 c; varying vec2 vU; varying float vD; void main(){ vec2 g=abs(fract(vec2(vU.x,vU.y+t*.6)*.5)-.5)/fwidth(vU*.5); float l=1.-min(min(g.x,g.y),1.); float f=smoothstep(70.,8.,vD); gl_FragColor=vec4(c*1.1,l*f*.35); }' }));
  grid.rotation.x = -Math.PI / 2; grid.position.y = -7; back.add(grid); back.userData.grid = grid;
  const n = 500, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, b = Math.random() * 1.2 + 0.1, r = 80; pos[i * 3] = Math.cos(a) * Math.cos(b) * r; pos[i * 3 + 1] = Math.sin(b) * r * 0.8; pos[i * 3 + 2] = Math.sin(a) * Math.cos(b) * r - 30; }
  const st = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.PointsMaterial({ map: glowTex, size: 0.9, color: 0xbfb8ff, transparent: true, depthWrite: false })); back.add(st);
  const sky = canvasTex(1024, 256, (g, w, h) => { g.clearRect(0, 0, w, h); for (let x = 0; x < w;) { const bw = 20 + Math.random() * 50, bh = 40 + Math.random() * 170; g.fillStyle = '#0d0828'; g.fillRect(x, h - bh, bw, bh);
    for (let k = 0; k < bh / 14; k++) for (let j = 0; j < bw / 10; j++) if (Math.random() < 0.18) { g.fillStyle = ['#ff2bd6', '#22e4ff', '#ffe14d'][Math.floor(Math.random() * 3)]; g.globalAlpha = 0.7; g.fillRect(x + 3 + j * 10, h - bh + 6 + k * 14, 4, 6); g.globalAlpha = 1; } x += bw + 4; } });
  const city = new THREE.Mesh(new THREE.PlaneGeometry(160, 40), new THREE.MeshBasicMaterial({ map: sky, transparent: true, depthWrite: false, opacity: 0.6 })); city.position.set(0, 12, -70); back.add(city);
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(256, 256, (g) => { const r = g.createLinearGradient(0, 0, 0, 256); r.addColorStop(0, '#ffe14d'); r.addColorStop(1, '#ff2bd6'); g.fillStyle = r; g.beginPath(); g.arc(128, 128, 120, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; for (let y = 140; y < 256; y += 18) g.fillRect(0, y, 256, 4 + (y - 140) / 12); }), transparent: true, depthWrite: false, opacity: 0.32, toneMapped: false }));
  sun.scale.set(34, 34, 1); sun.position.set(0, 18, -80); back.add(sun); }

/* ---------------- surface cell model (any polycube shape) ----------------
   A surface cell = solid voxel p + outward normal n. Walking along tangent t:
   wall ahead (p+t+n solid) -> climb it (p+t+n, -t); flat (p+t solid) -> (p+t, n); else wrap over the edge -> (p, t). */
const AX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const aid = (v) => AX.findIndex(a => a[0] === v[0] && a[1] === v[1] && a[2] === v[2]);
let DIM = [3, 3, 3], SOLID = new Set();
const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const inBox = (p) => p[0] >= 0 && p[1] >= 0 && p[2] >= 0 && p[0] < DIM[0] && p[1] < DIM[1] && p[2] < DIM[2];
const solid = (p) => SOLID.has(p.join(','));
const onSurface = (p, n) => solid(p) && !solid(add3(p, n));
const ckey = (p, n) => p.join(',') + '|' + aid(n);
const neg = (v) => [-v[0], -v[1], -v[2]];
function step(p, n, t) { const w = add3(add3(p, t), n); if (solid(w)) return { p: w, n: neg(t), t: n }; const q = add3(p, t); if (solid(q)) return { p: q, n, t }; return { p, n: t, t: neg(n) }; }
function allCells() { const out = []; for (const k of SOLID) { const p = k.split(',').map(Number); for (const n of AX) if (onSurface(p, n)) out.push({ p, n }); } return out; }
const tangents = (n) => AX.filter(a => a[0] * n[0] + a[1] * n[1] + a[2] * n[2] === 0);
// cells a tube must pass over to fly out straight; null = a wall stands in the way for ever
function lane(head, t) { const out = []; for (let k = 1; ; k++) { const q = add3(head.p, t, k); if (!inBox(q)) return out; if (solid(add3(q, head.n))) return null; if (solid(q)) out.push(ckey(q, head.n)); } }

/* ---------------- shapes: like the competitor, cubes first, then cuboids and polycube figures ---------------- */
const SHAPES = {
  box: (a, b, c) => ({ dim: [a, b, c], has: () => true }),
  steps: (s) => ({ dim: [s, s, s], has: (x, y) => y < s - x }),
  plus: (s) => { const q = Math.max(1, Math.floor(s / 3)); return { dim: [s, s, s], has: (x, y, z) => !((x < q || x >= s - q) && (z < q || z >= s - q)) }; },
  ell: (s) => { const h = Math.ceil(s / 2); return { dim: [s, s, s], has: (x, y) => !(x >= h && y >= h) }; },
  ziggurat: (s) => ({ dim: [s, Math.ceil(s / 2) + 1, s], has: (x, y, z) => { const k = Math.max(0, y - 1); return x >= k && z >= k && x < s - k && z < s - k; } }),
  tee: (s) => { const q = Math.floor(s / 3); return { dim: [s, s, Math.max(3, s - 1)], has: (x, y) => y >= s - q - 1 || (x >= q && x < s - q) }; },
  ring: (s) => { const q = Math.max(1, Math.floor(s / 3)); return { dim: [s, s, Math.max(2, q + 1)], has: (x, y) => !(x >= q && x < s - q && y >= q && y < s - q) }; },
  cross: (s) => { const q = Math.max(1, Math.floor(s / 3)); const mid = (v) => v >= q && v < s - q; return { dim: [s, s, s], has: (x, y, z) => (mid(x) && mid(y)) || (mid(y) && mid(z)) || (mid(x) && mid(z)) }; },
  prism: (s) => { const h = Math.ceil(s / 2); return { dim: [s, h, Math.max(3, s - 1)], has: (x, y) => x >= y && x <= s - 1 - y }; },
  holedTri: (s) => { s = Math.max(7, s); const h = Math.ceil(s / 2); return { dim: [s, h, Math.max(3, s - 2)], has: (x, y) => x >= y && x <= s - 1 - y && !(y >= 1 && y <= h - 3 && x >= y + 2 && x <= s - 3 - y) }; },
  diamond: (s) => { s = s | 1; const c = (s - 1) / 2; return { dim: [s, s, s], has: (x, y, z) => Math.abs(x - c) + Math.abs(y - c) + Math.abs(z - c) <= c * 1.45 }; },
  donut: (s) => { const c = (s - 1) / 2; return { dim: [s, s, Math.max(3, Math.floor(s / 3))], has: (x, y) => { const r = Math.hypot(x - c, y - c); return r <= c + 0.5 && r >= c * 0.45; } }; },
  hexPrism: (s) => { const c = (s - 1) / 2; return { dim: [s, s, Math.max(3, s - 2)], has: (x, y) => { const dx = Math.abs(x - c), dy = Math.abs(y - c); return dy <= c * 0.9 && dx + dy * 0.58 <= c + 0.3; } }; },
  tunnel: (s) => { const q = Math.max(1, Math.floor(s / 3)); return { dim: [s, s, s], has: (x, y) => !(x >= q && x < s - q && y >= q && y < s - q) }; },
  tower: (s) => ({ dim: [s, s + 2, s], has: (x, y, z) => y < 2 || (x >= 1 && x < s - 1 && z >= 1 && z < s - 1) }),
};
const ROTA = ['ell', 'prism', 'plus', 'ziggurat', 'donut', 'tee', 'diamond', 'steps', 'ring', 'hexPrism', 'tunnel', 'cross', 'holedTri', 'tower', 'box'];

/* ---------------- level generator: reverse construction = always solvable; difficulty grows every level ---------------- */
function lvlInfo(i) {
  const hard = i % 25 === 24 ? 'SUPER HARD' : i % 10 === 9 ? 'HARD' : '', hb = hard === 'SUPER HARD' ? 2 : hard ? 1 : 0;
  const s = Math.min(14, 3 + Math.floor(i / 4) + hb); // grows to 13x13x13 like the competitor's late stages // 3x3 for lv1-6, 4 for 7-12, ... up to 8
  let shape;
  if (i === 0) shape = SHAPES.box(3, 3, 3);
  else if (i === 1) shape = SHAPES.box(3, 4, 3);
  else if (i === 2) shape = SHAPES.box(4, 3, 4);
  else { const nm = ROTA[(i - 3 + Math.floor(i / 10) * 3) % ROTA.length]; shape = nm === 'box' ? SHAPES.box(s, s + (i % 3 === 0 ? 1 : 0), s) : SHAPES[nm](Math.max(4, s)); shape.nm = nm; }
  const d = i + hb * 8; // difficulty index
  return { hard, shape, shapeName: shape.nm, fill: Math.min(0.98, 0.88 + d * 0.004), maxLen: Math.min(24, 7 + Math.floor(d / 1.2)), turn: Math.min(0.75, 0.42 + d * 0.01), wrap: Math.min(0.95, 0.5 + d * 0.02), grow: Math.min(30, 8 + Math.floor(d / 1)), pick: Math.min(8, 2 + Math.floor(d / 3)) };
}
function setShape(sh) { DIM = sh.dim; SOLID = new Set(); for (let x = 0; x < DIM[0]; x++) for (let y = 0; y < DIM[1]; y++) for (let z = 0; z < DIM[2]; z++) if (sh.has(x, y, z)) SOLID.add(x + ',' + y + ',' + z); }
function genOnce(L, seed) { let tb_cap = 8; const laneCnt = new Map();
  const rand = rng(seed), occ = new Map(), tubes = [], cells = allCells(), total = cells.length;
  for (let a = 0; a < total * 30 && occ.size < total * L.fill; a++) {
    // pick the free cell that blocks the most existing lanes: deeper chains of 'this one first' = harder puzzle
    let c = null, cb = -1; for (let q = 0; q < L.pick; q++) { const cc = cells[Math.floor(rand() * cells.length)], kk = ckey(cc.p, cc.n); if (occ.has(kk)) continue; const v = (laneCnt.get(kk) || 0) + rand() * 0.5; if (v > cb) { cb = v; c = cc; } } if (!c) continue;
    const ts = tangents(c.n), t = ts[Math.floor(rand() * ts.length)];
    const ln = lane(c, t); if (!ln || ln.some(k => occ.has(k))) continue; // exit lane must be clear of everything placed before
    const body = [{ p: c.p, n: c.n }], used = new Set([ckey(c.p, c.n), ...ln]); let cur = { p: c.p, n: c.n, t: neg(t) };
    const r0 = rand(), want = r0 < 0.3 ? 2 + Math.floor(rand() * 2) : r0 < 0.65 ? 3 + Math.floor(rand() * 4) : 6 + Math.floor(rand() * (L.maxLen - 5)); tb_cap = r0 < 0.3 ? 3 : r0 < 0.65 ? 8 : L.grow + 6;
    for (let k = 1; k < want; k++) { const side = tangents(cur.n).filter(x => !(x[0] === -cur.t[0] && x[1] === -cur.t[1] && x[2] === -cur.t[2]) && aid(x) !== aid(cur.t));
      const pick = k === 1 ? [cur.t] : rand() < L.turn ? [...side.sort(() => rand() - 0.5), cur.t] : [cur.t, ...side.sort(() => rand() - 0.5)]; /* cell behind the head is always straight: the arrow shows exactly where it flies */ let ok = false;
      for (const dd of pick) { const nx = step(cur.p, cur.n, dd); if (k > 1 && aid(nx.n) !== aid(cur.n) && rand() > L.wrap) continue; const kk = ckey(nx.p, nx.n); if (occ.has(kk) || used.has(kk)) continue; body.push({ p: nx.p, n: nx.n }); used.add(kk); cur = nx; ok = true; break; }
      if (!ok) break; }
    if (body.length < 2) continue;
    ln.forEach(k => laneCnt.set(k, (laneCnt.get(k) || 0) + 1)); body.forEach(b => occ.set(ckey(b.p, b.n), tubes.length)); tubes.push({ cells: body, t, head: c, col: NEON[Math.floor(rand() * NEON.length)], gone: false, cap: tb_cap });
  }
  tubes.forEach(tb => tb.laneKeys = lane(tb.head, tb.t));
  // fill the gaps: grow tails into free neighbour cells so tubes run long and tight against each other.
  // A cell may join tube i only if no tube placed AFTER i (removed before it) needs to fly over that cell.
  const laneBy = new Map(); tubes.forEach((tb, i) => tb.laneKeys.forEach(k => { if (!laneBy.has(k)) laneBy.set(k, []); laneBy.get(k).push(i); }));
  for (let pass = 0, moved = true; (moved || pass < 31) && pass < 60; pass++) { moved = false; const late = pass >= 30; // late passes fill every last gap
    for (let i = 0; i < tubes.length; i++) { const tb = tubes[i]; if (!late && tb.cells.length >= tb.cap) continue; const tail = tb.cells[tb.cells.length - 1], own = new Set(tb.laneKeys);
      const dirs = tangents(tail.n).sort(() => rand() - 0.5);
      for (const dd of dirs) { const nx = step(tail.p, tail.n, dd), kk = ckey(nx.p, nx.n); if (occ.has(kk) || own.has(kk)) continue; const lb = laneBy.get(kk); if (lb && lb.some(j => j > i)) continue;
        tb.cells.push({ p: nx.p, n: nx.n }); occ.set(kk, i); moved = true; break; } } }
  return { tubes, occ, cover: occ.size / total };
}
// depth = moves in the longest chain of tubes that must leave before another: the real difficulty
function depthOf(G0) { const memo = new Map(); const dep = (i) => { if (memo.has(i)) return memo.get(i); memo.set(i, 1); let m = 1; for (const k of G0.tubes[i].laneKeys) { const o = G0.occ.get(k); if (o !== undefined && o !== i) m = Math.max(m, 1 + dep(o)); } memo.set(i, m); return m; }; let m = 0; G0.tubes.forEach((_, i) => m = Math.max(m, dep(i))); return m; }
function growShape(L, g) { const d = L.shape.dim, nm = L.shapeName; L.shape = nm && nm !== 'box' ? SHAPES[nm](Math.min(14, d[0] + 1)) : SHAPES.box(...d.map((v, k) => Math.min(14, v + (k === g % 3 ? 1 : 0)))); setShape(L.shape); }
const targetTubes = (i, L) => Math.min(330, Math.round(13 + i * 2.6 + (L.hard === 'SUPER HARD' ? 40 : L.hard ? 20 : 0))); // more tubes every single level
function makeLevel(i) {
  const L = lvlInfo(i); setShape(L.shape);
  const big = () => { const n = allCells().length; if (n > 900) { L.grow = Math.min(L.grow, 6); L.maxLen = Math.min(L.maxLen, 6); } else if (n > 450) { L.grow = Math.min(L.grow, 9); L.maxLen = Math.min(L.maxLen, 8); } }; // big boards: many medium arrows, like the competitor's late stages
  const need = Math.min(1150, 50 + i * 12 + (L.hard ? 90 : 0));
  for (let g = 0; allCells().length < need * 0.9 && g < 6; g++) growShape(L, g);
  big(); const T = targetTubes(i, L); let best = null, bs = -1;
  for (let tries = 0; tries < 4; tries++) {
    const nc = allCells().length > 500 ? 2 : allCells().length > 250 ? 3 : 6; for (let k = 0; k < nc; k++) { const g = genOnce(L, i * 977 + 13 + k * 7919 + tries * 31), sc = Math.min(g.tubes.length, T) * 1.5 + g.cover * 20 + depthOf(g) * 4; if (sc > bs) { bs = sc; best = { g, dim: DIM, solid: SOLID }; } }
    if (best.g.tubes.length >= T || Math.max(...DIM) >= 14) break; growShape(L, tries); bs = -1; best = null;
    for (let k = 0; k < 1; k++) {} }
  if (!best) { const g = genOnce(L, i * 977 + 13); best = { g, dim: DIM, solid: SOLID }; }
  DIM = best.dim; SOLID = best.solid; return { ...L, dim: DIM, solid: SOLID, ...best.g };
}
const blockers = (L, tb) => { const out = []; for (const k of tb.laneKeys) { const o = L.occ.get(k); if (o !== undefined && !L.tubes[o].gone) out.push(o); } return out; };

/* ---------------- 3D build: rounded dark-glass voxels (one InstancedMesh), fat neon tubes that cast real shadows ---------------- */
const cubeG = new THREE.Group(); scene.add(cubeG); let tubeMeshes = [];
const LIFT = 0.1, TR = 0.1; let BIG = false; // big boards: no halo tubes, lighter geometry
const center = () => [(DIM[0] - 1) / 2, (DIM[1] - 1) / 2, (DIM[2] - 1) / 2];
const cellPos = (c, lift = LIFT) => { const ce = center(); return new THREE.Vector3(c.p[0] - ce[0] + c.n[0] * (0.5 + lift), c.p[1] - ce[1] + c.n[1] * (0.5 + lift), c.p[2] - ce[2] + c.n[2] * (0.5 + lift)); };
function cornerPt(a, b) { const pa = cellPos(a), pb = cellPos(b), na = new THREE.Vector3(...a.n), d = pb.clone().sub(pa); return pa.clone().add(d.sub(na.multiplyScalar(d.dot(na)))); }
function tubePath(tb) { const pts = []; const cs = tb.cells.slice().reverse(); // tail -> head
  cs.forEach((c, k) => { if (k > 0 && aid(cs[k - 1].n) !== aid(c.n)) pts.push(cornerPt(cs[k - 1], c)); pts.push(cellPos(c)); }); return pts; }
function polyCurve(pts, r = 0.24) { const cp = new THREE.CurvePath(); let from = pts[0];
  for (let k = 1; k < pts.length; k++) { const p = pts[k], nx = pts[k + 1];
    if (nx) { const d1 = p.clone().sub(pts[k - 1]), d2 = nx.clone().sub(p); if (d1.lengthSq() > 1e-6 && d2.lengthSq() > 1e-6 && d1.clone().normalize().dot(d2.clone().normalize()) < 0.99) {
      const rr = Math.min(r, d1.length() * 0.5, d2.length() * 0.5), a = p.clone().sub(d1.normalize().multiplyScalar(rr)), b = p.clone().add(d2.normalize().multiplyScalar(rr));
      if (from.distanceToSquared(a) > 1e-6) cp.add(new THREE.LineCurve3(from, a)); cp.add(new THREE.QuadraticBezierCurve3(a, p.clone(), b)); from = b; continue; } }
    if (from.distanceToSquared(p) > 1e-6) cp.add(new THREE.LineCurve3(from, p)); from = p; }
  if (!cp.curves.length) cp.add(new THREE.LineCurve3(pts[0], pts[pts.length - 1].clone().add(new THREE.Vector3(0, 0, 1e-3)))); return cp; }
const tubeMat = {}, haloMat = {};
function mats(col) { if (!tubeMat[col]) { const c = new THREE.Color(col);
  tubeMat[col] = new THREE.MeshStandardMaterial({ color: new THREE.Color(0xffffff).lerp(c, 0.6), emissive: new THREE.Color(0xffffff).lerp(c, 0.82), emissiveIntensity: 0.9, roughness: 0.2, metalness: 0, toneMapped: false });
  haloMat[col] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending }); } return [tubeMat[col], haloMat[col]]; }
const arrowShape = new THREE.Shape(); arrowShape.moveTo(0.3, 0); arrowShape.lineTo(-0.08, 0.27); arrowShape.lineTo(-0.02, 0); arrowShape.lineTo(-0.08, -0.27); arrowShape.closePath();
const headGeo = new THREE.ExtrudeGeometry(arrowShape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 4 }).translate(0, 0, -0.05), capGeo = new THREE.SphereGeometry(TR, 16, 10);
const mB = new THREE.Matrix4(), vN = new THREE.Vector3(), vS = new THREE.Vector3();
function buildTube(tb, pts, segs, nrm) { const g = new THREE.Group(), [tm, hm] = mats(tb.col), curve = polyCurve(pts), S = segs || Math.max(12, pts.length * 10);
  const core = new THREE.Mesh(new THREE.TubeGeometry(curve, S, TR, 10, false), tm); core.castShadow = true; g.add(core);
  if (QUALITY > 0 && !BIG) g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, S, TR * 2.1, 8, false), hm));
  const last = pts[pts.length - 1], dir = tb.t ? new THREE.Vector3(...tb.t) : curve.getTangentAt(1).normalize(), n = vN.set(...(nrm || tb.head.n));
  const head = new THREE.Mesh(headGeo, tm); head.castShadow = true; mB.makeBasis(dir, vS.crossVectors(n, dir).normalize(), n); head.quaternion.setFromRotationMatrix(mB); head.position.copy(last).add(dir.clone().multiplyScalar(0.04)); g.add(head);
  const cap = new THREE.Mesh(capGeo, tm); cap.position.copy(pts[0]); cap.castShadow = true; g.add(cap); return g; }
const tileTex = canvasTex(128, 128, (g, w) => { g.clearRect(0, 0, w, w); const r = 22; const rr = (x, y, s) => { g.beginPath(); g.roundRect(x, y, s, s, r); };
  g.fillStyle = 'rgba(255,255,255,.22)'; rr(10, 10, 108); g.fill(); g.lineWidth = 7; g.strokeStyle = 'rgba(255,255,255,1)'; g.shadowColor = '#fff'; g.shadowBlur = 12; rr(12, 12, 104); g.stroke(); });
const tileGeo = new THREE.PlaneGeometry(0.88, 0.88), tileMat = new THREE.MeshBasicMaterial({ map: tileTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 });
let tiles = null, tileIdx = new Map(), tileCol = [];
const ringGeo = new THREE.RingGeometry(0.2, 0.32, 40), cT = new THREE.Color();
function lightCells(tb) { const col = new THREE.Color(tb.col), ids = tb.cells.map(c => tileIdx.get(ckey(c.p, c.n))).filter(v => v !== undefined);
  tween(700, (p) => { ids.forEach((id, k) => { const q = Math.min(1, Math.max(0, p * 1.6 - k * 0.05)); cT.setRGB(1, 1, 1).multiplyScalar(1.6 * (1 - q)).add(col.clone().multiplyScalar(0.7 * q)); tileCol[id] = cT.clone(); tiles.setColorAt(id, cT); }); tiles.instanceColor.needsUpdate = true; }, { e: 'out' }); }
function shockwave(localPos, dir, col) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
  m.position.copy(localPos); m.lookAt(localPos.clone().add(dir)); cubeG.add(m); tween(520, (p) => { m.scale.setScalar(1 + p * 4); m.material.opacity = 1 - p; }, { done: () => { cubeG.remove(m); m.material.dispose(); } }); }
function finaleWave() { if (!tiles) return; const n = tiles.count, pos = new THREE.Vector3(), m4 = new THREE.Matrix4(), d = [];
  for (let k = 0; k < n; k++) { tiles.getMatrixAt(k, m4); pos.setFromMatrixPosition(m4); d.push(pos.y + pos.x * 0.3); } const lo = Math.min(...d), hi = Math.max(...d);
  tween(1500, (p) => { for (let k = 0; k < n; k++) { const f = (d[k] - lo) / (hi - lo + 1e-3), w = Math.max(0, 1 - Math.abs(p * 1.4 - 0.2 - f) * 5); cT.setHSL((f * 0.8 + p) % 1, 1, 0.5).multiplyScalar(0.8 + w * 2.2); tiles.setColorAt(k, cT); } tiles.instanceColor.needsUpdate = true; }, { e: 'lin' }); }
const voxGeo = new RoundedBoxGeometry(0.95, 0.95, 0.95, 3, 0.11);
const voxMat = new THREE.MeshPhysicalMaterial({ color: 0x1b1446, roughness: 0.32, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.6, sheenColor: new THREE.Color(0x6a4cff), sheenRoughness: 0.5 });
function buildLevel(L) {
  cubeG.traverse(o => { if (o.geometry && o.geometry !== voxGeo && o.geometry !== tileGeo && o.geometry !== ringGeo && o.geometry !== headGeo && o.geometry !== capGeo) o.geometry.dispose(); }); cubeG.clear(); tubeMeshes = [];
  DIM = L.dim; SOLID = L.solid; const ce = center(), list = [...SOLID].map(k => k.split(',').map(Number)).filter(p => AX.some(n => !solid(add3(p, n))));
  const vox = new THREE.InstancedMesh(voxGeo, voxMat, list.length), m4 = new THREE.Matrix4(); list.forEach((p, k) => { m4.makeTranslation(p[0] - ce[0], p[1] - ce[1], p[2] - ce[2]); vox.setMatrixAt(k, m4); });
  vox.receiveShadow = true; vox.castShadow = true; cubeG.add(vox);
  const cells = allCells(); tiles = new THREE.InstancedMesh(tileGeo, tileMat, cells.length); tileIdx = new Map(); tileCol = []; const zq = new THREE.Vector3(0, 0, 1), qq = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  cells.forEach((c, k) => { qq.setFromUnitVectors(zq, new THREE.Vector3(...c.n)); m4.compose(cellPos(c, -0.018), qq, one); tiles.setMatrixAt(k, m4); tiles.setColorAt(k, cT.setRGB(0.05, 0.04, 0.12)); tileIdx.set(ckey(c.p, c.n), k); });
  tiles.frustumCulled = false; cubeG.add(tiles);
  BIG = L.tubes.length > 110;
  L.tubes.forEach((tb, i) => { if (G.tubeCols) tb.col = G.tubeCols[(i * 7 + (tb.head.p[0] + tb.head.p[1] + tb.head.p[2])) % 2]; const m = buildTube(tb, tubePath(tb)); m.userData.i = i; cubeG.add(m); tubeMeshes[i] = m; });
  const R = Math.hypot(...DIM) * 0.5 + 1, sc = key.shadow.camera; sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = 40; sc.updateProjectionMatrix();
  cubeG.scale.setScalar(0.01); tween(650, (p) => cubeG.scale.setScalar(Math.max(0.01, p)), { e: 'back' }); fitCam();
}
function fitCam() { const s = Math.hypot(...DIM) * 0.5, need = s / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.min(1, camera.aspect) * 1.12; camera.position.set(0, 0.2, (need + 1.2) / ZOOM); camera.lookAt(0, -0.2, 0); }
// pinch / wheel zoom, like the competitor (big boards need it)
let ZOOM = 1; const pts0 = new Map(); let pinch0 = 0, zoom0 = 1;
function setZoom(z) { ZOOM = Math.max(0.8, Math.min(2.6, z)); fitCam(); }
addEventListener('wheel', (e) => { if (!G.over) setZoom(ZOOM * (e.deltaY < 0 ? 1.1 : 0.91)); }, { passive: true });

/* ---------------- a new neon colourway every level: backdrop glow, cube glass, HUD accent ---------------- */
// Monochrome glow worlds (like the rhythm-tile reference): one hue per level, bright sky, silhouette scenery, smooth cross-fade.
// NEON SPACE worlds (Hello's reference): deep glowing gradient, faint perspective grid, bokeh, sparkles, light streaks.
// Each level gets its own colour pair; tubes glow in the two neon colours of the level.
const WORLDS = [[318, 190], [270, 330], [222, 300], [190, 48], [300, 160], [250, 20], [340, 210], [200, 280]];
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
let bgCv = null, bgCtx = null, bgT = null, curBg = null, worldURL = '';
function drawWorld(g, w, h, H, H2, seed) { const R = rng(seed);
  const bgG = g.createLinearGradient(0, 0, 0, h); bgG.addColorStop(0, hsl(H, 75, 16)); bgG.addColorStop(0.45, hsl(H, 85, 36)); bgG.addColorStop(1, hsl(H, 70, 12)); g.fillStyle = bgG; g.fillRect(0, 0, w, h);
  const blob = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  blob(w * 0.5, h * 0.45, w * 0.75, hsl(H, 95, 60, 0.45)); blob(w * 0.12, h * 0.2, w * 0.5, hsl(H2, 95, 55, 0.22)); blob(w * 0.92, h * 0.75, w * 0.55, hsl(H2, 95, 55, 0.2));
  // perspective grid floor + back wall grid
  g.strokeStyle = hsl(H, 100, 80, 0.16); g.lineWidth = 1.5; const hz = h * 0.58;
  for (let k = -14; k <= 14; k++) { g.beginPath(); g.moveTo(w / 2 + k * 14, hz); g.lineTo(w / 2 + k * w * 0.16, h); g.stroke(); }
  for (let k = 0; k < 12; k++) { const y = hz + (h - hz) * Math.pow(k / 11, 1.8); g.globalAlpha = 0.5 + k / 24; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.globalAlpha = 1;
  g.strokeStyle = hsl(H, 100, 80, 0.06); for (let x = 0; x < w; x += 36) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, hz); g.stroke(); } for (let y = 0; y < hz; y += 36) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  // bokeh + sparkles
  for (let k = 0; k < 26; k++) blob(R() * w, R() * h, 6 + R() * 26, hsl(R() < 0.5 ? H : H2, 100, 75, 0.25 + R() * 0.3));
  for (let k = 0; k < 70; k++) { g.fillStyle = `rgba(255,255,255,${0.3 + R() * 0.7})`; g.fillRect(R() * w, R() * h, 1.5, 1.5); }
  g.fillStyle = '#fff'; for (let k = 0; k < 7; k++) { const x = R() * w, y = R() * h, s = 4 + R() * 8; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(x, y - s); g.quadraticCurveTo(x, y, x + s, y); g.quadraticCurveTo(x, y, x, y + s); g.quadraticCurveTo(x, y, x - s, y); g.quadraticCurveTo(x, y, x, y - s); g.fill(); } g.globalAlpha = 1;
}
function veil(src) { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.drawImage(src, 0, 0);
  const w = c.width, h = c.height, r = g.createRadialGradient(w / 2, h * 0.47, w * 0.38, w / 2, h * 0.5, h * 0.75); r.addColorStop(0, 'rgba(6,0,20,0)'); r.addColorStop(0.6, 'rgba(6,0,20,.35)'); r.addColorStop(1, 'rgba(6,0,20,.8)'); g.fillStyle = r; g.fillRect(0, 0, w, h); return c; }
const fxScene = new THREE.Scene(), fxCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
// background colour never sits still: the whole world slowly cycles through a list of neon hues
const bgMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { map: { value: null }, rep: { value: new THREE.Vector2(1, 1) }, off: { value: new THREE.Vector2() }, hue: { value: 0 } },
  vertexShader: 'varying vec2 vUv; uniform vec2 rep; uniform vec2 off; void main(){ vUv=uv*rep+off; gl_Position=vec4(position.xy,0.999,1.0); }',
  fragmentShader: 'uniform sampler2D map; uniform float hue; varying vec2 vUv; vec3 hr(vec3 c,float a){ const vec3 k=vec3(0.57735); float ca=cos(a); return c*ca+cross(k,c)*sin(a)+k*dot(k,c)*(1.0-ca); } void main(){ vec3 c=texture2D(map,vUv).rgb; gl_FragColor=vec4(max(hr(c,hue),0.0),1.0);\n#include <colorspace_fragment>\n}' });
const bgQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat); bgQuad.renderOrder = -20; fxScene.add(bgQuad);
function fitBg() { const r = bgMat.uniforms.rep.value, o = bgMat.uniforms.off.value, a = (host.clientWidth || innerWidth) / (host.clientHeight || innerHeight), ta = 540 / 960; r.set(1, 1); o.set(0, 0);
  if (a < ta) { r.x = a / ta; o.x = (1 - r.x) / 2; } else { r.y = ta / a; o.y = (1 - r.y) / 2; } }
addEventListener('resize', fitBg);
// living background: twinkling stars + slowly rising bokeh, drawn in camera space behind the cube (one draw call)
const FX = (() => { const n = LOWEND ? 90 : 160, pos = new Float32Array(n * 3), ph = new Float32Array(n), sz = new Float32Array(n), kind = new Float32Array(n);
  for (let k = 0; k < n; k++) { pos[k * 3] = (Math.random() - 0.5) * 2; pos[k * 3 + 1] = Math.random() * 2 - 1; pos[k * 3 + 2] = 0; ph[k] = Math.random() * 6.28; kind[k] = k % 4 === 0 ? 1 : 0; sz[k] = kind[k] ? 18 + Math.random() * 34 : 3 + Math.random() * 5; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('ph', new THREE.BufferAttribute(ph, 1)); g.setAttribute('sz', new THREE.BufferAttribute(sz, 1)); g.setAttribute('kind', new THREE.BufferAttribute(kind, 1));
  const m = new THREE.ShaderMaterial({ transparent: false, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, c1: { value: new THREE.Color(0xff4fd8) }, c2: { value: new THREE.Color(0x22e4ff) }, asp: { value: 0.5 }, pr: { value: 1 } },
    vertexShader: 'attribute float ph; attribute float sz; attribute float kind; uniform float t; uniform float asp; uniform float pr; varying float vA; varying float vK; varying float vP; void main(){ vec3 p=position; vK=kind; vP=ph; if(kind>0.5){ p.y=mod(p.y+1.0+t*0.012*(0.6+fract(ph)),2.0)-1.0; p.x+=sin(t*0.3+ph)*0.03; vA=0.16+0.1*sin(t*0.8+ph); gl_PointSize=sz*pr; } else { float r=fract(t*0.035*(0.5+fract(ph*7.0))+fract(ph*3.1)); float a=ph*6.0; float d=r*r*1.7; p.xy=vec2(cos(a),sin(a))*d*vec2(1.0,1.15)+vec2(0.0,0.05); vA=smoothstep(0.0,0.25,r)*(0.55+0.45*sin(t*3.0+ph*9.0)); gl_PointSize=sz*pr*(0.4+r*1.6); } gl_Position=vec4(p.xy,0.999,1.0); }',
    fragmentShader: 'uniform vec3 c1; uniform vec3 c2; varying float vA; varying float vK; varying float vP; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); vec3 col=mix(c1,c2,step(3.14,vP)); float a; if(vK>0.5){ a=smoothstep(0.5,0.0,r); col=mix(col,vec3(1.0),0.2);} else { float cross=max(0.0,1.0-abs(d.x)*14.0)*max(0.0,1.0-abs(d.y)*2.2)+max(0.0,1.0-abs(d.y)*14.0)*max(0.0,1.0-abs(d.x)*2.2); a=max(smoothstep(0.22,0.0,r),cross*0.9); col=mix(col,vec3(1.0),0.7);} gl_FragColor=vec4(col*a*vA,1.0); }' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = -10; fxScene.add(pts); return { pts, m }; })();
const SHOOT = (() => { const n = 3, pos = new Float32Array(n * 6), col = new Float32Array(n * 6), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.LineBasicMaterial({ vertexColors: true, transparent: false, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false }); const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.renderOrder = -5; fxScene.add(l);
  const st = [...Array(n)].map((_, k) => ({ t0: k * 2.7 + Math.random() * 3, x: 0, y: 0, vx: 0, vy: 0, dur: 1 }));
  return (t) => { st.forEach((s, k) => { let p = (t - s.t0) / s.dur; if (p > 1 || p < 0) { if (p > 1) { s.t0 = t + 1.5 + Math.random() * 5; s.x = -1.2 + Math.random() * 1.6; s.y = 0.4 + Math.random() * 0.7; const a = -0.35 - Math.random() * 0.3; s.vx = Math.cos(a) * 2.2; s.vy = Math.sin(a) * 2.2; s.dur = 0.9 + Math.random() * 0.6; } p = -1; }
      const on = p >= 0, hx = s.x + s.vx * p * s.dur, hy = s.y + s.vy * p * s.dur, L = 0.28; pos.set([hx, hy, -0.5, hx - s.vx / 2.2 * L, hy - s.vy / 2.2 * L, -0.5], k * 6); const b = on ? Math.sin(p * Math.PI) : 0; col.set([b, b, b, 0, 0, 0], k * 6); });
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; }; })();
SHOOT.lineCam = true;
function themeOf(i) { const [H, H2] = WORLDS[i % WORLDS.length]; return { H, H2, seed: i * 31 + 7 }; }
function applyTheme(i, instant) { const T = themeOf(i); if (!bgCv) { bgCv = document.createElement('canvas'); bgCv.width = 540; bgCv.height = 960; bgCtx = bgCv.getContext('2d'); bgT = new THREE.CanvasTexture(bgCv); bgT.colorSpace = THREE.SRGBColorSpace; scene.background = null; bgMat.uniforms.map.value = bgT; fitBg(); }
  const next = document.createElement('canvas'); next.width = 540; next.height = 960; drawWorld(next.getContext('2d'), 540, 960, T.H, T.H2, T.seed);
  worldURL = next.toDataURL('image/jpeg', 0.82); document.documentElement.style.setProperty('--world', `url(${worldURL})`);
  const prev = curBg; curBg = veil(next); const nx = curBg;
  if (!prev || instant) { bgCtx.drawImage(nx, 0, 0); bgT.needsUpdate = true; } else tween(1200, (p) => { bgCtx.globalAlpha = 1; bgCtx.drawImage(prev, 0, 0); bgCtx.globalAlpha = p; bgCtx.drawImage(nx, 0, 0); bgCtx.globalAlpha = 1; bgT.needsUpdate = true; }, { e: 'inout' });
  voxMat.color.setStyle(hsl(268, 40, 22)); voxMat.sheenColor.setStyle(hsl(T.H, 90, 70));
  FX.m.uniforms.c1.value.setStyle(hsl(T.H, 100, 70)); FX.m.uniforms.c2.value.setStyle(hsl(T.H2, 100, 70));
  G.tubeCols = [new THREE.Color().setStyle(hsl(T.H, 100, 62)).getHex(), new THREE.Color().setStyle(hsl(T.H2, 100, 58)).getHex()];
  const R = document.documentElement.style; R.setProperty('--acc', hsl(T.H, 95, 62)); R.setProperty('--acc2', hsl(T.H2, 95, 60)); R.setProperty('--bg1', hsl(T.H, 75, 40)); R.setProperty('--bg2', hsl(T.H, 85, 14)); }

/* ---------------- interaction: drag to rotate, tap to unplug ---------------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let drag = null, spinV = { x: 0, y: 0 };
renderer.domElement.addEventListener('pointerdown', (e) => { pts0.set(e.pointerId, [e.clientX, e.clientY]); if (pts0.size === 2) { const [a, b] = [...pts0.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = ZOOM; drag = null; return; } Snd.ac(); drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() }; });
addEventListener('pointermove', (e) => { if (pts0.has(e.pointerId)) pts0.set(e.pointerId, [e.clientX, e.clientY]); if (pts0.size === 2 && pinch0) { const [a, b] = [...pts0.values()]; setZoom(zoom0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0); return; } if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; rotateBy(dx * 0.008, dy * 0.008); spinV = { x: dx * 0.008, y: dy * 0.008 }; });
addEventListener('pointercancel', (e) => { pts0.delete(e.pointerId); if (pts0.size < 2) pinch0 = 0; });
addEventListener('pointerup', (e) => { pts0.delete(e.pointerId); if (pinch0) { if (pts0.size < 2) pinch0 = 0; drag = null; return; } if (!drag) return; const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy); drag = null; if (moved < 8) { spinV = { x: 0, y: 0 }; tapAt(e); } });
const qTmp = new THREE.Quaternion(), axY = new THREE.Vector3(0, 1, 0), axX = new THREE.Vector3(1, 0, 0);
function rotateBy(dx, dy) { qTmp.setFromAxisAngle(axY, dx); cubeG.quaternion.premultiply(qTmp); qTmp.setFromAxisAngle(axX, dy); cubeG.quaternion.premultiply(qTmp); }
function tapAt(e) { if (G.over || G.hintPick) {} if (G.over) return; const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
  const live = tubeMeshes.filter((m, i) => m && !G.L.tubes[i].gone); ray.params.Line = { threshold: 0.1 }; const hs = ray.intersectObjects(live, true); if (!hs.length) return; let o = hs[0].object; while (o && o.userData.i === undefined) o = o.parent; if (o) tap(o.userData.i); }

/* ---------------- game logic ---------------- */
const G = { idx: 0, L: null, over: true, hearts: 3, moving: 0, zap: false, combo: 0, last: 0 };
function tap(i) { const L = G.L, tb = L.tubes[i]; if (tb.gone || tb.busy) return;
  if (G.zap) { G.zap = false; Save.d.boost.zap--; Save.d.st.boosts++; Save.save(); refreshBoosts(); unplug(i, true); return; }
  const bl = blockers(L, tb); if (bl.length) { blocked(i, bl[0]); return; } unplug(i, false); }
function unplug(i, zapped) { const L = G.L, tb = L.tubes[i], m = tubeMeshes[i]; tb.gone = true; tb.busy = true; G.moving++; clearRed(); updateHud();
  const now = performance.now(); G.combo = now - G.last < 1400 ? G.combo + 1 : 0; G.last = now; Snd.zap(G.combo);
  callout(G.combo >= 4 ? 'AMAZING' : G.combo >= 1 ? 'PERFECT' : 'GREAT', G.combo >= 1 ? 'x' + (G.combo + 1) : '', G.combo);
  if (G.combo >= 2) { const fx = $('#flashfx'); fx.classList.remove('on'); void fx.offsetWidth; fx.classList.add('on'); const f0 = camera.fov; tween(260, (p) => { camera.fov = f0 - Math.sin(p * Math.PI) * Math.min(4, G.combo); camera.updateProjectionMatrix(); }, { e: 'lin', done: () => { camera.fov = f0; camera.updateProjectionMatrix(); } }); buzz(20 + G.combo * 6); }
  // slide along its own path and shoot out of the cube along the head direction
  const pts = tubePath(tb), lenSeg = pts.length, dir = new THREE.Vector3(...tb.t), head = pts[pts.length - 1].clone(); for (let k = 1; k <= 14; k++) pts.push(head.clone().add(dir.clone().multiplyScalar(k * 0.9)));
  const full = polyCurve(pts), total = full.getLength(), bodyLen = polyCurve(pts.slice(0, lenSeg)).getLength(); cubeG.remove(m);
  let moving = null; const t0 = performance.now(), dur = zapped ? 520 : 560;
  const tick = () => { const p = Math.min(1, (performance.now() - t0) / dur), sh = ease.in(p) * (total - bodyLen); if (moving) { cubeG.remove(moving); moving.traverse(o => o.geometry && o.geometry !== headGeo && o.geometry !== capGeo && o.geometry.dispose()); }
    const n = 14, seg = []; for (let k = 0; k <= n; k++) seg.push(full.getPointAt(Math.min(1, (sh + bodyLen * k / n) / total))); moving = buildTube(tb, seg, 24, tb.head.n); moving.children.forEach(c => { if (c.material.opacity !== undefined && p > 0.6) {} }); cubeG.add(moving);
    if (p < 1) requestAnimationFrame(tick); else { cubeG.remove(moving); G.moving--; checkEnd(); } };
  tick(); buzz(12); lightCells(tb); const ex = cellPos({ p: tb.head.p, n: tb.head.n }).add(dir.clone().multiplyScalar(0.6)); setTimeout(() => { shockwave(ex, dir, tb.col); spark(ex, tb.col); }, 160);
}
function blocked(i, j) { const L = G.L, tb = L.tubes[i], m = tubeMeshes[i]; Snd.nope(); buzz([40, 30, 40]); shake = 0.25;
  // like the competitor: a tube that is still red does not cost a second heart
  if (!tb.red) { tb.red = true; G.hearts--; updateHud(); $('#hearts').classList.remove('hit'); void $('#hearts').offsetWidth; $('#hearts').classList.add('hit'); }
  const red = new THREE.MeshStandardMaterial({ color: 0xff2040, emissive: 0xff2040, emissiveIntensity: 1.2 }); m.children.forEach(c => { if (c.material === mats(tb.col)[0]) c.material = red; });
  const om = tubeMeshes[j], oc = mats(L.tubes[j].col)[0]; om.children.forEach(c => { if (c.material === oc) c.material = red; });
  const d = new THREE.Vector3(...tb.t).multiplyScalar(0.3); tween(320, (p) => m.position.copy(d).multiplyScalar(Math.sin(p * Math.PI)), { e: 'lin', done: () => { m.position.set(0, 0, 0); om.children.forEach(c => { if (c.material === red) c.material = oc; }); } });
  if (G.hearts <= 0) setTimeout(() => { G.failMode = 'hearts'; fail(); }, 450); }
function clearRed() { G.L.tubes.forEach((tb, i) => { if (tb.red && !tb.gone) { tb.red = false; const m = tubeMeshes[i], [tm] = mats(tb.col); m.children.forEach(c => { if (c.material.color && c.material.color.getHex() === 0xff2040) c.material = tm; }); } }); }
function left() { return G.L.tubes.filter(t => !t.gone).length; }
function checkEnd() { if (!G.over && left() === 0 && G.moving === 0) win(); }

/* ---------------- particles ---------------- */
const sparkPool = (() => { const n = 400, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-999), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const o = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex, size: 0.35, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); o.frustumCulled = false; scene.add(o); return { o, p: [], n, i: 0 }; })();
function spark(localPos, col) { const w = cubeG.localToWorld(localPos.clone()); const c = new THREE.Color(col).multiplyScalar(2); for (let k = 0; k < 26; k++) { const a = Math.random() * 6.28, b = Math.random() * 3.14, s = 2 + Math.random() * 4; sparkPool.p[sparkPool.i++ % sparkPool.n] = { x: w.x, y: w.y, z: w.z, vx: Math.cos(a) * Math.sin(b) * s, vy: Math.cos(b) * s, vz: Math.sin(a) * Math.sin(b) * s, life: 0.7, max: 0.7, c }; } }
function stepSparks(dt) { const a = sparkPool.o.geometry.attributes.position, cl = sparkPool.o.geometry.attributes.color; for (let k = 0; k < sparkPool.n; k++) { const p = sparkPool.p[k]; if (!p || p.life <= 0) { a.setXYZ(k, 0, -999, 0); continue; } p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 0.96; p.vy *= 0.96; p.vz *= 0.96; const f = p.life / p.max; a.setXYZ(k, p.x, p.y, p.z); cl.setXYZ(k, p.c.r * f, p.c.g * f, p.c.b * f); } a.needsUpdate = cl.needsUpdate = true; }

/* ---------------- sound (synthwave) ---------------- */
Snd.zap = (combo) => { const f = [523, 587, 659, 784, 880, 1047, 1175, 1319][Math.min(7, combo)]; Snd.tone(f, f * 2, 0.18, 'sawtooth', 0.025); Snd.tone(f * 1.5, f * 1.5, 0.25, 'triangle', 0.04, 0.03); Snd.noise(0.25, 0.04, 3000, 0.4); };

/* ---------------- boosters: icons are real 3D renders of the neon pieces ---------------- */
function snap(build) { const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setSize(220, 220); R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping; const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x443388, 1.6)); const dl = new THREE.DirectionalLight(0xffffff, 2.5); dl.position.set(2, 3, 4); sc.add(dl); const o = build(); sc.add(o); const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); cam.position.set(0, 0, 4.7); R.render(sc, cam); const url = R.domElement.toDataURL(); R.dispose(); R.forceContextLoss(); return url; }
function inked(m, k = 0.06) { const o = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: 0x1c0b45, side: THREE.BackSide })); m.geometry.computeBoundingSphere(); const r = m.geometry.boundingSphere.radius; o.scale.setScalar(1 + k / Math.max(0.2, r)); m.add(o); return m; }
function makeIcons() { try {
  const hint = snap(() => { const g = new THREE.Group();
    const glass = inked(new THREE.Mesh(new THREE.SphereGeometry(0.62, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0xfff3a0, emissive: 0xffc400, emissiveIntensity: 0.75, roughness: 0.15, clearcoat: 1 }))); glass.position.y = 0.28; g.add(glass);
    const neck = inked(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.32, 28), glass.material)); neck.position.y = -0.3; g.add(neck);
    const base = inked(new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.36, 28), new THREE.MeshStandardMaterial({ color: 0x9fb4ff, metalness: 0.6, roughness: 0.3 }))); base.position.y = -0.62; g.add(base);
    for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 8, 28), new THREE.MeshStandardMaterial({ color: 0x5a6cc8, metalness: 0.5, roughness: 0.4 })); r.rotation.x = Math.PI / 2; r.position.y = -0.5 - k * 0.11; g.add(r); }
    const tip = inked(new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 10), new THREE.MeshStandardMaterial({ color: 0x3a3f80 }))); tip.position.y = -0.84; g.add(tip);
    const fil = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 20, Math.PI), new THREE.MeshBasicMaterial({ color: 0xff7a00 })); fil.position.set(0, 0.2, 0.3); g.add(fil);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); hl.scale.set(1, 1.6, 0.5); hl.position.set(-0.3, 0.5, 0.5); hl.rotation.z = 0.5; g.add(hl);
    for (let k = 0; k < 5; k++) { const a = Math.PI * (0.15 + k * 0.175), ray = inked(new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.16, 4, 8), new THREE.MeshBasicMaterial({ color: 0xffe14d })), 0.03); ray.position.set(Math.cos(a) * 0.95, 0.28 + Math.sin(a) * 0.95, 0); ray.rotation.z = a - Math.PI / 2; g.add(ray); }
    g.scale.setScalar(0.92); g.rotation.set(0.1, -0.35, -0.15); return g; });
  const zap = snap(() => { const s = new THREE.Shape(); s.moveTo(0.2, 1.05); s.lineTo(-0.62, -0.08); s.lineTo(-0.06, -0.08); s.lineTo(-0.3, -1.05); s.lineTo(0.62, 0.18); s.lineTo(0.06, 0.18); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 4 }); geo.center();
    const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0xffd23b, emissive: 0xff9d00, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.15, clearcoat: 1 }));
    const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x1c0b45, side: THREE.BackSide })); o.scale.set(1.09, 1.06, 1.25); m.add(o);
    const g = new THREE.Group(); g.add(m); for (let k = 0; k < 3; k++) { const sp = inked(new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshBasicMaterial({ color: 0x9ff6ff })), 0.03); sp.position.set([-0.75, 0.72, 0.55][k], [0.62, -0.5, 0.85][k], 0.2); g.add(sp); }
    g.rotation.set(0.25, -0.45, -0.05); return g; });
  $('.bst[data-b=hint] img').src = hint; $('.bst[data-b=zap] img').src = zap; } catch (e) { console.error(e); } }
function refreshBoosts() { $$('.bst').forEach(b => { const k = b.dataset.b, n = Save.d.boost[k] || 0, bd = b.querySelector('.bdg'); bd.textContent = n || '+'; bd.classList.toggle('add', !n); b.classList.toggle('armed', k === 'zap' && G.zap); }); }
let refillK = 'hint'; const RF = { hint: ['HINT', 'Lights a tube that can slide out right now.'], zap: ['ZAP', 'Blasts any tube off the cube, even a blocked one.'] };
function openRefill(k) { refillK = k; $('#rfT').textContent = 'MORE ' + RF[k][0]; $('#rfTxt').textContent = RF[k][1]; $('#rfImg').src = $('.bst[data-b=' + k + '] img').src; $('#rfBuy').disabled = Save.d.coins < 200; G.over = true; openOver('refill'); }
$('#rfAd').addEventListener('click', async () => { if (!await Ads.rewarded()) return; Save.d.boost[refillK] = (Save.d.boost[refillK] || 0) + 1; Save.save(); closeOver('refill'); G.over = false; refreshBoosts(); });
$('#rfBuy').addEventListener('click', () => { if (Save.d.coins < 200) return; Save.d.coins -= 200; Save.d.boost[refillK] = (Save.d.boost[refillK] || 0) + 3; Save.save(); setCoins(); Snd.coin(); closeOver('refill'); G.over = false; refreshBoosts(); });
$('#rfNo').addEventListener('click', () => { closeOver('refill'); G.over = false; });
$$('.bst').forEach(b => b.addEventListener('click', async () => { if (G.over) return; Snd.tap(); const k = b.dataset.b;
  if (!Save.d.boost[k]) { openRefill(k); return; }
  if (k === 'zap') { G.zap = !G.zap; refreshBoosts(); toast(G.zap ? 'Tap any tube to zap it out' : ''); return; }
  if (k === 'hint') { const i = G.L.tubes.findIndex(t => !t.gone && !blockers(G.L, t).length); if (i < 0) return; Save.d.boost.hint--; Save.save(); refreshBoosts(); Save.d.st.boosts++; const m = tubeMeshes[i], [tm] = mats(G.L.tubes[i].col), hl = new THREE.MeshStandardMaterial({ color: 0xfff27a, emissive: 0xffc400, emissiveIntensity: 1.4 });
    m.children.forEach(c => { if (c.material === tm) c.material = hl; }); tween(2200, (p) => m.scale.setScalar(1 + Math.sin(p * Math.PI * 8) * 0.06), { e: 'lin', done: () => { m.scale.setScalar(1); m.children.forEach(c => { if (c.material === hl) c.material = tm; }); } }); faceTube(i); } }));
function faceTube(i) { const tb = G.L.tubes[i], n = new THREE.Vector3(...tb.head.n).applyQuaternion(cubeG.quaternion); const q = new THREE.Quaternion().setFromUnitVectors(n, new THREE.Vector3(0, 0, 1)); const from = cubeG.quaternion.clone(), to = q.multiply(cubeG.quaternion.clone());
  tween(600, (p) => cubeG.quaternion.slerpQuaternions(from, to, p), { e: 'inout' }); }

/* ---------------- HUD / screens ---------------- */
function burst(el, cols, n, ch) { const r = el.getBoundingClientRect(), z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1, box = $('#confetti');
  for (let k = 0; k < n; k++) { const p = document.createElement('b'); p.className = 'spk'; p.textContent = ch; const a = Math.random() * 6.28, d = 50 + Math.random() * 70;
    p.style.cssText = `left:${(r.left + r.width / 2) / z}px;top:${(r.top + r.height / 2) / z}px;color:${cols[k % cols.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;font-size:${12 + Math.random() * 14}px`; box.appendChild(p); setTimeout(() => p.remove(), 900); } }
function confetti() { const box = $('#confetti'); box.querySelectorAll('i').forEach(e => e.remove()); const cols = ['#ff2bd6', '#22e4ff', '#ffe14d', '#3dff8a', '#a66bff', '#ff7a2b'];
  for (let k = 0; k < 70; k++) { const p = document.createElement('i'); const c = cols[k % cols.length]; p.style.cssText = `left:${Math.random() * 100}%;background:${c};box-shadow:0 0 8px ${c};animation-delay:${Math.random() * .5}s;animation-duration:${1.6 + Math.random() * 1.4}s;--x:${(Math.random() - .5) * 160}px;--r:${Math.random() * 720}deg;width:${4 + Math.random() * 6}px;height:${8 + Math.random() * 10}px`; box.appendChild(p); }
  setTimeout(() => box.querySelectorAll('i').forEach(e => e.remove()), 3500); }
function drawTimer() { const t = Math.max(0, Math.ceil(G.timeLeft)); if (t === G.tShown) return; G.tShown = t; $('#tleft').textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  const low = t <= 10; $('#timer').classList.toggle('low', low); if (low && t > 0 && G.timed && !G.over) { Snd.tone(1200, 1200, 0.05, 'square', 0.025); buzz(10); } }
function tickTimer(dt) { if (!G.timed || G.over || !G.L) return; G.timeLeft -= dt; drawTimer(); if (G.timeLeft <= 0 && !G.moving) timeUp(); }
function timeUp() { if (G.over) return; G.failMode = 'time'; fail(); }
function updateHud() { if (!G.L) return; $('#left').textContent = (G.L.tubes.length - left()) + ' / ' + G.L.tubes.length; $('#pw i').style.width = (100 - left() / G.L.tubes.length * 100) + '%'; $$('#hearts i').forEach((s, k) => { const off = k >= G.hearts; if (off && !s.classList.contains('off')) { s.classList.add('brk'); setTimeout(() => s.classList.remove('brk'), 500); } s.classList.toggle('off', off); }); }
function toast(t) { const el = $('#toast'); el.textContent = t; el.style.opacity = t ? 1 : 0; clearTimeout(toast.h); toast.h = setTimeout(() => el.style.opacity = 0, 1600); }
function callout(t, x, lv = 0) { $$('.callout').forEach(e => e.remove()); const el = document.createElement('div'); el.className = 'callout' + (x ? ' combo' : ' gr') + (t === 'AMAZING' ? ' am' : ''); el.style.fontSize = Math.min(64, 40 + lv * 4) + 'px'; if (x) { el.innerHTML = `<small>${t === 'AMAZING' ? 'AMAZING' : 'COMBO'}</small><b>${x}!</b>`; } else el.textContent = t; $('#ui').appendChild(el); setTimeout(() => el.remove(), 1200); }
function show(id) { $$('.screen').forEach(s => s.classList.toggle('on', s.id === id)); }
const openOver = (id) => $('#' + id).classList.add('on'), closeOver = (id) => $('#' + id).classList.remove('on');
$$('[data-close]').forEach(b => b.addEventListener('click', () => { Snd.tap(); b.closest('.screen').classList.remove('on'); }));
$$('[data-open]').forEach(b => b.addEventListener('click', () => { Snd.tap(); const id = b.dataset.open; ({ ach: renderAch, daily: renderDaily, settings: renderSettings })[id](); openOver(id); }));
function setCoins() { $$('.coinsN').forEach(e => e.textContent = Save.d.coins); }
const ACH = [['first', '⚡', 'Unplug your first sign', () => Save.d.level, 1, 20], ['l10', '🌃', 'Light 10 signs', () => Save.d.level, 10, 60], ['l50', '🏙️', 'Light 50 signs', () => Save.d.level, 50, 250], ['p10', '⭐', 'Clear 10 levels with 3 stars', () => Save.d.st.perfect, 10, 100], ['b10', '🔌', 'Use 10 boosters', () => Save.d.st.boosts, 10, 40]];
function renderAch() { const L = $('#achList'); L.innerHTML = ''; ACH.forEach(([id, ic, nm, v, goal, rew]) => { const cur = Math.min(goal, v()), done = Save.d.ach[id], el = document.createElement('div'); el.className = 'row';
  el.innerHTML = `<span class="ri">${ic}</span><div style="flex:1"><div>${nm}</div><div class="bar"><i style="width:${cur / goal * 100}%"></i></div></div>`; const b = document.createElement('button'); b.className = 'gb sm'; b.textContent = done ? '✓' : cur >= goal ? '+' + rew : cur + '/' + goal; b.disabled = done || cur < goal;
  b.onclick = () => { Save.d.ach[id] = 1; Save.d.coins += rew; Save.save(); Snd.coin(); setCoins(); renderAch(); }; el.appendChild(b); L.appendChild(el); }); }
const DAYS = [['50', () => Save.d.coins += 50], ['💡', () => Save.d.boost.hint++], ['100', () => Save.d.coins += 100], ['⚡', () => Save.d.boost.zap++], ['150', () => Save.d.coins += 150], ['💡💡', () => Save.d.boost.hint += 2], ['300', () => { Save.d.coins += 300; Save.d.boost.zap++; }]];
const todayS = () => { const t = new Date(); return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); };
function renderDaily() { const D = $('#days'); D.innerHTML = ''; const can = Save.d.daily !== todayS(); DAYS.forEach(([v], k) => { const el = document.createElement('div'); el.className = 'dcell' + (k < Save.d.dayIdx ? ' got' : '') + (k === Save.d.dayIdx && can ? ' now' : ''); el.innerHTML = `<small>DAY ${k + 1}</small><b>${v}</b>`; D.appendChild(el); });
  $('#claimDaily').disabled = !can; $('#claimDaily').textContent = can ? 'CLAIM' : 'TOMORROW'; }
$('#claimDaily').addEventListener('click', () => { if (Save.d.daily === todayS()) return; DAYS[Save.d.dayIdx][1](); Save.d.dayIdx = (Save.d.dayIdx + 1) % 7; Save.d.daily = todayS(); Save.save(); Snd.coin(); setCoins(); renderDaily(); $('#dailyDot').style.display = 'none'; });
// cross-promotion: the other Simozin games on Google Play (icons load from Play; letter tile if offline)
const MORE = [['com.glowvine.numberlink.puzzle', 'Glowvine: Number Path Puzzle', 'Connect numbers in order and fill every cell with one path. 5,000 levels.', 'AEecphYT1yZfGxX4Mit-vodVvywCHGk66VkRivX7NbNHRzuSugj5YnmIcsLsLsyeDgyxPVnNsmeO_N24qa7xP_VGOvvKdCeGaOX8'],
  ['com.arrowslide.snakeclear.puzzle', 'Slidevine: Snake Arrow Puzzle', 'Tap long snake arrows off shaped boards. Calm logic puzzles, no timers.', 'AEecphYgHvuqtCmrmFvRE1MtI8kOtWHbnoiGeH73__jeFO0phhTGF3jdCKx8td94z9icqsAegYSEkanMXi10lyXOXBYtfVrKOtcJ'],
  ['com.cablewire.plugpull.puzzle', 'Wirewhirl: Plug Pull Puzzle', 'Pull plugs, untangle cables and light every bulb in this offline wire puzzle.', 'AEecphZq-BmXwwHyaSXEaaNFwVW8N5FTQqwjFC9BEMrQ6hdregsclw396Vz0mzJ-8rEi8slPsTdg0DMXuIqH5OkgXPpQovAiLSE'],
  ['com.linefill.onestroke.puzzle', 'Linewick: One Line Fill', 'Draw one line through every tile. 300 levels with portals, keys and ice.', 'AEecphacM9-se7sUpKckR6b2MTIrSoVq0_NEowxNEoINdakH-9WjtnfWu20b4roccENyTCjYW2F-Bh8BPNZyoJ3MDZlN-ghtSw'],
  ['com.cogwheelhollow.gearmerge', 'Cogwheel Hollow: Gear Merge', 'Merge gears, fill orders and restore the clock tower. Relaxing offline puzzle.', 'AEecphY-l04nGFnA2iQRQpEf-NsDTgWJ6u-rNfoJJc77O8Cg0Q4MGJafp4s8gIqJv85AsKgJOUvotrgPkuqfEbCBJ_BkmoOXrycr'],
  ['com.bothanout.tidyclues', 'Tidy Clues: Room Mystery', 'Tidy cozy rooms, find hidden clues, and solve small mysteries. No timer.', 'AEecphYomkRKN2UYRwim81i3vgJYFXvqVBhuMYjvpCCF2jZO9wdaUe_4dpi8tlZInxMsIfLo5Dm6m40MO4TVHfr4hw884wOKZg']];
function renderMore() { const L = $('#moreList'); L.innerHTML = ''; MORE.forEach(([id, t, d, ic]) => { const el = document.createElement('div'); el.className = 'row gm';
  el.innerHTML = `<img alt="" src="https://play-lh.googleusercontent.com/pcsb/${ic}=s128-rw"><div style="flex:1;min-width:0"><div class="gt">${t}</div><div class="gd">${d}</div></div>`;
  el.querySelector('img').onerror = function () { const g = document.createElement('div'); g.className = 'gi'; g.textContent = t[0]; this.replaceWith(g); };
  const b = document.createElement('button'); b.className = 'gb sm'; b.textContent = 'GET'; b.onclick = () => { Snd.tap(); window.open('https://play.google.com/store/apps/details?id=' + id + '&referrer=utm_source%3Dneonunplug', '_system'); }; el.appendChild(b); L.appendChild(el); }); }
$('#moreBtn').addEventListener('click', () => { Snd.tap(); renderMore(); openOver('more'); });
function renderSettings() { $$('.sw').forEach(s => { s.classList.toggle('on', !!Save.d[s.dataset.k]); s.onclick = () => { Save.d[s.dataset.k] = !Save.d[s.dataset.k]; Save.save(); s.classList.toggle('on'); Snd.tap(); if (s.dataset.k === 'notif') Engage.setEnabled(!!Save.d.notif); if (s.dataset.k === 'music') Save.d.music ? Snd.startMusic() : Snd.stopMusic(); }; }); }
// ---------- home: neon level map (saga path) ----------
const SHP = {};
// a mini 3D preview of an upcoming level's real shape (shown next to its node on the map)
function shapeImg(lv) { const L = lvlInfo(lv), k = (L.shapeName || 'box') + L.shape.dim.join('x'); if (SHP[k]) return SHP[k];
  try { SHP[k] = snap(() => { const d = L.shape.dim, cells = []; for (let x = 0; x < d[0]; x++) for (let y = 0; y < d[1]; y++) for (let z = 0; z < d[2]; z++) if (L.shape.has(x, y, z)) cells.push([x - (d[0] - 1) / 2, y - (d[1] - 1) / 2, z - (d[2] - 1) / 2]);
    const im = new THREE.InstancedMesh(new RoundedBoxGeometry(0.9, 0.9, 0.9, 2, 0.12), new THREE.MeshPhysicalMaterial({ color: 0x3a1e78, roughness: 0.3, clearcoat: 1, emissive: 0xff3fd2, emissiveIntensity: 0.12 }), cells.length), m4 = new THREE.Matrix4();
    cells.forEach((c, i) => { m4.makeTranslation(c[0], c[1], c[2]); im.setMatrixAt(i, m4); }); const g = new THREE.Group(); g.add(im); g.scale.setScalar(2.0 / Math.max(...d)); g.rotation.set(0.5, -0.7, 0); return g; }); } catch (e) { SHP[k] = ''; } return SHP[k]; }
let DECO = null;
function makeDeco() { if (DECO) return DECO; DECO = {}; try {
  const vox = (cells, edge) => { const g = new THREE.Group(), geo = new RoundedBoxGeometry(0.92, 0.92, 0.92, 2, 0.12), m = new THREE.MeshPhysicalMaterial({ color: 0x2a1650, roughness: 0.3, clearcoat: 1, emissive: 0x1a0640 });
    cells.forEach(([x, y, z]) => { const b = new THREE.Mesh(geo, m); b.position.set(x, y, z); g.add(b); const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.94, 0.94, 0.94)), new THREE.LineBasicMaterial({ color: edge })); e.position.copy(b.position); g.add(e); }); return g; };
  const cube = []; for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) cube.push([x - 1, y - 1, z - 1]);
  const pyr = []; for (let y = 0; y < 3; y++) for (let x = y; x < 5 - y; x++) for (let z = y; z < 5 - y; z++) pyr.push([x - 2, y - 1, z - 2]);
  DECO.cube = snap(() => { const g = vox(cube, 0xff4fd8); g.scale.setScalar(0.62); g.rotation.set(0.5, -0.7, 0); return g; });
  DECO.pyr = snap(() => { const g = vox(pyr, 0x22e4ff); g.scale.setScalar(0.42); g.rotation.set(0.45, -0.6, 0); return g; }); } catch (e) {} return DECO; }
function renderMap() { const map = $('#map'), W = map.clientWidth || 360, H = map.clientHeight || 520, cur = Save.d.level, N = 6, top = 56, bot = 60, gap = (H - top - bot) / (N - 1);
  const from = Math.max(0, cur - 1), pts = []; for (let k = 0; k < N; k++) { const lv = from + k; pts.push({ lv, x: W * (0.5 + Math.sin(lv * 1.15) * 0.24), y: H - bot - k * gap }); }
  let d = `M ${pts[0].x} ${pts[0].y + gap * 0.6}`; pts.forEach((p, k) => { const q = k ? pts[k - 1] : { x: p.x, y: p.y + gap * 0.6 }; d += ` C ${q.x} ${q.y - gap * 0.5}, ${p.x} ${p.y + gap * 0.5}, ${p.x} ${p.y}`; }); d += ` C ${pts[N - 1].x} ${pts[N - 1].y - gap * 0.5}, ${W * 0.5} ${-20}, ${W * 0.5} ${-60}`;
  $('#mapPath').setAttribute('viewBox', `0 0 ${W} ${H}`); $('#mapPath').innerHTML = `<path d="${d}" class="pg"/><path d="${d}" class="pc"/>`;
  const nodes = $('#nodes'); nodes.innerHTML = '';
  pts.forEach((p, k) => { const el = document.createElement('div'), st = (Save.d.lvStars || {})[p.lv] || 0;
    el.className = 'node ' + (p.lv < cur ? 'done' : p.lv === cur ? 'cur' : 'lock') + (lvlInfo(p.lv).hard ? ' hardN' : ''); el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    el.innerHTML = p.lv < cur ? `<i class="ck">✓</i><span class="ns">${'★'.repeat(st || 3)}</span>` : p.lv === cur ? `<span class="curT ct">CURRENT</span><b class="ct">${p.lv + 1}</b><span class="newT ct">NEW!</span>` : `<b class="ct">${p.lv + 1}</b><svg class="lk" viewBox="0 0 20 22"><rect x="3" y="9" width="14" height="11" rx="3" fill="#c9b8ff" stroke="#1c0b45" stroke-width="2"/><path d="M6 9V6a4 4 0 0 1 8 0v3" fill="none" stroke="#1c0b45" stroke-width="2.4"/></svg>`;
    if (p.lv === cur) el.onclick = () => $('#playBtn').click(); nodes.appendChild(el);
    if (p.lv > cur && (p.lv + 1) % 5 === 0) { const src = shapeImg(p.lv); if (src) { const box = document.createElement('div'); box.className = 'deco'; const x = p.x < W / 2 ? p.x + 105 : p.x - 105;
      box.style.left = Math.max(62, Math.min(W - 62, x)) + 'px'; box.style.top = p.y + 'px'; box.innerHTML = `<img src="${src}" alt=""><span class="ct">${lvlInfo(p.lv).hard ? 'HARD ' : ''}NEW SHAPE</span>`; nodes.appendChild(box); } } }); }
addEventListener('resize', () => { if ($('#home').classList.contains('on')) renderMap(); });
function goHome() { G.over = true; show('home'); cubeG.position.y = -1.5; $('#hud').style.display = 'none'; $('#boosters').style.display = 'none'; $('#playLv').textContent = 'LEVEL ' + (Save.d.level + 1); $('#playLvN').textContent = Save.d.level + 1; applyTheme(Save.d.level); { const h = lvlInfo(Save.d.level).hard; $('#nextTag').textContent = h || 'NORMAL'; $('#nextTag').className = h ? 'hard' : ''; } setCoins();
  $('#dailyDot').style.display = Save.d.daily !== todayS() ? 'grid' : 'none'; $('#homeLv').textContent = 'LV. ' + (Save.d.level + 1); renderMap(); Ads.showBanner(); }
$('#playBtn').addEventListener('click', () => { Snd.tap(); Snd.startMusic(); startLevel(Save.d.level); });
function startLevel(i) { ZOOM = 1; renderer.domElement.classList.remove('dead'); G.idx = i; cubeG.position.y = 0; applyTheme(i); G.L = makeLevel(i); buildLevel(G.L); Object.assign(G, { over: false, hearts: 3, moving: 0, zap: false, combo: 0 });
  // advanced levels are timed: enough time to think, but a real race on big boards
  G.timed = i >= 9; G.timeLeft = G.timed ? Math.round((30 + G.L.tubes.length * 3.2) * (G.L.hard ? 1.15 : 1) / 5) * 5 : 0; G.tShown = -1; $('#timer').style.display = G.timed ? 'flex' : 'none'; $('#timer').classList.remove('low'); drawTimer(); show(''); $('#hud').style.display = 'flex'; $('#boosters').style.display = 'flex';
  $('#lvl').textContent = 'LEVEL ' + (i + 1); $('#topbar').className = G.L.hard ? 'hard' : ''; $('#hardTag').textContent = G.L.hard; updateHud(); refreshBoosts();
  if (i === 0 && !Save.d.seen0) { Save.d.seen0 = 1; Save.save(); openOver('tut'); } Ads.showBanner(); }
async function win() { G.over = true; const stars = Math.max(1, G.hearts); setTimeout(() => Engage.afterWin(G.idx + 1), 2600); const _r = 0, reward = (20 + stars * 10 + (G.timed ? Math.floor(Math.max(0, G.timeLeft) / 5) : 0)) * (G.L.hard ? 2 : 1); Save.d.level = Math.max(Save.d.level, G.idx + 1); (Save.d.lvStars = Save.d.lvStars || {})[G.idx] = Math.max(stars, Save.d.lvStars[G.idx] || 0); Save.d.coins += reward; if (stars === 3) Save.d.st.perfect++; Save.save();
  Snd.win(); finaleWave(); tween(1600, (p) => { spinV.x = 0.05 * (1 - p); }); for (let k = 0; k < 5; k++) setTimeout(() => spark(new THREE.Vector3((Math.random() - .5) * 3, (Math.random() - .5) * 3, (Math.random() - .5) * 3), NEON[k]), k * 140);
  Ads.wins++; await wait(1100); if (G.idx >= 2 && Ads.wins % 2 === 0 && !G.noAd) await Ads.interstitial();
  $$('#win .wst').forEach(s => s.classList.remove('lit', 'pop')); $$('#win .wst').forEach((s, k) => { if (k < stars) setTimeout(() => { s.classList.add('lit', 'pop'); Snd.star(k); buzz(15); burst(s, ['#fff6a0', '#ffd23b', '#ffffff'], 12, '✦'); }, 380 + k * 320); });
  setTimeout(() => burst($('#winCoins'), ['#ffd23b'], 14, '●'), 1300);
  { let v = 0; const el = $('#winCoins'); el.textContent = '+0'; const step0 = Math.max(1, Math.round(reward / 24)); const iv = setInterval(() => { v = Math.min(reward, v + step0); el.textContent = '+' + v; if (v >= reward) clearInterval(iv); }, 45); }
  confetti(); $('#nativeAd').innerHTML = G.noAd ? '' : '<span class="ad">AD</span><b>Test native ad</b><span class="cta">INSTALL</span>';
  $('#x2Btn').disabled = false; $('#x2Btn').dataset.r = reward; openOver('win'); setCoins(); }
window.APP_ID = 'com.simozin.neonunplug.arrows3dcube';
window.openRate = () => { if (G.noAd) return; $$('#rate .rs').forEach(s => s.classList.remove('lit')); openOver('rate'); };
$$('#rate .rs').forEach((st, k) => st.addEventListener('click', () => { Snd.star(Math.min(2, k)); $$('#rate .rs').forEach((s, j) => s.classList.toggle('lit', j <= k));
  setTimeout(() => { closeOver('rate'); if (k >= 3) Engage.review(); else { Save.d.rated = 1; Save.save(); toast('Thanks! We will make it even better 💜'); } }, 450); }));
$('#rateLater').addEventListener('click', () => closeOver('rate'));
window.toast = toast; Engage.onOpen();
$('#nextBtn').addEventListener('click', () => { Snd.tap(); closeOver('win'); startLevel(Save.d.level); });
$('#x2Btn').addEventListener('click', async () => { const b = $('#x2Btn'); if (b.disabled) return; if (await Ads.rewarded()) { Save.d.coins += +b.dataset.r; Save.save(); setCoins(); Snd.coin(); b.disabled = true; } });
function fail() { if (G.over) return; G.over = true; const tm = G.failMode === 'time'; G.failMode = tm ? 'time' : 'hearts'; $('#fail').classList.toggle('time', tm); $('#failT').textContent = tm ? "TIME'S UP!" : 'OUT OF HEARTS'; $('#rvT').textContent = tm ? '▶ +30 SECONDS' : '▶ REFILL 3 ♥'; $('#rvC').textContent = tm ? '+30 SECONDS' : 'REFILL 3 ♥'; Snd.lose(); renderer.domElement.classList.add('dead');
  G.L.tubes.forEach((t, i) => { if (!t.gone && Math.random() < 0.5) setTimeout(() => spark(cellPos(t.head), 0xff2040), Math.random() * 600); }); const fx = $('#redfx'); fx.classList.remove('on'); void fx.offsetWidth; fx.classList.add('on'); shake = 0.5; buzz([80, 40, 120]); $('#failLeft').textContent = left(); $('#reviveCoins').disabled = Save.d.coins < 150; openOver('fail'); }
function revive() { renderer.domElement.classList.remove('dead'); closeOver('fail'); G.over = false; if (G.failMode === 'time') { G.timeLeft = 30; G.tShown = -1; drawTimer(); } else G.hearts = 3; G.failMode = ''; clearRed(); updateHud(); }
$('#reviveBtn').addEventListener('click', async () => { if (await Ads.rewarded()) revive(); });
$('#reviveCoins').addEventListener('click', () => { if (Save.d.coins < 150) { toast('Not enough coins'); return; } Save.d.coins -= 150; Save.save(); setCoins(); Snd.coin(); revive(); });
$('#retryBtn').addEventListener('click', () => { closeOver('fail'); startLevel(G.idx); });
$('#homeBtn2').addEventListener('click', () => { closeOver('fail'); goHome(); });
$('#pauseBtn').addEventListener('click', () => { if (G.over) return; Snd.tap(); G.over = true; renderSettings(); openOver('pause'); });
$('#resumeBtn').addEventListener('click', () => { closeOver('pause'); G.over = false; });
$('#restartBtn').addEventListener('click', () => { closeOver('pause'); startLevel(G.idx); });
$('#quitBtn').addEventListener('click', () => { closeOver('pause'); goHome(); });

/* ---------------- loop ---------------- */
let last = performance.now(), shake = 0;
function frame(now) { requestAnimationFrame(frame); if (document.hidden) { last = now; return; } const realDt = (now - last) / 1000, dt = Math.min(0.05, realDt), t = now / 1000; last = now; runTweens(now); stepSparks(dt);
  back.userData.grid.material.uniforms.t.value = t; SHOOT(t); FX.m.uniforms.t.value = t; bgMat.uniforms.hue.value = t * 0.06; FX.pts.material.uniforms.t.value = t; tickTimer(Math.min(1, realDt)); FX.m.uniforms.pr.value = renderer.getPixelRatio(); if (!drag) { rotateBy(spinV.x, spinV.y); spinV.x *= 0.92; spinV.y *= 0.92; if (G.over && $('#home').classList.contains('on')) rotateBy(dt * 0.3, 0); }
  camera.position.x = shake > 0 ? (Math.random() - .5) * shake : 0; shake = Math.max(0, shake - dt);
  if ($('#home').classList.contains('on') && !$('#loading')) return;
  renderer.autoClear = false; renderer.clear(); renderer.render(fxScene, fxCam); renderer.clearDepth(); renderer.render(scene, camera);
  perf.n++; perf.acc += dt; if (perf.acc > 3) { const fps = perf.n / perf.acc; perf.n = 0; perf.acc = 0; perf.low = fps < 45 ? perf.low + 1 : 0; if (perf.low >= 2 && QUALITY > 1) { QUALITY = 1; } } }
resize(); makeIcons(); goHome(); cubeG.quaternion.setFromEuler(new THREE.Euler(0.5, -0.6, 0)); requestAnimationFrame(frame);
setTimeout(() => { const l = $('#loading'); if (l) { l.classList.add('out'); setTimeout(() => l.remove(), 700); } }, 2600);

/* ---------------- test hooks ---------------- */
const closeAll = () => $$('.screen').forEach(x => x.classList.remove('on'));
window.__G = G;
window.__api = {
  stats: (i) => { const L = makeLevel(i); return [i + 1, L.hard, L.dim.join('x'), L.solid.size, L.tubes.length, depthOf(L), Math.round(L.cover * 100)]; },
  startLevel: (i) => { closeAll(); startLevel(i); closeOver('tut'); cubeG.quaternion.setFromEuler(new THREE.Euler(0.5, -0.6, 0)); },
  autoStep: () => { if (G.over) return left() === 0 ? 'won' : 'over'; if (G.moving) return 'wait'; const i = G.L.tubes.findIndex(t => !t.gone && !blockers(G.L, t).length); if (i < 0) return 'stuck'; unplug(i, false); return 'move'; },
  storeShot: (n) => { closeAll(); G.noAd = true; Ads.hideBanner && Ads.hideBanner(); const go = (lv) => { startLevel(lv); Ads.hideBanner(); closeOver('tut'); cubeG.quaternion.setFromEuler(new THREE.Euler(0.5, -0.6, 0)); };
    if (n === 0) { go(1); setTimeout(() => { for (let k = 0; k < 3; k++) window.__api.autoStep(); }, 300); setTimeout(() => $('.bst[data-b=hint]').click(), 1900); }
    if (n === 1) { go(4); setTimeout(() => window.__api.autoStep(), 1900); setTimeout(() => window.__api.autoStep(), 2250); }
    if (n === 2) { go(7); setTimeout(() => { const i = G.L.tubes.findIndex(t => !t.gone && blockers(G.L, t).length); if (i >= 0) tap(i); }, 2200); }
    if (n === 3) { go(6); setTimeout(() => { for (let k = 0; k < 2; k++) window.__api.autoStep(); }, 300); }
    if (n === 4) go(91);
    if (n === 5) { go(9); setTimeout(() => { G.L.tubes.forEach(t => t.gone = true); tubeMeshes.forEach(m => m && cubeG.remove(m)); win(); }, 100); setTimeout(() => $$('#win .wst').forEach(s => s.classList.add('lit')), 2300); } },
  iconShot: () => { closeAll(); $('#hud').style.display = 'none'; $('#boosters').style.display = 'none'; Ads.hideBanner(); G.L = makeLevel(3); buildLevel(G.L); cubeG.scale.setScalar(1); cubeG.quaternion.setFromEuler(new THREE.Euler(0.55, -0.75, 0)); }
};
