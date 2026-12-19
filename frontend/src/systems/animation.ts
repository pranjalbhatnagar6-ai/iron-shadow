// src/systems/animation.ts
import type { PlayerModel } from '../entities/player';
import type { GameState } from '../core/types';
import type * as THREE from 'three';

/** Drive all rig joints for the current frame. Call once per frame. */
export function animatePlayer(
  p: PlayerModel,
  t: number,
  state: GameState,
  px: number, py: number, pz: number,
  groundSpeed: number
) {
  const running = state === 'run' && py <= 0.01 && groundSpeed > 1;
  const air = running ? py > 0.01 : false;
  const menu = state === 'menu';
  const amp = running && !air ? 0.9 : 0;
  const s = Math.sin(t * 12);
  const c = Math.cos(t * 12);

  p.legL.hip.rotation.x = air ? -0.6 : s * amp;
  p.legR.hip.rotation.x = air ? 0.3 : -s * amp;
  p.legL.kn.rotation.x = air ? 0.9 : Math.max(0, -c) * amp * 1.2;
  p.legR.kn.rotation.x = air ? 0.2 : Math.max(0, c) * amp * 1.2;

  p.armL.sh.rotation.x = -s * amp;
  p.armR.sh.rotation.x = s * amp;
  p.armL.sh.rotation.z = menu ? -0.55 : 0;
  p.armR.sh.rotation.z = menu ? 0.55 : 0;

  p.armL.el.rotation.x = p.armR.el.rotation.x = menu ? -1.5 : running ? -1.2 : -0.25;

  const hr = p.root.children[0];
  hr.rotation.x = running ? -0.2 : 0;
  hr.position.y = amp ? Math.abs(s) * 0.06 : Math.sin(t * 1.6) * 0.015;
  p.head.rotation.y = Math.sin(t * 0.6) * 0.12;

  p.root.position.set(px, py, pz);
  updateCape(p, t, amp);
}

function updateCape(p: PlayerModel, t: number, amp: number) {
  const pos = p.capeGeo.attributes.position as THREE.BufferAttribute;
  const flow = 0.1 + (amp ? 0.1 + amp * 0.4 : 0);
  const base = p.capeBase;
  for (let i = 0; i < pos.count; i++) {
    const y = base[i * 3 + 1];
    const x = base[i * 3];
    const d = Math.min(1, Math.max(0, -y / 1.7));
    pos.setZ(i, base[i * 3 + 2] - d * flow * 1.4 + Math.sin(t * (2.8 + amp * 4) + y * 3.5 + x * 3) * 0.07 * d);
  }
  pos.needsUpdate = true;
  p.capeGeo.computeVertexNormals();
}
