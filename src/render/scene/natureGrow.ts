import * as THREE from 'three';
import { clamp, lerp, Rng, TAU } from '../../core/math';
import { BARKS, CELL, cellRect, type Bark, type Cell } from './natureTex';

/**
 * Grows the shapes: real branching trunks, and crowns built from cards that each carry a twig or a bough.
 * Every vertex has `leaf` = (light from the open sky 0..1, flutter phase (wood: how dark), how far it flutters in m, 1 leaf or 0 wood), `lie` = the direction across its card (w: -1 when
 * the picture is laid on back to front) and `high0`, `high1`, `low0`, `low1` = how much of the sun comes through its own crown to it, from each of SUNS.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
/**
 * Suns that the light in a crown is worked out for: eight round the tree, once as high as at noon and once as low as at dawn. A race has only one sun, so trees are planted turned in such a
 * way that it is one of these (natureFlora), and each leaf can know exactly whether it stands in the light, not just roughly.
 */
export const SUNS = [0.77, 0.17].flatMap((y) => Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU, c = Math.sqrt(1 - y * y); return V(Math.cos(a) * c, y, Math.sin(a) * c); }));
interface Lit { n: THREE.Vector3; ao: number; sun: number[] }
type Shade = (p: THREE.Vector3) => Lit;
const DAY = ['high0', 'high1', 'low0', 'low1'], OPEN = Array<number>(16).fill(1);
export class Geo {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; leaf: number[] = []; lie: number[] = []; sun: number[][] = [[], [], [], []]; idx: number[] = [];
  get n() { return this.pos.length / 3; }
  v(p: THREE.Vector3, l: Lit, u: number, v: number, ph: number, fl: number, lf: number, side?: THREE.Vector3, turned = 1) { this.pos.push(p.x, p.y, p.z); this.nor.push(l.n.x, l.n.y, l.n.z, 0); this.uv.push(u, v); this.leaf.push(l.ao, ph, fl, lf); if (side) this.lie.push(side.x, side.y, side.z, turned); else this.lie.push(0, 0, 0, 1); for (let i = 0; i < 16; i++) this.sun[i >> 2].push(l.sun[i]); }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), F = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n), B = (a: number[], s: boolean) => new THREE.BufferAttribute(s ? Int8Array.from(a, (x) => Math.round(clamp(x, -1, 1) * 127)) : Uint8Array.from(a, (x) => Math.round(clamp(x, 0, 1) * 255)), 4, true);
    g.setAttribute('position', F(this.pos, 3)); g.setAttribute('normal', B(this.nor, true)); g.setAttribute('uv', F(this.uv, 2)); g.setAttribute('leaf', B(this.leaf, false)); g.setAttribute('lie', B(this.lie, true)); this.sun.forEach((q, i) => g.setAttribute(DAY[i], B(q, false)));
    // Outermost triangles first: they then hide much of what is drawn after them
    let ox = 0, oy = 0, oz = 0; for (let i = 0; i < this.pos.length; i += 3) { ox += this.pos[i]; oy += this.pos[i + 1]; oz += this.pos[i + 2]; } const c = this.n || 1, tri = Array.from({ length: this.idx.length / 3 }, (_, i) => { const v = [0, 1, 2].map((q) => this.idx[i * 3 + q] * 3), at = (o: number) => v.reduce((s, q) => s + this.pos[q + o], 0) / 3; return { v: this.idx.slice(i * 3, i * 3 + 3), d: Math.hypot(at(0) - ox / c, (at(1) - oy / c) * 0.6, at(2) - oz / c) }; });
    g.setIndex(tri.sort((a, b) => b.d - a.d).flatMap((q) => q.v)); return g;
  }
}
/** A ball of foliage, `flat` = its height as a share of its width. */
interface Ball { c: THREE.Vector3; rc: number; flat: number }
/** Follows light through the crown to a point, from the sixteen suns and from straight above: `thick` = foliage passed per metre. Gives the share of the sky that is seen and of each sun's light that arrives. */
function canopy(balls: Ball[], thick: number): (p: THREE.Vector3) => { ao: number; sun: number[] } {
  const n = balls.length, B = Float64Array.from(balls.flatMap(({ c, rc, flat }) => [c.x, c.y, c.z, 1 / flat, rc * rc])), near = Math.max(0.42, 0.42 * Math.max(...balls.map((b) => b.rc))), known = new Map<number, { ao: number; sun: number[] }>(), D = Float64Array.from([...SUNS, UP].flatMap((d) => [d.x, d.y, d.z])), t = new Float64Array(17);
  return (p) => { // points close together share one answer
    const kx = Math.round(p.x / near), ky = Math.round(p.y / near), kz = Math.round(p.z / near), key = (kx + 512) * 1048576 + (ky + 64) * 1024 + kz + 512, old = known.get(key); if (old) return old; const px = kx * near, py = ky * near, pz = kz * near; t.fill(0);
    for (let i = 0; i < n * 5; i += 5) {
      const f = B[i + 3], x = px - B[i], y = (py - B[i + 1]) * f, z = pz - B[i + 2], c = x * x + y * y + z * z - B[i + 4];
      for (let l = 0; l < 17; l++) { const vx = D[l * 3], vy = D[l * 3 + 1] * f, vz = D[l * 3 + 2], b = x * vx + y * vy + z * vz; if (c > 0 && b > 0) continue; const a = vx * vx + vy * vy + vz * vz, q2 = b * b - a * c; if (q2 <= 0) continue; const q = Math.sqrt(q2); if (q > b) t[l] += (q - b - Math.max(0, -q - b)) / a; }
    }
    let sky = Math.exp(-t[16] * thick * 0.8), sum = 1; for (let l = 0; l < 16; l++) { const w = l < 8 ? 0.4 : 0.15; sky += w * Math.exp(-t[l] * thick * 0.8); sum += w; }
    const out = { ao: 0.1 + (0.9 * sky) / sum, sun: Array.from({ length: 16 }, (_, l) => Math.exp(-t[l] * thick)) }; known.set(key, out); return out;
  };
}
/** A card from its stalk at `b` along `axis`, `side` = half its width. rows > 1 lets it bend by `sag` (m) and fold by `fold`. */
function card(G: Geo, c: number, b: THREE.Vector3, axis: THREE.Vector3, side: THREE.Vector3, shade: Shade, ph: number, flex: number, o: { rows?: number; sag?: number; fold?: number; part?: [number, number] } = {}) {
  const [u0, v0, s] = cellRect(c), rows = o.rows ?? 1, cols = o.fold ? 2 : 1, k0 = G.n, p = V(), [pa, pb] = o.part ?? [0, 1], lie = side.clone().normalize();
  for (let r = 0; r <= rows; r++) for (let q = 0; q <= cols; q++) { const t = r / rows, e = (q / cols) * 2 - 1; p.copy(b).addScaledVector(axis, t).addScaledVector(side, e); p.y -= (o.sag ?? 0) * t * t + (o.fold ? Math.abs(e) * o.fold * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.8)) : 0); G.v(p, shade(p), u0 + s * lerp(pa, pb, q / cols), v0 + s * t, ph, flex * (0.35 + 0.65 * t), 1, lie, pb < pa ? -1 : 1); }
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) { const a = k0 + r * (cols + 1) + q, d = a + cols + 1; G.idx.push(a, a + 1, d + 1, a, d + 1, d); }
}
/** Wood along a line of points. `cell` puts the bark picture from the leaf atlas on it instead of a repeating one. */
function tube(G: Geo, pts: THREE.Vector3[], rad: number[], sides: number, lit: ReturnType<typeof canopy>, o: { cell?: Bark; flare?: number; dark?: number; /** darkness of the foot, gone half way up */ foot?: number } = {}) {
  const k0 = G.n, d = V(), a = V(), b = V(), p = V(); let len = 0; const circ = Math.max(1, Math.round((rad[0] * TAU) / 0.9)), [cu, cv, cs] = cellRect(CELL.bark), col = o.cell ? BARKS.indexOf(o.cell) : 0, mid = (sides + 1) >> 1; // the picture is laid on there and back; it turns at an edge, or one face would show only streaks
  pts.forEach((q, i) => {
    if (i) len += q.distanceTo(pts[i - 1]); d.copy(pts[Math.min(i + 1, pts.length - 1)]).sub(pts[Math.max(i - 1, 0)]).normalize(); if (i) a.addScaledVector(d, -a.dot(d)).normalize(); else a.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(); /* each ring is turned like the one before, so nothing twists */ b.crossVectors(d, a); const l = lit(q);
    for (let s = 0; s <= sides; s++) { const t = (s / sides) * TAU, w = i === 0 && o.flare ? 1 + o.flare * (0.6 + 0.4 * Math.sin(t * 5)) : 1, n = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)); p.copy(q).addScaledVector(n, rad[i] * w); const f = s / sides, tri = s <= mid ? s / mid : (sides - s) / (sides - mid); G.v(p, { n, ...l }, o.cell ? cu + (cs * (col + 0.06 + 0.88 * tri)) / 4 : f * circ, o.cell ? cv + cs * (Math.abs(((len / 4) % 2) - 1) * 0.96 + 0.02) : len / 1.8, (o.dark ?? 0) * Math.min(1, i / 2 + 0.3) + (o.foot ?? 0) * Math.max(0, 1 - (2 * i) / pts.length), 0, 0); }
  });
  for (let i = 0; i + 1 < pts.length; i++) for (let s = 0; s < sides; s++) { const q = k0 + i * (sides + 1) + s, e = q + sides + 1; G.idx.push(q, q + 1, e, q + 1, e + 1, e); }
}

const cellsOfCrown = (c: Crown): Cell[] => [...new Set([...c.cells, ...(c.hang ? [c.hang] : [])])];
/** Pictures a species needs from the leaf atlas. */
export const cellsOf = (s: Species): Cell[] => ['bark', ...(s === 'spruce' ? (['spruceTop', 'spruceHang'] as const) : s === 'pine' ? (['pineA'] as const) : s === 'reed' || s === 'log' ? (['fern'] as const) : s in CROWNS ? cellsOfCrown(CROWNS[s as keyof typeof CROWNS]) : [s as Cell])];

interface Crown { h: number; r: number; /** bare trunk, share of the height */ bare: number; trunk: number; bark: Bark; cells: Cell[]; /** masses at the ends of the main limbs, their size in m, and how many clumps make up each */ lobes: number; size: number; per: number; /** size of a clump, m */ rc: number; flat?: number; /** twigs per clump and their length, m; the same for the boughs of the cheap version */ twig: [number, number]; bough: [number, number]; /** crown radius (share of r) at height t, 0 foot .. 1 top */ env: (t: number) => number; lean?: number; /** height of the trunk, share of the whole */ stem?: number; hang?: Cell; rise?: number; lift?: number; /** foliage passed per metre */ thick?: number; /** boughs darker than the stem, as on birches */ dark?: boolean; /** how much the trunk wanders */ wind?: number; /** one shallow dome of foliage on spread limbs, open below */ umbrella?: boolean }
const dome = (t: number) => Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t - 0.38) / (t > 0.38 ? 0.62 : 0.5), 2.3))), egg = (t: number) => Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t - 0.36) / (t > 0.36 ? 0.64 : 0.42), 2)));
const CROWNS = {
  oak: { h: 17, r: 7.4, bare: 0.13, trunk: 0.42, bark: 'oak', cells: ['oakA', 'oakB'], lobes: 34, size: 2.0, per: 4, rc: 1.3, twig: [12, 1.35], bough: [4, 2.5], env: dome, rise: 0.5 },
  lime: { h: 19.5, r: 5.4, bare: 0.15, trunk: 0.36, bark: 'oak', cells: ['limeB', 'limeB'], lobes: 32, size: 1.65, per: 4, rc: 1.15, twig: [9, 1.6], bough: [4, 2.4], env: egg, rise: 0.9 },
  plane: { h: 9.4, r: 2.6, bare: 0.36, trunk: 0.17, bark: 'oak', cells: ['limeA', 'limeA'], lobes: 9, size: 0.95, per: 4, rc: 0.65, twig: [11, 0.95], bough: [4, 1.3], env: egg, rise: 0.9 },
  birch: { h: 17.5, r: 3.6, bare: 0.18, trunk: 0.2, bark: 'birch', cells: ['birchA', 'birchB'], lobes: 24, size: 1.15, per: 3, rc: 0.9, twig: [14, 1.15], bough: [6, 1.9], env: (t) => 0.2 + 0.8 * egg(t), rise: 1.2, hang: 'birchB', thick: 0.45, dark: true },
  stonePine: { h: 13.5, r: 6, bare: 0.62, trunk: 0.29, bark: 'pine', cells: ['pineA', 'pineA'], lobes: 46, size: 1.05, per: 3, rc: 0.95, flat: 0.75, twig: [16, 1.05], bough: [8, 1.35], env: () => 1, lean: 0.8, stem: 0.66, rise: 1.15, lift: 0.9, umbrella: true, wind: 0.009 },
  shrub: { h: 2.8, r: 1.75, bare: 0.0, trunk: 0.05, bark: 'oak', cells: ['shrub', 'shrub'], lobes: 24, size: 0.5, per: 2, rc: 0.45, twig: [7, 1], bough: [5, 1.1], env: (t) => 1.05 - 0.7 * t * t, stem: 0.22, rise: 1.4, lift: 0.45, thick: 1.4 },
} satisfies Record<string, Crown>;
export type Species = keyof typeof CROWNS | 'pine' | 'spruce' | 'poplar' | 'palm' | 'cypress' | 'fern' | 'reed' | 'log';
export interface Grown { /** close up: cards and wood apart, so wood can use a repeating bark */ leafs: THREE.BufferGeometry; wood: THREE.BufferGeometry | null; /** cheap version, one material */ mid: THREE.BufferGeometry; bark: Bark; /** true height and radius */ h: number; r: number }

function crown(o: Crown, seed: string): Grown {
  const r = new Rng(seed), y0 = o.h * o.bare, H = o.h - y0, mid = V(0, y0 + H * 0.42, 0), flat = o.flat ?? 1, C: (Ball & { end: number; from: THREE.Vector3 })[] = [];
  // Trunk: a line that wanders a little; clumps then reach for the nearest wood below them, which forks by itself
  interface Node { p: THREE.Vector3; up: number; load: number } const nodes: Node[] = [], T = 9, lx = (o.lean ?? 0.25) * r.range(-1, 1), lz = (o.lean ?? 0.25) * r.range(-1, 1), top = o.stem ?? (o.lift ? 0.9 : 0.82), wind = o.wind ?? 0.018;
  for (let i = 0; i <= T; i++) { const t = i / T; nodes.push({ p: V(lx * t * t + r.range(-1, 1) * wind * o.h * t, t * o.h * top, lz * t * t + r.range(-1, 1) * wind * o.h * t), up: i - 1, load: 0 }); }
  // Masses on the outline of the crown with room between them, each made of a few clumps
  const L: { c: THREE.Vector3; r: number }[] = [];
  for (let i = 0; i < o.lobes * 8 && L.length < o.lobes; i++) {
    const t = clamp(((i * 0.414214) % 1) + r.range(-0.04, 0.04), 0, 1), a = i * 2.39996 + r.range(-0.5, 0.5), size = o.size * r.range(0.7, 1.25), q = Math.max(0, o.r * o.env(t) * r.range(0.88, 1.08) - size * 0.9) * (i % 6 === 0 ? 0.4 : 1), c = V(Math.cos(a) * q + lx * t, y0 + H * clamp(t, 0.05, 0.93), Math.sin(a) * q + lz * t);
    if (o.umbrella) { const e = Math.sqrt((L.length + 0.5) / o.lobes) * r.range(0.94, 1.04), d = e * (o.r - size * 0.9); c.set(Math.cos(a) * d + lx, y0 + H * (0.1 + 0.72 * Math.sqrt(Math.max(0, 1 - e * e * 0.96))) + r.range(-0.25, 0.25), Math.sin(a) * d + lz); }
    if (L.some((k) => k.c.distanceTo(c) < (k.r + size) * 0.5)) continue; L.push({ c, r: size });
  }
  for (const l of L) for (let i = 0; i < o.per; i++) { const y = r.range(-0.6, 0.9), a = i * 2.39996 + l.r * 9, s = Math.sqrt(1 - y * y) * l.r * (i ? 0.85 : 0), rc = o.rc * r.range(0.7, 1.2), c = V(l.c.x + Math.cos(a) * s, l.c.y + (i ? y * l.r * 0.75 * flat : 0), l.c.z + Math.sin(a) * s); if (c.y > rc * 0.3) C.push({ c, rc, flat, end: 0, from: V() }); }
  C.sort((a, b) => a.c.distanceToSquared(mid) - b.c.distanceToSquared(mid));
  const limbs: number[][] = [];
  for (const k of C) {
    let best = 1e9, at = 1; nodes.forEach((n, i) => { if (i < 1 || n.p.y < y0 * 0.8) return; const flat = Math.hypot(n.p.x - k.c.x, n.p.z - k.c.z), want = k.c.y - flat * (o.rise ?? 0.6), d = n.p.distanceTo(k.c) + Math.abs(n.p.y - want) * 0.9 + (i <= T ? 0 : 0.35); if (d < best) { best = d; at = i; } });
    const a = nodes[at].p.clone(), m = a.clone().lerp(k.c, 0.5), l = a.distanceTo(k.c); const u0 = nodes[at].up; if (u0 >= 0) m.lerp(V().copy(a).addScaledVector(V().copy(a).sub(nodes[u0].p).normalize(), l * 0.5), at > T ? 0.55 : 0.12); m.y -= l * 0.1 * r.range(0, 1.4); m.x += r.range(-1, 1) * l * 0.09; m.z += r.range(-1, 1) * l * 0.09; const chain = [at]; let up = at; k.from.copy(k.c).sub(m).normalize();
    for (const t of l > 1.2 ? [0.33, 0.68, 1] : [1]) { const p = a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(m, 2 * t * (1 - t)).addScaledVector(k.c, t * t); nodes.push({ p, up, load: 0 }); up = nodes.length - 1; chain.push(up); } k.end = up; limbs.push(chain);
  }
  for (const k of C) for (let i = k.end; i >= 0; i = nodes[i].up) nodes[i].load += k.rc; const all = nodes[0].load, rad = (i: number) => Math.max(o.trunk * 0.045, o.trunk * Math.pow(nodes[i].load / all, 0.52)), lit = canopy(C, o.thick ?? 0.6);
  const wood = (G: Geo, sides: [number, number], min: number, cell?: Bark) => {
    const tr = nodes.slice(0, T + 1); tube(G, tr.map((n) => n.p), tr.map((n, i) => (i < T || n.load ? rad(i) : o.trunk * 0.05) * (i === 0 ? 1.15 : 1)), sides[0], lit, { cell, flare: 0.35 });
    for (const l of limbs) if (rad(l[1]) >= min) {
      let P = l.map((i) => nodes[i].p), Q = l.map((i, q) => (q ? rad(i) * (q === l.length - 1 ? 0.3 : 1) : rad(l[1]) * 1.1)); if (!cell && P.length > 2) { const c = new THREE.CatmullRomCurve3(P), n = (P.length - 1) * 2; P = c.getPoints(n); Q = P.map((_, i) => lerp(Q[i >> 1], Q[(i + 1) >> 1], 0.5)); }
      tube(G, P, Q, cell || rad(l[1]) > 0.06 ? sides[1] : 3, lit, { cell, dark: o.dark ? 0.85 : 0 });
    }
  };
  // Leaves: twigs grow out of each clump to all sides, more or less level like real ones, so that their tips make the airy edge of the crown
  const foliage = (G: Geo, [per, size]: [number, number], cell: Cell, rg: Rng) => {
    const d = V(), axis = V(), side = V(), b = V(), out = V(), big = size > o.rc * 1.7 ? 0.45 : 0.15;
    for (const k of C) for (let i = 0; i < per; i++) {
      const y = 1 - (2 * (i + 0.5)) / per, a = i * 2.39996 + k.rc * 9, s = Math.sqrt(1 - y * y); d.set(Math.cos(a) * s, y * flat + (o.lift ?? 0.15), Math.sin(a) * s).normalize(); out.copy(k.c).sub(mid).setY((k.c.y - mid.y) * 0.6).normalize();
      axis.copy(d).addScaledVector(out, 0.35).addScaledVector(k.from, 0.3).add(side.set(rg.range(-0.25, 0.25), rg.range(-0.25, 0.25), rg.range(-0.25, 0.25))).normalize(); const L = size * (rg.next() < 0.15 ? rg.range(1.2, 1.5) : rg.range(0.7, 1.15)), hang = o.hang && (y < 0.2 || rg.next() < 0.35); b.copy(k.c).addScaledVector(d, k.rc * 0.3).addScaledVector(axis, -L * big);
      const px = b.x + axis.x * L * 0.6, py = b.y + axis.y * L * 0.6, pz = b.z + axis.z * L * 0.6; if (C.some((q) => q !== k && Math.hypot(px - q.c.x, (py - q.c.y) / flat, pz - q.c.z) < q.rc * 0.5)) continue; // hidden inside a neighbour
      const shade: Shade = (p) => { const n = p.clone().sub(k.c); n.y /= flat; n.normalize(); const o2 = p.clone().sub(mid); o2.y *= 0.7; return { n: n.multiplyScalar(0.6).addScaledVector(o2.normalize(), 0.5).add(V(0, 0.15, 0)).normalize(), ...lit(p) }; };
      if (hang) { const f = a * 3.1; axis.set(rg.range(-0.12, 0.12), 1, rg.range(-0.12, 0.12)).normalize(); side.set(Math.cos(f), 0, Math.sin(f)); b.copy(k.c).addScaledVector(d, k.rc * 0.75).addScaledVector(axis, -L * 0.8); }
      else { side.crossVectors(axis, Math.abs(axis.y) > 0.9 ? V(1) : UP).normalize().applyAxisAngle(axis, rg.range(-1, 1) * (Math.abs(axis.y) > 0.75 ? 3 : 1.15)); }
      // The whole picture or one side of it, either way round, so that no shape is seen to repeat
      const cut = rg.next() < 0.45 ? rg.range(0.5, 0.75) : 1, at = rg.next() < 0.5 ? 0 : 1 - cut, part: [number, number] = [at, at + cut]; if (rg.next() < 0.5) part.reverse();
      card(G, CELL[hang ? o.hang! : cell], b, axis.clone().multiplyScalar(L), side.clone().multiplyScalar(L * 0.5 * cut), shade, rg.next(), 0.03 + 0.012 * L, { rows: 2, sag: hang ? 0 : L * 0.1, part });
    }
  };
  const N = new Geo(), W = new Geo(), M = new Geo(); foliage(N, o.twig, o.cells[0], new Rng(seed + 'n')); wood(W, [9, 5], 0); foliage(M, o.bough, o.cells[1], new Rng(seed + 'm')); wood(M, [5, 3], o.trunk * 0.16, o.bark);
  return { leafs: N.build(), wood: W.build(), mid: M.build(), bark: o.bark, h: o.h, r: o.r };
}

/** Balls stacked round a straight stem: how the light finds its way through a spruce or a cypress. */
const stack = (h: number, wide: (t: number) => number, n: number): Ball[] => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return { c: V(0, t * h, 0), rc: wide(t), flat: Math.min(1.6, (h / n / wide(t)) * 0.62) }; });
/** Uneven whorls of boughs that sink under their own weight and lift again at the tip, each a long spray with two smaller ones beside it and twigs hanging below. Some boughs are missing, one side has grown better than the other, and the lowest are dead. */
function spruce(seed: string): Grown {
  const h = 22, R = 3.7, rs = new Rng(seed), wide = (t: number) => R * Math.pow(1 - t, 0.78) + 0.15, lit = canopy(stack(h, (t) => wide(t) * 0.8, 14), 0.62), lush = rs.range(0, TAU);
  // The same boughs for the near and the cheap version, so that both have one outline
  const boughs: { y: number; a: number; L: number; tilt: number; t: number; ph: number }[] = []; for (let y = 1.1, i = 0; y < h * 0.965; i++) {
    const t = y / h, n = Math.max(3, Math.round(7 * (1 - t * 0.45) + rs.range(-1, 1))), strong = rs.range(0.9, 1.06); for (let k = 0; k < n; k++) { if (rs.next() < 0.09) continue; const a = ((k + rs.range(-0.34, 0.34)) / n) * TAU + i * 1.9; boughs.push({ y: y + rs.range(-0.6, 0.6) * (1 - 0.6 * t), a, t, L: (wide(t) + 0.1) * strong * rs.range(0.62, 1.14) * (1 + 0.13 * Math.cos(a - lush)), tilt: lerp(-0.5, 0.85, Math.pow(t, 1.6)) + rs.range(-0.2, 0.16), ph: rs.next() }); } y += lerp(0.6, 0.36, t) * rs.range(0.6, 1.4);
  }
  boughs.push(...[0, 1.6].map((a) => ({ y: h * 0.925, a, L: h * 0.075, tilt: 1.5, t: 0.95, ph: 0.4 }))); // the leader, upright
  const make = (G: Geo, sprays: boolean, broad: number, r: Rng) => {
    const axis = V(), side = V(), b = V(), at = V(), way = V(), across = V(), shade: Shade = (p) => { const n = V(p.x, 0, p.z).normalize().multiplyScalar(0.8); n.y = 0.55; return { n: n.normalize(), ...lit(p) }; };
    for (const { y, a, L, tilt, t, ph } of boughs) {
      axis.set(Math.cos(a) * Math.cos(tilt), Math.sin(tilt), Math.sin(a) * Math.cos(tilt)); side.crossVectors(UP, axis).normalize(); b.set(0, y, 0); const sag = L * lerp(-0.2, -0.06, t), roll = r.range(-0.35, 0.35);
      card(G, CELL.spruceTop, b, way.copy(axis).multiplyScalar(L), across.copy(side).multiplyScalar(L * broad * (tilt > 1.4 ? 0.3 : 1)).applyAxisAngle(axis, roll), shade, ph, 0.04, { rows: sprays ? 3 : 2, sag, fold: L * 0.2, part: r.next() < 0.5 ? [0, 1] : [1, 0] });
      if (sprays && L > 0.9) for (const w of [-1, 1]) { const u = r.range(0.3, 0.5), l = L * r.range(0.42, 0.56), e = w * r.range(0.35, 0.65); at.copy(b).addScaledVector(axis, L * u); at.y -= sag * u * u + r.range(-0.05, 0.12) * L; way.copy(axis).applyAxisAngle(UP, -e); way.y -= r.range(0.05, 0.3); across.crossVectors(UP, way).normalize().applyAxisAngle(way.normalize(), w * r.range(0.1, 0.7)).multiplyScalar(l * 0.42); card(G, CELL.spruceTop, at, way.multiplyScalar(l), across, shade, r.next(), 0.04, { rows: 2, sag: -l * 0.16, part: r.next() < 0.5 ? [0, 1] : [1, 0] }); }
      if (L > 0.7) for (const w of sprays && t < 0.6 ? [-1, 1] : [ph < 0.5 ? 1 : -1]) { // the curtain of twigs below the bough
        const [u0, v0, s] = cellRect(CELL.spruceHang), k0 = G.n, dn = L * r.range(0.36, 0.56); for (let q = 0; q <= 1; q++) for (let e = 0; e <= 1; e++) { const p = b.clone().addScaledVector(axis, L * (0.06 + q * 0.94)); p.y -= e * dn - 0.05 * L + sag * q; p.addScaledVector(side, e * 0.16 * w * L); const l = shade(p); l.n.addScaledVector(side, 0.35 * w).normalize(); l.ao *= 1 - 0.3 * e; if (e) l.sun = l.sun.map((d) => d * 0.75); G.v(p, l, u0 + s * e, v0 + s * q, ph, 0.04 * e, 1, V(0, -1, 0)); } G.idx.push(k0, k0 + 1, k0 + 3, k0, k0 + 3, k0 + 2);
      }
    }
  };
  const pts = Array.from({ length: 7 }, (_, i) => V(rs.range(-0.05, 0.05), (i / 6) * h * 0.97, rs.range(-0.05, 0.05))), rad = pts.map((_, i) => 0.27 * (1 - i / 6.2)), L = new Geo(), W = new Geo(), M = new Geo();
  make(L, true, 0.42, new Rng(seed + 'n')); tube(W, pts, rad, 7, lit, { flare: 0.4, dark: 0.55 }); for (let i = 0; i < 26; i++) { const a = i * 2.39996, y = rs.range(0.5, 5.2), l = rs.range(0.4, 1.9), d = V(Math.cos(a), 0, Math.sin(a)); tube(W, [V(0, y, 0), V(0, y - l * 0.12, 0).addScaledVector(d, l * 0.6), V(0, y - l * 0.42, 0).addScaledVector(d, l)], [0.022, 0.015, 0.004], 3, lit, { dark: 0.4 }); }
  make(M, false, 0.5, new Rng(seed + 'm')); tube(M, [pts[0], pts[6]], [rad[0], 0.02], 4, lit, { cell: 'oak', dark: 0.55 });
  return { leafs: L.build(), wood: W.build(), mid: M.build(), bark: 'oak', h, r: R };
}

/**
 * A Scots pine. Old: a bare stem, orange further up, and a crown broader than it is high: a few crooked limbs, each carrying one layer of flat clouds of needles that sink at their rims, with
 * sky between the layers; one side has grown further than the other. Young: a dense cone of whorls whose tips turn up.
 */
function pine(seed: string, young: boolean): Grown {
  const r = new Rng(seed), h = young ? 9.5 : 20, T = 11, lx = r.range(-1, 1) * (young ? 0.2 : 0.9), lz = r.range(-1, 1) * (young ? 0.2 : 0.9), bow = young ? 0.05 : 0.34, f0 = r.range(0, TAU), f1 = r.range(0, TAU), tip = young ? 0.97 : 0.9;
  const stem = Array.from({ length: T + 1 }, (_, i) => { const t = i / T, k = bow * Math.min(1, t * 2.5); return V(lx * t * t + k * Math.sin(t * 5.2 + f0), t * h * tip, lz * t * t + k * Math.sin(t * 4.3 + f1)); }), at = (y: number) => { const q = clamp((y / (h * tip)) * T, 0, T - 0.001), i = Math.floor(q); return stem[i].clone().lerp(stem[i + 1], q - i); };
  const clouds: Ball[] = [], wood: { pts: THREE.Vector3[]; w: number }[] = [], dead: THREE.Vector3[][] = [], lush = r.range(0, TAU), foot = young ? 0.05 : r.range(0.5, 0.56);
  /** A cloud belongs to one layer: over or under another one there is air, or there is no cloud. */
  const cloud = (c: THREE.Vector3, rc: number, flat: number, must = false) => { if (!must && !young && clouds.some((q) => { const d = Math.hypot(q.c.x - c.x, q.c.z - c.z), e = Math.abs(q.c.y - c.y); return (d < (q.rc + rc) * 0.5 && e > 0.75 && e < 1.4) || (d < rc * 0.6 && e < 0.75); })) return false; clouds.push({ c, rc, flat }); return true; };
  const limb = (from: THREE.Vector3, a: number, L: number, rise: number, sink: number, big: number) => {
    const n = 6, p = from.clone(), pts = [from.clone()], d = V(), bend = r.range(-0.7, 0.7); for (let i = 1; i <= n; i++) { const u = i / n, el = rise - sink * u + r.range(-0.24, 0.24) * (young ? 0.4 : 1), b = a + bend * (u - 0.3) + r.range(-0.26, 0.26); d.set(Math.cos(b) * Math.cos(el), Math.sin(el), Math.sin(b) * Math.cos(el)); p.addScaledVector(d, L / n); pts.push(p.clone()); }
    wood.push({ pts, w: 0.02 + 0.017 * L }); return { pts, side: V(-d.z, 0, d.x).normalize(), out: V(d.x, 0, d.z).normalize(), big };
  };
  /** One layer: a cloud at the end of the limb and others on side branches from its outer half, all at nearly the same height. */
  const layer = ({ pts, side, out, big }: ReturnType<typeof limb>, L: number) => {
    cloud(pts[6].clone().addScaledVector(out, big * 0.1), big * r.range(0.8, 1.15), r.range(0.5, 0.75), true);
    for (const [q, w] of [[4, 1], [4, -1], [2, r.next() < 0.5 ? 1 : -1], [5, r.next() < 0.5 ? 1 : -1], [3, 0.2]] as const) { if (r.next() < 0.12) continue; const l = (0.2 * L + 0.55) * r.range(0.75, 1.25), c = pts[q].clone().addScaledVector(side, w * l).addScaledVector(out, l * r.range(0.1, 0.7)); c.y += r.range(-0.1, 0.8); if (cloud(c, big * r.range(0.55, 1.05), r.range(0.5, 0.8))) wood.push({ pts: [pts[q], pts[q].clone().lerp(c, 0.55).add(V(0, -0.1, 0)), c], w: 0.03 }); }
  };
  if (young) for (let y = foot * h, k = 0; y < h * 0.95; k++) {
    const t = y / h, n = r.int(4, 5), L0 = 2.3 * Math.pow(1 - t, 0.95) + 0.08; for (let i = 0; i < n; i++) { const L = L0 * r.range(0.72, 1.12), q = limb(at(y + r.range(-0.16, 0.16)), k * 0.9 + (i / n) * TAU + r.range(-0.25, 0.25), L, lerp(0.15, 0.75, t), -0.35, 0); if (L < 0.5) { cloud(q.pts[6], 0.2, 1); continue; } for (let u = L > 1.5 ? 2 : 3; u <= 6; u += 2) cloud(q.pts[u].clone().addScaledVector(q.side, r.range(-0.18, 0.18) * L), 0.3 + 0.1 * L, 0.8); } y += lerp(0.8, 0.45, t) * r.range(0.85, 1.15);
  } else {
    const N = r.int(11, 12); for (let i = 0; i < N; i++) { const t = (i + r.range(-0.2, 0.2)) / (N - 1), a = i * 2.39996 + r.range(-0.45, 0.45) + f0, far = 1 + 0.3 * Math.cos(a - lush), L = far * r.range(0.78, 1.15) * (t < 0.25 ? r.range(2.4, 4.3) : lerp(4, 2.3, t)); layer(limb(at(h * lerp(foot, tip * 0.93, clamp(t, 0, 1))), a, L, lerp(0.22, 0.62, t), lerp(0.62, 0.5, t), lerp(1.2, 1.4, t)), L); }
    // The leader has long given up: two or three limbs share its place and close the crown with a low dome
    const n = 3; for (let i = 0; i < n; i++) { const a = lush + (i / n) * TAU + r.range(-0.4, 0.4), L = r.range(1.5, 2.3); const q = limb(stem[T], a, L, r.range(0.7, 0.95), 0.5, 1.35); cloud(q.pts[6], r.range(1.1, 1.5), 0.72, true); } cloud(stem[T].clone().add(V(r.range(-0.4, 0.4), h * 0.078, r.range(-0.4, 0.4))), 1.4, 0.85, true);
    for (let i = 0; i < 14; i++) { const y = r.range(h * 0.2, h * foot * 1.15), a = r.range(0, TAU), l = r.range(0.25, 1.6), d = V(Math.cos(a), r.range(-0.3, 0.2), Math.sin(a)), p = at(y); dead.push([p, p.clone().addScaledVector(d, l * 0.55), p.clone().addScaledVector(d, l).add(V(r.range(-0.2, 0.2), -l * r.range(0.05, 0.4), r.range(-0.2, 0.2)))]); }
  }
  const lit = canopy(clouds, young ? 0.7 : 0.95), mid = V(lx * 0.4, h * (young ? 0.4 : 0.72), lz * 0.4), bark = { cell: 'pine' as const };
  /** Tufts lie side by side over a cloud, pointing outwards: up in the middle, level and a little down at the rim. Its underside stays flat and nearly bare. */
  const needles = (G: Geo, per: number, size: number, rows: number, g: Rng) => {
    const b = V(), axis = V(), side = V(); clouds.forEach(({ c, rc, flat }, j) => {
      const n = Math.max(3, Math.round(per * (young ? 0.32 + rc * 0.3 : rc * rc * 0.72 + 0.12))), shade: Shade = (p) => { const o = p.clone().sub(c); o.y /= flat; const k = p.clone().sub(mid); k.y *= 0.8; return { n: o.normalize().multiplyScalar(0.7).addScaledVector(k.normalize(), 0.35).add(V(0, 0.4, 0)).normalize(), ...lit(p) }; };
      for (let i = 0; i < n; i++) {
        const q = Math.sqrt((i + 0.5) / n) * g.range(0.85, 1.12), a = i * 2.39996 + j * 1.7, L = size * g.range(0.65, 1.3), el = young ? g.range(-0.35, 1.1) : lerp(1.1, -0.1, Math.pow(q, 1.4)) + g.range(-0.5, 0.6); axis.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
        b.copy(c).add(V(Math.cos(a) * q * rc, rc * flat * (Math.sqrt(Math.max(0, 1.02 - q * q)) - 0.35 - 0.3 * q * q) * g.range(0.55, 1.05), Math.sin(a) * q * rc)).addScaledVector(axis, -L * 0.42); side.crossVectors(axis, Math.abs(axis.y) > 0.9 ? V(1) : UP).normalize().applyAxisAngle(axis, g.range(-1.15, 1.15)); card(G, CELL.pineA, b, axis.multiplyScalar(L), side.multiplyScalar(L * 0.5), shade, g.next(), 0.03, { rows, sag: L * 0.1, part: g.next() < 0.5 ? [0, 1] : [1, 0] });
      }
    });
  };
  const L = new Geo(), W = new Geo(), M = new Geo(), thick = (i: number) => (young ? 0.1 : 0.25) * Math.pow(1 - i / (T + (young ? 0.6 : 2.4)), 0.75) + 0.012, foot2 = young ? 0.3 : 0.62; needles(L, young ? 30 : 42, young ? 0.85 : 0.95, 1, new Rng(seed + 'n')); tube(W, stem, stem.map((_, i) => thick(i)), 9, lit, { flare: 0.25, foot: foot2 }); for (const l of wood) tube(W, l.pts, l.pts.map((_, i) => l.w * (1.15 - i / l.pts.length)), l.pts.length > 3 && !young ? 5 : 3, lit); for (const t of dead) tube(W, t, [0.028, 0.018, 0.005], 3, lit, { dark: 0.35 });
  needles(M, young ? 14 : 17, young ? 1.15 : 1.36, 1, new Rng(seed + 'm')); tube(M, stem.filter((_, i) => i % 2 === 1 || !i), [0, 1, 3, 5, 7, 9, 11].map(thick), 5, lit, { ...bark, foot: foot2 }); for (const { pts: p, w } of wood) if (p.length > 3) { if (!young) tube(M, [p[0], p[2], p[4], p[6]], [w * 1.1, w * 0.8, w * 0.55, w * 0.25], 3, lit, bark); } else tube(M, [p[0], p[2]], [w, w * 0.4], 3, lit, bark);
  return { leafs: L.build(), wood: W.build(), mid: M.build(), bark: 'pine', h, r: young ? 2.5 : 5 };
}

/** A Lombardy poplar: boughs that leave the stem low, turn upwards at once and run beside it, each clothed in twigs that point up as well. */
function poplar(seed: string): Grown {
  const h = 23, R = 2.05, rs = new Rng(seed), prof = (t: number) => R * Math.min(1, 0.45 + t * 2.4) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.3)), 0.75), lit = canopy(stack(h, (t) => prof(t) * 0.75 + 0.1, 16), 0.8), W = new Geo(), stem = Array.from({ length: 9 }, (_, i) => V(rs.range(-0.12, 0.12) * i / 8, (i / 8) * h * 0.94, rs.range(-0.12, 0.12) * i / 8)), thick = stem.map((_, i) => 0.3 * (1 - i / 8.4));
  const boughs = Array.from({ length: 54 }, (_, i) => { const t = 0.03 + 0.8 * Math.pow((i + 0.5) / 54, 1.05), a = i * 2.39996 + rs.range(-0.4, 0.4), L = lerp(7.5, 3, t) * rs.range(0.75, 1.2), top = Math.min(0.985, t + L / h), out = (u: number) => prof(lerp(t, top, u)) * rs.range(0.5, 0.95); return new THREE.CatmullRomCurve3([V(0, t * h, 0), V(Math.cos(a) * out(0.2) * 0.6, lerp(t, top, 0.22) * h, Math.sin(a) * out(0.2) * 0.6), V(Math.cos(a + 0.2) * out(0.6), lerp(t, top, 0.6) * h, Math.sin(a + 0.2) * out(0.6)), V(Math.cos(a + 0.35) * out(1), top * h, Math.sin(a + 0.35) * out(1))]); });
  const twigs = (G: Geo, per: number, size: number, r: Rng) => { for (const [k, c] of boughs.entries()) for (let i = 0; i < per; i++) { const u = 0.1 + (0.9 * (i + r.next())) / per, p = c.getPoint(u), a = k + i * 2.39996, L = size * r.range(0.65, 1.2) * (1 - 0.25 * u), flat = r.range(0.2, 0.75), axis = V(Math.cos(a) * flat, 1, Math.sin(a) * flat).normalize(), f = a + Math.PI / 2 + r.range(-0.9, 0.9); card(G, CELL.poplar, p, axis.multiplyScalar(L), V(Math.cos(f), 0, Math.sin(f)).multiplyScalar(L * 0.48), (q) => ({ n: V(q.x, 0.35, q.z).normalize(), ...lit(q) }), r.next(), 0.05, { part: r.next() < 0.5 ? [0, 1] : [1, 0] }); } };
  const L = new Geo(), M = new Geo(); twigs(L, 11, 1.35, new Rng(seed + 'n')); tube(W, stem, thick, 8, lit, { flare: 0.3 }); for (const c of boughs) tube(W, c.getPoints(6), [0.07, 0.06, 0.05, 0.04, 0.03, 0.02, 0.01], 4, lit); twigs(M, 5, 1.9, new Rng(seed + 'm')); tube(M, [stem[0], stem[4], stem[8]], [0.32, 0.17, 0.02], 5, lit, { cell: 'oak' });
  return { leafs: L.build(), wood: W.build(), mid: M.build(), bark: 'oak', h, r: R };
}

function palm(seed: string): Grown {
  const r = new Rng(seed), h = r.range(8.4, 10.6), bx = r.range(-0.9, 0.9), bz = r.range(-0.9, 0.9), pts = Array.from({ length: 8 }, (_, i) => { const t = i / 7; return V(bx * t * t, t * h, bz * t * t); }), top = pts[7], lit = canopy([{ c: top.clone().add(V(0, 0.1, 0)), rc: 1.9, flat: 0.7 }], 0.75);
  const fronds = (G: Geo, n: number, rows: number, rg: Rng, wide: number) => {
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, a = i * 2.39996 + rg.range(-0.2, 0.2), e0 = lerp(1.35, -0.75, Math.pow(t, 0.8)), L = rg.range(3.2, 4.1) * (0.8 + 0.2 * Math.sin(Math.PI * t)), bend = lerp(0.8, 1.5, t) * rg.range(0.8, 1.2), k0 = G.n, [u0, v0, s] = cellRect(CELL.palm), p = top.clone(), d = V(), sd = V(-Math.sin(a), 0, Math.cos(a)), ph = rg.next(), roll = rg.range(-0.5, 0.5);
      for (let q = 0; q <= rows; q++) { const f = q / rows, el = e0 - bend * f * f; if (q) p.addScaledVector(d.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), L / rows); const nrm = V(-Math.cos(a) * Math.sin(el), Math.cos(el), -Math.sin(a) * Math.sin(el)), across = sd.clone().multiplyScalar(Math.cos(roll * f)).addScaledVector(nrm, Math.sin(roll * f)); for (const e of [-1, 0, 1]) { const w = wide * L * 0.2, pp = p.clone().addScaledVector(across, e * w * 0.85).addScaledVector(nrm, Math.abs(e) * w * lerp(0.35, -0.55, f)); G.v(pp, { n: nrm.clone().addScaledVector(across, e * 0.4).normalize(), ...lit(pp) }, u0 + s * (e * 0.5 + 0.5), v0 + s * f, ph, 0.02 + 0.14 * f, 1, across); } }
      for (let q = 0; q < rows; q++) for (let c = 0; c < 2; c++) { const A = k0 + q * 3 + c; G.idx.push(A, A + 1, A + 4, A, A + 4, A + 3); }
    }
  };
  const L = new Geo(), W = new Geo(), M = new Geo(), rad = pts.map((_, i) => (i === 0 ? 0.32 : i === 7 ? 0.27 : 0.21)); fronds(L, 54, 9, new Rng(seed + 'n'), 0.86); tube(W, pts, rad, 10, lit, { flare: 0.2 }); fronds(M, 34, 6, new Rng(seed + 'm'), 1); tube(M, [pts[0], pts[3], pts[7]], [0.24, 0.21, 0.23], 5, lit, { cell: 'palm' });
  return { leafs: L.build(), wood: W.build(), mid: M.build(), bark: 'palm', h: h + 2.6, r: 3.6 };
}

/** An Italian cypress: a sheaf of upright plumes round one stem, each a narrow flame of its own with a dark gap to the next, their tips standing free of the outline. */
function cypress(seed: string): Grown {
  const h = 14.5, R = 1.05, prof = (t: number) => R * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t * 0.95 + 0.05, 0, 1), 0.6)), 0.8), lit = canopy(stack(h, (t) => prof(t) * 0.8, 12), 1.3);
  const make = (G: Geo, plumes: number, per: number, size: number, seed2: string) => {
    const r = new Rng(seed2), form = new Rng(seed), b = V(), axis = V(), side = V();
    for (let i = 0; i < plumes; i++) {
      const a = i * 2.39996 + form.range(-0.3, 0.3), t0 = 0.8 * Math.pow((i + 0.5) / plumes, 1.15), len = form.range(0.2, 0.42) * (1 - 0.3 * t0), far = form.range(0.72, 0.98), fat = form.range(0.15, 0.25), ox = Math.cos(a), oz = Math.sin(a), shine = form.range(0.75, 1);
      for (let j = 0; j < per; j++) {
        const u = (j + r.next()) / per, t = Math.min(0.97, t0 + len * u), q = Math.min(prof(t0 + len * u * 0.5), prof(t) * 1.15 + 0.1) * far, w = fat * Math.sqrt(1.02 - u) * (1 - 0.65 * t), f = a + j * 2.39996, dx = Math.cos(f), dz = Math.sin(f), L = size * r.range(0.75, 1.2) * (1 - 0.3 * u) * (1 - 0.5 * t * t), cx = ox * q, cz = oz * q, face = f + Math.PI / 2 + r.range(-0.5, 0.5);
        b.set(cx + dx * w * 0.6, 0.12 + t * (h - 0.9) - L * 0.25, cz + dz * w * 0.6); axis.set(dx * 0.1 * (1 - u) + ox * 0.07, 1, dz * 0.1 * (1 - u) + oz * 0.07).normalize(); side.set(Math.cos(face), 0, Math.sin(face));
        const open = shine * (0.4 + 0.6 * clamp(0.6 + 0.6 * (dx * ox + dz * oz), 0, 1)), shade: Shade = (p) => { const l = lit(p), n = V((p.x - cx) / w * 0.6 + ox * 0.6, 0.25, (p.z - cz) / w * 0.6 + oz * 0.6).normalize(); return { n, ao: l.ao * open, sun: l.sun.map((q) => q * (0.4 + 0.6 * open)) }; };
        card(G, CELL.cypress, b, axis.multiplyScalar(L), side.multiplyScalar(L * 0.34), shade, r.next(), 0.02, { part: r.next() < 0.5 ? [0, 1] : [1, 0] });
      }
    }
    // Behind the plumes the inside is packed with dark old growth, so no sky shows through the middle
    for (let i = 0, n = 34; i < n; i++) { const t = 0.02 + 0.8 * (i / n), f = i * 2.39996, w = prof(t + 0.06) * 0.62; b.set(Math.cos(f + 1.6) * w * 0.25, 0.1 + t * (h - 0.9), Math.sin(f + 1.6) * w * 0.25); card(G, CELL.cypress, b, axis.set(0, h * 0.15, 0), side.set(Math.cos(f) * w, 0, Math.sin(f) * w), (p) => { const l = lit(p); return { n: V(p.x, 0.3, p.z).normalize(), ao: l.ao * 0.35, sun: l.sun.map((q) => q * 0.3) }; }, r.next(), 0, { part: i % 2 ? [0, 1] : [1, 0] }); }
  };
  const L = new Geo(), W = new Geo(), M = new Geo(); make(L, 96, 6, 1.15, seed + 'n'); tube(W, [V(0, 0, 0), V(0, 2, 0)], [0.17, 0.12], 6, lit); make(M, 96, 2, 1.7, seed + 'm');
  return { leafs: L.build(), wood: W.build(), mid: M.build(), bark: 'oak', h, r: 1.35 };
}

/** Low plants: a rosette of fern fronds, or a clump of tall grass on crossed cards. */
function low(kind: 'fern' | 'reed', seed: string): Grown {
  const make = (n: number, rows: number) => { const G = new Geo(), r = new Rng(seed); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + r.range(-0.2, 0.2), ph = r.next(), out = V(Math.cos(a), 0, Math.sin(a)), sh: Shade = (p) => ({ n: V(p.x * 0.6, 1, p.z * 0.6).normalize(), ao: 0.3 + 0.7 * clamp(p.y / 0.5, 0, 1), sun: OPEN.map((q) => q * Math.exp(-1.2 * (1 - clamp(p.y / 0.4, 0, 1)))) });
    if (kind === 'fern') { const L = r.range(0.75, 1.15); card(G, CELL.fern, V(out.x * 0.04, 0, out.z * 0.04), V(out.x * 0.78, 0.86, out.z * 0.78).multiplyScalar(L), V(-out.z, 0, out.x).multiplyScalar(L * 0.24), sh, ph, 0.05, { rows, sag: L * 0.75, part: [0, 0.5] }); }
    else { const L = r.range(0.9, 1.35); card(G, CELL.fern, V(out.x * 0.1 * (i % 2), -0.04, out.z * 0.1), V(out.x * 0.1, 1, out.z * 0.1).multiplyScalar(L), V(-out.z, 0, out.x).multiplyScalar(L * 0.26), sh, ph, 0.09, { part: [0.5, 1] }); } } return G.build(); };
  return { leafs: make(kind === 'fern' ? 9 : 4, 3), wood: null, mid: make(kind === 'fern' ? 5 : 2, 2), bark: 'oak', h: 0.9, r: 0.8 };
}

/** A fallen trunk, broken off short, with the stumps of a few branches and grass that has grown round it. */
function log(seed: string): Grown {
  const make = (sides: number, tufts: number) => {
    const G = new Geo(), r = new Rng(seed), L = r.range(3.2, 5.5), pts = Array.from({ length: 5 }, (_, i) => V((i / 4 - 0.5) * L, 0.2 - i * 0.02 + r.range(-0.03, 0.03), r.range(-0.12, 0.12))), rad = pts.map((_, i) => 0.24 - i * 0.03), day = (p: THREE.Vector3) => ({ ao: 0.35 + clamp(p.y, 0, 0.6), sun: OPEN }); tube(G, [...pts, pts[4].clone().add(V(0.03))], [...rad, 0.01], sides, day, { cell: 'oak' });
    for (let i = 0; i < 4; i++) { const p = pts[1 + (i % 3)], a = r.range(0.3, 2.8), l = r.range(0.3, 1.2); tube(G, [p, p.clone().add(V(l * 0.5, Math.sin(a) * l * 0.8, Math.cos(a) * l)), p.clone().add(V(l * 0.8, Math.sin(a) * l * 1.5, Math.cos(a) * l * 1.6))], [0.07, 0.045, 0.015], 4, day, { cell: 'oak' }); }
    for (let i = 0; i < tufts; i++) { const a = r.range(0, TAU), l = r.range(0.45, 0.9); card(G, CELL.fern, V(r.range(-0.5, 0.5) * L, -0.03, r.range(-0.35, 0.35)), V(0, l, 0), V(Math.cos(a) * l * 0.26, 0, Math.sin(a) * l * 0.26), (p) => ({ n: UP, ...day(p) }), r.next(), 0.05, { part: [0.5, 1] }); } return G.build();
  }; return { leafs: make(9, 12), wood: null, mid: make(5, 8), bark: 'oak', h: 0.9, r: 2.6 };
}

export function grow(s: Species, variant: number): Grown {
  const g = shape(s, `${s}${variant}`), p = g.leafs.getAttribute('position'); g.h = g.r = 0; for (let i = 0; i < p.count; i++) { g.h = Math.max(g.h, p.getY(i)); g.r = Math.max(g.r, Math.hypot(p.getX(i), p.getZ(i))); } return g;
}
function shape(s: Species, seed: string): Grown {
  if (s === 'spruce') return spruce(seed); if (s === 'pine') return pine(seed, seed.endsWith('2')); if (s === 'poplar') return poplar(seed); if (s === 'palm') return palm(seed); if (s === 'cypress') return cypress(seed); if (s === 'fern' || s === 'reed') return low(s, seed); if (s === 'log') return log(seed); return crown(CROWNS[s], seed);
}
