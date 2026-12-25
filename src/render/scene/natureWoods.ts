import * as THREE from 'three';
import { fbm, lerp, loopDelta, noise2, Rng, smoothstep } from '../../core/math';
import type { Scenery } from '../../track/track';
import { lighting } from '../sky';
import { onRock } from './ground';
import { Flora, type Kind, type Outlook, type Plant } from './natureFlora';
import type { Species } from './natureGrow';
import { closeStudio } from './natureTwig';
import type { Stage } from './stage';

/** Which plants a landscape has, and where. Weights are relative; `tone` multiplies the leaf colour (dry, blue-green, ...). */
interface Mix { sp: Species; w: number; /** size */ s?: number; tone?: [number, number, number] }
interface Land { /** share of open land under trees */ wood: number; /** m between trees in a wood */ gap: number; /** single trees per hectare */ lone: number; woods: Mix[]; open: Mix[]; /** bushes per 100 m of barrier, and ferns or tall grass */ bush: number; low?: Mix; lows?: number; bushTone?: [number, number, number]; /** field hedges */ hedges?: number; /** scrub per hectare on open ground */ scrub?: number; row?: Mix }
const LAND: Record<Scenery, Land> = {
  park: { wood: 0.4, gap: 7.6, lone: 3.2, woods: [{ sp: 'oak', w: 5 }, { sp: 'lime', w: 3 }, { sp: 'birch', w: 1.5 }], open: [{ sp: 'oak', w: 3 }, { sp: 'lime', w: 2 }, { sp: 'birch', w: 1 }], bush: 5, low: { sp: 'reed', w: 1, s: 0.8 }, lows: 14, hedges: 7 },
  speedway: { wood: 0.1, gap: 9, lone: 0.7, woods: [{ sp: 'oak', w: 2, s: 0.72, tone: [1.12, 1.0, 0.86] }, { sp: 'poplar', w: 1, s: 0.85, tone: [1.1, 1.02, 0.8] }], open: [{ sp: 'oak', w: 1, s: 0.66, tone: [1.14, 1.0, 0.88] }], bush: 5, bushTone: [1.42, 1.24, 1.5], scrub: 60 },
  technical: { wood: 0.5, gap: 6.9, lone: 3, woods: [{ sp: 'spruce', w: 5 }, { sp: 'lime', w: 2 }, { sp: 'oak', w: 1.5 }, { sp: 'birch', w: 1.5 }], open: [{ sp: 'lime', w: 2 }, { sp: 'birch', w: 2 }, { sp: 'oak', w: 1 }], bush: 5, low: { sp: 'reed', w: 1, s: 0.8 }, lows: 10, hedges: 4 },
  alpine: { wood: 0.6, gap: 6.3, lone: 10, woods: [{ sp: 'spruce', w: 9 }, { sp: 'pine', w: 1.3, s: 0.8 }], open: [{ sp: 'spruce', w: 4, s: 0.8 }, { sp: 'pine', w: 1, s: 0.75 }, { sp: 'birch', w: 0.6, s: 0.7 }], bush: 8, low: { sp: 'reed', w: 1, s: 0.6 }, lows: 16, scrub: 34 },
  coast: { wood: 0.3, gap: 8.2, lone: 6, woods: [{ sp: 'stonePine', w: 5 }, { sp: 'cypress', w: 1.4 }], open: [{ sp: 'stonePine', w: 2.4 }, { sp: 'cypress', w: 2 }, { sp: 'palm', w: 2.4 }], bush: 12, bushTone: [1.12, 1.1, 1.05], low: { sp: 'reed', w: 1, s: 0.75 }, lows: 20, scrub: 70, row: { sp: 'palm', w: 1 } },
  city: { wood: 0, gap: 9, lone: 0, woods: [], open: [], bush: 0, row: { sp: 'plane', w: 1 } },
  forest: { wood: 0.8, gap: 5.6, lone: 5, woods: [{ sp: 'spruce', w: 5 }, { sp: 'pine', w: 4 }, { sp: 'birch', w: 1.7 }], open: [{ sp: 'birch', w: 3 }, { sp: 'spruce', w: 2, s: 0.65 }, { sp: 'pine', w: 2 }], bush: 6, bushTone: [0.95, 1.05, 0.9], low: { sp: 'fern', w: 1 }, lows: 60 },
  endurance: { wood: 0.42, gap: 7.4, lone: 1.4, woods: [{ sp: 'oak', w: 4 }, { sp: 'pine', w: 3 }, { sp: 'lime', w: 1.5 }, { sp: 'birch', w: 1 }], open: [{ sp: 'lime', w: 2 }, { sp: 'oak', w: 2 }, { sp: 'poplar', w: 1 }], bush: 5, low: { sp: 'reed', w: 1, s: 0.8 }, lows: 10, hedges: 5, row: { sp: 'poplar', w: 1 } },
};
const SIZE: Record<Species, number> = { oak: 7.2, lime: 5.3, plane: 2.7, birch: 3.5, poplar: 2, pine: 3.8, stonePine: 5.8, shrub: 1.75, spruce: 3.5, palm: 3.6, cypress: 1.15, fern: 0.9, reed: 0.5, log: 2.4 };
const HIGH: Record<Species, number> = { oak: 17, lime: 19.5, plane: 9.4, birch: 17.5, poplar: 23, pine: 21, stonePine: 13.5, shrub: 2.7, spruce: 22, palm: 12, cypress: 14.5, fern: 0.9, reed: 0.9, log: 0.9 };
/** Broad ranges of green: every tree gets its own place in them. Colour, then how far its trees differ in brightness, in warmth and in height. */
const HUE: Partial<Record<Species, [number, number, number, number, number, number]>> = { oak: [0.98, 0.95, 0.95, 0.32, 1.5, 0.24], lime: [1.12, 1.1, 0.85, 0.28, 1.2, 0.2], birch: [1.02, 1.03, 1.02, 0.26, 1.2, 0.26], spruce: [0.96, 1, 1.06, 0.26, 1, 0.2], pine: [1.03, 1, 1, 0.24, 1.2, 0.2] };

export interface Site { /** Is something built within r metres? */ busy(x: number, z: number, r: number): boolean; /** Height of the ground as drawn, verges beside the track included. */ y(x: number, z: number): number }
/** Reads what the other builders have put up already: walls and roofs on a 3 m grid, so nothing grows through them, and the banks along the track. Half a million triangles pass through here, so it works on plain arrays. */
export function survey(S: Stage): Site {
  const C = 3, G = S.grid, I0 = Math.floor(G.x0 / C) - 4, J0 = Math.floor(G.z0 / C) - 4, W = Math.ceil((G.n * G.cell) / C) + 9, I9 = I0 + W - 1, J9 = J0 + W - 1, set = new Uint8Array(W * W), bank = new Map<number, number>(), key = (i: number, j: number) => (i + 8192) * 16384 + j + 8192, at = (i: number, j: number) => (j - J0) * W + i - I0, v = new THREE.Vector3(), m = new THREE.Matrix4(), same = new THREE.Matrix4();
  /** x, y, z and metres above the land for every point of a mesh; null when nothing stands out of the ground. */
  const points = (p: THREE.BufferAttribute, w: THREE.Matrix4) => { const n = p.count, o = new Float32Array(n * 4), a = p.array, plain = p.itemSize === 3 && !p.normalized && !(p as unknown as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && w.equals(same); let top = -1e9; for (let i = 0, k = 0, q = 0; i < n; i++, k += 4, q += 3) { let x, y, z; if (plain) { x = a[q]; y = a[q + 1]; z = a[q + 2]; } else { v.fromBufferAttribute(p, i).applyMatrix4(w); x = v.x; y = v.y; z = v.z; } const up = y - S.groundY(x, z); o[k] = x; o[k + 1] = y; o[k + 2] = z; o[k + 3] = up; if (up > top) top = up; } return top < 0.149 ? null : o; };
  const mark = (P: Float32Array, a: number, b: number, c: number, solid: boolean) => {
    let up = P[a + 3], x0 = P[a], z0 = P[a + 2], x1 = x0, z1 = z0; if (P[b + 3] > up) up = P[b + 3]; if (P[c + 3] > up) up = P[c + 3]; if (up < 0.15) return;
    const ax = x0, az = z0, bx = P[b], bz = P[b + 2], cx = P[c], cz = P[c + 2]; if (bx < x0) x0 = bx; else if (bx > x1) x1 = bx; if (cx < x0) x0 = cx; else if (cx > x1) x1 = cx; if (bz < z0) z0 = bz; else if (bz > z1) z1 = bz; if (cz < z0) z0 = cz; else if (cz > z1) z1 = cz; if (x1 - x0 > 90 || z1 - z0 > 90 || x1 < I0 * C || z1 < J0 * C || x0 > I9 * C || z0 > J9 * C) return; // nothing grows out there
    if (!solid && up < 4) { // gently sloping and low: ground
      const ay = P[a + 1], by = P[b + 1], cy = P[c + 1], den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz), nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), dd = den * den;
      if (dd > 0.49 * (nx * nx + nz * nz + dd)) { const i0 = Math.ceil(x0), j0 = Math.ceil(z0); if (dd > 0.09 && i0 <= x1 && j0 <= z1 && S.clearance((x0 + x1) / 2, (z0 + z1) / 2) > -0.5) for (let i = i0; i <= x1; i++) for (let j = j0; j <= z1; j++) { const e = ((bz - cz) * (i - cx) + (cx - bx) * (j - cz)) / den, f = ((cz - az) * (i - cx) + (ax - cx) * (j - cz)) / den; if (e < 0 || f < 0 || e + f > 1) continue; const y = e * ay + f * by + (1 - e - f) * cy, k = key(i, j); if (y > (bank.get(k) ?? -1e9)) bank.set(k, y); } return; }
    }
    if (up < 1.3) return; const i0 = Math.max(Math.floor(x0 / C), I0), i1 = Math.min(Math.floor(x1 / C), I9), j0 = Math.max(Math.floor(z0 / C), J0), j1 = Math.min(Math.floor(z1 / C), J9); let open = false; for (let i = i0; i <= i1 && !open; i++) for (let j = j0; j <= j1; j++) if (!set[at(i, j)]) { open = true; break; }
    if (open && S.clearance((x0 + x1) / 2, (z0 + z1) / 2) > 1.2) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) set[at(i, j)] = 1; // the clearance is slow, so asked last
  };
  S.group.updateMatrixWorld(true); const known = new Map<unknown, Float32Array | null>(); // the land's pieces share one long list of points
  S.group.traverse((o) => { if (!(o instanceof THREE.Mesh) || !o.visible) return; const g = o.geometry as THREE.BufferGeometry, p = g.attributes.position as THREE.BufferAttribute, ix = g.index?.array; if (!p) return;
    if (o instanceof THREE.InstancedMesh) { g.computeBoundingSphere(); const s = g.boundingSphere!; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); const r = s.radius * m.getMaxScaleOnAxis(); if (r < 0.6) continue; const e = Math.min(r, 6), { x, y, z } = v.copy(s.center).applyMatrix4(m), d = e * 0.6, P = points(new THREE.Float32BufferAttribute([x - d, y + e, z - d, x + d, y + e, z + d, x, y, z], 3), same); if (P) mark(P, 0, 4, 8, true); } return; }
    if ((g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry) return; let P = known.get(p); if (P === undefined) { P = points(p, o.matrixWorld); if (o.matrixWorld.equals(same)) known.set(p, P); } if (!P) return;
    const n = ix ? ix.length : p.count; for (let i = 0; i + 2 < n; i += 3) if (ix) mark(P, ix[i] * 4, ix[i + 1] * 4, ix[i + 2] * 4, false); else mark(P, i * 4, i * 4 + 4, i * 4 + 8, false); });
  return { busy: (x, z, r) => { const i1 = Math.min(Math.floor((x + r) / C), I9), j0 = Math.max(Math.floor((z - r) / C), J0), j1 = Math.min(Math.floor((z + r) / C), J9); for (let i = Math.max(Math.floor((x - r) / C), I0); i <= i1; i++) for (let j = j0; j <= j1; j++) if (set[at(i, j)]) return true; return false; }, y: (x, z) => Math.max(S.groundY(x, z), bank.get(key(Math.round(x), Math.round(z))) ?? -1e9) };
}

export function plantWoods(S: Stage) {
  const t = S.t, L = LAND[t.def.scenery], lv = S.q.level, base = Math.floor(new Rng(t.def.id + ':woods').next() * 2 ** 32), plants: Plant[] = [], kinds: Kind[] = [], find = new Map<string, number>(), site = (S.group.userData.site = survey(S)) as Site, busy = site.busy, G = S.grid, sea = S.theme.sea, span = G.n * G.cell;
  // Dice for one spot: what grows there does not depend on what was left out elsewhere. So a lower quality plants the same trees, only fewer of them
  const dice = (a: number, b: number, part: number) => new Rng(base + Math.imul(a, 73856093) + Math.imul(b, 19349663) + part * 83492791); let r = dice(0, 0, 0);
  const twin = new Set([...L.woods].sort((a, b) => b.w - a.w).slice(0, 2).map((m) => m.sp)); // the two commonest trees come in two shapes, turned and stretched at random; each shape costs draw calls
  const MID = [20, 27, 31][lv], NEAR = [0, 0, 17][lv];
  const kindOf = (sp: Species, v: number) => { const k = `${sp}${v}`; let i = find.get(k); if (i === undefined) { const lowly = sp === 'fern' || sp === 'reed' || sp === 'log'; i = kinds.length; find.set(k, i); kinds.push({ species: sp, variant: v, near: lowly ? NEAR * 0.75 : NEAR, mid: lowly ? [30, 60, 90][lv] : MID, far: !lowly, shadow: !lowly, thru: ['spruce', 'cypress', 'pine', 'stonePine'].includes(sp) ? 0.45 : sp === 'palm' ? 0.4 : 1 }); } return i; };
  const add = (m: Mix, x: number, z: number, o: { s?: number; shade?: number; tone?: [number, number, number]; yaw?: number; sink?: number; sy?: number; young?: boolean; /** height of its foot, where that is not the ground */ y?: number } = {}) => {
    const h = HUE[m.sp] ?? [1, 1, 1, 0.19, 1, 0.14], T = m.tone ?? [1, 1, 1], T2 = o.tone ?? [1, 1, 1], warm = r.range(-1, 1) * h[4], lum = 1 + r.range(-1, 1.06) * h[3], s = (m.s ?? 1) * (o.s ?? r.range(0.78, 1.18));
    // On a slope the foot goes deeper, or its lower side would hang in the air
    const lean = Math.min(1, Math.hypot(S.groundY(x + 1, z) - S.groundY(x - 1, z), S.groundY(x, z + 1) - S.groundY(x, z - 1)) / 2), y = o.y ?? site.y(x, z) - lean * 0.35;
    const v = (twin.has(m.sp) || m.sp === 'shrub') && r.next() < 0.5 ? 1 : 0, sapling = m.sp === 'pine' && (o.young || r.next() < 0.16); /* a young pine has quite another shape, 9.5 m high at full size */
    plants.push({ kind: kindOf(m.sp, sapling ? 2 : v), x, y: y - (o.sink ?? 0.12 + SIZE[m.sp] * 0.02), z, yaw: o.yaw ?? r.range(0, Math.PI * 2), s: s * (sapling && o.young ? 2 : 1), sy: o.sy ?? (m.sp === 'shrub' ? r.range(0.55, 1.2) : 1.02 + r.range(-1, 1) * h[5]), r: h[0] * T[0] * T2[0] * lum * (1 + warm * 0.13), g: h[1] * T[1] * T2[1] * lum * (1 + warm * 0.02), b: h[2] * T[2] * T2[2] * lum * (1 - warm * 0.16), shade: o.shade ?? 0 });
  };
  const pick = (m: Mix[]) => { let w = r.next() * m.reduce((s, q) => s + q.w, 0); for (const q of m) if ((w -= q.w) <= 0) return q; return m[0]; };
  /** Free ground for something `rad` m wide? Keeps crowns behind the barrier, off the pits, the start area and the shore. */
  const ok = (x: number, z: number, rad: number, extra = 0) => { const c = S.clearance(x, z); if (c < rad * 0.86 + 1.4 + extra) return false; if (sea !== undefined && S.groundY(x, z) < sea + 2.2) return false; return !busy(x, z, Math.min(rad * 0.7, 3.5)); };
  const paddock: number[] = []; for (let k = 0; k < t.n; k += 6) if (t.inPitRange(k) || Math.abs(loopDelta(k, 0, t.n)) * t.ds < 50) paddock.push(k);
  const nearPit = (x: number, z: number) => { for (const k of paddock) { const a = t.x[k] - x, b = t.z[k] - z; if (a * a + b * b > 2120) continue; const d = Math.hypot(a, b), sd = (x - t.x[k]) * t.lx[k] + (z - t.z[k]) * t.lz[k]; if ((d < 46 && t.inPitRange(k) && Math.sign(sd) === t.pit.side) || (d < 42 && Math.abs(loopDelta(k, 0, t.n)) * t.ds < 50)) return true; } return false; };
  // Woods: where a slow noise is high. Trees stand on a shaken grid, denser where the track can see them.
  const mask = (x: number, z: number) => fbm(x / 210 + 5, z / 210 + 11, 3, 31) + (fbm(x / 38, z / 38, 2, 77) - 0.5) * 0.12; let cut = 1;
  if (L.wood) { const v: number[] = []; for (let i = 0; i < 900; i++) v.push(mask(G.x0 + r.next() * span, G.z0 + r.next() * span)); v.sort((a, b) => b - a); cut = v[Math.floor(v.length * L.wood)]; }
  const gap = L.gap, n = L.woods.length ? Math.floor(span / gap) : 0;
  for (let j = 1; j < n; j++) for (let i = 1; i < n; i++) {
    r = dice(i, j, 1); const x = G.x0 + (i + 0.5 + r.range(-0.42, 0.42)) * gap, z = G.z0 + (j + 0.5 + r.range(-0.42, 0.42)) * gap, near = G.near[Math.min(G.n, Math.round((z - G.z0) / G.cell)) * (G.n + 1) + Math.min(G.n, Math.round((x - G.x0) / G.cell))]; if (near < -4 || r.next() > [lerp(0.9, 0.36, smoothstep(12, 60, near)), lerp(1, 0.75, smoothstep(12, 60, near)), 1][lv]) continue; // thinned out where it is noticed least
    const slope = Math.hypot(S.groundY(x + 4, z) - S.groundY(x - 4, z), S.groundY(x, z + 4) - S.groundY(x, z - 4)) / 8; if (slope > 1.15 || r.next() < smoothstep(0.65, 1.15, slope) * 0.9) continue; // rock faces stay bare
    const w = mask(x, z) - cut + 0.035 * smoothstep(130, 25, near), deep = smoothstep(0, 0.055, w); if (w < 0) { if (r.next() < (L.lone * gap * gap) / 10000) { const m = pick(L.open), s = r.range(0.8, 1.2); if (ok(x, z, SIZE[m.sp] * s * (m.s ?? 1)) && !nearPit(x, z)) add(m, x, z, { s }); } else if (L.scrub && near < 160) {
      // Scrub grows in thickets: one large bush, its neighbours touching it, bare ground between the groups
      const lush = smoothstep(0.42, 0.72, noise2(x / 27, z / 27, 12)); if (r.next() < (L.scrub * gap * gap * lush) / 5200) for (let q = 0, c = Math.ceil(r.int(1, 2 + Math.round(lush * 4)) * [0.4, 0.75, 1][lv]), a = r.range(0, 6.28), s = r.range(0.55, 1.15); q < c; q++, a += r.range(1.2, 2.6)) { const d = q ? s * r.range(1.3, 2.6) : 0, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d; if (ok(bx, bz, 1)) add({ sp: 'shrub', w: 1 }, bx, bz, { s: q ? s * r.range(0.4, 0.85) : s, sy: r.range(0.5, 0.95), tone: L.bushTone }); }
    } continue; }
    if (near > 75 && r.next() > lerp(0.6, 0.27, smoothstep(75, 260, near))) continue; // far off, fewer and larger trees read the same
    const patch = noise2(x / 55, z / 55, 5), m = r.next() < 0.6 ? L.woods[Math.floor(patch * 0.999 * L.woods.length)] : pick(L.woods), edge = w < 0.02, s = r.range(0.78, 1.15) * (1 + 0.22 * smoothstep(75, 260, near)) * (edge ? 0.85 : 1); if (!ok(x, z, SIZE[m.sp] * s * (m.s ?? 1) * 0.8) || nearPit(x, z)) continue;
    add(m, x, z, { s, shade: 0.25 + 0.6 * deep });
    // Undergrowth closes the edge of the wood: bushes, low thickets, young trees; dead wood lies further in
    const beside = (d: number, rad: number, f: (x: number, z: number) => void) => { const a = r.range(0, 6.28), bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d; if (ok(bx, bz, rad)) f(bx, bz); }, bush: Mix = { sp: 'shrub', w: 1 };
    if (w < 0.045) { if (r.next() < 0.8) beside(2.8, 1.5, (a, b) => add(bush, a, b, { s: r.range(0.7, 1.35), tone: L.bushTone, shade: 0.3 })); if (near < 120 && r.next() < 0.7) beside(3.4, 1.5, (a, b) => add(bush, a, b, { s: r.range(0.9, 1.4), sy: r.range(0.4, 0.65), tone: L.bushTone, shade: 0.3 })); }
    if (near < 70 && r.next() < 0.4) { const y = pick(L.woods); beside(gap * 0.45, 1.2, (a, b) => add(y, a, b, { s: r.range(0.14, 0.4), shade: 0.2 + 0.4 * deep, young: true })); } if (near < 45 && lv && r.next() < 0.07) beside(3, 2, (a, b) => add({ sp: 'log', w: 1 }, a, b, { s: r.range(0.8, 1.3), sy: 1, sink: 0.02, shade: 0.3 }));
  }
  // Along the barriers: bushes in loose groups, ferns or tall grass between them
  const along = (part: number, step: number, share: number, f: (i: number, sg: 1 | -1, bar: number) => void) => { const walk = dice(0, 0, part); for (let s = 0, k = 0; s < t.length; k++, s += step * walk.range(0.6, 1.4)) { const i = Math.floor(s / t.ds) % t.n; for (const sg of [1, -1] as const) { r = dice(k, sg, part); if (r.next() < share) f(i, sg, sg > 0 ? t.barL[i] : t.barR[i]); } } };
  if (L.bush) along(2, 100 / L.bush, [0.4, 0.8, 1][lv], (i, sg, bar) => { if (noise2(t.x[i] / 45 + sg * 9, t.z[i] / 45, 8) < 0.42) return; const p = S.place(i, sg * (bar + 2.4 + r.next() ** 2 * 9)), s = r.range(0.45, 1.05); if (S.clearance(p.x, p.z) > s * 1.9 + 0.5 && ok(p.x, p.z, s * 1.2) && !nearPit(p.x, p.z)) add({ sp: 'shrub', w: 1 }, p.x, p.z, { s, tone: L.bushTone }); });
  if (L.low && L.lows && lv) along(3, 100 / L.lows, lv === 1 ? 0.55 : 1, (i, sg, bar) => { const p = S.place(i, sg * (bar + 0.9 + r.next() ** 2 * 13)); if (S.clearance(p.x, p.z) < 0.7 || busy(p.x, p.z, 0.5) || noise2(p.x / 14, p.z / 14, 3) < 0.4) return; add(L.low!, p.x, p.z, { sink: 0.12, s: r.range(0.75, 1.3) * (L.low!.s ?? 1) }); });
  // Rock walls: whatever finds a foothold grows on the ledges, small and wind-bitten, and hangs over them
  if (S.theme.cliff && lv) for (let k = 0, c = 0; k < 9000 && c < [0, 160, 300][lv]; k++) { r = dice(k, 0, 7); const i = r.int(0, t.n - 1), sg = r.next() < 0.5 ? 1 : -1, d = (sg > 0 ? t.barL[i] : t.barR[i]) + 9 + 62 * r.next() ** 1.4, p = onRock(S, t.x[i] + t.lx[i] * sg * d, t.z[i] + t.lz[i] * sg * d); if (!p || p.ledge < 0.7 || S.clearance(p.x, p.z) < 5) continue; const tree = p.ledge > 1.4 && r.next() < 0.12; c++;
    add(tree ? { sp: 'pine', w: 1 } : { sp: 'shrub', w: 1 }, p.x, p.z, { y: p.y - 0.15, s: tree ? r.range(0.16, 0.3) : r.range(0.2, 0.62), sy: tree ? undefined : r.range(0.6, 1), young: tree, tone: L.bushTone }); }
  // Field hedges: unbroken rows of bushes with a tree here and there
  if (L.hedges) for (let k = 0; k < L.hedges * 3; k++) { const walk = dice(k, 0, 4); let x = G.x0 + walk.next() * span, z = G.z0 + walk.next() * span, a = walk.range(0, 6.28); const len = walk.range(110, 320); for (let d = 0, e = 0; d < len; d += 1.4) { x += Math.cos(a) * 1.4; z += Math.sin(a) * 1.4; a += walk.range(-0.015, 0.015); r = dice(k, ++e, 5); if (x < G.x0 + 10 || z < G.z0 + 10 || x > G.x0 + span - 10 || z > G.z0 + span - 10) break; if (S.clearance(x, z) < 14 || !ok(x, z, 1.5)) continue; if (r.next() < 0.035 && L.open.length) { const m = pick(L.open); if (ok(x, z, SIZE[m.sp])) add(m, x, z); } add({ sp: 'shrub', w: 1 }, x, z, { s: r.range(0.75, 1.1), tone: L.bushTone }); } }
  // Planted rows: street trees, palms on the front, poplars beside a straight
  const pits: [number, number, number][] = [];
  if (L.row) { const city = L.row.sp === 'plane', step = city ? 15 : L.row.sp === 'palm' ? 17 : 8; for (const sg of [1, -1] as const) for (let s = 6; s < t.length - 6; s += step) { const i = Math.floor(s / t.ds) % t.n, bar = sg > 0 ? t.barL[i] : t.barR[i], on = noise2(s / (city ? 160 : 230), sg * 7 + 20, 3) > (city ? 0.36 : 0.45), d = city ? 2.2 : L.row.sp === 'palm' ? 4.4 : 11, p = S.place(i, sg * (bar + d)); if (!on || Math.abs(t.kappa[i]) > (city ? 0.03 : 0.012) || S.clearance(p.x, p.z) < d - 0.7 || nearPit(p.x, p.z) || busy(p.x, p.z, city ? 1.2 : 2.5) || (sea !== undefined && S.groundY(p.x, p.z) < sea + 2.2)) continue; r = dice(i, sg, 6); add(L.row, p.x, p.z, { s: city ? r.range(0.76, 0.92) : r.range(0.86, 1.1), sink: 0.05 }); if (city) pits.push([p.x, site.y(p.x, p.z), p.z]); } }
  if (!plants.length) return; 
  // On slopes that face away from the sun the ground is dark, so the trees must be too
  const { sun } = lighting(S.time, S.weather); for (const p of plants) if ((S.groundY(p.x + 5, p.z) - S.groundY(p.x - 5, p.z)) * sun.x + (S.groundY(p.x, p.z + 5) - S.groundY(p.x, p.z - 5)) * sun.z > sun.y * 9.5) p.shade = 1;
  const out = outlook(S, kinds, plants), ask = new Map<number, number[]>();
  /** Places to look from, nearest first, for all trees of a 60 m square: every one close by and a third of those further off. */
  const from = (p: Plant) => { const i = Math.floor(p.x / 60), j = Math.floor(p.z / 60), k = i * 4096 + j, d = (e: number) => Math.hypot(out.eyes[e][0] - (i + 0.5) * 60, out.eyes[e][2] - (j + 0.5) * 60); let l = ask.get(k); if (!l) ask.set(k, (l = out.eyes.map((_, e) => [e, d(e)]).filter(([e, m]) => m < 200 || e % 3 === 0).sort((a, b) => a[1] - b[1]).map(([e]) => e))); return l; };
  // What sees one tree mostly sees the next as well, so it is asked first from then on
  const seen = (p: Plant) => { const l = from(p), i = l.findIndex((e) => out.sees(e, p)); if (i > 0) l.unshift(...l.splice(i, 1)); return i >= 0; };
  // Deep in a wood, where the highest tree of 16 m cannot be seen, its neighbours cannot either
  const cell = (p: Plant) => Math.floor(p.x / 16) * 65536 + Math.floor(p.z / 16), high = (p: Plant) => p.y + HIGH[kinds[p.kind].species] * p.s * p.sy, top = new Map<number, Plant>(), shown = new Map<Plant, boolean>(); for (const p of plants) if (p.shade >= 0.5) { const k = cell(p), q = top.get(k); if (!q || high(p) > high(q)) top.set(k, p); }
  const kept = plants.filter((p) => { if (p.shade < 0.5) return true; const q = top.get(cell(p))!; let s = shown.get(q); if (s === undefined) shown.set(q, (s = seen(q))); return s && (p === q || seen(p)); });
  const f = new Flora(S, kinds, kept, sun, out); S.group.add(f); closeStudio(); if (pits.length) guards(S, pits);
}

/** What can be seen from places along the track: a line of sight ends at a hill, or behind four rows of trees. In a forest that leaves few trees, and each of the others would cost a layer of leaves. */
function outlook(S: Stage, kinds: Kind[], plants: Plant[]): Outlook {
  const C = 8, G = S.grid, t = S.t, n = Math.ceil((G.n * G.cell) / C), roof = new Float32Array(n * n).fill(-1e9), land = new Float32Array(n * n), eyes: Outlook['eyes'] = [], at = (v: number, o: number) => Math.min(n - 1, Math.max(0, Math.floor((v - o) / C)));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) land[j * n + i] = S.groundY(G.x0 + (i + 0.5) * C, G.z0 + (j + 0.5) * C); for (const p of plants) { const k = at(p.z, G.z0) * n + at(p.x, G.x0); roof[k] = Math.max(roof[k], p.y + HIGH[kinds[p.kind].species] * p.s * p.sy * 0.82); }
  for (let i = 0; i < t.n; i += Math.max(1, Math.round(40 / t.ds))) eyes.push([t.x[i], t.heightAt(i, 0) + 9, t.z[i]]);
  const top = roof.map((h, k) => Math.max(h, land[k])); // one look settles most steps of a line of sight
  return { eyes, sees: (e, p) => {
    const [ex, ey, ez] = eyes[e], y = p.y + HIGH[kinds[p.kind].species] * p.s * p.sy * 0.75, m = Math.ceil(Math.sqrt((ex - p.x) ** 2 + (ez - p.z) ** 2) / C), dx = (ex - p.x) / m / C, dy = (ey - y) / m, dz = (ez - p.z) / m / C; let rows = 0, u = (p.x - G.x0) / C, v = (p.z - G.z0) / C, h = y;
    for (let q = 1; q < m; q++) { u += dx; v += dz; h += dy; const k = (v | 0) * n + (u | 0); if (top[k] > h && (land[k] > h + 1 || (roof[k] > h && ++rows > 3))) return false; } return true; } };
}

/** Street trees stand in an iron grate inside a slim cage. */
function guards(S: Stage, at: [number, number, number][]) {
  const pos: number[] = [], idx: number[] = [], box = (x: number, y: number, z: number, w: number, h: number, d: number) => { const k = pos.length / 3; for (const a of [-1, 1]) for (const b of [0, 1]) for (const c of [-1, 1]) pos.push(x + (a * w) / 2, y + b * h, z + (c * d) / 2); for (const q of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) idx.push(k + q[0], k + q[1], k + q[2], k + q[0], k + q[2], k + q[3]); };
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; box(Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3, 0.025, 1.5, 0.025); } for (const y of [0.25, 1.45]) for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * Math.PI * 2; box(Math.cos(a) * 0.29, y, Math.sin(a) * 0.29, 0.03 + 0.17 * Math.abs(Math.sin(a)), 0.04, 0.03 + 0.17 * Math.abs(Math.cos(a))); } for (let i = 0; i < 9; i++) { const o = -0.72 + i * 0.18; box(o, 0, 0, 0.09, 0.055, 1.5); } box(0, 0, 0.75, 1.55, 0.06, 0.06); box(0, 0, -0.75, 1.55, 0.06, 0.06);
  const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g0.setIndex(idx); const g = g0.toNonIndexed(); g.computeVertexNormals(); const m = new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.55, metalness: 0.7 }), im = new THREE.InstancedMesh(g, m, at.length), o = new THREE.Matrix4(); at.forEach(([x, y, z], i) => im.setMatrixAt(i, o.makeTranslation(x, y + 0.02, z))); im.computeBoundingSphere(); im.receiveShadow = true; S.group.add(im); S.disposables.push(g, m);
}
