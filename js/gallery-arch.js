// Premium gallery architecture: marble floor, plaster walls with moldings, arched portals, vaulted ribs, garlands.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { roseGeometry, leafGeometry } from './gallery-objects.js';

export const H = 5.6; // room wall height on the top (skylit) floor
// ---- 층 모듈(수직 적층) 공유 상수 ----
// 모든 층이 같은 +z 좌표계를 쓴다: 로비 z=-18…-6, ROOM i 중심 z=i*12, 끝벽 z=42.
// 층 하나가 통째로 위에 겹쳐 올라가며(FLOOR_HEIGHT=6.4), 3·4층을 올릴 때도 같은 모듈을 그대로 반복한다.
export const FLOOR_HEIGHT = 6.4;          // vertical distance between two stacked floors
// 최상층이 아닌(위층 바닥이 덮는) 층의 천장 높이: 위층 바닥 슬래브 밑면(6.18) 바로 아래에서 마감한다.
export const CEIL_H = FLOOR_HEIGHT - .34; // 6.06 — warm interior ceiling of a covered floor
export const FLOOR2_Y = FLOOR_HEIGHT;    // legacy alias for floorY(1)
export const floorY = level => level * FLOOR_HEIGHT; // level 0 = 1F (y=0), 1 = 2F (y=6.4), 2 = 3F (y=12.8) …
// 반원 계단 사양 — main.js 의 보행·충돌 로직과 그대로 공유한다. 모든 층의 계단이 같은 자리·모양을 쓴다(층→층+1).
// 로비 뒤쪽(z=cz) 벽면을 지름으로 삼는 180°(반원) 계단: 중앙 기둥 없이 반원형으로 트인 중앙 공간(웰)을
// 안쪽·바깥쪽 두툼한 곡면 난간벽이 감싸고, 왼쪽 앞(입구, s=0)에서 반원을 돌아 오른쪽 앞(상단 출구, s=steps)으로 오른다.
// 각도 a는 +z에서 +x 쪽으로 재고, 진행률 s가 커질수록 a는 delta(음수)만큼 줄어든다: a(s) = a0 + s*delta.
// 상단 출구는 z=cz 지름선에서 계단 전체 폭(rIn..rOut = 1.8m)이 앞쪽(+z) 위층 로비로 활짝 열린다 — 좁은 틈 없음.
export const STAIR = Object.freeze({
  cx: 0, cz: -12, rIn: 2.4, rOut: 4.2, wallT: 0.2, wallH: 0.92,
  steps: 34, sweep: Math.PI, rise: FLOOR_HEIGHT / 34, delta: -Math.PI / 34, a0: (Math.PI * 3) / 2,
  halfX: 5.92,
});
const lcg = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const makeCanvas = size => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };
const mkTex = (c, { repeat = [1, 1], srgb = true } = {}) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); return t; };
// Draw a routine nine times (tiled ±size) so wrapped textures have no visible seams.
const wrapped = (size, draw) => { for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) draw(ox, oy); };

// Fine tileable grain so procedural surfaces never read as flat plastic.
let _grainCanvas;
function grain(g, alpha = .06) {
  if (!_grainCanvas) {
    _grainCanvas = makeCanvas(128); const c = _grainCanvas.getContext('2d'), img = c.createImageData(128, 128), r = lcg(913);
    for (let i = 0; i < img.data.length; i += 4) { const v = Math.max(0, Math.min(255, 128 + (r() - .5) * 180)); img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    c.putImageData(img, 0, 0);
  }
  g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = 'overlay'; g.fillStyle = g.createPattern(_grainCanvas, 'repeat'); g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.restore();
}

// ---- Ivory / blush marble: diffuse + matched roughness + bump maps ----
function veinPaths(seed, size, count = 16) {
  const r = lcg(seed), out = [];
  for (let i = 0; i < count; i++) {
    let x = r() * size, y = r() * size, a = (r() * .45 + .2) * Math.PI + (r() - .5) * .85;
    const steps = 24 + Math.floor(r() * 26), curl = (r() - .5) * .9, pts = [[x, y]];
    for (let k = 0; k < steps; k++) { a += curl * .2 + (r() - .5) * .5; x += Math.cos(a) * (6 + r() * 10); y += Math.sin(a) * (6 + r() * 10); pts.push([x, y]); }
    out.push({ pts, w: .55 + r() * 1.6, alpha: .075 + r() * .13 });
  }
  return out;
}
function tracePath(g, pts, ox, oy) { g.beginPath(); g.moveTo(pts[0][0] + ox, pts[0][1] + oy); for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0] + ox, pts[k][1] + oy); g.stroke(); }

export function marbleMaps({ grid = 0, seed = 11, base = '#fdf3f9', size = 1024, veins = 16 } = {}) {
  const color = makeCanvas(size), rough = makeCanvas(size), bump = makeCanvas(size);
  const gc = color.getContext('2d'), gr = rough.getContext('2d'), gb = bump.getContext('2d');
  const r = lcg(seed + 101);
  const paths = veinPaths(seed, size, veins);
  const clouds = []; for (let i = 0; i < 90; i++) clouds.push([r() * size, r() * size, 40 + r() * 140, r() > .5 ? 0 : 1, .05 + r() * .06]);
  gc.fillStyle = base; gc.fillRect(0, 0, size, size);
  gr.fillStyle = 'rgb(56,56,56)'; gr.fillRect(0, 0, size, size); // polished marble ≈ 0.22 roughness
  gb.fillStyle = 'rgb(128,128,128)'; gb.fillRect(0, 0, size, size);
  wrapped(size, (ox, oy) => {
    for (const [x, y, rad, kind, a] of clouds) {
      let g = gc.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      if (kind) { g.addColorStop(0, `rgba(255,250,246,${a})`); g.addColorStop(1, 'rgba(255,250,246,0)'); }
      else { g.addColorStop(0, `rgba(214,196,176,${a * .8})`); g.addColorStop(1, 'rgba(214,196,176,0)'); }
      gc.fillStyle = g; gc.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      g = gr.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      g.addColorStop(0, kind ? 'rgba(86,86,86,.22)' : 'rgba(40,40,40,.22)'); g.addColorStop(1, 'rgba(56,56,56,0)');
      gr.fillStyle = g; gr.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      g = gb.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      g.addColorStop(0, kind ? 'rgba(138,138,138,.2)' : 'rgba(118,118,118,.2)'); g.addColorStop(1, 'rgba(128,128,128,0)');
      gb.fillStyle = g; gb.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
    // Soft spread + crisp core of each vein; veins are slightly rougher and recessed in the bump map.
    for (const v of paths) {
      gc.lineCap = gr.lineCap = gb.lineCap = 'round'; gc.lineJoin = gr.lineJoin = gb.lineJoin = 'round';
      gc.strokeStyle = `rgba(178,158,138,${v.alpha * .55})`; gc.lineWidth = v.w * 3.2; tracePath(gc, v.pts, ox, oy);
      gc.strokeStyle = `rgba(150,128,108,${v.alpha})`; gc.lineWidth = v.w; tracePath(gc, v.pts, ox, oy);
      gr.strokeStyle = `rgba(128,128,128,${.3 + v.alpha})`; gr.lineWidth = v.w * 1.6; tracePath(gr, v.pts, ox, oy);
      gb.strokeStyle = `rgba(104,104,104,${.28 + v.alpha})`; gb.lineWidth = v.w * 1.3; tracePath(gb, v.pts, ox, oy);
    }
    if (grid) {
      gc.strokeStyle = 'rgba(196,170,126,.5)'; gc.lineWidth = 2.6;
      for (let i = 0; i <= grid; i++) { const k = i * size / grid; gc.beginPath(); gc.moveTo(k, 0); gc.lineTo(k, size); gc.stroke(); gc.beginPath(); gc.moveTo(0, k); gc.lineTo(size, k); gc.stroke(); }
      gc.strokeStyle = 'rgba(255,246,228,.28)'; gc.lineWidth = 1; // soft glint beside the champagne grout
      for (let i = 0; i <= grid; i++) { const k = i * size / grid + 2.4; gc.beginPath(); gc.moveTo(k, 0); gc.lineTo(k, size); gc.stroke(); gc.beginPath(); gc.moveTo(0, k); gc.lineTo(size, k); gc.stroke(); }
      gr.strokeStyle = 'rgb(150,150,150)'; gr.lineWidth = 3.6;
      for (let i = 0; i <= grid; i++) { const k = i * size / grid; gr.beginPath(); gr.moveTo(k, 0); gr.lineTo(k, size); gr.stroke(); gr.beginPath(); gr.moveTo(0, k); gr.lineTo(size, k); gr.stroke(); }
      gb.strokeStyle = 'rgb(78,78,78)'; gb.lineWidth = 3.6;
      for (let i = 0; i <= grid; i++) { const k = i * size / grid; gb.beginPath(); gb.moveTo(k, 0); gb.lineTo(k, size); gb.stroke(); gb.beginPath(); gb.moveTo(0, k); gb.lineTo(size, k); gb.stroke(); }
    }
  });
  grain(gc, .05); grain(gr, .1); grain(gb, .16);
  return { map: mkTex(color), roughnessMap: mkTex(rough, { srgb: false }), bumpMap: mkTex(bump, { srgb: false }) };
}
// Backwards-compatible diffuse-only marble texture.
export function marbleTexture({ grid = 0, seed = 11, base = '#fdf3f9', size = 1024 } = {}) { return marbleMaps({ grid, seed, base, size }).map; }

// ---- Blush Venetian plaster: soft trowel clouds, fine grain, matched roughness/bump ----
export function plasterMaps({ seed = 77, size = 1024 } = {}) {
  const color = makeCanvas(size), rough = makeCanvas(size), bump = makeCanvas(size);
  const gc = color.getContext('2d'), gr = rough.getContext('2d'), gb = bump.getContext('2d');
  const r = lcg(seed);
  gc.fillStyle = '#f9e5f0'; gc.fillRect(0, 0, size, size);
  gr.fillStyle = 'rgb(226,226,226)'; gr.fillRect(0, 0, size, size);
  gb.fillStyle = 'rgb(128,128,128)'; gb.fillRect(0, 0, size, size);
  const clouds = []; for (let i = 0; i < 64; i++) clouds.push([r() * size, r() * size, 60 + r() * 190, r(), .05 + r() * .075]);
  const strokes = []; for (let i = 0; i < 150; i++) strokes.push([r() * size, r() * size, 70 + r() * 240, (r() - .5) * 90, r() > .45, 1.5 + r() * 4.5, .05 + r() * .12]);
  wrapped(size, (ox, oy) => {
    for (const [x, y, rad, t, a] of clouds) {
      let g = gc.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      g.addColorStop(0, t > .55 ? `rgba(255,242,249,${a})` : `rgba(234,201,222,${a})`); g.addColorStop(1, 'rgba(249,229,240,0)');
      gc.fillStyle = g; gc.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      g = gr.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      g.addColorStop(0, t > .55 ? 'rgba(208,208,208,.3)' : 'rgba(242,242,242,.3)'); g.addColorStop(1, 'rgba(226,226,226,0)');
      gr.fillStyle = g; gr.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
      g = gb.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      g.addColorStop(0, t > .55 ? 'rgba(140,140,140,.25)' : 'rgba(116,116,116,.25)'); g.addColorStop(1, 'rgba(128,128,128,0)');
      gb.fillStyle = g; gb.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
    gc.lineCap = gr.lineCap = gb.lineCap = 'round';
    for (const [x, y, len, curve, light, w, a] of strokes) {
      const draw = (g, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + len * .5, y + oy + curve * .5, x + ox + len, y + oy + curve); g.stroke(); };
      draw(gc, light ? `rgba(255,244,250,${a * .55})` : `rgba(210,180,201,${a * .5})`);
      draw(gr, light ? `rgba(198,198,198,${a})` : `rgba(250,250,250,${a})`);
      draw(gb, light ? `rgba(150,150,150,${a * 1.4})` : `rgba(106,106,106,${a * 1.4})`);
    }
  });
  grain(gc, .045); grain(gr, .12); grain(gb, .2);
  return { map: mkTex(color, { repeat: [2, 1] }), roughnessMap: mkTex(rough, { srgb: false, repeat: [2, 1] }), bumpMap: mkTex(bump, { srgb: false, repeat: [2, 1] }) };
}
export function plasterTexture() { return plasterMaps().map; }

// ---- Brushed antique gold: directional satin micro-streaks ----
export function brushedMetalMaps({ seed = 9, size = 512 } = {}) {
  const rough = makeCanvas(size), bump = makeCanvas(size);
  const gr = rough.getContext('2d'), gb = bump.getContext('2d');
  const r = lcg(seed);
  gr.fillStyle = 'rgb(70,70,70)'; gr.fillRect(0, 0, size, size);   // satin gold ≈ 0.27 roughness
  gb.fillStyle = 'rgb(128,128,128)'; gb.fillRect(0, 0, size, size);
  for (let i = 0; i < 26; i++) { const x = r() * size, y = r() * size, rad = 50 + r() * 150, a = .16 + r() * .12; const g = gr.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, r() > .5 ? `rgba(104,104,104,${a})` : `rgba(42,42,42,${a})`); g.addColorStop(1, 'rgba(70,70,70,0)'); gr.fillStyle = g; gr.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  for (let i = 0; i < 320; i++) {
    const y = r() * size, x = r() * size, len = 50 + r() * 340, light = r() > .45, w = .5 + r() * 1.4, a = .2 + r() * .35, tilt = (r() - .5) * 1.2;
    for (const ox of [-size, 0, size]) {
      gr.strokeStyle = light ? `rgba(130,130,130,${a})` : `rgba(28,28,28,${a})`; gr.lineWidth = w; gr.beginPath(); gr.moveTo(x + ox, y); gr.lineTo(x + ox + len, y + tilt); gr.stroke();
      gb.strokeStyle = light ? `rgba(158,158,158,${a * .8})` : `rgba(102,102,102,${a * .8})`; gb.lineWidth = w; gb.beginPath(); gb.moveTo(x + ox, y); gb.lineTo(x + ox + len, y + tilt); gb.stroke();
    }
  }
  grain(gr, .1); grain(gb, .14);
  return { roughnessMap: mkTex(rough, { srgb: false, repeat: [3, 3] }), bumpMap: mkTex(bump, { srgb: false, repeat: [3, 3] }) };
}

export function makeMaterials(env) {
  const std = (color, rough, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
  const floorMaps = marbleMaps({ grid: 4, seed: 11, base: '#fdf3f9', size: 1024 });
  const plinthMaps = marbleMaps({ seed: 5, base: '#fef0fa', size: 512, veins: 10 });
  const wallMaps = plasterMaps({ seed: 77, size: 1024 });
  const goldMaps = brushedMetalMaps({ seed: 9, size: 512 });
  const flame = new THREE.MeshBasicMaterial(); flame.color.setRGB(3.6, 2.35, .95); // HDR warm flame for a gentle bloom
  const M = {
    floor: new THREE.MeshStandardMaterial({ map: floorMaps.map, roughnessMap: floorMaps.roughnessMap, bumpMap: floorMaps.bumpMap, bumpScale: .028, roughness: 1, metalness: .04 }),
    plaster: new THREE.MeshStandardMaterial({ map: wallMaps.map, roughnessMap: wallMaps.roughnessMap, bumpMap: wallMaps.bumpMap, bumpScale: .018, roughness: 1, metalness: 0 }),
    ivory: std('#fef4fa', .52), dado: std('#efd9e8', .62),
    gold: new THREE.MeshStandardMaterial({ color: '#e8c98a', roughness: 1, metalness: 1, roughnessMap: goldMaps.roughnessMap, bumpMap: goldMaps.bumpMap, bumpScale: .012 }),
    ribGlow: new THREE.MeshStandardMaterial({ color: '#f3d9a4', roughness: .32, metalness: .55, emissive: '#ffe2ab', emissiveIntensity: .85 }),
    green: std('#7f9677', .85),
    marble: new THREE.MeshStandardMaterial({ map: plinthMaps.map, roughnessMap: plinthMaps.roughnessMap, bumpMap: plinthMaps.bumpMap, bumpScale: .01, roughness: 1, metalness: .02, side: THREE.DoubleSide }),
    porcelain: std('#fff7fc', .12),
    // Flat, untextured finish for the divider walls between rooms (no speckle or gradient map).
    flatWall: std('#fdf0f8', .9),
    glass: new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .18, roughness: .05, clearcoat: .6, clearcoatRoughness: .2, depthWrite: false, side: THREE.DoubleSide }),
    flame, champagne: std('#ecd9a2', .12, .1),
    candle: std('#fdeef7', .5), leaf: std('#6f8a66', .7),
    // 위층이 덮는 층의 따뜻한 실내 갤러리 천장 재질과 발광 패널/간접등.
    ceiling: std('#fbf0ea', .95),
    ceilGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(1.3, 1.14, .92) }),
    cove: new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(2.3, 1.92, 1.32) }),
  };
  if (env) for (const m of Object.values(M)) if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) m.envMap = env;
  return M;
}

// Soft studio gradient fallback if RoomEnvironment cannot be built (e.g. an older GPU/driver).
function canvasEnvironment(renderer) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 512); bg.addColorStop(0, '#fff0fa'); bg.addColorStop(.5, '#f5e2ee'); bg.addColorStop(.52, '#d9b9cc'); bg.addColorStop(1, '#9c7d93'); g.fillStyle = bg; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = '#ffffff'; for (const [x, y, w, h] of [[80, 70, 150, 90], [370, 50, 190, 80], [700, 80, 170, 100], [900, 130, 90, 60], [250, 170, 90, 50]]) g.fillRect(x, y, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose(); return env;
}

// Gallery light-box environment: RoomEnvironment tinted to blush ivory / champagne, with soft pink wall
// bounce, a pearl-lilac skylight and a warm marble bounce so gold, glass, pearls and marble reflect richly.
function bouncePanel(envScene, color, intensity, x, y, z, sx, sy, sz) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); envScene.add(m); return m;
}
export function makeEnvironment(renderer) {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment(renderer);
    envScene.traverse(o => {
      if (!o.isMesh) return;
      const m = o.material;
      if (m.isMeshBasicMaterial) m.color.multiply(new THREE.Color('#ffeedd')); // luminous panels: warm
      else if (m.isMeshStandardMaterial) { m.color.multiply(new THREE.Color(m.side === THREE.BackSide ? '#f7e1ea' : '#fae8ef')); m.roughness = Math.max(m.roughness, .62); }
    });
    bouncePanel(envScene, '#ff9fcb', 2.3, -11.5, 6, 0, .25, 10, 16);
    bouncePanel(envScene, '#ffb3d6', 2.1, 11.5, 6, 0, .25, 10, 16);
    bouncePanel(envScene, '#d9c4ec', 1.5, 0, 17.5, 0, 14, .25, 14);
    bouncePanel(envScene, '#ffe3b0', .6, 0, .4, 0, 18, .2, 18);
    const env = pmrem.fromScene(envScene, .035).texture;
    pmrem.dispose(); envScene.dispose?.();
    return env;
  } catch (err) {
    console.warn('[env] RoomEnvironment unavailable; using studio gradient fallback', err);
    try { return canvasEnvironment(renderer); } catch { return null; }
  }
}

// Soft pearl-blue sky glimpsed through the glass vault.
export function skyTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
  const s = g.createLinearGradient(0, 0, 0, 512); s.addColorStop(0, '#c9a6cc'); s.addColorStop(.45, '#ebcfe6'); s.addColorStop(.8, '#fbe6f1'); s.addColorStop(1, '#fef0fa'); g.fillStyle = s; g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; return t;
}

// Canvas label texture that repaints once web fonts are ready.
function labelTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  document.fonts?.ready.then(() => { g.clearRect(0, 0, w, h); draw(g, w, h); t.needsUpdate = true; });
  return t;
}
function goldBorder(g, w, h) {
  g.strokeStyle = '#c3a366'; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20);
  g.strokeStyle = '#d9c293'; g.lineWidth = 1.5; g.strokeRect(22, 22, w - 44, h - 44);
}

// Soft pink-family tints, one per room. The tint is picked from the room id so it stays stable after edits.
export const ROOM_TINTS = ['#fbd9ec', '#f8d0e6', '#fde2f0', '#f2c9e0', '#f7dcef'];
export function tintFor(room) { const s = String(room?.id || ''); let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return ROOM_TINTS[h % ROOM_TINTS.length]; }
function plate(w, room, x, y, z, rotY, M) {
  // Larger type: the subtitle and room name are sized to read clearly from the centre of the passage.
  const tex = labelTexture(1024, 300, (g, W, Hh) => {
    const bg = g.createLinearGradient(0, 0, W, Hh); bg.addColorStop(0, '#fef0fa'); bg.addColorStop(1, tintFor(room)); g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
    goldBorder(g, W, Hh); g.textAlign = 'center'; g.fillStyle = '#a06d8e'; g.font = '600 36px "DM Sans",sans-serif'; g.letterSpacing = '6px';
    g.fillText(String(room.subtitle || 'OUR STORY').toUpperCase(), W / 2, 104); g.letterSpacing = '0px';
    g.fillStyle = '#3a3128'; g.font = '500 84px "Noto Serif KR",serif'; g.fillText(room.name || '', W / 2, 212);
  });
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = rotY; grp.scale.setScalar(.95); w.scene.add(grp);
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.86, .86, .05), M.gold); grp.add(back);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.7, .8), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color().setRGB(1.18, 1.18, 1.18) })); face.position.z = .03; grp.add(face);
}

// Wall bay: floor, plaster walls, dado panelling, crown moldings, ceiling edge strips and a top.
// flatSides: entrance hall only — side walls use the flat untextured finish and skip the vertical tile joints.
// opts.y0: 수직 오프셋(floorY(level)). opts.top: 최상층이면 유리 볼트 + 아치 리브, 아니면 따뜻한 실내 천장(coveredCeiling).
function bay(w, M, zc, L, ribs, floorInlay, flatSides = false, opts = {}) {
  const y0 = opts.y0 || 0, top = opts.top !== false, wh = top ? H : CEIL_H, vaultSpec = opts.vault || { z: zc, len: L };
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  b(12, .22, L, M.floor, 0, -.12 + y0, zc);
  for (const s of [-1, 1]) {
    b(.16, wh, L, flatSides ? M.flatWall : M.plaster, s * 6, wh / 2 + y0, zc);
    // Entrance hall: no skirting, dado panel, cap or crown stripes on the side walls, so only the framed art reads.
    // The ceiling edge strip belongs to the ceiling and is kept on both kinds of wall.
    if (!flatSides) {
      b(.16, .36, L, M.ivory, s * 5.88, .18 + y0, zc); b(.07, .98, L, M.dado, s * 5.9, .85 + y0, zc); b(.12, .09, L, M.ivory, s * 5.87, 1.38 + y0, zc);
      b(.2, .16, L, M.ivory, s * 5.82, wh - .5 + y0, zc); b(.34, .1, L, M.ivory, s * 5.74, wh - .32 + y0, zc); b(.52, .1, L, M.ivory, s * 5.65, wh - .18 + y0, zc);
      b(.03, .05, L, M.gold, s * 5.62, wh - .26 + y0, zc);
    }
    b(1.2, .12, L, M.ivory, s * 5.4, (top ? H - .04 : wh - .1) + y0, zc);
    if (L >= 12 && !flatSides) for (let k = 0; k < 5; k++) b(.09, .86, .06, M.ivory, s * 5.86, .85 + y0, zc - 4.8 + k * 2.4);
  }
  if (top) {
    for (const o of ribs) {
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-4.8, H - .04 + y0, zc + o), new THREE.Vector3(0, H + 2 + y0, zc + o), new THREE.Vector3(4.8, H - .04 + y0, zc + o));
      const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, .07, 8), M.ivory); w.scene.add(rib);
      if (o === ribs[0]) w.scene.add(vault(vaultSpec.z, vaultSpec.len, y0));
      const line = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, .022, 6), M.ribGlow); line.position.y = -.07; w.scene.add(line);
    }
  } else {
    coveredCeiling(w, M, zc, L, y0, ribs);
  }
  if (floorInlay) {
    for (const [a, b2] of [[1.55, 1.62], [1.15, 1.18]]) { const ring = new THREE.Mesh(new THREE.RingGeometry(a, b2, 72), M.gold); ring.rotation.x = -Math.PI / 2; ring.position.set(0, .004 + y0, zc); w.scene.add(ring); }
    for (const x of [-2.2, 2.2]) { const line = new THREE.Mesh(new THREE.PlaneGeometry(.035, L - .4), M.gold); line.rotation.x = -Math.PI / 2; line.position.set(x, .004 + y0, zc); w.scene.add(line); }
  }
}

// 위층 바닥이 덮는 층의 천장: 불투명한 따뜻한 회벽 슬래브 + 리브 리듬의 보 + 중앙 발광 패널 + 측면 코브 조명.
// 2층 바닥이 1층 위를 덮어도 1층이 어둡지 않게, 갤러리 톤의 따뜻한 실내 간접등으로 밝고 아늑하게 유지한다.
function coveredCeiling(w, M, zc, L, y0, beams) {
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  b(12, .14, L, M.ceiling, 0, CEIL_H + .07 + y0, zc); // 벽 상단에 밀착되는 천장 슬래브(윗면은 위층 바닥 밑으로 숨는다)
  for (const o of beams) b(11.7, .16, .16, M.ivory, 0, CEIL_H - .08 + y0, zc + o); // 아치 리브와 같은 리듬의 가로 보
  for (const s of [-1, 1]) b(.14, .14, L - .6, M.ivory, s * 2.05, CEIL_H - .07 + y0, zc); // 발광 패널 좌우 세로 보
  // 중앙 발광 천장 패널(따뜻한 아이보리) + 골드 테두리 + 약한 HDR 림.
  const pw = 3.5, pl = Math.max(2.4, L - 3.6);
  b(pw, .03, pl, M.ceilGlow, 0, CEIL_H - .015 + y0, zc);
  for (const s of [-1, 1]) {
    b(pw + .2, .05, .07, M.gold, 0, CEIL_H - .04 + y0, zc + s * (pl / 2 + .08));
    b(.07, .05, pl + .23, M.gold, s * (pw / 2 + .1), CEIL_H - .04 + y0, zc);
    b(.09, .06, L - .9, M.cove, s * 5.74, CEIL_H - .21 + y0, zc); // 측벽 코브 조명
    b(pw - .1, .03, .04, M.cove, 0, CEIL_H - .03 + y0, zc + s * (pl / 2 - .06));
    b(.04, .03, pl - .12, M.cove, s * (pw / 2 - .06), CEIL_H - .03 + y0, zc);
  }
}

// Translucent glass barrel vault over each bay.
function vault(zc, L, y0 = 0) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true, Math.PI / 2, Math.PI);
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: '#f5efe4', transparent: true, opacity: .1, roughness: .1, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = Math.PI / 2; m.scale.set(4.8, L, 1); m.position.set(0, H - .04 + y0, zc); return m;
}

// Soft floral garland that follows an arch (instanced meshes keep it cheap).
function garland(w, z, dir, M, y0 = 0) {
  // Slimmer garland: smaller blooms and leaves, hugging the arch surface more closely.
  const N = 46, r = lcg(7 + Math.round(z * 3)), o = new THREE.Object3D(), col = new THREE.Color();
  const flowers = new THREE.InstancedMesh(roseGeometry(), new THREE.MeshStandardMaterial({ roughness: .6 }), N);
  const leaves = new THREE.InstancedMesh(leafGeometry(), new THREE.MeshStandardMaterial({ roughness: .7, side: THREE.DoubleSide }), N * 4);
  const pal = ['#fbf4ee', '#f3d6d2', '#efc3c0', '#fffaf3', '#e9cdbd'], greens = ['#78906f', '#8aa381', '#64805f'];
  for (let i = 0; i < N; i++) {
    const t = Math.PI * i / (N - 1), s = Math.sin(t), x = 2.02 * Math.cos(t), y = 3.2 + 1.74 * s + y0;
    o.position.set(x + (r() - .5) * .06, y + (r() - .5) * .06, z + dir * (.19 + r() * .02)); o.rotation.set(dir * Math.PI / 2, 0, 0); o.scale.setScalar((.058 + r() * .03 + .022 * s) * .8); o.updateMatrix(); flowers.setMatrixAt(i, o.matrix); flowers.setColorAt(i, col.set(pal[i % pal.length]));
    for (let k = 0; k < 4; k++) { const side = k % 2 ? 1 : -1; o.position.set(x + (r() - .5) * .07, y + (r() - .5) * .07, z + dir * (.16 + r() * .02)); o.rotation.set(0, dir > 0 ? 0 : Math.PI, -t + Math.PI / 2 + side * (.7 + r() * .6)); o.scale.setScalar((.14 + r() * .06) * .8); o.updateMatrix(); leaves.setMatrixAt(i * 4 + k, o.matrix); leaves.setColorAt(i * 4 + k, col.set(greens[(i + k) % 3])); }
  }
  w.scene.add(flowers, leaves);
}

// Height of the barrel-vault rib at a given x. Walls follow this curve so their tops meet the arched ceiling.
// Matches the rib curve drawn in bay(): ends at y = H-.04 (x=±4.8), crown at about H+1 (x=0).
export function vaultY(x) {
  const t = THREE.MathUtils.clamp((x / 4.8 + 1) / 2, 0, 1), end = H - .04, ctrl = H + 2;
  return (1 - t) * (1 - t) * end + 2 * t * (1 - t) * ctrl + t * t * end;
}
// Wall panel whose top edge follows the vault curve between x0 and x1 (both signed, x0 < x1), thickness along z.
function archWall(w, M, xa, xb, z, thickness, bottomY = 0) {
  const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), steps = 24, shape = new THREE.Shape();
  shape.moveTo(x0, bottomY);
  shape.lineTo(x1, bottomY);
  // Walk the vault edge from x1 back to x0 so the outline stays a single, non-self-intersecting polygon.
  for (let i = 0; i <= steps; i++) { const x = x1 + (x0 - x1) * (i / steps); shape.lineTo(x, vaultY(x) + bottomY); }
  shape.closePath();
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 1 }), M.flatWall);
  mesh.position.z = z - thickness / 2; mesh.castShadow = false; w.scene.add(mesh); return mesh;
}

// Arched portal in a divider wall (z) with gold archivolt, columns, label plates and a floral garland.
function portal(w, M, z, front, back, y0 = 0) {
  // Header spans the opening; its top follows the vault instead of a flat line.
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-1.9, 3.2); wingShape.lineTo(-1.8, 3.2); wingShape.absellipse(0, 3.2, 1.8, 1.55, Math.PI, 0, true); wingShape.lineTo(1.9, 3.2);
  for (let i = 0; i <= 24; i++) { const x = 1.9 - 3.8 * (i / 24); wingShape.lineTo(x, vaultY(x)); }
  wingShape.closePath();
  const header = new THREE.Mesh(new THREE.ExtrudeGeometry(wingShape, { depth: .26, bevelEnabled: false, curveSegments: 48 }), M.flatWall); header.position.set(0, y0, z - .13); w.scene.add(header);
  for (const s of [-1, 1]) {
    // Side wings: a plaster panel from the portal edge out to the wall, topped by the vault curve.
    archWall(w, M, s * 1.8, s * 6, z, .26, y0);
    for (const d of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(.15, .17, 3.2, 24), M.ivory); col.position.set(s * 2.02, 1.6 + y0, z + d * .27); w.scene.add(col);
      for (const [y, rad] of [[.1, .21], [3.12, .19]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, .035, 8, 28), M.gold); ring.rotation.x = Math.PI / 2; ring.position.set(s * 2.02, y + y0, z + d * .27); w.scene.add(ring); }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.22, .15, .16, 24), M.ivory); cap.position.set(s * 2.02, 3.28 + y0, z + d * .27); w.scene.add(cap);
    }
  }
  for (const d of [-1, 1]) {
    const pts = (rx, ry) => { const p = []; for (let i = 0; i <= 56; i++) { const t = Math.PI * (1 - i / 56); p.push(new THREE.Vector3(rx * Math.cos(t), 3.2 + y0 + ry * Math.sin(t), z + d * .15)); } return new THREE.CatmullRomCurve3(p); };
    w.scene.add(new THREE.Mesh(new THREE.TubeGeometry(pts(1.82, 1.57), 56, .055, 8), M.gold));
    w.scene.add(new THREE.Mesh(new THREE.TubeGeometry(pts(1.95, 1.7), 56, .075, 8), M.ivory));
    garland(w, z, d, M, y0);
  }
  // Signs sit higher, tucked under the vault crown so they follow the arch instead of floating below it.
  if (front) plate(w, front, 0, 5.55 + y0, z - .17, Math.PI, M);
  if (back) plate(w, back, 0, 5.55 + y0, z + .17, 0, M);
}

export function welcomeSign(w, M, z, settings, opts = {}) {
  const { x = 0, y = 2.9, scale = 1.5 } = opts;
  const tex = labelTexture(1400, 820, (g, W, Hh) => {
    const bg = g.createLinearGradient(0, 0, W, Hh); bg.addColorStop(0, '#fef4fb'); bg.addColorStop(1, '#f5dcea'); g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
    goldBorder(g, W, Hh); g.textAlign = 'center'; g.fillStyle = '#a06d8e'; g.font = '600 46px "DM Sans",sans-serif'; g.letterSpacing = '14px'; g.fillText('WELCOME TO OUR', W / 2, 150); g.fillText('WEDDING PHOTO GALLERY', W / 2, 220); g.letterSpacing = '0px';
    g.fillStyle = '#3a3128'; g.font = '500 150px "Noto Serif KR",serif'; g.fillText(settings.groom || '', W / 2, 380);
    g.fillStyle = '#c3a366'; g.font = 'italic 96px "Noto Serif KR",serif'; g.fillText('&', W / 2, 475);
    g.fillStyle = '#3a3128'; g.font = '500 150px "Noto Serif KR",serif'; g.fillText(settings.bride || '', W / 2, 610);
    g.fillStyle = '#7a6a55'; g.font = '400 42px "Noto Serif KR",serif'; g.fillText(`${settings.date || ''}`, W / 2, 695); g.fillText(`${settings.venue || ''}`, W / 2, 750);
  });
  // Welcome sign enlarged (default 1.5×; board, lettering and border scale together around the same centre).
  const grp = new THREE.Group(); grp.position.set(x, y, z + .14); grp.scale.setScalar(scale); w.scene.add(grp);
  grp.add(new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.3, .12), M.gold));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 3.0), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color().setRGB(1.18, 1.18, 1.18) })); face.position.z = .07; grp.add(face);
}

// ---- 유리 볼트 + 아치 리브(2층 계단홀에서도 같은 단면을 쓴다) ----
function addVault(w, M, centerZ, len, ribZs, y0 = 0) {
  for (const z of ribZs) {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-4.8, H - .04 + y0, z), new THREE.Vector3(0, H + 2 + y0, z), new THREE.Vector3(4.8, H - .04 + y0, z));
    const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, .07, 8), M.ivory); w.scene.add(rib);
    const line = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, .022, 6), M.ribGlow); line.position.y = -.07; w.scene.add(line);
  }
  w.scene.add(vault(centerZ, len, y0));
}

// 로비 뒤쪽 2층 계단홀(더블 하이트 아트리움): 앞쪽 절반은 기존 유리 볼트 천장, 뒤쪽은 2층 높이까지 트인 높은 홀.
// 그래야 반원 계단 상단과 2층 메자닌(발코니)이 1층 천장/볼트를 뚫지 않는다.
function foyerStairwell(w, M) {
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  const frontZ0 = STAIR.cz; // 유리 볼트가 덮는 앞쪽 구간의 시작 (반원 계단 지름선과 같은 z)
  b(12, .22, 12, M.floor, 0, -.12, -12);
  for (const s of [-1, 1]) {
    b(.16, H, 12, M.flatWall, s * 6, H / 2, -12); // 1층 좌우 벽
    b(1.2, .12, 6, M.ivory, s * 5.4, H - .04, -9); // 천장 가장자리 띠(볼트 앞쪽 구간만 z=-12..-6)
    const upH = FLOOR2_Y - .04;
    b(.16, upH, frontZ0 + 18, M.flatWall, s * 6, H + upH / 2, (frontZ0 - 18) / 2); // 계단홀 위쪽 벽(5.6 → 11.96)
  }
  addVault(w, M, -9, 6, [-12, -9.6, -7.2], 0); // 1층 유리 볼트(앞쪽 절반 z=-12..-6)
  addVault(w, M, -15, 6, [-12, -15], FLOOR2_Y); // 계단홀 위 2층 높이 유리 볼트(z=-18..-12)
}

// 두 점을 잇는 가느다란 금속 막대(난간살·핸드레일에 쓴다).
function rod(w, a, b, r, mat, seg = 8) {
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.position.copy(a).addScaledVector(dir, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = false; w.scene.add(m); return m;
}

// 대리석 부채꼴 디딤판 지오메트리. 각도 a는 +z에서 +x 쪽으로 잰다.
function treadGeometry(rIn, rOut, a0, a1, thickness) {
  const sh = new THREE.Shape(), P = (r, a) => [r * Math.sin(a), r * Math.cos(a)];
  const [x0, z0] = P(rOut, a0), [x2, z2] = P(rIn, a1), [x3, z3] = P(rIn, a0);
  sh.moveTo(x0, z0);
  // 도형 좌표 (u,v) = (x,z). 반지름 r, 각도 a 인 점은 표준 각도 β = π/2 − a 위치.
  sh.absarc(0, 0, rOut, Math.PI / 2 - a0, Math.PI / 2 - a1, true);
  sh.lineTo(x2, z2); sh.absarc(0, 0, rIn, Math.PI / 2 - a1, Math.PI / 2 - a0, false); sh.lineTo(x3, z3); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: thickness, bevelEnabled: false, curveSegments: 10 });
  geo.rotateX(Math.PI / 2); // (x,z) 평면 → 수평면, 압출은 아래로(윗면이 y=0)
  return geo;
}

// 수평 난간(핸드레일 + 바닥 레일 + 세로 난간살).
function railing(w, M, ax, az, bx, bz, floorY, h = 1.02) {
  rod(w, new THREE.Vector3(ax, floorY + h, az), new THREE.Vector3(bx, floorY + h, bz), .03, M.gold, 10);
  rod(w, new THREE.Vector3(ax, floorY + .06, az), new THREE.Vector3(bx, floorY + .06, bz), .022, M.gold, 8);
  const len = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(len / .3));
  for (let i = 0; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; rod(w, new THREE.Vector3(x, floorY, z), new THREE.Vector3(x, floorY + h, z), .016, M.gold, 6); }
}

// 두꺼운 곡면 난간벽(스트링거벽) 지오메트리: 반지름 rA~rB, 각도 aFrom→aTo(감소), 아래 y=0 위는 ytFn(a)를 따른다.
function curvedWallGeometry(rA, rB, aFrom, aTo, ytFn, segs = 96, ybFn = () => 0) {
  const pos = [], uv = [], idx = [];
  const pushV = (x, y, z, u, v) => { pos.push(x, y, z); uv.push(u, v); return pos.length / 3 - 1; };
  const ang = i => aFrom + (aTo - aFrom) * (i / segs);
  const quad = (i0, i1, i2, i3) => { idx.push(i0, i1, i2, i0, i2, i3); };
  // 바깥면(rB) — 법선 +r
  {
    const base = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const a = ang(i), yb = ybFn(a), yt = ytFn(a), u = (aFrom - a) * rB / 6;
      pushV(rB * Math.sin(a), yb, rB * Math.cos(a), u, yb / 5.6);
      pushV(rB * Math.sin(a), yt, rB * Math.cos(a), u, yt / 5.6);
    }
    for (let i = 0; i < segs; i++) { const b0 = base + i * 2; quad(b0, b0 + 1, b0 + 3, b0 + 2); }
  }
  // 안쪽면(rA) — 법선 -r
  {
    const base = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const a = ang(i), yb = ybFn(a), yt = ytFn(a), u = (aFrom - a) * rA / 6;
      pushV(rA * Math.sin(a), yb, rA * Math.cos(a), u, yb / 5.6);
      pushV(rA * Math.sin(a), yt, rA * Math.cos(a), u, yt / 5.6);
    }
    for (let i = 0; i < segs; i++) { const b0 = base + i * 2; quad(b0, b0 + 2, b0 + 3, b0 + 1); }
  }
  // 윗면(rA..rB at yt) — 법선 +y
  {
    const base = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const a = ang(i), yt = ytFn(a), u = (aFrom - a) * ((rA + rB) / 2) / 6;
      pushV(rA * Math.sin(a), yt, rA * Math.cos(a), u, 0);
      pushV(rB * Math.sin(a), yt, rB * Math.cos(a), u, 1);
    }
    for (let i = 0; i < segs; i++) { const b0 = base + i * 2; quad(b0, b0 + 2, b0 + 3, b0 + 1); }
  }
  // 양 끝 단면(닫힌 면)
  for (const [k, a] of [[0, aFrom], [1, aTo]]) {
    const yb = ybFn(a), yt = ytFn(a), base = pos.length / 3;
    pushV(rA * Math.sin(a), yb, rA * Math.cos(a), 0, 0); pushV(rB * Math.sin(a), yb, rB * Math.cos(a), 1, 0);
    pushV(rB * Math.sin(a), yt, rB * Math.cos(a), 1, yt / 5.6); pushV(rA * Math.sin(a), yt, rA * Math.cos(a), 0, yt / 5.6);
    if (k === 0) quad(base, base + 1, base + 2, base + 3); else quad(base, base + 3, base + 2, base + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

// 곡선 난간(아크형): 상단 손잡이·바닥 레일 + 세로 난간살.
function arcRailing(w, M, r, aFrom, aTo, floorY, h = 1.02) {
  const top = [], bot = [];
  for (let i = 0; i <= 48; i++) { const a = aFrom + (aTo - aFrom) * i / 48; top.push(new THREE.Vector3(STAIR.cx + r * Math.sin(a), floorY + h, STAIR.cz + r * Math.cos(a))); bot.push(new THREE.Vector3(STAIR.cx + r * Math.sin(a), floorY + .06, STAIR.cz + r * Math.cos(a))); }
  w.scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(top), 96, .03, 10), M.gold));
  w.scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bot), 96, .022, 8), M.gold));
  const N = Math.max(6, Math.round(Math.abs(aTo - aFrom) * r / .3));
  for (let i = 0; i <= N; i++) { const a = aFrom + (aTo - aFrom) * i / N, x = STAIR.cx + r * Math.sin(a), z = STAIR.cz + r * Math.cos(a); rod(w, new THREE.Vector3(x, floorY, z), new THREE.Vector3(x, floorY + h, z), .016, M.gold, 6); }
}

// 반원 계단(180°). 배치·치수는 위 STAIR 상수와 정확히 같아야 보행 로직이 맞는다.
// 모든 층이 같은 자리에서 같은 모양의 계단을 쓴다: baseLevel 층 로비 왼쪽 앞(입구, s=0)에서 반원을 돌아
// 오른쪽 앞(상단 출구, s=steps)에서 z=cz 지름선을 넘어 baseLevel+1 층 로비 바닥으로 곧장 걸어 나간다.
// 중앙 기둥 없이 반원형으로 트인 중앙 공간(웰)을 안쪽·바깥쪽 곡면 난간벽이 감싸고, 대리석 디딤판이 반원을 따라 오른다.
// 상단 출구는 계단 전체 폭(rIn..rOut = 1.8m)이 활짝 열려 있다 — 바깥 난간벽도 inner wall과 같은 z=cz 선에서 끝난다.
export function buildStaircase(w, M, baseLevel = 0) {
  const base = floorY(baseLevel), top = floorY(baseLevel + 1);
  const { cx, cz, rIn, rOut, wallT, wallH, steps, rise, delta, a0 } = STAIR;
  const ang = s => a0 + s * delta; // s=0 입구(왼쪽 앞) → s=steps 상단(오른쪽 앞)
  const hAt = a => base + THREE.MathUtils.clamp((a0 - a) / Math.PI, 0, 1) * FLOOR_HEIGHT; // 그 각도의 계단 높이(연속, 절대 y)
  const wallMat = M.plaster.clone(); wallMat.side = THREE.DoubleSide;
  // 1) 크림화이트 대리석 디딤판(쐐기 부채꼴) — 두께를 단 높이만큼 줘 디딤판 사이(라이저)까지 막는다.
  const thick = rise + .012;
  for (let i = 1; i <= steps; i++) {
    const aHi = ang(i - 1), aLo = ang(i) - .006;
    const tread = new THREE.Mesh(treadGeometry(rIn, rOut, aLo, aHi, thick), M.marble);
    tread.position.set(cx, base + i * rise, cz); tread.castShadow = true; tread.receiveShadow = true; tread.name = `stair-tread-${i}`; w.scene.add(tread);
    // 얇은 골드 노징 라인 — 사람이 딛고 오르는 앞 모서리(aHi)를 따라
    const nose = new THREE.Mesh(new THREE.RingGeometry(rIn + .02, rOut - .02, 24, 1, (aHi - .04) - Math.PI / 2, .04), M.gold);
    nose.rotation.x = -Math.PI / 2; nose.position.set(cx, base + i * rise + .005, cz); w.scene.add(nose);
  }
  // 2) 안쪽·바깥쪽 두툼한 곡면 난간벽 — 아이보리-블러시 회벽, 높이는 디딤판 높이 + wallH.
  //    둘 다 a=π/2(지름선 z=cz)에서 끝난다: 그 선에서 계단 폭 1.8m가 통째로 열린 상단 출구.
  const wallTop = a => hAt(a) + wallH;
  const innerWall = new THREE.Mesh(curvedWallGeometry(rIn - wallT, rIn, a0, a0 - Math.PI, wallTop, 96, () => base), wallMat);
  innerWall.position.set(cx, 0, cz); innerWall.castShadow = true; innerWall.receiveShadow = true; innerWall.name = 'stair-inner-wall'; w.scene.add(innerWall);
  const outerWall = new THREE.Mesh(curvedWallGeometry(rOut, rOut + wallT, a0, Math.PI / 2, wallTop, 96, () => base), wallMat);
  outerWall.position.set(cx, 0, cz); outerWall.castShadow = true; outerWall.receiveShadow = true; outerWall.name = 'stair-outer-wall'; w.scene.add(outerWall);
  // 2b) 안쪽·바깥쪽 벽 마감: 아이보리 걸레받이 + 대드 패널/캡 + 골드 라인 — 방 벽 몰딩과 같은 톤으로 곡면 벽을 다듬는다.
  const rFace = rIn - wallT, rBack = rOut + wallT;
  const band = (rA2, rB2, yB, yT, mat, aF = a0, aT = a0 - Math.PI) => { const m = new THREE.Mesh(curvedWallGeometry(rA2, rB2, aF, aT, () => base + yT, 96, () => base + yB), mat); m.position.set(cx, 0, cz); m.receiveShadow = true; w.scene.add(m); return m; };
  band(rFace - .04, rFace + .002, 0, .34, M.ivory); // 웰 쪽 걸레받이
  band(rBack - .002, rBack + .04, 0, .34, M.ivory); // 바깥쪽(옆 통로 쪽) 걸레받이
  band(rFace - .018, rFace + .001, .34, 1.30, M.dado, 4.5, Math.PI / 2); // 대드 패널(벽이 충분히 높은 구간만)
  band(rFace - .05, rFace + .001, 1.30, 1.40, M.ivory, 4.5, Math.PI / 2); // 대드 캡 몰딩
  {
    const pts = []; for (let i = 0; i <= 96; i++) { const a = a0 - Math.PI * i / 96; pts.push(new THREE.Vector3(cx + (rFace - .02) * Math.sin(a), base + 1.46, cz + (rFace - .02) * Math.cos(a))); }
    w.scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, .022, 8), M.gold)); // 얇은 골드 라인
  }
  // 3) 브러시드 앤틱 골드 코핑(상단 테두리/핸드레일) + 상·하단 뉴얼 포스트
  const coping = (rMid, aF, aT) => {
    const pts = []; for (let i = 0; i <= 64; i++) { const a = aF + (aT - aF) * i / 64; pts.push(new THREE.Vector3(cx + rMid * Math.sin(a), hAt(a) + wallH + .03, cz + rMid * Math.cos(a))); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, .05, 10), M.gold); m.castShadow = false; m.name = 'stair-gold-coping'; w.scene.add(m);
  };
  coping(rIn - wallT / 2, a0, a0 - Math.PI);
  coping(rOut + wallT / 2, a0, Math.PI / 2);
  const newel = (r, a, baseY, hgt) => { const x = cx + r * Math.sin(a), z = cz + r * Math.cos(a); rod(w, new THREE.Vector3(x, baseY, z), new THREE.Vector3(x, baseY + hgt, z), .05, M.gold, 12); const fin = new THREE.Mesh(new THREE.SphereGeometry(.09, 18, 14), M.gold); fin.position.set(x, baseY + hgt + .07, z); w.scene.add(fin); };
  newel(rIn - wallT / 2, a0, base, wallH + .22); newel(rOut + wallT / 2, a0, base, wallH + .22); // 입구 쪽 두 끝
  newel(rIn - wallT / 2, a0 - Math.PI, top, wallH + .2); newel(rOut + wallT / 2, Math.PI / 2, top, wallH + .24); // 상단 출구 좌우 두 끝
}

// ---- 로비(계단홀) 헬퍼: 모든 층이 같은 z=-18…-6 로비를 쓴다 ----
// 위층 바닥이 덮는 층(1층)의 로비 천장: 반원 계단이 지나가는 구멍(r<rOut, z<cz)을 뚫은 따뜻한 실내 천장.
function foyerWellCeiling(w, M, y0 = 0) {
  const { rOut, cz } = STAIR, halfX = 6, sh = new THREE.Shape();
  // 바깥 윤곽: 로비 전체(z=-18…-6) 직사각형. 안쪽 구멍: 반원 계단이 지나가는 반원(r<rOut, z<cz) — 지름선(z=cz)에서 닫는다.
  sh.moveTo(-halfX, -18); sh.lineTo(halfX, -18); sh.lineTo(halfX, -6); sh.lineTo(-halfX, -6); sh.lineTo(-halfX, -18);
  const hole = new THREE.Path(); hole.moveTo(rOut, cz); hole.absarc(0, cz, rOut, 0, -Math.PI, true); hole.lineTo(rOut, cz); sh.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: .14, bevelEnabled: false, curveSegments: 64 });
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, M.ceiling); mesh.position.set(0, CEIL_H + .14 + y0, 0); mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'foyer-ceiling'; w.scene.add(mesh);
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  // 앞쪽 띠(z=-12…-6)의 천장 디테일: 가로 보 · 중앙 발광 패널 · 측면 코브 조명.
  for (const z of [-10.2, -7.8]) b(11.7, .15, .15, M.ivory, 0, CEIL_H - .075 + y0, z);
  b(3.2, .03, 3.4, M.ceilGlow, 0, CEIL_H - .015 + y0, -9.2);
  for (const s of [-1, 1]) {
    b(3.4, .05, .07, M.gold, 0, CEIL_H - .04 + y0, -9.2 + s * 1.78);
    b(.07, .05, 3.55, M.gold, s * 1.68, CEIL_H - .04 + y0, -9.2);
    b(.09, .06, 5.2, M.cove, s * 5.74, CEIL_H - .21 + y0, -9.2);
  }
}
// 위층이 덮는 로비: 좌우 벽(평면 마감) + 따뜻한 천장. 바닥은 층에 따라 따로 깔린다(1층은 아래에서, 위층은 upperFloorSlab).
function coveredFoyer(w, M, y0 = 0) {
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  for (const s of [-1, 1]) { b(.16, CEIL_H, 12, M.flatWall, s * 6, y0 + CEIL_H / 2, -12); b(1.2, .12, 12, M.ivory, s * 5.4, y0 + CEIL_H - .1, -12); }
  foyerWellCeiling(w, M, y0);
}
// 최상층 로비: 같은 로비를 유리 볼트로 덮는다(하늘 채광).
function topFoyer(w, M, y0 = 0) {
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  for (const s of [-1, 1]) { b(.16, H, 12, M.flatWall, s * 6, y0 + H / 2, -12); b(1.2, .12, 12, M.ivory, s * 5.4, y0 + H - .04, -12); }
  addVault(w, M, -12, 12, [-17.5, -14.75, -12, -9.25, -6.5], y0);
}
// 위층(2층 이상) 로비 바닥 슬래브: z -18…-6 전체에서 반원 계단이 지나가는 구멍(r<rOut, z<cz)만 뺀 대리석 바닥.
// 구멍 둘레에는 골드 아크 난간, 지름선(z=cz)에는 웰 보호 난간을 세운다. 위로 계단이 더 있는 층은 왼쪽 입구를 열어 둔다.
function upperFloorSlab(w, M, level, hasStairAbove) {
  const y = floorY(level), { cz, rOut, rIn, wallT, a0, halfX } = STAIR, sh = new THREE.Shape();
  // 바깥 윤곽: 로비 전체(z=-18…-6) 직사각형. 안쪽 구멍: 반원 계단이 지나가는 반원(r<rOut, z<cz) — 지름선(z=cz)에서 닫는다.
  // (1층 로비 천장 foyerWellCeiling 과 똑같은 구멍이라 계단이 위층 바닥을 뚫고 그대로 올라온다.)
  sh.moveTo(-halfX, -18); sh.lineTo(halfX, -18); sh.lineTo(halfX, -6); sh.lineTo(-halfX, -6); sh.lineTo(-halfX, -18);
  const hole = new THREE.Path(); hole.moveTo(rOut, cz); hole.absarc(0, cz, rOut, 0, -Math.PI, true); hole.lineTo(rOut, cz); sh.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: .22, bevelEnabled: false, curveSegments: 64 });
  geo.rotateX(Math.PI / 2);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 12, uv.getY(i) / 12); // 방 바닥과 같은 대리석 타일 크기
  const slab = new THREE.Mesh(geo, M.floor); slab.position.set(0, y, 0); slab.castShadow = false; slab.receiveShadow = true; slab.name = `floor-${level + 1}f`; w.scene.add(slab);
  arcRailing(w, M, rOut + .06, a0, Math.PI / 2, y); // 구멍 가장자리 보호 난간(상단 출구 오른쪽 끝까지)
  if (hasStairAbove) railing(w, M, -(rIn - wallT / 2), cz, rIn - wallT / 2, cz, y); // 웰 위 지름선만 (왼쪽은 위층 계단 입구)
  else railing(w, M, -(rOut + .06), cz, rIn - wallT / 2, cz, y); // 최상층: 웰 + 아래 계단이 올라오는 왼쪽 입구까지 막는다
}

// floors: 아래층부터 위층 순서의 배열 [{ level, id, rooms, title:{subtitle,name} }].
// 층마다 같은 +z 평면(로비 z=-18…-6 → 포털 z=-6 → ROOM i 중심 z=i*12 → 끝벽 z=42)을 그대로 위로 쌓는다.
// 최상층(마지막 항목)만 유리 볼트 채광을 두고, 그 아래 층들은 위층 바닥이 덮으므로 따뜻한 실내 천장·간접등으로 밝게 유지한다.
// 층과 층 사이에는 반원 계단을 하나씩 올린다. 그래서 3·4층은 floors 배열에 항목만 더하면 천장·계단·조명·충돌·카메라가 자동으로 따라간다.
export function buildShell(w, M, floors, settings) {
  const pearlMat = new THREE.MeshStandardMaterial({ color: '#fff8e8', emissive: '#ffe5b0', emissiveIntensity: 1.6, roughness: .22 });
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  const topLevel = floors.length - 1;
  // 진주 펜던트: 최상층은 유리 볼트(리브)까지, 덮인 층은 실내 천장까지 와이어가 닿는다.
  const pearls = (zc, y0 = 0, level = 0) => {
    const ceilTop = (level === topLevel ? H + .9 : CEIL_H) + y0;
    for (const [x, y, rad] of [[0, 4.6, .2], [-.34, 4.1, .14], [.3, 3.85, .17]]) {
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(rad, 20, 16), pearlMat); pearl.position.set(x, y + y0, zc); w.scene.add(pearl);
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, ceilTop - (y + y0), 6), M.gold); wire.position.set(x, (ceilTop + y + y0) / 2, zc); w.scene.add(wire);
    }
  };
  // 뒤쪽 벽(z=-18): 1층부터 최상층 벽 상단까지 이어지는 한 장의 벽. 웰컴 사인은 1층 부분에 걸린다.
  const backH = floorY(topLevel) + H;
  b(12, backH, .2, M.plaster, 0, backH / 2, -18);
  if (floors.length > 1) welcomeSign(w, M, -18, settings, { x: -2.2, y: 5.0, scale: .54 }); // 반원 계단 곡면 벽 위로 비쳐 보이게 왼쪽·위쪽에 줄여서
  else welcomeSign(w, M, -18, settings);

  for (const f of floors) {
    const level = f.level, y0 = floorY(level), isTop = level === topLevel, rooms = f.rooms, n = rooms.length;
    // ---- 로비(z=-18…-6) ----
    if (level === 0) {
      if (floors.length > 1) { b(12, .22, 12, M.floor, 0, -.12, -12); coveredFoyer(w, M, y0); }
      else bay(w, M, -12, 12, [-2.2, 0, 2.2], false, true); // 단층: 기존 1층 로비(전체 유리 볼트)
    } else {
      upperFloorSlab(w, M, level, level < topLevel);
      if (isTop) topFoyer(w, M, y0); else coveredFoyer(w, M, y0);
    }
    // ---- 입구 포털(z=-6): 로비에서 앞쪽(+z)으로 ROOM 01 ----
    portal(w, M, -6, f.title, rooms[0], y0);
    // ---- 전시실: 모든 층이 1층과 같은 +z 위치(z=0,12,24,36)에 수직으로 쌓인다 ----
    for (let i = 0; i < n; i++) {
      const z = i * 12; bay(w, M, z, 12, [-5.5, -2.75, 0, 2.75, 5.5], true, false, { y0, top: isTop });
      pearls(z, y0, level);
      if (i < n - 1) portal(w, M, z + 6, rooms[i + 1], rooms[i], y0);
    }
    b(12, isTop ? H : CEIL_H, .2, M.plaster, 0, (isTop ? H : CEIL_H) / 2 + y0, n * 12 - 6);
    // ---- 위층으로 오르는 반원 계단 (최상층에는 없다) ----
    if (level < topLevel) buildStaircase(w, M, level);
  }
}
