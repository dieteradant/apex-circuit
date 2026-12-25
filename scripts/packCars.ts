// Turns the modeller's cars (Blender, scripts in another folder) into the files the game loads.
// Usage: node_modules/.bin/tsx scripts/packCars.ts <folder with <kind>_near.glb, <kind>_mid.glb, <kind>_far.glb> [kind …]
// One file per kind goes to public/cars/. Everything that shines like plastic, metal, rubber, cloth or lamps becomes one mesh per distance: colour, polish,
// lamp circuit and pattern are stored per corner (as in src/render/carMesh.ts), so a car is one draw call plus glass and wheels, and needs no pictures.
// A kind without mid or far gets them made here by leaving out corners, which looks worse than the modeller's own.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, inflateSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { CELL, FILE_TEX as TEX, OWN, type CarMeta, type LevelMeta } from '../src/render/carFile';
import { Glow } from '../src/render/carMesh';

type V3 = [number, number, number];
/** What the program cannot see for itself: height of the number plate on the tail of a road car, and how many louvres cover the rear window (the far version has a plain pane there, which would mirror the sky). */
const KIND: Record<string, { plate: number; louvres?: number }> = { ostra: { plate: 0.43, louvres: 7 }, coupe: { plate: 0.42 } };
const TREAD = 0.262; // share of the way round a tyre's section where the side wall ends (tyretex in mats.py)
/** How deep behind the wheel's outer plane its spokes reach; what lies deeper is barrel or brake. */
const spokeDepth = (tris: Tri[], r: number) => { let d = 0.04; for (const t of tris) if (t.mat === 'rim') { const m = t.c.map((c) => Math.hypot(c.p[1], c.p[2])); if (Math.max(...m) < r * 0.7 && Math.min(...m) > r * 0.3) d = Math.max(d, -Math.min(...t.c.map((c) => c.p[0]))); } return Math.min(d + 0.004, 0.16); };

// ---------------------------------------------------------------- reading
interface Pic { w: number; h: number; px: Uint8Array; ch: number }
function png(b: Buffer): Pic {
  let at = 8, w = 0, h = 0, type = 0, depth = 0, pal: Buffer | null = null; const parts: Buffer[] = [];
  while (at < b.length) { const n = b.readUInt32BE(at), k = b.toString('latin1', at + 4, at + 8), d = b.subarray(at + 8, at + 8 + n); if (k === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; } else if (k === 'PLTE') pal = d; else if (k === 'IDAT') parts.push(d); at += 12 + n; }
  if (depth !== 8) throw new Error('only pictures with 8 bits a channel can be read'); const ch = [1, 0, 3, 1, 2, 0, 4][type], raw = inflateSync(Buffer.concat(parts)), px = new Uint8Array(w * h * ch), row = w * ch;
  for (let y = 0; y < h; y++) { const f = raw[y * (row + 1)]; for (let x = 0; x < row; x++) { const i = y * row + x, a = x >= ch ? px[i - ch] : 0, u = y ? px[i - row] : 0, c = x >= ch && y ? px[i - row - ch] : 0, p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c); px[i] = raw[y * (row + 1) + 1 + x] + (f === 1 ? a : f === 2 ? u : f === 3 ? (a + u) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? u : c) : 0); } }
  if (type !== 3) return { w, h, px, ch }; const o = new Uint8Array(w * h * 3); for (let i = 0; i < w * h; i++) for (let q = 0; q < 3; q++) o[i * 3 + q] = pal![px[i] * 3 + q]; return { w, h, px: o, ch: 3 };
}
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** Corners of triangles, not shared; `of` says which part of the car a triangle belongs to. */
interface Corner { p: V3; n: V3; uv: [number, number]; ao: number; c: V3; r: number; m: number; glow: number; tex: number }
interface Tri { c: [Corner, Corner, Corner]; mat: string; key: string; group: string; part: number }
interface Source { tris: Tri[]; wheels: Record<'front' | 'rear', { at: V3; tris: Tri[] }>; sheet: Buffer | null }
function read(file: string): Source {
  const b = readFileSync(file), nj = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + nj)), bin = b.subarray(28 + nj);
  const acc = (i: number) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as Record<string, number>)[a.type], T = ({ 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array } as unknown as Record<number, Float32ArrayConstructor>)[a.componentType], size = T.BYTES_PER_ELEMENT, off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? n * size; const o = new Float64Array(a.count * n); for (let q = 0; q < a.count; q++) { const s = bin.subarray(off + q * step, off + q * step + n * size); o.set(new T(s.buffer.slice(s.byteOffset, s.byteOffset + s.byteLength) as ArrayBuffer), q * n); } return { o, n, count: a.count as number }; };
  const pics = new Map<number, Pic>(), bytes = (t: number) => { const v = j.bufferViews[j.images[j.textures[t].source].bufferView]; return Buffer.from(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)); }, pic = (t: number) => pics.get(t) ?? pics.set(t, png(bytes(t))).get(t)!;
  const pick = (t: number, u: number, v: number, q: number) => { const p = pic(t), x = Math.min(p.w - 1, Math.max(0, Math.floor((u - Math.floor(u)) * p.w))), y = Math.min(p.h - 1, Math.max(0, Math.floor((v - Math.floor(v)) * p.h))); return p.px[(y * p.w + x) * p.ch + Math.min(q, p.ch - 1)] / 255; };
  const out: Source = { tris: [], wheels: { front: { at: [0, 0, 0], tris: [] }, rear: { at: [0, 0, 0], tris: [] } }, sheet: null };
  const mesh = (i: number, group: string, to: Tri[], M: (p: V3) => V3, R: (n: V3) => V3) => {
    for (const pr of j.meshes[i].primitives) {
      const m = j.materials[pr.material], name = m.name as string, pbr = m.pbrMetallicRoughness ?? {}, P = acc(pr.attributes.POSITION), N = acc(pr.attributes.NORMAL), ix = acc(pr.indices).o, uv = (k: number) => (pr.attributes['TEXCOORD_' + k] === undefined ? null : acc(pr.attributes['TEXCOORD_' + k])), aoAt = m.occlusionTexture ? uv(m.occlusionTexture.texCoord ?? 0) : null, col = pbr.baseColorTexture ? uv(pbr.baseColorTexture.texCoord ?? 0) : null, any = uv(0), f = pbr.baseColorFactor ?? [1, 1, 1, 1];
      if (name === 'decal') out.sheet ??= bytes(pbr.baseColorTexture.index);
      const small = pbr.baseColorTexture && pic(pbr.baseColorTexture.index).h <= 8, corners: Corner[] = []; for (let v = 0; v < P.count; v++) {
        const u: [number, number] = any && !(aoAt && !col && !m.normalTexture) ? [any.o[v * 2], any.o[v * 2 + 1]] : [0, 0], c: V3 = [f[0], f[1], f[2]]; let r = pbr.roughnessFactor ?? 1, me = pbr.metallicFactor ?? 1; // a palette is a strip of a few plain colours
        if (small) { for (let q = 0; q < 3; q++) c[q] *= linear(pick(pbr.baseColorTexture.index, col!.o[v * 2], col!.o[v * 2 + 1], q)); const s = pbr.metallicRoughnessTexture; if (s) { r *= pick(s.index, col!.o[v * 2], col!.o[v * 2 + 1], 1); me *= pick(s.index, col!.o[v * 2], col!.o[v * 2 + 1], 2); } }
        corners.push({ p: M([P.o[v * 3], P.o[v * 3 + 1], P.o[v * 3 + 2]]), n: R([N.o[v * 3], N.o[v * 3 + 1], N.o[v * 3 + 2]]), uv: u, ao: aoAt ? aoAt.o[v * 2] : 1, c, r, m: me, glow: 0, tex: 0 });
      }
      const slot = (v: number) => (small ? `${name}:${Math.floor(col!.o[v * 2] * 16)}` : name); for (let t = 0; t < ix.length; t += 3) to.push({ c: [ix[t], ix[t + 1], ix[t + 2]].map((v) => ({ ...corners[v] })) as Tri['c'], mat: name, key: slot(ix[t]), group, part: 0 });
    }
  };
  const same = (p: V3): V3 => p; const walk = (i: number, M: (p: V3) => V3, R: (n: V3) => V3) => {
    const o = j.nodes[i], t: V3 = o.translation ?? [0, 0, 0], s: V3 = o.scale ?? [1, 1, 1], q = o.rotation ?? [0, 0, 0, 1], turn = (v: V3): V3 => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
    const M2 = (p: V3) => { const v = turn([p[0] * s[0], p[1] * s[1], p[2] * s[2]]); return M([v[0] + t[0], v[1] + t[1], v[2] + t[2]]); }, R2 = (n: V3) => R(turn(n)), wheel = /^wheel_(front|rear)_(left|right)$/.exec(o.name);
    if (wheel) { if (wheel[2] === 'left') { const w = out.wheels[wheel[1] as 'front']; w.at = t; for (const c of o.children ?? []) mesh(j.nodes[c].mesh, 'wheel', w.tris, same, same); } return; }
    if (o.mesh !== undefined) mesh(o.mesh, o.name.split('_')[0], out.tris, M2, R2); for (const c of o.children ?? []) walk(c, M2, R2);
  };
  for (const i of j.scenes[j.scene ?? 0].nodes) walk(i, same, same); return out;
}

// ---------------------------------------------------------------- sorting out the parts
interface Part { lo: V3; hi: V3; mid: V3; size: V3; tris: Tri[]; mat: string; key: string; group: string }
/** Pieces that hang together, material by material. */
function pieces(tris: Tri[]): Part[] {
  const id = new Map<string, number>(), up: number[] = [], find = (a: number): number => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, of = (t: Tri, c: Corner) => { const k = `${t.group}|${t.key}|${c.p.map((v) => Math.round(v * 2e4)).join()}`; let i = id.get(k); if (i === undefined) { i = up.length; up.push(i); id.set(k, i); } return i; };
  const first = tris.map((t) => { const [a, b, c] = t.c.map((q) => find(of(t, q))); up[b] = a; up[find(c)] = a; return a; }), sets = new Map<number, Part>();
  tris.forEach((t, i) => { const r = find(first[i]); let s = sets.get(r); if (!s) sets.set(r, (s = { lo: [9, 9, 9], hi: [-9, -9, -9], mid: [0, 0, 0], size: [0, 0, 0], tris: [], mat: t.mat, key: t.key, group: t.group })); s.tris.push(t); for (const c of t.c) for (let q = 0; q < 3; q++) { s.lo[q] = Math.min(s.lo[q], c.p[q]); s.hi[q] = Math.max(s.hi[q], c.p[q]); } });
  const out = [...sets.values()]; for (const s of out) for (let q = 0; q < 3; q++) { s.mid[q] = (s.lo[q] + s.hi[q]) / 2; s.size[q] = s.hi[q] - s.lo[q]; } return out;
}
const mean = (l: V3[]): V3 | null => (l.length ? ([0, 1, 2].map((q) => l.reduce((s, p) => s + p[q], 0) / l.length) as V3) : null);
const set = (p: Part, o: Partial<Corner>) => p.tris.forEach((t) => t.c.forEach((c) => Object.assign(c, o)));
/** Names of palette colours in the order of mats.py; the key of a piece is palette:number. */
const PAL: Record<string, string[]> = { metal: ['metal', 'disc', 'chrome', 'machined', 'cast', 'heat1', 'heat2', 'nut', 'nutring'], detail: ['caliper', 'red', 'redlens', 'amber', 'plate', 'soot', 'screen'], interior: ['interior', 'suede', 'liner', 'cage', 'suit', 'helmet'] };
const called = (p: Part) => { const [k, n] = p.key.split(':'); return n === undefined ? k : PAL[k]?.[+n] ?? k; };
const LOOK: Record<string, Partial<Corner>> = { paint: { tex: TEX.paint, r: 0.4, m: 0, c: [1, 1, 1] }, carbon: { tex: TEX.carbon, c: [0.017, 0.017, 0.017], r: 0.42, m: 0 }, trim: { tex: TEX.grain }, mesh: { tex: TEX.mesh, c: [0.014, 0.014, 0.014], r: 0.45, m: 0 }, radiator: { tex: TEX.slats, c: [0.05, 0.05, 0.05], r: 0.6, m: 0.4 }, gloss: { tex: TEX.gloss }, rubber: { tex: 0, c: [0.0075, 0.0075, 0.0075], r: 0.74, m: 0 }, rim: { tex: 0, r: 0.3, m: 0.7 }, lamp: { glow: Glow.day, r: 0.2 }, tail: { glow: Glow.tail, c: [0.35, 0.004, 0.004], r: 0.2 }, decal: { tex: TEX.sheet, c: [1, 1, 1], r: 0.32, m: 0 } };

interface Sorted { main: Tri[]; badge: Tri[]; aero: Tri[]; dress: Tri[]; glass: Tri[]; brake: { front: Tri[]; rear: Tri[] }; facts: { head: V3 | null; tail: V3 | null; pipe: V3 | null; skull: V3 | null; hands: V3 | null } }
function sort(s: Source, near: Sorted | null, louvres = 0): Sorted {
  const all = pieces(s.tris), o: Sorted = { main: [], badge: [], aero: [], dress: [], glass: [], brake: { front: [], rear: [] }, facts: { head: null, tail: null, pipe: null, skull: null, hands: null } }, F = o.facts;
  const inside = (p: V3, c: V3, r: number) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) < r, wheels = (['front', 'rear'] as const).map((k) => { const w = s.wheels[k]; let R = 0, x = 0; for (const t of w.tris) for (const c of t.c) { R = Math.max(R, Math.hypot(c.p[1], c.p[2])); x = Math.min(x, c.p[0]); } return { k, at: w.at, R, w: -x }; });
  F.skull = near?.facts.skull ?? mean(all.filter((p) => called(p) === 'helmet').map((p) => p.mid)); const S = F.skull, gloves: V3[] = [], heads: V3[] = [], tails: V3[] = [], pipes: V3[] = [];
  for (const p of all) {
    const what = called(p), side = p.mid[0] > 0.02; set(p, LOOK[p.mat] ?? {});
    // Shade is stored at the corners, and the panels have few: at full strength it would stand out as patches and stripes
    if (p.mat === 'paint') for (const t of p.tris) for (const c of t.c) c.ao = 1 - (1 - c.ao) * 0.55;
    // The driver is the game's own, with a helmet for everyone; so the modeller's goes, belts and gloves with him
    if (S && p.group === 'interior') { const near_ = Math.abs(p.mid[0] - S[0]) < 0.36 && p.mid[2] < S[2] + 0.75 && p.mid[2] > S[2] - 0.25; if (what === 'suit' || what === 'helmet') continue; if (what === 'red' && near_) continue; if (p.mat === 'gloss' && inside(p.mid, S, 0.19) && Math.max(...p.size) < 0.4) continue; if (p.mat === 'trim' && near_ && p.mid[2] > S[2] + 0.35 && Math.max(...p.size) < 0.14 && Math.min(...p.size) > 0.03) { gloves.push(p.mid); continue; } }
    if (what === 'caliper' && !p.group.startsWith('race')) { const w = wheels.find((q) => Math.hypot(p.mid[1] - q.at[1], p.mid[2] - q.at[2]) < q.R); if (w) { if (side) o.brake[w.k].push(...p.tris.map((t) => ({ ...t, c: t.c.map((c) => ({ ...c, p: [c.p[0] - w.at[0], c.p[1] - w.at[1], c.p[2] - w.at[2]] as V3 })) as Tri['c'] }))); continue; } }
    if (p.mat === 'glass' || p.mat === 'lens') { let nz = 0, ny = 0, a = 0; for (const t of p.tris) { nz += t.c[0].n[2]; ny += Math.abs(t.c[0].n[1]); a++; } const front = p.mat === 'glass' && p.size[0] > 0.8 && nz / a > 0, rearWin = p.mat === 'glass' && p.size[0] > 0.6 && nz / a < -0.05, red = p.mat === 'lens' && p.mid[2] < 0;
      for (const t of p.tris) for (const c of t.c) { const h = (c.p[1] - p.lo[1]) / Math.max(p.size[1], 1e-3); c.uv = p.mat === 'glass' ? [1 + (front ? 0.1 : rearWin ? 2.2 : 1), h] : [0, 0]; c.c = p.mat === 'glass' ? [0.0035, 0.0046, 0.005] : red ? [0.3, 0.3, 0.3] : [0.9, 0.92, 0.94]; c.ao = p.mat === 'glass' ? 0.4 : 0.05; } o.glass.push(...p.tris); continue; }
    if (p.mat === 'lamp') { const core = Math.max(...p.size) < 0.09; if (core) { set(p, { glow: Glow.head, m: 0.6 }); if (side) heads.push(p.mid); } }
    if (p.mat === 'tail') { const bar = p.size[0] > 0.6 || p.mid[1] < 0.55; if (!bar) set(p, { glow: Glow.brake }); if (side && !bar) tails.push(p.mid); }
    if (what === 'redlens') set(p, { glow: Glow.tail }); if (what === 'amber') set(p, { glow: Glow.turn }); if (what === 'soot' && p.mid[2] < -1.5 && side) pipes.push([p.mid[0], p.mid[1], p.lo[2]]);
    if (p.mat === 'decal') { for (const t of p.tris) if (t.c.every((c) => c.uv[0] < 0.378 && c.uv[1] < 0.378)) for (const c of t.c) { const [a, b, x, y] = OWN.number; c.uv = [a + (c.uv[0] / 0.375) * (x - a), b + (c.uv[1] / 0.375) * (y - b)]; c.tex = TEX.own; } o.dress.push(...p.tris); continue; }
    if (p.group === 'race' || p.group === 'dress' || p.group === 'aero' || (what === 'metal' && Math.max(...p.size) < 0.03 && p.mid[1] > 0.93 && p.mid[2] < -1.3) /* bolts of the wing */) { o.aero.push(...p.tris); continue; }
    // Letters: the maker's name on the tail, left out on cars of other makers, and on the calipers
    if (what === 'plate' && Math.max(...p.size) < 0.04) { if (p.mid[2] < -1.7 && Math.abs(p.mid[0]) < 0.4) o.badge.push(...p.tris); continue; }
    if (louvres && near && p.mat === 'gloss' && p.size[0] > 0.6 && p.mid[1] > 0.9 && p.mid[2] < -0.5) for (const t of p.tris) for (const c of t.c) { c.tex = TEX.slats; c.r = 0.6; c.uv = [0, (c.p[2] - p.lo[2]) / p.size[2] * louvres / 4]; }
    o.main.push(...p.tris);
  }
  F.head = mean(heads); F.tail = mean(tails); F.pipe = mean(pipes); F.hands = mean(gloves); return o;
}

// ---------------------------------------------------------------- writing
interface Built { p: number[]; n: number[]; uv: number[]; col: number[]; mat: number[]; wheel: number[]; ix: number[]; ranges: number[] }
const blank = (): Built => ({ p: [], n: [], uv: [], col: [], mat: [], wheel: [], ix: [], ranges: [0] });
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
/** Adds triangles as one range. Corners that agree in everything become one. */
function put(b: Built, tris: Tri[], wheel = 0) {
  const seen = new Map<string, number>(); for (const t of tris) { const I = t.c.map((c) => {
    const P = c.p.map((v) => Math.round(v * 12600)), N = c.n.map((v) => Math.round(v * 4000)), u = c.uv.map((v) => Math.round(v * 4000)), C = [...c.c.map((v) => byte(Math.sqrt(Math.max(v, 0)) * 255)), byte(c.ao * 255)], A = [byte(c.r * 255), byte(c.m * 255), byte(c.glow * 20), byte(c.tex * 20)], k = [...P, ...N, ...u, ...C, ...A].join(); let i = seen.get(k);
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
    const n = b.p.length / 3, S = 2.6 / 32767, P = new Int16Array(n * 4), U = new Int16Array(n * 2); let top = 1e-6; for (const v of b.uv) top = Math.max(top, Math.abs(v)); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) { for (let q = 0; q < 3; q++) { P[i * 4 + q] = Math.round(b.p[i * 3 + q] / S); lo[q] = Math.min(lo[q], P[i * 4 + q]); hi[q] = Math.max(hi[q], P[i * 4 + q]); } for (let q = 0; q < 2; q++) U[i * 2 + q] = Math.round((b.uv[i * 2 + q] / top) * 32767); }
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
    if (t.mat !== 'rubber') { const l = LOOK[t.mat]; if (l) for (const k of c) Object.assign(k, l, { tex: t.mat === 'carbon' || t.mat === 'trim' ? 0 : 0 }); out.push(q); continue; }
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
  void wheels; const solid = (t: Tri) => ['paint', 'carbon', 'gloss', 'trim', 'interior'].includes(t.mat) && t.group !== 'interior', make = (l: Tri[], share: number) => {
    const b = blank(), key = new Map<string, number>(); for (const t of l.filter(solid)) { const I = t.c.map((c) => { const k = c.p.map((v) => Math.round(v * 2000)).join(); let i = key.get(k); if (i === undefined) { i = b.p.length / 3; key.set(k, i); b.p.push(...c.p); b.n.push(0, 0, 0); } for (let q = 0; q < 3; q++) b.n[i * 3 + q] += c.n[q]; return i; }); if (I[0] !== I[1] && I[1] !== I[2] && I[2] !== I[0]) b.ix.push(...I); }
    if (!b.ix.length) return []; const P = new Float32Array(b.p), [ix] = MeshoptSimplifier.simplify(new Uint32Array(b.ix), P, 3, Math.floor((b.ix.length * share) / 3) * 3, 0.006, ['ErrorAbsolute', 'Prune']), o: Tri[] = [], C = (i: number): Corner => { const l = Math.hypot(b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2]) || 1; return { p: [0, 1, 2].map((q) => b.p[i * 3 + q] - (b.n[i * 3 + q] / l) * 0.006) as V3, n: [0, 1, 0], uv: [0, 0], ao: 0, c: [0, 0, 0], r: 1, m: 0, glow: 0, tex: 0 }; };
    for (let i = 0; i < ix.length; i += 3) o.push({ c: [C(ix[i]), C(ix[i + 1]), C(ix[i + 2])], mat: 'shadow', key: 'shadow', group: 'shadow', part: 0 }); return o; };
  const out = make(main, 0.3), add = (P: V3[]) => { for (let i = 1; i + 1 < P.length; i++) out.push({ c: [P[0], P[i], P[i + 1]].map((p) => ({ p, n: [0, 1, 0], uv: [0, 0], ao: 0, c: [0, 0, 0], r: 1, m: 0, glow: 0, tex: 0 })) as unknown as Tri['c'], mat: 'shadow', key: 'shadow', group: 'shadow', part: 0 }); };
  for (const k of ['front', 'rear'] as const) { const w = s.wheels[k]; let R = 0, x = 0; for (const t of w.tris) for (const c of t.c) { R = Math.max(R, Math.hypot(c.p[1], c.p[2])); x = Math.min(x, c.p[0]); } R -= 0.004; for (const sg of [1, -1]) { const n = 18, ring = (d: number) => Array.from({ length: n }, (_, i): V3 => { const a = (i / n) * Math.PI * 2 * sg; return [sg * (w.at[0] - d), w.at[1] + Math.cos(a) * R, w.at[2] - Math.sin(a) * R]; }), A = ring(0.02), B = ring(-x - 0.01); add(A); add([...B].reverse()); for (let i = 0; i < n; i++) { const q = (i + 1) % n; add([A[i], B[i], B[q], A[q]]); } } }
  return [out, make(aero, 0.4)];
}
/** Fewer corners for a kind that came without its middle or far version. */
function thinner(l: Tri[], share: number, error: number): Tri[] {
  const by = new Map<string, Tri[]>(); for (const t of l) (by.get(t.key + t.group) ?? by.set(t.key + t.group, []).get(t.key + t.group)!).push(t); const out: Tri[] = [];
  for (const g of by.values()) { const cs: Corner[] = [], seen = new Map<string, number>(), ix: number[] = []; for (const t of g) for (const c of t.c) { const k = [...c.p.map((v) => Math.round(v * 5000)), ...c.n.map((v) => Math.round(v * 60)), c.tex, c.glow].join(); let i = seen.get(k); if (i === undefined) { seen.set(k, (i = cs.length)); cs.push(c); } ix.push(i); }
    const P = new Float32Array(cs.flatMap((c) => c.p)), A = new Float32Array(cs.flatMap((c) => c.n)), [o] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(ix), P, 3, A, 3, [0.3, 0.3, 0.3], null, Math.floor((ix.length * share) / 3) * 3, error, ['ErrorAbsolute', 'Prune', 'Permissive']); for (let i = 0; i < o.length; i += 3) out.push({ ...g[0], c: [{ ...cs[o[i]] }, { ...cs[o[i + 1]] }, { ...cs[o[i + 2]] }] }); }
  return out;
}

async function pack(dir: string, kind: string, to: string) {
  const load = (l: string) => { const f = join(dir, `${kind}_${l}.glb`); return existsSync(f) ? read(f) : null; }, near = load('near')!, midS = load('mid'), farS = load('far'), W = new Writer(), N = sort(near, null), F = N.facts, levels: LevelMeta[] = [];
  const M: Sorted = midS ? sort(midS, N) : { ...N, main: thinner(N.main, 0.3, 0.004), aero: thinner(N.aero, 0.35, 0.004), glass: thinner(N.glass, 0.4, 0.003), dress: N.dress }, G: Sorted = farS ? sort(farS, N, KIND[kind]?.louvres) : { ...M, main: thinner(M.main.filter((t) => t.group !== 'interior' || t.mat === 'interior'), 0.25, 0.014), aero: thinner(M.aero, 0.3, 0.012), glass: M.glass, dress: [], badge: [] };
  // ---- sizes, from the painted body without wing, mirrors and decals
  const size = { w: 0, h: 0, nose: 0, tail: 0 }; for (const t of N.main) if (t.mat === 'paint') for (const { p } of t.c) { if (p[1] < 0.62) size.w = Math.max(size.w, p[0]); if (Math.abs(p[0]) < 0.5) size.h = Math.max(size.h, p[1]); size.nose = Math.max(size.nose, p[2]); size.tail = Math.min(size.tail, p[2]); }
  let foot = 0; for (const t of N.glass) for (const c of t.c) if (c.uv[0] === 1.1) foot = Math.max(foot, c.p[2]); let hood = 0; for (const t of N.main) if (t.mat === 'paint') for (const { p } of t.c) if (Math.abs(p[0]) < 0.35 && p[2] > foot + 0.03 && p[2] < foot + 0.35) hood = Math.max(hood, p[1]);
  const info = (k: 'front' | 'rear') => { const w = near.wheels[k]; let R = 0, r = 9, x = 0; for (const t of w.tris) for (const c of t.c) { const d = Math.hypot(c.p[1], c.p[2]); R = Math.max(R, d); x = Math.min(x, c.p[0]); if (t.mat === 'rubber') r = Math.min(r, d); } return { x: w.at[0], y: w.at[1], z: w.at[2], R, r, w: -x }; }, wf = info('front'), wr = info('rear');
  // ---- a number plate for the road: lies on whatever the tail offers at that height, 4 mm out
  const plate = (tris: Tri[]): Tri[] => { const y = KIND[kind]?.plate; if (!y) return []; const back = (yy: number) => { let z = 0; for (const t of tris) { if (!['paint', 'carbon', 'trim', 'gloss'].includes(t.mat)) continue; for (const c of t.c) if (Math.abs(c.p[0]) < 0.3 && Math.abs(c.p[1] - yy) < 0.045) z = Math.min(z, c.p[2]); } return z; }, z = Math.min(back(y), back(y - 0.045), back(y + 0.045)) - 0.004, h = 0.055, w = 0.26, [a, b, c, d] = OWN.plate, C = (x: number, yy: number, u: number, v: number): Corner => ({ p: [x, yy, z], n: [0, 0, -1], uv: [u, v], ao: 0.9, c: [1, 1, 1], r: 0.45, m: 0, glow: Glow.plate, tex: TEX.own }), q = [C(w, y - h, a, d), C(-w, y - h, c, d), C(-w, y + h, c, b), C(w, y + h, a, b)]; return [[q[0], q[1], q[2]], [q[0], q[2], q[3]]].map((k) => ({ c: k as Tri['c'], mat: 'plate', key: 'plate', group: 'body', part: 0 })); };
  const [sh, shA] = shadow(M.main, M.aero, M, midS ?? near), mirrored = (l: Tri[], at: { x: number; y: number; z: number; w: number }) => [1, -1].map((s) => l.map((t) => ({ ...t, c: t.c.map((c) => ({ ...c, p: [s * (c.p[0] + at.x - at.w / 2), c.p[1] + at.y, s * c.p[2] + at.z] as V3, n: [s * c.n[0], c.n[1], s * c.n[2]] as V3 })) as Tri['c'] })));
  const parts = (k: 'front' | 'rear') => { const w = k === 'front' ? wf : wr, deep = spokeDepth(near.wheels[k].tris, w.r); return { deep, spoke: (t: Tri) => t.key === 'detail:1' /* cap of the valve */ || t.c.every((c) => c.p[0] > -deep) && t.c.some((c) => Math.hypot(c.p[1], c.p[2]) < w.r * (t.mat === 'rim' ? 0.965 : 0.9)) }; }, sm = smear(near.wheels.front.tris, wf.r);
  /** Both sides of something that steers but does not turn; its corners are given in the frame of the wheel. */
  const still = (l: Tri[], at: { x: number; y: number; z: number; w: number }, s: number): Tri[] => l.map((t) => { const c = t.c.map((v) => ({ ...v, p: [s * (v.p[0] + at.x - at.w / 2), v.p[1] + at.y, v.p[2] + at.z] as V3, n: [s * v.n[0], v.n[1], v.n[2]] as V3 })); return { ...t, c: (s > 0 ? c : [c[0], c[2], c[1]]) as Tri['c'] }; });
  // ---- the three distances. Ranges: maker's name | body | number plate … order chosen so that every kind of car draws one unbroken stretch
  for (const [name, q, src] of [['near', N, near], ['mid', M, midS], ['far', G, farS]] as const) {
    const b = blank(), far = name === 'far'; put(b, q.badge); put(b, q.main); put(b, q.aero); put(b, far ? [] : q.dress); put(b, far ? [] : plate(q.main)); const paneled = q.glass.map((t) => (far ? { ...t, c: t.c.map((c) => ({ ...c, tex: TEX.pane, c: t.mat === 'lens' ? [0.03, 0.032, 0.035] : [0.006, 0.0075, 0.008], ao: 1, r: 0.03, m: 0, uv: [0, 0] })) as Tri['c'] } : t)); if (far) put(b, paneled); else put(b, []); put(b, sh); put(b, shA);
    // wheels of the middle and far version ride in the same mesh; the vertex shader turns them. Their calipers only steer
    if (name !== 'near') { const from = src ?? near, two = [wf, wr] as const; for (const [i, k] of (['front', 'rear'] as const).entries()) { const tris = src ? from.wheels[k].tris : thinner(from.wheels[k].tris, far ? 0.05 : 0.2, far ? 0.02 : 0.006), { spoke } = parts(k), is = tris.map((t) => t.mat !== 'rubber' && spoke(t)); mirrored(wheel(tris, two[i].w, 'far').map((t, q) => (is[q] ? { ...t, c: t.c.map((c) => ({ ...c, tex: TEX.spoke })) as Tri['c'] } : t)), two[i]).forEach((g, s) => put(b, g, 1 + i * 2 + s)); }
      for (const [i, k] of (['front', 'rear'] as const).entries()) { const cal = N.brake[k].map((t) => ({ ...t })), d = spun(sm, near.wheels[k].tris, parts(k).spoke, cal, two[i], far ? 20 : 40, far ? 4 : 9); for (const s of [1, -1]) put(b, still(d, two[i], s), 5 + i * 2 + (s > 0 ? 0 : 1)); }
      if (!far) for (const [i, k] of (['front', 'rear'] as const).entries()) for (const s of [1, -1]) put(b, (q.brake[k].length ? q.brake[k] : N.brake[k]).map((t) => { const c = t.c.map((v) => ({ ...v, p: [s * (v.p[0] + two[i].x), v.p[1] + two[i].y, v.p[2] + two[i].z] as V3, n: [s * v.n[0], v.n[1], v.n[2]] as V3 })); return { ...t, c: (s > 0 ? c : [c[0], c[2], c[1]]) as Tri['c'] }; }), 5 + i * 2 + (s > 0 ? 0 : 1)); }
    tidy(b); W.mesh(name, b); levels.push({ tris: b.ix.length / 3 }); if (!far) { const g = blank(); put(g, paneled); tidy(g); W.mesh(name + '_glass', g); }
    console.log(`  ${name}: ${b.ranges.slice(1).map((r, i) => Math.round((r - b.ranges[i]) / 3)).join(' + ')} triangles, ${b.p.length / 3} corners`);
  }
  for (const [k, w] of [['front', wf], ['rear', wr]] as const) { const b = blank(); const { deep, spoke } = parts(k), all = near.wheels[k].tris; const tyre = all.filter((t) => t.mat === 'rubber'); put(b, wheel(tyre, w.w)); put(b, wheel(all.filter((t) => t.mat !== 'rubber' && spoke(t)), w.w)); put(b, wheel(all.filter((t) => t.mat !== 'rubber' && !spoke(t)), w.w)); put(b, wheel([...tyre, ...plug(w.r * 0.42, -deep - 0.004)], w.w, 'fast')); tidy(b); console.log(`  wheel ${k}: tyre, spokes, round parts, tyre at speed: ${b.ranges.slice(1).map((r, i) => (r - b.ranges[i]) / 3).join(' + ')}`); W.mesh('wheel_' + k, b); const c = blank(); put(c, N.brake[k].map((t) => ({ ...t, c: t.c.map((q) => ({ ...q, p: [q.p[0] + w.w / 2, q.p[1], q.p[2]] as V3 })) as Tri['c'] }))); tidy(c); if (c.ix.length) W.mesh('caliper_' + k, c); }
  const meta: CarMeta = { kind, size, foot, hood, front: wf, rear: wr, head: F.head ?? [0.6, 0.6, size.nose - 0.2], tail: F.tail ?? [0.6, 0.7, size.tail], pipe: F.pipe, skull: F.skull ?? [0.36, 0.9, 0], hands: F.hands ?? [F.skull?.[0] ?? 0.36, 0.72, (F.skull?.[2] ?? 0) + 0.6], smear: { spokes: sm.spokes, profile: sm.profile, col: W.plain(sm.col), nor: W.plain(sm.nor), w: ALONG, h: ROW }, levels };
  const out = W.file(meta); mkdirSync(to, { recursive: true }); writeFileSync(join(to, kind + '.glb'), out); console.log(`  ${kind}.glb ${(out.length / 1024).toFixed(0)} KB, sent zipped ${(gzipSync(out).length / 1024).toFixed(0)} KB`); console.log('  ', JSON.stringify({ ...meta, smear: { spokes: sm.spokes, profile: sm.profile.map((v) => +v.toFixed(3)) } }, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
  return near.sheet;
}
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; const [dir, ...want] = process.argv.slice(2), to = join(import.meta.dirname, '../public/cars'); if (!dir) throw new Error('which folder?');
const kinds = want.length ? want : [...new Set(readdirSync(dir).map((f) => /^(\w+)_near\.glb$/.exec(f)?.[1]).filter((k): k is string => !!k))]; let sheet: Buffer | null = null;
for (const k of kinds) { console.log(k); sheet = (await pack(dir, k, to)) ?? sheet; } if (sheet) { writeFileSync(join(to, 'dress.png'), sheet); console.log(`dress.png ${(sheet.length / 1024).toFixed(0)} KB, shared by all`); }
