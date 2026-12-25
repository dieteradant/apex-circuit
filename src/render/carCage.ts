import type { V3 } from './carShape';

/**
 * Half a car as a cage of quads, rounded off by the rules of Catmull and Clark with semi-sharp creases: a crease of 3 stays a line,
 * 2 becomes an edge of a finger's breadth, 0 is round. A crease may fade along its way, as pressed lines do in sheet metal.
 */
export class Cage {
  readonly p: V3[] = []; /** how closely the surface passes through each corner, 0..1 */ readonly w: number[] = []; readonly f: number[] = []; readonly tag: number[] = []; readonly e = new Map<number, [number, number]>(); /** pairs of corners that mirror each other in the middle of the car */ readonly twins: number[] = [];
  v(p: V3, w = 0.5) { this.w.push(w); return this.p.push(p) - 1; }
  /** The mirror image of a corner across the middle. */
  ghost(of: number) { const g = this.p[of], i = this.v([-g[0], g[1], g[2]], this.w[of]); this.twins.push(of, i); return i; }
  /** Corners anticlockwise as seen from outside. */
  quad(a: number, b: number, c: number, d: number, tag: number) { this.f.push(a, b, c, d); this.tag.push(tag); }
  /** Crease along an edge, and the number of the line it belongs to. */
  edge(a: number, b: number, sharp: number, line = 0) { const k = a < b ? a * 65536 + b : b * 65536 + a, o = this.e.get(k); if (o) { o[0] = Math.max(o[0], sharp); o[1] ||= line; } else this.e.set(k, [sharp, line]); }
}
interface Net { n: number; p: Float64Array; /** faces: corners, and the edge that leaves each corner */ f: Int32Array; fe: Int32Array; tag: Uint8Array; /** edges: ends, faces (left, right or -1), sharpness (OPEN at a border), line */ ev: Int32Array; ef: Int32Array; es: Float32Array; el: Uint8Array }
const OPEN = 99;

function weave(c: Cage): Net {
  const nf = c.tag.length, f = Int32Array.from(c.f), fe = new Int32Array(nf * 4), ev: number[] = [], ef: number[] = [], es: number[] = [], el: number[] = [], seen = new Map<number, number>();
  for (let i = 0; i < nf * 4; i++) { const a = f[i], b = f[(i & ~3) | ((i + 1) & 3)], k = a < b ? a * 65536 + b : b * 65536 + a; let e = seen.get(k); if (e === undefined) { e = es.length; seen.set(k, e); const o = c.e.get(k); ev.push(a, b); ef.push(i >> 2, -1); es.push(o?.[0] ?? 0); el.push(o?.[1] ?? 0); } else ef[e * 2 + 1] = i >> 2; fe[i] = e; }
  for (let e = 0; e < es.length; e++) if (ef[e * 2 + 1] < 0) es[e] = OPEN;
  return { n: c.p.length, p: Float64Array.from(c.p.flat()), f, fe, tag: Uint8Array.from(c.tag), ev: Int32Array.from(ev), ef: Int32Array.from(ef), es: Float32Array.from(es), el: Uint8Array.from(el) };
}
/** One round of subdivision. Old corners keep their numbers; then come the middles of the faces, then those of the edges. */
function split(o: Net): Net {
  const nf = o.tag.length, ne = o.es.length, n = o.n + nf + ne, p = new Float64Array(n * 3), P = o.p, F0 = o.n * 3, E0 = (o.n + nf) * 3, val = new Uint8Array(o.n), nS = new Uint8Array(o.n), sS = new Float32Array(o.n), bord = new Uint8Array(o.n), soft = new Float64Array(o.n * 3), hard = new Float64Array(o.n * 3);
  for (let i = 0; i < nf; i++) for (let q = 0; q < 3; q++) p[F0 + i * 3 + q] = (P[o.f[i * 4] * 3 + q] + P[o.f[i * 4 + 1] * 3 + q] + P[o.f[i * 4 + 2] * 3 + q] + P[o.f[i * 4 + 3] * 3 + q]) / 4;
  for (let e = 0; e < ne; e++) { const a = o.ev[e * 2], b = o.ev[e * 2 + 1], s = o.es[e], k = s >= 1 ? 1 : s, f0 = o.ef[e * 2], f1 = o.ef[e * 2 + 1]; for (let q = 0; q < 3; q++) { const m = (P[a * 3 + q] + P[b * 3 + q]) / 2; p[E0 + e * 3 + q] = k === 1 ? m : m * k + (1 - k) * (m / 2 + (p[F0 + f0 * 3 + q] + p[F0 + f1 * 3 + q]) / 4); soft[a * 3 + q] += P[b * 3 + q]; soft[b * 3 + q] += P[a * 3 + q]; } val[a]++; val[b]++; if (s === OPEN) { bord[a] = bord[b] = 1; } }
  for (let e = 0; e < ne; e++) if (o.es[e] > 0) { const a = o.ev[e * 2], b = o.ev[e * 2 + 1]; for (const [v, w] of [[a, b], [b, a]]) if (!bord[v] || o.es[e] === OPEN) { nS[v]++; sS[v] += o.es[e]; for (let q = 0; q < 3; q++) hard[v * 3 + q] += P[w * 3 + q]; } }
  for (let i = 0; i < nf * 4; i++) { const v = o.f[i]; for (let q = 0; q < 3; q++) soft[v * 3 + q] += p[F0 + (i >> 2) * 3 + q]; }
  for (let v = 0; v < o.n; v++) { const c = val[v], s = nS[v], k = s < 2 ? 0 : Math.min(sS[v] / s, 1); for (let q = 0; q < 3; q++) { const x = P[v * 3 + q], sm = bord[v] ? x : soft[v * 3 + q] / (c * c) + (x * (c - 2)) / c, hd = s === 2 ? 0.75 * x + hard[v * 3 + q] / 8 : x; p[v * 3 + q] = sm + (hd - sm) * k; } }
  const f = new Int32Array(nf * 16), fe = new Int32Array(nf * 16), tag = new Uint8Array(nf * 4), m = ne * 2 + nf * 4, ev = new Int32Array(m * 2), ef = new Int32Array(m * 2).fill(-1), es = new Float32Array(m), el = new Uint8Array(m);
  for (let e = 0; e < ne; e++) { const M = o.n + nf + e, s = o.es[e] === OPEN ? OPEN : Math.max(o.es[e] - 1, 0); ev[e * 4] = o.ev[e * 2]; ev[e * 4 + 1] = M; ev[e * 4 + 2] = M; ev[e * 4 + 3] = o.ev[e * 2 + 1]; es[e * 2] = es[e * 2 + 1] = s; el[e * 2] = el[e * 2 + 1] = o.el[e]; }
  for (let i = 0; i < nf; i++) for (let k = 0; k < 4; k++) {
    const j = i * 4 + k, b = i * 4 + ((k + 3) & 3), v = o.f[j], e = o.fe[j], g = o.fe[b], t = j * 4, half = (x: number) => x * 2 + (o.ev[x * 2] === v ? 0 : 1); f[t] = v; f[t + 1] = o.n + nf + e; f[t + 2] = o.n + i; f[t + 3] = o.n + nf + g; tag[j] = o.tag[i];
    fe[t] = half(e); fe[t + 1] = ne * 2 + j; fe[t + 2] = ne * 2 + b; fe[t + 3] = half(g); ev[(ne * 2 + j) * 2] = f[t + 1]; ev[(ne * 2 + j) * 2 + 1] = o.n + i;
    for (let q = 0; q < 4; q++) { const x = fe[t + q]; if (ev[x * 2] === f[t + q]) ef[x * 2] = j; else ef[x * 2 + 1] = j; } // left: the face that runs along with the edge
  }
  for (let e = 0; e < m; e++) if (ef[e * 2] < 0) { ef[e * 2] = ef[e * 2 + 1]; ef[e * 2 + 1] = -1; const a = ev[e * 2]; ev[e * 2] = ev[e * 2 + 1]; ev[e * 2 + 1] = a; }
  return { n, p, f, fe, tag, ev, ef, es, el };
}

/** Rounding off pulls a surface in from its cage. Push the corners out until the surface passes through the places they were drawn at. */
function fit(o: Net, rounds: number, { w, twins }: Cage) {
  const n = o.n, P = o.p, goal = P.slice(), S = new Float64Array(n * 3), H = new Float64Array(n * 3), val = new Uint8Array(n), nS = new Uint8Array(n), kS = new Float32Array(n), ne = o.es.length, nf = o.tag.length;
  for (let e = 0; e < ne; e++) for (const v of [o.ev[e * 2], o.ev[e * 2 + 1]]) { val[v]++; if (o.es[e] > 0) { nS[v]++; kS[v] += Math.min(o.es[e], 1.5) / 1.5; if (o.es[e] === OPEN) kS[v] += 9; } }
  for (let r = 0; r < rounds; r++) {
    S.fill(0); H.fill(0); for (let e = 0; e < ne; e++) { const a = o.ev[e * 2] * 3, b = o.ev[e * 2 + 1] * 3, s = o.es[e] > 0; for (let q = 0; q < 3; q++) { S[a + q] += 4 * P[b + q]; S[b + q] += 4 * P[a + q]; if (s && (nS[a / 3] === 2 || o.es[e] === OPEN)) H[a + q] += P[b + q]; if (s && (nS[b / 3] === 2 || o.es[e] === OPEN)) H[b + q] += P[a + q]; } }
    for (let i = 0; i < nf * 4; i++) { const v = o.f[i] * 3, d = o.f[(i & ~3) | ((i + 2) & 3)] * 3; for (let q = 0; q < 3; q++) S[v + q] += P[d + q]; }
    for (let v = 0; v < n; v++) { const c = val[v], open = kS[v] > 9, h = open ? 1 : nS[v] === 2 ? kS[v] / 2 : nS[v] > 2 ? 1 : 0; for (let q = 0; q < 3; q++) { const i = v * 3 + q, x = P[i], hard = nS[v] === 2 || open ? (4 * x + H[i]) / 6 : x, soft = h < 1 ? (c * c * x + S[i]) / (c * (c + 5)) : 0; S[i] = goal[i] - (soft + (hard - soft) * h); } } for (let i = 0; i < n * 3; i++) if (goal[i] !== 0) P[i] += S[i] * w[(i / 3) | 0];
    for (let i = 0; i < twins.length; i += 2) for (let q = 0; q < 3; q++) P[twins[i + 1] * 3 + q] = q ? P[twins[i] * 3 + q] : -P[twins[i] * 3];
  }
}

/** The finished surface. Corners of faces point to vertices `c`, which exist once per side of a crease. */
export interface Skin {
  /** points of the surface, 3 each */ at: Float64Array; /** corners of the quads, by point and by vertex */ f: Int32Array; c: Int32Array; tag: Uint8Array;
  /** per vertex: its point, normal, and place drawn back from the crease */ of: Int32Array; n: Float64Array; p: Float64Array;
  /** narrow quads that round off the creases */ bevel: Int32Array; /** edges of each line: from, to */ lines: Map<number, number[]>; /** faces per cage face at the coarser levels */ coarse: Net[];
}
/** Subdivide `rounds` times, move every point to where it would end up, and work out exact normals on both sides of creases. `r`: half breadth of a crease. */
export function smoothCage(cage: Cage, rounds: number, r = 0.004): Skin {
  const coarse = [weave(cage)]; fit(coarse[0], 3, cage); for (let i = 0; i < rounds; i++) coarse.push(split(coarse[i])); const o = coarse[rounds], P = o.p, nv = o.n, nf = o.tag.length, at = new Float64Array(nv * 3), start = new Int32Array(nv).fill(-1), c = new Int32Array(nf * 4), of: number[] = [], N: number[] = [], B: number[] = [], bevel: number[] = [];
  for (let i = 0; i < nf * 4; i++) { const v = o.f[i]; if (start[v] < 0 || o.es[o.fe[i]] > 0) if (start[v] < 0 || o.es[o.fe[i]] > o.es[o.fe[start[v]]]) start[v] = i; } // begin at a crease, best at a border
  const ring = new Int32Array(16), out = new Int32Array(16), sh = new Float64Array(16), cuts = new Int32Array(16), ends = new Int32Array(17), X = new Float64Array(3), T = new Float64Array(3), U = new Float64Array(3), mid = new Float64Array(3), cross = (): [number, number, number] => { const x = T[1] * U[2] - T[2] * U[1], y = T[2] * U[0] - T[0] * U[2], z = T[0] * U[1] - T[1] * U[0], l = Math.sqrt(x * x + y * y + z * z) || 1; return [x / l, y / l, z / l]; };
  const vert = (v: number, x: number, y: number, z: number, m: Float64Array, k: number) => { N.push(x, y, z); B.push(at[v * 3] + m[0] * k, at[v * 3 + 1] + m[1] * k, at[v * 3 + 2] + m[2] * k); return of.push(v) - 1; }, trig: number[][] = []; for (let n = 3; n < 13; n++) { trig[n] = []; for (let k = 0; k <= n; k++) trig[n].push(Math.cos((2 * Math.PI * k) / n), Math.sin((2 * Math.PI * k) / n)); }
  const point = (v: number) => { // runs for every point. Typed arrays only: with lists that hold now whole, now broken numbers the browser compiles it over and over again
    if (start[v] < 0) return; let i = start[v], open = false, n = 0, no = 0, nb = 0, ne = 0, sum = 0; // corners round the point, anticlockwise; out: the far ends of their edges
    for (;;) { ring[n++] = i; out[no] = o.f[(i & ~3) | ((i + 1) & 3)]; sh[no++] = o.es[o.fe[i]]; const b = (i & ~3) | ((i + 3) & 3), g = o.fe[b], j = i >> 2, w = o.ef[g * 2] === j ? o.ef[g * 2 + 1] : o.ef[g * 2]; if (w < 0) { open = true; out[no] = o.f[b]; sh[no++] = OPEN; break; } let q = w * 4; while (o.f[q] !== v) q++; if (q === start[v]) break; i = q; if (n > 12) break; }
    for (let k = 0; k < no; k++) if (sh[k] > 0) { cuts[nb++] = k; sum += sh[k]; } const diag = (k: number) => o.f[(ring[k] & ~3) | ((ring[k] + 2) & 3)], two = open || nb === 2, k01 = open ? 1 : nb < 2 ? 0 : Math.min(sum / nb, 1), a = open ? 0 : cuts[0], b = open ? n : cuts[1];
    for (let q = 0; q < 3; q++) { const x = P[v * 3 + q]; let sm = 0, hd = x; if (k01 < 1) { let s = n * n * x; for (let k = 0; k < n; k++) s += 4 * P[out[k] * 3 + q] + P[diag(k) * 3 + q]; sm = s / (n * (n + 5)); } if (k01 > 0 && two) hd = (4 * x + P[out[a] * 3 + q] + P[out[b] * 3 + q]) / 6; at[v * 3 + q] = sm + (hd - sm) * k01; }
    // The round normal
    let nx = 0, ny = 0, nz = 0; if (k01 < 1) { const G = trig[n], cn = G[2], A = n === 4 ? 4 : 1 + cn + Math.cos(Math.PI / n) * Math.sqrt(2 * (9 + cn)); T.fill(0); U.fill(0); for (let k = 0; k < n; k++) { const c0 = G[k * 2], s0 = G[k * 2 + 1], c1 = G[k * 2 + 2], s1 = G[k * 2 + 3], d = diag(k); for (let q = 0; q < 3; q++) { const e = P[out[k] * 3 + q], g = P[d * 3 + q]; T[q] += A * c0 * e + (c0 + c1) * g; U[q] += A * s0 * e + (s0 + s1) * g; } } [nx, ny, nz] = cross(); }
    if (k01 === 0) { const s = vert(v, nx, ny, nz, X, 0); for (let k = 0; k < n; k++) c[ring[k]] = s; return; }
    // One normal for each piece between two creases
    if (open) ends[ne++] = 0; for (let q = 0; q < nb; q++) if (!open || (cuts[q] > 0 && cuts[q] < n)) ends[ne++] = cuts[q]; if (open) ends[ne++] = n; const first = of.length, pieces = open ? ne - 1 : ne;
    for (let w = 0; w < pieces; w++) {
      const s = ends[w], e = open || w + 1 < ne ? ends[w + 1] : ends[0] + n, m = e - s, W = (k: number) => out[open ? k : k % n]; let N1: [number, number, number];
      for (let q = 0; q < 3; q++) { const x = P[v * 3 + q], p0 = P[W(s) * 3 + q], p1 = P[W(e) * 3 + q]; X[q] = x; if (m === 1) { T[q] = p0 - x; U[q] = p1 - x; mid[q] = T[q] + U[q]; } else { T[q] = p0 - p1; if (m === 2) U[q] = 4 * P[W(s + 1) * 3 + q] + P[diag(s % n) * 3 + q] + P[diag((s + 1) % n) * 3 + q] - 4 * x - p0 - p1; else { U[q] = 0; for (let k = 1; k < m; k++) U[q] += Math.sin((Math.PI * k) / m) * (P[W(s + k) * 3 + q] - x); } mid[q] = U[q]; } }
      if (m > 1 && !two) { for (let q = 0; q < 3; q++) T[q] = P[W(s) * 3 + q] - X[q]; const m1 = cross(); for (let q = 0; q < 3; q++) { T[q] = U[q]; U[q] = P[W(e) * 3 + q] - X[q]; } const m2 = cross(); N1 = [m1[0] + m2[0], m1[1] + m2[1], m1[2] + m2[2]]; } else N1 = cross();
      let [x, y, z] = N1; x = nx + (x - nx) * k01; y = ny + (y - ny) * k01; z = nz + (z - nz) * k01; const l = Math.sqrt(x * x + y * y + z * z) || 1, back = open && pieces === 1 ? 0 : (r * k01) / (Math.sqrt(mid[0] * mid[0] + mid[1] * mid[1] + mid[2] * mid[2]) || 1), id = vert(v, x / l, y / l, z / l, mid, back); for (let k = s; k < e; k++) c[ring[k % n]] = id;
    }
    if (!open && pieces > 2) for (let w = 1; w < pieces - 1; w++) bevel.push(first, first + w, first + w + 1, first + w + 1);
  };
  for (let v = 0; v < nv; v++) point(v);
  const lines = new Map<number, number[]>(); for (let e = 0; e < o.es.length; e++) {
    const a = o.ev[e * 2], b = o.ev[e * 2 + 1]; if (o.el[e]) { let l = lines.get(o.el[e]); if (!l) lines.set(o.el[e], (l = [])); l.push(a, b); }
    const f0 = o.ef[e * 2], f1 = o.ef[e * 2 + 1]; if (o.es[e] <= 0 || f1 < 0) continue; const g = (f: number, v: number) => { let q = f * 4; while (o.f[q] !== v) q++; return c[q]; }, a0 = g(f0, a), b0 = g(f0, b), a1 = g(f1, a), b1 = g(f1, b); if (a0 !== a1 || b0 !== b1) bevel.push(b0, a0, a1, b1);
  }
  return { at, f: o.f, c, tag: o.tag, of: Int32Array.from(of), n: Float64Array.from(N), p: Float64Array.from(B), bevel: Int32Array.from(bevel), lines, coarse };
}
/** The points along a line of the cage, in order. A line broken by a wheel arch gives several pieces. */
export function chain(s: Skin, line: number): number[][] {
  const l = s.lines.get(line), next = new Map<number, number[]>(), out: number[][] = [], seen = new Set<number>(); if (!l) return out; for (let i = 0; i < l.length; i += 2) for (const [a, b] of [[l[i], l[i + 1]], [l[i + 1], l[i]]]) { const q = next.get(a); if (q) q.push(b); else next.set(a, [b]); }
  for (const [k, v] of next) if (v.length === 1 && !seen.has(k)) { const o: number[] = []; for (let at = k; at >= 0; at = next.get(at)!.find((q) => !seen.has(q)) ?? -1) { o.push(at); seen.add(at); } out.push(o); } return out;
}

export interface Hit { p: V3; n: V3; tag: number }
/** Finds where a straight line first meets the surface. */
const D3 = new Float64Array(3), O3 = new Float64Array(3), STEP = new Float64Array(3), NEXT = new Float64Array(3), WAY = new Int32Array(3), CELL = new Int32Array(3);
export class Finder {
  private cell = 0.09; private dim = new Int32Array(3); private ny = 0; private nz = 0; private lo = new Float64Array(3).fill(9); private hi = new Float64Array(3).fill(-9); private from: Int32Array; private list: Int32Array;
  constructor(private s: Skin) {
    const { at, f } = s, nf = f.length / 4; for (let i = 0; i < f.length; i++) for (let q = 0; q < 3; q++) { const v = at[f[i] * 3 + q]; if (v < this.lo[q]) this.lo[q] = v; if (v > this.hi[q]) this.hi[q] = v; } for (let q = 0; q < 3; q++) { this.lo[q] -= 0.01; this.hi[q] += 0.01; } const h = this.cell, d = [0, 1, 2].map((q) => Math.ceil((this.hi[q] - this.lo[q]) / h)); this.dim.set(d); this.ny = d[1]; this.nz = d[2];
    const count = new Int32Array(d[0] * d[1] * d[2] + 1), a = [0, 0, 0], b = [0, 0, 0], each = (cb: (cell: number, face: number) => void) => { for (let i = 0; i < nf; i++) { for (let q = 0; q < 3; q++) { let l = 1e9, u = -1e9; for (let k = 0; k < 4; k++) { const v = at[f[i * 4 + k] * 3 + q]; if (v < l) l = v; if (v > u) u = v; } a[q] = Math.floor((l - this.lo[q]) / h); b[q] = Math.floor((u - this.lo[q]) / h); } for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) cb((x * d[1] + y) * d[2] + z, i); } };
    each((k) => count[k + 1]++); for (let i = 1; i < count.length; i++) count[i] += count[i - 1]; this.from = count.slice(); this.list = new Int32Array(count[count.length - 1]); each((k, i) => (this.list[count[k]++] = i));
  }
  /** From o along the unit vector d, at most `max` metres. `skip`: faces with one of these marks do not count. */
  hit(from: V3, way: V3, max = 6, skip = 0): Hit | null {
    const h = this.cell, lo = this.lo, dim = this.dim, o = O3, d = D3; for (let q = 0; q < 3; q++) { o[q] = from[q]; d[q] = way[q]; } let t0 = 0, t1 = max; for (let q = 0; q < 3; q++) { if (Math.abs(d[q]) < 1e-9) { if (o[q] < lo[q] || o[q] > this.hi[q]) return null; continue; } const a = (lo[q] - o[q]) / d[q], b = (this.hi[q] - o[q]) / d[q]; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } if (t0 > t1) return null;
    const c = CELL, st = WAY, dt = STEP, nx = NEXT; for (let q = 0; q < 3; q++) { const v = d[q], flat = Math.abs(v) < 1e-9; c[q] = Math.min(Math.max(Math.floor((o[q] + v * (t0 + 1e-7) - lo[q]) / h), 0), dim[q] - 1); st[q] = v > 0 ? 1 : -1; dt[q] = flat ? 1e9 : h / Math.abs(v); nx[q] = flat ? 1e9 : (lo[q] + (c[q] + (v > 0 ? 1 : 0)) * h - o[q]) / v; }
    const { at, f, c: cn, n, tag } = this.s; let best = 1e9, bi = -1, bu = 0, bv = 0;
    for (;;) {
      const k = (c[0] * this.ny + c[1]) * this.nz + c[2];
      for (let i = this.from[k]; i < this.from[k + 1]; i++) { const q = this.list[i]; if (tag[q] & skip) continue; for (let half = 0; half < 2; half++) {
        const A = f[q * 4] * 3, B = f[q * 4 + 1 + half] * 3, C = f[q * 4 + 2 + half] * 3, e1x = at[B] - at[A], e1y = at[B + 1] - at[A + 1], e1z = at[B + 2] - at[A + 2], e2x = at[C] - at[A], e2y = at[C + 1] - at[A + 1], e2z = at[C + 2] - at[A + 2], px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue;
        const sx = o[0] - at[A], sy = o[1] - at[A + 1], sz = o[2] - at[A + 2], u = (sx * px + sy * py + sz * pz) / det; if (u < -1e-4 || u > 1.0001) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; if (v < -1e-4 || u + v > 1.0001) continue; const t = (e2x * qx + e2y * qy + e2z * qz) / det; if (t > 1e-6 && t < best && t <= max) { best = t; bi = q * 2 + half; bu = u; bv = v; } } }
      const a = nx[0] < nx[1] ? (nx[0] < nx[2] ? 0 : 2) : nx[1] < nx[2] ? 1 : 2; if (best <= nx[a] || nx[a] > t1) break; c[a] += st[a]; if (c[a] < 0 || c[a] >= dim[a]) break; nx[a] += dt[a];
    }
    if (bi < 0) return null; const q = bi >> 1, w = bi & 1, a = cn[q * 4] * 3, b = cn[q * 4 + 1 + w] * 3, e = cn[q * 4 + 2 + w] * 3, N = [0, 1, 2].map((k) => n[a + k] * (1 - bu - bv) + n[b + k] * bu + n[e + k] * bv), l = Math.hypot(...N) || 1; return { p: [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best], n: [N[0] / l, N[1] / l, N[2] / l], tag: tag[q] };
  }
}
