// Gilded photo frame: rounded bevelled molding, ivory mat, glass sheen, picture light, soft wall wash,
// plus (Phase 3) a warm approach-spotlight glow cone over the photo and a soft floor pool beneath it,
// both faded in smoothly by main.js when the visitor is near the frame.
import * as THREE from 'three';

function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
function moldingGeometry(w, h) {
  const shape = roundedRect(w + .26, h + .26, .07), hole = roundedRect(w + .05, h + .05, .02); shape.holes.push(hole);
  return new THREE.ExtrudeGeometry(shape, { depth: .05, bevelEnabled: true, bevelThickness: .028, bevelSize: .022, bevelSegments: 3, curveSegments: 10 });
}
let wash, spotTex, poolTex;
function washTexture() {
  if (wash) return wash; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), gr = g.createRadialGradient(128, 70, 6, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,220,240,.55)'); gr.addColorStop(.55, 'rgba(255,214,234,.14)'); gr.addColorStop(1, 'rgba(255,210,232,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  wash = new THREE.CanvasTexture(c); return wash;
}
// Warm spotlight texture: soft elliptical halo over the picture + a gentle volumetric cone falling from the picture light.
function spotlightTexture() {
  if (spotTex) return spotTex; const c = document.createElement('canvas'); c.width = 256; c.height = 320; const g = c.getContext('2d');
  const halo = g.createRadialGradient(128, 152, 8, 128, 152, 136);
  halo.addColorStop(0, 'rgba(255,228,178,.62)'); halo.addColorStop(.5, 'rgba(255,220,162,.24)'); halo.addColorStop(1, 'rgba(255,214,150,0)');
  g.fillStyle = halo; g.fillRect(0, 0, 256, 320);
  const beam = g.createLinearGradient(0, 8, 0, 300);
  beam.addColorStop(0, 'rgba(255,240,206,.78)'); beam.addColorStop(.5, 'rgba(255,226,172,.28)'); beam.addColorStop(1, 'rgba(255,220,160,0)');
  g.beginPath(); g.moveTo(92, 6); g.lineTo(164, 6); g.lineTo(248, 308); g.lineTo(8, 308); g.closePath(); g.fillStyle = beam; g.fill();
  spotTex = new THREE.CanvasTexture(c); spotTex.colorSpace = THREE.SRGBColorSpace; return spotTex;
}
// Warm floor pool: radial pool of champagne light spilled on the marble below the frame.
function poolTexture() {
  if (poolTex) return poolTex; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 6, 128, 128, 124);
  gr.addColorStop(0, 'rgba(255,226,170,.8)'); gr.addColorStop(.5, 'rgba(255,214,150,.3)'); gr.addColorStop(1, 'rgba(255,208,140,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  poolTex = new THREE.CanvasTexture(c); poolTex.colorSpace = THREE.SRGBColorSpace; return poolTex;
}

export function createFrame(M, w, h, texture) {
  const group = new THREE.Group();
  const molding = new THREE.Mesh(moldingGeometry(w, h), M.gold); molding.position.z = .0; group.add(molding);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(w + .05, h + .05), new THREE.MeshStandardMaterial({ color: '#fdf2f9', roughness: .95 })); mat.position.z = .018; group.add(mat);
  const image = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture })); image.position.z = .03; group.add(image);
  const highlight = new THREE.Mesh(new THREE.PlaneGeometry(w + .4, h + .4), new THREE.MeshBasicMaterial({ color: '#ffe3ad', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); highlight.position.z = .009; group.add(highlight);
  const wallWash = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.5, h + 1.5), new THREE.MeshBasicMaterial({ map: washTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); wallWash.position.z = -.012; group.add(wallWash);
  const light = new THREE.Group(); group.add(light);
  const item = { group, image, highlight, molding, mat, wallWash, light, M, glow: null, _glow: 0, spotCone: null, floorPool: null, phase: 0 };
  rebuildLight(item, w, h); return item;
}
function rebuildLight(item, w, h) {
  const { light, M } = item; while (light.children.length) { const c = light.children.pop(); c.geometry?.dispose(); if (c.userData.ownMaterial) c.material?.dispose(); }
  item.spotCone = null; item.floorPool = null;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, Math.min(.9, w * .55), 14), M.gold); bar.rotation.z = Math.PI / 2; bar.position.set(0, h / 2 + .27, .17); bar.castShadow = false; light.add(bar);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(.02, .02, .17), M.gold); arm.position.set(0, h / 2 + .27, .08); arm.castShadow = false; light.add(arm);
  // Warm HDR strip: tone-maps to crisp warm white and softly blooms through the composer.
  const glowMat = new THREE.MeshBasicMaterial(); glowMat.color.setRGB(2.35, 1.95, 1.28);
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, Math.min(.8, w * .5), 8), glowMat); glow.rotation.z = Math.PI / 2; glow.position.set(0, h / 2 + .252, .17); glow.userData.ownMaterial = true; glow.userData.base = glowMat.color.clone(); light.add(glow);
  item.glow = glow;

  // Approach spotlight: additive warm halo + volumetric cone hugging the picture (opacity animated by updateGlow).
  const cw = Math.min(3.5, w + 1.05), ch = h + 1.25;
  const spotMat = new THREE.MeshBasicMaterial({ map: spotlightTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const cone = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), spotMat);
  cone.position.set(0, h / 2 + .42 - ch / 2, .046); cone.userData.ownMaterial = true; cone.raycast = () => {}; cone.renderOrder = 2; cone.visible = false;
  light.add(cone); item.spotCone = cone;

  // Warm floor pool directly in front of the frame on the marble floor.
  // (main.js corrects its local y after the frame group is placed at its wall height.)
  const poolR = Math.max(1.05, w * .92);
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(poolR, 36), poolMat);
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, .016 - item.group.position.y, .88); pool.userData.ownMaterial = true; pool.raycast = () => {}; pool.renderOrder = 1; pool.visible = false;
  light.add(pool); item.floorPool = pool;
  item.phase = (item.group.position.x * .73 + item.group.position.z * .31) % 6.283;
}
export function resizeFrame(item, w, h) {
  item.molding.geometry.dispose(); item.molding.geometry = moldingGeometry(w, h);
  item.mat.geometry.dispose(); item.mat.geometry = new THREE.PlaneGeometry(w + .05, h + .05);
  item.image.geometry.dispose(); item.image.geometry = new THREE.PlaneGeometry(w, h);
  item.highlight.geometry.dispose(); item.highlight.geometry = new THREE.PlaneGeometry(w + .4, h + .4);
  item.wallWash.geometry.dispose(); item.wallWash.geometry = new THREE.PlaneGeometry(w + 1.5, h + 1.5);
  rebuildLight(item, w, h);
}
