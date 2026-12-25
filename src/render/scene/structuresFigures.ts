import * as THREE from 'three';
import { clamp, Rng } from '../../core/math';
import { keep, tileNoise } from '../texgen';

/**
 * The people of a race weekend. Each figure is a jointed body: bones between joints, set in place by reaching for something (a pocket, a phone,
 * a knee), with a round limb round each bone. The same bodies serve twice: as solid shapes close by, put together in the vertex shader from a
 * table of joints, and as pictures from five sides for the crowd further off (what each pixel is made of, and which way it faces).
 */
type P3 = [number, number, number];
/** A limb from a to b with a radius at either end, `wide` times wider along the horizontal direction turned by `side`. */
interface Limb { a: P3; ra: number; b: P3; rb: number; m: number; wide: number; side: number; shade: number }
const TOP = 1, BOT = 2, SKIN = 3, HAIR = 4, DARK = 5;
export const LIMBS = 22, SKULL = 4, JAW = 5;
/** Figures 0 to 8 sit, 9 to 11 sit with their arms up, 12 to 25 stand, 26 to 31 cheer. */
export const FIGURES = 32, SIT = [0, 9, 12] as const, STAND = [12, 26] as const, CHEER = [26, 32] as const;
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Bend a two-part limb so that it reaches from a towards c: the joint in the middle goes to the `pole` side. */
function reach(a: P3, c: P3, l1: number, l2: number, pole: P3): [P3, P3] { const d = add(c, a, -1), n = unit(d), L = Math.min(Math.hypot(...d), (l1 + l2) * 0.995), e = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(l1 * l1 - e * e, 0)), p = unit(add(pole, n, -dot(pole, n))); return [add(add(a, n, e), p, h), add(a, n, L)]; }
/** What an arm does: where the hand goes (outwards, up from the hip, forwards), where the elbow points. */
const ARMS: Record<string, [P3, P3]> = { hang: [[0.25, -0.04, 0.05], [0.4, 0, -1]], pocket: [[0.18, 0.03, 0.09], [1, 0, -0.8]], fold: [[-0.1, 0.27, 0.19], [1, -0.7, 0.2]], hip: [[0.17, 0.1, 0.04], [1, 0, -0.5]], phone: [[0.03, 0.36, 0.27], [0.7, -1, 0]], film: [[0.08, 0.68, 0.32], [0.8, -1, 0]], up: [[0.3, 0.98, 0.1], [1, 0.2, 0]], up2: [[0.14, 1.0, 0.12], [1, 0, 0.3]], clap: [[0.02, 0.4, 0.29], [1, -0.7, 0]], cup: [[0.13, 0.33, 0.24], [0.6, -1, -0.2]], back: [[0.05, 0.06, -0.15], [1, 0, -0.6]], lap: [[0.08, 0.06, 0.24], [1, 0, -0.4]], knee: [[0.13, 0.05, 0.38], [0.8, 0, -0.4]], rail: [[0.27, 0.16, 0.32], [1, -0.4, -0.3]] };
const DO: [string, string][] = [['lap', 'lap'], ['fold', 'fold'], ['knee', 'knee'], ['phone', 'lap'], ['cup', 'lap'], ['knee', 'lap'], ['lap', 'cup'], ['phone', 'phone'], ['lap', 'knee'], ['up', 'up2'], ['clap', 'clap'], ['up2', 'lap'], ['hang', 'hang'], ['pocket', 'pocket'], ['fold', 'fold'], ['hip', 'hang'], ['phone', 'hang'], ['cup', 'pocket'], ['film', 'film'], ['back', 'back'], ['rail', 'rail'], ['cup', 'hang'], ['hang', 'pocket'], ['phone', 'phone'], ['hang', 'hip'], ['fold', 'fold'], ['up', 'up'], ['up2', 'hang'], ['clap', 'clap'], ['up', 'up2'], ['film', 'pocket'], ['up2', 'up2']];
function body(i: number): Limb[] {
  const r = new Rng(i * 97 + 5), out: Limb[] = [], sit = i < 12, woman = i % 5 === 1 || i % 5 === 3, short = i % 7 === 3, coat = i % 3 === 0, k = i === 22 || i === 7 ? 0.8 : 1; let turn = r.range(-0.35, 0.35);
  const limb = (a: P3, ra: number, b: P3, rb: number, m: number, wide = 1, shade = 1, side = turn) => out.push({ a, ra: ra * k, b, rb: rb * k, m, wide, side, shade });
  // Weight on one leg, the hip pushed out over it
  const lean = sit ? (DO[i][0] === 'knee' ? 0.42 : i % 4 === 1 ? -0.16 : r.range(-0.05, 0.12)) : DO[i][0] === 'rail' ? 0.24 : r.range(-0.05, 0.07), sway = sit ? r.range(-0.06, 0.06) : r.range(-0.07, 0.07), one = r.next() < 0.5 ? 1 : -1, hip: P3 = [sit ? 0 : one * r.range(0.01, 0.055), (sit ? 0.5 : 0.93) * k, sit ? -0.02 : 0];
  const at = (x: number, y: number, z: number): P3 => { const c = Math.cos(turn), s = Math.sin(turn); return [hip[0] + (x * c + z * s + sway * y) * k, hip[1] + y * k * Math.cos(lean * 0.8), hip[2] + (-x * s + z * c + lean * y) * k]; }, sw = woman ? 0.155 : 0.19;
  // Trunk and head
  limb(at(0, coat ? 0.05 : -0.02, 0), woman ? 0.118 : 0.112, at(0, 0.1, 0), 0.105, coat ? TOP : BOT, woman ? 1.42 : 1.36); limb(at(0, 0.09, 0), coat ? 0.118 : 0.104, at(0, 0.38, 0.01), woman ? 0.112 : 0.126, TOP, woman ? 1.32 : 1.42); limb(at(-sw * 0.86, 0.445, 0), 0.062, at(sw * 0.86, 0.445, 0), 0.062, TOP, 1); limb(at(0, 0.45, 0), 0.056, at(0, 0.565, 0.02), 0.05, SKIN, 1, 0.8);
  const look = turn + r.range(-0.5, 0.5), down = DO[i].includes('phone') ? 0.05 : 0, H = at(0, 0.675 - down * 0.4, 0.025 + down), c = Math.cos(look), s = Math.sin(look), h = (x: number, y: number, z: number): P3 => [H[0] + (x * c + z * s) * k, H[1] + y * k, H[2] + (-x * s + z * c) * k];
  limb(h(0, 0.02, -0.03), 0.087, h(0, 0.02, 0.012), 0.08, SKIN, 0.92, 1, look); limb(h(0, -0.045, 0.03), 0.062, h(0, -0.07, 0.045), 0.045, SKIN, 1, 0.94, look);
  const cap = i % 4 === 0, bald = i % 11 === 5, hood = i % 9 === 4; limb(h(0, 0.045, -0.034), bald ? 0.08 : 0.097, h(0, 0.055, -0.01), bald ? 0.075 : 0.091, cap || hood ? TOP : HAIR, 0.95, cap ? 0.8 : 1, look);
  if (cap) limb(h(-0.035, 0.065, 0.1), 0.02, h(0.035, 0.065, 0.1), 0.02, TOP, 1, 0.6, look); else if (woman) limb(h(0, 0.03, -0.075), 0.07, h(0, -0.15, -0.075), 0.05, HAIR, 1.35, 0.9, look); else limb(h(0, 0, -0.06), 0.078, h(0, -0.04, -0.05), 0.066, hood ? TOP : HAIR, 1, 0.8, look);
  limb(h(0, -0.004, 0.082), 0.012, h(0, -0.024, 0.097), 0.014, SKIN, 1, 1.05, look);
  // Arms
  for (const q of [-1, 1]) { const [t, p] = ARMS[DO[i][q < 0 ? 0 : 1]], a = at(q * sw, 0.44, 0), [e, w] = reach(a, at(q * (t[0] + r.range(-0.02, 0.02)), t[1] + r.range(-0.03, 0.03), t[2]), 0.28, 0.25, at(q * p[0], p[1], p[2]).map((v, n) => v - hip[n]) as P3), sleeve = coat ? 0.058 : 0.052; limb(a, sleeve + 0.006, e, sleeve - 0.008, TOP, 1, 0.95); limb(e, 0.043, w, coat ? 0.036 : 0.03, coat || i % 3 === 1 ? TOP : SKIN, 1, 0.95); const n = unit(add(w, e, -1)); limb(w, 0.03, add(w, n, 0.075), 0.03, SKIN, 0.8, 0.95); }
  // Legs
  for (const q of [-1, 1]) {
    const a = at(q * 0.085, -0.04, 0), free = q !== one, foot: P3 = sit ? [q * r.range(0.09, 0.2), 0.09, r.range(0.3, 0.52)] : [q * r.range(0.08, 0.15) + (free ? q * 0.04 : 0), 0.09, free ? r.range(-0.06, 0.14) : 0], [e, w] = reach(a, foot.map((v) => v * k) as P3, 0.415 * k, 0.4 * k, sit ? [q * 0.25, 1, 0.6] : [q * 0.3, 0, 1]), t = sit ? q * 0.2 : q * r.range(0.1, 0.5);
    limb(a, 0.088, e, 0.062, BOT, 1.06, 0.98); limb(e, 0.06, w, short ? 0.042 : 0.052, short ? SKIN : BOT, 1, 0.94); limb([w[0], w[1] - 0.045, w[2] - 0.015], 0.043, [w[0] + Math.sin(t) * 0.14, w[1] - 0.055, w[2] + Math.cos(t) * 0.14], 0.036, DARK, 1.1, 1, t);
  }
  // Something carried
  if (i % 6 === 2 && !sit) limb(at(0.02, 0.16, -0.17), 0.1, at(0.02, 0.36, -0.16), 0.095, DARK, 1.3, 2.2); else if (DO[i][0] === 'phone' || DO[i][0] === 'film' || DO[i][0] === 'cup') { const w = out[11].b; limb([w[0], w[1], w[2] + 0.02], 0.028, [w[0], w[1] + 0.07, w[2] + 0.03], 0.026, DARK, 1, 3); } else limb(at(0, 0, 0), 0.02, at(0, 0.05, 0), 0.02, TOP);
  return out;
}
let all: Limb[][] | null = null, table: THREE.DataTexture | null = null;
const bodies = () => (all ??= Array.from({ length: FIGURES }, (_, i) => body(i)));

/** One round limb with closed ends, for all: which end, how far beyond it, how far out, and round. */
export function limbShape(sides: number, count = LIMBS) {
  const rings: [number, number, number][] = [[0, -1, 0], [0, -0.72, 0.7], [0, 0, 1], [1, 0, 1], [1, 0.72, 0.7], [1, 1, 0]], pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let l = 0; l < count; l++) for (let r = 0; r < 6; r++) for (let q = 0; q <= sides; q++) { const a = (q / sides) * Math.PI * 2; pos.push(rings[r][2] * Math.cos(a), rings[r][2] * Math.sin(a), rings[r][1]); uv.push(l, rings[r][0]); if (r && q) { const i = pos.length / 3 - 1, b = i - sides - 1; if (r > 1) idx.push(b - 1, b, i - 1); if (r < 5) idx.push(b, i, i - 1); } }
  return { pos, uv, idx };
}
/** Place one corner of that shape on a limb: spot and direction, body frame. The shader below does the same. */
function corner(l: Limb, x: number, y: number, z: number, end: number, P: P3, N: P3) {
  const t = unit(add(l.b, l.a, -1)), s: P3 = [Math.cos(l.side), 0, -Math.sin(l.side)], d = dot(s, t), f = Math.abs(d) > 0.94 ? ([0, 1, 0] as P3) : s, u = unit(add(f, t, -dot(f, t))), v: P3 = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], c = end ? l.b : l.a, r = end ? l.rb : l.ra, w = l.wide;
  let n = 0; for (let k = 0; k < 3; k++) { P[k] = c[k] + (t[k] * z + u[k] * x * w + v[k] * y) * r; N[k] = t[k] * z + (u[k] * x) / w + v[k] * y; n += N[k] * N[k]; } n = 1 / Math.sqrt(n || 1); for (let k = 0; k < 3; k++) N[k] *= n;
}
/** The joints of every figure as a table: a + radius, b + radius, then direction of the wide side, how wide, and material + shade / 4. */
export function joints() {
  if (table) return table; const d = new Float32Array(LIMBS * 3 * FIGURES * 4); bodies().forEach((b, f) => b.forEach((l, i) => d.set([...l.a, l.ra, ...l.b, l.rb, Math.cos(l.side), -Math.sin(l.side), l.wide, l.m + Math.min(l.shade / 4, 0.99)], (f * LIMBS + i) * 12))); const t = new THREE.DataTexture(d, LIMBS * 3, FIGURES, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return (table = t);
}
export const JOINT_V = /* glsl */ `vec4 j0=texelFetch(joints,ivec2(int(uv.x)*3,fig),0),j1=texelFetch(joints,ivec2(int(uv.x)*3+1,fig),0),j2=texelFetch(joints,ivec2(int(uv.x)*3+2,fig),0); vec3 jt=normalize(j1.xyz-j0.xyz),js=vec3(j2.x,0.,j2.y); if(abs(dot(js,jt))>.94) js=vec3(0.,1.,0.); js=normalize(js-jt*dot(js,jt)); vec3 jv=cross(jt,js); vec4 je=uv.y>.5?j1:j0; vec3 transformed=je.xyz+(jt*position.z+js*position.x*j2.z+jv*position.y)*je.w,objectNormal=normalize(jt*position.z+js*position.x/j2.z+jv*position.y);`;

/** Pictures: figures from five sides (0 front .. 4 back), 64 x 128 texels each for 1.1 x 2.2 m. */
export const COLS = 16, ROWS = (FIGURES * 5) / COLS, CW = 64, CH = 128, WIDE = 1.1, TALL = 2.2;
const SS = 2;
function draw() {
  const W = CW * SS, H = CH * SS, K = W / WIDE, w = COLS * CW, hh = ROWS * CH, A = new Uint8Array(w * hh * 4), B = new Uint8Array(w * hh * 4).fill(128), z = new Float32Array(W * H), m = new Uint8Array(W * H), nx = new Float32Array(W * H), ny = new Float32Array(W * H), sh = new Float32Array(W * H), F = new Float32Array(CW * CH * 7), S = limbShape(9), n = S.pos.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), NX = new Float32Array(n), NY = new Float32Array(n), P: P3 = [0, 0, 0], N: P3 = [0, 0, 0], HX = new Float32Array(n), HY = new Float32Array(n), HZ = new Float32Array(n), per = S.idx.length / LIMBS;
  bodies().forEach((limbs, f) => { const skull = limbs[SKULL]; for (let view = 0; view < 5; view++) {
    z.fill(-9); m.fill(0); const c = Math.cos((view * Math.PI) / 4), s = Math.sin((view * Math.PI) / 4), hc = Math.cos(skull.side), hs = Math.sin(skull.side);
    for (let i = 0; i < n; i++) { corner(limbs[S.uv[i * 2]], S.pos[i * 3], S.pos[i * 3 + 1], S.pos[i * 3 + 2], S.uv[i * 2 + 1], P, N); X[i] = (P[0] * c - P[2] * s) * K + W / 2; Y[i] = P[1] * K; Z[i] = P[0] * s + P[2] * c; NX[i] = N[0] * c - N[2] * s; NY[i] = N[1]; const a = P[0] - skull.b[0], b = P[1] - skull.b[1], d = P[2] - skull.b[2]; HX[i] = a * hc - d * hs; HY[i] = b; HZ[i] = a * hs + d * hc; }
    let xa = W, xb = 0, yb = 0; for (let i = 0; i < n; i++) { xa = Math.min(xa, X[i]); xb = Math.max(xb, X[i]); yb = Math.max(yb, Y[i]); } xa = Math.max(0, (Math.floor(xa / 2) - 4) * 2); xb = Math.min(W, (Math.ceil(xb / 2) + 4) * 2); yb = Math.min(H, (Math.ceil(yb / 2) + 4) * 2); // only this much of the cell is not empty
    for (let q = 0; q < S.idx.length; q += 3) {
      const i0 = S.idx[q], i1 = S.idx[q + 1], i2 = S.idx[q + 2], li = Math.floor(q / per), l = limbs[li], ax = X[i0], ay = Y[i0], bx = X[i1] - ax, by = Y[i1] - ay, cx = X[i2] - ax, cy = Y[i2] - ay, D = bx * cy - by * cx; if (D <= 1e-6) continue; // facing away
      const x0 = Math.max(0, Math.ceil(Math.min(ax, X[i1], X[i2]) - 0.5)), x1 = Math.min(W - 1, Math.max(ax, X[i1], X[i2]) - 0.5), y0 = Math.max(0, Math.ceil(Math.min(ay, Y[i1], Y[i2]) - 0.5)), y1 = Math.min(H - 1, Math.max(ay, Y[i1], Y[i2]) - 0.5);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - ax, py = y + 0.5 - ay, u = (px * cy - py * cx) / D, v = (bx * py - by * px) / D; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; const o = 1 - u - v, d = Z[i0] * o + Z[i1] * u + Z[i2] * v, k = y * W + x; if (d <= z[k]) continue; z[k] = d; m[k] = l.m; nx[k] = NX[i0] * o + NX[i1] * u + NX[i2] * v; ny[k] = NY[i0] * o + NY[i1] * u + NY[i2] * v; let e = l.shade;
        if (li === SKULL && HZ[i0] > -0.02) { const a = Math.abs(HX[i0] * o + HX[i1] * u + HX[i2] * v), b = HY[i0] * o + HY[i1] * u + HY[i2] * v; e *= 1 - 0.6 * clamp(1.5 - Math.hypot((a - 0.031) / 0.017, (b + 0.004) / 0.011), 0, 1); } sh[k] = e;
      }
    }
    // Shade where a neighbouring part stands in front, and folds in cloth
    for (let y = 0; y < yb; y++) for (let x = xa, k = y * W + xa; x < xb; x++, k++) if (m[k]) { let o = 0; for (const [a, b] of NEAR) { const i = x + a, j = y + b; if (i >= 0 && j >= 0 && i < W && j < H) o += clamp((z[j * W + i] - z[k] - 0.012) * 9, 0, 0.7); } sh[k] *= 1 - Math.min(o * 0.13, 0.6); if (m[k] < 3) { const e = tileNoise(x * 0.09 + y * 0.05, y * 0.055 - x * 0.03, 64, 64, f) + 0.5 * tileNoise(x * 0.21, y * 0.12 + x * 0.06, 64, 64, f + 9) - 0.75; sh[k] *= 1 + e * 0.42; ny[k] += e * 0.35; } }
    // Average down, and let colours spill past the outline so distant copies keep clean edges
    F.fill(0); for (let y = 0; y < yb; y++) for (let x = xa; x < xb; x++) { const q = y * W + x, a = m[q]; if (!a) continue; const k = ((y >> 1) * CW + (x >> 1)) * 7; F[k]++; if (a < 4) F[k + a]++; F[k + 4] += nx[q]; F[k + 5] += ny[q]; F[k + 6] += sh[q] * (a === DARK ? 0.45 : 1); }
    const cell = f * 5 + view, ox = (cell % COLS) * CW, oy = Math.floor(cell / COLS) * CH; for (let y = 0; y < yb / 2; y++) for (let x = xa / 2; x < xb / 2; x++) { let k = (y * CW + x) * 7; const q = ((oy + y) * w + ox + x) * 4, cov = F[k]; if (!cov) for (let d = 1; d < 4 && !F[k]; d++) for (const [a, b] of RING) { const u = x + a * d, v = y + b * d; if (u >= 0 && v >= 0 && u < CW && v < CH && F[(v * CW + u) * 7]) { k = (v * CW + u) * 7; break; } } const t = F[k] || 1; A[q] = (F[k + 1] / t) * 255; A[q + 1] = (F[k + 2] / t) * 255; A[q + 2] = (F[k + 3] / t) * 255; A[q + 3] = (cov / (SS * SS)) * 255; B[q] = clamp((F[k + 4] / t) * 127 + 128, 0, 255); B[q + 1] = clamp((F[k + 5] / t) * 127 + 128, 0, 255); B[q + 2] = clamp(F[k] ? (F[k + 6] / t) * 0.55 : 0.5, 0, 1) * 255; B[q + 3] = 255; }
  } });
  const T = (d: Uint8Array) => { const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, w, hh, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; };
  return { id: T(A), form: T(B) };
}
const RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]], NEAR = [...RING.map(([a, b]) => [a * 4, b * 4]), ...RING.map(([a, b]) => [a * 9, b * 9])];
export const pictures = () => keep('st-people', draw);
