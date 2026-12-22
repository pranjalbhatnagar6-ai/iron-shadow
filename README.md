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
  backend/             Express leaderboard API (sqlite locally, Postgres in prod)
    server.js          API on :3001
  render.yaml          Render blueprint for the API service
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

**Analytics.** The frontend ships `@vercel/analytics` (`inject()` in `src/main.ts`)
for page views + Web Vitals — it only works on Vercel deployments, not in local dev.
Toggle it on under Vercel → project → **Analytics**. Custom game events can be added
later with `track()` (same package) at state transitions, never in the rAF loop.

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
| GET    | `/api/health`  | `{"ok":true,"driver":...}` |
| GET    | `/api/scores`  | top-10 scores by score, newest first |
| POST   | `/api/scores`  | `{ name, score }` → validates + stores; `201` on success |

Validation: score must be an integer `0..50000`; name is trimmed and capped at 20
chars (defaults to `Player`). Rate limit: 5 writes / 60 s per real client IP
(`trust proxy` is set, so it works behind Render's proxy).

### Storage drivers

Selected automatically by env var, so local dev and production use the same file:

| Env | Driver | Where data lives |
| --- | ------ | ---------------- |
| `DATABASE_URL` unset (default) | built-in `node:sqlite` | `backend/scores.db` (override with `DB_PATH`) |
| `DATABASE_URL` set | Postgres (`pg`) | the hosted database |

SQLite is dev-only convenience — a file on a host's disk is wiped on redeploy and
serverless/free hosts have no writable persistent disk at all, so production must
set `DATABASE_URL`.

## Deployment

**Frontend → Vercel** (static) · **Backend → Render** (free web service) ·
**Data → Neon** (free Postgres).

```bash
# one-time: create the repo + push
git add -A && git commit -m "Deploy: Vercel frontend + Render API" && git push
```

### 1. Neon (free Postgres)

1. <https://console.neon.tech> → **New project** (free tier is enough).
2. Copy the **pooled connection string** (`...-pooler.us-east-2.aws.neon.tech`,
   port 5432, `sslmode=require`).
3. Nothing else to do — `server.js` runs `CREATE TABLE IF NOT EXISTS` on first request.

### 2. Render (the API)

1. <https://dashboard.render.com> → **New → Blueprint** → pick this repo. It reads
   [`render.yaml`](render.yaml) and creates the `iron-shadow-api` web service
   (`rootDir: backend`, `npm ci`, `node server.js`, health check `/api/health`).
2. On the first build it asks for **`DATABASE_URL`** — paste the Neon string there
   (it goes into Render's env, never into git).
3. Copy the service URL, e.g. `https://iron-shadow-api.onrender.com`.

Free instances sleep after ~15 min idle, so the first leaderboard request after a gap
takes a few seconds. Submissions are best-effort (`main.ts` swallows the failure), so
a sleeping API never breaks a run.

### 3. Vercel (the game)

1. <https://vercel.com/new> → import this repo.
2. **Root Directory: `frontend`** — required, since the repo is a monorepo with no
   root `package.json`. Vercel then auto-detects Vite (`npm run build` → `dist`).
3. **Environment Variables** → add `VITE_API_BASE` = the Render URL from step 2,
   with **no trailing slash**, then redeploy.
4. Smoke test: `curl https://<your-app>.vercel.app` loads, and after a run the score
   appears at `https://iron-shadow-api.onrender.com/api/scores`.

`frontend/src/main.ts` posts to `${VITE_API_BASE}/api/scores`. Left unset, that is
relative `/api/scores` → the Vite dev proxy → `:3001`, so local dev needs no env file.
The API's permissive CORS header covers the cross-origin call from Vercel.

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
- Object pooling for enemies, obstacles, shots, and orbs.
