// Turns what Blender wrote (people.json, people.bin, far.json; scripts/people/*.py) into public/people/people.glb.
// Usage: node scripts/packPeople.mjs <folder> [driver]   with driver: driver.json and driver.bin become public/people/driver.glb
// Two meshes, near and mid, hold everybody one after the other; extras says where each person starts. Key positions (clapping, waving) are stored as distances from the first one.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
const dir = process.argv[2], drv = process.argv[3] === 'driver', name = drv ? 'driver' : 'people', out = `public/people/${name}.glb`, src = JSON.parse(readFileSync(join(dir, name + '.json'))), b = readFileSync(join(dir, name + '.bin')); await MeshoptEncoder.ready;
const arr = (T, [o, n]) => new T(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + n * T.BYTES_PER_ELEMENT)), chunks = [], views = [], accessors = [], meshes = [], nodes = []; let at = 0, plain = 0;
function put(bytes, count, stride, mode) {
  const enc = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), count, stride, mode); while (at % 4) { chunks.push(Buffer.alloc(1)); at++; }
  views.push({ buffer: 1, byteOffset: plain, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride, target: 34962 } : { target: 34963 }), extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: enc.length, byteStride: stride, count, mode } } }); chunks.push(Buffer.from(enc)); at += enc.length; plain += count * stride; return views.length - 1;
}
const acc = (bufferView, componentType, count, type, normalized, extra = {}) => accessors.push({ bufferView, componentType, count, type, ...(normalized ? { normalized } : {}), ...extra }) - 1, q8 = (v) => Math.max(-127, Math.min(127, Math.round(v * 127)));
const box = (a) => { const m = [Infinity, Infinity, Infinity], M = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < a.length; i++) if (i % 4 < 3) { m[i % 4] = Math.min(m[i % 4], a[i]); M[i % 4] = Math.max(M[i % 4], a[i]); } return { min: m, max: M }; }; let extras;
/** Soft directions that came from a lining and look the other way are replaced by those of the shape itself. */
function outward(P, N, T) {
  const F = []; for (let t = 0; t < T.length; t += 3) { const [a, b, c] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3], u = [0, 1, 2].map((q) => P[b + q] - P[a + q]), v = [0, 1, 2].map((q) => P[c + q] - P[a + q]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; F.push(f); }
  const own = new Float64Array(P.length); T.forEach((v, i) => { const f = F[Math.floor(i / 3)]; for (let q = 0; q < 3; q++) own[v * 3 + q] += f[q]; }); let n = 0;
  for (let i = 0; i < P.length / 3; i++) { const l = Math.hypot(own[i * 3], own[i * 3 + 1], own[i * 3 + 2]); if (l < 1e-12) continue; let d = 0; for (let q = 0; q < 3; q++) d += (N[i * 3 + q] * own[i * 3 + q]) / l; if (d < 0.1) { n++; for (let q = 0; q < 3; q++) N[i * 3 + q] = own[i * 3 + q] / l; } } return n;
}
if (drv) {
  let S = 0; for (const m of Object.values(src.meshes)) for (const v of arr(Float32Array, m.pos)) S = Math.max(S, Math.abs(v));
  for (const [name, l] of Object.entries(src.meshes)) {
    const P = arr(Float32Array, l.pos), N = arr(Float32Array, l.nor), K = arr(Uint8Array, l.kind), T = arr(Uint32Array, l.tri), U = l.uv && arr(Float32Array, l.uv), W = l.w && arr(Float32Array, l.w), C = l.col && arr(Float32Array, l.col), [re, n] = MeshoptEncoder.reorderMesh(T, true, true), from = new Uint32Array(n); re.forEach((to, i) => { if (to < n) from[to] = i; }); const pos = [], nor = [], uv = [], w = [], col = [];
    for (const i of from) { for (let c = 0; c < 3; c++) { pos.push(Math.round((P[i * 3 + c] / S) * 32767)); nor.push(q8(N[i * 3 + c])); } pos.push(0); nor.push(K[i]); if (U) uv.push(Math.round(Math.min(1, Math.max(0, U[i * 2])) * 65535), Math.round(Math.min(1, Math.max(0, 1 - U[i * 2 + 1])) * 65535)); if (W) { const a = Math.round(W[i * 3] * 255), h = Math.round(W[i * 3 + 2] * 255); w.push(a, 255 - a - h, h, 0); } if (C) for (let c = 0; c < 4; c++) col.push(Math.round(Math.sqrt(Math.min(1, Math.max(0, C[i * 4 + c]))) * 255)); }
    const A = (T, a, stride, ct, type, norm, extra) => acc(put(new T(a), n, stride, 'ATTRIBUTES'), ct, n, type, norm, extra), attributes = { POSITION: A(Int16Array, pos, 8, 5122, 'VEC3', true, box(pos)), NORMAL: A(Int8Array, nor, 4, 5120, 'VEC4', true) }; if (U) attributes.TEXCOORD_0 = A(Uint16Array, uv, 4, 5123, 'VEC2', true); if (W) attributes._WEIGHT = A(Uint8Array, w, 4, 5121, 'VEC4', true); if (C) attributes.COLOR_0 = A(Uint8Array, col, 4, 5121, 'VEC4', true); // square root of the colour, and of the shade
    meshes.push({ name, primitives: [{ attributes, indices: acc(put(T, T.length, 4, 'TRIANGLES'), 5125, T.length, 'SCALAR') }] }); nodes.push({ name, mesh: nodes.length, scale: [S, S, S] }); console.log(name, n, 'corners', T.length / 3, 'triangles');
  }
  extras = { joints: src.joints, eye: src.eye, wheel: src.wheel, tint: src.tint, tintBody: src.tint_body, tilt: 0.37, R: 0.176, ha: 0.17 };
} else {
const far = JSON.parse(readFileSync(join(dir, 'far.json'))); let S = 0, D = 0; for (const w of src.who) for (const l of Object.values(w.levels)) { const p = arr(Float32Array, l.pos); for (const v of p) S = Math.max(S, Math.abs(v)); for (const k of w.keys) { const q = arr(Float32Array, l['pos' + k]); for (let i = 0; i < q.length; i++) D = Math.max(D, Math.abs(q[i] - p[i])); } }
const people = src.who.map((w) => ({ name: w.name, tint: w.tint, keys: w.keys.length, near: [], mid: [] }));
for (const lv of ['near', 'mid']) {
  const all = { pos: [], nor: [], uv: [], p1: [], p2: [], n1: [], n2: [], ix: [] }; let nv = 0;
  src.who.forEach((w, wi) => {
    const l = w.levels[lv], P = arr(Float32Array, l.pos), N = arr(Float32Array, l.nor), U = arr(Float32Array, l.uv), K = arr(Uint8Array, l.kind), T = arr(Uint32Array, l.tri), n = K.length;
    const k1 = w.keys[0] !== undefined ? [arr(Float32Array, l['pos' + w.keys[0]]), arr(Float32Array, l['nor' + w.keys[0]])] : null, k2 = w.keys[1] !== undefined ? [arr(Float32Array, l['pos' + w.keys[1]]), arr(Float32Array, l['nor' + w.keys[1]])] : null;
    const turned = [[P, N], ...(k1 ? [k1] : []), ...(k2 ? [k2] : [])].map(([p, m]) => outward(p, m, T)); const [re, used] = MeshoptEncoder.reorderMesh(T, true, true), from = new Uint32Array(used); re.forEach((to, i) => { if (to < used) from[to] = i; }); console.log(' ', w.name, lv, 'directions put right', turned.join(' '));
    people[wi][lv] = [nv, used, all.ix.length, T.length]; for (const i of T) all.ix.push(i);
    for (let v = 0; v < used; v++) { const i = from[v], a = i * 3; for (let c = 0; c < 3; c++) { all.pos.push(Math.round((P[a + c] / S) * 32767)); all.nor.push(q8(N[a + c])); } all.pos.push(0); all.nor.push(K[i]); all.uv.push(Math.round(Math.min(1, Math.max(0, U[i * 2])) * 65535), Math.round(Math.min(1, Math.max(0, 1 - U[i * 2 + 1])) * 65535));
      for (const [k, p, m] of [[k1, all.p1, all.n1], [k2, all.p2, all.n2]]) { for (let c = 0; c < 3; c++) { p.push(k ? Math.round(((k[0][a + c] - P[a + c]) / D) * 32767) : 0); m.push(k ? q8((k[1][a + c] - N[a + c]) / 2) : 0); } p.push(0); m.push(0); } }
    nv += used; if (used > n) throw new Error('more corners than before');
  });
  const A = (T, a, stride, ct, type, norm, extra) => acc(put(new T(a), nv, stride, 'ATTRIBUTES'), ct, nv, type, norm, extra);
  const attributes = { POSITION: A(Int16Array, all.pos, 8, 5122, 'VEC3', true, box(all.pos)), NORMAL: A(Int8Array, all.nor, 4, 5120, 'VEC4', true), TEXCOORD_0: A(Uint16Array, all.uv, 4, 5123, 'VEC2', true), _POS1: A(Int16Array, all.p1, 8, 5122, 'VEC4', true), _POS2: A(Int16Array, all.p2, 8, 5122, 'VEC4', true), _NOR1: A(Int8Array, all.n1, 4, 5120, 'VEC4', true), _NOR2: A(Int8Array, all.n2, 4, 5120, 'VEC4', true) };
  const ix = new Uint32Array(all.ix); meshes.push({ name: lv, primitives: [{ attributes, indices: acc(put(ix, ix.length, 4, 'TRIANGLES'), 5125, ix.length, 'SCALAR') }] }); nodes.push({ name: lv, mesh: nodes.length, scale: [S, S, S] }); console.log(lv, nv, 'corners', ix.length / 3, 'triangles');
}
extras = { move: D, people, far };
}
while (at % 4) { chunks.push(Buffer.alloc(1)); at++; }
const json = { asset: { version: '2.0', generator: 'packPeople' }, extensionsUsed: ['EXT_meshopt_compression'], extensionsRequired: ['EXT_meshopt_compression'], extras, buffers: [{ byteLength: at }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }], bufferViews: views, accessors, meshes, nodes, scenes: [{ nodes: nodes.map((_, i) => i) }], scene: 0 };
let text = Buffer.from(JSON.stringify(json)); while (text.length % 4) text = Buffer.concat([text, Buffer.from(' ')]); const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + at, 8); head.writeUInt32LE(text.length, 12); head.writeUInt32LE(0x4e4f534a, 16); mid.writeUInt32LE(at, 0); mid.writeUInt32LE(0x004e4942, 4);
writeFileSync(out, Buffer.concat([head, text, mid, ...chunks])); console.log(out, Math.round((28 + text.length + at) / 1024), 'kB, unpacked', Math.round(plain / 1024), 'kB');
