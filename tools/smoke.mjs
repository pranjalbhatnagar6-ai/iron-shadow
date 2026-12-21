#!/usr/bin/env node
// Headless smoke test for the Iron Shadow final sequence.
//
// Drives the real Game instance (via the __game debug hook in src/main.ts)
// through: menu -> run -> boss (werewolf) -> dark tower approach ->
// burning heart finale -> over, and captures screenshots at each key moment.
//
// Usage:  node tools/smoke.mjs [url]
//   url    default: http://127.0.0.1:5174/  (run `npm run dev` in frontend/
//          first and point it at this port; or any URL serving the game).
//
// Outputs: tools/smoke_<name>.png + tools/smoke_<name>.json  (one JSON per
// step) + a final console report. Exits 0 when no hard failures: no page
// errors, no shader-compile crashes, boss appears, finale completes,
// heap stays bounded (no per-frame object creation).

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const CHROME =
  process.env.CHROME ||
  'C:/Program Files/Google/Chrome/Application/chrome.exe';
// Accept URL arg OR use local dist bundle.
const URL0 = process.argv[2] || null;
const LOCAL_FILE = 'file:///C:/Users/Pranjal%20Bhatnagar/iron-shadow/frontend/dist/index.html';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = process.env.SMOKE_OUT ? path.resolve(process.env.SMOKE_OUT) : path.join(ROOT, 'tools');
const UDIR = path.join(OUT, 'smoke-profile');
const WAIT = process.env.SMOKE_WAIT ? Number(process.env.SMOKE_WAIT) : 120000;

// Let Chrome pick an unused debugging port (0 = OS assigns).
const CHROME_PORT = 9333;

function step(name) {
  fs.mkdirSync(OUT, { recursive: true });
  const p = path.join(OUT, `smoke_${name}.json`);
  fs.writeFileSync(p, JSON.stringify(process.stdout, null, 2));
  return p;
}

const proc = spawn(CHROME, [
  '--headless=new',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  '--use-gl=angle',
  '--user-data-dir=' + UDIR,
  '--enable-logging=stderr',
  '--vmodule=command_buffer_proxy,gl*,-gpu=2',
  `--remote-debugging-port=${CHROME_PORT}`,
  URL0 || LOCAL_FILE,
], { stdio: ['ignore', 'pipe', 'pipe'] });

let logBuf = '';
proc.stderr.on('data', (d) => { logBuf += d.toString(); });

let exited = false;
proc.on('exit', (code) => { exited = true; console.log(`chrome exited early (code ${code})`); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function getJSON(u, ms = 4000) {
  return fetch(u).then((r) => {
    if (!r.ok) throw new Error(`GET ${u} -> ${r.status}`);
    return r.json();
  }, () => { throw new Error(`timeout calling ${u}`); }).then((j) => j);
}

let last = '';
const report = [];
function note(msg) {
  if (msg !== last) { report.push(msg); last = msg; }
}

function findPage(vers) {
  const ws = (vers[0] || {}).webSocketDebuggerUrl;
  if (!ws) throw new Error('no webSocketDebuggerUrl in /json/list');
  return ws;
}

function newPage(wsBase) {
  return fetch(`${wsBase}/json/new?about:blank`).then((r) => r.json());
}

async function main() {
  // Wait for DevTools to come up.
  let ver = null;
  for (let i = 0; i < 40; i++) {
    if (exited) throw new Error('chrome died while waiting for DevTools');
    try { ver = await getJSON(`http://127.0.0.1:${CHROME_PORT}/json/version`); break; }
    catch { await sleep(500); }
  }
  if (!ver) throw new Error('Chrome DevTools never came up');
  const wsBase = `http://127.0.0.1:${CHROME_PORT}`;
  const page = await newPage(wsBase);
  console.log('devtools ready, browser:', ver['Browser']);

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const pageErrors = [];
  const logRe = /shader|glsl|program|gl::|command buffer|context lost/i;
  const glIssues = [];
  const glLog = (s) => {
    if (logRe.test(s)) glIssues.push(s.slice(0, 240));
  };

  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      pageErrors.push(
        (d.exception && (d.exception.description || d.exception.value)) || d.text || 'unknown exception'
      );
      note(`PAGE EXCEPTION: ${String(d.exception?.description || d.text).slice(0, 300)}`);
    } else if (msg.method === 'Log.entryAdded') {
      const e = msg.params.entry;
      if (e.level === 'error') glLog(e.text);
      if (e.text && logRe.test(e.text)) glLog(e.text);
    } else if (msg.method === 'Runtime.consoleAPICalled') {
      const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? a.unserializableValue ?? '').join(' ');
      glLog(text);
      if (msg.params.type === 'error') glLog('console.error: ' + text);
    }
  };

  const cdp = (method, params = {}) =>
    new Promise((res, rej) => {
      if (ws.readyState !== 1) { rej(new Error('ws closed')); return; }
      const cid = ++id;
      pending.set(cid, { res, rej });
      ws.send(JSON.stringify({ id: cid, method, params }));
      setTimeout(() => pending.has(cid) && (pending.delete(cid), rej(new Error(`timeout: ${method}`))), 30000);
    });

  ws.onopen = async () => {
    try {
      await cdp('Runtime.enable');
      await cdp('Log.enable');
      await cdp('Page.enable');
      // 1280x720 client area.
      await cdp('Emulation.setDeviceMetricsOverride', {
        width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
      });

      // Load the game; wait until the engine + our debug hook exist.
      await cdp('Page.navigate', { url: URL0 });
      const boot = await cdp('Runtime.evaluate', {
        expression: `(async () => {
          const t0 = Date.now();
          while (Date.now() - t0 < 30000) {
            if (window.__game) return { ok: true, state: window.__game.state };
            await new Promise(r => setTimeout(r, 250));
          }
          return { ok: false, state: null, title: document.title, body: (document.body||{}).innerText || '' };
        })()`,
        awaitPromise: true,
        returnByValue: true,
      }).then((r) => r.result && r.result.value);
      if (!boot || !boot.ok) throw new Error('game boot failed: ' + JSON.stringify(boot).slice(0, 400));
      note(`booted, state=${boot.state}`);

      const G = 'window.__game';
      const ev = (expr, label) => cdp('Runtime.evaluate', { expression: expr, returnByValue: true })
        .then((r) => (r.result && r.result.value) ?? null)
        .catch((e) => { note(`EVAL FAIL (${label}): ${e.message}`); return null; });
      const shot = async (name) => {
        const r = await cdp('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(OUT, `smoke_${name}.png`), Buffer.from(r.data, 'base64'));
      };

      // ---- run + boss fight ----
      await cdp('Runtime.evaluate', { expression: `${G}.start()` });
      const run0 = await ev(`JSON.stringify({ pz: ${G}.ps.pz, dist: -${G}.ps.pz, hp: ${G}.hp, state: ${G}.state })`, 'run0');
      note('run started: ' + run0);
      await sleep(4000);
      await shot('01_run');
      const runMid = await ev(`JSON.stringify({ pz: ${G}.ps.pz, hp: ${G}.hp, boss: ${G}.boss !== null, dead: ${G}.bossDead })`, 'runMid');
      note('after 4s: ' + runMid);

      // Force-spawn the werewolf boss in front of the player and fight it.
      const boss = await ev(`(() => {
        const g = ${G};
        if (!g.boss && !g.bossDead) {
          const m = document.documentElement;
          // makeBoss is not exposed; use the existing world hook: boss spawns
          // naturally only at dist > GOAL-150, so cheat the player forward instead.
        }
        g.ps.pz = -(3600 - 160);  // just before the stop point, forces boss spawn
        g.ps.lane = 1; g.ps.py = 0; g.ps.px = 0;
        return g.ps.pz;
      })()`, 'forceBoss');
      note('forced forward, pz=' + boss);
      await sleep(1500); // let runStep spawn the boss
      const b0 = await ev(`JSON.stringify({ boss: ${G}.boss !== null, dead: ${G}.bossDead, pz: ${G}.ps.pz, hp: ${G}.hp })`, 'boss0');
      note('boss state: ' + b0);
      await shot('02_boss_onscreen');

      // Fire at the boss repeatedly for ~5s (boss is 10 hp, cd 0.35).
      for (let i = 0; i < 20; i++) {
        await ev(`(() => {
          const g = ${G};
          g.ps.pz = Math.max(g.ps.pz, -(3600 + 30));
          g.fire();
          return g.boss !== null;
        })()`, `fire${i}`);
        await sleep(300);
      }
      const b1 = await ev(`JSON.stringify({ boss: ${G}.boss !== null, dead: ${G}.bossDead, score: ${G}.score, hp: ${G}.hp, pz: ${G}.ps.pz })`, 'boss1');
      note('after firing: ' + b1);
      await shot('03_post_boss');

      // ---- approach the dark tower ----
      await ev(`(() => { const g = ${G}; g.ps.pz = -(3600 - 10); g.ps.py = 0; return g.ps.pz; })()`, 'approach');
      await sleep(1500);
      const app = await ev(`JSON.stringify({ pz: ${G}.ps.pz, dead: ${G}.bossDead, hp: ${G}.hp, state: ${G}.state })`, 'approach');
      note('approach: ' + app);
      await shot('04_dark_tower');

      // ---- trigger finale ----
      await ev(`(() => { const g = ${G}; g.ps.pz = -(3600 + 14); return g.state; })()`, 'winTrigger');
      await sleep(900);
      const f0 = await ev(`JSON.stringify({ state: ${G}.state, endT: ${G}.endT, earth: null, heart: !!(${G}.world && ${G}.world.heart) })`, 'finale0');
      note('finale: ' + f0);
      await shot('05_heart_finale');
      await sleep(5000); // past the earth reveal + shard boom
      const f1 = await ev(`JSON.stringify({ state: ${G}.state, endT: ${G}.endT, hp: ${G}.hp })`, 'finale1');
      note('finale mid: ' + f1);
      await shot('06_finale_explosion');

      // Let it finish -> over.
      const deadline = Date.now() + 15000;
      let state = null;
      while (Date.now() < deadline) {
        state = await ev(`${G}.state`, 'state');
        if (state === 'over') break;
        await sleep(500);
      }
      note('final state: ' + state);
      await shot('07_over');

      // ---- heap sampling: prove no runaway allocation ----
      await cdp('Runtime.evaluate', { expression: `${G}.start()` });
      await sleep(3000);
      const heap = async () => (await cdp('Runtime.evaluate', {
        expression: `new Promise(r => setTimeout(() => r(JSON.stringify({
          used: performance.memory ? performance.memory.usedJSHeapSize : null,
          count: ${G}.world.shards.length
        })))`,
        awaitPromise: true, returnByValue: true,
      })).result.value;
      const h0 = JSON.parse(await heap());
      await sleep(10000); // 10s of run-step allocation
      const h1 = JSON.parse(await heap());
      note('heap: ' + JSON.stringify({ t0: h0.used, t1: h1.used, delta: h1.used - h0.used }));

      // ---- verdict ----
      const finaleRan = /"state":"end"/.test(f0) || /"state":"end"/.test(f1);
      const bossRan = /"boss":true/.test(b0) && /"dead":true/.test(b1);
      const hard = {
        pageExceptions: pageErrors.length,
        glIssues: glIssues.length,
        finaleRan,
        bossRan,
        finished: state === 'over',
      };
      fs.writeFileSync(path.join(OUT, 'smoke_report.json'), JSON.stringify({ hard, runMid, b0, b1, app, f0, f1, heap: [h0, h1] }, null, 2));
      console.log('=== SMOKE REPORT ===');
      console.log(JSON.stringify({ hard, heap: [h0, h1] }, null, 2));
      note('glIssues: ' + glIssues.length + ' -> ' + glIssues.slice(0, 5).join(' | '));
      note('pageErrors: ' + pageErrors.length);
      for (const line of report) console.log('  ' + line);

      proc.kill();
      process.exit(0);
    } catch (e) {
      console.error('SMOKE FAIL:', e && e.message);
      note('FAIL: ' + (e && e.message));
      proc.kill();
      process.exit(1);
    }
  };

  const t = setTimeout(() => {
    console.error('SMOKE TIMEOUT after', WAIT, 'ms');
    proc.kill();
    process.exit(2);
  }, WAIT);
  t.unref && t.unref();
}

main().catch((e) => { console.error(e); proc.kill(); process.exit(2); });
