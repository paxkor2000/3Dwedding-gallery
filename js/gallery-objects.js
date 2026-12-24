// Premium objets: marble plinths, entwined two-tone wedding rings on a velvet cushion, ribbon heart,
// porcelain bouquet vase, candelabra, glass cloche and floral urns — sculpted silhouettes with
// PBR gold / velvet / porcelain finishes and gentle candle-flame, crystal and light animation.
import * as THREE from 'three';

const lcg = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const flickers = [], glints = [], spinners = []; // animated candle flames / crystal glints (see animateObjetGlow)
const lathe = (pts, mat, seg = 40) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat);
const shadowed = o => { o.traverse(m => { if (m.isMesh) { const glass = m.material && m.material.transparent; m.castShadow = !glass && !m.userData.noShadow; m.receiveShadow = !glass; } }); return o; };
const ell = (p, geo, mat, pos, sc, rot = null) => { const m = new THREE.Mesh(geo, mat); m.position.set(...pos); m.scale.set(...sc); if (rot) m.rotation.set(...rot); p.add(m); return m; };

// Shared sculpting materials for the objets (created once, reused for every room).
let K = null;
function objMats(M) {
  if (K) return K;
  const phys = (color, rough, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, ...extra });
  K = {
    roseGold: new THREE.MeshStandardMaterial({ color: '#e7b199', roughness: .25, metalness: 1, envMapIntensity: 1.55 }),
    champagne: new THREE.MeshStandardMaterial({ color: '#f4dc9f', roughness: .2, metalness: 1, envMapIntensity: 1.65 }),
    velvet: phys('#c9939d', .95, { sheen: 1, sheenRoughness: .35, sheenColor: new THREE.Color('#f9ced6'), clearcoat: .05 }),
    velvetSoft: phys('#e8bfc7', .95, { sheen: 1, sheenRoughness: .4, sheenColor: new THREE.Color('#fde4e8'), clearcoat: .04 }),
    satin: phys('#f7e0e4', .38, { sheen: 1, sheenRoughness: .3, sheenColor: new THREE.Color('#ffffff'), clearcoat: .3 }),
    pearl: phys('#fff8f3', .12, { clearcoat: 1, clearcoatRoughness: .08, sheen: .4, sheenColor: new THREE.Color('#fff0e4') }),
    sprigLeaf: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .72, side: THREE.DoubleSide }),
    sprigStem: new THREE.MeshStandardMaterial({ color: '#7c947e', roughness: .7 }),
  };
  return K;
}

const SPH = new THREE.SphereGeometry(1, 24, 16);
const SPH_S = new THREE.SphereGeometry(1, 14, 10);

// Radial flute / scallop modulation on a lathe geometry, faded in between yFrom and yTo.
function flute(geo, n, amp, yFrom, yTo, fade = .07) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = THREE.MathUtils.smoothstep(y, yFrom - fade, yFrom + fade) * (1 - THREE.MathUtils.smoothstep(y, yTo - fade, yTo + fade));
    const th = Math.atan2(z, x), k = 1 + amp * t * Math.sin(n * th);
    pos.setX(i, x * k); pos.setZ(i, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

// Twisted rope / braid torus (tube radius spirals around the ring).
function braidedTorus(R, r, twists, tubeSeg = 10, ringSeg = 80) {
  const g = new THREE.TorusGeometry(R, r, tubeSeg, ringSeg);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const u = Math.atan2(y, x), d = Math.hypot(x, y) - R, v = Math.atan2(z, d);
    const k = 1 + .26 * Math.sin(twists * u + 2 * v), rr = R + d * k;
    pos.setX(i, Math.cos(u) * rr); pos.setY(i, Math.sin(u) * rr); pos.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}

// Round marble plinth with gold inlay rings; top surface at y = 1.0.
function plinth(M) {
  const g = new THREE.Group();
  g.add(lathe([[0, 0], [.62, 0], [.62, .05], [.56, .08], [.56, .14], [.5, .17], [.46, .2], [.46, .84], [.5, .87], [.54, .9], [.57, .94], [.57, 1], [0, 1]], M.marble));
  for (const y of [.155, .865]) { const r = new THREE.Mesh(new THREE.TorusGeometry(y < .5 ? .52 : .5, .014, 8, 48), M.gold); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.62, .016, 8, 56), M.gold); ring.rotation.x = Math.PI / 2; ring.position.y = .05; g.add(ring);
  return g;
}

// Eucalyptus / ivy sprigs: thin curved stems with instanced round leaves (1 draw call per cluster).
function sprigs(center, count, hMin, hMax, radMin, radMax, leafCount = 36, leafScale = 1) {
  const k = objMats(), g = new THREE.Group(), r = lcg(97 + count);
  const leaves = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 8), k.sprigLeaf, leafCount);
  const o = new THREE.Object3D(), col = new THREE.Color(), base = center.clone();
  let li = 0;
  for (let s = 0; s < count; s++) {
    const a = s / count * Math.PI * 2 + r() * .7, rad = radMin + r() * (radMax - radMin), h = hMin + r() * (hMax - hMin);
    const tip = new THREE.Vector3(base.x + Math.cos(a) * rad, base.y + h, base.z + Math.sin(a) * rad);
    const mid = new THREE.Vector3(base.x + Math.cos(a) * rad * .32, base.y + h * .55, base.z + Math.sin(a) * rad * .32);
    const curve = new THREE.QuadraticBezierCurve3(base.clone(), mid, tip);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, .0075, 5), k.sprigStem));
    const n = Math.max(2, Math.round(leafCount / count));
    for (let j = 0; j < n && li < leafCount; j++) {
      const u = .3 + (j / Math.max(1, n - 1)) * .7, p = curve.getPoint(u);
      const side = (j % 2 ? 1 : -1) * (Math.PI / 2), ang = a + side;
      o.position.set(p.x + Math.cos(ang) * .036, p.y + (r() - .5) * .02, p.z + Math.sin(ang) * .036);
      o.rotation.set(r() * 1.4 - .7, r() * 6.28, r() * 1.3 - .65);
      const sc = (.032 + r() * .022) * leafScale; o.scale.set(sc * .82, sc, 1); o.updateMatrix();
      leaves.setMatrixAt(li, o.matrix);
      leaves.setColorAt(li, col.setHSL(.3 + r() * .05, .2 + r() * .1, .52 + r() * .14)); li++;
    }
  }
  while (li < leafCount) { o.position.set(0, -10, 0); o.scale.setScalar(.0001); o.updateMatrix(); leaves.setMatrixAt(li++, o.matrix); }
  if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
  leaves.castShadow = false; leaves.userData.noShadow = true; leaves.raycast = () => {}; leaves.frustumCulled = false; g.add(leaves);
  return g;
}

// Low wreath of blossoms hugging a circumference (so the centre of a dish stays open).
function flowerRing(r, y, R, count, palette) {
  const g = new THREE.Group(), o = new THREE.Object3D(), col = new THREE.Color();
  const flowers = new THREE.InstancedMesh(roseGeometry(), new THREE.MeshStandardMaterial({ roughness: .6 }), count);
  const leaves = new THREE.InstancedMesh(leafGeometry(), new THREE.MeshStandardMaterial({ roughness: .7, side: THREE.DoubleSide }), count);
  const gr = ['#6f8a66', '#8aa381', '#5d7a58'];
  for (let i = 0; i < count; i++) {
    const a = i / count * Math.PI * 2 + (r() - .5) * .25, rad = R * (.92 + r() * .16);
    const p = new THREE.Vector3(Math.cos(a) * rad, y + (r() - .5) * .045, Math.sin(a) * rad);
    o.position.copy(p); o.lookAt(p.x * 2, p.y + .18, p.z * 2); o.rotateX(Math.PI / 2); o.scale.setScalar(.072 + r() * .034); o.updateMatrix();
    flowers.setMatrixAt(i, o.matrix); flowers.setColorAt(i, col.set(palette[Math.floor(r() * palette.length)]));
    const q = p.clone().add(new THREE.Vector3((r() - .5) * .1, .015, (r() - .5) * .1));
    o.position.copy(q); o.rotation.set((r() - .5) * 2.2, r() * 6.28, (r() - .5) * 2.2); o.scale.setScalar(.12 + r() * .05); o.updateMatrix();
    leaves.setMatrixAt(i, o.matrix); leaves.setColorAt(i, col.set(gr[i % 3]));
  }
  g.add(flowers, leaves); return g;
}

// ---------------------------------------------------------------------------------------------------
// Entwined wedding rings: two-tone beveled bands resting on a tufted rose velvet ring cushion with
// gold cord rim and tassel corners, crowned by a multi-facet brilliant-cut diamond in a prong basket.
// ---------------------------------------------------------------------------------------------------
function rings(M) {
  const k = objMats(M), g = new THREE.Group();
  // Velvet cushion + piped gold cord + central tufted button.
  ell(g, SPH, k.velvet, [0, .12, 0], [.52, .12, .4]);
  const cord = new THREE.Mesh(new THREE.TorusGeometry(1, .026, 8, 56), M.gold); cord.rotation.x = Math.PI / 2; cord.scale.set(.51, .39, 1); cord.position.y = .066; g.add(cord);
  ell(g, SPH_S, k.velvet, [0, .232, 0], [.06, .022, .052]);
  ell(g, SPH_S, k.pearl, [0, .247, 0], [.024, .02, .024]);
  // Four gold corner tassels.
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    const t = new THREE.Group(); t.position.set(sx * .475, .05, sz * .36); t.rotation.set(sx * .12, 0, -sz * .12); g.add(t);
    ell(t, SPH_S, M.gold, [0, 0, 0], [.03, .03, .03]);
    t.add(lathe([[0, -.125], [.012, -.12], [.03, -.05], [.022, -.012], [.012, 0], [0, 0]], M.gold, 12).translateY(-.012));
  }
  // Two beveled bands (lathe cross-section with chamfered edges), one rose-gold, one champagne-gold.
  const R = .29, h = .088, th = .042, b = .012, iR = R - th, hh = h / 2;
  const bandGeo = new THREE.LatheGeometry([[iR, -hh + b * .5], [iR + b, -hh], [R - b, -hh], [R, -hh + b], [R, hh - b], [R - b, hh], [iR + b, hh], [iR, hh - b * .5], [iR, -hh + b * .5]].map(([r, y]) => new THREE.Vector2(r, y)), 96);
  bandGeo.rotateX(Math.PI / 2);
  const a = new THREE.Mesh(bandGeo, k.roseGold), b2 = new THREE.Mesh(bandGeo, M.gold);
  a.position.set(-.165, .555, 0); a.rotation.set(.12, 1.12, .05);
  b2.position.set(.165, .555, 0); b2.rotation.set(-.12, -1.12, -.05);
  g.add(a, b2);

  // Brilliant-cut diamond: table + crown + girdle + pavilion, prong basket and claw setting.
  const gemMat = new THREE.MeshPhysicalMaterial({ color: '#fffaff', roughness: .03, metalness: .06, clearcoat: 1, clearcoatRoughness: .02, reflectivity: 1, envMapIntensity: 2.1, emissive: '#ffe9bd', emissiveIntensity: 1.25, flatShading: true });
  const gem = new THREE.Group();
  gem.add(new THREE.Mesh(new THREE.CylinderGeometry(.05, .088, .046, 10, 1), gemMat).translateY(.034));
  gem.add(new THREE.Mesh(new THREE.CylinderGeometry(.088, .088, .016, 10, 1), gemMat).translateY(.002));
  const pav = new THREE.Mesh(new THREE.ConeGeometry(.088, .118, 10, 1), gemMat); pav.rotation.x = Math.PI; pav.position.y = -.064; gem.add(pav);
  const basket = new THREE.Mesh(new THREE.TorusGeometry(.093, .0075, 8, 24), k.champagne); basket.rotation.x = Math.PI / 2; basket.position.y = .002; gem.add(basket);
  for (let i = 0; i < 6; i++) { const ang = i / 6 * Math.PI * 2; ell(gem, SPH_S, k.champagne, [Math.cos(ang) * .088, .056, Math.sin(ang) * .088], [.012, .012, .012]); }
  gem.add(new THREE.Mesh(new THREE.CylinderGeometry(.014, .022, .075, 10), k.champagne).translateY(-.148));
  const baseRing = new THREE.Mesh(new THREE.TorusGeometry(.03, .008, 8, 18), k.champagne); baseRing.rotation.x = Math.PI / 2; baseRing.position.y = -.182; gem.add(baseRing);
  gem.position.set(0, .86, .02); gem.rotation.set(.1, .4, -.07);
  g.add(gem);
  glints.push({ mat: gemMat, phase: glints.length * 1.9, base: 1.25 });
  spinners.push({ mesh: gem, speed: .32, phase: 0 });

  g.position.y = 1.0; return g;
}

// ---------------------------------------------------------------------------------------------------
// Ribbon heart sculpture: braided gold heart on a sculpted pedestal collar, a rose-blush ribbon
// intertwining the champagne ribbon, pearl centre and pearl drops hanging from the lower lobes.
// ---------------------------------------------------------------------------------------------------
function heart(M) {
  const k = objMats(M), g = new THREE.Group();
  // Sculpted pedestal collar lifting the heart cleanly from the plinth.
  g.add(lathe([[0, 0], [.18, 0], [.18, .038], [.13, .062], [.09, .11], [.07, .19], [.082, .25], [.118, .292], [.14, .328], [.122, .36], [.072, .38], [0, .384]], M.gold, 40));
  const band = new THREE.Mesh(new THREE.TorusGeometry(.185, .012, 8, 40), k.champagne); band.rotation.x = Math.PI / 2; band.position.y = .034; g.add(band);

  const hp = t => new THREE.Vector3(.019 * 16 * Math.pow(Math.sin(t), 3) * 1.05, .019 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 1.05, .0945 * Math.sin(t * 2));
  const pts = [], pts2 = [];
  for (let i = 0; i <= 120; i++) {
    const t = i / 120 * Math.PI * 2, p = hp(t);
    pts.push(p);
    pts2.push(new THREE.Vector3(p.x + .06 * Math.sin(t * 2 + .6), p.y + .05 * Math.cos(t * 3), p.z + .06 * Math.sin(t * 2 + 1.3)));
  }
  const main = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, .05, 16, true), M.gold);
  const twin = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2, true), 160, .027, 12, true), k.roseGold);
  const S = 1.12;
  main.scale.setScalar(S); twin.scale.setScalar(S);
  const heartG = new THREE.Group(); heartG.position.y = .64; heartG.add(main, twin); g.add(heartG);
  // Pearl centre + teardrop pearls on the lower lobes and collar socket.
  ell(g, SPH, M.porcelain, [0, .655, .03], [.078, .078, .078]);
  const lobe = sx => { let best = null; for (let i = 0; i <= 240; i++) { const t = i / 240 * Math.PI * 2, p = hp(t); if (sx * p.x > .05 && (!best || p.y < best.y)) best = p; } return best; };
  for (const sx of [-1, 1]) {
    const p = lobe(sx); if (!p) continue;
    const px = p.x * S, py = p.y * S + .64 - .065, pz = .08;
    ell(g, SPH_S, k.champagne, [px, py + .04, pz], [.016, .016, .016]);
    ell(g, SPH_S, k.pearl, [px, py, pz], [.032, .04, .03]);
  }
  ell(g, SPH_S, k.champagne, [0, .398, .095], [.018, .018, .018]);
  ell(g, SPH_S, k.pearl, [0, .36, .105], [.036, .044, .034]);

  g.position.y = 1.0; return g;
}

// ---------------------------------------------------------------------------------------------------
// Porcelain bouquet vase: fluted classical silhouette with scrolled side handles, gold rings, a satin
// bow tied at the neck, and a fuller multi-tone rose bouquet (ivory, blush, dusty rose) with
// eucalyptus sprigs.
// ---------------------------------------------------------------------------------------------------
function bouquet(M, seed = 3) {
  const k = objMats(M), g = new THREE.Group(), r = lcg(seed);
  const vaseGeo = flute(new THREE.LatheGeometry([
    [0, 0], [.165, 0], [.215, .05], [.30, .165], [.335, .28], [.31, .40], [.21, .515], [.142, .60], [.13, .64], [.158, .70], [.195, .745], [.205, .76], [.18, .77], [.14, .735], [.118, .67], [0, .64],
  ].map(([rr, y]) => new THREE.Vector2(rr, y)), 64), 10, .04, .52, .76, .08);
  const vase = new THREE.Mesh(vaseGeo, M.porcelain); vase.castShadow = true; vase.receiveShadow = true; g.add(vase);
  // Scrolled porcelain side handles.
  for (const s of [-1, 1]) {
    const pts = [[s * .128, .67, 0], [s * .235, .675, 0], [s * .31, .59, 0], [s * .305, .47, 0], [s * .225, .43, 0]].map(p => new THREE.Vector3(...p));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, .021, 8), M.porcelain));
  }
  const bandBot = new THREE.Mesh(new THREE.TorusGeometry(.331, .012, 8, 56), M.gold); bandBot.rotation.x = Math.PI / 2; bandBot.position.y = .285; g.add(bandBot);
  const bandNeck = new THREE.Mesh(new THREE.TorusGeometry(.136, .011, 8, 48), M.gold); bandNeck.rotation.x = Math.PI / 2; bandNeck.position.y = .612; g.add(bandNeck);
  // Satin ribbon bow tied around the neck (front).
  {
    const bow = new THREE.Group(); bow.position.set(0, .585, .132); g.add(bow);
    for (const s of [-1, 1]) {
      ell(bow, SPH, k.satin, [s * .064, .022, .012], [.064, .042, .02], [0, 0, s * .32]);
      ell(bow, SPH, k.satin, [s * .036, -.066, .004], [.026, .086, .012], [0, 0, s * .24]);
    }
    ell(bow, SPH_S, k.satin, [0, .018, .024], [.026, .028, .022]);
    ell(bow, SPH_S, k.pearl, [0, .018, .042], [.014, .014, .012]);
  }
  // Fuller rose bouquet — ivory, blush pink and dusty rose.
  const palette = ['#fff9f1', '#f9d6d9', '#edb0bb', '#dc8d9a', '#fbe8de', '#f6c3c9', '#e79ba7', '#fdf0e4'];
  g.add(blossoms(M, r, new THREE.Vector3(0, 1.07, 0), .46, 34, false, palette));
  g.add(sprigs(new THREE.Vector3(0, .74, 0), 6, .48, .8, .28, .52, 42, 1));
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
export function blossoms(M, r, center, radius, count, tall = false, palette = null) {
  const g = new THREE.Group(), pal = palette || ['#fdf6ee', '#f4d3cf', '#eebdbb', '#fffaf2', '#e8c9b3', '#f8e3d6'], gr = ['#6f8a66', '#8aa381', '#5d7a58', '#9db391'];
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

// ---------------------------------------------------------------------------------------------------
// Candelabra: fluted stem, scrollwork arms with curled scrolls, drip bobeche saucers, tapered ivory
// candles and warm flickering teardrop flames.
// ---------------------------------------------------------------------------------------------------
function candelabra(M) {
  const k = objMats(M), g = new THREE.Group();
  const geoFlame = new THREE.LatheGeometry([[0, 0], [.015, .012], [.023, .036], [.016, .068], [.005, .094], [0, .1]].map(([rr, y]) => new THREE.Vector2(rr, y)), 14);
  const geoHalo = new THREE.SphereGeometry(.075, 12, 10);
  // One HDR flame/halo material per candelabra so the flicker animates all three candles together.
  const flameMat = new THREE.MeshBasicMaterial(); flameMat.color.setRGB(3.9, 2.45, 1.0);
  const haloMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(1.5, 1.08, .52), transparent: true, opacity: .22, depthWrite: false, blending: THREE.AdditiveBlending });
  const stemGeo = flute(new THREE.LatheGeometry([[0, 0], [.2, 0], [.2, .04], [.115, .075], [.07, .15], [.056, .24], [.072, .30], [.05, .38], [.048, .58], [.066, .63], [.092, .662], [.072, .70], [.042, .72], [0, .72]].map(([rr, y]) => new THREE.Vector2(rr, y)), 36), 8, .06, .13, .57, .08);
  g.add(new THREE.Mesh(stemGeo, M.gold));
  const footRing = new THREE.Mesh(new THREE.TorusGeometry(.2, .011, 8, 44), k.champagne); footRing.rotation.x = Math.PI / 2; footRing.position.y = .04; g.add(footRing);
  for (const s of [-1, 0, 1]) {
    const x = s * .26, baseY = .62;
    if (s !== 0) {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, .44, 0), new THREE.Vector3(x * .7, .5, 0), new THREE.Vector3(x, .62, 0)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, .014, 8), M.gold));
      // Curled scrollwork bracket beneath the arm.
      const scrollPts = [[s * .05, .395, 0], [s * .18, .365, 0], [s * .305, .42, 0], [s * .348, .52, 0], [s * .305, .60, 0], [s * .25, .605, 0], [s * .225, .545, 0]].map(p => new THREE.Vector3(...p));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(scrollPts), 26, .011, 7), M.gold));
      const curl = new THREE.Mesh(new THREE.TorusGeometry(.032, .009, 7, 18, Math.PI * 1.5), M.gold); curl.position.set(s * .25, .57, 0); curl.rotation.z = s * -.6; g.add(curl);
    }
    // Drip bobeche saucer + candle cup.
    const cup = lathe([[0, 0], [.062, 0], [.094, .006], [.106, .026], [.102, .038], [.09, .035], [.072, .022], [.05, .02], [.05, .056], [.066, .066], [.058, .074], [.03, .07], [0, .068]], M.gold, 22);
    cup.position.set(x, baseY, 0); g.add(cup);
    const h = s === 0 ? .37 : .28;
    const can = new THREE.Mesh(new THREE.CylinderGeometry(.019, .029, h, 18), M.candle); can.position.set(x, baseY + .068 + h / 2, 0); g.add(can);
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(.0028, .0028, .024, 6), new THREE.MeshStandardMaterial({ color: '#3a2a22', roughness: .9 })); wick.position.set(x, baseY + .068 + h + .008, 0); g.add(wick);
    const flame = new THREE.Mesh(geoFlame, flameMat); flame.scale.setScalar(1.45); flame.position.set(x, baseY + .068 + h + .03, 0); g.add(flame);
    const halo = new THREE.Mesh(geoHalo, haloMat); halo.position.set(x, baseY + .068 + h + .07, 0); g.add(halo);
  }
  flickers.push({ mat: flameMat, halo: haloMat, base: flameMat.color.clone(), phase: flickers.length * 2.1 + .7 });
  g.scale.setScalar(1.15); g.position.y = 1.0; return g;
}

// ---------------------------------------------------------------------------------------------------
// Glass cloche: brass base with rim groove, brass finial knob, plush tufted velvet cushion with
// pearl pins and two mini gold bands, a tiny floral wreath, under a delicate crystal dome.
// ---------------------------------------------------------------------------------------------------
function cloche(M) {
  const k = objMats(M), g = new THREE.Group();
  g.add(lathe([[0, 0], [.35, 0], [.37, .018], [.37, .048], [.34, .064], [.322, .048], [.30, .056], [0, .056]], M.gold, 48));
  // Plush tufted velvet cushion.
  ell(g, SPH, k.velvetSoft, [0, .118, 0], [.2, .06, .16]);
  ell(g, SPH_S, k.champagne, [0, .176, 0], [.017, .012, .017]);
  ell(g, SPH_S, k.pearl, [0, .186, 0], [.019, .015, .019]);
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) ell(g, SPH_S, k.pearl, [sx * .082, .166, sz * .064], [.011, .008, .011]);
  // Two delicate mini gold bands resting on the cushion.
  for (const [bx, bz, ry, rz] of [[-.072, .016, .35, .9], [.062, -.02, -.5, 1.05]]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(.042, .008, 10, 32), k.champagne); band.position.set(bx, .186, bz); band.rotation.set(1.25, ry, rz); g.add(band);
  }
  // Pearl pins stuck into the cushion.
  for (const [px, pz, ty, tz] of [[-.12, -.055, .5, .35], [.118, .05, .45, -.4], [.03, .105, .55, -.15], [-.05, -.1, .4, .3], [.13, -.075, .3, -.55]]) {
    const pin = new THREE.Group(); pin.position.set(px, .16, pz); pin.rotation.set(ty, 0, tz); g.add(pin);
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(.0028, .0028, .07, 6), M.gold); needle.position.y = .02; pin.add(needle);
    ell(pin, SPH_S, k.pearl, [0, .058, 0], [.015, .015, .015]);
  }
  g.add(flowerRing(lcg(21), .158, .315, 10, ['#fff5f2', '#f8cfd4', '#e7a2ae', '#fbe4dc']));
  // Delicate crystal cloche: softer broad specular and low clearcoat so it reads as thin glass rather than plastic.
  const clocheGlass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .14, roughness: .07, metalness: 0, clearcoat: .5, clearcoatRoughness: .25, reflectivity: .5, ior: 1.45, specularIntensity: .55, envMapIntensity: 1.25, depthWrite: false, side: THREE.DoubleSide });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(.34, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), clocheGlass); dome.scale.y = 1.35; dome.position.y = .04; g.add(dome);
  // Brass knob finial on top of the dome.
  g.add(lathe([[0, 0], [.05, 0], [.045, .012], [.02, .02], [.014, .036], [.03, .048], [.038, .066], [.03, .086], [.014, .1], [.016, .112], [.024, .124], [.016, .138], [0, .142]], M.gold, 24).translateY(.04 + .34 * 1.35 - .004));
  g.position.y = 1.0; return g;
}

const OBJETS = [rings, heart, bouquet, candelabra, cloche];

export function buildObjets(w, M, rooms, collide, options = {}) {
  objMats(M);
  const mirrored = options.spaceId === 'space2', y0 = options.y0 || 0, floor = mirrored ? 'space2' : 'main';
  rooms.forEach((_, ri) => {
    for (const side of [-1, 1]) {
      const sourceX = side * 3.55, sourceZ = ri * 12 + (side < 0 ? -2.35 : 2.35), x = mirrored ? -sourceX : sourceX, z = mirrored ? -24 - sourceZ : sourceZ, g = new THREE.Group(); g.position.set(x, y0, z); g.rotation.y = side * -.35 + (mirrored ? Math.PI : 0); w.scene.add(g);
      g.add(plinth(M)); g.add(OBJETS[(ri * 2 + (side < 0 ? 0 : 1)) % OBJETS.length](M, ri + 3));
      shadowed(g); collide({ x, z, radius: .82, floor });
      // Soft contact shadow on the marble floor.
      const sh = new THREE.Mesh(new THREE.CircleGeometry(.95, 32), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.set(x, .006 + y0, z); w.scene.add(sh);
    }
    // Tall floral urn near the wall.
    // Kept clear of the side-wall frames (x=±5.89) and the partition-wing frames (x=±4, z≈6): placed at x≈±2.7, z≈±4.3.
    const ux = ri % 2 === 0 ? -2.7 : 2.7, uz = ri * 12 + (ri % 2 === 0 ? 4.3 : -4.3), u = new THREE.Group(); u.position.set(ux, y0, uz); w.scene.add(u);
    {
      // Fluted pedestal urn with a rolled gold lip.
      const urnGeo = flute(new THREE.LatheGeometry([[0, 0], [.19, 0], [.275, .045], [.335, .16], [.325, .34], [.255, .53], [.165, .66], [.14, .73], [.185, .79], [.245, .855], [.275, .895], [.258, .915], [.22, .895], [.17, .82], [0, .80]].map(([rr, y]) => new THREE.Vector2(rr, y)), 56), 10, .045, .72, .9, .07);
      u.add(new THREE.Mesh(urnGeo, M.porcelain));
      const b1 = new THREE.Mesh(new THREE.TorusGeometry(.328, .012, 8, 56), M.gold); b1.rotation.x = Math.PI / 2; b1.position.y = .33; u.add(b1);
      const b2 = new THREE.Mesh(new THREE.TorusGeometry(.262, .011, 8, 48), M.gold); b2.rotation.x = Math.PI / 2; b2.position.y = .876; u.add(b2);
      const r = lcg(40 + ri);
      // Tall eucalyptus fronds rising from the urn.
      for (let c = 0; c < 7; c++) { const a = r() * Math.PI * 2, t = .25 + r() * .5, tip = new THREE.Vector3(Math.cos(a) * t, 1.52 + r() * .55, Math.sin(a) * t), curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, .8, 0), new THREE.Vector3(Math.cos(a) * t * .3, 1.22, Math.sin(a) * t * .3), tip); u.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, .01, 5), M.leaf)); }
      // Trailing ivy / eucalyptus fronds cascading softly over the lip.
      u.add(sprigs(new THREE.Vector3(0, .86, 0), 7, -.28, -.08, .3, .42, 42, .95));
      u.add(blossoms(M, r, new THREE.Vector3(0, 1.48, 0), .47, 36, true, ['#fff8f0', '#f7d0d2', '#e8a4ad', '#fbe6da', '#d98e9a']));
    }
    shadowed(u); collide({ x: ux, z: uz, radius: .4, floor });
    const ush = new THREE.Mesh(new THREE.CircleGeometry(.62, 28), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: .75 })); ush.rotation.x = -Math.PI / 2; ush.position.set(ux, .0065 + y0, uz); w.scene.add(ush);
  });
}

let blob;
export function blobTexture() {
  if (blob) return blob; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(48,34,22,.52)'); gr.addColorStop(.55, 'rgba(48,34,22,.2)'); gr.addColorStop(1, 'rgba(48,34,22,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  blob = new THREE.CanvasTexture(c); return blob;
}

// Warm candle flicker + a tiny crystal glint + slow gem shimmer, driven each frame from the main loop.
export function animateObjetGlow(t) {
  for (const f of flickers) {
    const n = .55 * Math.sin(t * 7.1 + f.phase) + .3 * Math.sin(t * 12.7 + f.phase * 2.2) + .25 * Math.sin(t * 3.3 + f.phase * .6);
    f.mat.color.copy(f.base).multiplyScalar(1 + .11 * n);
    f.halo.opacity = .22 + .06 * n;
  }
  for (const g of glints) g.mat.emissiveIntensity = g.base + .35 * Math.sin(t * 1.4 + g.phase) + .15 * Math.sin(t * 3.7 + g.phase * 1.3);
  for (const s of spinners) { s.mesh.rotation.y = .4 + Math.sin(t * s.speed + s.phase) * .9; s.mesh.rotation.z = -.07 + Math.sin(t * .55 + s.phase) * .05; }
}
