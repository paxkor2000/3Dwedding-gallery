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
// 반원 계단 사양 — main.js 의 보행·충돌·카메라 로직과 그대로 공유한다. 모든 층의 계단이 같은 자리·모양을 쓴다(층→층+1).
// 로비 뒷선(z=cz=-18)을 지름선으로 삼아 그 바깥(z<-18)의 열린 계단실 안에서 펼쳐지는 180°(반원) 계단:
// 중앙 기둥 없이 반원형으로 트인 중앙 공간(웰)을 안쪽·바깥쪽 두툼한 곡면 난간벽이 감싸고,
// 왼쪽 앞(입구, s=0)에서 반원을 돌아 오른쪽 앞(상단 출구, s=steps)으로 오른다.
// 각도 a는 +z에서 +x 쪽으로 재고, 진행률 s가 커질수록 a는 delta(음수)만큼 줄어든다: a(s) = a0 + s*delta.
// 입구·상단 출구는 모두 z=cz 지름선 위에 있고, 뒷벽 없이 열린 계단실 앞 경계의 통행 폭(REAR_ARCH)과 정확히 맞물린다.
export const STAIR = Object.freeze({
  cx: 0, cz: -18, rIn: 2.4, rOut: 4.2, wallT: 0.2, wallH: 0.92,
  steps: 34, sweep: Math.PI, rise: FLOOR_HEIGHT / 34, delta: -Math.PI / 34, a0: (Math.PI * 3) / 2,
  halfX: 5.92,
});
// 열린 계단실 앞 경계(z=-18)의 계단 통행 폭 — 다층 모드에서는 뒷벽·아치가 없어지고, 이 폭만 비워 둔 채
// 위층 로비 가장자리에 낮은 골드 난간이 선다. 보행·카메라 판정도 이 폭을 그대로 쓴다.
// 레벨 L의 경계: 왼쪽 = L층에서 위층(L+1)으로 오르는 계단 입구(최상층에는 없음),
//              오른쪽 = 아래층(L-1)에서 올라온 계단의 출구(1층에는 없음).
// 폭은 계단 폭(rIn..rOut = 1.8m)과 정확히 같다. cx: 중심 x (= (rIn+rOut)/2), halfW: 반폭.
// (spring/rise/depth 는 이전 아치형 개구부 시절 값으로, 단층 분기와의 호환을 위해 남겨 둔다.)
export const REAR_ARCH = Object.freeze({ cx: (2.4 + 4.2) / 2, halfW: .9, spring: 2.5, rise: .9, depth: .2 });
// 뒷선(z=-18) 바깥 계단실(z < -18) 내부 치수 — main.js 카메라 클램핑과 공유한다.
// halfX/zMin: 내부 벽면, wallT: 외벽 두께, topClear: 최상층 바닥 위로 유리 볼트(채광) 스프링까지의 높이.
export const STAIR_HALL = Object.freeze({ halfX: 4.6, zMin: -22.6, wallT: .2, topClear: 2.9 });
// 위층(2층 이상) 로비 가장자리 낮은 골드 난간 치수 — main.js 카메라 클램핑과 공유한다.
export const RAILING = Object.freeze({ height: .98, z: -17.92, postR: .028, railR: .034, balusterR: .011 });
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
      if (o === ribs[0]) w.scene.add(vault(vaultSpec.z, vaultSpec.len, y0, M));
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

// Barrel vault over each bay. Default is a translucent glass skylight; opaque=true renders the same arch in opaque
// blush plaster (M.plaster) so the stair hall ceiling matches the walls (user request 2026-12-25).
function vault(zc, L, y0 = 0, M = null, opaque = false) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true, Math.PI / 2, Math.PI);
  let mat;
  if (opaque && M) { mat = M.plaster.clone(); mat.side = THREE.DoubleSide; }
  else mat = new THREE.MeshPhysicalMaterial({ color: '#f5efe4', transparent: true, opacity: .1, roughness: .1, side: THREE.DoubleSide, depthWrite: false });
  const m = new THREE.Mesh(geo, mat); m.castShadow = false;
  if (opaque) m.name = 'stair-hall-vault';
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

// ---- 볼트 + 아치 리브(계단실·최상층 로비에서도 같은 단면을 쓴다) ----
// opts.opaque: 계단실처럼 유리 대신 벽과 같은 불투명 블러시 회벽 볼트로 덮는다.
function addVault(w, M, centerZ, len, ribZs, y0 = 0, opts = {}) {
  for (const z of ribZs) {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-4.8, H - .04 + y0, z), new THREE.Vector3(0, H + 2 + y0, z), new THREE.Vector3(4.8, H - .04 + y0, z));
    const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, .07, 8), M.ivory); w.scene.add(rib);
    const line = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, .022, 6), M.ribGlow); line.position.y = -.07; w.scene.add(line);
  }
  w.scene.add(vault(centerZ, len, y0, M, !!opts.opaque));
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

// 반원 계단(180°). 배치·치수는 위 STAIR 상수와 정확히 같아야 보행 로직이 맞는다.
// 모든 층이 같은 자리에서 같은 모양의 계단을 쓴다: 뒷벽(z=cz=-18) 바깥 계단실의 왼쪽 앞(입구, s=0)에서 반원을 돌아
// 오른쪽 앞(상단 출구, s=steps)에서 z=cz 지름선을 넘어 baseLevel+1 층 로비 바닥으로 아치 개구부를 지나 걸어 나간다.
// 중앙 기둥 없이 반원형으로 트인 중앙 공간(웰)을 안쪽·바깥쪽 곡면 난간벽이 감싸고, 대리석 디딤판이 반원을 따라 오른다.
// 입구·상단 출구는 모두 계단 전체 폭(rIn..rOut = 1.8m)이고, 뒷벽의 아치형 개구부(REAR_ARCH, 폭 1.8m)와 정확히 겹친다.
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
    tread.position.set(cx, base + i * rise, cz); tread.castShadow = false; tread.receiveShadow = true; tread.name = `stair-tread-${i}`; w.scene.add(tread);
    // 얇은 골드 노징 라인 — 사람이 딛고 오르는 앞 모서리(aHi)를 따라
    const nose = new THREE.Mesh(new THREE.RingGeometry(rIn + .02, rOut - .02, 24, 1, (aHi - .04) - Math.PI / 2, .04), M.gold);
    nose.rotation.x = -Math.PI / 2; nose.position.set(cx, base + i * rise + .005, cz); w.scene.add(nose);
  }
  // 2) 안쪽·바깥쪽 두툼한 곡면 난간벽 — 아이보리-블러시 회벽, 높이는 디딤판 높이 + wallH.
  //    둘 다 a=π/2(지름선 z=cz)에서 끝난다: 그 선에서 계단 폭 1.8m가 통째로 열린 상단 출구.
  const wallTop = a => hAt(a) + wallH;
  const innerWall = new THREE.Mesh(curvedWallGeometry(rIn - wallT, rIn, a0, a0 - Math.PI, wallTop, 96, () => base), wallMat);
  innerWall.position.set(cx, 0, cz); innerWall.castShadow = false; innerWall.receiveShadow = true; innerWall.name = 'stair-inner-wall'; w.scene.add(innerWall);
  const outerWall = new THREE.Mesh(curvedWallGeometry(rOut, rOut + wallT, a0, Math.PI / 2, wallTop, 96, () => base), wallMat);
  outerWall.position.set(cx, 0, cz); outerWall.castShadow = false; outerWall.receiveShadow = true; outerWall.name = 'stair-outer-wall'; w.scene.add(outerWall);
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
  // 4) 오른쪽 앞(상단 출구) 아래 뚫린 공간 마감 — 계단 우하부(x > 0, z < -18)의 틈을 블러시 회벽 벽면으로 채워,
  //    1F 로비에서 뒤를 봤을 때 디딤판 밑면·뒷면과 빈 계단 밑 공간이 들여다보이지 않게 한다.
  //    x: 안쪽 곡면 벽(rIn)부터 계단실 외벽(halfX)까지 — 바깥 곡면 벽 끝과 계단실 외벽 사이의 좁은 틈도 함께 막는다.
  //    y: 이 층 바닥 ~ 위층 바닥 바로 아래(2F 슬래브·최상단 디딤판과 겹치지 않게 1.5cm 낮춤).
  //    통행 폭(rIn..rOut)과 위층 오른쪽 출구(x 2.4..4.2, 위층 바닥 높이)는 그대로 열려 있다.
  {
    const x0 = cx + rIn, x1 = STAIR_HALL.halfX, closeW = x1 - x0, closeX = (x0 + x1) / 2, bandH = FLOOR_HEIGHT - .015;
    const wall = w.box(closeW, bandH, .2, M.plaster, closeX, base + bandH / 2, -18);
    wall.name = `understair-closure-${baseLevel}`;
    // 로비 벽(날개 벽)과 같은 회벽 타일 밀도로 UV 보정.
    const uv = wall.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * closeW / 6, uv.getY(i) * bandH / 6.5);
    // 로비 쪽(앞면) 마감: 아이보리 걸레받이 + 얇은 골드 라인 + 상단 크라운 몰딩 — 좌우 날개 벽과 같은 톤.
    const trim = (tw, th, td, mat, ty, tz) => { const m = w.box(tw, th, td, mat, closeX, base + ty, tz); m.name = `understair-closure-trim-${baseLevel}`; return m; };
    trim(closeW, .34, .03, M.ivory, .17, -17.885);
    trim(closeW, .028, .02, M.gold, .36, -17.875);
    trim(closeW, .12, .05, M.ivory, FLOOR_HEIGHT - .12, -17.87);
  }
}

// ---- 로비 헬퍼: 모든 층이 같은 z=-18…-6 로비를 쓴다. 계단은 이제 뒷벽(z=-18) 바깥 계단실에만 있다 ----
// 위층 바닥이 덮는 층(1층)의 로비 천장: 로비 전체(z=-18…-6)를 빈틈없이 덮는 따뜻한 실내 천장(계단 구멍 없음).
function foyerCeiling(w, M, y0 = 0) {
  const halfX = 6, sh = new THREE.Shape();
  sh.moveTo(-halfX, -18); sh.lineTo(halfX, -18); sh.lineTo(halfX, -6); sh.lineTo(-halfX, -6); sh.lineTo(-halfX, -18);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: .14, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, M.ceiling); mesh.position.set(0, CEIL_H + .14 + y0, 0); mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'foyer-ceiling'; w.scene.add(mesh);
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  // 로비 전체를 고르게 덮는 가로 보 · 중앙 발광 패널 · 골드 테두리 · 측면 코브 조명.
  for (const z of [-16.2, -13.8, -11.4, -9.0, -6.6]) b(11.7, .15, .15, M.ivory, 0, CEIL_H - .075 + y0, z);
  b(2.9, .03, 8.6, M.ceilGlow, 0, CEIL_H - .015 + y0, -11.4);
  for (const s of [-1, 1]) {
    b(3.1, .05, .07, M.gold, 0, CEIL_H - .04 + y0, -11.4 + s * 4.38);
    b(.07, .05, 8.85, M.gold, s * 1.55, CEIL_H - .04 + y0, -11.4);
    b(.09, .06, 11.2, M.cove, s * 5.74, CEIL_H - .21 + y0, -11.4);
  }
}
// 위층이 덮는 로비: 좌우 벽(평면 마감) + 따뜻한 천장. 바닥은 층에 따라 따로 깔린다(1층은 아래에서, 위층은 upperFloorSlab).
function coveredFoyer(w, M, y0 = 0) {
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  for (const s of [-1, 1]) { b(.16, CEIL_H, 12, M.flatWall, s * 6, y0 + CEIL_H / 2, -12); b(1.2, .12, 12, M.ivory, s * 5.4, y0 + CEIL_H - .1, -12); }
  foyerCeiling(w, M, y0);
}
// 최상층 로비: 같은 로비를 유리 볼트로 덮는다(하늘 채광).
function topFoyer(w, M, y0 = 0) {
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  for (const s of [-1, 1]) { b(.16, H, 12, M.flatWall, s * 6, y0 + H / 2, -12); b(1.2, .12, 12, M.ivory, s * 5.4, y0 + H - .04, -12); }
  addVault(w, M, -12, 12, [-17.5, -14.75, -12, -9.25, -6.5], y0);
}
// 위층(2층 이상) 로비 바닥 슬래브: z -18…-6 로비 전체를 빈틈없이 덮는 대리석 바닥(계단 구멍·난간 없음 — 계단은 뒷벽 바깥).
function upperFloorSlab(w, M, level) {
  const y = floorY(level), halfX = 6, sh = new THREE.Shape();
  sh.moveTo(-halfX, -18); sh.lineTo(halfX, -18); sh.lineTo(halfX, -6); sh.lineTo(-halfX, -6); sh.lineTo(-halfX, -18);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: .22, bevelEnabled: false });
  geo.rotateX(Math.PI / 2);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 12, uv.getY(i) / 12); // 방 바닥과 같은 대리석 타일 크기
  const slab = new THREE.Mesh(geo, M.floor); slab.position.set(0, y, 0); slab.castShadow = false; slab.receiveShadow = true; slab.name = `floor-${level + 1}f`; w.scene.add(slab);
}

// ---- 오픈 계단실(z < -18) + 로비 뒷선(z=-18) 좌우 날개 벽 ----
// 다층 모드에서는 로비(z=-18…-6)와 계단실 사이를 막던 뒷벽(z=-18, rear-wall-*)과 아치 몰딩·로비 쪽 기둥을 두지 않는다.
// 탁 트인 복층 계단 아트리움: 로비 폭(x=-6…6)과 계단실 폭(STAIR_HALL.halfX=4.6)이 다른 좌우 구간(x=±4.6…±6.0)만
// 층별 날개 벽으로 막아 빈 틈·허공이 새지 않게 한다. 높이는 뒷벽 밴드와 같은 그 층 밴드 높이(1층=FLOOR_HEIGHT, 최상층=H).
function rearWingWall(w, M, level, y0, bandH) {
  const { halfX } = STAIR_HALL, wingW = 6 - halfX, xc = (halfX + 6) / 2;
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  for (const s of [-1, 1]) {
    const wall = b(wingW, bandH, .2, M.plaster, s * xc, y0 + bandH / 2, -18);
    wall.name = `rear-wing-${level}-${s < 0 ? 'L' : 'R'}`;
    // 벽 plaster 타일 밀도를 로비 벽과 맞춘다(1.4m 폭 × 밴드 높이).
    const uv = wall.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * wingW / 6, uv.getY(i) * bandH / 6.5);
    // 로비 쪽(앞면) 마감: 아이보리 걸레받이 + 얇은 골드 라인 + 상단 크라운 몰딩(계단실 외벽과 같은 톤)
    b(wingW, .34, .03, M.ivory, s * xc, y0 + .17, -17.885);
    b(wingW, .028, .02, M.gold, s * xc, y0 + .36, -17.875);
    b(wingW, .12, .05, M.ivory, s * xc, y0 + bandH - .12, -17.87);
  }
}
// 위층(2층 이상) 로비의 열린 앞 가장자리(z=-18)에 서는 낮은 골드 난간.
// 계단 상단 출구(오른쪽 x=cx±halfW)와, 중간 층이면 위층으로 오르는 입구(왼쪽 x=-cx±halfW)만 비워 두고
// 노출된 바닥 끝선 전체에 핸드레일 + 수직 난간살 + 포스트(높이 0.98m)를 세운다.
function frontEdgeRailings(w, M, level, topLevel) {
  const y0 = floorY(level), { cx, halfW } = REAR_ARCH, { halfX } = STAIR_HALL;
  const gaps = [[cx - halfW, cx + halfW]];                    // 오른쪽: 아래층에서 올라오는 계단 출구
  if (level < topLevel) gaps.push([-cx - halfW, -cx + halfW]); // 중간 층: 위층으로 오르는 계단 입구
  gaps.sort((a, b) => a[0] - b[0]);
  const segs = []; let x = -halfX;
  for (const [a, b] of gaps) { if (a > x + .02) segs.push([x, a]); x = Math.max(x, b); }
  if (x < halfX - .02) segs.push([x, halfX]);
  segs.forEach(([xa, xb], i) => frontRailRun(w, M, xa, xb, y0, `front-railing-${level}-${i}`));
}
// 난간 한 구간(직선): 포스트(밑동·구슬 장식) + 핸드레일·아래 가로대 + 수직 난간살.
function frontRailRun(w, M, xa, xb, y0, name) {
  const { height, z, postR, railR, balusterR } = RAILING, grp = new THREE.Group(); grp.name = name; w.scene.add(grp);
  const add = m => { m.castShadow = false; grp.add(m); return m; };
  const n = Math.max(1, Math.ceil((xb - xa) / 1.5)), postXs = [];
  for (let i = 0; i <= n; i++) postXs.push(xa + (xb - xa) * i / n);
  for (const px of postXs) {
    const post = add(new THREE.Mesh(new THREE.CylinderGeometry(postR, postR, height + .05, 10), M.gold)); post.position.set(px, y0 + (height + .05) / 2, z);
    const foot = add(new THREE.Mesh(new THREE.CylinderGeometry(postR * 1.7, postR * 1.9, .05, 12), M.gold)); foot.position.set(px, y0 + .025, z);
    const fin = add(new THREE.Mesh(new THREE.SphereGeometry(.055, 14, 10), M.gold)); fin.position.set(px, y0 + height + .075, z);
  }
  const bar = (y, r) => { const m = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, xb - xa, 10), M.gold)); m.rotation.z = Math.PI / 2; m.position.set((xa + xb) / 2, y0 + y, z); return m; };
  bar(height, railR); // 핸드레일
  bar(.1, .016);     // 아래 가로대
  for (let bx = xa + .125; bx < xb - .02; bx += .125) {
    if (postXs.some(px => Math.abs(px - bx) < .07)) continue;
    const bal = add(new THREE.Mesh(new THREE.CylinderGeometry(balusterR, balusterR, height - .14, 6), M.gold)); bal.position.set(bx, y0 + .14 + (height - .14) / 2, z);
  }
  return grp;
}
// 열린 계단실(z<-18) 볼트와 최상층 로비 볼트가 z=-18에서 맞닿는 렌즈 모양 틈을 불투명 블러시 회벽으로 막는다.
// 두 볼트 모두 반높이 1m인 같은 타원 호라서, 아래 호(계단실 볼트 꼭대기)와 위 호(로비 볼트 바닥선) 사이가 높이 약 2.66m 띠로 남는다.
// (2026-12-25 사용자 지시: 계단실 천장 전체를 벽 색으로 — 유리 대신 벽과 같은 불투명 회벽.)
function stairHallGableWall(w, M, topLevel) {
  const yb = floorY(topLevel) + STAIR_HALL.topClear, yt = floorY(topLevel) + H - .04, half = 4.8, steps = 32;
  const arcY = (y0, x) => y0 + Math.sqrt(Math.max(0, 1 - (x / half) ** 2));
  const sh = new THREE.Shape();
  for (let i = 0; i <= steps; i++) { const x = -half + 2 * half * i / steps; i === 0 ? sh.moveTo(x, arcY(yb, x)) : sh.lineTo(x, arcY(yb, x)); }
  for (let i = steps; i >= 0; i--) { const x = -half + 2 * half * i / steps; sh.lineTo(x, arcY(yt, x)); }
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: .06, bevelEnabled: false, curveSegments: 1 });
  // 압출 도형의 기본 UV(미터 단위)를 벽과 같은 회벽 타일 밀도로 맞춘다.
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 6, pos.getY(i) / 5.6);
  const mat = M.plaster.clone(); mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.z = -18 - .03; mesh.castShadow = false; mesh.name = 'stair-hall-gable-wall'; w.scene.add(mesh);
}
// 열린 계단실(z < -18): 반원 계단이 펼쳐지는 180° 반원형 방.
// 외벽(후면·좌우)·바닥·최상부 유리 볼트까지 빈틈없이 마감해 하늘/배경이 새지 않게 하고,
// 층마다 같은 자리에 계단을 하나씩 올린다(3·4층 확장 시에도 이 함수 그대로).
function buildStairHall(w, M, floors) {
  const topLevel = floors.length - 1;
  const { halfX, zMin, wallT, topClear } = STAIR_HALL;
  const zCenter = (-18 + zMin) / 2;           // 계단실 중심 z (-20.3)
  const len = -18 - zMin;                     // 내부 깊이 (4.6)
  const spring = floorY(topLevel) + topClear; // 최상부 채광(유리 볼트)이 시작되는 높이
  const crown = spring + 1;                   // 유리 볼트 꼭대기
  const wallTop = spring + .36;               // 유리 볼트가 좌우 외벽 안쪽 면을 지나는 높이보다 높게 마감
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  // 1) 바닥 — 로비(z=-18)에서 이어지는 크림 대리석(12m 로비 바닥과 같은 타일 크기로 UV 보정)
  {
    const geo = new THREE.BoxGeometry(halfX * 2 + wallT * 2, .22, len + wallT);
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (halfX * 2 + wallT * 2) / 12, uv.getY(i) * (len + wallT) / 12);
    const floor = new THREE.Mesh(geo, M.floor); floor.position.set(0, -.12, -18 - (len + wallT) / 2); floor.castShadow = false; floor.receiveShadow = true; floor.name = 'stair-hall-floor'; w.scene.add(floor);
  }
  // 2) 좌우 외벽 · 후면 외벽 — 블러시 베네치안 회벽 + 아이보리 걸레받이 + 얇은 골드 라인 + 크라운 몰딩
  for (const s of [-1, 1]) {
    b(wallT, wallTop, len + wallT, M.plaster, s * (halfX + wallT / 2), wallTop / 2, -18 - (len + wallT) / 2);
    b(.04, .34, len - .12, M.ivory, s * (halfX - .02), .17, zCenter);
    b(.02, .028, len - .12, M.gold, s * (halfX - .05), .36, zCenter);
    b(.10, .12, len - .1, M.ivory, s * (halfX - .05), wallTop - .5, zCenter);
  }
  b(halfX * 2 + wallT * 2, crown + .14, wallT, M.plaster, 0, (crown + .14) / 2, zMin - wallT / 2); // 후면은 유리 볼트 꼭대기보다 높게 막는다
  b(halfX * 2 - .12, .34, .04, M.ivory, 0, .17, zMin + .02);
  b(halfX * 2 - .12, .028, .02, M.gold, 0, .36, zMin + .045);
  b(halfX * 2 - .1, .12, .1, M.ivory, 0, wallTop - .5, zMin + .05);
  // 3) 최상부 천장: 벽과 같은 불투명 블러시 회벽 볼트 + 리브(최상층 로비 볼트와 같은 단면) — 계단실 천장 전체를 벽색으로 통일한다.
  //    (2026-12-25 사용자 지시. 최상층 로비의 유리 볼트는 그대로 둔다.)
  addVault(w, M, zCenter, len, [zCenter - 1.45, zCenter, zCenter + 1.45], spring - (H - .04), { opaque: true });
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
  // 뒤쪽(z=-18): 다층이면 뒷벽·아치가 없는 오픈 계단실 아트리움이다. 좌우 폭 차이(±4.6…±6.0)만 층별 날개 벽으로 막고
  // 그 바깥(z<-18)에 계단실을 만든다. 웰컴 사인은 계단실 후면 벽(z=STAIR_HALL.zMin)의 반원 계단 웰 너머로 보이는 창 중앙에 건다.
  // 단층이면 기존의 한 장 벽 + 큰 웰컴 사인 그대로.
  const backH = floorY(topLevel) + H;
  if (floors.length > 1) {
    for (const f of floors) rearWingWall(w, M, f.level, floorY(f.level), f.level === topLevel ? H : FLOOR_HEIGHT);
    buildStairHall(w, M, floors);
    stairHallGableWall(w, M, topLevel);
    // 웰컴 사인은 계단실 후면 벽(STAIR_HALL.zMin)의 반원 계단 웰 너머로 1층 로비에서 보이는 창(x≈-4.6…-0.1, 웰 안쪽 벽 그림자 바깥)의 중앙에,
    // 1층 천장 끝선(6.06m) 아래로 전부 들어오고 계단 곡면벽 위로 뜨는 높이(y=6.0)에 건다.
    welcomeSign(w, M, STAIR_HALL.zMin, settings, { x: -2.3, y: 6.0, scale: .65 });
  } else {
    b(12, backH, .2, M.plaster, 0, backH / 2, -18);
    welcomeSign(w, M, -18, settings);
  }

  for (const f of floors) {
    const level = f.level, y0 = floorY(level), isTop = level === topLevel, rooms = f.rooms, n = rooms.length;
    // ---- 로비(z=-18…-6) ----
    if (level === 0) {
      if (floors.length > 1) { b(12, .22, 12, M.floor, 0, -.12, -12); coveredFoyer(w, M, y0); }
      else bay(w, M, -12, 12, [-2.2, 0, 2.2], false, true); // 단층: 기존 1층 로비(전체 유리 볼트)
    } else {
      upperFloorSlab(w, M, level);
      if (isTop) topFoyer(w, M, y0); else coveredFoyer(w, M, y0);
      frontEdgeRailings(w, M, level, topLevel); // 오픈 계단실을 내려다보는 앞 가장자리의 낮은 골드 난간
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
  // ---- 위층으로 오르는 반원 계단 (최상층에는 없다): 뒷벽 바깥 계단실 안에 층마다 같은 자리로 하나씩 ----
    if (level < topLevel) buildStaircase(w, M, level);
  }
}
