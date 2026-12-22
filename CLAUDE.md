# Iron Shadow — project rules

3D endless-runner. Single-file Three.js prototype → proper Vite + TS frontend
and Express + SQLite backend. See `Little Doom - PRD.md` for the spec.

## Hard constraints (do not violate)
- **Original characters only.** No copyrighted designs, names, or likenesses.
  Hero, enemies, and boss are all original blocky/low-poly rigs.
- **Frame targets:** 60 FPS on desktop, 30 FPS on mobile. Never add per-frame
  `scene.add`/`scene.remove` in the hot path — use object pools.
- **No audio samples** — the game ships without bundled audio assets.
- **Object pooling** for enemies, obstacles, and shots (see `systems/pool.ts`).
- **Ask before big decisions.** Architecture, new deps, or gameplay changes need
  explicit approval.
- **Explain each file briefly** when creating it.

## Layout
```
frontend/
  index.html        canvas + HUD/overlay DOM, loads /src/main.ts
  src/main.ts       bootstrap: Game + rAF loop + keyboard/touch/mouse input
  src/styles.css    HUD, overlay, vignette, safe-area insets
  src/core/         game.ts (state machine + loop), renderer.ts, world.ts, types.ts
  src/entities/     player.ts, enemy.ts, obstacle.ts (+ shamanMesh.ts,
                    werewolfMesh.ts — baked mesh data, one cached geometry each)
  src/systems/      pool.ts, movement.ts, animation.ts, audio.ts
  src/ui/           hud.ts (DOM HUD control)
backend/            Express leaderboard (M7) — node:sqlite locally, Postgres (Neon)
                    when DATABASE_URL is set; deployed to Render
```

## Key constants (frontend/src/core/world.ts)
- `GOAL = 3600` — distance to the cosmic heart.
- `RL = GOAL + 160` — total scrollable track length.
- `LANE_X = [-3, 0, 3]` — three lanes (in `systems/movement.ts`).
- Zone fog lerp: `0x0d2a22` (ruined city) → `0x0f2a36` (bridge) → `0x14301c` (castle).
- Boss "The Moon Beast" (werewolf, `werewolfMesh.ts`) guards the gate at `-(GOAL + 10)`, 10 hp.

## Dev commands (frontend/)
- `npm install`
- `npm run dev` — Vite dev server
- `npx tsc --noEmit` — type check
- `npm run build` — production build to `dist/`

## Game states (core/types.ts)
`menu` → `run` → (`end` → finale cutscene → `over`) | (`over` on hp 0)
