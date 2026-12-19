// src/systems/movement.ts
export const LANE_X = [-3, 0, 3];
export const LANE_COUNT = 3;

export interface PlayerState {
  lane: number;
  px: number; // world x (lerped)
  py: number; // height
  pz: number; // world z (distance travelled = -pz)
  vy: number; // vertical velocity
}

export function moveLane(s: PlayerState, dir: number) {
  s.lane = Math.max(0, Math.min(LANE_COUNT - 1, s.lane + dir));
}

export function jump(s: PlayerState): boolean {
  if (s.py <= 0.01) {
    s.vy = 14;
    return true;
  }
  return false;
}

export function integratePlayer(s: PlayerState, speed: number, dt: number) {
  s.pz -= speed * dt;
  s.px += (LANE_X[s.lane] - s.px) * Math.min(1, dt * 14);
  s.vy -= 38 * dt;
  s.py = Math.max(0, s.py + s.vy * dt);
  if (s.py === 0) s.vy = 0;
}
