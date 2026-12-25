import * as THREE from 'three';
import { clamp, fbm, lerp, noise2, Rng, smoothstep, wrap } from '../../core/math';
import { KERB_W, PIT_GAP } from '../../track/track';
import { grass } from './groundGrass';
import { BIG, COLS, kerbMaterial, LAND, landMaterial, markMaterial, RIB, roadMaterial } from './groundMaterials';
import { picture, WALL } from './groundTextures';
import type { Stage } from './stage';
import { REACH } from './structuresKit';

/** Chain of hills with sharp crests and wide feet, 0..1. */
const ridged = (x: number, z: number, oct: number, seed: number) => { let a = 0.5, s = 0, n = 0, w = 1; for (let i = 0; i < oct; i++) { const v = (1 - Math.abs(noise2(x, z, seed + i) * 2 - 1)) ** 2; s += a * v * w; n += a; w = clamp(v * 1.7, 0, 1); a *= 0.5; x *= 2.07; z *= 2.07; } return s / n; };
/** Tableland: `v` 0..1 cut into steps, each a slope of rubble with a cliff above it and a flat top. */
const table = (v: number, steps: number) => { const q = clamp(v, 0, 1) * steps, f = q - Math.floor(q); return (Math.floor(q) + 0.28 * f + 0.72 * smoothstep(0.62, 0.92, f)) / steps; };
const attr = (g: THREE.BufferGeometry, name: string, a: ArrayLike<number>, n: number) => g.setAttribute(name, new THREE.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), n));
/** Width of the band outside the barriers that joins the verge to the open country, m. It depends on how fine the terrain grid is. */
const skirt = (S: Stage) => 7 + S.grid.cell * 1.3;

/** Open country: a grid round the circuit that gets the true height near the road, and rings of coarser land out to the horizon. */
export function terrain(S: Stage) {
  const t = S.t, th = S.theme, L = LAND[t.def.scenery]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < t.n; i++) { x0 = Math.min(x0, t.x[i]); x1 = Math.max(x1, t.x[i]); z0 = Math.min(z0, t.z[i]); z1 = Math.max(z1, t.z[i]); }
  const T = 16, size = Math.max(x1 - x0, z1 - z0) + 840, n = clamp(Math.round(size / [11, 7.5, 5.5][S.q.level] / T), 8, [14, 17, 21][S.q.level]) * T, cell = size / n, w = n + 1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; x0 = cx - size / 2; z0 = cz - size / 2;
  // Height far from the road, on a coarse net: a smooth average of all road heights
  const B = 8, m = n / B + 2, net = new Float32Array(m * m), reach = new Float32Array(m * m), all: number[] = []; for (let i = 0; i < t.n; i += 5) all.push(i);
  const mean = (x: number, z: number, list: number[]) => { let sw = 0, sy = 0; for (const p of list) { const d2 = (t.x[p] - x) ** 2 + (t.z[p] - z) ** 2, k = 1 / (d2 * d2 + 40); sw += k; sy += k * t.y[p]; } return sy / sw; };
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = x0 + i * B * cell, z = z0 + j * B * cell; let b = 1e12; for (const p of all) b = Math.min(b, (t.x[p] - x) ** 2 + (t.z[p] - z) ** 2); net[j * m + i] = mean(x, z, all); reach[j * m + i] = Math.sqrt(b); }
  const peak = th.hills > 60 ? 0.36 : 0.45;
  /** The mountain above the road: here a slope, there two steps of sheer rock with a ledge between them. */
  const wall = (x: number, z: number, d: number) => { const q = d + (fbm(x / 60, z / 60, 2, 83) - 0.5) * 30; return lerp(smoothstep(3, 60, d) * 34, (smoothstep(9, 25, q) * 21 + smoothstep(31, 50, q) * 19) * smoothstep(1, 9, d), smoothstep(0.36, 0.52, noise2(x / 190, z / 190, 61))); };
  /** Shape of the land itself. gap = distance between points of the mesh out there: hills finer than that would come out as streaks. d = metres outside the barrier, side = +1 where the land rises above a mountain road, far = 0 near the circuit .. 1 on the horizon. */
  const shape = (x: number, z: number, base: number, d: number, side: number, far: number, gap = 0) => {
    let h = base + (fbm(x / 340 + 9, z / 340 + 4, 5, 7) - peak) * th.hills * 2 * smoothstep(th.hillStart * 0.4, th.hillStart + 220, d);
    if (!th.city) h += (fbm(x / 47, z / 47, 3, 17) - 0.5) * 3.4 * smoothstep(2, 45, d) + (noise2(x / 9, z / 9, 19) - 0.5) * 0.5 * smoothstep(1, 9, d);
    if (th.cliff && d > 0 && far === 0) h += side * (side > 0 ? wall(x, z, d) : smoothstep(3, 60, d) * 34) + (ridged(x / 58, z / 58, 2, 23) - 0.4) * 8 * smoothstep(5, 32, d);
    if (far > 0 && L.mesa) { // Table mountains in ranges one behind the other: low buttes, then the great tableland. It ends well before the haze closes, or its last part would stand there as a sheet of sky
      const out = d - 400, end = 3700 - size / 2, turn = (fbm(x / 420, z / 420, 3, 43) - 0.5) * 0.5, butte = smoothstep(0.52, 0.72, fbm(x / 560 + 3, z / 560 + 7, 3, 41) + turn * 0.12), high = ridged(x / L.farSize + 3, z / L.farSize + 7, 3, 41) * 1.35 - 0.12 + turn * 0.35;
      return h + table(butte, 2) * L.far * 0.26 * smoothstep(260, 620, out) * smoothstep(1700, 1250, out) + table(high, 4) * L.far * smoothstep(950, 1700, out) * smoothstep(end * 0.98, end * 0.8, out);
    }
    if (far > 0) h += far * L.far * (ridged(x / L.farSize + 3, z / L.farSize + 7, clamp(Math.round(Math.log2(L.farSize / gap / 1.3)), 2, 6), 41) * 1.25 - 0.3) + far * far * L.far * 0.18;
    if (th.sea !== undefined && d > 0) { const c = x - (cx + size * 0.02) + (fbm(z / 210, 3, 3, 29) - 0.5) * 150, sea = smoothstep(6, 120, d) * smoothstep(-40, 260, c), land = lerp(h, th.sea - 14, sea); h = far > 0 ? Math.min(land, lerp(h, th.sea - 14, smoothstep(-160, 60, c))) : land; }
    return h;
  };
  const y = new Float32Array(w * w), near = new Float32Array(w * w), drop = new Float32Array(w * w), R = 7 + cell * 1.3;
  for (let J = 0; J < m - 1; J++) for (let I = 0; I < m - 1; I++) {
    const bx = x0 + (I + 0.5) * B * cell, bz = z0 + (J + 0.5) * B * cell, diag = B * cell * 0.75, q = J * m + I, close = Math.min(reach[q], reach[q + 1], reach[q + m], reach[q + m + 1]) + diag * 1.5, r2 = (close + diag + 70) ** 2, list: number[] = [], fine: number[] = [];
    for (let p = 0; p < t.n; p += close < 90 ? 1 : 5) { const d2 = (t.x[p] - bx) ** 2 + (t.z[p] - bz) ** 2; if (d2 < r2) { fine.push(p); if (p % 5 === 0) list.push(p); } }
    for (let j = J * B; j < Math.min((J + 1) * B, w); j++) for (let i = I * B; i < Math.min((I + 1) * B, w); i++) {
      const x = x0 + i * cell, z = z0 + j * cell, k = j * w + i, u = i / B - I, v = j / B - J; let best = 1e12, bi = 0; for (const p of fine) { const d2 = (t.x[p] - x) ** 2 + (t.z[p] - z) ** 2; if (d2 < best) { best = d2; bi = p; } }
      const lat = (x - t.x[bi]) * t.lx[bi] + (z - t.z[bi]) * t.lz[bi], left = lat > 0, edge = left ? t.barL[bi] : t.barR[bi], r = Math.sqrt(best), d = r - edge, wide = lerp(lerp(net[q], net[q + 1], u), lerp(net[q + m], net[q + m + 1], u), v);
      let base = r < 60 && list.length ? lerp(mean(x, z, list), wide, smoothstep(24, 58, r)) : wide; if (r < edge + 30) base += t.bank[bi] * clamp(lat, -edge, edge) * smoothstep(edge + 30, edge, r) * 0.6;
      y[k] = shape(x, z, base, d, left !== t.reverse ? 1 : -0.7, 0); near[k] = d; drop[k] = (1.4 + (Math.abs(t.slope[bi]) + Math.abs(t.bank[bi])) * cell * 1.4 + (th.cliff ? 1.5 : 0)) * smoothstep(R - cell * 0.3, R - cell * 1.35, d);
    }
  }
  // The horizon takes only every few points of the border: put the others on the line between, or light shows through the joint
  const step = S.q.level === 0 ? 8 : 4; for (const [o, d] of [[0, 1], [n * w, 1], [0, w], [n, w]]) for (let i = 0; i < n; i++) { const f = i % step, a = o + (i - f) * d; if (f) y[o + i * d] = lerp(y[a], y[a + step * d], f / step); }
  S.grid = { n, x0, z0, cell, y, near };
  // Drawn mesh: as the grid, but sunk under the road and verge, which lay their own surface over it
  const pos = new Float32Array(w * w * 3), nor = new Float32Array(w * w * 3), Y = (i: number, j: number) => y[clamp(j, 0, n) * w + clamp(i, 0, n)];
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++, k++) { pos[k * 3] = x0 + i * cell; pos[k * 3 + 1] = y[k] - drop[k]; pos[k * 3 + 2] = z0 + j * cell; const a = (Y(i - 1, j) - Y(i + 1, j)) / (2 * cell), b = (Y(i, j - 1) - Y(i, j + 1)) / (2 * cell), l = 1 / Math.hypot(a, 1, b); nor[k * 3] = a * l; nor[k * 3 + 1] = l; nor[k * 3 + 2] = b * l; }
  const crag = th.cliff && S.q.level ? new Float32Array(w * w) : null; if (crag) for (let k = 0; k < crag.length; k++) { const c = (crag[k] = smoothstep(0.17, 0.36, 1 - nor[k * 3 + 1]) * smoothstep(3, 10, near[k]) * smoothstep(420, 330, near[k])); for (let u = 0; u < 3; u++) pos[k * 3 + u] -= nor[k * 3 + u] * c; } // sunk, to back up the rock laid over it
  const P = new THREE.BufferAttribute(pos, 3), N = new THREE.BufferAttribute(nor, 3), A = new THREE.BufferAttribute(near, 1), mat = landMaterial(S, L, false), CT = T * (S.q.level ? 3 : 4);
  for (let J = 0; J < n; J += CT) for (let I = 0; I < n; I += CT) {
    const idx: number[] = []; let lo = 1e9, hi = -1e9; const I1 = Math.min(I + CT, n), J1 = Math.min(J + CT, n);
    for (let j = J; j < J1; j++) for (let i = I; i < I1; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if (Math.max(near[a], near[b], near[c], near[d]) < -1) continue; lo = Math.min(lo, y[a] - 3, y[d] - 3); hi = Math.max(hi, y[a], y[d]); if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
    if (!idx.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', N); g.setAttribute('aB', A); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + ((I + I1) / 2) * cell, (lo + hi) / 2, z0 + ((J + J1) / 2) * cell), Math.hypot(((I1 - I) * cell) / 2, ((J1 - J) * cell) / 2, (hi - lo) / 2)); S.mesh(g, mat).renderOrder = 0.5; // after what stands on it and the rock laid over it
  }
  if (crag) crags(crag);
  horizon();

  /** Rock where the land is steep: every cell of the grid there gets a patch of finer mesh, which the vertex shader breaks into beds and blocks. Near ones have more points. */
  function crags(c: Float32Array) {
    const C = 24, mat = landMaterial(S, L, false, cell), at = [0, 1, w, w + 1], patch = [8, 4, 2].map((m) => { const p: number[] = [], idx: number[] = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) { p.push(i / m, m, j / m); if (i && j) { const v = j * (m + 1) + i, u = v - m - 1; idx.push(u - 1, v - 1, u, u, v - 1, v); } } return { p: new THREE.Float32BufferAttribute(p, 3), idx }; });
    for (let J = 0; J < n; J += C) for (let I = 0; I < n; I += C) {
      const A: number[][] = [[], [], [], [], [], []]; let lo = 1e9, hi = -1e9; for (let j = J; j < Math.min(J + C, n); j++) for (let i = I; i < Math.min(I + C, n); i++) { const k = j * w + i; if (!at.some((q) => c[k + q] > 0)) continue; for (const q of at) { A[0].push(y[k + q] - drop[k + q]); A[1].push(c[k + q]); A[2].push(nor[(k + q) * 3]); A[3].push(nor[(k + q) * 3 + 2]); A[4].push(near[k + q]); lo = Math.min(lo, y[k + q]); hi = Math.max(hi, y[k + q]); } A[5].push(x0 + i * cell, z0 + j * cell); }
      if (!A[5].length) continue; const own = ['aY', 'aW', 'aU', 'aV', 'aN', 'aO'].map((name, i) => [name, new THREE.InstancedBufferAttribute(new Float32Array(A[i]), i < 5 ? 4 : 2)] as const);
      patch.forEach((q, i) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', q.p); g.setAttribute('normal', q.p); for (const [name, a] of own) g.setAttribute(name, a); g.setIndex(q.idx); g.instanceCount = A[5].length / 2; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + (I + C / 2) * cell, (lo + hi) / 2, z0 + (J + C / 2) * cell), Math.hypot(C * cell * 0.71, (hi - lo) / 2) + 5); S.mesh(g, mat, { from: [undefined, 22, 110][i], reach: [22, 110, 1e9][i] }); });
    }
  }
  /** Four aprons that start exactly on the grid's border, so there is no crack, and widen with distance. */
  function horizon() {
    const c = n / step + 1, rings = [26, 48, 66][S.q.level], grow = [1.09, 1.05, 1.036][S.q.level], unit = (3700 - size / 2) / ((grow ** rings - 1) / (grow - 1));
    for (let s = 0; s < 4; s++) {
      const p = new Float32Array(c * (rings + 1) * 3), b = new Float32Array(c * (rings + 1)), idx: number[] = []; let out = 0;
      for (let r = 0; r <= rings; r++) {
        for (let i = 0; i < c; i++) {
          const e = i * step, gi = s === 0 ? e : s === 1 ? n : s === 2 ? n - e : 0, gj = s === 0 ? 0 : s === 1 ? e : s === 2 ? n : n - e, k = r * c + i, u = gi / n - 0.5, v = gj / n - 0.5, f = 1 / Math.max(Math.hypot(u, v) * 2, 1e-3), round = lerp(1, f, smoothstep(0, 1500, out)), K = 1 + (out * 2) / size, x = cx + u * size * K * lerp(1, round, 0.8), z = cz + v * size * K * lerp(1, round, 0.8), kk = gj * w + gi;
          p[k * 3] = x; p[k * 3 + 2] = z; p[k * 3 + 1] = r ? lerp(y[kk], shape(x, z, lerp(y[kk], net[0], smoothstep(0, 900, out)), 400 + out, 1, Math.max(smoothstep(0, 2100, out), 1e-6), Math.max(unit * grow ** r, (7.5 * (size / 2 + out)) / (4 * c))), smoothstep(0, 160, out)) : y[kk]; b[k] = near[kk] + out;
          if (r && i) idx.push(k - c - 1, k - c, k - 1, k - 1, k - c, k);
        }
        out += unit * grow ** r;
      }
      const g = new THREE.BufferGeometry(); attr(g, 'position', p, 3); attr(g, 'aB', b, 1); g.setIndex(idx); g.computeVertexNormals(); const q = g.attributes.normal; for (let i = 0; i < c; i++) { const e = i * step, gi = s === 0 ? e : s === 1 ? n : s === 2 ? n - e : 0, gj = s === 0 ? 0 : s === 1 ? e : s === 2 ? n : n - e, k = (gj * w + gi) * 3; q.setXYZ(i, nor[k], nor[k + 1], nor[k + 2]); } S.mesh(g, mat, { receive: false });
    }
  }
}

/** Where the drawn rock lies over a spot of a steep slope, as the vertex shader of the crags has it, and how far a ledge juts out there. Null where the slope is no rock. */
export function onRock(S: Stage, x: number, z: number): { x: number; y: number; z: number; ledge: number } | null {
  if (!S.theme.cliff || !S.q.level) return null; const G = S.grid, E = G.cell, nx = S.groundY(x - E, z) - S.groundY(x + E, z), nz = S.groundY(x, z - E) - S.groundY(x, z + E), l = 1 / Math.hypot(nx, 2 * E, nz), up = 2 * E * l, near = G.near[Math.round((z - G.z0) / E) * (G.n + 1) + Math.round((x - G.x0) / E)], w = smoothstep(0.17, 0.36, 1 - up) * smoothstep(3, 10, near) * smoothstep(420, 330, near) * lerp(0.3, 1, smoothstep(0.22, 0.52, 1 - up)); if (!(w > 0.5)) return null;
  const lie = picture('macro').image, tex = (t: { data: ArrayLike<number> | null; width: number }, u: number, v: number, c: number) => { const n = t.width; return t.data![(wrap(Math.floor(v * n), n) * n + wrap(Math.floor(u * n), n)) * 4 + c] / 255; }, wall = picture('cliff').image as { data: Uint8Array; width: number }, y = S.groundY(x, z), q = y + (x - z) * 0.13 + (tex(lie as never, x / 137, z / 137, 0) - 0.5) * 9, a = Math.abs(nx) > Math.abs(nz);
  const at = (h: number) => (a ? tex(wall, z / WALL, h / WALL, 3) : tex(wall, x / WALL + 0.37, h / WALL, 3)) * 3.2 + (a ? tex(wall, (z + 61) / BIG, (h + 61) / BIG, 3) : tex(wall, (x + 61) / BIG + 0.37, (h + 61) / BIG, 3)) * (3.2 * BIG) / WALL - 3.6;
  const out = Math.min(Math.max(at(q), 0), Math.max(near - 3, 0) * 0.55) * w, side = Math.hypot(nx, nz) || 1; return { x: x + (nx / side) * out, y, z: z + (nz / side) * out, ledge: at(q - 0.4) - at(q + 1.3) };
}

/** How much of the verge is gravel trap: eases in and out over some metres, so the shader can draw a ragged end. */
const bed = (t: Stage['t'], i: number, sg: number) => { const run = sg > 0 ? t.runL : t.runR; let s = 0; for (let j = -3; j <= 3; j++) s += run[wrap(i + j, t.n)] === 'gravel' ? 1 : 0; return s / 7; };
/** Where a kerb is to be seen. On a banked oval the asphalt just runs on up the slope, so the few metres of kerb the driving model has there are left out of the picture. */
const drawn = new WeakMap<Stage, [Uint8Array, Uint8Array]>();
function kerbsOf(S: Stage): [Uint8Array, Uint8Array] {
  let k = drawn.get(S); if (!k) { const t = S.t; k = ([[t.kerbL, t.runL], [t.kerbR, t.runR]] as const).map(([on, run]) => on.map((v, i) => (v && !(run[i] === 'asphalt' && Math.abs(t.bank[i]) > 0.07) ? 1 : 0))) as [Uint8Array, Uint8Array]; drawn.set(S, k); } return k;
}
/** One side of the road, from its edge to the open country, as rows of points: the verge mesh and the grass both use it. */
class Verge {
  /** x, y, z, grass height, for each row, side (left first) and column */ readonly p: Float32Array; readonly n: Float32Array; readonly e: Float32Array;
  constructor(readonly S: Stage) {
    const t = S.t, n = t.n, W = COLS * 2, P = (this.p = new Float32Array(n * W * 4)), E = (this.e = new Float32Array(n * W)), N = (this.n = new Float32Array(n * W * 3)), R = skirt(S), th = S.theme, [KL, KR] = kerbsOf(S), far = [0.35, R * 0.1, R * 0.25, R * 0.48, R * 0.76, R];
    const mown = th.city ? 0 : LAND[t.def.scenery].mown > 0.8 ? 0.1 : 0.14;
    for (let i = 0; i < n; i++) for (const sg of [1, -1]) {
      const half = t.half[i], bar = sg > 0 ? t.barL[i] : t.barR[i], kerb = (sg > 0 ? KL : KR)[i], room = bar - half, first = Math.min(KERB_W, room * 0.6), kind = sg > 0 ? t.runL[i] : t.runR[i], inside = t.kappa[i] * sg > 0, lim = inside ? Math.max(0.9 / Math.abs(t.kappa[i]), bar + 0.4) : 1e9; let sunk = 0;
      for (let c = 0; c < COLS; c++) {
        const k = (i * W + (sg > 0 ? 0 : COLS) + c) * 4; let e = c < 3 ? (first * c) / 2 : c < 7 ? first + [Math.min(0.55, (room - first) * 0.2), (room - first) * 0.33, (room - first) * 0.68, room - first][c - 3] : room + far[c - 7], tall = mown; const d0 = half + e, d = Math.min(d0, lim); e = d - half;
        const x = t.x[i] + t.lx[i] * sg * d, z = t.z[i] + t.lz[i] * sg * d; let y = t.heightAt(i, sg * d);
        if (c < 3 && kerb && c !== 2) y -= 0.03 + (e < KERB_W ? 0.035 * Math.sin((Math.PI * e) / KERB_W) : 0); // the kerb covers this part
        if (c > 6) { // beyond the barrier: ease into the terrain, and slip under any other piece of road that runs close by
          const o = d - bar; y = lerp(y + (noise2(x / 3.1, z / 3.1, 5) - 0.5) * 0.16 * Math.min(o, 1), S.groundY(x, z), smoothstep(0.3, R * 0.82, o)) + 0.05; const free = S.clearance(x, z); if (c === COLS - 1) y -= 0.45; if (d0 > lim) y -= 0.12 * (c - 6); if (free < o - 0.5) sunk = Math.max(sunk, Math.min((o - 0.5 - free) * 0.35, 2.2)); y -= sunk; tall = sunk > 0.2 || d0 > lim ? 0 : lerp(0.2, 0.42, noise2(x / 11, z / 11, 77));
        } else if (c === 6 && mown) tall = 0.17;
        const off = th.city || (c < 7 && (kind !== 'grass' || bed(t, i, sg) > 0.02 || (c > 1 && t.surfaceAt(i, sg * (d - 0.02)) === 'asphalt') || t.surfaceAt(i, sg * (d + 0.4)) === 'asphalt'));
        const paved = sg === t.pit.side && t.inPitRange(i) && e > PIT_GAP && d < bar + 11; if (paved && c > 5) y = Math.min(y, t.heightAt(i, sg * bar)) - 0.12; // the pit apron and garages stand here
        P[k] = x; P[k + 1] = y; P[k + 2] = z; P[k + 3] = off || paved ? -0.12 : kerb && c < 3 ? -0.02 : c < 2 ? tall * (0.25 + 0.55 * c) : tall; E[k / 4] = e;
      }
    }
    for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) for (let c = 0; c < COLS; c++) { // normals across chunk borders too, so no seams show
      const at = (r: number, q: number) => (wrap(r, n) * W + s * COLS + q) * 4, a = at(i - 1, c), b = at(i + 1, c), u = at(i, Math.max(c - 1, 0)), v = at(i, Math.min(c + 1, COLS - 1)), tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2], ax = P[v] - P[u], ay = P[v + 1] - P[u + 1], az = P[v + 2] - P[u + 2];
      let nx = ty * az - tz * ay, ny = tz * ax - tx * az, nz = tx * ay - ty * ax; const l = (ny < 0 ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l; if (Math.abs(ny) < 0.2) { nx = nz = 0; ny = 1; } N.set([nx, ny, nz], (at(i, c) / 4) * 3);
    }
  }
  /** For the grass: place and height, and what kind of ground it is (metres from the road edge, gravel, kerb, metres outside the barrier). */
  tables(): [THREE.DataTexture, THREE.DataTexture] {
    const t = this.S.t, n = t.n, W = COLS * 2, k = new Float32Array(n * W * 4), table = (d: Float32Array) => { const q = new THREE.DataTexture(d as Float32Array<ArrayBuffer>, W, n, THREE.RGBAFormat, THREE.FloatType); q.needsUpdate = true; return q; }, kerb = kerbsOf(this.S);
    for (let i = 0; i < n; i++) for (let c = 0; c < W; c++) { const s = c < COLS ? 0 : 1, e = this.e[i * W + c]; k.set([e, bed(t, i, s ? -1 : 1), kerb[s][i], t.half[i] + e - (s ? t.barR[i] : t.barL[i])], (i * W + c) * 4); } return [table(this.p), table(k)];
  }
}

/** How hard cars brake (below 0) or pull (above 0) at each sample, in m/s², from the speed the racing line allows. */
function effort(S: Stage) {
  const t = S.t, n = t.n, v = new Float64Array(n), a = new Float64Array(n); for (let i = 0; i < n; i++) v[i] = Math.min(Math.sqrt(12.5 / Math.max(Math.abs(t.lineK[i]), 1e-5)), 78);
  for (let q = 0; q < 2 * n; q++) { const i = q % n, j = (i + 1) % n; v[j] = Math.min(v[j], Math.sqrt(v[i] ** 2 + 2 * t.ds * clamp(330 / v[i], 0.8, 7))); } for (let q = 2 * n; q > 0; q--) { const i = q % n, j = (i + n - 1) % n; v[j] = Math.min(v[j], Math.sqrt(v[i] ** 2 + 2 * t.ds * 11)); }
  for (let i = 0; i < n; i++) a[i] = (v[(i + 1) % n] ** 2 - v[i] ** 2) / (2 * t.ds); return a;
}

export function road(S: Stage) {
  const t = S.t, L = LAND[t.def.scenery], CH = 180, wrapS = 480, rng = new Rng(t.def.id + ':road'), verge = new Verge(S), push = effort(S), V = COLS * 2, [KL, KR] = kerbsOf(S);
  const roadMat = roadMaterial(S, L), vergeMat = landMaterial(S, L, true), kerbMat = kerbMaterial(S, L);
  // Relaid strips: a lane or the full width dug out and filled again
  const strips: { a: number; b: number; d0: number; d1: number; tone: number }[] = [];
  for (let i = 20; i < t.n - 60; i += rng.int(10, 80)) {
    const w = t.half[i], k = rng.next(), len = k < 0.7 ? rng.int(8, 45) : rng.int(3, 9), mid = (rng.next() - 0.6) * w, [d0, d1] = k < 0.35 ? [-w - 1, w + 1] : k < 0.52 ? [0.05, w + 1] : k < 0.7 ? [-w - 1, -0.05] : [mid, mid + rng.range(1.2, 3.4)];
    strips.push({ a: i, b: i + len, d0, d1, tone: clamp(L.age + (rng.next() < 0.6 ? -1 : 1) * rng.range(0.24, 0.5), 0.03, 1) }); i += len;
  }
  const rub = new Float32Array(t.n), side = new Float32Array(t.n); for (let i = 0; i < t.n; i++) { let m = 0, k = 0; for (let j = -12; j <= 12; j += 3) { const q = wrap(i + j, t.n); m += clamp(Math.abs(t.lineK[q]) * 55 + Math.max(-push[q], 0) * 0.09, 0, 1) / 9; k += t.lineK[q] / 9; } rub[i] = 0.34 + 0.66 * m; side[i] = clamp(-k * 90, -1, 1); }
  // Where water gathers: how far a spot lies below the road before and after it, signed with the side the road leans to
  const low = new Float32Array(t.n); for (let i = 0; i < t.n; i++) { let m = 0; for (const j of [8, 14, 20]) m += (t.y[wrap(i - j, t.n)] + t.y[wrap(i + j, t.n)]) / 6; low[i] = clamp((m - t.y[i]) * 2.2, 0.02, 1) * (t.bank[i] > 0 ? -1 : 1); }
  for (let a = 0; a < t.n; a += CH) {
    const b = Math.min(a + CH, t.n), s0 = Math.floor((a * t.ds) / wrapS) * wrapS;
    { // Road: rows are doubled where a relaid strip begins or ends, so its limits stay constant within each piece
      const cuts = [a, b]; for (const s of strips) for (const q of [s.a, s.b]) if (q > a && q < b) cuts.push(q); cuts.sort((x, y) => x - y); const pos: number[] = [], nor: number[] = [], R: number[] = [], Q: number[] = [], P: number[] = [], idx: number[] = [], C = 6;
      for (let c = 0; c + 1 < cuts.length; c++) {
        const i0 = cuts[c], i1 = cuts[c + 1]; if (i1 <= i0) continue; const st = strips.find((s) => s.a <= i0 && s.b >= i1);
        for (let i = i0; i <= i1; i++) {
          const j = wrap(i, t.n), w = t.half[j], l = 1 / Math.hypot(t.slope[j], 1, t.bank[j]), base = pos.length / 3;
          for (let q = 0; q <= C; q++) { const d = w - (q / C) * 2 * w; pos.push(t.x[j] + t.lx[j] * d, t.heightAt(j, d), t.z[j] + t.lz[j] * d); nor.push((-t.slope[j] * t.tx[j] - t.bank[j] * t.lx[j]) * l, l, (-t.slope[j] * t.tz[j] - t.bank[j] * t.lz[j]) * l); R.push(d, i * t.ds - s0, w, t.line[j]); Q.push(rub[j], side[j], (d > 0 ? t.runL : t.runR)[j] === 'asphalt' ? 4 / 3 : (d > 0 ? KL : KR)[j], low[j]); if (st) P.push(st.d0, st.d1, st.tone, Math.min(i - st.a, st.b - i) * t.ds); else P.push(0, 0, 0, -9); if (i > i0 && q) { const v = base + q, u = v - C - 1; idx.push(u - 1, u, v - 1, u, v, v - 1); } }
        }
      }
      const g = new THREE.BufferGeometry(); attr(g, 'position', pos, 3); attr(g, 'normal', nor, 3); attr(g, 'aR', R, 4); attr(g, 'aQ', Q, 4); attr(g, 'aP', P, 4); g.setIndex(idx); S.mesh(g, roadMat);
    }
    { // Both verges in one piece
      const rows = b - a + 1, pos = new Float32Array(rows * V * 3), nor = new Float32Array(rows * V * 3), B = new Float32Array(rows * V * 4), F = new Float32Array(rows * V * 4), idx: number[] = [];
      for (let r = 0; r < rows; r++) {
        const j = wrap(a + r, t.n);
        for (let c = 0; c < V; c++) { const left = c < COLS, sg = left ? 1 : -1, k = r * V + c, q = j * V + c, e = verge.e[q], kind = (left ? t.runL : t.runR)[j]; for (let u = 0; u < 3; u++) { pos[k * 3 + u] = verge.p[q * 4 + u]; nor[k * 3 + u] = verge.n[q * 3 + u]; } B.set([t.half[j] + e - (left ? t.barL[j] : t.barR[j]), (a + r) * t.ds - s0, sg * t.lx[j], sg * t.lz[j]], k * 4); F.set([e, bed(t, j, sg), +(kind === 'asphalt'), (left ? KL : KR)[j]], k * 4); if (r && c % COLS) { const v = k, o = k - V; if (left) idx.push(o - 1, v - 1, o, o, v - 1, v); else idx.push(o - 1, o, v - 1, o, v, v - 1); } }
      }
      const g = new THREE.BufferGeometry(); attr(g, 'position', pos, 3); attr(g, 'normal', nor, 3); attr(g, 'aB', B, 4); attr(g, 'aV', F, 4); g.setIndex(idx); S.mesh(g, vergeMat);
    }
  }
  // Kerbs in shorter pieces: up close with every rib, then plain, then not at all
  const near = S.q.level ? 32 : 0; for (let a = 0; a < t.n; a += CH / 2) for (const fine of near ? [true, false] : [false]) { const k = kerbs(S, a, Math.min(a + CH / 2, t.n), Math.floor((a * t.ds) / wrapS) * wrapS, rub, fine); if (k) S.mesh(k, kerbMat, fine ? { reach: near } : { from: near || undefined, reach: REACH.rail }); }
  const markMat = markMaterial(S); for (const g of marks(S, push, rng)) S.mesh(g, markMat, { reach: REACH.fine }).renderOrder = 1;
  S.verge = (i, d) => { const sg = d > 0 ? 0 : COLS, e = Math.abs(d) - t.half[i], at = (i * V + sg) * 1; let c = 1; while (c < COLS - 1 && verge.e[at + c] < e) c++; const a = verge.e[at + c - 1], b = verge.e[at + c]; return e > verge.e[at + COLS - 1] ? null : lerp(verge.p[(at + c - 1) * 4 + 1], verge.p[(at + c) * 4 + 1], b > a ? clamp((e - a) / (b - a), 0, 1) : 0); };
  if (S.q.level > 0 && !S.theme.city) grass(S, L, verge.tables());
}

/** Raised kerbs with a saw-tooth of ribs, within a centimetre of the height the wheels feel. The inner lip runs a little way under the asphalt, so no gap shows between them. fine: with every rib as a step; without, the shader's shading alone shows them. */
function kerbs(S: Stage, a: number, b: number, s0: number, rub: Float32Array, fine: boolean) {
  const t = S.t, pos: number[] = [], nor: number[] = [], K: number[] = [], T: number[] = [], idx: number[] = [], E = [-0.06, 0.03, 0.3, 0.65, 1.0, 1.26, 1.3], C = E.length, coarse = !fine, [KL, KR] = kerbsOf(S);
  for (const sg of [1, -1]) {
    const on = sg > 0 ? KL : KR, line = (i: number) => clamp(1.25 - (t.half[i] - sg * t.line[i] - 0.8) * 0.45, 0.12, 1) * rub[i];
    for (let s = a; s < b;) {
      if (!on[s]) { s++; continue; } let e = s; while (e < b && on[wrap(e, t.n)]) e++; const open = !on[wrap(s - 1, t.n)], shut = !on[wrap(e, t.n)], m0 = s * t.ds, m1 = e * t.ds, rows: [number, number][] = [];
      if (coarse) for (let i = s; i <= e; i++) rows.push([i * t.ds, 0]); else { rows.push([m0, (m0 / RIB) % 1]); for (let r = Math.floor(m0 / RIB); r * RIB < m1; r++) { const u = (r + 0.88) * RIB, v = (r + 1) * RIB; if (u > m0 && u < m1) rows.push([u, 1]); if (v > m0 && v < m1) rows.push([v, 0]); } rows.push([m1, (m1 / RIB) % 1]); }
      rows.forEach(([m, up], r) => {
        const f = m / t.ds, i = Math.min(Math.floor(f), e - 1), u = f - i, p = wrap(i, t.n), q = wrap(i + 1, t.n), end = smoothstep(0, 1, Math.min(open ? (m - m0) / 5 : 1, shut ? (m1 - m) / 5 : 1, 1)), tx = lerp(t.tx[p], t.tx[q], u), tz = lerp(t.tz[p], t.tz[q], u), lx = tz, lz = -tx, base = pos.length / 3, bump = 0.035;
        for (let c = 0; c < C; c++) {
          const x = c < 2 ? E[c] : 0.03 + (E[c] - 0.03) * (0.12 + 0.88 * end), d = sg * (lerp(t.half[p], t.half[q], u) + x), arch = bump * Math.sin((Math.PI * Math.max(x, 0)) / 1.3), flat = (n: number) => t.heightAt(n, d) + (on[n] ? 0 : arch);
          const y = lerp(flat(p), flat(q), u) - arch * (1 - end) + (c === 0 ? -0.012 : c === C - 1 ? -0.05 : 0.004 + (coarse ? 0 : (up - 0.5) * 0.02 * Math.min(end, c === 1 ? 0 : c === C - 2 ? 0.3 : 1))) - (1 - end) * 0.012;
          const dy = t.bank[p] + sg * bump * (Math.PI / 1.3) * Math.cos((Math.PI * x) / 1.3) * end, sl = lerp(t.slope[p], t.slope[q], u), l = 1 / Math.hypot(sl, 1, dy);
          pos.push(lerp(t.x[p] + t.lx[p] * d, t.x[q] + t.lx[q] * d, u), y, lerp(t.z[p] + t.lz[p] * d, t.z[q] + t.lz[q] * d, u)); nor.push((-sl * tx - dy * lx) * l, l, (-sl * tz - dy * lz) * l); K.push(x, m - s0, line(p)); T.push(tx, tz);
          if (r && c) { const v = base + c, o = v - C; if (sg > 0) idx.push(o - 1, v - 1, o, o, v - 1, v); else idx.push(o - 1, o, v - 1, o, v, v - 1); }
        }
      });
      s = e + 1;
    }
  }
  if (!idx.length) return null; const g = new THREE.BufferGeometry(); attr(g, 'position', pos, 3); attr(g, 'normal', nor, 3); attr(g, 'aK', K, 3); attr(g, 'aT', T, 2); g.setIndex(idx); return g;
}

/** Old tyre marks: locked wheels into corners, slides and wheelspin on the way out. Always the same for a track. */
function marks(S: Stage, push: Float64Array, rng: Rng) {
  const t = S.t, out: THREE.BufferGeometry[] = []; let pos: number[] = [], nor: number[] = [], M: number[] = [], idx: number[] = [], from = 0, id = 0;
  const flush = () => { if (!idx.length) return; const g = new THREE.BufferGeometry(); attr(g, 'position', pos, 3); attr(g, 'normal', nor, 3); attr(g, 'aM', M, 3); g.setIndex(idx); out.push(g); pos = []; nor = []; M = []; idx = []; };
  /** One wheel's mark: from metre s, d(f) gives its place across the road for f = 0..1. */
  const mark = (s: number, len: number, d: (f: number) => number, wide: number, dark: number) => {
    const rows = Math.max(3, Math.ceil(len / 2.5)); id++;
    for (let r = 0; r <= rows; r++) { const f = r / rows, q = wrap(s + len * f, t.length) / t.ds, i = Math.floor(q) % t.n, j = (i + 1) % t.n, u = q - Math.floor(q), c = clamp(d(f), -t.half[i] + 0.35, t.half[i] - 0.35), l = 1 / Math.hypot(t.slope[i], 1, t.bank[i]);
      for (const e of [1, -1]) { const x = c + (e * wide) / 2; pos.push(lerp(t.x[i] + t.lx[i] * x, t.x[j] + t.lx[j] * x, u), lerp(t.heightAt(i, x), t.heightAt(j, x), u) + 0.004, lerp(t.z[i] + t.lz[i] * x, t.z[j] + t.lz[j] * x, u)); nor.push((-t.slope[i] * t.tx[i] - t.bank[i] * t.lx[i]) * l, l, (-t.slope[i] * t.tz[i] - t.bank[i] * t.lz[i]) * l); M.push(e, len * f + (id % 40) * 300, dark * smoothstep(0, 0.12, f) * smoothstep(1, 0.8, f)); }
      if (r) { const v = pos.length / 3 - 2; idx.push(v - 2, v - 1, v, v - 1, v + 1, v); } }
  };
  for (let i = 0; i < t.n; i++) {
    if (i - from > 160) { flush(); from = i; } const s = i * t.ds, p = push[i], k = t.lineK[i];
    if (p < -5 && rng.next() < 0.26) { const len = rng.range(9, 46), o = t.line[i] + (rng.next() - 0.5) * 2.6, drift = (rng.next() - 0.5) * 0.9, both = rng.next() < 0.75, dark = rng.range(0.35, 0.95), tr = rng.range(1.5, 1.66), at = (f: number) => lerp(o, sampleLine(S, s + len * f) + o - t.line[i], 0.8) + drift * f * f; for (const e of both ? [1, -1] : [rng.next() < 0.5 ? 1 : -1]) mark(s + (e > 0 ? 0 : rng.next() * 2), len, (f) => at(f) + (e * tr) / 2, rng.range(0.17, 0.26), dark * (e > 0 ? 1 : rng.range(0.5, 1))); }
    if (Math.abs(k) > 0.011 && p > -2 && rng.next() < 0.17) { const len = rng.range(10, 32), o = t.line[i] + (rng.next() - 0.5) * 1.6, wide = -Math.sign(k) * rng.range(0.5, 3), dark = rng.range(0.3, 0.85); for (const e of [1, -1]) mark(s, len, (f) => sampleLine(S, s + len * f) + o - t.line[i] + wide * f * f + e * 0.79, rng.range(0.18, 0.28), dark * (e * k < 0 ? 1 : 0.55)); }
  }
  flush(); return out;
}
const sampleLine = (S: Stage, s: number) => S.t.sample(S.t.line, s);
