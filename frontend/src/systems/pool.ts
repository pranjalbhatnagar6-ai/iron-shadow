// src/systems/pool.ts
import * as THREE from 'three';

/**
 * Generic object pool for scene-graph meshes.
 * Pre-builds N instances; get() returns a hidden mesh, free() hides it back.
 */
export class Pool<T extends THREE.Object3D> {
  private items: T[] = [];
  private active: Set<T> = new Set();
  private factory: () => T;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene, size: number, factory: () => T) {
    this.scene = scene;
    this.factory = factory;
    for (let i = 0; i < size; i++) {
      const o = factory();
      o.visible = false;
      scene.add(o);
      this.items.push(o);
    }
  }

  get(): T {
    for (const o of this.items) {
      if (!this.active.has(o)) {
        o.visible = true;
        this.active.add(o);
        return o;
      }
    }
    // pool exhausted — grow
    const o = this.factory();
    o.visible = true;
    this.scene.add(o);
    this.items.push(o);
    this.active.add(o);
    return o;
  }

  free(o: T) {
    o.visible = false;
    this.active.delete(o);
  }

  freeAll() {
    for (const o of this.active) this.free(o);
  }

  get size() { return this.items.length; }
  get activeCount() { return this.active.size; }
}
