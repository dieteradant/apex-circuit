import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/math';
import type { CarSpec } from '../data/types';
import type { Built } from './carBody';
import { join, Mesh } from './carMesh';
import type { V3 } from './carShape';
import { driverFile, reachOf, type DriverFile } from './driverFile';

/** Middle of the head (sx, hy, zs) and of the steering wheel (sx, wy, wz). */
export interface Seat { sx: number; hy: number; zs: number; wz: number; wy: number; race: boolean; open: boolean }
/** Where the driver sits: middle of the head, and of the steering wheel. The same sums as for the seat in carBody. */
function place({ surface: S }: Built) {
  const [c0, c1, c2] = S.sh.cabin, race = S.race, yb = S.Y(0, S.z(c0)), zd = S.z(c0) - 0.12, zs = S.proto ? S.z(lerp(c0, c1, 0.95)) - 0.14 : S.open ? S.z(lerp(c1, c2, 0.6)) + 0.12 : Math.min(S.z(lerp(c1, c2, race ? 0.36 : 0.22)), S.z(c1) - 0.18), top = S.open ? S.H + 0.05 : S.roofY(0.36, zs) - 0.055, hy = Math.min(lerp(yb, S.H, 0.6) + 0.03, top - 0.135);
  return { sx: S.proto ? 0 : S.W * 0.4, hy, zs, wz: Math.min(zd - 0.3, zs + 0.56), wy: Math.min(yb - 0.02, hy - 0.26) };
}
/** Daylight fades towards the floor of a closed car. */
function shade(m: Mesh, hy: number, open: boolean) { if (!open) for (let i = 0; i < m.count; i++) { const f = lerp(0.2, 1, smoothstep(hy - 0.62, hy - 0.12, m.p[i * 3 + 1])); for (let c = 0; c < 3; c++) m.col[i * 4 + c] *= Math.sqrt(f); m.col[i * 4 + 3] *= f; } }
/** The body of the driver from the file, his hands moved to where this car has its wheel. */
function modelled(m: Mesh, f: DriverFile, fine: boolean, at: Seat, suit: number, ao: number) {
  const s = fine ? f.body : f.bodyFar, e = f.meta.eye, w = f.meta.wheel, dy = at.wy - at.hy - (w[1] - e[1] + 0.02), dz = at.wz - at.zs - (w[2] - e[2] + 0.08), b = m.count, C = new THREE.Color(), tint = f.meta.tintBody.map((t) => new THREE.Color(...(t as V3))); tint[1].set(suit); if (!at.race) tint[2].setRGB(0.05, 0.045, 0.042);
  for (let i = 0; i < s.kind.length; i++) { const k = s.kind[i], z = s.pos[i * 3 + 2], r = k === 1 || k === 2 ? reachOf(z, e[2] + 0.12, w[2]) : 0; m.use({ c: 0xffffff, r: k === 0 ? 0.6 : 0.86, m: 0, ao: ao * (s.col![i * 4 + 3] / 255) ** 2 }); m.v([at.sx + s.pos[i * 3] - e[0], at.hy + s.pos[i * 3 + 1] - e[1] + 0.02 + dy * r, at.zs + z - e[2] + 0.08 + dz * r], [s.nor[i * 4] / 127, s.nor[i * 4 + 1] / 127, s.nor[i * 4 + 2] / 127]); C.copy(tint[k]); [C.r, C.g, C.b].forEach((v, q) => { m.col[(b + i) * 4 + q] = Math.min(255, s.col![i * 4 + q] * Math.sqrt(v)); }); }
  for (let i = 0; i < s.ix.length; i += 3) if (s.kind[s.ix[i]] !== 6) for (let q = 0; q < 3; q++) m.ix.push(b + s.ix[i + q]); // 6: the helmet, which is drawn above with sharper edges
}
/** A driver at the wheel: full-face helmet with a visor, collar, shoulders, arms bent at the elbow, gloves on the rim. */
export function figure(car: CarSpec, seat: Seat, fine: boolean) {
  const { sx, hy, zs, wz, wy, race, open } = seat, h = [...car.id].reduce((a, c) => (a * 33 + c.charCodeAt(0)) | 0, 5) >>> 0, ao = open ? 0.9 : 0.85, m = new Mesh(), n = fine ? 28 : 12, at = (x: number, y: number, z: number): V3 => [sx + x, hy + y, zs + z];
  const suit = (race ? [0x9c2228, 0x23457e, 0xb9b7ae, 0x1b1d21] : [0x24272c, 0x2c3743, 0x4b2529, 0x353d37])[h % 4], [shell, band] = [[0xd9d8d2, 0xa81c22], [0x9c1a20, 0xd9d8d2], [0xc9a12c, 0x17191c], [0x23457e, 0xd9d8d2], [0x1b1d21, 0xc9742c], [0xd9d8d2, 0x23457e]][(h >>> 3) % 6];
  // ---- Helmet: up 0 at the neck, 1 at the crown. The chin guard juts out, the back of the neck runs down lower than the chin
  const skull = (a: number, t: number, out = 0): V3 => { const e = lerp(-0.92, Math.PI / 2, t), c = Math.max(Math.cos(e), 0) ** 0.92, f = Math.cos(a), jaw = smoothstep(0.1, 1, f) * smoothstep(0.42, 0.16, t), r = 1 + out; return at(Math.sin(a) * c * 0.128 * r * (1 - 0.06 * jaw), Math.sin(e) * 0.139 * r + 0.004 - 0.012 * smoothstep(0.2, 0, t) * (1 - f) * 0.5, f * c * 0.152 * r + jaw * 0.02 - 0.012); };
  const part = (c: number, r: number, a0: number, a1: number, t0: number, t1: number, nu: number, nv: number, out = 0, me = 0, /** how its ends run out: 0 cut square, 2 oval, 4 round corners */ ends = 0, /** how far the end at a1 lies higher than that at a0 */ rise = 0) => { m.use({ c, r, m: me, ao }); m.grid(nu, nv, (i, j) => { const x = ends ? -Math.cos((i / (nu - 1)) * Math.PI) : (i / (nu - 1)) * 2 - 1, k = ends ? (1 - Math.abs(x) ** ends) ** (1 / ends) : 1; return skull(lerp(a0, a1, x / 2 + 0.5), (t0 + t1) / 2 + ((t1 - t0) / 2) * k * ((j / (nv - 1)) * 2 - 1) + rise * (x / 2 + 0.5), out); }, undefined, false, a1 - a0 > 6.2); };
  part(shell, 0.14, -Math.PI, Math.PI, 0, 1, n + 1, fine ? 15 : 8); if (fine) part(0x0b0c0e, 0.6, -1.44, 1.44, 0.285, 0.635, 25, 5, 0.012, 0, 4); part(0x06080b, 0.05, -1.36, 1.36, 0.315, 0.605, fine ? 25 : 9, fine ? 7 : 3, 0.024, 0.35, 4); // rubber seal and visor
  m.use({ c: 0x101113, r: 0.9, m: 0, ao: ao * 0.4 }); m.fan(Array.from({ length: n }, (_, i) => skull(-(i / n) * Math.PI * 2, 0.004)));
  if (fine) { for (const s of [1, -1]) { part(band, 0.16, s * 0.3 - 0.09, s * 0.3 + 0.09, 0.64, 0.97, 4, 7, 0.006); part(band, 0.16, s * 2.3 - 0.86, s * 2.3 + 0.86, 0.3 + (s < 0 ? 0.12 : 0), 0.43 + (s < 0 ? 0.12 : 0), 15, 4, 0.006, 0, 2, s * 0.12); part(0x17181b, 0.45, s * 1.3 - 0.12, s * 1.3 + 0.12, 0.395, 0.525, 11, 5, 0.034, 0, 2); } part(0x0d0e10, 0.7, -0.24, 0.24, 0.12, 0.19, 9, 3, 0.012, 0, 3); part(0x0d0e10, 0.7, -0.26, 0.26, 0.68, 0.715, 9, 3, 0.014, 0, 3); }
  const f = driverFile(); if (f) { modelled(m, f, fine, seat, suit, ao); shade(m, hy, open); return m.build(false); }
  // ---- Collar and body, ring by ring from the hips to the neck
  const lean = 0.28, rings = [[-0.68, 0.165, 0.115], [-0.5, 0.165, 0.12], [-0.36, 0.195, 0.128], [-0.27, 0.212, 0.115], [-0.215, 0.185, 0.095], [-0.185, 0.115, 0.08], [-0.165, 0.074, 0.074], [-0.09, 0.064, 0.066]], q = fine ? 16 : 8; m.use({ c: suit, r: 0.86, m: 0, ao });
  m.grid(q + 1, rings.length, (i, j) => { const a = (i / q) * Math.PI * 2, [y, w, d] = rings[j], e = 0.84, c = Math.cos(a), s = Math.sin(a); return at(Math.sign(s) * Math.abs(s) ** e * w, y, Math.sign(c) * Math.abs(c) ** e * d - 0.035 - (y + 0.2) * lean * 0.8); }, undefined, false, true);
  for (const s of [1, -1]) {
    // ---- Arm: shoulder, elbow, wrist; thicker at the top, with a fold inside the elbow
    const A = at(s * 0.185, -0.262, -0.02), C: V3 = [sx + s * 0.168, wy + 0.035, wz - 0.05], B: V3 = [sx + s * 0.265, lerp(A[1], C[1], 0.62) - 0.075, lerp(A[2], C[2], 0.5)], path = new THREE.CatmullRomCurve3([A, B, C].map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.45), nu = fine ? 13 : 6, k = fine ? 10 : 6, F = path.computeFrenetFrames(nu - 1), P = new THREE.Vector3();
    m.use({ c: suit, r: 0.86, m: 0, ao }); m.grid(nu, k + 1, (i, j) => { const t = i / (nu - 1), a = (j / k) * Math.PI * 2, r = lerp(0.062, 0.036, t ** 0.8) * (fine ? 1 + 0.05 * Math.sin(t * 34) : 1); path.getPointAt(t, P).addScaledVector(F.normals[i], Math.cos(a) * r).addScaledVector(F.binormals[i], Math.sin(a) * r); return [P.x, P.y, P.z]; });
    m.use({ c: race ? band : 0x1b1c1f, r: 0.8, m: 0, ao }); m.geo(new THREE.SphereGeometry(1, fine ? 10 : 6, fine ? 7 : 4).scale(0.037, 0.046, 0.05).rotateX(-0.35).translate(C[0], C[1] - 0.004, C[2] + 0.034)); if (fine) m.geo(new THREE.CapsuleGeometry(0.012, 0.03, 2, 6).rotateX(-0.6).translate(C[0] - s * 0.028, C[1] + 0.02, C[2] + 0.04));
    // ---- Belts over the shoulders
    if (race && fine) { m.use({ c: 0xa3181c, r: 0.7, m: 0, ao }); m.grid(6, 2, (i, j) => { const t = i / 5; return at(s * lerp(0.075, 0.03, t) + (j - 0.5) * s * 0.05, lerp(-0.178, -0.52, t), lerp(0.02, 0.135, clamp(t * 3, 0, 1)) - 0.035 + 0.06 * t); }, undefined, s < 0); }
  }
  shade(m, hy, open);
  return m.build(false);
}
const made = new WeakMap<Built, [THREE.BufferGeometry, THREE.BufferGeometry][]>();
/** Parts of the near and the far level, with someone at the wheel or with an empty seat. Kept as long as the body they belong to. */
export function manned(car: CarSpec, b: Built, driver: boolean) {
  const all = made.get(b) ?? made.set(b, []).get(b)!, k = driver ? 1 : 0; if (all[k]) return all[k]; const bare = b.levels.map((l) => l.parts);
  return (all[k] = (driver ? bare.map((g, i) => join(g, [{ g: figure(car, { ...place(b), race: b.surface.race, open: b.surface.open }, !i), at: [0, 0, 0], back: false }])) : bare) as [THREE.BufferGeometry, THREE.BufferGeometry]);
}
