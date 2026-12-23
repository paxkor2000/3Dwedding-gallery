// Premium gallery architecture: marble floor, plaster walls with moldings, arched portals, vaulted ribs, garlands.
import * as THREE from 'three';
import { roseGeometry, leafGeometry } from './gallery-objects.js';

export const H = 5.6; // room height
const lcg = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const mkTex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

// Soft ivory marble with warm veins. `grid` draws tile joints in champagne gold.
export function marbleTexture({ grid = 0, seed = 11, base = '#fdf3f9', size = 1024 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = lcg(seed);
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const x = r() * size, y = r() * size, rad = 40 + r() * 140, gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(${r() > .5 ? 255 : 208},${r() > .5 ? 250 : 198},${r() > .5 ? 240 : 184},${.05 + r() * .07})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 14; i++) {
    let x = r() * size, y = r() * size, a = r() * Math.PI * 2; g.beginPath(); g.moveTo(x, y);
    const n = 24 + r() * 20;
    for (let k = 0; k < n; k++) { a += (r() - .5) * .7; x += Math.cos(a) * (10 + r() * 12); y += Math.sin(a) * (10 + r() * 12); g.lineTo(x, y); }
    g.strokeStyle = `rgba(150,132,108,${.05 + r() * .12})`; g.lineWidth = .6 + r() * 1.6; g.stroke();
  }
  if (grid) {
    g.strokeStyle = 'rgba(190,160,108,.5)'; g.lineWidth = 3;
    for (let i = 0; i <= grid; i++) { const p = Math.min(size - 1.5, Math.max(1.5, i * size / grid)); g.beginPath(); g.moveTo(p, 0); g.lineTo(p, size); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(size, p); g.stroke(); }
  }
  return mkTex(c);
}

export function plasterTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = lcg(77);
  const bg = g.createLinearGradient(0, 0, 0, 512); bg.addColorStop(0, '#fef3fa'); bg.addColorStop(1, '#f3e1ee'); g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6000; i++) { const s = r() > .5 ? 255 : 150; g.fillStyle = `rgba(${s},${s - 6},${s - 16},${.012 + r() * .03})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3); }
  return mkTex(c);
}

export function makeMaterials(env) {
  const std = (color, rough, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  return {
    floor: new THREE.MeshStandardMaterial({ map: marbleTexture({ grid: 4 }), roughness: .24, metalness: .04 }),
    plaster: new THREE.MeshStandardMaterial({ map: plasterTexture(), roughness: .92 }),
    ivory: std('#fef4fa', .52), dado: std('#efd9e8', .62), gold: Object.assign(std('#e0b865', .2, 1), { envMapIntensity: 2.4 }), green: std('#7f9677', .85),
    marble: new THREE.MeshStandardMaterial({ map: marbleTexture({ seed: 5, base: '#fef0fa', size: 512 }), roughness: .16, metalness: .02, side: THREE.DoubleSide }),
    porcelain: std('#fff7fc', .16),
    // Flat, untextured finish for the divider walls between rooms (no speckle or gradient map).
    flatWall: std('#fdf0f8', .9),
    glass: new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .2, roughness: .03, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide }),
    flame: new THREE.MeshBasicMaterial({ color: '#ffd98c' }), champagne: std('#ecd9a2', .12, .1),
    candle: std('#fdeef7', .5), leaf: std('#6f8a66', .7)
  };
}
function _unused() {}

// Studio-like environment so polished gold, marble and glass pick up soft, warm reflections.
export function makeEnvironment(renderer) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 512); bg.addColorStop(0, '#fff0fa'); bg.addColorStop(.5, '#f5e2ee'); bg.addColorStop(.52, '#d9b9cc'); bg.addColorStop(1, '#9c7d93'); g.fillStyle = bg; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = '#ffffff'; for (const [x, y, w, h] of [[80, 70, 150, 90], [370, 50, 190, 80], [700, 80, 170, 100], [900, 130, 90, 60], [250, 170, 90, 50]]) g.fillRect(x, y, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose(); return env;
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
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.7, .8), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); face.position.z = .03; grp.add(face);
}

// Wall bay: floor, plaster walls, dado panelling, crown moldings, ceiling edge strips and arched ceiling ribs.
// flatSides: entrance hall only — side walls use the flat untextured finish and skip the vertical tile joints.
function bay(w, M, zc, L, ribs, floorInlay, flatSides = false) {
  const b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  b(12, .22, L, M.floor, 0, -.12, zc);
  for (const s of [-1, 1]) {
    b(.16, H, L, flatSides ? M.flatWall : M.plaster, s * 6, H / 2, zc);
    // Entrance hall: no skirting, dado panel, cap or crown stripes on the side walls, so only the framed art reads.
    // The ceiling edge strip (H-.04) belongs to the ceiling and is kept.
    if (!flatSides) {
      b(.16, .36, L, M.ivory, s * 5.88, .18, zc); b(.07, .98, L, M.dado, s * 5.9, .85, zc); b(.12, .09, L, M.ivory, s * 5.87, 1.38, zc);
      b(.2, .16, L, M.ivory, s * 5.82, H - .5, zc); b(.34, .1, L, M.ivory, s * 5.74, H - .32, zc); b(.52, .1, L, M.ivory, s * 5.65, H - .18, zc);
      b(.03, .05, L, M.gold, s * 5.62, H - .26, zc);
    }
    b(1.2, .12, L, M.ivory, s * 5.4, H - .04, zc);
    if (L >= 12 && !flatSides) for (let k = 0; k < 5; k++) b(.09, .86, .06, M.ivory, s * 5.86, .85, zc - 4.8 + k * 2.4);
  }
  for (const o of ribs) {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-4.8, H - .04, zc + o), new THREE.Vector3(0, H + 2, zc + o), new THREE.Vector3(4.8, H - .04, zc + o));
    const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, .07, 8), M.ivory); w.scene.add(rib);
    if (o === ribs[0]) w.scene.add(vault(zc, L));
    const line = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, .022, 6), M.gold); line.position.y = -.07; w.scene.add(line);
  }
  if (floorInlay) {
    for (const [a, b2] of [[1.55, 1.62], [1.15, 1.18]]) { const ring = new THREE.Mesh(new THREE.RingGeometry(a, b2, 72), M.gold); ring.rotation.x = -Math.PI / 2; ring.position.set(0, .004, zc); w.scene.add(ring); }
    for (const x of [-2.2, 2.2]) { const line = new THREE.Mesh(new THREE.PlaneGeometry(.035, L - .4), M.gold); line.rotation.x = -Math.PI / 2; line.position.set(x, .004, zc); w.scene.add(line); }
  }
}

// Translucent glass barrel vault over each bay.
function vault(zc, L) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true, Math.PI / 2, Math.PI);
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: '#f5efe4', transparent: true, opacity: .1, roughness: .1, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = Math.PI / 2; m.scale.set(4.8, L, 1); m.position.set(0, H - .04, zc); return m;
}

// Soft floral garland that follows an arch (instanced meshes keep it cheap).
function garland(w, z, dir, M) {
  // Slimmer garland: smaller blooms and leaves, hugging the arch surface more closely.
  const N = 46, r = lcg(7 + Math.round(z * 3)), o = new THREE.Object3D(), col = new THREE.Color();
  const flowers = new THREE.InstancedMesh(roseGeometry(), new THREE.MeshStandardMaterial({ roughness: .6 }), N);
  const leaves = new THREE.InstancedMesh(leafGeometry(), new THREE.MeshStandardMaterial({ roughness: .7, side: THREE.DoubleSide }), N * 4);
  const pal = ['#fbf4ee', '#f3d6d2', '#efc3c0', '#fffaf3', '#e9cdbd'], greens = ['#78906f', '#8aa381', '#64805f'];
  for (let i = 0; i < N; i++) {
    const t = Math.PI * i / (N - 1), s = Math.sin(t), x = 2.02 * Math.cos(t), y = 3.2 + 1.74 * s;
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
  for (let i = 0; i <= steps; i++) { const x = x1 + (x0 - x1) * (i / steps); shape.lineTo(x, vaultY(x)); }
  shape.closePath();
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 1 }), M.flatWall);
  mesh.position.z = z - thickness / 2; mesh.castShadow = false; w.scene.add(mesh); return mesh;
}

// Arched portal in a divider wall (z) with gold archivolt, columns, label plates and a floral garland.
function portal(w, M, z, front, back) {
  // Header spans the opening; its top follows the vault instead of a flat line.
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-1.9, 3.2); wingShape.lineTo(-1.8, 3.2); wingShape.absellipse(0, 3.2, 1.8, 1.55, Math.PI, 0, true); wingShape.lineTo(1.9, 3.2);
  for (let i = 0; i <= 24; i++) { const x = 1.9 - 3.8 * (i / 24); wingShape.lineTo(x, vaultY(x)); }
  wingShape.closePath();
  const header = new THREE.Mesh(new THREE.ExtrudeGeometry(wingShape, { depth: .26, bevelEnabled: false, curveSegments: 48 }), M.flatWall); header.position.set(0, 0, z - .13); w.scene.add(header);
  for (const s of [-1, 1]) {
    // Side wings: a plaster panel from the portal edge out to the wall, topped by the vault curve.
    archWall(w, M, s * 1.8, s * 6, z, .26);
    for (const d of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(.15, .17, 3.2, 24), M.ivory); col.position.set(s * 2.02, 1.6, z + d * .27); w.scene.add(col);
      for (const [y, rad] of [[.1, .21], [3.12, .19]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, .035, 8, 28), M.gold); ring.rotation.x = Math.PI / 2; ring.position.set(s * 2.02, y, z + d * .27); w.scene.add(ring); }
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.22, .15, .16, 24), M.ivory); cap.position.set(s * 2.02, 3.28, z + d * .27); w.scene.add(cap);
    }
  }
  for (const d of [-1, 1]) {
    const pts = (rx, ry) => { const p = []; for (let i = 0; i <= 56; i++) { const t = Math.PI * (1 - i / 56); p.push(new THREE.Vector3(rx * Math.cos(t), 3.2 + ry * Math.sin(t), z + d * .15)); } return new THREE.CatmullRomCurve3(p); };
    w.scene.add(new THREE.Mesh(new THREE.TubeGeometry(pts(1.82, 1.57), 56, .055, 8), M.gold));
    w.scene.add(new THREE.Mesh(new THREE.TubeGeometry(pts(1.95, 1.7), 56, .075, 8), M.ivory));
    garland(w, z, d, M);
  }
  // Signs sit higher, tucked under the vault crown so they follow the arch instead of floating below it.
  if (front) plate(w, front, 0, 5.55, z - .17, Math.PI, M);
  if (back) plate(w, back, 0, 5.55, z + .17, 0, M);
}

export function welcomeSign(w, M, z, settings) {
  const tex = labelTexture(1400, 820, (g, W, Hh) => {
    const bg = g.createLinearGradient(0, 0, W, Hh); bg.addColorStop(0, '#fef4fb'); bg.addColorStop(1, '#f5dcea'); g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
    goldBorder(g, W, Hh); g.textAlign = 'center'; g.fillStyle = '#a06d8e'; g.font = '600 46px "DM Sans",sans-serif'; g.letterSpacing = '14px'; g.fillText('WELCOME TO OUR', W / 2, 150); g.fillText('WEDDING PHOTO GALLERY', W / 2, 220); g.letterSpacing = '0px';
    g.fillStyle = '#3a3128'; g.font = '500 150px "Noto Serif KR",serif'; g.fillText(settings.groom || '', W / 2, 380);
    g.fillStyle = '#c3a366'; g.font = 'italic 96px "Noto Serif KR",serif'; g.fillText('&', W / 2, 475);
    g.fillStyle = '#3a3128'; g.font = '500 150px "Noto Serif KR",serif'; g.fillText(settings.bride || '', W / 2, 610);
    g.fillStyle = '#7a6a55'; g.font = '400 42px "Noto Serif KR",serif'; g.fillText(`${settings.date || ''}`, W / 2, 695); g.fillText(`${settings.venue || ''}`, W / 2, 750);
  });
  // Welcome sign enlarged to 1.5× (board, lettering and border scale together around the same centre).
  const grp = new THREE.Group(); grp.position.set(0, 2.9, z + .14); grp.scale.setScalar(1.5); w.scene.add(grp);
  grp.add(new THREE.Mesh(new THREE.BoxGeometry(5.4, 3.3, .12), M.gold));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 3.0), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); face.position.z = .07; grp.add(face);
}

export function buildShell(w, M, rooms, settings, secondSpace = null) {
  const n = rooms.length, secondRooms=secondSpace?.rooms||[],secondTitle={subtitle:`SPACE 02 · ${secondSpace?.title||'2번 공간'}`,name:secondSpace?.title||'2번 공간'},b = (...a) => { const m = w.box(...a); m.castShadow = false; return m; };
  // Shared welcome foyer. When space 2 is enabled, its mirrored entrance portal replaces the rear welcome wall.
  bay(w, M, -12, 12, [-2.2, 0, 2.2], false, true);
  const title = { subtitle: '3D WEDDING PHOTO GALLERY', name: settings.title || '모두가 행복한 결혼식' };
  if(secondRooms.length)portal(w,M,-18,title,secondTitle);
  else {b(12,H,.2,M.plaster,0,H/2,-18.1);welcomeSign(w,M,-18,settings);}
  portal(w, M, -6, title, rooms[0]);
  for (let i = 0; i < n; i++) {
    const z = i * 12; bay(w, M, z, 12, [-5.5, -2.75, 0, 2.75, 5.5], true);
    // Hanging pearl pendants from the center rib.
    for (const [x, y, rad] of [[0, 4.6, .2], [-.34, 4.1, .14], [.3, 3.85, .17]]) {
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(rad, 20, 16), new THREE.MeshStandardMaterial({ color: '#fff6e4', emissive: '#ffe7b8', emissiveIntensity: .9, roughness: .3 })); pearl.position.set(x, y, z); w.scene.add(pearl);
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, H + .9 - y, 6), M.gold); wire.position.set(x, y + (H + .9 - y) / 2, z); w.scene.add(wire);
    }
    if (i < n - 1) portal(w, M, z + 6, rooms[i + 1], rooms[i]);
  }
  b(12, H, .2, M.plaster, 0, H / 2, n * 12 - 6);
  if(secondRooms.length){
    for(let i=0;i<secondRooms.length;i++){
      const room=secondRooms[i],zc=-24-i*12;bay(w,M,zc,12,[-5.5,-2.75,0,2.75,5.5],true);
      for(const [x,y,rad] of [[0,4.6,.2],[-.34,4.1,.14],[.3,3.85,.17]]){const pearl=new THREE.Mesh(new THREE.SphereGeometry(rad,20,16),new THREE.MeshStandardMaterial({color:'#fff6e4',emissive:'#ffe7b8',emissiveIntensity:.9,roughness:.3}));pearl.position.set(x,y,zc);w.scene.add(pearl);const wire=new THREE.Mesh(new THREE.CylinderGeometry(.008,.008,H+.9-y,6),M.gold);wire.position.set(x,y+(H+.9-y)/2,zc);w.scene.add(wire);}
      if(i<secondRooms.length-1)portal(w,M,zc-6,room,secondRooms[i+1]);
    }
    b(12,H,.2,M.plaster,0,H/2,-18-secondRooms.length*12);
  }
}
