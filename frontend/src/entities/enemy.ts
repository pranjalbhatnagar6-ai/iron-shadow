// src/entities/enemy.ts
import * as THREE from 'three';
import { mat, bx } from '../core/world';

/** Small superhero enemy — 1 or 2 hp. Returns a group to add to scene. */
export function makeEnemy(color: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const m = mat(color);
  bx(g, 0.4, 0.8, 0.4, -0.25, 0.4, 0, m);
  bx(g, 0.4, 0.8, 0.4, 0.25, 0.4, 0, m);
  bx(g, 1, 1, 0.5, 0, 1.3, 0, m);
  bx(g, 0.3, 0.3, 0.1, 0, 1.35, 0.28, mat(0xffffff, 0x555555));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), mat(0xf0c8a0));
  head.position.y = 2.3;
  g.add(head);
  bx(g, 0.9, 1.2, 0.08, 0, 1.3, -0.35, mat(0xffffff));
  bx(g, 0.8, 0.9, 0.12, -0.75, 1.3, 0.3, m);
  g.scale.setScalar(scale);
  return g;
}

export const ENEMY_COLORS = [0x2f6bff, 0xd93a3a, 0xf2b21a, 0x22b8a0];
