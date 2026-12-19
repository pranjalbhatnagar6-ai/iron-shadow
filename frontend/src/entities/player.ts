import * as THREE from 'three';

// src/entities/player.ts
// Articulated hero model (blue suit, red cape, cyan visor glow) ported from refrence/iron-shadow-simple.html

export interface PlayerModel {
  root: THREE.Group;
  head: THREE.Group;
  armL: { sh: THREE.Group; el: THREE.Group };
  armR: { sh: THREE.Group; el: THREE.Group };
  legL: { hip: THREE.Group; kn: THREE.Group };
  legR: { hip: THREE.Group; kn: THREE.Group };
  capeMesh: THREE.Mesh;
  capeGeo: THREE.PlaneGeometry;
  capeBase: Float32Array;
  capeVel: number; // wave energy accumulator (0..~1)
}

function stdMat(c: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.55, metalness: 0.2 }, o));
}

export function createPlayer(scene: THREE.Scene): PlayerModel {
  const P = new THREE.Group();
  const hr = new THREE.Group(); // body rig, faces -z via rotation
  hr.rotation.y = Math.PI;
  P.add(hr);

  const suit = stdMat(0x15233f);
  const dark = stdMat(0x0a0f1d, { roughness: 0.6 });
  const skin = stdMat(0xd9a688, { roughness: 0.7, metalness: 0 });
  const trim = stdMat(0xc7cfdf, { roughness: 0.35, metalness: 0.8 });
  const glow = stdMat(0x5ad1ff, { emissive: 0x5ad1ff, emissiveIntensity: 2 });
  const capeM = stdMat(0x8a1426, { roughness: 0.85, metalness: 0, side: THREE.DoubleSide });

  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Group = hr) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };

  // torso
  const chest = add(new THREE.CylinderGeometry(0.5, 0.32, 0.95, 20), suit, 0, 2, 0);
  chest.scale.z = 0.62;
  add(new THREE.SphereGeometry(0.33, 20, 14), suit, 0, 1.45, 0).scale.set(1, 0.8, 0.75);
  add(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 20), trim, 0, 1.55, 0).scale.z = 0.75;
  add(new THREE.BoxGeometry(0.12, 0.12, 0.05), glow, 0, 1.55, 0.26);
  add(new THREE.CircleGeometry(0.13, 24), glow, 0, 2.1, 0.275);
  add(new THREE.CylinderGeometry(0.1, 0.12, 0.15, 12), skin, 0, 2.5, 0);

  // head
  const head = new THREE.Group();
  head.position.set(0, 2.75, 0);
  hr.add(head);
  add(new THREE.SphereGeometry(0.25, 28, 20), skin, 0, 0, 0, head).scale.set(0.92, 1.08, 1);
  add(new THREE.SphereGeometry(0.262, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.56), dark, 0, 0, 0, head).scale.set(0.92, 1.08, 1.02);
  for (const s of [-1, 1]) {
    const eye = add(new THREE.SphereGeometry(0.05, 12, 8), glow, s * 0.09, 0.04, 0.22, head);
    eye.scale.set(1.5, 0.7, 0.4);
    eye.rotation.z = -s * 0.25;
    const k = add(new THREE.BoxGeometry(0.03, 0.03, 0.28), dark, s * 0.2, 0.08, -0.3, head);
    k.rotation.set(0.25, s * 0.25, 0);
  }
  add(new THREE.BoxGeometry(0.1, 0.02, 0.02), dark, 0, -0.1, 0.24, head);

  // arms
  const mkArm = (side: number) => {
    const sh = new THREE.Group();
    sh.position.set(side * 0.62, 2.35, 0);
    hr.add(sh);
    add(new THREE.SphereGeometry(0.19, 16, 12), suit, 0, 0, 0, sh);
    add(new THREE.CapsuleGeometry(0.13, 0.35, 6, 12), suit, 0, -0.3, 0, sh);
    const el = new THREE.Group();
    el.position.y = -0.56;
    sh.add(el);
    add(new THREE.CapsuleGeometry(0.115, 0.32, 6, 12), suit, 0, -0.26, 0, el);
    add(new THREE.CylinderGeometry(0.125, 0.125, 0.07, 14), trim, 0, -0.42, 0, el);
    add(new THREE.SphereGeometry(0.12, 14, 10), dark, 0, -0.55, 0, el);
    return { sh, el };
  };
  const armL = mkArm(-1);
  const armR = mkArm(1);

  // legs
  const mkLeg = (side: number) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.19, 1.38, 0);
    hr.add(hip);
    add(new THREE.CapsuleGeometry(0.16, 0.3, 6, 12), suit, 0, -0.27, 0, hip);
    const kn = new THREE.Group();
    kn.position.y = -0.6;
    hip.add(kn);
    add(new THREE.CapsuleGeometry(0.13, 0.4, 6, 12), suit, 0, -0.3, 0, kn);
    add(new THREE.CylinderGeometry(0.15, 0.13, 0.3, 14), dark, 0, -0.5, 0, kn);
    add(new THREE.BoxGeometry(0.22, 0.14, 0.4), dark, 0, -0.7, 0.07, kn);
    add(new THREE.CylinderGeometry(0.155, 0.155, 0.05, 14), trim, 0, -0.35, 0, kn);
    return { hip, kn };
  };
  const legL = mkLeg(-1);
  const legR = mkLeg(1);

  // cape
  const capeGeo = new THREE.PlaneGeometry(1, 1.7, 8, 14);
  capeGeo.translate(0, -0.85, 0);
  const capeBase = capeGeo.attributes.position.array.slice() as unknown as Float32Array;
  const capeMesh = new THREE.Mesh(capeGeo, capeM);
  capeMesh.position.set(0, 2.45, -0.22);
  hr.add(capeMesh);
  add(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 16), trim, 0, 2.47, -0.05);

  // cyan rim light for the hero
  const rim = new THREE.DirectionalLight(0x5ad1ff, 1.2);
  rim.position.set(-5, 4, 6);
  scene.add(rim);

  scene.add(P);

  return {
    root: P,
    head,
    armL,
    armR,
    legL,
    legR,
    capeMesh,
    capeGeo,
    capeBase,
    capeVel: 0,
  };
}
