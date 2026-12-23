// Ambient gallery atmosphere: golden champagne dust motes and softly tumbling blush/ivory rose petals.
// Purely decorative: one draw call per layer, no collision, no raycast targets.
import * as THREE from 'three';

const lcg = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

function moteTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,248,226,1)'); gr.addColorStop(.32, 'rgba(255,234,186,.6)'); gr.addColorStop(1, 'rgba(255,228,176,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Tiny four-point golden sparkle sprite for the footstep trail.
function sparkTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,244,196,1)'); gr.addColorStop(.28, 'rgba(255,214,128,.95)'); gr.addColorStop(.6, 'rgba(255,188,86,.34)'); gr.addColorStop(1, 'rgba(255,176,72,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  g.fillStyle = 'rgba(255,226,150,.85)'; g.fillRect(15, 3, 2, 26); g.fillRect(3, 15, 26, 2);
  return new THREE.CanvasTexture(c);
}

// Single curled rose-petal silhouette (unit size, centred).
function petalGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -.5);
  s.bezierCurveTo(.34, -.34, .48, .1, .2, .42);
  s.bezierCurveTo(.12, .5, .05, .5, 0, .5);
  s.bezierCurveTo(-.05, .5, -.12, .5, -.2, .42);
  s.bezierCurveTo(-.48, .1, -.34, -.34, 0, -.5);
  const geo = new THREE.ShapeGeometry(s, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, .32 * x * x - .14 * y * y + .07 * Math.sin(y * 6)); }
  geo.computeVertexNormals();
  return geo;
}

export function createAmbient({ scene, rooms, secondSpace, isMobile = false, reducedMotion = false } = {}) {
  const r = lcg(20261121);
  const count = rooms?.length || 4;
  const zMax = count * 12 - 6;
  const hasSecond = Boolean(secondSpace?.rooms?.length);
  const zMin = hasSecond ? -18 - secondSpace.rooms.length * 12 : -18;
  const span = zMax - zMin;
  const group = new THREE.Group(); group.name = 'gallery-ambient'; scene.add(group);

  // ---- Golden champagne dust motes ----
  const dustN = isMobile ? 120 : 190;
  const dPos = new Float32Array(dustN * 3), dBase = new Float32Array(dustN * 3), dPhase = new Float32Array(dustN), dRise = new Float32Array(dustN);
  for (let i = 0; i < dustN; i++) {
    const x = (r() - .5) * 10, y = .3 + r() * 5.2, z = zMin + 1 + r() * (span - 2);
    dPos.set([x, y, z], i * 3); dBase.set([x, y, z], i * 3); dPhase[i] = r() * Math.PI * 2; dRise[i] = .025 + r() * .045;
  }
  const dGeo = new THREE.BufferGeometry();
  const dAttr = new THREE.BufferAttribute(dPos, 3); dAttr.setUsage(THREE.DynamicDrawUsage);
  dGeo.setAttribute('position', dAttr);
  const dMat = new THREE.PointsMaterial({ map: moteTexture(), color: new THREE.Color().setRGB(1.55, 1.34, .92), size: isMobile ? .08 : .062, sizeAttenuation: true, transparent: true, opacity: .58, depthWrite: false, blending: THREE.AdditiveBlending });
  const dust = new THREE.Points(dGeo, dMat);
  dust.frustumCulled = false; dust.raycast = () => {}; dust.renderOrder = 3;
  group.add(dust);

  // ---- Soft blush / ivory rose petals (single instanced draw call) ----
  const petalN = isMobile ? 64 : 82;
  const petalMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .58, metalness: 0, side: THREE.DoubleSide, emissive: '#4a2a3a', emissiveIntensity: .18 });
  const petals = new THREE.InstancedMesh(petalGeometry(), petalMat, petalN);
  petals.frustumCulled = false; petals.raycast = () => {}; petals.name = 'ambient-petals';
  const palette = ['#fbd3e3', '#f5bdd4', '#fde8f1', '#fff0e9', '#f3c4d7', '#fadbe8'].map(c => new THREE.Color(c));
  const P = [];
  for (let i = 0; i < petalN; i++) {
    P.push({
      x: (r() - .5) * 10.4, y: .3 + r() * 5.6, z: zMin + 1 + r() * (span - 2),
      fall: .15 + r() * .2, swayA: .22 + r() * .5, swayF: .35 + r() * .5, phase: r() * Math.PI * 2,
      rx: r() * 6.28, ry: r() * 6.28, rz: r() * 6.28, wx: (r() - .5) * 1.3, wy: (r() - .5) * 1.1, wz: (r() - .5) * 1.5,
      scale: .065 + r() * .05,
    });
    petals.setColorAt(i, palette[i % palette.length]);
  }
  if (petals.instanceColor) petals.instanceColor.needsUpdate = true;
  group.add(petals);

  // ---- Footstep golden sparkle trail: pooled Points ring buffer (1 draw call, no per-frame allocations) ----
  const sparkN = isMobile ? 40 : 72;
  const sparkPos = new Float32Array(sparkN * 3), sparkAlpha = new Float32Array(sparkN), sparkSize = new Float32Array(sparkN);
  const sparkAge = new Float32Array(sparkN), sparkLife = new Float32Array(sparkN), sparkVel = new Float32Array(sparkN * 3);
  const sparkGeo = new THREE.BufferGeometry();
  const sPos = new THREE.BufferAttribute(sparkPos, 3); sPos.setUsage(THREE.DynamicDrawUsage); sparkGeo.setAttribute('position', sPos);
  const sAlpha = new THREE.BufferAttribute(sparkAlpha, 1); sAlpha.setUsage(THREE.DynamicDrawUsage); sparkGeo.setAttribute('aAlpha', sAlpha);
  const sSize = new THREE.BufferAttribute(sparkSize, 1); sSize.setUsage(THREE.DynamicDrawUsage); sparkGeo.setAttribute('aSize', sSize);
  const sparkMap = sparkTexture();
  const sparkMat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: sparkMap }, uPr: { value: Math.min((typeof devicePixelRatio === 'number' ? devicePixelRatio : 1), 2) } },
    vertexShader: 'attribute float aAlpha; attribute float aSize; varying float vA; uniform float uPr; void main(){ vA=aAlpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(aSize*uPr/max(0.4,-mv.z),46.0); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D uMap; varying float vA; void main(){ vec4 t=texture2D(uMap,gl_PointCoord); float a=t.a*vA; if(a<0.004) discard; gl_FragColor=vec4(2.05,1.34,0.48,a); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const spark = new THREE.Points(sparkGeo, sparkMat);
  spark.frustumCulled = false; spark.raycast = () => {}; spark.renderOrder = 4; spark.name = 'sparkle-trail';
  group.add(spark);
  let sparkCursor = 0;
  // Emit one sparkle right behind the visitor's shoes (dx,dz = normalised walking direction).
  function emitSparkle(x, z, dx, dz) {
    const i = sparkCursor; sparkCursor = (sparkCursor + 1) % sparkN;
    const px = -dz, pz = dx, lateral = (Math.random() - .5) * .34, back = .24 + Math.random() * .14;
    sparkPos[i * 3] = x - dx * back + px * lateral;
    sparkPos[i * 3 + 1] = .022 + Math.random() * .05;
    sparkPos[i * 3 + 2] = z - dz * back + pz * lateral;
    sparkVel[i * 3] = -dx * .16 + (Math.random() - .5) * .16;
    sparkVel[i * 3 + 1] = .13 + Math.random() * .22;
    sparkVel[i * 3 + 2] = -dz * .16 + (Math.random() - .5) * .16;
    sparkAge[i] = 0; sparkLife[i] = .95 + Math.random() * .28;
    sparkSize[i] = 46 + Math.random() * 42;
  }
  function updateSparkles(dt) {
    for (let i = 0; i < sparkN; i++) {
      if (sparkLife[i] <= 0) continue;
      sparkAge[i] += dt;
      const u = sparkAge[i] / sparkLife[i];
      if (u >= 1) { sparkLife[i] = 0; sparkAlpha[i] = 0; sparkSize[i] = 0; continue; }
      sparkPos[i * 3] += sparkVel[i * 3] * dt; sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt; sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
      sparkVel[i * 3 + 1] *= (1 - 1.1 * dt); sparkVel[i * 3] *= (1 - .7 * dt); sparkVel[i * 3 + 2] *= (1 - .7 * dt);
      const fadeIn = Math.min(1, u * 8), fadeOut = 1 - u;
      sparkAlpha[i] = fadeIn * fadeOut * fadeOut * .95;
    }
    sPos.needsUpdate = true; sAlpha.needsUpdate = true; sSize.needsUpdate = true;
  }

  const dummy = new THREE.Object3D();
  const writePetal = i => { const p = P[i]; dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.rx, p.ry, p.rz); dummy.scale.setScalar(p.scale); dummy.updateMatrix(); petals.setMatrixAt(i, dummy.matrix); };
  for (let i = 0; i < petalN; i++) writePetal(i);
  petals.instanceMatrix.needsUpdate = true;

  function update(dt, t, playerZ = 0) {
    updateSparkles(dt);
    if (reducedMotion) return; // petals and motes stay still as a quiet, frozen composition
    // dust: slow upward drift with gentle sinusoidal sway; wraps back near the floor
    const arr = dAttr.array;
    for (let i = 0; i < dustN; i++) {
      const bx = dBase[i * 3], by = dBase[i * 3 + 1], bz = dBase[i * 3 + 2], ph = dPhase[i];
      arr[i * 3] = bx + Math.sin(t * .32 + ph) * .32;
      arr[i * 3 + 1] = .3 + ((by - .3 + t * dRise[i]) % 5.2);
      arr[i * 3 + 2] = bz + Math.cos(t * .26 + ph * 1.3) * .28;
    }
    dAttr.needsUpdate = true;

    // petals: drift down from the skylight while tumbling and swaying
    for (let i = 0; i < petalN; i++) {
      const p = P[i];
      p.y -= p.fall * dt;
      p.x += Math.sin(t * p.swayF + p.phase) * p.swayA * dt * .45;
      p.z += Math.cos(t * p.swayF * .8 + p.phase * 1.4) * p.swayA * dt * .3;
      p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
      if (p.x > 5.35) p.x = -5.35; else if (p.x < -5.35) p.x = 5.35;
      if (p.z < zMin + .5) p.z += span - 1; else if (p.z > zMax - .5) p.z -= span - 1;
      if (p.y < .05) { // respawn high under the glass vault, near the visitor
        p.y = 5.0 + r() * .95; p.x = (r() - .5) * 10.4;
        p.z = THREE.MathUtils.clamp(playerZ + (r() - .5) * 22, zMin + 1, zMax - 1);
        p.rx = r() * 6.28; p.ry = r() * 6.28; p.rz = r() * 6.28;
      } else if (Math.abs(p.z - playerZ) > 28) { // keep density around the visitor as they walk to another room
        p.y = .8 + r() * 4.2; p.x = (r() - .5) * 10.4;
        p.z = THREE.MathUtils.clamp(playerZ + (r() - .5) * 22, zMin + 1, zMax - 1);
      }
      writePetal(i);
    }
    petals.instanceMatrix.needsUpdate = true;
  }

  function dispose() {
    scene.remove(group);
    dGeo.dispose(); dMat.map?.dispose(); dMat.dispose();
    petals.geometry.dispose(); petalMat.dispose(); petals.dispose();
    sparkGeo.dispose(); sparkMat.dispose(); sparkMap.dispose();
  }

  return { group, dust, petals, spark, emitSparkle, update, dispose };
}
