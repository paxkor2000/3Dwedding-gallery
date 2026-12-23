// Stylised 3D guest character — a boutique museum-doll bride-to-be in a tailored white blouse,
// pleated A-line black mini skirt, Mary-Jane flats, a layered bun with a twisted braid ring,
// ribbon hair bow, crossbody mini bag and a sweet sculpted face. Built entirely from sculpted
// Three.js primitives (shared unit spheres, lathes, tubes) with PBR fabric / hair sheen.
// Writes the animation handles the app uses: { bodyMesh, arms:[L,R], legs:[L,R], tailGroup }
// plus optional rig handles { headGroup, eyes } for idle breathing and blinking.
import * as THREE from 'three';

// ---------- shared geometry (one allocation per shape, reused across every part) ----------
const UNIT_SPHERE = new THREE.SphereGeometry(1, 32, 22);
const UNIT_SPHERE_LOW = new THREE.SphereGeometry(1, 16, 12);
const legGeo = new THREE.CapsuleGeometry(.05, .56, 10, 22);
const forearmGeo = new THREE.CapsuleGeometry(.041, .19, 8, 20);
const neckGeo = new THREE.CylinderGeometry(.054, .066, .15, 24);

const lathe = (pts, mat, seg = 48) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat);

// Radial pleat modulation for lathe geometry: weight grows from yTop (0) down to yHem (1).
function pleat(geo, n, amp, yTop, yHem) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = THREE.MathUtils.clamp((yTop - y) / (yTop - yHem), 0, 1);
    const w = t * t * (3 - 2 * t);
    const th = Math.atan2(z, x);
    const k = 1 + amp * w * Math.sin(n * th);
    pos.setX(i, x * k); pos.setZ(i, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

// Braided / twisted rope ring: torus whose tube radius spirals around the ring so it reads as a plait.
function braidedTorus(R, r, twists, tubeSeg = 10, ringSeg = 96) {
  const g = new THREE.TorusGeometry(R, r, tubeSeg, ringSeg);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const u = Math.atan2(y, x);
    const d = Math.hypot(x, y) - R;
    const v = Math.atan2(z, d);
    const k = 1 + .26 * Math.sin(twists * u + 2 * v);
    const rr = R + d * k;
    pos.setX(i, Math.cos(u) * rr); pos.setY(i, Math.sin(u) * rr); pos.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}

function tube(points, radius, mat, seg = 20, radial = 8, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, seg, radius, radial, closed), mat);
}

// Rounded rectangle extruded shape for the structured mini handbag.
function roundedBoxGeo(w, h, d, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: .008, bevelSize: .008, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -d / 2); g.computeVertexNormals();
  return g;
}

export function buildGuestCharacter(parent, M) {
  const skinTone = '#f7d6c1';
  const phys = (color, rough, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: .22, clearcoatRoughness: .45, sheen: .3, sheenColor: new THREE.Color('#ffffff'), ...extra });
  const skinMat = phys(skinTone, .48, { clearcoat: .12, sheen: .35, sheenColor: new THREE.Color('#ffd9c4') });
  const noseMat = phys('#f1c2a8', .5, { clearcoat: .1 });
  const hairMat = phys('#3a2824', .3, { clearcoat: .65, clearcoatRoughness: .22, sheen: .7, sheenRoughness: .35, sheenColor: new THREE.Color('#9a7562') });
  const hairDeep = new THREE.MeshStandardMaterial({ color: '#2a1c19', roughness: .45 });
  const blouseMat = phys('#fbf8f4', .58, { clearcoat: .18, sheen: .45, sheenColor: new THREE.Color('#ffffff') });
  const satinMat = phys('#fdf5f0', .34, { clearcoat: .35, sheen: .8, sheenRoughness: .3, sheenColor: new THREE.Color('#ffffff') });
  const skirtMat = phys('#27221f', .42, { clearcoat: .45, clearcoatRoughness: .3, sheen: .35, sheenColor: new THREE.Color('#6b5a54') });
  const shoeMat = phys('#fdf9f5', .26, { clearcoat: .8, clearcoatRoughness: .12, sheen: .25 });
  const strapMat = phys('#dfa99c', .36, { clearcoat: .5, sheen: .4, sheenColor: new THREE.Color('#ffe4df') });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#edc987', roughness: .28, metalness: 1, envMapIntensity: 1.5 });
  const roseGold = new THREE.MeshStandardMaterial({ color: '#e7b19a', roughness: .28, metalness: 1, envMapIntensity: 1.4 });
  const pearlMat = phys('#fff8f3', .12, { clearcoat: 1, clearcoatRoughness: .08, sheen: .5, sheenColor: new THREE.Color('#fff0e4') });
  const bagMat = phys('#f2d8d2', .42, { clearcoat: .3, sheen: .55, sheenColor: new THREE.Color('#fff1ec') });
  const bagFlapMat = phys('#e9c6c0', .4, { clearcoat: .3, sheen: .5, sheenColor: new THREE.Color('#fff1ec') });
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: '#1b1110', roughness: .1, clearcoat: 1, clearcoatRoughness: .05 });
  const irisMat = new THREE.MeshPhysicalMaterial({ color: '#4a2c20', roughness: .14, clearcoat: 1, clearcoatRoughness: .08 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#fffaf6', roughness: .28 });
  const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const blushMat = new THREE.MeshStandardMaterial({ color: '#f19d92', roughness: .95, transparent: true, opacity: .4, depthWrite: false });
  const lipMat = phys('#d9948e', .34, { clearcoat: .5, clearcoatRoughness: .2, sheen: .3, sheenColor: new THREE.Color('#ffd5cf') });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1a1210', roughness: .2 });
  const browMat = new THREE.MeshStandardMaterial({ color: '#5a4038', roughness: .5 });

  const ell = (p, m, pos, sc, rot = null) => {
    const s = new THREE.Mesh(UNIT_SPHERE, m); s.position.set(...pos); s.scale.set(...sc); if (rot) s.rotation.set(...rot);
    p.add(s); return s;
  };
  const ellLo = (p, m, pos, sc, rot = null) => {
    const s = new THREE.Mesh(UNIT_SPHERE_LOW, m); s.position.set(...pos); s.scale.set(...sc); if (rot) s.rotation.set(...rot);
    p.add(s); return s;
  };
  const tor = (p, m, R, tubeR, pos, rot = [0, 0, 0], arc = Math.PI * 2, sc = null) => {
    const t = new THREE.Mesh(new THREE.TorusGeometry(R, tubeR, 10, 28, arc), m); t.position.set(...pos); t.rotation.set(...rot); if (sc) t.scale.set(...sc);
    p.add(t); return t;
  };

  // ======================= BODY (torso group — bobbing target, fixed base y .77) =======================
  const bodyMesh = new THREE.Group(); bodyMesh.position.y = .77; parent.add(bodyMesh);

  // Tailored blouse: waist → bust → tapered shoulder → neckline.
  const torso = lathe([[0, .27], [.152, .27], [.172, .335], [.19, .43], [.204, .51], [.214, .575], [.19, .63], [.142, .675], [.088, .70], [.072, .715], [0, .718]], blouseMat, 56);
  torso.scale.set(1, 1, .78); bodyMesh.add(torso);

  // Round satin collar + two pointed lapel tips + pearl button.
  tor(bodyMesh, satinMat, .084, .022, [0, .706, .01], [Math.PI / 2, 0, 0], Math.PI * 2, [1, .86, 1]);
  for (const s of [-1, 1]) ell(bodyMesh, satinMat, [s * .058, .672, .092], [.05, .034, .02], [.25, s * .15, s * .55]);
  ellLo(bodyMesh, pearlMat, [0, .598, .181], [.014, .014, .011]);
  // Subtle blouse dart seam + tiny chest ribbon bow under the collar.
  for (const s of [-1, 1]) ell(bodyMesh, satinMat, [s * .028, .648, .166], [.032, .022, .014], [0, 0, s * .45]);
  ellLo(bodyMesh, goldMat, [0, .648, .176], [.012, .012, .01]);

  // Slim champagne belt with a tiny buckle at the waist seam.
  tor(bodyMesh, goldMat, .158, .018, [0, .286, 0], [Math.PI / 2, 0, 0], Math.PI * 2, [1, .82, 1]);
  ell(bodyMesh, goldMat, [0, .286, .129], [.033, .025, .013]);
  ellLo(bodyMesh, pearlMat, [0, .286, .141], [.012, .012, .007]);

  // A-line pleated skirt flaring from the waist, hems sweeping as draped fabric.
  const skirtGeo = pleat(new THREE.LatheGeometry([
    [0, -.098], [.338, -.098], [.365, -.09], [.35, -.068], [.305, .01], [.25, .105], [.203, .20], [.17, .262], [.152, .29], [0, .29],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 84), 14, .052, .24, -.09);
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.scale.set(1, 1, .86); skirtMesh.castShadow = true; skirtMesh.receiveShadow = true; bodyMesh.add(skirtMesh);

  // ======================= LEGS + MARY-JANE FLATS =======================
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(s * .092, .84, 0); parent.add(leg);
    const shin = new THREE.Mesh(legGeo, skinMat); shin.position.y = -.38; leg.add(shin);
    ell(leg, skinMat, [0, -.42, -.005], [.053, .145, .058]);
    // Little ivory sock cuff peeking above the shoe.
    tor(leg, blouseMat, .05, .012, [0, -.705, 0], [Math.PI / 2, 0, 0]);
    const shoe = new THREE.Group(); shoe.position.set(0, -.80, 0); leg.add(shoe);
    ell(shoe, shoeMat, [0, .043, .035], [.068, .043, .115]);
    ell(shoe, shoeMat, [0, .05, -.02], [.06, .05, .06]);
    // Mary-Jane strap arching over the instep.
    const strap = new THREE.Mesh(new THREE.TorusGeometry(.066, .011, 8, 24, Math.PI), strapMat);
    strap.position.set(0, .006, .012); strap.scale.set(1, .68, 1); shoe.add(strap);
    // Tiny gold bow on the toe.
    for (const b of [-1, 1]) ellLo(shoe, goldMat, [b * .017, .076, .108], [.02, .012, .012], [0, 0, b * .5]);
    ellLo(shoe, goldMat, [0, .078, .112], [.009, .009, .009]);
    legs.push(leg);
  }

  // ======================= ARMS: PUFFED CUFFED SLEEVES, HANDS, WATCH =======================
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * .205, .60, 0); arm.rotation.z = -s * .07; bodyMesh.add(arm);
    ell(arm, blouseMat, [0, -.012, 0], [.085, .094, .086]);
    tor(arm, satinMat, .055, .015, [0, -.108, 0], [Math.PI / 2, 0, 0]);
    const fore = new THREE.Mesh(forearmGeo, skinMat); fore.position.set(0, -.215, .006); arm.add(fore);
    ell(arm, skinMat, [0, -.372, .018], [.046, .06, .038]);
    ellLo(arm, skinMat, [s * -.028, -.365, .03], [.02, .032, .02], [0, 0, s * .5]);
    if (s < 0) { // left wrist: slim gold watch + pearl charm
      tor(arm, goldMat, .044, .011, [0, -.305, .006], [Math.PI / 2, 0, 0]);
      ellLo(arm, goldMat, [.046, -.305, .012], [.017, .02, .012]);
      ellLo(arm, darkMat, [.054, -.305, .012], [.011, .014, .006]);
      ellLo(arm, pearlMat, [-.03, -.33, .034], [.012, .012, .012]);
    } else { // right wrist: delicate rose-gold bangle
      tor(arm, roseGold, .043, .008, [0, -.30, .006], [Math.PI / 2, 0, 0]);
    }
    arms.push(arm);
  }

  // ======================= CROSSBODY MINI HANDBAG =======================
  {
    const bag = new THREE.Group(); bag.position.set(.225, .065, .04); bag.rotation.set(0, .22, -.06); bodyMesh.add(bag);
    const body = new THREE.Mesh(roundedBoxGeo(.125, .1, .045, .022), bagMat); body.castShadow = true; bag.add(body);
    const flap = new THREE.Mesh(roundedBoxGeo(.115, .052, .012, .016), bagFlapMat); flap.position.set(0, .026, .026); bag.add(flap);
    ellLo(bag, goldMat, [0, .006, .034], [.016, .016, .01]);
    for (const b of [-1, 1]) tor(bag, goldMat, .016, .004, [b * .066, .05, 0], [0, Math.PI / 2, 0]);
    // Fine champagne-gold chain: over the opposite shoulder, across the front and down the back.
    const chainFront = tube([[-.155, .668, .015], [-.10, .60, .13], [.0, .46, .175], [.115, .30, .155], [.215, .15, .075], [.245, .115, .045]], .0075, goldMat, 33, 6);
    const chainBack = tube([[-.155, .668, -.07], [-.09, .60, -.12], [.02, .46, -.145], [.135, .30, -.125], [.215, .15, -.025], [.245, .115, .02]], .0075, goldMat, 28, 6);
    bodyMesh.add(chainFront, chainBack);
  }

  // ======================= HEAD: NECK, SCULPTED FACE, LAYERED HAIR =======================
  const headGroup = new THREE.Group(); headGroup.position.y = .78; bodyMesh.add(headGroup); // world y 1.55 anchor
  const neck = new THREE.Mesh(neckGeo, skinMat); neck.position.y = -.06; headGroup.add(neck); // world 1.415..1.565

  // Head (soft sculpted oval).
  ell(headGroup, skinMat, [0, .23, .015], [.255, .25, .245]);

  // — Hair: cap, side curtains, swept fringe locks, sleek face-framing strands, bun, braid ring —
  ell(headGroup, hairMat, [0, .275, -.018], [.274, .256, .266]);
  for (const s of [-1, 1]) {
    ell(headGroup, hairMat, [s * .185, .22, -.02], [.085, .16, .15]);
    // Sleek tapered side strand curling toward the cheek.
    ell(headGroup, hairMat, [s * .242, .16, .08], [.046, .15, .068], [0, 0, s * .10]);
    ell(headGroup, hairMat, [s * .232, .055, .10], [.032, .05, .038], [0, 0, -s * .25]);
    // Soft swept side bangs.
    ell(headGroup, hairMat, [s * .138, .362, .168], [.102, .056, .07], [0, s * .22, s * .5]);
    // Tiny wispy curl at the temple.
    ellLo(headGroup, hairMat, [s * .20, .305, .165], [.036, .062, .036], [0, 0, s * .35]);
  }
  // Feathery centre-parted fringe sweeping across the forehead.
  ell(headGroup, hairMat, [.022, .382, .192], [.165, .062, .078], [-.32, .05, -.24]);
  ell(headGroup, hairMat, [-.128, .368, .178], [.1, .054, .07], [-.28, -.2, .42]);
  ell(headGroup, hairMat, [.155, .355, .158], [.082, .05, .064], [-.25, .3, -.5]);
  ellLo(headGroup, hairMat, [.0, .348, .228], [.032, .046, .03], [.22, 0, .08]);

  // Bun high at the back, wrapped with a braided twist ring and a pearl-gold charm.
  const bun = ell(headGroup, hairMat, [0, .505, -.168], [.112, .104, .104]);
  ellLo(headGroup, hairMat, [0, .522, -.178], [.062, .05, .062]);
  const braid = new THREE.Mesh(braidedTorus(.096, .032, 7), hairMat); braid.position.set(0, .478, -.148); braid.rotation.set(Math.PI / 2 - .62, 0, 0); headGroup.add(braid);
  for (const s of [-1, 1]) ellLo(headGroup, goldMat, [s * .052, .5, -.108], [.04, .022, .017], [0, 0, s * .55]);
  ellLo(headGroup, pearlMat, [0, .508, -.098], [.021, .021, .018]);
  ellLo(headGroup, pearlMat, [.095, .482, -.19], [.015, .015, .015]);
  ellLo(headGroup, pearlMat, [-.095, .482, -.19], [.015, .015, .015]);
  ellLo(headGroup, pearlMat, [0, .50, -.288], [.016, .016, .016]);
  ellLo(headGroup, goldMat, [0, .512, -.272], [.032, .032, .03]);

  // Twisted updo: overlapping tilted hair coils climbing the back of the head into the bun.
  for (let k = 0; k < 5; k++) {
    const t = k / 4, y = .105 + t * .36, z = -.296 + t * .12;
    ell(headGroup, hairMat, [(k % 2 ? .014 : -.014), y, z], [.078 - t * .016, .1, .058], [0, 0, k % 2 ? .5 : -.5]);
  }
  // Ribbon bow at the back of the bun (tailGroup — gently sways via the app's idle animation).
  const tailGroup = new THREE.Group(); tailGroup.position.set(0, .475, -.225); headGroup.add(tailGroup);
  for (const s of [-1, 1]) {
    ell(tailGroup, satinMat, [s * .032, -.075, -.012], [.026, .088, .012], [.12, 0, s * .24]);
    ellLo(tailGroup, satinMat, [s * .036, .005, 0], [.04, .022, .014], [0, 0, s * .55]);
  }
  ellLo(tailGroup, pearlMat, [0, 0, .006], [.018, .018, .016]);

  // Ears + pearl stud earrings.
  for (const s of [-1, 1]) {
    ell(headGroup, skinMat, [s * .252, .215, .01], [.036, .056, .044]);
    ellLo(headGroup, pearlMat, [s * .264, .183, .036], [.019, .019, .016]);
  }

  // — Face: big glossy doll eyes (sclera + iris + pupil + double glint + lash arc), brows, nose, blush, lips —
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(s * .098, .252, .212); eye.rotation.y = s * .2; headGroup.add(eye);
    ellLo(eye, scleraMat, [0, 0, 0], [.064, .074, .028]);
    ellLo(eye, irisMat, [0, -.004, .014], [.055, .064, .03]);
    ellLo(eye, eyeMat, [0, -.002, .024], [.044, .054, .026]);
    // Crisp double highlight: one large window reflection + a tiny sparkle.
    ellLo(eye, glintMat, [-.019, .022, .05], [.017, .019, .008]);
    ellLo(eye, glintMat, [.016, -.022, .05], [.008, .008, .005]);
    // Curved upper lash line with an outer flick.
    const lash = tube([[s * -.06, .03, .03], [s * -.018, .064, .04], [s * .03, .056, .04], [s * .06, .03, .032], [s * .07, .036, .028]], .0052, darkMat, 20, 6);
    eye.add(lash);
    eyes.push(eye);
    // Soft arched eyebrow.
    const brow = tube([[s * .052, .378, .225], [s * .098, .394, .231], [s * .145, .376, .219]], .0062, browMat, 14, 6);
    headGroup.add(brow);
    // Rosy cheek blush hugging the face curve.
    ellLo(headGroup, blushMat, [s * .162, .155, .198], [.05, .031, .02], [0, s * .45, 0]);
  }
  // Delicate nose bridge and tip.
  ellLo(headGroup, noseMat, [0, .20, .256], [.018, .024, .022]);
  ellLo(headGroup, noseMat, [0, .184, .266], [.013, .011, .011]);
  // Soft closed smile: cupid bow line, rosy lower lip, tiny corner lift.
  const smile = tube([[-.042, .119, .233], [-.02, .109, .245], [0, .107, .25], [.02, .109, .245], [.042, .121, .233]], .0055, lipMat, 24, 7);
  headGroup.add(smile);
  ellLo(headGroup, lipMat, [0, .095, .24], [.032, .011, .014]);
  ellLo(headGroup, lipMat, [0, .116, .241], [.03, .006, .009]);

  // Shadow flags: solid parts cast/receive soft shadows; glints, blush and glassy accents do not.
  parent.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    const glow = m === glintMat || m === blushMat;
    if (!glow) { o.castShadow = true; o.receiveShadow = true; }
  });

  return { bodyMesh, arms, legs, tailGroup, headGroup, eyes };
}
