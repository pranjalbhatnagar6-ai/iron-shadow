// src/entities/enemy.ts
import * as THREE from 'three';
import { SHAMAN_POS, SHAMAN_COL, SHAMAN_IDX } from './shamanMesh';
import { WOLF_POS, WOLF_COL, WOLF_IDX } from './werewolfMesh';

// The shaman is one static, non-indexed mesh: positions are shared (indexed) in
// shamanMesh.ts, so we expand them per-face-vertex here ONCE, with baked per-face
// vertex colors. The resulting geometry + materials are cached and shared across
// every pooled enemy instance — no per-frame allocation.
let shamanGeo: THREE.BufferGeometry | null = null;
function shamanGeometry(): THREE.BufferGeometry {
  if (shamanGeo) return shamanGeo;
  const vc = SHAMAN_IDX.length; // face-vertex count
  const pos = new Float32Array(vc * 3);
  for (let i = 0; i < vc; i++) {
    const vi = SHAMAN_IDX[i] * 3;
    pos[i * 3] = SHAMAN_POS[vi];
    pos[i * 3 + 1] = SHAMAN_POS[vi + 1];
    pos[i * 3 + 2] = SHAMAN_POS[vi + 2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(SHAMAN_COL, 3));
  // Per-face vertices (no sharing) → flat normals, matching the original soft-poly look.
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  shamanGeo = geo;
  return geo;
}

const matByColor = new Map<number, THREE.MeshLambertMaterial>();
function enemyMaterial(color: number): THREE.MeshLambertMaterial {
  let m = matByColor.get(color);
  if (!m) {
    // Lambert multiplies material.color by the baked vertex color, so this tints
    // the whole shaman toward the enemy color while keeping its facet detail.
    // DoubleSide: the source shaman data has ~half its faces wound "inward".
    // With the default FrontSide those faces get culled and the model shows
    // holes/reversed lighting. (Proper fix is to normalize winding in the data.)
    m = new THREE.MeshLambertMaterial({ vertexColors: true, color, side: THREE.DoubleSide });
    matByColor.set(color, m);
  }
  return m;
}

/** Forest shaman enemy — 1 or 2 hp. Returns a group to add to scene. */
export function makeEnemy(color: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(shamanGeometry(), enemyMaterial(color));
  mesh.rotation.y = Math.PI; // shaman's front (+z) faces the player
  g.add(mesh);
  g.scale.setScalar(scale);
  return g;
}

// ---- Werewolf final boss (one-off, not pooled) --------------------------------
// Same static-mesh pattern as the shaman: expand the per-face-vertex data once,
// cache geometry + material. Baked werewolf colors (brown fur, silver mane,
// yellow eyes) are read through a neutral white tint so they stay natural.
let wolfGeo: THREE.BufferGeometry | null = null;
function wolfGeometry(): THREE.BufferGeometry {
  if (wolfGeo) return wolfGeo;
  const vc = WOLF_IDX.length;
  const pos = new Float32Array(vc * 3);
  for (let i = 0; i < vc; i++) {
    const vi = WOLF_IDX[i] * 3;
    pos[i * 3] = WOLF_POS[vi];
    pos[i * 3 + 1] = WOLF_POS[vi + 1];
    pos[i * 3 + 2] = WOLF_POS[vi + 2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(WOLF_COL, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  wolfGeo = geo;
  return geo;
}

const bossMat = new THREE.MeshLambertMaterial({
  vertexColors: true,
  color: 0xffffff,
  side: THREE.DoubleSide,
});

/** Werewolf boss — the final foe guarding the gate. Front (+z local) faces
 *  the player, so no rotation flip (unlike the shaman). */
export function makeBoss(scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(wolfGeometry(), bossMat));
  g.scale.setScalar(scale);
  return g;
}

export const ENEMY_COLORS = [0x2f6bff, 0xd93a3a, 0xf2b21a, 0x22b8a0];
