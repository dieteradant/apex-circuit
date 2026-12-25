import * as THREE from 'three';
import { clamp, Rng } from '../../core/math';
import { keep } from '../texgen';

/**
 * Pictures for the ground, one per material, each packed in a single RGBA image so the shaders need few look-ups:
 * r, g = slope of the relief along x and z, b = brightness around 0.5, a = one extra value per material.
 * Slopes (not normals) keep the right average when the picture is shrunk for the distance.
 */
type Layer = Float32Array;
/** Steepest relief a picture can hold; the shader multiplies by the same number. */
export const SLOPE = 1.6;

/** Smooth random hills 0..1 that repeat at the picture's edge, times m, added to o. Filled row by row, which is far quicker than a call per texel. */
function noise(N: number, cells: number, seed: number, cellsY = cells, o: Layer = new Float32Array(N * N), m = 1): Layer {
  const r = new Rng(seed * 7919 + cells), L = new Float32Array(cells * cellsY); for (let i = 0; i < L.length; i++) L[i] = r.next();
  const xi = new Int32Array(N), xf = new Float32Array(N); for (let x = 0; x < N; x++) { const u = (x / N) * cells, i = u | 0, f = u - i; xi[x] = i; xf[x] = f * f * (3 - 2 * f); }
  const row = new Float32Array(cells + 1);
  for (let y = 0; y < N; y++) {
    const v = (y / N) * cellsY, j = v | 0, f = v - j, g = f * f * (3 - 2 * f), a = j * cells, b = ((j + 1) % cellsY) * cells; for (let c = 0; c <= cells; c++) { const q = c % cells; row[c] = (L[a + q] + (L[b + q] - L[a + q]) * g) * m; }
    for (let x = 0, k = y * N; x < N; x++, k++) { const i = xi[x]; o[k] += row[i] + (row[i + 1] - row[i]) * xf[x]; }
  }
  return o;
}
function layered(N: number, cells: number, oct: number, seed: number, cellsY = cells, fall = 0.5): Layer {
  const o = new Float32Array(N * N); let s = 0; for (let i = 0; i < oct; i++) s += fall ** i; for (let i = 0; i < oct; i++) noise(N, cells << i, seed + i * 13, cellsY << i, o, fall ** i / s); return o;
}
/** Spread values so they fill 0..1 (layered noise huddles around the middle). */
function stretch(a: Layer, k = 2.2) { for (let i = 0; i < a.length; i++) a[i] = clamp((a[i] - 0.5) * k + 0.5, 0, 1); return a; }

function texture(N: number, M: number, d: Uint8Array, o: { sharp?: number } = {}) {
  const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, N, M, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = o.sharp ?? 8;
  t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/** metres: ground covered by one repeat; H in metres. */
function pack(N: number, metres: number, H: Layer, tone: Layer, extra: Layer) {
  const d = new Uint8Array(N * N * 4), k = N / metres / 2 / SLOPE / 2; for (let y = 0, i = 0; y < N; y++) { const yu = ((y + N - 1) % N) * N, yd = ((y + 1) % N) * N; for (let x = 0; x < N; x++, i++) { const q = i * 4, xl = (x + N - 1) % N, xr = (x + 1) % N; d[q] = clamp(((H[y * N + xr] - H[y * N + xl]) * k + 0.5) * 255 + 0.5, 0, 255); d[q + 1] = clamp(((H[yd + x] - H[yu + x]) * k + 0.5) * 255 + 0.5, 0, 255); d[q + 2] = clamp(tone[i] * 255 + 0.5, 0, 255); d[q + 3] = clamp(extra[i] * 255 + 0.5, 0, 255); } }
  return texture(N, N, d);
}
/** Average over a square of 2R + 1 texels, by running sums. */
function blurred(H: Layer, N: number, R: number): Layer {
  const o = H.slice(), t = new Float32Array(N); for (const [st, line] of [[1, N], [N, 1]]) for (let j = 0; j < N; j++) { const a = j * line; let q = 0; for (let i = -R; i <= R; i++) q += o[a + ((i + N) % N) * st]; for (let i = 0; i < N; i++) { t[i] = q / (2 * R + 1); q += o[a + ((i + R + 1) % N) * st] - o[a + ((i - R + N) % N) * st]; } for (let i = 0; i < N; i++) o[a + i * st] = t[i]; } return o;
}
/** Lay stones on a surface: the highest one wins, so they overlap as real ones do. Sizes in texels, heights in metres. */
function stones(N: number, count: number, r: Rng, o: { min: number; max: number; round: number; high: number; flat: number }, H: Layer, put: (k: number, id: number, top: number) => void, base?: Layer) {
  for (let s = 0; s < count; s++) {
    const cx = r.next() * N, cy = r.next() * N, q = r.next(), a = o.min + (o.max - o.min) * q * q, b = a * (o.round + (1 - o.round) * r.next()), an = r.next() * 3.1416, c = Math.cos(an), sn = Math.sin(an), id = r.next(), R = Math.ceil(a), kx = (r.next() - 0.5) * 0.5, ky = (r.next() - 0.5) * 0.5, h = o.high * (0.55 + 0.45 * r.next()) * (a / o.max), lift = base ? base[(cy | 0) * N + (cx | 0)] : 0;
    const M = N - 1, ca = c / a, sa = sn / a, cb = c / b, sb = sn / b, x0 = Math.floor(cx - R), y0 = Math.floor(cy - R);
    for (let y = y0; y <= cy + R; y++) for (let x = x0; x <= cx + R; x++) {
      const dx = x - cx, dy = y - cy, u = dx * ca + dy * sa, v = dy * cb - dx * sb, p = u * u, w = v * v; if (p + w >= 1.4) continue; const d = p * (0.4 + 0.6 * Math.abs(u)) + w * (0.4 + 0.6 * Math.abs(v)); if (d >= 1) continue; // rounder than a box, squarer than a pebble
      const top = Math.min(1 - d * d, o.flat), k = (y & M) * N + (x & M), z = lift + h * (top + (u * kx + v * ky) * top); if (z > H[k]) { H[k] = z; put(k, id, top); }
    }
  }
}

/** Asphalt, 1.1 m: broken stone of 2 to 11 mm rolled flat, held in dark binder that has worn off the tops. b averages .4; extra = how high the spot stands (water and rubber fill the low ones). */
function tarmac() {
  const N = 1024, r = new Rng(11), H = layered(N, 24, 3, 5), T = new Float32Array(N * N), E = new Float32Array(N * N), fine = noise(N, 512, 3), blot = layered(N, 9, 4, 19); for (let k = 0; k < H.length; k++) { H[k] = H[k] * 0.0012 + fine[k] * 0.0004; T[k] = 0.16 + fine[k] * 0.14; }
  // Stone from one quarry: much alike, a pale chip here and there
  const B = H.slice(), tone = (id: number) => (id > 0.985 ? 0.8 : id > 0.9 ? 0.6 : id < 0.12 ? 0.3 : 0.4 + (id - 0.12) * 0.17), hue = (k: number, id: number, top: number) => { T[k] = tone(id) * (0.55 + 0.6 * top) + (fine[k] - 0.5) * 0.2; E[k] = 0.25 + 1.05 * top; };
  stones(N, 52000, r, { min: 1.1, max: 2.6, round: 0.6, high: 0.0012, flat: 0.72 }, H, hue, B); stones(N, 15000, r, { min: 2.4, max: 5.6, round: 0.5, high: 0.0021, flat: 0.66 }, H, hue, B);
  let m = 0; for (let k = 0; k < T.length; k++) m += T[k] *= 0.88 + 0.24 * blot[k]; m = (0.4 * T.length) / m; for (let k = 0; k < T.length; k++) T[k] *= m; return pack(N, 1.1, H, T, E);
}
/** Rubber that many laps leave, 12.8 m across the racing line and 96 m along it: r = how black, every car its own pair of tracks, g = streaks of wear the whole width of the road, b = blotches drawn out by the traffic, a = single tracks of cars that ran wide. */
function line() {
  const N = 512, M = 1024, r = new Rng(197), A = new Float32Array(N * M), W = new Float32Array(N * M), d = new Uint8Array(N * M * 4), m = N / 12.8;
  const wheel = (L: Float32Array, at: (v: number) => number, wide: number, dark: (v: number) => number) => { for (let y = 0; y < M; y++) { const v = y / M, x = (at(v) + 6.4) * m, w = wide * m, a = dark(v); if (a > 0) for (let i = Math.floor(x - w - 1); i <= x + w + 1; i++) { const k = y * N + ((i + N) % N), e = clamp((w + 0.7 - Math.abs(i + 0.5 - x)) / 1.6, 0, 1); L[k] = 1 - (1 - L[k]) * (1 - a * e); } } };
  const pass = (L: Float32Array, spread: number, dark: number, part: number) => { const o = (r.next() + r.next() + r.next() - 1.5) * spread, a = r.range(0.05, 0.34), b = r.range(0.02, 0.12), f = r.next() * 6.283, g = r.next() * 6.283, tr = r.range(0.72, 0.84), wd = r.range(0.09, 0.15), s0 = r.next(), k = dark * r.range(0.4, 1.6), way = (v: number) => o + a * Math.sin(v * 6.283 + f) + b * Math.sin(v * 18.85 + g); for (const e of [1, -1]) wheel(L, (v) => way(v) + e * tr, wd, (v) => k * (part < 1 ? clamp((part - ((v + s0) % 1)) * 12, 0, 1) * clamp(((v + s0) % 1) * 20, 0, 1) : 1)); };
  for (let i = 0; i < 64; i++) pass(A, 1.15, 0.055, 1); for (let i = 0; i < 26; i++) pass(A, 1.5, 0.13, r.range(0.15, 0.6)); for (let i = 0; i < 30; i++) pass(W, 6, 0.3, r.range(0.1, 0.35));
  const n = (c: number, seed: number, q: number, o: number) => { const L = new Float32Array(N * M), t = noise(N, c, seed, q), u = noise(N, c * 2, seed + 1, q * 2), w = noise(N, c * 5, seed + 2, q * 3); for (let y = 0; y < M; y++) for (let x = 0; x < N; x++) { const k = (y >> 1) * N + x; L[y * N + x] = t[k] * o + u[k] * (0.7 - o * 0.4) + w[k] * (0.3 - o * 0.6); } return rank(L); }, G = n(22, 211, 3, 0.2), B = n(5, 223, 9, 0.5);
  for (let k = 0; k < N * M; k++) { d[k * 4] = clamp(A[k] * 1.15, 0, 1) * 255; d[k * 4 + 1] = G[k] * 255; d[k * 4 + 2] = B[k] * 255; d[k * 4 + 3] = W[k] * 255; } return texture(N, M, d);
}
/** Turf from above, 2.4 m: some fifty thousand blades laid over each other. extra = how dry the blade is. */
function turf() {
  const N = 1024, r = new Rng(23), clump = layered(N, 9, 3, 31), H = new Float32Array(N * N), T = new Float32Array(N * N).fill(0.16), E = new Float32Array(N * N).fill(0.5);
  for (let s = 0; s < 62000; s++) {
    let x = r.next() * N, y = r.next() * N; const c = clump[(y | 0) * N + (x | 0)], len = 14 + 26 * r.next() * (0.6 + c * 0.8), dry = r.next(), tn = 0.3 + 0.44 * r.next(), lift = 0.02 * r.next() + 0.03 * c; const a = r.next() * 6.283, bend = (r.next() - 0.5) * 0.09, wide = r.next() < 0.45;
    let ux = Math.cos(a), uy = Math.sin(a); const cb = Math.cos(bend), sb = Math.sin(bend); // the blade turns a little at every step
    for (let i = 0; i < len; i++) { const f = i / len, h = lift + 0.083 * f * (1.2 - f), t = tn * (0.55 + 0.75 * f), q = ux * cb - uy * sb; uy = ux * sb + uy * cb; ux = q; x += ux; y += uy; for (let w = 0; w < (wide && f < 0.75 ? 2 : 1); w++) { const k = (Math.floor(y + w * ux) & (N - 1)) * N + (Math.floor(x - w * uy) & (N - 1)); if (h > H[k]) { H[k] = h; T[k] = t * (w ? 0.86 : 1); E[k] = dry; } } }
  }
  for (let k = 0; k < H.length; k++) H[k] *= 0.45; return pack(N, 2.4, H, T, E);
}
/** Grass as a cover, 8 m: tufts of 0.2 to 1 m whose blades fall outwards from the middle, dark in the gaps between them and paler at the tips. b averages .5; extra = height, 0 in the gaps. */
function sward() {
  const N = 1024, M = N - 1, r = new Rng(227), big = layered(N, 7, 3, 229), fine = noise(N, 420, 233), H = new Float32Array(N * N), T = new Float32Array(N * N).fill(0.2), E = new Float32Array(N * N);
  for (let s = 0; s < 4200; s++) {
    const cx = r.next() * N, cy = r.next() * N, q = r.next(), R = 8 + 34 * q * q * q, up = (0.06 + 0.1 * r.next()) * (0.55 + R / 60) + big[(cy | 0) * N + (cx | 0)] * 0.16, id = r.next(), n = 14 + R * 2.2;
    for (let b = 0; b < n; b++) {
      const a = r.next() * 6.283, len = R * (0.45 + 0.75 * r.next()), x0 = cx + (r.next() - 0.5) * R * 0.8, y0 = cy + (r.next() - 0.5) * R * 0.8, ux = Math.cos(a), uy = Math.sin(a), tn = (0.3 + 0.26 * id) * (0.65 + 0.7 * r.next());
      for (let i = 0; i < len; i++) { const f = i / len, h = up * (0.72 + 0.9 * f - 1.35 * f * f), k = ((y0 + uy * i) & M) * N + ((x0 + ux * i) & M); if (h > H[k]) { H[k] = h; E[k] = clamp(h * 4.2, 0, 1); T[k] = tn * (0.7 + 0.6 * f); } }
    }
  }
  let m = 0; for (let k = 0; k < H.length; k++) { T[k] *= (0.35 + 0.9 * E[k]) * (0.8 + 0.4 * fine[k]); m += T[k]; } m = (0.5 * T.length) / m; const S = blurred(H, N, 6); for (let k = 0; k < T.length; k++) { T[k] *= m; H[k] = S[k] * 1.5 + H[k] * 0.1; } return pack(N, 8, H, T, E);
}
/** Bare earth, 3 m: crumbs, clods and a few small stones. extra = height. */
function soil() {
  const N = 512, H = layered(N, 6, 6, 41, 6, 0.6), T = new Float32Array(N * N), fine = noise(N, 256, 7), E = H.slice(); for (let k = 0; k < H.length; k++) { T[k] = 0.22 + H[k] * 0.46 + (fine[k] - 0.5) * 0.24; H[k] = H[k] * 0.09 + fine[k] * 0.004; }
  const B = H.slice(); stones(N, 2600, new Rng(43), { min: 1.2, max: 5, round: 0.6, high: 0.016, flat: 0.85 }, H, (k, id, top) => { T[k] = (0.42 + id * 0.45) * (0.7 + 0.3 * top); }, B); return pack(N, 3, H, T, E);
}
/** Washed gravel, 2 m: stones of 6 to 25 mm. extra = warm or cool stone. */
function gravel() {
  const N = 1024, r = new Rng(53), H = layered(N, 8, 3, 3), T = new Float32Array(N * N).fill(0.12), E = new Float32Array(N * N).fill(0.5); for (let k = 0; k < H.length; k++) H[k] *= 0.012; const B = H.slice();
  const put = (k: number, id: number, top: number) => { T[k] = (0.36 + id * 0.42) * (0.55 + 0.45 * top); E[k] = (id * 7.13) % 1; };
  stones(N, 26000, r, { min: 2.4, max: 5, round: 0.6, high: 0.009, flat: 0.95 }, H, put, B); stones(N, 7000, r, { min: 5, max: 11, round: 0.62, high: 0.019, flat: 0.95 }, H, put, B); return pack(N, 2, H, T, E);
}
/** Rock face, 7 m: broken slabs leaning every way over a rough base. extra = height. */
function rock() {
  const N = 512, r = new Rng(61), rough = layered(N, 10, 5, 67, 14, 0.62), H = new Float32Array(N * N), T = new Float32Array(N * N); H.fill(-1);
  for (let s = 0; s < 1500; s++) {
    const cx = r.next() * N, cy = r.next() * N, a = 14 + 46 * r.next() ** 2, b = a * (0.35 + 0.5 * r.next()), an = (r.next() - 0.5) * 1.1, c = Math.cos(an), sn = Math.sin(an), kx = (r.next() - 0.5) * 0.6, ky = (r.next() - 0.5) * 0.6, z0 = r.next() * 0.5, id = r.next();
    for (let y = Math.floor(cy - a); y <= cy + a; y++) for (let x = Math.floor(cx - a); x <= cx + a; x++) { const dx = x - cx, dy = y - cy, u = (dx * c + dy * sn) / a, v = (dy * c - dx * sn) / b, m = Math.max(Math.abs(u), Math.abs(v), (Math.abs(u) + Math.abs(v)) * 0.72); if (m > 1) continue; const z = z0 + u * kx + v * ky - (m > 0.86 ? (m - 0.86) * 2.4 : 0), k = ((y + N) % N) * N + ((x + N) % N); if (z > H[k]) { H[k] = z; T[k] = 0.4 + id * 0.26; } }
  }
  const E = new Float32Array(N * N); for (let k = 0; k < H.length; k++) { E[k] = clamp(H[k] * 1.2, 0, 1); T[k] = T[k] * (0.72 + E[k] * 0.4) + (rough[k] - 0.5) * 0.5; H[k] = Math.max(H[k], -0.2) * 0.42 + rough[k] * 0.42; } return pack(N, 7, H, T, E);
}
/** Metres of rock wall that one repeat of its picture shows. */
export const WALL = 40;
/**
 * Mountain wall: massive beds cut by a few upright joints into large calm faces, each with its own place and lie, so that one stands proud of the next. A second, coarser set of the same kind
 * has broken off wherever it lies deeper: no two outlines are alike. What crumbles crumbles along the edges; inside a face little happens. extra = how far the spot stands out, 0..1 for 4 m.
 */
function cliff() {
  const N = 1024, r = new Rng(173), px = N / WALL, warp = layered(N, 5, 3, 179), side = layered(N, 7, 3, 181), rough = layered(N, 34, 5, 183, 40, 0.62), fine = noise(N, 400, 193), streak = layered(N, 60, 3, 191, 3), H = new Float32Array(N * N), T = new Float32Array(N * N), E = new Float32Array(N * N);
  interface Face { x0: number; x1: number; z: number; kx: number; ky: number; id: number; open: number }
  const set = (thick: [number, number], gap: [number, number], vary: number, base: number, thin: number, lean: [number, number]) => {
    const beds: { y0: number; y1: number; big: boolean; lean: number; faces: Face[] }[] = [], row = new Uint8Array(N); for (let y = 0, big = true; y < N; big = !big || r.next() > thin) {
      let y1 = y + px * (big ? r.range(...thick) : r.range(0.4, 1.3)); if (N - y1 < px * thick[0] * 0.5) y1 = N; const x: number[] = []; for (let q = r.next() * gap[0] * px; q < N - px; q += px * (big ? r.range(...gap) : r.range(2, 9))) x.push(q); if (!x.length) x.push(0);
      beds.push({ y0: y, y1, big, lean: r.range(...lean), faces: x.map((x0, i) => ({ x0, x1: i + 1 < x.length ? x[i + 1] : x[0] + N, z: base + (big ? r.range(-1, 1) * vary : -r.range(0.2, 0.7)), kx: r.range(-0.3, 0.3), ky: r.range(-0.24, 0.08), id: r.next(), open: r.next() ** 4 })) }); row.fill(beds.length - 1, Math.floor(y), Math.ceil(y1)); y = y1;
    } return { beds, row }; };
  const sets = [set([3.5, 9.5], [3.5, 13], 0.62, 1.5, 0.45, [-0.05, 0.2]), set([8, 17], [7, 19], 0.75, 1.95, 1, [-0.3, 0.05])], g = { z: 0, d: 0, id: 0, dt: 0, big: 1, gash: 0 }, best = { ...g };
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    const crumb = (rough[k] - 0.5) * px; best.z = 9;
    for (let q = 0; q < 2; q++) {
      const { beds, row } = sets[q], wx = q ? warp[k] : side[k], wy = q ? side[k] : warp[k], Y = (y + (wy - 0.5) * px * 1.5 + crumb * 0.8 + N) % N, b = beds[row[Y | 0]], ym = (b.y0 + b.y1) / 2, F = b.faces; let X = x + (wx - 0.5) * px * 1.2 + crumb * 0.7 + (Y - ym) * b.lean; X = (((X - F[0].x0) % N) + N) % N + F[0].x0; let i = F.length - 1; while (F[i].x0 > X) i--;
      const f = F[i], dl = (X - f.x0) / px, dr = (f.x1 - X) / px, dj = Math.min(dl, dr), dt = (b.y1 - Y) / px, db = (Y - b.y0) / px, open = (dl < dr ? f : F[(i + 1) % F.length]).open, gash = Math.exp(-dj / 0.1) * open + Math.exp(-Math.min(db, dt) / 0.12) * clamp((wx - 0.52) * 5, 0, 0.8), z = f.z + clamp(((X - (f.x0 + f.x1) / 2) / px) * f.kx, -0.9, 0.9) + clamp(((Y - ym) / px) * f.ky, -0.8, 0.8) - gash * 0.6;
      if (z < best.z) { best.z = z; best.d = Math.min(dj, db, dt); best.id = f.id; best.dt = dt; best.big = +b.big; best.gash = gash; }
    }
    const frayed = Math.exp(-best.d / 0.5), z = best.z - frayed * 0.12 + (rough[k] - 0.5) * (0.17 + 0.5 * frayed + (best.big ? 0 : 0.3));
    H[k] = z; T[k] = 0.5 + (best.id - 0.5) * 0.14 - (best.big ? 0 : 0.04) + (fine[k] - 0.5) * 0.12 + (rough[k] - 0.5) * (0.2 + 0.16 * frayed) - 0.6 * clamp((streak[k] - 0.5) * 4, 0, 1) * Math.exp(-best.dt / 3) * 0.13; E[k] = clamp(z / 3.2, 0, 1);
  }
  const mean = blurred(H, N, 10), wide = blurred(H, N, 50); let m = 0; for (let k = 0; k < H.length; k++) m += T[k] = clamp(T[k] + clamp(H[k] - mean[k], -0.4, 0.2) * 0.3 + clamp(H[k] - wide[k], -0.9, 0.5) * 0.14, 0, 1); m = 0.5 - m / T.length; for (let k = 0; k < H.length; k++) T[k] += m; return pack(N, WALL, H, T, E);
}
/** Four unrelated noises, used at many sizes to break up everything else. */
function macro() {
  const N = 512, l = [stretch(layered(N, 4, 6, 71), 2.6), stretch(layered(N, 7, 5, 83), 2.4), stretch(layered(N, 12, 4, 97), 2.2), stretch(layered(N, 40, 3, 101), 1.8)], d = new Uint8Array(N * N * 4); for (let k = 0; k < N * N; k++) for (let q = 0; q < 4; q++) d[k * 4 + q] = l[q][k] * 255; return texture(N, N, d, { sharp: 4 });
}
/** Wear of an old road, 24 m, x across and y along: r = blotches, a = oil stains and drips. g = cracks sealed with bitumen, b = hairline cracks: both hold the closeness to the crack (1 on it, 0 from 14 cm), so it stays sharp at any size. */
function wear() {
  const N = 1024, r = new Rng(107), R = stretch(layered(N, 10, 4, 109, 5), 2.2), G = new Float32Array(N * N), B = new Float32Array(N * N), A = new Float32Array(N * N), m = N / 24;
  const dab = (L: Layer, x: number, y: number, w: number, v: number, soft = 1) => { const R1 = Math.ceil(w + 1); for (let j = -R1; j <= R1; j++) for (let i = -R1; i <= R1; i++) { const px = Math.floor(x) + i, py = Math.floor(y) + j, d = Math.hypot(px + 0.5 - x, py + 0.5 - y), k = ((py + N) % N) * N + ((px + N) % N); L[k] = Math.max(L[k], clamp((w + 0.5 - d) / soft, 0, 1) * v); } };
  // Asphalt breaks from stone to stone, in short straight runs that keep to one direction; nothing about it is curved
  const walk = (L: Layer, x: number, y: number, a: number, len: number, wob: number, fork: number) => { const a0 = a; for (let i = 0, run = 0; i < len; i++) { if (--run < 0) { run = m * r.range(0.08, 0.5); a = a0 + (r.next() - 0.5) * wob; } x += Math.cos(a); y += Math.sin(a); dab(L, x, y, 5.5, Math.min(1, 0.55 + Math.min(i, len - i) * 0.04), 6); if (r.next() < fork) walk(L, x, y, a + (r.next() < 0.5 ? 1 : -1) * (0.6 + r.next() * 0.7), len * 0.35 * r.next(), wob, fork); } };
  for (let i = 0; i < 6; i++) walk(G, r.next() * N, r.next() * N, i % 3 ? 1.57 + (r.next() - 0.5) * 0.12 : (r.next() - 0.5) * 0.16, m * (3 + 6 * r.next()), 0.5, 0.002);
  for (let i = 0; i < 26; i++) walk(B, r.next() * N, r.next() * N, r.next() * 6.28, m * (1 + 4 * r.next()), 1.3, 0.014);
  for (let i = 0; i < 420; i++) { const q = r.next(), w = 0.7 + 9 * q ** 7; dab(A, r.next() * N, r.next() * N, w, 0.25 + 0.6 * r.next(), 1 + w * 0.5); }
  const d = new Uint8Array(N * N * 4); for (let k = 0; k < N * N; k++) { d[k * 4] = R[k] * 255; d[k * 4 + 1] = G[k] * 255; d[k * 4 + 2] = B[k] * 255; d[k * 4 + 3] = A[k] * 255; } return texture(N, N, d);
}
/** Replace values by their rank, 0..1: of a picture so treated, `value < x` holds for just the share x of its area. */
function rank(a: Layer) { const n = new Float64Array(1025); let lo = 1e9, hi = -1e9; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); } const k = 1024 / (hi - lo || 1); for (const v of a) n[((v - lo) * k) | 0]++; for (let i = 0, s = 0; i < 1025; i++) { s += n[i]; n[i] = s / a.length; } for (let i = 0; i < a.length; i++) a[i] = n[((a[i] - lo) * k) | 0]; return a; }
/** Small damage, 1.5 m, y along the road: r = when paint has gone (low = first), g = scratches along the road, b = specks of dirt, a = ragged edges. All ranked. */
function grit() {
  const N = 1024, r = new Rng(127), big = layered(N, 9, 5, 131, 9, 0.62), fine = noise(N, 400, 133), chip = new Float32Array(N * N), hit = new Float32Array(N * N), base = hit.slice();
  stones(N, 5200, r, { min: 1.5, max: 15, round: 0.45, high: 1, flat: 1 }, hit, () => {}, base); for (let k = 0; k < chip.length; k++) chip[k] = big[k] - 0.13 * Math.min(hit[k] * 5, 1) + fine[k] * 0.06;
  const scratch = noise(N, 260, 137, 4), wide = layered(N, 26, 2, 139, 2), speck = layered(N, 110, 2, 149, 110, 0.8), edge = layered(N, 14, 5, 151, 14, 0.6); for (let k = 0; k < chip.length; k++) scratch[k] = scratch[k] * 0.6 + wide[k] * 0.6 + fine[k] * 0.05;
  const l = [chip, scratch, speck, edge].map(rank), d = new Uint8Array(N * N * 4); for (let k = 0; k < N * N; k++) for (let q = 0; q < 4; q++) d[k * 4 + q] = l[q][k] * 255; return texture(N, N, d);
}
/** Land seen from far away, 1.5 km: fields of different crops, worked in rows, with hedges and farm tracks between them, and woods. rgb = root of the colour, a = trees. */
function fields() {
  const N = 1024, G = 9, r = new Rng(113), px: number[] = [], py: number[] = [], id: number[] = []; for (let i = 0; i < G * G; i++) { px.push(((i % G) + 0.12 + 0.76 * r.next()) / G); py.push((((i / G) | 0) + 0.12 + 0.76 * r.next()) / G); id.push(r.next()); }
  const wx = layered(N, 6, 3, 127), wy = layered(N, 6, 3, 131), wood = stretch(layered(N, 5, 6, 137), 2.4), grain = noise(N, 300, 9), soil = layered(N, 22, 4, 139), d = new Uint8Array(N * N * 4);
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    const u = x / N + (wx[k] - 0.5) * 0.05, v = y / N + (wy[k] - 0.5) * 0.05, gx = Math.floor(u * G), gy = Math.floor(v * G); let a = 9, b = 9, c = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = (((gy + j) % G) + G) % G, w = (((gx + i) % G) + G) % G, s = q * G + w, ex = u - px[s] - Math.floor((gx + i) / G), ey = (v - py[s] - Math.floor((gy + j) / G)) * 1.35, e = ex * ex + ey * ey; if (e < a) { b = a; a = e; c = id[s]; } else if (e < b) b = e; }
    const e = (Math.sqrt(b) - Math.sqrt(a)) * N * 0.5, hedge = c > 0.93 ? 0 : clamp(2.4 - e, 0, 1) * (grain[k] > 0.24 ? 1 : 0.2), path = clamp(1 - Math.abs(e - 3.4) * 1.3, 0, 1) * (c * 7.7 % 1 > 0.45 ? 1 : 0), w = Math.max(hedge, clamp((wood[k] - 0.62) * 14, 0, 1)), an = (c * 13.7 % 1) * 3.14, row = Math.sin((x * Math.cos(an) + y * Math.sin(an)) * 1.35), wheel = Math.abs((((x * Math.cos(an) + y * Math.sin(an)) / 15) % 1 + 1) % 1 - 0.5) > 0.44 ? 0.86 : 1;
    const t = (0.8 + 0.12 * grain[k] + 0.3 * soil[k] + 0.035 * row) * wheel, pick = c < 0.3 ? [0.34, 0.47, 0.22] : c < 0.55 ? [0.43, 0.5, 0.27] : c < 0.74 ? [0.74, 0.65, 0.42] : c < 0.82 ? [0.5, 0.42, 0.34] : [0.29, 0.43, 0.2];
    for (let q = 0; q < 3; q++) d[k * 4 + q] = clamp(pick[q] * t * (1 - path) + [0.66, 0.6, 0.5][q] * path, 0, 1) * 255; d[k * 4 + 3] = w * 255;
  }
  return texture(N, N, d, { sharp: 4 });
}
const make = { tarmac, line, sward, turf, soil, gravel, rock, cliff, macro, wear, grit, fields };
/** Samples along a flat angle, for what is not looked up with 4 of them. */
const SHARP: Partial<Record<keyof typeof make, number>> = { tarmac: 8, line: 8, sward: 8, macro: 1, wear: 6 };
/** 'blades' is what loadSteps still asks for: it stands for everything the grass and the road have needed since. */
export const picture = (k: keyof typeof make | 'blades'): THREE.DataTexture => { if (k === 'blades') { picture('line'); picture('sward'); } const q = k === 'blades' ? 'grit' : k; return keep('ground:' + q, () => { const t = make[q](); t.anisotropy = SHARP[q] ?? 4; return t; }); };
