import * as THREE from 'three';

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
  heart: THREE.Mesh;
  heartLight: THREE.PointLight;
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

  // castle
  const castle = new THREE.Group();
  const stoneMat = mat(0x232c30);
  const coneMat = mat(0x1a1428);
  const towerWin = mat(0x39ff7a, 0x20c050);

  const tower = (x: number, z: number, w: number, h: number) => {
    bx(castle, w, h, w, x, h / 2, z, stoneMat);
    const c = new THREE.Mesh(new THREE.ConeGeometry(w * 0.8, h * 0.35, 4), coneMat);
    c.position.set(x, h + h * 0.175, z);
    c.rotation.y = Math.PI / 4;
    castle.add(c);
    for (let y = 3; y < h - 2; y += 4) bx(castle, 0.5, 1.2, 0.1, x, y, z + w / 2 + 0.05, towerWin);
  };

  tower(-9, 0, 5, 14);
  tower(9, 0, 5, 14);
  tower(0, -12, 9, 32);
  bx(castle, 3, 7, 2.5, -5, 3.5, 0, stoneMat);
  bx(castle, 3, 7, 2.5, 5, 3.5, 0, stoneMat);
  bx(castle, 9, 2, 2.5, 0, 8, 0, stoneMat);
  tower(-20, -6, 6, 20);
  tower(20, -6, 6, 20);
  tower(-8, -24, 5, 26);
  tower(8, -24, 5, 26);
  for (let x = -16; x <= 16; x += 4) bx(castle, 2, 1.6, 2.6, x, 8.8, 0, stoneMat);
  // central spire light column
  bx(castle, 0.8, 140, 0.8, 0, 100, -12, new THREE.MeshBasicMaterial({ color: 0x7dff9a, fog: false }));
  const cl = new THREE.PointLight(0x39ff7a, 3, 120);
  cl.position.set(0, 16, 14);
  castle.add(cl);
  castle.position.z = -(GOAL + 60);
  scene.add(castle);

  // cosmic heart
  const heart = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.1, 0),
    mat(0xc84bff, 0xa030ff)
  );
  const heartLight = new THREE.PointLight(0xb040ff, 2, 40);
  heart.position.set(0, 2.8, -(GOAL + 25));
  heart.add(heartLight);
  scene.add(heart);
  bx(scene, 1.6, 1.6, 1.6, 0, 0.8, -(GOAL + 25), stoneMat);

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

  return { castle, heart, heartLight, earth, shards };
}

export { mat, bx };
