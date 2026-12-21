// One-shot generator: ports refrence/werewolf_viewer.html M data into
// frontend/src/entities/werewolfMesh.ts (indexed vertices + per-face-vertex colors).
// Usage: node tools/port_mjs.js <source.html> <dest.ts> <EXPORT_PREFIX> <yOffset>
// Run once per reference asset; delete after use.
const fs = require('fs');
const [, , src, dest, prefix, yOffStr] = process.argv;
const yOff = Number(yOffStr || 0);
const s = fs.readFileSync(src, 'utf8');
const line = s.split(/\r?\n/).find((l) => l.includes('const M='));
if (!line) throw new Error('const M= line not found in ' + src);
const M = JSON.parse(line.slice(line.indexOf('const M=') + 8).replace(/;\s*$/, ''));
const r4 = (x) => Math.round(x * 10000) / 10000;

// Build deduped vertex pool with the Y offset baked in.
const map = new Map();
const pool = []; // [x, y, z]
for (const v of M.v) map.set(v[0] + '|' + v[1] + '|' + v[2], pool.length);
const ids = []; // per face-vertex, pool index
for (const f of M.f) {
  for (const vi of f.slice(0, 3)) {
    const v = M.v[vi];
    const key = r4(v[0]) + '|' + r4(v[1] + yOff) + '|' + r4(v[2]);
    let id = map.get(key);
    if (id === undefined) {
      id = pool.length;
      pool.push([r4(v[0]), r4(v[1] + yOff), r4(v[2])]);
      map.set(key, id);
    }
    ids.push(id);
  }
}
const pos = new Float32Array(pool.length * 3);
pool.forEach((p, i) => {
  pos[i * 3] = p[0];
  pos[i * 3 + 1] = p[1];
  pos[i * 3 + 2] = p[2];
});
const col = new Float32Array(ids.length * 3);
let ci = 0;
for (const f of M.f) {
  for (let k = 0; k < 3; k++) {
    col[ci++] = r4(f[3][0] / 255);
    col[ci++] = r4(f[3][1] / 255);
    col[ci++] = r4(f[3][2] / 255);
  }
}
const idx = new Uint32Array(ids);

// Validate before writing.
if ([...pos].some((n) => Number.isNaN(n)) || [...col].some((n) => Number.isNaN(n)))
  throw new Error('NaN in generated arrays');
for (const i of idx) if (i >= pool.length) throw new Error('index out of range: ' + i);
for (const c of col) if (c < 0 || c > 1) throw new Error('color out of range: ' + c);
const ys = [];
for (let i = 1; i < pos.length; i += 3) ys.push(pos[i]);
console.log(prefix, 'pool', pool.length, 'faceVerts', idx.length, 'ymin', Math.min(...ys), 'ymax', Math.max(...ys));

fs.writeFileSync(
  dest,
  [
    `// ${dest.replace(/\\/, '/')} — mesh data ported from ${src.replace(/\\/, '/')} (M JSON).`,
    `// ${prefix}_POS: deduped vertices (Float32Array, y offset ${yOff} baked in so feet sit at 0).`,
    `// ${prefix}_COL: per-face-vertex colors (Float32Array, 0..1), 3 per face.`,
    `// ${prefix}_IDX: per-face-vertex vertex indices (Uint32Array). No shared vertices -> flat facets.`,
    `export const ${prefix}_POS = new Float32Array([${[...pos].join(',')}]);`,
    `export const ${prefix}_COL = new Float32Array([${[...col].join(',')}]);`,
    `export const ${prefix}_IDX = new Uint32Array([${[...idx].join(',')}]);`,
    '',
  ].join('\n')
);
console.log('wrote', dest, fs.statSync(dest).size, 'bytes');
