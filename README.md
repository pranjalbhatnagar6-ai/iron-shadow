# Iron Shadow

A 3D endless-runner built with Three.js (Vite + TypeScript) and an Express + SQLite
leaderboard backend. You play **Iron Shadow**, an armored runner, sprinting down a
three-lane road through three zones — a ruined city, a lit bridge, and a castle
courtyard — blasting the original blocky hero enemies, dodging barriers, and taking
down the gate guardian **Commander Dawn** to reach the Cosmic Heart.

This project is a clean rewrite of the single-file prototype in
[`prototype/Iron Shadow.html`](prototype/Iron Shadow.html), keeping the same gameplay
and look but split into a maintainable frontend + backend. See
[`CLAUDE.md`](CLAUDE.md) for the full project rules.

## Repo layout

```
Iron-shadow/
  CLAUDE.md            project rules + conventions
  README.md            this file
  prototype/           original single-file Three.js prototype (reference)
  frontend/            Vite + three + TypeScript game
    index.html         canvas + HUD/overlay DOM
    src/
      main.ts          bootstrap: Game + rAF loop + keyboard/touch/mouse input
      styles.css       HUD, overlay, vignette, safe-area insets
      core/            game.ts (state machine + loop), renderer.ts, world.ts, types.ts
      entities/        player.ts, enemy.ts, obstacle.ts
      systems/         pool.ts, movement.ts, animation.ts, audio.ts
      ui/              hud.ts (DOM HUD control)
  backend/             Express + node:sqlite leaderboard
    server.js          API on :3001
```

## Prerequisites

- **Node.js 26+** (the backend uses the built-in `node:sqlite` module — no native deps)
- npm

## Frontend (the game)

```bash
cd frontend
npm install
npm run dev            # Vite dev server → http://localhost:5173
```

Other commands:

```bash
npm run dev            # dev server (proxies /api → :3001)
npm run build          # production build to frontend/dist
npx tsc --noEmit       # type check
```

The dev server proxies `/api` to the backend on `:3001` (see
`frontend/vite.config.ts`), so with both running the leaderboard works out of the box.

## Backend (leaderboard)

```bash
cd backend
npm install
npm run dev            # node --watch server.js → :3001
# or
npm start
```

Endpoints (JSON):

| Method | Path           | Behavior |
| ------ | -------------- | -------- |
| GET    | `/api/health`  | `{"ok":true}` |
| GET    | `/api/scores`  | top-10 scores by score, newest first |
| POST   | `/api/scores`  | `{ name, score }` → validates + stores; `201` on success |

Validation: score must be an integer `0..50000`; name is trimmed and capped at 20
chars (defaults to `Player`). Rate limit: 5 writes / 60 s per IP. The SQLite file
lives at `backend/scores.db` (override with `DB_PATH`); it's created on first write.

## Controls

| Action | Desktop | Mobile |
| ------ | ------- | ------ |
| Move lane | `←` `→` or `A` `D` | swipe left / right |
| Jump | `↑` `W` `Space` | swipe up |
| Blast | `F` `J` or mouse click | quick tap |
| (Re)start | `Enter` / `Space` at the end screen | tap the button |

After a run, type your name in the field and press `Enter` (or click the button) to
post it to the leaderboard.

## Hard constraints

These come from `CLAUDE.md` and are non-negotiable for new work:

- Original characters only — no copyrighted designs, names, or likenesses.
- 60 FPS on desktop, 30 FPS on mobile; no per-frame `scene.add`/`remove` in the hot
  path (use the object pools in `systems/pool.ts`).
- Static build under 15 MB.
- Object pooling for enemies, obstacles, shots, and orbs.
