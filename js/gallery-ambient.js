// Ambient layer for the gallery.
// Removed on request (2026-12-25): the footstep golden sparkle trail (발바닥 반짝임) — and earlier the floating
// petals / dust motes — so the air and the path behind the visitor's shoes stay completely clean.
// Kept as a tiny no-op module so main.js can keep calling createAmbient().update()/dispose().
import * as THREE from 'three';

export function createAmbient({ scene } = {}) {
  const group = new THREE.Group();
  group.name = 'gallery-ambient';
  scene.add(group);

  function update() {}
  function dispose() { scene.remove(group); }

  return { group, update, dispose };
}
