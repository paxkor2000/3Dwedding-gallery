// Gilded photo frame: rounded bevelled molding, ivory mat, glass sheen, picture light and a soft wall wash.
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
let wash;
function washTexture() {
  if (wash) return wash; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), gr = g.createRadialGradient(128, 70, 6, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,220,240,.55)'); gr.addColorStop(.55, 'rgba(255,214,234,.14)'); gr.addColorStop(1, 'rgba(255,210,232,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  wash = new THREE.CanvasTexture(c); return wash;
}

export function createFrame(M, w, h, texture) {
  const group = new THREE.Group();
  const molding = new THREE.Mesh(moldingGeometry(w, h), M.gold); molding.position.z = .0; group.add(molding);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(w + .05, h + .05), new THREE.MeshStandardMaterial({ color: '#fdf2f9', roughness: .95 })); mat.position.z = .018; group.add(mat);
  const image = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture })); image.position.z = .03; group.add(image);
  const highlight = new THREE.Mesh(new THREE.PlaneGeometry(w + .4, h + .4), new THREE.MeshBasicMaterial({ color: '#ffe3ad', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); highlight.position.z = .009; group.add(highlight);
  const wallWash = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.5, h + 1.5), new THREE.MeshBasicMaterial({ map: washTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); wallWash.position.z = -.012; group.add(wallWash);
  const light = new THREE.Group(); group.add(light);
  const item = { group, image, highlight, molding, mat, wallWash, light, M, glow: null, _glow: 0 };
  rebuildLight(item, w, h); return item;
}
function rebuildLight(item, w, h) {
  const { light, M } = item; while (light.children.length) { const c = light.children.pop(); c.geometry?.dispose(); if (c.userData.ownMaterial) c.material?.dispose(); }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, Math.min(.9, w * .55), 14), M.gold); bar.rotation.z = Math.PI / 2; bar.position.set(0, h / 2 + .27, .17); light.add(bar);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(.02, .02, .17), M.gold); arm.position.set(0, h / 2 + .27, .08); light.add(arm);
  // Warm HDR strip: tone-maps to crisp warm white and softly blooms through the composer.
  const glowMat = new THREE.MeshBasicMaterial(); glowMat.color.setRGB(2.35, 1.95, 1.28);
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, Math.min(.8, w * .5), 8), glowMat); glow.rotation.z = Math.PI / 2; glow.position.set(0, h / 2 + .252, .17); glow.userData.ownMaterial = true; glow.userData.base = glowMat.color.clone(); light.add(glow);
  item.glow = glow;
}
export function resizeFrame(item, w, h) {
  item.molding.geometry.dispose(); item.molding.geometry = moldingGeometry(w, h);
  item.mat.geometry.dispose(); item.mat.geometry = new THREE.PlaneGeometry(w + .05, h + .05);
  item.image.geometry.dispose(); item.image.geometry = new THREE.PlaneGeometry(w, h);
  item.highlight.geometry.dispose(); item.highlight.geometry = new THREE.PlaneGeometry(w + .4, h + .4);
  item.wallWash.geometry.dispose(); item.wallWash.geometry = new THREE.PlaneGeometry(w + 1.5, h + 1.5);
  rebuildLight(item, w, h);
}
