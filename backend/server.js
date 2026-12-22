// Iron Shadow — leaderboard API
// Two interchangeable drivers, selected by env:
//   DATABASE_URL set  → Postgres over a Neon connection string (production).
//                       Render has no persistent disk, so the scores.db file would
//                       be wiped on every cold start; a managed Postgres keeps
//                       the leaderboard alive across deploys.
//   otherwise         → node:sqlite file at DB_PATH (default scores.db),
//                       zero-install dev workflow.
// Node >= 22 (node:sqlite is built-in).
import express from 'express';
import pg from 'pg';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;

// --- validation / anti-cheat limits (driver-independent) ---
const MAX_NAME_LEN = 20;
// score = distance (up to GOAL 3600) + kills + boss (1000) + orbs. Cap well above
// any real run; reject nonsense so a client can't spam 999999.
const MAX_SCORE = 50000;
const TOP_N = 10;

// --- rate limiting: N submissions / window per IP (in-memory) ---
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 5;
const rateBuckets = new Map();

function rateLimited(req) {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  let b = rateBuckets.get(ip);
  if (!b || now > b.reset) b = rateBuckets.set(ip, { count: 0, reset: now + RATE_WINDOW_MS }).get(ip);
  b.count++;
  return b.count > RATE_MAX;
}

// --- drivers ---
// Both expose the same tiny adapter (init / insert / top) so the routes below are
// driver-agnostic. Placeholders differ: node:sqlite uses `?`, pg uses `$n`.
const isPostgres = Boolean(process.env.DATABASE_URL);

const SCHEMA_SQLITE = `
  CREATE TABLE IF NOT EXISTS scores (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL,
    score      INTEGER NOT NULL,
    created_at TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_scores_score ON scores(score DESC);
`;
const SCHEMA_PG = `
  CREATE TABLE IF NOT EXISTS scores (
    id         SERIAL PRIMARY KEY,
    name       TEXT    NOT NULL,
    score      INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS idx_scores_score ON scores (score DESC);
`;
// Newest-first tie-break on equal scores; the score index serves it on both engines.
const TOP_SQL = (ph) =>
  `SELECT name, score FROM scores ORDER BY score DESC, created_at ASC LIMIT ${ph}`;

let store;
if (isPostgres) {
  // Neon hands out a pooled connection string (host ends in -pooler). Transaction
  // mode keeps a handful of serverless-ish workers off the connection ceiling.
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 2,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  store = {
    init: async () => {
      await pool.query(SCHEMA_PG);
    },
    insert: (name, score) =>
      pool.query('INSERT INTO scores (name, score) VALUES ($1, $2)', [name, score]),
    top: async (n) => (await pool.query(TOP_SQL('$1'), [n])).rows,
  };
} else {
  const { DatabaseSync } = await import('node:sqlite');
  const DB_PATH = process.env.DB_PATH || join(__dirname, 'scores.db');
  const sqlite = new DatabaseSync(DB_PATH);
  // Prepared only inside init(), after the table exists — preparing at module load
  // throws "no such table" on a fresh DB.
  let insertStmt = null;
  let topStmt = null;
  store = {
    init: async () => {
      sqlite.exec(SCHEMA_SQLITE);
      insertStmt = sqlite.prepare('INSERT INTO scores (name, score) VALUES (?, ?)');
      topStmt = sqlite.prepare(TOP_SQL('?'));
    },
    insert: (name, score) => insertStmt.run(name, score),
    top: async (n) => topStmt.all(n),
  };
}

// Schema is created on first request rather than at boot: a cold Neon endpoint or
// a brief network blip then costs one slow request instead of failing the deploy
// (and Render's health check, which doesn't touch the DB, stays green).
// A failed init is cleared so the next request retries instead of caching the error.
let initPromise = null;
async function ensureInit() {
  if (!initPromise) {
    initPromise = store.init().catch((e) => {
      initPromise = null;
      throw e;
    });
  }
  await initPromise;
}

const normalizeRows = (rows) =>
  rows.map((r) => ({ name: r.name, score: Number(r.score) }));

const app = express();
// Render terminates TLS and forwards the real client in X-Forwarded-For. Without
// this, req.ip is Render's proxy address for everyone and the per-IP rate limit
// becomes a global one — a few players would lock out the whole leaderboard.
app.set('trust proxy', 1);
// Scores are tiny JSON; cap the body so a POST can't be used as a memory sink.
app.use(express.json({ limit: '2kb' }));

// CORS so the static frontend (different origin in dev) can post.
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/api/health', (_req, res) => res.json({ ok: true, driver: isPostgres ? 'postgres' : 'sqlite' }));

// Top-N leaderboard.
app.get('/api/scores', async (_req, res) => {
  try {
    await ensureInit();
    res.json(normalizeRows(await store.top(TOP_N)));
  } catch (e) {
    console.error('GET /api/scores failed:', e.message);
    res.status(503).json({ error: 'Leaderboard unavailable.' });
  }
});

// Submit a score. Body: { name?: string, score: number }
app.post('/api/scores', async (req, res) => {
  if (rateLimited(req)) return res.status(429).json({ error: 'Too many submissions, try again later.' });

  const body = req.body || {};
  const rawScore = body.score;
  const score = Number(rawScore);
  if (!Number.isInteger(score) || score < 0 || score > MAX_SCORE) {
    return res.status(400).json({ error: 'Invalid score.' });
  }

  let name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) name = 'Player';
  if (name.length > MAX_NAME_LEN) name = name.slice(0, MAX_NAME_LEN);

  try {
    await ensureInit();
    await store.insert(name, score);
  } catch (e) {
    console.error('POST /api/scores failed:', e.message);
    return res.status(503).json({ error: 'Could not save score.' });
  }
  res.status(201).json({ ok: true, score, name });
});

// Trim expired rate-limit buckets so the Map can't grow without bound on a
// long-lived instance.
setInterval(() => {
  const now = Date.now();
  for (const [ip, b] of rateBuckets) if (now > b.reset) rateBuckets.delete(ip);
}, RATE_WINDOW_MS).unref();

app.listen(PORT, () => {
  console.log(`Iron Shadow API on http://localhost:${PORT} (driver: ${isPostgres ? 'postgres' : 'sqlite'})`);
});
