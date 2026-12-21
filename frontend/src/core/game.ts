// src/core/game.ts
import * as THREE from 'three';
import { Renderer } from './renderer';
import { buildWorld, GOAL, mat } from './world';
import { createPlayer, type PlayerModel } from '../entities/player';
import { makeObstacle } from '../entities/obstacle';
import { makeEnemy, makeBoss, ENEMY_COLORS } from '../entities/enemy';
import { Pool } from '../systems/pool';
import { LANE_X, moveLane, jump, integratePlayer, type PlayerState } from '../systems/movement';
import { animatePlayer } from '../systems/animation';
import { sfx, initAudio } from '../systems/audio';
import { updateHUD, hideOverlay, showMessage, setOverlayContent, showNameInput } from '../ui/hud';
import type { GameState } from './types';

const ZONE_COLORS = [0x0d2a22, 0x0f2a36, 0x14301c].map(c => new THREE.Color(c));
const ZONE_NAMES = ['Ruined city', 'The old bridge', 'Castle courtyard'];

interface ActiveObs {
  mesh: THREE.Group;
  tall: boolean;
}

interface ActiveEnemy {
  mesh: THREE.Group;
  colorIdx: number;
  hp: number;
}

interface Boss {
  mesh: THREE.Group;
  hp: number;
}

export class Game {
  private r: Renderer;
  private world: ReturnType<typeof buildWorld>;
  private player: PlayerModel;
  private st: GameState = 'menu';
  private ps: PlayerState = { lane: 1, px: 0, py: 0, pz: 0, vy: 0 };

  private obsTallPool: Pool<THREE.Group>;
  private obsLowPool: Pool<THREE.Group>;
  private enemyPools: Pool<THREE.Group>[];
  private orbPool: Pool<THREE.Mesh>;
  private shotPool: Pool<THREE.Mesh>;

  private activeObs: ActiveObs[] = [];
  private activeEnemies: ActiveEnemy[] = [];
  private activeOrbs: THREE.Mesh[] = [];
  private activeShots: THREE.Mesh[] = [];

  private boss: Boss | null = null;
  private bossDead = false;
  private boomed = false;

  hp = 100;
  score = 0;
  best = 0;
  private t = 0;
  private speed = 0;
  private cd = 0;
  private shake = 0;
  private camY = 5.5;
  private zone = -1;
  private endT = 0;
  private msgTimer: ReturnType<typeof setTimeout> | undefined;
  private spawnZ = -40;
  private finScore = 0;
  private onEnd: (score: number, best: number, won: boolean) => void;

  constructor(canvas: HTMLCanvasElement, onEnd: (score: number, best: number, won: boolean) => void) {
    this.r = new Renderer(canvas);
    const scene = this.r.scene;
    this.world = buildWorld(scene);
    this.player = createPlayer(scene);
    this.onEnd = onEnd;

    this.obsTallPool = new Pool(scene, 12, () => makeObstacle('tall'));
    this.obsLowPool = new Pool(scene, 12, () => makeObstacle('low'));
    this.enemyPools = ENEMY_COLORS.map(c => new Pool(scene, 8, () => makeEnemy(c)));
    this.orbPool = new Pool(scene, 8, () => new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 8, 6),
      mat(0x3affb0, 0x1a8a60)
    ));
    this.shotPool = new Pool(scene, 8, () => new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 6, 4),
      mat(0xff9a3a, 0xff6a00)
    ));

    try { const b = localStorage.getItem('isb'); this.best = b ? Number(b) : 0; } catch { /* no storage */ }

    this.reset();
  }

  private reset() {
    this.obsTallPool.freeAll();
    this.obsLowPool.freeAll();
    for (const p of this.enemyPools) p.freeAll();
    this.orbPool.freeAll();
    this.shotPool.freeAll();

    this.activeObs = [];
    this.activeEnemies = [];
    this.activeOrbs = [];
    this.activeShots = [];
    this.boss = null;
    this.bossDead = false;
    this.boomed = false;

    this.ps = { lane: 1, px: 0, py: 0, pz: 0, vy: 0 };
    this.hp = 100;
    this.score = 0;
    this.t = 0;
    this.speed = 0;
    this.cd = 0;
    this.shake = 0;
    this.camY = 5.5;
    this.zone = -1;
    this.endT = 0;
    this.spawnZ = -40;

    const w = this.world;
    for (const s of w.shards) { s.visible = false; s.scale.setScalar(1); }
    w.earth.visible = false;
    w.earth.scale.setScalar(1);
    w.heart.scale.setScalar(1);
    w.heartLight.intensity = 5;
    this.player.root.visible = true;
  }

  start() {
    initAudio();
    this.reset();
    this.st = 'run';
    hideOverlay();
  }

  move(dir: number) {
    if (this.st !== 'run') return;
    moveLane(this.ps, dir);
    sfx.move();
  }

  doJump() {
    if (this.st !== 'run') return;
    if (jump(this.ps)) sfx.jump();
  }

  fire() {
    if (this.st !== 'run' || this.cd > 0) return;
    this.cd = 0.35;
    const s = this.shotPool.get();
    s.position.set(this.ps.px, 1.4 + this.ps.py, this.ps.pz - 1.2);
    this.activeShots.push(s);
    sfx.blast();
  }

  get state() { return this.st; }
  get finalScore() { return this.finScore; }
  get bestScore() { return this.best; }

  /** Main tick — call once per frame from the rAF loop. */
  update(dt: number) {
    this.t += dt;
    const r = this.r;

    if (this.st === 'run') this.runStep(dt);
    else if (this.st === 'end') this.finale(dt);

    animatePlayer(this.player, this.t, this.st, this.ps.px, this.ps.py, this.ps.pz, this.speed);

    if (this.st === 'menu') {
      const a = this.t * 0.6;
      r.camera.position.set(Math.sin(a) * 5.5, 2.8, -Math.cos(a) * 5.5);
      r.camera.lookAt(0, 1.7, 0);
    } else if (this.st !== 'end') {
      const k = this.shake;
      this.shake *= 0.9;
      // Follow the player vertically, but clamped + eased: a mid-air jump
      // (or a hurt right after one) can no longer fling the view into the sky.
      this.camY += (Math.min(5.5 + this.ps.py * 0.3, 7.4) - this.camY) * Math.min(1, dt * 8);
      r.camera.position.set(
        this.ps.px * 0.6 + (Math.random() - 0.5) * k,
        this.camY,
        this.ps.pz + 9.5,
      );
      r.camera.lookAt(this.ps.px * 0.5, 1.8, this.ps.pz - 14);
    }

    const fl = Math.random() < 0.006 ? 1 : (this.shake > 0.1 ? 0.5 : 0);
    r.setSunFlicker(0.8 + fl * 3.2, 0.14 + fl * 0.3);

    r.renderer.render(r.scene, r.camera);
  }

  private say(msg: string) {
    showMessage(msg);
    if (this.msgTimer !== undefined) clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => showMessage(''), 2200);
  }

  private hurt(n: number) {
    this.hp -= n;
    this.shake = 0.6;
    sfx.hit();
  }

  /** Place one entity ahead of the player at world-z = z. */
  private spawn(z: number) {
    const roll = Math.random();
    const laneIdx = (Math.random() * 3) | 0;
    const x = LANE_X[laneIdx];

    if (roll < 0.28) {
      const m = this.obsTallPool.get();
      m.position.set(x, 0, z);
      this.activeObs.push({ mesh: m, tall: true });
    } else if (roll < 0.46) {
      const m = this.obsLowPool.get();
      m.position.set(x, 0, z);
      this.activeObs.push({ mesh: m, tall: false });
    } else if (roll < 0.82) {
      const ci = (Math.random() * ENEMY_COLORS.length) | 0;
      const g = this.enemyPools[ci].get();
      g.position.set(x, 0, z);
      this.activeEnemies.push({ mesh: g, colorIdx: ci, hp: Math.random() < 0.35 ? 2 : 1 });
    } else {
      const o = this.orbPool.get();
      o.position.set(x, 1.2, z);
      this.activeOrbs.push(o);
    }
  }

  private runStep(dt: number) {
    const dist = -this.ps.pz;
    const p = dist / GOAL;
    const zIdx = p < 0.35 ? 0 : p < 0.7 ? 1 : 2;

    if (zIdx !== this.zone) {
      this.zone = zIdx;
      this.say(ZONE_NAMES[zIdx]);
    }

    (this.r.scene.fog as THREE.Fog).color.lerp(ZONE_COLORS[zIdx], dt * 1.5);

    let speed = 24 + p * 14;
    if (!this.bossDead && dist >= GOAL - 45) {
      this.ps.pz = -(GOAL - 45);
      speed = 0;
    }
    this.speed = speed;

    integratePlayer(this.ps, speed, dt);
    this.cd -= dt;

    while (this.spawnZ > this.ps.pz - 100 && this.spawnZ > -(GOAL - 120)) {
      this.spawn(this.spawnZ);
      this.spawnZ -= Math.max(9, 18 - p * 8) * (0.8 + Math.random() * 0.6);
    }

    if (!this.boss && !this.bossDead && dist > GOAL - 150) {
      const g = makeBoss(1.25);
      g.position.set(0, 0, -(GOAL + 10));
      this.r.scene.add(g);
      this.boss = { mesh: g, hp: 10 };
      this.say('The Moon Beast guards the gate');
    }

    for (let i = this.activeEnemies.length - 1; i >= 0; i--) {
      const e = this.activeEnemies[i];
      const q = e.mesh.position;
      q.z += 7 * dt;
      q.y = Math.abs(Math.sin(this.t * 8 + i)) * 0.15;
      if (Math.abs(q.x - this.ps.px) < 1.3 && Math.abs(q.z - this.ps.pz) < 1.2 && this.ps.py < 1.6) {
        this.hurt(25);
        this.removeEnemy(i);
      } else if (q.z > this.ps.pz + 8) {
        this.removeEnemy(i);
      }
    }

    for (let i = this.activeObs.length - 1; i >= 0; i--) {
      const o = this.activeObs[i];
      const q = o.mesh.position;
      if (Math.abs(q.x - this.ps.px) < 1.4 && Math.abs(q.z - this.ps.pz) < 0.9 && (o.tall || this.ps.py < 1.2)) {
        this.hurt(20);
        this.removeObs(i);
      } else if (q.z > this.ps.pz + 8) {
        this.removeObs(i);
      }
    }

    for (let i = this.activeOrbs.length - 1; i >= 0; i--) {
      const o = this.activeOrbs[i];
      o.rotation.y += dt * 4;
      const q = o.position;
      if (Math.abs(q.x - this.ps.px) < 1.3 && Math.abs(q.z - this.ps.pz) < 1.2) {
        this.hp = Math.min(100, this.hp + 20);
        this.score += 25;
        sfx.pickup();
        this.removeOrb(i);
      } else if (q.z > this.ps.pz + 8) {
        this.removeOrb(i);
      }
    }

    if (this.boss) {
      const q = this.boss.mesh.position;
      q.z += 7 * dt;
      q.x += (this.ps.px - q.x) * dt * 2.5;
      if (q.z - this.ps.pz > -3.2 && q.z - this.ps.pz < 2 && Math.abs(q.x - this.ps.px) < 2.4) {
        this.hurt(35);
        q.z -= 24;
      }
    }

    for (let i = this.activeShots.length - 1; i >= 0; i--) {
      const s = this.activeShots[i];
      s.position.z -= 90 * dt;
      let hit = false;

      for (let j = this.activeEnemies.length - 1; j >= 0 && !hit; j--) {
        const e = this.activeEnemies[j];
        if (Math.abs(e.mesh.position.x - s.position.x) < 1.4 && Math.abs(e.mesh.position.z - s.position.z) < 1.6) {
          hit = true;
          if (--e.hp <= 0) {
            this.score += 100;
            sfx.enemyKill();
            this.removeEnemy(j);
          } else {
            sfx.enemyHit();
          }
        }
      }

      if (!hit && this.boss &&
          Math.abs(this.boss.mesh.position.x - s.position.x) < 2.4 &&
          Math.abs(this.boss.mesh.position.z - s.position.z) < 2.8) {
        hit = true;
        sfx.bossHit();
        if (--this.boss.hp <= 0) {
          this.removeBoss();
          this.bossDead = true;
          this.score += 1000;
          this.say('The gate is open. Take the Heart.');
        } else {
          this.say(`The Moon Beast ${this.boss.hp}/10`);
        }
      }

      if (hit || s.position.z < this.ps.pz - 130) this.removeShot(i);
    }

    updateHUD(this.hp, this.score + Math.floor(dist), Math.min(100, p * 100));
    this.finScore = this.score + Math.floor(dist);

    if (this.hp <= 0) {
      this.st = 'over';
      this.endRun(false);
    } else if (this.bossDead && this.ps.pz <= -(GOAL + 14)) {
      this.st = 'end';
      this.endT = 0;
      sfx.end();
    }
  }

  private removeEnemy(i: number) {
    const e = this.activeEnemies[i];
    this.enemyPools[e.colorIdx].free(e.mesh);
    this.activeEnemies.splice(i, 1);
  }

  private removeObs(i: number) {
    const o = this.activeObs[i];
    (o.tall ? this.obsTallPool : this.obsLowPool).free(o.mesh);
    this.activeObs.splice(i, 1);
  }

  private removeOrb(i: number) {
    this.orbPool.free(this.activeOrbs[i]);
    this.activeOrbs.splice(i, 1);
  }

  private removeShot(i: number) {
    this.shotPool.free(this.activeShots[i]);
    this.activeShots.splice(i, 1);
  }

  private removeBoss() {
    if (this.boss) {
      this.r.scene.remove(this.boss.mesh);
      this.boss = null;
    }
  }

  private endRun(won: boolean) {
    if (this.finScore > this.best) {
      this.best = this.finScore;
      try { localStorage.setItem('isb', String(this.finScore)); } catch { /* no storage */ }
    }
    const title = won ? 'Earth is ash' : 'Iron Shadow falls';
    const msg = won
      ? `The Cosmic Heart is yours.<br>Final score ${this.finScore}`
      : `Score ${this.finScore}`;
    setOverlayContent(title, msg + `<br>Best ${this.best}`, won ? 'Play again' : 'Run again');
    showNameInput(true);
    this.onEnd(this.finScore, this.best, won);
  }

  private finale(dt: number) {
    this.endT += dt;
    const w = this.world;
    const k = Math.min(this.endT / 3.5, 1);

    w.heart.rotation.y += dt * 2;
    w.heart.rotation.x += dt;
    w.heart.scale.setScalar(1 + Math.min(this.endT, 3) * 0.6);
    // heartTick owns w.heartLight.intensity (the fire's lub-dub pulse); don't
    // write it here or the next tick overwrites the ramp anyway.
    this.world.heartTick(dt, this.t);

    this.r.camera.position.set(0, 2 + k * 12, this.ps.pz + 10 + k * 10);
    this.r.camera.lookAt(0, 4 + k * 44, this.ps.pz - 30 - k * 210);

    if (this.endT > 2.2 && !w.earth.visible && !this.boomed) {
      w.earth.visible = true;
      sfx.earthShow();
    }
    if (w.earth.visible) {
      w.earth.rotation.y += dt * 0.3;
      w.earth.scale.setScalar(Math.min(1, (this.endT - 2.2) / 1.5 + 0.2));
    }
    if (this.endT > 5 && !this.boomed) {
      this.boomed = true;
      w.earth.visible = false;
      for (const s of w.shards) {
        s.visible = true;
        s.position.copy(w.earth.position);
        const sv = s.userData.v;
        sv.set(
          (Math.random() - 0.5) * 80,
          (Math.random() - 0.3) * 80,
          (Math.random() - 0.5) * 80,
        );
      }
      sfx.boom();
    }
    if (this.boomed) {
      for (const s of w.shards) {
        s.position.addScaledVector((s.userData as { v?: THREE.Vector3 }).v!, dt);
        s.rotation.x += dt * 3;
        s.scale.multiplyScalar(1 - dt * 0.25);
      }
    }
    if (this.endT > 7.5 && this.st === 'end') {
      this.st = 'over';
      this.endRun(true);
    }
  }

  resize() {
    this.r.resize();
  }

  dispose() {
    this.r.renderer.dispose();
  }
}
