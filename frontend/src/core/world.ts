import * as THREE from 'three';
import { buildDarkTower } from './darkTower';
import { makeBurningHeart } from '../entities/burningHeart';

const matCache: Record<string, THREE.MeshLambertMaterial> = {};
export const GOAL = 3600;
export const RL = GOAL + 160;

function mat(color: number, emissive = 0): THREE.MeshLambertMaterial {
  const key = `${color}_${emissive}`;
  return matCache[key] ||= new THREE.MeshLambertMaterial({ color, emissive });
}

function bx(parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
  o.scale.set(w, h, d);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

export interface World {
  castle: THREE.Group;
  heart: THREE.Group;
  heartLight: THREE.PointLight;
  heartTick: (dt: number, time: number) => void;
  earth: THREE.Mesh;
  shards: THREE.Mesh[];
}

export function buildWorld(scene: THREE.Scene): World {
  // ground
  bx(scene, 10, 0.4, RL, 0, -0.2, 30 - RL / 2, mat(0x232d2c));
  bx(scene, 500, 0.2, RL + 300, 0, -3.2, 30 - RL / 2, mat(0x120c1e));
  // bridge water strip
  bx(scene, 500, 0.2, GOAL * 0.35, 0, -3, -GOAL * 0.525, mat(0x15304a, 0x081a2a));
  // lane lines
  [-1.7, 1.7].forEach(x => bx(scene, 0.14, 0.02, RL, x, 0.01, 30 - RL / 2, mat(0x514a6e, 0x1a1830)));
  // side walls
  [-5.2, 5.2].forEach(x => bx(scene, 0.5, 1.1, RL, x, 0.55, 30 - RL / 2, mat(0x2e3a38)));
  // glowing edge strips
  const glowMat = mat(0x39ff7a, 0x20c050);
  [-4.9, 4.9].forEach(x => bx(scene, 0.12, 0.05, RL, x, 0.05, 30 - RL / 2, glowMat));

  // side towers — skip the bridge stretch (0.35..0.7)
  const solids = [mat(0x1f2a2e), mat(0x243236), mat(0x1a2226)];
  const roofMat = mat(0x10181a);
  for (let z = 0; z < GOAL; z += 32) {
    for (const s of [-1, 1]) {
      const p = z / GOAL;
      const zz = -z - Math.random() * 8;
      if (p > 0.35 && p < 0.7) {
        // bridge pylons with glowing lamps
        bx(scene, 0.3, 4, 0.3, s * 5.2, 2, zz, solids[0]);
        bx(scene, 0.7, 0.7, 0.7, s * 5.2, 4.2, zz, glowMat);
        bx(scene, 2.2, 6, 2.2, s * 5.2, -3, zz, solids[1]);
        continue;
      }
      const h = 6 + Math.random() * 10;
      const w = 2 + Math.random() * 1.5;
      const g = new THREE.Group();
      bx(g, w, h, w, 0, h / 2 - 1, 0, solids[(Math.random() * 3) | 0]);
      const c = new THREE.Mesh(new THREE.ConeGeometry(w * 0.85, h * 0.5, 4), roofMat);
      c.position.y = h - 1 + h * 0.25;
      c.rotation.y = Math.PI / 4;
      g.add(c);
      bx(g, 0.35, 1.1, 0.1, 0, h * 0.35, w / 2 + 0.05, glowMat);
      bx(g, 0.35, 1.1, 0.1, 0, h * 0.7, w / 2 + 0.05, glowMat);
      g.position.set(s * (9 + Math.random() * 4), 0, zz);
      scene.add(g);
    }
  }

  // Dark Tower end structure (ported from refrence/dark-tower-3d.html)
  const castle = buildDarkTower(-(GOAL + 60)).group;
  scene.add(castle);

  // burning anatomical heart (ported from the supplied reference)
  const burningHeart = makeBurningHeart();
  const heart = burningHeart.group;
  const heartLight = burningHeart.light;
  heart.position.set(0, 2.8, -(GOAL + 25));
  scene.add(heart);
  bx(scene, 1.6, 1.6, 1.6, 0, 0.8, -(GOAL + 25), mat(0x232c30));

  // earth + explosion shards (hidden until finale)
  const earth = new THREE.Mesh(
    new THREE.IcosahedronGeometry(16, 2),
    new THREE.MeshLambertMaterial({ color: 0x2a78c8, emissive: 0x0a2a55, fog: false })
  );
  earth.position.set(0, 50, -(GOAL + 260));
  earth.visible = false;
  scene.add(earth);

  const shards: THREE.Mesh[] = [0x4aa8ff, 0xffa040, 0x3dd68c].flatMap(c =>
    Array.from({ length: 24 }, () => {
      const m = new THREE.Mesh(
        new THREE.TetrahedronGeometry(1.4),
        new THREE.MeshBasicMaterial({ color: c, fog: false })
      );
      m.visible = false;
      m.scale.setScalar(1);
      (m.userData as { v?: THREE.Vector3 }).v = new THREE.Vector3();
      scene.add(m);
      return m;
    })
  );

  return { castle, heart, heartLight, heartTick: burningHeart.tick, earth, shards };
}

export { mat, bx };
