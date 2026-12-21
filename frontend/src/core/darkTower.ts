// src/core/darkTower.ts
// "Dark Tower" end-of-game structure, ported from refrence/dark-tower-3d.html.
// Faithful to the reference's layout: four crenellated walls, four corner
// towers, a gatehouse with a glowing arch door, the 4-tier main tower with
// turrets, the crown + spire cluster, and the green beam/orb/swirl beacon.
// Differences from the reference viewer (deliberate):
//   - flat Lambert materials instead of canvas-textured Standard materials
//     (matches the rest of the world, no texture assets);
//   - the long bridge is dropped — the game track itself is the approach
//     path (the reference bridge would intersect the heart pedestal);
//   - cloth flags/banners are static planes, rain/embers/lightning/moon are
//     left to the game's own scene (renderer.ts) — nothing is updated
//     per frame here, all geometry is built ONCE and cached.
import * as THREE from 'three';

export interface DarkTower {
  group: THREE.Group;
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const cylCache = new Map<string, THREE.CylinderGeometry>();
const coneCache = new Map<string, THREE.ConeGeometry>();
const archCache = new Map<string, THREE.ShapeGeometry>();

function cyl(rt: number, rb: number, h: number, seg: number, open = false): THREE.CylinderGeometry {
  const k = `${rt}_${rb}_${h}_${seg}_${open}`;
  let g = cylCache.get(k);
  if (!g) {
    g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
    cylCache.set(k, g);
  }
  return g;
}

function cone(r: number, h: number, seg: number): THREE.ConeGeometry {
  const k = `${r}_${h}_${seg}`;
  let g = coneCache.get(k);
  if (!g) {
    g = new THREE.ConeGeometry(r, h, seg);
    coneCache.set(k, g);
  }
  return g;
}

// Arched window shape (same profile as the reference: straight sides + curved top).
function archGeo(w: number, h: number): THREE.ShapeGeometry {
  const k = `${w}_${h}`;
  let g = archCache.get(k);
  if (!g) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(-w / 2, h * 0.62);
    s.quadraticCurveTo(-w / 2, h * 0.88, 0, h);
    s.quadraticCurveTo(w / 2, h * 0.88, w / 2, h * 0.62);
    s.lineTo(w / 2, 0);
    s.closePath();
    g = new THREE.ShapeGeometry(s);
    archCache.set(k, g);
  }
  return g;
}

// --- shared materials (created once) ---
const stoneMat = new THREE.MeshLambertMaterial({ color: 0x46504c, flatShading: true });
const stoneDark = new THREE.MeshLambertMaterial({ color: 0x353f3c, flatShading: true });
const crenMat = new THREE.MeshLambertMaterial({ color: 0x59615d, flatShading: true });
const roofMat = new THREE.MeshLambertMaterial({ color: 0x13201c, flatShading: true });
// Unlit glow, fog:false so windows read through the end-zone fog.
const glowMat = new THREE.MeshBasicMaterial({ color: 0x39ff7a, side: THREE.DoubleSide, fog: false });
const darkMat = new THREE.MeshBasicMaterial({ color: 0x021008, side: THREE.DoubleSide, fog: false });
const frameMat = new THREE.MeshLambertMaterial({ color: 0x0a0e0d, side: THREE.DoubleSide });
const bannerMat = new THREE.MeshLambertMaterial({
  color: 0x0d4030,
  emissive: 0x062418,
  side: THREE.DoubleSide,
});
const beamMat = new THREE.MeshBasicMaterial({
  color: 0x39ff7a,
  transparent: true,
  opacity: 0.14,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
  fog: false,
});
const dotTex = (() => {
  // Tiny radial-fade sprite texture for the orb + swirl (generated, no asset).
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

function bx(parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material): THREE.Mesh {
  const o = new THREE.Mesh(unitBox, m);
  o.scale.set(w, h, d);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

function addWindow(parent: THREE.Object3D, x: number, y: number, z: number, ang: number, w: number, h: number): void {
  const g = new THREE.Group();
  const fr = new THREE.Mesh(archGeo(w * 1.4, h * 1.1), frameMat);
  fr.position.set(0, -h * 0.05, -0.03);
  g.add(fr);
  g.add(new THREE.Mesh(archGeo(w, h), glowMat));
  const mv = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.09, h * 0.92), darkMat);
  mv.position.set(0, h * 0.46, 0.01);
  g.add(mv);
  const mh = new THREE.Mesh(new THREE.PlaneGeometry(w, h * 0.05), darkMat);
  mh.position.set(0, h * 0.55, 0.01);
  g.add(mh);
  g.position.set(x, y, z);
  g.rotation.y = ang;
  parent.add(g);
}

function ringWindows(
  parent: THREE.Object3D,
  rB: number,
  rT: number,
  y0: number,
  h: number,
  wy: number,
  wh: number,
  w = 1.1,
  filter: (k: number) => boolean = () => true,
  n = 8
): void {
  for (let k = 0; k < n; k++) {
    if (!filter(k)) continue;
    const a = (Math.PI / n + (k * 2 * Math.PI) / n);
    const r = (rB + (rT - rB) * (wy / h)) * Math.cos(Math.PI / n) + 0.06;
    addWindow(parent, Math.sin(a) * r, y0 + wy, Math.cos(a) * r, a, w, wh);
  }
}

/** Build the Dark Tower at (0, 0, z). Rotated so its gate faces +z (the
 *  approaching player). All geometry is shared/cached; call once per run. */
export function buildDarkTower(z: number): DarkTower {
  const castle = new THREE.Group();

  /* walls */
  const wall = (x: number, wz: number, len: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, wz);
    g.rotation.y = rotY;
    bx(g, len, 6, 1.6, 0, 3, 0, stoneMat);
    for (let i = 0; i < Math.floor(len / 2); i++) bx(g, 1.1, 1.2, 1.7, -len / 2 + 1 + i * 2, 6.6, 0, crenMat);
    for (const s of [1, -1]) {
      for (let i = 0; i < 4; i++) addWindow(g, -8 + i * 5.3, 1.8, s * 0.84, s > 0 ? 0 : Math.PI, 0.45, 1.8);
    }
    castle.add(g);
  };
  wall(0, 11, 22, 0);
  wall(0, -11, 22, 0);
  wall(11, 0, 22, Math.PI / 2);
  wall(-11, 0, 22, Math.PI / 2);

  /* corner towers */
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    const g = new THREE.Group();
    g.position.set(sx * 11, 0, sz * 11);
    castle.add(g);
    const body = new THREE.Mesh(cyl(2.5, 2.6, 12, 8), stoneDark);
    body.position.y = 6;
    g.add(body);
    const led = new THREE.Mesh(cyl(3.3, 3.0, 0.9, 8), crenMat);
    led.position.y = 12;
    g.add(led);
    const roof = new THREE.Mesh(cone(3.4, 6.5, 8), roofMat);
    roof.position.y = 12.5 + 3.25;
    g.add(roof);
    ringWindows(g, 2.6, 2.5, 0, 12, 7.2, 3.2, 0.8, (k) => k % 2 === 0);
    const pole = new THREE.Mesh(cyl(0.06, 0.06, 4, 6), frameMat);
    pole.position.y = 19.2 + 2;
    g.add(pole);
    // static flag (reference animates cloth; a static plane keeps the hot path clean)
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.6), bannerMat);
    fl.position.set(1.5, 22, 0);
    fl.rotation.y = Math.atan2(-sz, sx);
    g.add(fl);
  }

  /* gatehouse (+x, which faces the player after the group rotation) */
  {
    const g = new THREE.Group();
    g.position.set(11, 0, 0);
    castle.add(g);
    bx(g, 5, 9.5, 8, 0, 4.75, 0, stoneDark);
    for (let i = 0; i < 4; i++) {
      bx(g, 1.1, 1.2, 1.1, 2.1, 10.1, -3 + i * 2, crenMat);
      bx(g, 1.1, 1.2, 1.1, -2.1, 10.1, -3 + i * 2, crenMat);
    }
    for (const zz of [-4.3, 4.3]) {
      const t = new THREE.Mesh(cyl(1.1, 1.3, 12.5, 8), stoneDark);
      t.position.set(1.2, 6.25, zz);
      g.add(t);
      const r = new THREE.Mesh(cone(1.8, 4.5, 8), roofMat);
      r.position.set(1.2, 12.5 + 2.25, zz);
      g.add(r);
    }
    const door = new THREE.Mesh(archGeo(3.2, 5), glowMat);
    door.position.set(2.64, 0, 0);
    door.rotation.y = Math.PI / 2;
    g.add(door);
    const df = new THREE.Mesh(archGeo(4.2, 5.6), frameMat);
    df.position.set(2.56, 0, 0);
    df.rotation.y = Math.PI / 2;
    g.add(df);
    for (const zz of [-2, 2]) addWindow(g, 2.56, 6.2, zz, Math.PI / 2, 0.9, 2.6);
  }

  /* main tower — four tapering tiers */
  const tiers: Array<[number, number, number]> = [
    [7.4, 11, 0],
    [6.2, 10, 11],
    [5.2, 10, 21],
    [4.4, 9, 31],
  ];
  tiers.forEach(([r, h, y0], i) => {
    const rt = r * 0.93;
    const m = new THREE.Mesh(cyl(rt, r, h, 8), stoneDark);
    m.position.y = y0 + h / 2;
    castle.add(m);
    const lr = rt + 0.7;
    const led = new THREE.Mesh(cyl(lr, lr - 0.3, 0.9, 8), crenMat);
    led.position.y = y0 + h;
    castle.add(led);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const c = new THREE.Mesh(cone(0.4, 2.6, 6), roofMat);
      c.position.set(Math.sin(a) * lr, y0 + h + 1.75, Math.cos(a) * lr);
      castle.add(c);
    }
    if (i === 0) {
      ringWindows(castle, r, rt, y0, h, 7.6, 3.0, 1.2);
    } else {
      ringWindows(castle, r, rt, y0, h, 3.0, h - 5.5, 1.1, (k) => k % 2 === 0);
      if (i < 3) {
        for (let k = 1; k < 8; k += 2) {
          const a = Math.PI / 8 + (k * Math.PI) / 4;
          const yt = y0 + h - 0.8;
          const rr = (r + (rt - r) * ((h - 0.8) / h)) * Math.cos(Math.PI / 8) + 0.15;
          const b = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 5), bannerMat);
          b.position.set(Math.sin(a) * rr, yt - 2.5, Math.cos(a) * rr);
          b.rotation.y = a;
          castle.add(b);
        }
      }
    }
  });

  /* turrets on the tower base */
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const g = new THREE.Group();
    g.position.set(Math.sin(a) * 7.3, 0, Math.cos(a) * 7.3);
    castle.add(g);
    const c = new THREE.Mesh(cyl(1.3, 1.5, 14, 8), stoneDark);
    c.position.y = 10;
    g.add(c);
    const r = new THREE.Mesh(cone(1.9, 5.5, 8), roofMat);
    r.position.y = 17 + 2.75;
    g.add(r);
    ringWindows(g, 1.5, 1.3, 3, 14, 8, 3, 0.7, (kk) => kk % 2 === 0);
  }

  /* crown + spires */
  {
    const c = new THREE.Mesh(cyl(4.3, 4.2, 2, 8), stoneDark);
    c.position.y = 41;
    castle.add(c);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      bx(castle, 1.2, 1.3, 1.2, Math.sin(a) * 4.3, 42.5, Math.cos(a) * 4.3, crenMat);
    }
    const spire = new THREE.Mesh(cone(2.4, 13, 8), roofMat);
    spire.position.y = 41 + 6.5;
    castle.add(spire);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const hh = k % 2 ? 7 : 10;
      const s = new THREE.Mesh(cone(0.5, hh, 6), roofMat);
      s.position.set(Math.sin(a) * 4.2, 42 + hh / 2, Math.cos(a) * 4.2);
      castle.add(s);
    }
    ringWindows(castle, 4.3, 4.2, 40, 2, 1, 1.2, 0.5, (k) => k % 2 === 0);
  }

  /* beacon: light column + orb + spiral of light motes (all unlit, fog:false) */
  const beam = new THREE.Mesh(
    cyl(4, 0.5, 46, 20, true),
    beamMat
  );
  beam.position.y = 77;
  castle.add(beam);

  const orb = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: dotTex, color: 0x55ff99, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })
  );
  orb.position.set(0, 56, 0);
  orb.scale.set(16, 16, 1);
  castle.add(orb);

  const spN = 180;
  const spPos = new Float32Array(spN * 3);
  for (let i = 0; i < spN; i++) {
    const t = i / spN;
    const a = t * 16;
    const r = 1 + t * 8;
    spPos[i * 3] = Math.cos(a) * r;
    spPos[i * 3 + 1] = 54 + t * 46;
    spPos[i * 3 + 2] = Math.sin(a) * r;
  }
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  const swirl = new THREE.Points(
    spGeo,
    new THREE.PointsMaterial({ map: dotTex, color: 0x66ffaa, size: 2.2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  );
  castle.add(swirl);

  /* lights — tuned to the game's lighting scale (hemi 1.05 / sun 0.8,
   * physical decay 2), not the reference viewer's absolute candela */
  const topLight = new THREE.PointLight(0x39ff7a, 200, 110, 2);
  topLight.position.set(0, 50, 0);
  castle.add(topLight);
  const gateLight = new THREE.PointLight(0x39ff7a, 100, 45, 2);
  gateLight.position.set(13, 6, 0);
  castle.add(gateLight);

  /* placement: gate faces the player. Rotating by -90° maps local +x (the
   * gatehouse side) to world +z, so the glowing door faces the approach. */
  castle.rotation.y = -Math.PI / 2;
  castle.position.set(0, 0, z);

  return { group: castle };
}
