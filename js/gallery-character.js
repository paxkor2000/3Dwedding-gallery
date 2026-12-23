// Stylised 3D guest character — soft, smooth-shaded human figure in a white blouse and black mini skirt,
// with a bun hairstyle, large glossy eyes and a warm smile. Built from smooth lathe/capsule/sphere
// forms (no visible facets) so it reads as a polished figure rather than low-poly blocks.
import * as THREE from 'three';

const lathe = (pts, mat, seg = 48) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat);
const skinTone = '#f6d3bd', hair = '#3b2a26', blouse = '#fbf8f3', skirt = '#24201e', shoe = '#fbf8f3';

function smoothMat(color, rough = .55, extra = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: .25, clearcoatRoughness: .4, sheen: .35, sheenColor: new THREE.Color('#ffffff'), ...extra });
}

// Builds the character and writes the animation handles the app already uses:
// { bodyMesh, arms:[L,R], legs:[L,R], tailGroup }. Hips at y≈.72, head top ≈1.95.
export function buildGuestCharacter(parent, M) {
  const skin = smoothMat(skinTone, .5), hairMat = smoothMat(hair, .32, { clearcoat: .6, clearcoatRoughness: .25 }),
    blouseMat = smoothMat(blouse, .6), skirtMat = smoothMat(skirt, .45, { clearcoat: .4 }), shoeMat = smoothMat(shoe, .35, { clearcoat: .7 }),
    eyeMat = new THREE.MeshPhysicalMaterial({ color: '#15100e', roughness: .15, clearcoat: 1 }), glint = new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    mouthMat = new THREE.MeshStandardMaterial({ color: '#7a2f2b', roughness: .4 }), teeth = new THREE.MeshStandardMaterial({ color: '#fffdf8', roughness: .3 }),
    blush = new THREE.MeshStandardMaterial({ color: '#f2a593', roughness: .9, transparent: true, opacity: .5, depthWrite: false }),
    watch = new THREE.MeshPhysicalMaterial({ color: '#1b1816', roughness: .2, clearcoat: 1 });
  const sph = (p, m, pos, sc) => { const s = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), m); s.position.set(...pos); s.scale.set(...sc); s.castShadow = true; s.receiveShadow = true; p.add(s); return s; };
  const cap = (p, m, r, len, pos, rot = [0, 0, 0]) => { const c = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 12, 32), m); c.position.set(...pos); c.rotation.set(...rot); c.castShadow = true; c.receiveShadow = true; p.add(c); return c; };

  // Torso group (bob animation target). Waist/hips sit around y .72.
  const bodyMesh = new THREE.Group(); bodyMesh.position.y = .77; parent.add(bodyMesh);
  // Blouse: smooth tapered body from shoulders to waist.
  const torso = lathe([[0, 0], [.2, .02], [.23, .12], [.24, .22], [.22, .32], [.19, .42], [.2, .5], [.16, .55], [0, .56]], blouseMat);
  torso.position.set(0, .03, 0); torso.scale.set(1, 1, .72); torso.castShadow = true; bodyMesh.add(torso);
  // Black skirt flaring from the waist, with a soft hem.
  const skirtMesh = lathe([[0, 0], [.2, 0], [.25, .02], [.22, .09], [.18, .12], [.16, .16], [0, .16]], skirtMat, 48);
  skirtMesh.position.set(0, -.22, 0); skirtMesh.scale.set(1, 1, .8); skirtMesh.castShadow = true; bodyMesh.add(skirtMesh);
  // Head group: with no neck, the whole head sits lower so the chin rests on the blouse collar.
  // All head parts keep their own coordinates inside this group; only the group is lowered (HEAD_DROP).
  const HEAD_DROP = -.1;
  const headGroup = new THREE.Group(); headGroup.position.y = HEAD_DROP; bodyMesh.add(headGroup);
  // Head (smooth sphere-ellipsoid, scaled for a stylised but human face).
  const head = sph(headGroup, skin, [0, 1.02, .02], [.3, .32, .29]);
  // Hair: smooth cap over the top/back, a centre-top bun and two low side pigtails.
  const hairCap = sph(headGroup, hairMat, [0, 1.09, -.01], [.315, .27, .3]); hairCap.scale.set(.32, .27, .31);
  const bun = sph(headGroup, hairMat, [0, 1.36, -.05], [.12, .12, .12]);
  for (const s of [-1, 1]) { const tail = sph(headGroup, hairMat, [s * .3, .9, -.1], [.075, .19, .085]); tail.rotation.z = s * .18; }
  // Front fringe, gently swept.
  const fringe = sph(headGroup, hairMat, [0, 1.16, .17], [.2, .08, .12]); fringe.rotation.x = -.35;
  // Ears (small, soft).
  for (const s of [-1, 1]) sph(headGroup, skin, [s * .3, 1.02, .0], [.05, .07, .05]);
  // Face: large glossy eyes, a light highlight each, soft blush, brow arcs and an open smile.
  for (const s of [-1, 1]) {
    sph(headGroup, eyeMat, [s * .11, 1.07, .27], [.058, .066, .03]);
    sph(headGroup, glint, [s * .118, 1.095, .297], [.016, .016, .01]);
    sph(headGroup, blush, [s * .19, .99, .24], [.05, .03, .02]);
  }
  sph(headGroup, mouthMat, [0, .97, .27], [.07, .045, .02]);
  sph(headGroup, teeth, [0, .99, .275], [.058, .02, .012]);

  // Arms: rolled-sleeve blouse, skin forearm and hand, watch on the left wrist.
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * .27, .48, 0); bodyMesh.add(arm);
    cap(arm, blouseMat, .075, .18, [0, -.14, 0]);
    cap(arm, skin, .055, .2, [0, -.42, .02]);
    sph(arm, skin, [0, -.6, .03], [.065, .085, .05]);
    if (s < 0) { const w = new THREE.Mesh(new THREE.TorusGeometry(.058, .016, 10, 28), watch); w.position.set(0, -.52, .02); w.rotation.x = Math.PI / 2; arm.add(w); }
    arms.push(arm);
  }
  // Legs: smooth skin legs from the skirt hem down to white shoes.
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(s * .1, -.12, 0); parent.add(leg);
    cap(leg, skin, .05, .42, [0, -.23, 0]);
    const shoeMesh = sph(leg, shoeMat, [0, -.52, .04], [.075, .045, .12]);
    legs.push(leg);
  }
  // Keep leg pivots matching the legacy app convention (legs hang from the hip line).
  for (const l of legs) l.position.y = .48;
  // Tail group kept for the app's idle animation (a small hair-tie ribbon at the back of the bun).
  const tailGroup = new THREE.Group(); tailGroup.position.set(0, 1.36, -.1); headGroup.add(tailGroup);
  const ribbon = sph(tailGroup, blouseMat, [0, 0, -.02], [.035, .035, .035]);
  return { bodyMesh, arms, legs, tailGroup };
}
