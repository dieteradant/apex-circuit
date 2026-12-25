// Packs the race cars of the hero kit (hero4/src/pack.py) into the files the game loads. Parts are known by name: <group>/<part>, materials by name, places (lamps, pipe, driver) by the file's extras.
// Usage: node_modules/.bin/tsx scripts/packHero.ts <folder with <kind>_near.glb, _mid.glb, _far.glb and the three sheets> [kind …]
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { CELL, FILE_TEX as TEX, OWN, type CarMeta, type LevelMeta, type Sheets } from '../src/render/carFile';
import { Glow } from '../src/render/carMesh';

type V3 = [number, number, number];
/** What the program cannot see for itself: height of the number plate on the tail of a road car, and how many louvres cover the rear window (the far version has a plain pane there, which would mirror the sky). */
const KIND: Record<string, { plate: number }> = { ostra: { plate: 0.43 }, coupe: { plate: 0.42 } };
const RIM = new Set(['rim', 'rimlight', 'cut', 'machined']);
const TREAD = 0.262; // share of the way round a tyre's section where the side wall ends (tyretex in mats.py)
/** How deep behind the wheel's outer plane its spokes reach; what lies deeper is barrel or brake. */
const spokeDepth = (tris: Tri[], r: number) => { let d = 0.04; for (const t of tris) if (RIM.has(t.mat)) { const m = t.c.map((c) => Math.hypot(c.p[1], c.p[2])); if (Math.max(...m) < r * 0.7 && Math.min(...m) > r * 0.3) d = Math.max(d, -Math.min(...t.c.map((c) => c.p[0]))); } return Math.min(d + 0.004, 0.16); };

// ---------------------------------------------------------------- reading
/** Corners of triangles, not shared; `of` says which part of the car a triangle belongs to. */
interface Corner { p: V3; n: V3; uv: [number, number]; ao: number; c: V3; r: number; m: number; glow: number; tex: number }
interface Tri { c: [Corner, Corner, Corner]; mat: string; key: string; group: string; part: number }
interface Extras { facts: Record<'hands' | 'skull' | 'pipe' | 'head' | 'tail', V3 | null>; sheets: Sheets }
interface Source { tris: Tri[]; wheels: Record<'front' | 'rear', { at: V3; tris: Tri[] }>; extras: Extras }
function read(file: string): Source {
  const b = readFileSync(file), nj = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + nj)), bin = b.subarray(28 + nj), out: Source = { tris: [], wheels: { front: { at: [0, 0, 0], tris: [] }, rear: { at: [0, 0, 0], tris: [] } }, extras: j.extras };
  const acc = (i: number) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = ({ SCALAR: 1, VEC2: 2, VEC3: 3 } as Record<string, number>)[a.type], s = bin.subarray(v.byteOffset, v.byteOffset + a.count * n * 4), q = s.buffer.slice(s.byteOffset, s.byteOffset + s.byteLength) as ArrayBuffer; return a.componentType === 5126 ? new Float32Array(q) : new Uint32Array(q); };
  const mesh = (i: number, group: string, part: string, to: Tri[]) => { for (const pr of j.meshes[i].primitives) {
    const m = j.materials[pr.material], name = m.name as string, f = m.pbrMetallicRoughness, P = acc(pr.attributes.POSITION), N = acc(pr.attributes.NORMAL), U = acc(pr.attributes.TEXCOORD_0), A = acc(pr.attributes.TEXCOORD_1), ix = acc(pr.indices);
    const c = (v: number): Corner => ({ p: [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], n: [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]], uv: [U[v * 2], U[v * 2 + 1]], ao: A[v * 2], c: [f.baseColorFactor[0], f.baseColorFactor[1], f.baseColorFactor[2]], r: f.roughnessFactor, m: f.metallicFactor, glow: 0, tex: 0 });
    for (let t = 0; t < ix.length; t += 3) to.push({ c: [c(ix[t]), c(ix[t + 1]), c(ix[t + 2])], mat: name, key: part, group, part: 0 }); } };
  for (const g of j.nodes[j.scenes[0].nodes[0]].children) { const o = j.nodes[g], w = /^wheel_(front|rear)_(left|right)$/.exec(o.name); if (w) { if (w[2] === 'left') { const q = out.wheels[w[1] as 'front']; q.at = o.translation; for (const c of o.children) mesh(j.nodes[c].mesh, 'wheel', j.nodes[c].name, q.tris); } } else for (const c of o.children ?? []) mesh(j.nodes[c].mesh, o.name, j.nodes[c].name, out.tris); }
  return out;
}

// ---------------------------------------------------------------- sorting out the parts
/** What the game puts in place of a material: its own patterns, and the lamp circuits. */
const LOOK: Record<string, Partial<Corner>> = { paint: { tex: TEX.paint, r: 0.4, m: 0, c: [1, 1, 1], ao: 1 }, carbon: { tex: TEX.carbon }, trim: { tex: TEX.grain }, satin: { tex: TEX.grain }, mesh: { tex: TEX.mesh }, slats: { tex: TEX.slats }, radiator: { tex: TEX.slats }, gloss: { tex: TEX.gloss }, lamp: { glow: Glow.day }, lamp_dim: { glow: Glow.day }, tail: { glow: Glow.tail, c: [0.35, 0.004, 0.004] }, tail_dim: { glow: Glow.brake, c: [0.2, 0.004, 0.004] }, amber: { glow: Glow.turn }, redlens: { glow: Glow.tail } };
interface Sorted { main: Tri[]; badge: Tri[]; aero: Tri[]; dress: Tri[]; glass: Tri[]; brake: { front: Tri[]; rear: Tri[] }; facts: { head: V3 | null; tail: V3 | null; pipe: V3 | null; skull: V3 | null; hands: V3 | null } }
function sort(s: Source, level: 'near' | 'mid' | 'far'): Sorted {
  const o: Sorted = { main: [], badge: [], aero: [], dress: [], glass: [], brake: { front: [], rear: [] }, facts: s.extras.facts }, by = new Map<string, Tri[]>();
  for (const t of s.tris) { const k = `${t.group}/${t.key}`; (by.get(k) ?? by.set(k, []).get(k)!).push(t); }
  for (const [k, tris] of by) {
    const [group, part] = k.split('/'), mat = tris[0].mat, look = LOOK[mat] ?? {}, print = part.endsWith('_border'); let lo = 9, hi = -9; for (const t of tris) for (const c of t.c) { lo = Math.min(lo, c.p[1]); hi = Math.max(hi, c.p[1]); }
    for (const t of tris) for (const c of t.c) {
      Object.assign(c, look); if (mat === 'paint') { c.m = level === 'near' ? 1 : 0; /* the sheet of normals belongs to the near mesh */ c.c = print ? [0, 0, 0] : [1, 1, 1]; }
      if (part === 'unit_core') c.glow = Glow.head;
      if (mat === 'glass') { const pane = /^(screen|side|rear)_glass$|^engine_far$/.test(part); if (pane) { c.uv = [1 + (part[0] === 's' && part[1] === 'c' ? 0.1 : part[0] === 's' ? 1 : 2.2), (c.p[1] - lo) / Math.max(hi - lo, 1e-3)]; c.c = [0.0035, 0.0046, 0.005]; c.ao = 0.4; } else { c.uv = [0, 0]; c.c = part === 'tail_lens' ? [0.03, 0.012, 0.012] : [0.9, 0.92, 0.94]; c.ao = part === 'tail_lens' ? 0.10 : 0.05; } }
    }
    if (mat === 'glass') { o.glass.push(...tris); continue; }
    if (group === 'brake') { for (const t of tris) if (t.c[0].p[0] > 0) { const a = t.c[0].p[2] > 0 ? 'front' : 'rear', at = s.wheels[a].at; o.brake[a].push({ ...t, c: t.c.map((c) => ({ ...c, p: [c.p[0] - at[0], c.p[1] - at[1], c.p[2] - at[2]] as V3 })) as Tri['c'] }); } continue; }
    (group === 'badge' ? o.badge : group === 'race' ? o.aero : o.main).push(...tris);
  }
  return o;
}

// ---------------------------------------------------------------- writing
interface Built { p: number[]; n: number[]; uv: number[]; col: number[]; mat: number[]; wheel: number[]; ix: number[]; ranges: number[] }
const blank = (): Built => ({ p: [], n: [], uv: [], col: [], mat: [], wheel: [], ix: [], ranges: [0] });
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
/** Adds triangles as one range. Corners that agree in everything become one. */
function put(b: Built, tris: Tri[], wheel = 0) {
  const seen = new Map<string, number>(); for (const t of tris) { const I = t.c.map((c) => {
    const P = c.p.map((v) => Math.round(v * 12600)), N = c.n.map((v) => Math.round(v * 4000)), u = c.uv.map((v) => Math.round(v * (c.tex === TEX.paint ? 60000 : 4000))), C = [...c.c.map((v) => byte(Math.sqrt(Math.max(v, 0)) * 255)), byte(c.ao * 255)], A = [byte(c.r * 255), byte(c.m * 255), byte(c.glow * 20), byte(c.tex * 20)], k = [...P, ...N, ...u, ...C, ...A].join(); let i = seen.get(k);
    if (i === undefined) { i = b.p.length / 3; seen.set(k, i); b.p.push(...c.p); const l = Math.hypot(...c.n) || 1; b.n.push(c.n[0] / l, c.n[1] / l, c.n[2] / l); b.uv.push(...c.uv); b.col.push(...C); b.mat.push(...A); b.wheel.push(wheel); } return i; }); if (I[0] !== I[1] && I[1] !== I[2] && I[0] !== I[2]) b.ix.push(...I); }
  b.ranges.push(b.ix.length);
}
/** Order that suits the card's memory, each range by itself. */
function tidy(b: Built) { for (let i = 1; i < b.ranges.length; i++) { const [a, e] = [b.ranges[i - 1], b.ranges[i]]; if (e - a < 6) continue; const part = new Uint32Array(b.ix.slice(a, e)), used = [...new Set(part)], back = new Map(used.map((v, k) => [v, k])), local = part.map((v) => back.get(v)!), [remap, n] = MeshoptEncoder.reorderMesh(local, true, true); void n; for (let k = 0; k < local.length; k++) b.ix[a + k] = local[k]; const inv = new Map<number, number>(); remap.forEach((to, from) => inv.set(to, used[from])); for (let k = a; k < e; k++) b.ix[k] = inv.get(b.ix[k])!; }
  // corners in the order of first use
  const to = new Int32Array(b.p.length / 3).fill(-1), o = blank(); for (const v of b.ix) if (to[v] < 0) { to[v] = o.p.length / 3; o.p.push(...b.p.slice(v * 3, v * 3 + 3)); o.n.push(...b.n.slice(v * 3, v * 3 + 3)); o.uv.push(...b.uv.slice(v * 2, v * 2 + 2)); o.col.push(...b.col.slice(v * 4, v * 4 + 4)); o.mat.push(...b.mat.slice(v * 4, v * 4 + 4)); o.wheel.push(b.wheel[v]); } b.ix = b.ix.map((v) => to[v]); Object.assign(b, { p: o.p, n: o.n, uv: o.uv, col: o.col, mat: o.mat, wheel: o.wheel }); return b; }

class Writer {
  views: { d: Uint8Array; ext: object | null }[] = []; json: { accessors: object[]; meshes: object[]; nodes: object[] } = { accessors: [], meshes: [], nodes: [] };
  private view(raw: Uint8Array, count: number, stride: number, mode: 'ATTRIBUTES' | 'TRIANGLES', filter = 'NONE') { const d = MeshoptEncoder.encodeGltfBuffer(raw, count, stride, mode, 0); this.views.push({ d, ext: { count, byteStride: stride, mode, filter, byteLength: d.length, raw: raw.length } }); return this.views.length - 1; }
  private acc(view: number, componentType: number, type: string, count: number, more: object = {}) { this.json.accessors.push({ bufferView: view, componentType, type, count, ...more }); return this.json.accessors.length - 1; }
  plain(d: Uint8Array) { this.views.push({ d, ext: null }); return this.views.length - 1; }
  mesh(name: string, b: Built) {
    const n = b.p.length / 3, S = 2.6 / 32767, P = new Int16Array(n * 4), U = new Int16Array(n * 2); let top = 1e-6; const inSheet = (i: number) => b.mat[(i >> 1) * 4 + 3] === TEX.paint * 20; b.uv.forEach((v, i) => { if (!inSheet(i)) top = Math.max(top, Math.abs(v)); }); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) { for (let q = 0; q < 3; q++) { P[i * 4 + q] = Math.round(b.p[i * 3 + q] / S); lo[q] = Math.min(lo[q], P[i * 4 + q]); hi[q] = Math.max(hi[q], P[i * 4 + q]); } for (let q = 0; q < 2; q++) U[i * 2 + q] = Math.round((inSheet(i * 2) ? b.uv[i * 2 + q] * 2 - 1 : b.uv[i * 2 + q] / top) * 32767); }
    const N = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) N[i * 4 + q] = b.n[i * 3 + q]; const u8 = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    const attributes: Record<string, number> = { POSITION: this.acc(this.view(u8(P), n, 8, 'ATTRIBUTES'), 5122, 'VEC3', n, { min: lo, max: hi }), NORMAL: this.acc(this.view(MeshoptEncoder.encodeFilterOct(N, n, 8, 12), n, 8, 'ATTRIBUTES', 'OCTAHEDRAL'), 5122, 'VEC3', n, { normalized: true }), _ACOL: this.acc(this.view(new Uint8Array(b.col), n, 4, 'ATTRIBUTES'), 5121, 'VEC4', n, { normalized: true }), _AMAT: this.acc(this.view(new Uint8Array(b.mat), n, 4, 'ATTRIBUTES'), 5121, 'VEC4', n, { normalized: true }) };
    if (top > 1e-3) attributes._CHART = this.acc(this.view(u8(U), n, 4, 'ATTRIBUTES'), 5122, 'VEC2', n, { normalized: true }); if (b.wheel.some((v) => v)) { const w = new Uint8Array(n * 4); b.wheel.forEach((v, i) => (w[i * 4] = v)); attributes._WHEEL = this.acc(this.view(w, n, 4, 'ATTRIBUTES'), 5121, 'SCALAR', n); }
    const I = new Uint32Array(b.ix); this.json.meshes.push({ name, primitives: [{ attributes, indices: this.acc(this.view(u8(I), I.length, 4, 'TRIANGLES'), 5125, 'SCALAR', I.length) }], extras: { chart: top, ranges: b.ranges } }); this.json.nodes.push({ name, mesh: this.json.meshes.length - 1, scale: [S, S, S] });
  }
  file(meta: CarMeta) {
    let at = 0; const parts: Uint8Array[] = [], views = this.views.map(({ d, ext }) => { const v = ext ? { buffer: 1, byteOffset: 0, byteLength: (ext as { raw: number }).raw, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: at, ...ext, raw: undefined } } } : { buffer: 0, byteOffset: at, byteLength: d.length }; const pad = (4 - (d.length % 4)) % 4; parts.push(d, new Uint8Array(pad)); at += d.length + pad; return v; });
    const bin = Buffer.concat(parts), text = JSON.stringify({ asset: { version: '2.0', generator: 'scripts/packCars.ts' }, extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], buffers: [{ byteLength: bin.length }, { byteLength: this.views.reduce((s, v) => s + ((v.ext as { raw?: number })?.raw ?? 0), 0), extensions: { EXT_meshopt_compression: { fallback: true } } }], bufferViews: views, ...this.json, scenes: [{ nodes: this.json.nodes.map((_, i) => i) }], scene: 0, extras: meta }), js = Buffer.from(text + ' '.repeat((4 - (Buffer.byteLength(text) % 4)) % 4)), h = Buffer.alloc(20); h.write('glTF', 0, 'latin1'); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + bin.length, 8); h.writeUInt32LE(js.length, 12); h.write('JSON', 16, 'latin1'); const h2 = Buffer.alloc(8); h2.writeUInt32LE(bin.length, 0); h2.write('BIN\0', 4, 'latin1'); return Buffer.concat([h, js, h2, bin]);
  }
}

// ---------------------------------------------------------------- wheels
/** Into the frame of the game's wheels: middle of the tyre at x = 0, outer face at +w/2. Tyres take the game's own picture of rubber, tread and lettering. */
function wheel(tris: Tri[], w: number, /** fast: one clean slice of the picture all the way round, so that lettering and cuts blur into plain rings; far: no picture */ look: 'fine' | 'fast' | 'far' = 'fine'): Tri[] {
  const [u0, a0, , a1] = CELL.wall, [, b0, , b1] = CELL.tread, out: Tri[] = []; void u0;
  for (const t of tris) {
    const c = t.c.map((q) => ({ ...q, p: [q.p[0] + w / 2, q.p[1], q.p[2]] as V3 })) as Tri['c'], q: Tri = { ...t, c };
    if (t.mat !== 'rubber') { for (const k of c) k.uv = [0, 0]; out.push(q); continue; }
    const v = (t.c[0].uv[1] + t.c[1].uv[1] + t.c[2].uv[1]) / 3, out_ = (t.c[0].p[0] + t.c[1].p[0] + t.c[2].p[0]) / 3 > -w / 2, side = v < TREAD || v > 1 - TREAD, wall = side && out_, inner = side && !out_;
    c.forEach((k, i) => { const [u, s0] = t.c[i].uv, turn = u + 0.25, s = s0 > 0.5 && !(v < TREAD) ? 1 - s0 : s0; // the picture is the same from both sides
      k.r = 0.9; k.m = 0; if (look === 'far' || inner) { k.tex = 0; k.uv = [0, 0]; k.c = inner ? [0.023, 0.023, 0.022] : [0.05, 0.042, 0.037]; } else { k.tex = 1; k.c = [0.093, 0.08, 0.075]; k.uv = wall ? [look === 'fast' ? 0.335 : (1 - turn) * 2, a1 - 0.002 + (a0 + 0.004 - a1) * Math.min(s / TREAD, 1)]   : [look === 'fast' ? 0.0127 : turn * 4, b0 + 0.003 + (b1 - b0 - 0.006) * Math.min(Math.max((s0 - TREAD) / (1 - 2 * TREAD), 0), 1)]; const dust = wall ? 0.05 + 0.22 * Math.exp(-(((s - 0.04) / 0.05) ** 2)) + 0.2 * Math.exp(-(((s - TREAD) / 0.05) ** 2)) : 0.16; k.c = k.c.map((x, d) => x + ([0.2, 0.178, 0.15][d] - x) * dust) as V3; } });
    out.push(q);
  }
  return out;
}
const ROW = 48, ALONG = 32, OPEN = 0.74, SIDE = 200;
/** Closes the hole behind the hub of a fast wheel: the shade between things (post.ts) looks at solid surfaces only and would darken the hole through the disc of the spokes. */
function plug(r: number, x: number): Tri[] {
  const n = 20, C = (rr: number, a: number): Corner => ({ p: [x, Math.cos(a) * rr, Math.sin(a) * rr], n: [1, 0, 0], uv: [0, 0], c: [0.012, 0.012, 0.013], ao: 0.6, r: 0.7, m: 0, glow: Glow.none, tex: TEX.none });
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; return { mat: 'plug', key: 'plug', group: 'wheel', c: [C(0, 0), C(r, a), C(r, b)] } as unknown as Tri; });
}
const AIR = 1.04;
/** Parts of a wheel drawn flat from in front: how deep they lie, then normal and shaded colour, pixel by pixel. */
function flat(tris: Tri[], r: number) {
  const S = SIDE, z = new Float32Array(S * S).fill(-9), px = new Float32Array(S * S * 6), G = AIR;
  for (const t of tris) { if (t.mat === 'rubber') continue; const P = t.c.map((c) => [(c.p[1] / r / G * 0.5 + 0.5) * S, (c.p[2] / r / G * 0.5 + 0.5) * S, c.p[0]]), [a, b, c] = P, det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(det) < 1e-9) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)); y < S && y + 0.5 <= Math.max(a[1], b[1], c[1]); y++) for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)); x < S && x + 0.5 <= Math.max(a[0], b[0], c[0]); x++) { const u = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / det, v = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / det, w = 1 - u - v, k = y * S + x; if (u < 0 || v < 0 || w < 0) continue; const d = w * a[2] + u * b[2] + v * c[2]; if (d <= z[k]) continue; z[k] = d; for (let q = 0; q < 3; q++) { px[k * 6 + q] = w * t.c[0].n[q] + u * t.c[1].n[q] + v * t.c[2].n[q]; px[k * 6 + 3 + q] = t.c[0].c[q] * t.c[0].ao; } } }
  return { z, px };
}
/** What a camera sees of the spokes at speed: drawn flat from in front, then averaged along the way they travel (the same sums as smearPicture in wheels.ts). */
function smear(tris: Tri[], r: number) {
  const S = SIDE, deepest = spokeDepth(tris, r), G = AIR, { z, px } = flat(tris, r);
  const hit = (a: number, t: number) => { const k = Math.min(S - 1, Math.floor((Math.sin(a) * t * 0.5 + 0.5) * S)) * S + Math.min(S - 1, Math.floor((Math.cos(a) * t * 0.5 + 0.5) * S)); return z[k] > -deepest ? k : -1; };
  // How often the pattern repeats in one turn: the count of spokes for which it agrees best with itself
  const K = 720, line = Array.from({ length: K }, (_, i) => [0.5, 0.62, 0.74].reduce((s, t) => s + (hit((i / K) * Math.PI * 2, t) >= 0 ? 1 : 0), 0)); let N = 5, best = -1; for (let n = 3; n <= 24; n++) { let s = 0; for (let i = 0; i < K; i++) s += Math.abs(line[i] - line[Math.round(i + K / n) % K]); s = 1 - s / K; if (s > best + 0.02) { best = s; N = n; } }
  const share = (Math.PI * 2) / N, n = 24, sum = new Float32Array(ROW * ALONG * 7), depth: number[] = [], H = ROW, col = new Uint8Array(ALONG * H * 4), nor = new Uint8Array(ALONG * H * 4), cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
  for (let j = 0; j < ROW; j++) { const deep: number[] = []; for (let i = 0; i < ALONG; i++) { const s = (j * ALONG + i) * 7; for (let g = 0; g < n; g++) { const a = ((i + 0.5) / ALONG) * share + ((g + 0.5) / n - 0.5) * share * OPEN, k = hit(a, ((j / (ROW - 1)) * 0.95) / G); if (k < 0) continue; deep.push(z[k]); const P = k * 6, ca = Math.cos(a), sa = Math.sin(a), y = px[P + 1], zz = px[P + 2]; sum[s]++; sum[s + 1] += y * ca + zz * sa; sum[s + 2] += zz * ca - y * sa; sum[s + 3] += px[P]; for (let q = 0; q < 3; q++) sum[s + 4 + q] += px[P + 3 + q]; } } deep.sort((a, b) => a - b); depth.push(deep.length ? deep[deep.length >> 1] : NaN); }
  for (let j = 0; j < ROW; j++) for (let i = 0; i < ALONG; i++) { const s = [0, 0, 0, 0, 0, 0, 0], o = (j * ALONG + i) * 4; for (let b = -1; b < 2; b++) for (let a = -2; a < 3; a++) { const k = (cl(j + b, 0, ROW - 1) * ALONG + ((i + a + ALONG) % ALONG)) * 7, w = (b ? 1 : 2) * (3 - Math.abs(a)); for (let q = 0; q < 7; q++) s[q] += (sum[k + q] * w) / 36; } const c = Math.max(s[0], 1e-3), y = s[1] / c, x = s[2] / c, f = s[3] / c, own = Math.hypot(x, y, f), l = Math.hypot(x, y, f + 0.45) || 1; for (let q = 0; q < 3; q++) { col[o + q] = Math.sqrt(Math.min(1, s[4 + q] / c)) * 255; nor[o + q] = ([y, x, f + 0.45][q] / l) * 127 + 128; } col[o + 3] = (s[0] / n) * 255; nor[o + 3] = Math.max(0, 1 - own) * 255; }
  const at = Array.from({ length: 10 }, (_, i) => { const v = depth[Math.round((i / 9) * (ROW - 1))]; return Number.isFinite(v) ? v : -0.03; }); return { col, nor, spokes: N, profile: at };
}

/**
 * Wheels of the middle and far version at speed: a closed disc in place of the spokes, in the same mesh. The shader shows one or the other (carFilePaint.ts).
 * Its corners hold what the near version mixes in the picture: the spokes' mean colour round each ring, thinned by the gaps, over the barrel, brake disc and caliper behind.
 */
function spun(sm: ReturnType<typeof smear>, all: Tri[], isSpoke: (t: Tri) => boolean, caliper: Tri[], w: { r: number; w: number }, seg: number, rows: number): Tri[] {
  const back = flat([...all.filter((t) => t.mat !== 'rubber' && !isSpoke(t)), ...caliper], w.r), S = SIDE, C: Corner[][] = [];
  for (let j = 0; j <= rows; j++) {
    const f = j / rows, row = Math.round(f * (ROW - 1)), at = f * (sm.profile.length - 1), i0 = Math.min(Math.floor(at), sm.profile.length - 2), x = w.w / 2 + sm.profile[i0] + (sm.profile[i0 + 1] - sm.profile[i0]) * (at - i0), mean = [0, 0, 0, 0]; for (let i = 0; i < ALONG; i++) { const o = (row * ALONG + i) * 4, a = sm.col[o + 3] / 255; for (let q = 0; q < 3; q++) mean[q] += Math.min(0.9, (sm.col[o + q] / 255) ** 2 * 1.35) * a / ALONG; mean[3] += a / ALONG; }
    C.push(Array.from({ length: seg }, (_, i): Corner => {
      const a = (i / seg) * Math.PI * 2, behind = [0, 0, 0]; let n = 0; for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const b = a + ((u / 5) * Math.PI * 2) / seg, t = Math.max(0, f + v / 5 / rows) * 0.97 / AIR, k = Math.min(S - 1, Math.floor((Math.sin(b) * t * 0.5 + 0.5) * S)) * S + Math.min(S - 1, Math.floor((Math.cos(b) * t * 0.5 + 0.5) * S)); n++; if (back.z[k] > -8) for (let q = 0; q < 3; q++) behind[q] += back.px[k * 6 + 3 + q]; else for (let q = 0; q < 3; q++) behind[q] += 0.006; }
      return { p: [x, Math.cos(a) * w.r * 0.97 * f, Math.sin(a) * w.r * 0.97 * f], n: [1, 0, 0], uv: [0, 0], ao: 0.9, c: [0, 1, 2].map((q) => mean[q] + (behind[q] / n) * (1 - mean[3])) as V3, r: 0.5, m: 0.35 * mean[3], glow: Glow.none, tex: TEX.spun }; }));
  }
  const out: Tri[] = []; for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const q = (i + 1) % seg, a = C[j][i], b = C[j + 1][i], c = C[j + 1][q], d = C[j][q]; for (const t of j ? [[a, b, c], [a, c, d]] : [[a, b, c]]) out.push({ mat: 'spun', key: 'spun', group: 'wheel', part: 0, c: t.map((k) => ({ ...k })) as Tri['c'] }); } return out;
}

// ---------------------------------------------------------------- one kind
function shadow(main: Tri[], aero: Tri[], wheels: Sorted, s: Source): [Tri[], Tri[]] {
  void wheels; const solid = (t: Tri) => ['paint', 'carbon', 'gloss', 'trim', 'satin', 'interior', 'soot'].includes(t.mat) && t.group !== 'interior', make = (l: Tri[], share: number) => {
    const b = blank(), key = new Map<string, number>(); for (const t of l.filter(solid)) { const I = t.c.map((c) => { const k = c.p.map((v) => Math.round(v * 2000)).join(); let i = key.get(k); if (i === undefined) { i = b.p.length / 3; key.set(k, i); b.p.push(...c.p); b.n.push(0, 0, 0); } for (let q = 0; q < 3; q++) b.n[i * 3 + q] += c.n[q]; return i; }); if (I[0] !== I[1] && I[1] !== I[2] && I[2] !== I[0]) b.ix.push(...I); }
    if (!b.ix.length) return []; const P = new Float32Array(b.p), [ix] = MeshoptSimplifier.simplify(new Uint32Array(b.ix), P, 3, Math.floor((b.ix.length * share) / 3) * 3, 0.006, ['ErrorAbsolute', 'Prune']), o: Tri[] = [], C = (i: number): Corner => { const l = Math.hypot(b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2]) || 1; return { p: [0, 1, 2].map((q) => b.p[i * 3 + q] - (b.n[i * 3 + q] / l) * 0.006) as V3, n: [0, 1, 0], uv: [0, 0], ao: 0, c: [0, 0, 0], r: 1, m: 0, glow: 0, tex: 0 }; };
    for (let i = 0; i < ix.length; i += 3) o.push({ c: [C(ix[i]), C(ix[i + 1]), C(ix[i + 2])], mat: 'shadow', key: 'shadow', group: 'shadow', part: 0 }); return o; };
  const out = make(main, 0.3), add = (P: V3[]) => { for (let i = 1; i + 1 < P.length; i++) out.push({ c: [P[0], P[i], P[i + 1]].map((p) => ({ p, n: [0, 1, 0], uv: [0, 0], ao: 0, c: [0, 0, 0], r: 1, m: 0, glow: 0, tex: 0 })) as unknown as Tri['c'], mat: 'shadow', key: 'shadow', group: 'shadow', part: 0 }); };
  for (const k of ['front', 'rear'] as const) { const w = s.wheels[k]; let R = 0, x = 0; for (const t of w.tris) for (const c of t.c) { R = Math.max(R, Math.hypot(c.p[1], c.p[2])); x = Math.min(x, c.p[0]); } R -= 0.004; for (const sg of [1, -1]) { const n = 18, ring = (d: number) => Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * Math.PI * 2 * sg; return [sg * (w.at[0] - d), w.at[1] + Math.cos(a) * R, w.at[2] - Math.sin(a) * R]; }), A = ring(0.02), B = ring(-x - 0.01); add(A); add([...B].reverse()); for (let i = 0; i < n; i++) { const q = (i + 1) % n; add([A[i], B[i], B[q], A[q]]); } } }
  return [out, make(aero, 0.4)];
}

async function pack(dir: string, kind: string, to: string) {
  const load = (l: string) => read(join(dir, `${kind}_${l}.glb`)), near = load('near'), midS = load('mid'), farS = load('far'), W = new Writer(), N = sort(near, 'near'), F = N.facts, levels: LevelMeta[] = [], M = sort(midS, 'mid'), G = sort(farS, 'far');
  // ---- sizes, from the painted body without wing, mirrors and decals
  const size = { w: 0, h: 0, nose: 0, tail: 0 }; for (const t of N.main) if (t.mat === 'paint') for (const { p } of t.c) { if (p[1] < 0.62) size.w = Math.max(size.w, p[0]); if (Math.abs(p[0]) < 0.5) size.h = Math.max(size.h, p[1]); size.nose = Math.max(size.nose, p[2]); size.tail = Math.min(size.tail, p[2]); }
  let foot = 0; for (const t of N.glass) for (const c of t.c) if (c.uv[0] === 1.1) foot = Math.max(foot, c.p[2]); let hood = 0; for (const t of N.main) if (t.mat === 'paint') for (const { p } of t.c) if (Math.abs(p[0]) < 0.35 && p[2] > foot + 0.03 && p[2] < foot + 0.35) hood = Math.max(hood, p[1]);
  const info = (k: 'front' | 'rear') => { const w = near.wheels[k]; let R = 0, r = 9, x = 0; for (const t of w.tris) for (const c of t.c) { const d = Math.hypot(c.p[1], c.p[2]); R = Math.max(R, d); x = Math.min(x, c.p[0]); if (t.mat === 'rubber') r = Math.min(r, d); } return { x: w.at[0], y: w.at[1], z: w.at[2], R, r, w: -x }; }, wf = info('front'), wr = info('rear');
  // ---- a number plate for the road: lies on whatever the tail offers at that height, 4 mm out
  const plate = (tris: Tri[]): Tri[] => { const y = KIND[kind]?.plate; if (!y) return []; const back = (yy: number) => { let z = 0; for (const t of tris) { if (!['paint', 'carbon', 'trim', 'gloss'].includes(t.mat)) continue; for (const c of t.c) if (Math.abs(c.p[0]) < 0.3 && Math.abs(c.p[1] - yy) < 0.045) z = Math.min(z, c.p[2]); } return z; }, z = Math.min(back(y), back(y - 0.045), back(y + 0.045)) - 0.004, h = 0.055, w = 0.26, [a, b, c, d] = OWN.plate, C = (x: number, yy: number, u: number, v: number): Corner => ({ p: [x, yy, z], n: [0, 0, -1], uv: [u, v], ao: 0.9, c: [1, 1, 1], r: 0.45, m: 0, glow: Glow.plate, tex: TEX.own }), q = [C(w, y - h, a, d), C(-w, y - h, c, d), C(-w, y + h, c, b), C(w, y + h, a, b)]; return [[q[0], q[1], q[2]], [q[0], q[2], q[3]]].map((k) => ({ c: k as Tri['c'], mat: 'plate', key: 'plate', group: 'body', part: 0 })); };
  const [sh, shA] = shadow(M.main, M.aero, M, midS), mirrored = (l: Tri[], at: { x: number; y: number; z: number; w: number }) => [1, -1].map((s) => l.map((t) => ({ ...t, c: t.c.map((c) => ({ ...c, p: [s * (c.p[0] + at.x - at.w / 2), c.p[1] + at.y, s * c.p[2] + at.z] as V3, n: [s * c.n[0], c.n[1], s * c.n[2]] as V3 })) as Tri['c'] })));
  const parts = (k: 'front' | 'rear') => { const w = k === 'front' ? wf : wr, deep = spokeDepth(near.wheels[k].tris, w.r); return { deep, spoke: (t: Tri) => t.mat === 'red' /* cap of the valve */ || t.c.every((c) => c.p[0] > -deep) && t.c.some((c) => Math.hypot(c.p[1], c.p[2]) < w.r * (RIM.has(t.mat) ? 0.965 : 0.9)) }; }, sm = smear(near.wheels.front.tris, wf.r);
  /** Both sides of something that steers but does not turn; its corners are given in the frame of the wheel. */
  const still = (l: Tri[], at: { x: number; y: number; z: number; w: number }, s: number): Tri[] => l.map((t) => { const c = t.c.map((v) => ({ ...v, p: [s * (v.p[0] + at.x - at.w / 2), v.p[1] + at.y, v.p[2] + at.z] as V3, n: [s * v.n[0], v.n[1], v.n[2]] as V3 })); return { ...t, c: (s > 0 ? c : [c[0], c[2], c[1]]) as Tri['c'] }; });
  // ---- the three distances. Ranges: maker's name | body | number plate … order chosen so that every kind of car draws one unbroken stretch
  for (const [name, q, src] of [['near', N, near], ['mid', M, midS], ['far', G, farS]] as const) {
    const b = blank(), far = name === 'far'; put(b, q.badge); put(b, q.main); put(b, q.aero); put(b, far ? [] : q.dress); put(b, far ? [] : plate(q.main)); const paneled = q.glass.map((t) => (far ? { ...t, c: t.c.map((c) => ({ ...c, tex: TEX.pane, c: [0.006, 0.0075, 0.008], ao: 1, r: 0.03, m: 0, uv: [0, 0] })) as Tri['c'] } : t)); if (far) put(b, paneled); else put(b, []); put(b, sh); put(b, shA);
    // wheels of the middle and far version ride in the same mesh; the vertex shader turns them. Their calipers only steer
    if (name !== 'near') { const two = [wf, wr] as const; for (const [i, k] of (['front', 'rear'] as const).entries()) { const tris = src.wheels[k].tris, { spoke } = parts(k), is = tris.map((t) => t.mat !== 'rubber' && spoke(t)); mirrored(wheel(tris, two[i].w, 'far').map((t, q) => (is[q] ? { ...t, c: t.c.map((c) => ({ ...c, tex: TEX.spoke })) as Tri['c'] } : t)), two[i]).forEach((g, s) => put(b, g, 1 + i * 2 + s)); }
      for (const [i, k] of (['front', 'rear'] as const).entries()) { const cal = N.brake[k].map((t) => ({ ...t })), d = spun(sm, near.wheels[k].tris, parts(k).spoke, cal, two[i], far ? 20 : 40, far ? 4 : 9); for (const s of [1, -1]) put(b, still(d, two[i], s), 5 + i * 2 + (s > 0 ? 0 : 1)); }
      if (!far) for (const [i, k] of (['front', 'rear'] as const).entries()) for (const s of [1, -1]) put(b, (q.brake[k].length ? q.brake[k] : N.brake[k]).map((t) => { const c = t.c.map((v) => ({ ...v, p: [s * (v.p[0] + two[i].x), v.p[1] + two[i].y, v.p[2] + two[i].z] as V3, n: [s * v.n[0], v.n[1], v.n[2]] as V3 })); return { ...t, c: (s > 0 ? c : [c[0], c[2], c[1]]) as Tri['c'] }; }), 5 + i * 2 + (s > 0 ? 0 : 1)); }
    tidy(b); W.mesh(name, b); levels.push({ tris: b.ix.length / 3 }); if (!far) { const g = blank(); put(g, paneled); tidy(g); W.mesh(name + '_glass', g); }
    console.log(`  ${name}: ${b.ranges.slice(1).map((r, i) => Math.round((r - b.ranges[i]) / 3)).join(' + ')} triangles, ${b.p.length / 3} corners`);
  }
  for (const [k, w] of [['front', wf], ['rear', wr]] as const) { const b = blank(); const { deep, spoke } = parts(k), all = near.wheels[k].tris; const tyre = all.filter((t) => t.mat === 'rubber'); put(b, wheel(tyre, w.w)); put(b, wheel(all.filter((t) => t.mat !== 'rubber' && spoke(t)), w.w)); put(b, wheel(all.filter((t) => t.mat !== 'rubber' && !spoke(t)), w.w)); put(b, wheel([...tyre, ...plug(w.r * 0.42, -deep - 0.004)], w.w, 'fast')); tidy(b); console.log(`  wheel ${k}: tyre, spokes, round parts, tyre at speed: ${b.ranges.slice(1).map((r, i) => (r - b.ranges[i]) / 3).join(' + ')}`); W.mesh('wheel_' + k, b); const c = blank(); put(c, N.brake[k].map((t) => ({ ...t, c: t.c.map((q) => ({ ...q, p: [q.p[0] + w.w / 2, q.p[1], q.p[2]] as V3 })) as Tri['c'] }))); tidy(c); if (c.ix.length) W.mesh('caliper_' + k, c); }
  const meta: CarMeta = { kind, size, foot, hood, front: wf, rear: wr, head: F.head ?? [0.6, 0.6, size.nose - 0.2], tail: F.tail ?? [0.6, 0.7, size.tail], pipe: F.pipe, skull: F.skull ?? [0.36, 0.9, 0], hands: F.hands ?? [F.skull?.[0] ?? 0.36, 0.72, (F.skull?.[2] ?? 0) + 0.6], smear: { spokes: sm.spokes, profile: sm.profile, col: W.plain(sm.col), nor: W.plain(sm.nor), w: ALONG, h: ROW }, levels, sheets: near.extras.sheets };
  const out = W.file(meta); mkdirSync(to, { recursive: true }); writeFileSync(join(to, kind + '.glb'), out); console.log(`  ${kind}.glb ${(out.length / 1024).toFixed(0)} KB, sent zipped ${(gzipSync(out).length / 1024).toFixed(0)} KB`); console.log('  ', JSON.stringify({ ...meta, smear: { spokes: sm.spokes, profile: sm.profile.map((v) => +v.toFixed(3)) } }, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
  let all = out.length; for (const q of ['normal', 'surface', 'mask']) { const f = `${kind}_${q}.webp`; copyFileSync(join(dir, f), join(to, f)); all += statSync(join(to, f)).size; } console.log(`  with its three sheets ${(all / 1024 / 1024).toFixed(2)} MB`);
}
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; const [dir, ...want] = process.argv.slice(2), to = join(import.meta.dirname, '../public/cars'); if (!dir) throw new Error('which folder?');
for (const k of want.length ? want : [...new Set(readdirSync(dir).map((f) => /^(\w+)_near\.glb$/.exec(f)?.[1]).filter((k): k is string => !!k))]) { console.log(k); await pack(dir, k, to); }
