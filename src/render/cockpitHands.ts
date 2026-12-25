import * as THREE from 'three';
import { smoothstep } from '../core/math';
import type { V3 } from './cockpitParts';
import { keep, tileFbm } from './texgen';

// Gloved right hand, gripping a rim that runs along y through the origin. x = away from the wheel's centre, z = towards the driver. What he sees of it is the
// thumb on the front of the rim, the flat between thumb and forefinger, the fingers going round behind and their tips coming out again on the inside.
const enum Part { finger, back, thumb, web, wrist }
interface Bone { ax: number; ay: number; az: number; x: number; y: number; z: number; l: number; r: number; dr: number; /** how softly it runs into its neighbours */ k: number; /** way from the bone to the back of the hand */ up: V3; part: Part; i: number }
const bones: Bone[] = [], bone = (part: Part, i: number, a: V3, b: V3, r0: number, r1: number, k: number, up: V3) => { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], u = Math.hypot(...up); bones.push({ ax: a[0], ay: a[1], az: a[2], x, y, z, l: x * x + y * y + z * z, r: r0, dr: r1 - r0, k, up: [up[0] / u, up[1] / u, up[2] / u], part, i }); };
const DORSAL: V3 = [0.93, 0.1, -0.2], WIDE: V3 = [0.18, 0.84, 0.5], W: V3 = [0.061, -0.05, 0.096], ARM: V3 = [0.0088, -0.024, 0.032];
[[0.0335, 0.0104, 1], [0.0118, 0.0108, 1.03], [-0.01, 0.0104, 1], [-0.031, 0.0092, 0.9]].forEach(([y, w, len], i) => {
  // Knuckle, two joints and tip on their way round the rim: angle from the outside, distance from its middle
  const on = (deg: number, r: number, dy: number): V3 => [Math.cos((deg * Math.PI) / 180) * r, y + dy, Math.sin((deg * Math.PI) / 180) * r], J = [on(30, 0.0405, 0), on(-40 * len, 0.0372, 0.001), on(-94 * len, 0.0295, 0.0015 - i * 0.0006), on(-150 * len, 0.0272, 0.002 - i * 0.001)], mid = (a: V3, b: V3): V3 => [a[0] + b[0], 0, a[2] + b[2]];
  for (let j = 0; j < 3; j++) bone(Part.finger, i * 3 + j, J[j], J[j + 1], w * (1.09 - j * 0.07), w * (1.02 - j * 0.09), 0.0016, mid(J[j], J[j + 1]));
  const o = 0.0168 - i * 0.0112; bone(Part.back, i, J[0], [W[0] + WIDE[0] * o, W[1] + WIDE[1] * o, W[2] + WIDE[2] * o], 0.0113, 0.0152, 0.007, DORSAL);
});
bone(Part.back, 4, [0.026, -0.017, 0.034], [0.046, -0.044, 0.078], 0.0135, 0.0165, 0.012, [0, -0.2, 1]); // ball of the thumb and heel of the hand
bone(Part.thumb, 0, [0.046, -0.03, 0.077], [0.0265, 0.002, 0.0455], 0.0155, 0.0133, 0.008, [0.35, 0.4, 0.85]); bone(Part.thumb, 1, [0.0265, 0.002, 0.0455], [0.0085, 0.0275, 0.034], 0.0131, 0.0113, 0.0026, [0.3, 0.3, 0.9]); bone(Part.thumb, 2, [0.0085, 0.0275, 0.034], [-0.0025, 0.0505, 0.0285], 0.0113, 0.0092, 0.002, [0.2, 0.2, 0.95]);
bone(Part.web, 0, [0.031, 0.006, 0.043], [0.0355, 0.029, 0.021], 0.0098, 0.0092, 0.011, [0.6, 0.3, 0.7]);
for (const s of [-1, 1]) { const o = (n: number) => WIDE.map((q, i) => W[i] + q * s * 0.0095 + ARM[i] * n) as V3; bone(Part.wrist, 0, o(0), o(1), 0.0212, 0.0235, 0.008, DORSAL); }
let near = 0, along = 0;
/** Distance to the skin. Leaves the nearest bone and the place along it in `near` and `along`. */
function skin(x: number, y: number, z: number): number {
  let d = 1, best = 1; for (let i = 0; i < bones.length; i++) {
    const q = bones[i], px = x - q.ax, py = y - q.ay, pz = z - q.az, t = Math.min(Math.max((px * q.x + py * q.y + pz * q.z) / q.l, 0), 1), r = q.r + q.dr * t, ex = px - q.x * t, ey = py - q.y * t, ez = pz - q.z * t, far = d + q.k + r, s2 = ex * ex + ey * ey + ez * ez; if (far > 0 && s2 > far * far * 1.000001) continue; // too far off to round the join
    let e = Math.sqrt(s2) - r; if (q.part === Part.wrist) e -= 0.0016 * smoothstep(0.32, 0.36, t) * smoothstep(0.72, 0.68, t) + 0.0022 * smoothstep(0.9, 0.96, t); // strap and hem
    if (e < best) { best = e; near = i; along = t; } const h = Math.max(q.k - Math.abs(d - e), 0) / q.k; d = Math.min(d, e) - h * h * q.k * 0.25;
  } return d;
}
/** Smooth skin over the bones: one vertex per grid cell the surface passes through, joined to its neighbours. Cells are only looked at near the surface. */
export const handGeometry = () => keep('ck-hand', () => {
  const s = 0.0022, B = 6, o: V3 = [-0.037, -0.116, -0.044], n: V3 = [69, 84, 95], D = new Float32Array(n[0] * n[1] * n[2]).fill(1), at = (i: number, j: number, k: number) => (k * n[1] + j) * n[0] + i;
  const live: V3[] = []; for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < n[0]; i += B) { const d = skin(o[0] + (i + B / 2) * s, o[1] + (j + B / 2) * s, o[2] + (k + B / 2) * s); if (Math.abs(d) < s * B * 1.15) live.push([i, j, k]); for (let c = k; c < Math.min(k + B, n[2]); c++) for (let b = j; b < Math.min(j + B, n[1]); b++) for (let a = i; a < Math.min(i + B, n[0]); a++) D[at(a, b, c)] = Math.abs(d) < s * B * 1.15 ? skin(o[0] + a * s, o[1] + b * s, o[2] + c * s) : d; }
  const id = new Int32Array(D.length).fill(-1), pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], ix: number[] = [], cells = (f: (i: number, j: number, k: number) => void) => { for (const [i, j, k] of live) for (let c = k; c < Math.min(k + B, n[2] - 1); c++) for (let b = j; b < Math.min(j + B, n[1] - 1); b++) for (let a = i; a < Math.min(i + B, n[0] - 1); a++) f(a, b, c); };
  cells((i, j, k) => {
    let c = 0, x = 0, y = 0, z = 0; for (let e = 0; e < 4; e++) { const u = e & 1, v = e >> 1; for (let a = 0; a < 3; a++) { const p0 = a === 0 ? i : i + u, p1 = a === 0 ? j + u : a === 1 ? j : j + v, p2 = a === 2 ? k : k + v, f = D[at(p0, p1, p2)], g = D[at(p0 + (a === 0 ? 1 : 0), p1 + (a === 1 ? 1 : 0), p2 + (a === 2 ? 1 : 0))]; if (f < 0 === g < 0) continue; const t = f / (f - g); x += p0 + (a === 0 ? t : 0); y += p1 + (a === 1 ? t : 0); z += p2 + (a === 2 ? t : 0); c++; } }
    if (!c) return; id[at(i, j, k)] = pos.length / 3; const X = o[0] + (x / c) * s, Y = o[1] + (y / c) * s, Z = o[2] + (z / c) * s, e = 0.0009; let nx = skin(X + e, Y, Z) - skin(X - e, Y, Z), ny = skin(X, Y + e, Z) - skin(X, Y - e, Z), nz = skin(X, Y, Z + e) - skin(X, Y, Z - e), l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const deep = Math.min(1, Math.max(0.1, skin(X + nx * 0.008, Y + ny * 0.008, Z + nz * 0.008) / 0.008)) ** 1.3; skin(X, Y, Z); const q = bones[near], t = along, up = nx * q.up[0] + ny * q.up[1] + nz * q.up[2];
    // A driver's glove: light leather on the back, over the thumb and along each finger, sewn on with a dark seam; black palm and sides; soft pads on the knuckles; a strap with a tab and a hem at the wrist
    const f = q.part === Part.finger, edge = f ? 0.55 : q.part === Part.thumb ? 0.42 : q.part === Part.wrist ? 0.1 : -0.12, body = smoothstep(edge - 0.05, edge + 0.05, up), seam = Math.exp(-(((up - edge) / 0.07) ** 2)); let v = 0.024 + 0.13 * body;
    if (f) { const j = q.i % 3; if (j === 0) v *= 1 - 0.7 * Math.exp(-(((t - 0.52) / 0.06) ** 2)) - 0.7 * Math.exp(-(((t - 0.08) / 0.05) ** 2)); if (j === 2) v *= 1 - 0.75 * smoothstep(0.55, 0.62, t); v *= 1 - 0.6 * Math.exp(-(((t - 1) / 0.09) ** 2)) * (j < 2 ? 1 : 0); } // pad on the knuckle, dark tip, crease at the joint
    if (q.part === Part.thumb && q.i === 2) v *= 1 - 0.8 * smoothstep(0.6, 0.68, t); if (q.part === Part.thumb) v *= 1 - 0.55 * Math.exp(-(((t - 1) / 0.07) ** 2)) * (q.i < 2 ? 1 : 0);
    let red = 0; if (q.part === Part.wrist) { const strap = smoothstep(0.32, 0.36, t) * smoothstep(0.72, 0.68, t), hem = smoothstep(0.88, 0.92, t); v = v * (1 - strap) + 0.013 * strap; red = strap * smoothstep(0.2, 0.3, ny * 0.7 + nz * 0.7) * smoothstep(0.86, 0.78, ny * 0.7 + nz * 0.7); v = v * (1 - hem) + 0.024 * hem; }
    v *= 1 - 0.75 * seam; v = (v * (1 - red) + 0.02 * red) * deep; pos.push(X, Y, Z); nor.push(nx, ny, nz); uv.push(X - Y, Z - 0.25 * (X + Y)); col.push(v + red * 0.13 * deep, v * 0.985, v * 0.955);
  });
  cells((i, j, k) => { if (!i || !j || !k) return; for (let a = 0; a < 3; a++) {
    const f = D[at(i, j, k)] < 0, g = D[at(i + (a === 0 ? 1 : 0), j + (a === 1 ? 1 : 0), k + (a === 2 ? 1 : 0))] < 0; if (f === g) continue; const q = a === 0 ? [at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k)] : a === 1 ? [at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1)] : [at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k)], [P, Q, R, S] = q.map((x) => id[x]); if (Math.min(P, Q, R, S) < 0 || Math.max(nor[P * 3 + 2], nor[Q * 3 + 2], nor[R * 3 + 2], nor[S * 3 + 2]) < -0.4) continue; /* turned away from the driver however the wheel stands */ if (f) ix.push(P, Q, R, P, R, S); else ix.push(P, R, Q, P, S, R);
  } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); return g;
});
/** Where the sleeve begins and which way the wrist points, in the hand's own space. */
export const WRIST = new THREE.Vector3(W[0] + ARM[0] * 0.45, W[1] + ARM[1] * 0.45, W[2] + ARM[2] * 0.45), WRIST_AXIS = new THREE.Vector3(...ARM).normalize();
/** Forearm in a race suit along +z from the origin: a knitted cuff, cloth that gathers behind it and hangs in soft folds, a light stripe down the outside. */
export const sleeveGeometry = () => keep('ck-sleeve', () => {
  const N = 52, S = 28, L = 0.36, g = new THREE.CylinderGeometry(1, 1, 1, S, N, true), p = g.attributes.position, c = new Float32Array(p.count * 3), uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5, a = Math.atan2(p.getX(i), p.getZ(i)), z = t * L, u = (a / 6.2832 + 1) % 1, fold = tileFbm(u, t, 3, 3, 4, 9) - 0.5, soft = smoothstep(0.03, 0.06, z), crease = Math.abs(Math.sin(z * 105 + Math.sin(a + 0.6) * 2.1 + fold * 7)) ** 0.6 - 0.6, k0 = Math.exp(-z * 5.5) * soft, rib = z < 0.034 ? Math.sin(a * 44) * 0.0004 : 0;
    const r = 0.0425 - 0.011 * smoothstep(0.003, 0, z) + rib + soft * (0.001 + 0.021 * Math.min(1, z / 0.26) + fold * 0.017 + crease * 0.0062 * k0) + 0.002 * Math.exp(-(((z - 0.036) / 0.004) ** 2)); p.setXYZ(i, Math.sin(a) * r, Math.cos(a) * r, z);
    const stripe = soft * smoothstep(0.16, 0.13, Math.abs(Math.atan2(Math.sin(a - 0.9), Math.cos(a - 0.9)))), k = (0.82 + fold * 0.3 + crease * 0.35 * k0) * (z < 0.034 ? 0.45 : 1); for (let q = 0; q < 3; q++) c[i * 3 + q] = Math.min(1, Math.max(0.25, k)) * (1 + stripe * 7); uv.setXY(i, u * 0.24, z);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
});
