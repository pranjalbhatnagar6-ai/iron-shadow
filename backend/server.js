// Iron Shadow — leaderboard API
// Express + node:sqlite. No native deps. Node >= 22 (tested on 26).
import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;
const DB_PATH = process.env.DB_PATH || join(__dirname, 'scores.db');

// --- validation / anti-cheat limits ---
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

// --- db ---
const db = new DatabaseSync(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS scores (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL,
    score      INTEGER NOT NULL,
    created_at TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_scores_score ON scores(score DESC);
`);

const insertStmt = db.prepare(
  'INSERT INTO scores (name, score) VALUES (?, ?)'
);
const topStmt = db.prepare(
  `SELECT name, score FROM scores ORDER BY score DESC, created_at ASC LIMIT ?`
);

const app = express();
app.use(express.json());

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

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// Top-N leaderboard.
app.get('/api/scores', (_req, res) => {
  const rows = topStmt.all(TOP_N);
  res.json(rows);
});

// Submit a score. Body: { name?: string, score: number }
app.post('/api/scores', (req, res) => {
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

  insertStmt.run(name, score);
  res.status(201).json({ ok: true, score, name });
});

app.listen(PORT, () => {
  console.log(`Iron Shadow API on http://localhost:${PORT} (db: ${DB_PATH})`);
});
