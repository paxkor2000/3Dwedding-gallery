// Premium objets: marble plinths, entwined wedding rings, ribbon heart, porcelain bouquet vase, candelabra, glass cloche, floral urns.
import * as THREE from 'three';

const lcg = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const flickers = [], glints = []; // animated candle flames / crystal glints (see animateObjetGlow)
const lathe = (pts, mat, seg = 40) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat);
const shadowed = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };

// Round marble plinth with gold inlay rings; top surface at y = 1.0.
function plinth(M) {
  const g = new THREE.Group();
  g.add(lathe([[0, 0], [.62, 0], [.62, .05], [.56, .08], [.56, .14], [.5, .17], [.46, .2], [.46, .84], [.5, .87], [.54, .9], [.57, .94], [.57, 1], [0, 1]], M.marble));
  for (const y of [.155, .865]) { const r = new THREE.Mesh(new THREE.TorusGeometry(y < .5 ? .52 : .5, .014, 8, 48), M.gold); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.62, .016, 8, 56), M.gold); ring.rotation.x = Math.PI / 2; ring.position.y = .05; g.add(ring);
  return g;
}

// Two interlocked gold bands with a faceted crystal.
function rings(M) {
  const g = new THREE.Group(), band = new THREE.TorusGeometry(.3, .045, 20, 72);
  const a = new THREE.Mesh(band, M.gold), b = new THREE.Mesh(band, M.gold);
  a.position.set(-.17, .46, 0); a.rotation.set(.1, 1.15, 0); b.position.set(.17, .46, 0); b.rotation.set(-.1, -1.15, 0); g.add(a, b);
  const crystalMat = new THREE.MeshPhysicalMaterial({ color: '#fdfcff', roughness: .04, metalness: .05, clearcoat: 1, clearcoatRoughness: .03, reflectivity: 1, envMapIntensity: 1.8, emissive: '#fff0c8', emissiveIntensity: 1.3, flatShading: true });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.1, 0), crystalMat);
  crystal.scale.y = 1.4; crystal.position.set(0, .83, 0); g.add(crystal);
  glints.push({ mat: crystalMat, phase: glints.length * 1.9, base: 1.3 });
  g.position.y = 1.0; return g;
}

// Continuous heart ribbon (parametric tube) in brushed gold on a marble pedestal.
function heart(M) {
  const pts = []; for (let i = 0; i <= 120; i++) { const t = i / 120 * Math.PI * 2; pts.push(new THREE.Vector3(.019 * 16 * Math.pow(Math.sin(t), 3), .019 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) , .09 * Math.sin(t * 2))); }
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, .035, 14, true), M.gold);
  const g = new THREE.Group(); m.position.y = .62; m.scale.setScalar(1.05); g.add(m);
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(.07, 24, 18), M.porcelain); pearl.position.set(0, .62, .02); g.add(pearl);
  g.position.y = 1.0; return g;
}

// Porcelain vase with a soft round bouquet of roses and eucalyptus.
function bouquet(M, seed = 3) {
  const g = new THREE.Group(), r = lcg(seed);
  g.add(lathe([[0, 0], [.16, 0], [.2, .06], [.28, .2], [.3, .32], [.22, .5], [.12, .62], [.15, .7], [.17, .72], [.12, .72], [0, .6]], M.porcelain, 36));
  const band = new THREE.Mesh(new THREE.TorusGeometry(.29, .012, 8, 48), M.gold); band.rotation.x = Math.PI / 2; band.position.y = .3; g.add(band);
  g.add(blossoms(M, r, new THREE.Vector3(0, 1.0, 0), .42, 26));
  g.position.y = 1.0; return g;
}

// Merge transformed geometries into one (so a layered rose can be instanced cheaply).
function mergeGeos(parts) {
  const pos = [], nor = [], idx = []; let off = 0, p = new THREE.Vector3(), n = new THREE.Vector3();
  for (const [geo, m] of parts) {
    const g = geo.index ? geo : geo, nm = new THREE.Matrix3().getNormalMatrix(m), a = g.attributes.position, b = g.attributes.normal;
    for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(m); n.fromBufferAttribute(b, i).applyMatrix3(nm).normalize(); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off); else for (let i = 0; i < a.count; i++) idx.push(i + off);
    off += a.count;
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setIndex(idx); return out;
}
let roseGeo, leafGeo;
export function roseGeometry() {
  if (roseGeo) return roseGeo; const parts = [], T = (x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  const s = new THREE.SphereGeometry(1, 12, 8);
  parts.push([s, T(0, -.05, 0, .62, .5, .62)]);
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; parts.push([s, T(Math.cos(a) * .55, .12, Math.sin(a) * .55, .5, .2, .38, 0, -a, Math.cos(a) * .0 + .55)]); }
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + .4; parts.push([s, T(Math.cos(a) * .3, .32, Math.sin(a) * .3, .36, .17, .27, 0, -a, .35)]); }
  parts.push([s, T(0, .4, 0, .24, .24, .24)]);
  return (roseGeo = mergeGeos(parts));
}
export function leafGeometry() {
  if (leafGeo) return leafGeo; const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(.55, .35, 0, 1); sh.quadraticCurveTo(-.55, .35, 0, 0);
  const g = new THREE.ShapeGeometry(sh, 6); g.computeVertexNormals(); const flat = g.clone(); flat.scale(1, 1, 1);
  return (leafGeo = flat);
}
export function blossoms(M, r, center, radius, count, tall = false) {
  const g = new THREE.Group(), pal = ['#fdf6ee', '#f4d3cf', '#eebdbb', '#fffaf2', '#e8c9b3', '#f8e3d6'], gr = ['#6f8a66', '#8aa381', '#5d7a58', '#9db391'];
  const flowers = new THREE.InstancedMesh(roseGeometry(), new THREE.MeshStandardMaterial({ roughness: .6 }), count);
  const leaves = new THREE.InstancedMesh(leafGeometry(), new THREE.MeshStandardMaterial({ roughness: .7, side: THREE.DoubleSide }), count);
  const o = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const u = r() * Math.PI * 2, v = Math.acos(1 - r() * .95), rad = radius * (.7 + r() * .3);
    const p = new THREE.Vector3(Math.sin(v) * Math.cos(u) * rad, Math.cos(v) * rad * (tall ? 1.7 : .85), Math.sin(v) * Math.sin(u) * rad).add(center);
    o.position.copy(p); o.lookAt(p.clone().sub(center).add(p)); o.rotateX(Math.PI / 2); o.scale.setScalar(.085 + r() * .05); o.updateMatrix(); flowers.setMatrixAt(i, o.matrix); flowers.setColorAt(i, col.set(pal[Math.floor(r() * pal.length)]));
    const q = p.clone().add(new THREE.Vector3((r() - .5) * .16, (r() - .5) * .1, (r() - .5) * .16)); o.position.copy(q); o.rotation.set((r() - .5) * 2.4, r() * 6.28, (r() - .5) * 2.4); o.scale.setScalar(.2 + r() * .08); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix); leaves.setColorAt(i, col.set(gr[i % 3]));
  }
  g.add(flowers, leaves); return g;
}

// Three-arm candelabra with pearl-white candles and tiny warm flames.
function candelabra(M) {
  const g = new THREE.Group();
  const geoFlame = new THREE.SphereGeometry(.026, 12, 10), geoHalo = new THREE.SphereGeometry(.075, 12, 10);
  // One HDR flame/halo material per candelabra so the flicker animates all three candles together.
  const flameMat = new THREE.MeshBasicMaterial(); flameMat.color.setRGB(3.9, 2.45, 1.0);
  const haloMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(1.5, 1.08, .52), transparent: true, opacity: .22, depthWrite: false, blending: THREE.AdditiveBlending });
  g.add(lathe([[0, 0], [.2, 0], [.2, .04], [.1, .08], [.06, .18], [.08, .24], [.04, .3], [.035, .62], [0, .62]], M.gold, 28));
  for (const s of [-1, 0, 1]) {
    const x = s * .26, curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, .44, 0), new THREE.Vector3(x * .7, .5, 0), new THREE.Vector3(x, .62, 0)]);
    if (s !== 0) g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, .014, 8), M.gold));
    const baseY = s === 0 ? .62 : .62, cup = lathe([[0, 0], [.045, 0], [.06, .05], [.03, .05], [0, .03]], M.gold, 16); cup.position.set(x, baseY, 0); g.add(cup);
    const h = s === 0 ? .36 : .28, can = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, h, 16), M.candle); can.position.set(x, baseY + .04 + h / 2, 0); g.add(can);
    const flame = new THREE.Mesh(geoFlame, flameMat); flame.scale.set(1, 1.9, 1); flame.position.set(x, baseY + .04 + h + .05, 0); g.add(flame);
    const halo = new THREE.Mesh(geoHalo, haloMat); halo.position.copy(flame.position); g.add(halo);
  }
  flickers.push({ mat: flameMat, halo: haloMat, base: flameMat.color.clone(), phase: flickers.length * 2.1 + .7 });
  g.scale.setScalar(1.15); g.position.y = 1.0; return g;
}

// Glass cloche protecting a tiny floral wreath and ring pillow.
function cloche(M) {
  const g = new THREE.Group();
  g.add(lathe([[0, 0], [.34, 0], [.34, .04], [0, .04]], M.gold, 40));
  const pillow = new THREE.Mesh(new THREE.SphereGeometry(.2, 24, 16), new THREE.MeshStandardMaterial({ color: '#f6e6e1', roughness: .9 })); pillow.scale.set(1.15, .35, 1); pillow.position.y = .14; g.add(pillow);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.065, .014, 12, 32), M.gold); ring.position.set(0, .26, 0); ring.rotation.x = .3; g.add(ring);
  g.add(blossoms(M, lcg(21), new THREE.Vector3(0, .17, 0), .27, 14));
  // Delicate crystal cloche: softer broad specular and low clearcoat so it reads as thin glass rather than plastic.
  const clocheGlass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .14, roughness: .07, metalness: 0, clearcoat: .5, clearcoatRoughness: .25, reflectivity: .5, ior: 1.45, specularIntensity: .55, envMapIntensity: 1.25, depthWrite: false, side: THREE.DoubleSide });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(.34, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), clocheGlass); dome.scale.y = 1.35; dome.position.y = .04; g.add(dome);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.035, 12, 10), M.gold); knob.position.y = .04 + .34 * 1.35; g.add(knob);
  g.position.y = 1.0; return g;
}

const OBJETS = [rings, heart, bouquet, candelabra, cloche];

export function buildObjets(w, M, rooms, collide, options = {}) {
  const mirrored=options.spaceId==='space2';
  rooms.forEach((_, ri) => {
    for (const side of [-1, 1]) {
      const sourceX=side*3.55,sourceZ=ri*12+(side<0?-2.35:2.35),x=mirrored?-sourceX:sourceX,z=mirrored?-24-sourceZ:sourceZ,g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=side*-.35+(mirrored?Math.PI:0);w.scene.add(g);
      g.add(plinth(M)); g.add(OBJETS[(ri * 2 + (side < 0 ? 0 : 1)) % OBJETS.length](M, ri + 3));
      shadowed(g); collide({ x, z, radius: .82 });
      // Soft contact shadow on the marble floor.
      const sh = new THREE.Mesh(new THREE.CircleGeometry(.95, 32), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.set(x, .006, z); w.scene.add(sh);
    }
    // Tall floral urn near the wall.
    // Kept clear of the side-wall frames (x=±5.89) and the partition-wing frames (x=±4, z≈6): placed at x≈±2.7, z≈±4.3.
    const ux = ri % 2 === 0 ? -2.7 : 2.7, uz = ri * 12 + (ri % 2 === 0 ? 4.3 : -4.3), u = new THREE.Group(); u.position.set(ux, 0, uz); w.scene.add(u);
    u.add(lathe([[0, 0], [.18, 0], [.26, .05], [.32, .2], [.3, .42], [.22, .62], [.14, .72], [.19, .8], [.24, .86], [.2, .86], [.1, .78], [0, .78]], M.porcelain, 36));
    const band = new THREE.Mesh(new THREE.TorusGeometry(.31, .012, 8, 48), M.gold); band.rotation.x = Math.PI / 2; band.position.y = .3; u.add(band);
    const r = lcg(40 + ri);
    for (let k = 0; k < 7; k++) { const a = r() * Math.PI * 2, t = .25 + r() * .5, tip = new THREE.Vector3(Math.cos(a) * t, 1.5 + r() * .55, Math.sin(a) * t), curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, .8, 0), new THREE.Vector3(Math.cos(a) * t * .3, 1.2, Math.sin(a) * t * .3), tip); u.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, .01, 5), M.leaf)); }
    u.add(blossoms(M, r, new THREE.Vector3(0, 1.45, 0), .46, 34, true)); shadowed(u); collide({ x: ux, z: uz, radius: .4 });
    const ush = new THREE.Mesh(new THREE.CircleGeometry(.62, 28), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: .75 })); ush.rotation.x = -Math.PI / 2; ush.position.set(ux, .0065, uz); w.scene.add(ush);
  });
}

let blob;
export function blobTexture() {
  if (blob) return blob; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(48,34,22,.52)'); gr.addColorStop(.55, 'rgba(48,34,22,.2)'); gr.addColorStop(1, 'rgba(48,34,22,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  blob = new THREE.CanvasTexture(c); return blob;
}

// Warm candle flicker + a tiny crystal glint, driven each frame from the main loop.
export function animateObjetGlow(t) {
  for (const f of flickers) {
    const n = .55 * Math.sin(t * 7.1 + f.phase) + .3 * Math.sin(t * 12.7 + f.phase * 2.2) + .25 * Math.sin(t * 3.3 + f.phase * .6);
    f.mat.color.copy(f.base).multiplyScalar(1 + .11 * n);
    f.halo.opacity = .22 + .06 * n;
  }
  for (const g of glints) g.mat.emissiveIntensity = g.base + .35 * Math.sin(t * 1.4 + g.phase) + .15 * Math.sin(t * 3.7 + g.phase * 1.3);
}
