// Footstep golden sparkle trail: tiny sparkles that appear briefly behind the visitor's shoes while walking.
// Purely decorative: one pooled Points draw call, no collision, no raycast targets.
// (Ambient floating petals and drifting dust motes were removed so the air stays clean when standing still.)
import * as THREE from 'three';

// Tiny four-point golden sparkle sprite for the footstep trail.
function sparkTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,244,196,1)'); gr.addColorStop(.28, 'rgba(255,214,128,.95)'); gr.addColorStop(.6, 'rgba(255,188,86,.34)'); gr.addColorStop(1, 'rgba(255,176,72,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  g.fillStyle = 'rgba(255,226,150,.85)'; g.fillRect(15, 3, 2, 26); g.fillRect(3, 15, 26, 2);
  return new THREE.CanvasTexture(c);
}

export function createAmbient({ scene, isMobile = false } = {}) {
  const group = new THREE.Group(); group.name = 'gallery-ambient'; scene.add(group);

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
  function emitSparkle(x, z, dx, dz, floorY = 0) {
    const i = sparkCursor; sparkCursor = (sparkCursor + 1) % sparkN;
    const px = -dz, pz = dx, lateral = (Math.random() - .5) * .34, back = .24 + Math.random() * .14;
    sparkPos[i * 3] = x - dx * back + px * lateral;
    sparkPos[i * 3 + 1] = floorY + .022 + Math.random() * .05;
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

  function update(dt) {
    updateSparkles(dt);
  }

  function dispose() {
    scene.remove(group);
    sparkGeo.dispose(); sparkMat.dispose(); sparkMap.dispose();
  }

  return { group, spark, emitSparkle, update, dispose };
}
