// src/entities/obstacle.ts
import * as THREE from 'three';
import { mat, bx } from '../core/world';

export type ObstacleKind = 'tall' | 'low';

/** Tall barrier — must jump over. Low fire pit — must dodge sideways. */
export function makeObstacle(kind: ObstacleKind): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'tall') {
    bx(g, 1.8, 3.2, 1.8, 0, 1.6, 0, mat(0x4a4560));
    bx(g, 2.1, 0.4, 2.1, 0, 3.3, 0, mat(0x5b5576));
  } else {
    bx(g, 2.6, 0.9, 0.6, 0, 0.45, 0, mat(0x3b2f2f));
    bx(g, 2.2, 0.25, 0.4, 0, 1, 0, mat(0xff7a1a, 0xff4a00));
  }
  return g;
}
