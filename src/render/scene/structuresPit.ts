import * as THREE from 'three';
import { clamp, lerp, Rng, wrap } from '../../core/math';
import { PIT_GAP, PIT_SLIP, PIT_W } from '../../track/track';
import { alphaHint } from '../post';
import { keep, surface, tileCells, tileFbm, tileNoise } from '../texgen';
import { Walls, facadeMaterial } from './cityFacade';
import { rooms } from './cityRooms';
import { plan } from './structuresBarriers';
import { beside, casts, F, fin, type Finish, kitMaterial, Kit, occupy, tint, yard } from './structuresKit';
import { CAST, GARAGE, GARAGE_N, RIBBED } from './structuresPrints';
import { AD, BANNER, LIVERY, SCREEN, setBanner, SHUTTER, SIGN, TEAM, TEAMS_N } from './structuresSheet';
import { person, type Pose } from './structuresCrowd';
import { park } from './structuresCars';
import { flag } from './structuresFlags';
import type { Stage } from './stage';

type V3 = [number, number, number];
export const TEAM_COL = [0x12315f, 0x9b1116, 0xd9d9d4, 0x174a35, 0x16181b, 0x2f63b8, 0xd9660b, 0x23262b];

/** The line, the grid and the steel gantry over them. */
export function startLine(S: Stage) {
  const t = S.t, k = new Kit(), paint = fin(0xe2e2dc, 0.62, 0, { dirt: 0.75 }), dark = fin(0x17191b, 0.75, 0, { dirt: 0.5 });
  const cell = 0.6, w = t.half[0], n = Math.ceil((2 * w) / cell); const P = (j: number, d: number, f: number): V3 => [t.x[0] + t.lx[0] * d + t.tx[0] * f - t.x[0], t.heightAt(j, d) + 0.012, t.z[0] + t.lz[0] * d + t.tz[0] * f - t.z[0]];
  k.at(t.x[0], 0, t.z[0]); for (let c = 0; c < n; c++) for (let r = 0; r < 2; r++) { const a = w - (c / n) * 2 * w, b = w - ((c + 1) / n) * 2 * w; k.quad(P(0, a, r * cell), P(0, b, r * cell), P(0, b, r * cell + cell), P(0, a, r * cell + cell), (c + r) % 2 ? paint : dark); }
  for (let i = 0; i < 12; i++) { // staggered boxes: a front bar with short sides, and a guide line on the inner side
    const j = Math.floor(wrap(-(i * 7.5 + 7), t.length) / t.ds) % t.n, side = i % 2 ? -1 : 1, d = side * Math.min(t.half[j] * 0.45, 3.1), sl = t.slope[j], line = (a: number, b: number, f: number, g: number) => { const q = (x: number, z: number): [number, number, number] => [t.lx[j] * (d + x) + t.tx[j] * z, t.heightAt(j, d + x) + sl * z + 0.014, t.lz[j] * (d + x) + t.tz[j] * z]; k.at(t.x[j], 0, t.z[j]).quad(q(b, f), q(a, f), q(a, g), q(b, g), paint); };
    line(-1.25, 1.25, 2.55, 2.7); line(-1.25, -1.13, 1.1, 2.55); line(1.13, 1.25, 1.1, 2.55); line(-0.2, 0.2, 3.1, 3.18);
  }
  const m = kitMaterial(); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; S.mesh(k.geometry(), m);
  gantry(S, 11);
}
function gantry(S: Stage, i: number) {
  const t = S.t, Y = yard(S), night = S.time === 'night', ps = t.pit.side, L = t.barL[i] + (ps > 0 ? 0.45 : 0.95), R = t.barR[i] + (ps < 0 ? 0.45 : 0.95), mid = (L - R) / 2, span = L + R, p = S.place(i, mid), yl = t.heightAt(i, L), yr = t.heightAt(i, -R), y0 = Math.max(yl, yr); setBanner(t.def.name);
  const k = Y.kit(p.x, y0, p.z, p.yaw + Math.PI), st = tint(F.steel, 0x2d3135, { rough: 0.42, metal: 0.3, dirt: 0.35 }), h = 7.4, half = span / 2; // seen by the cars on the grid: x to their right
  for (const [x, y] of [[-half, yl], [half, yr]]) { k.truss([x, y - y0 - 0.4, 0], [x, h + 1.7, 0], 0.62, st, 0.8, 0.05); k.box(1.1, 0.5, 1.1, x, y - y0 - 0.45, 0, F.concrete); }
  k.truss([-half, h, 0], [half, h, 0], 0.62, st, 0.9, 0.045); k.truss([-half, h + 1.75, 0], [half, h + 1.75, 0], 0.4, st, 0.9, 0.035);
  const bw = Math.min(span * 0.9, 21), bh = bw / 16, f = fin(0xffffff, 0.5, 0, { glow: night ? 0.9 : 0, dirt: 0.25 }); k.box(bw + 0.1, bh + 0.08, 0.1, 0, h + 0.35, 0.38, F.dark); k.panel(bw, bh, 0, h + 0.39, 0.44, f, BANNER); k.box(bw + 0.1, bh + 0.08, 0.1, 0, h + 0.35, -0.38, F.dark); k.at(p.x, y0, p.z, p.yaw).panel(bw, bh, 0, h + 0.39, 0.44, f, BANNER); k.at(p.x, y0, p.z, p.yaw + Math.PI);
  // Timing and a live picture on screens either side of the lights
  const lit = fin(0xffffff, 0.3, 0, { glow: night ? 0.5 : S.time === 'noon' ? 2.2 : 1.1, dirt: 0.05 }); if (span > 15) for (const e of [-1, 1]) { const x = e * Math.min(half - 2.2, 6.4); k.box(3.4, 1.8, 0.22, x, h - 1.98, 0.2, F.black); k.panel(3.2, 1.6, x, h - 1.88, 0.32, lit, SCREEN(e > 0 ? 1 : 0)); for (const q of [-1.2, 1.2]) k.box(0.06, 0.24, 0.06, x + q, h - 0.22, 0.2, st); }
  // Five light units on a hanging frame, two red lamps each, hooded
  const off = fin(0x3a0a08, 0.18, 0, { dirt: 0.1 }); k.box(4.2, 0.07, 0.07, 0, h - 0.42, 0.3, st); for (let u = 0; u < 5; u++) { const x = (u - 2) * 0.82; k.box(0.05, 0.3, 0.05, x, h - 0.5, 0.3, st); k.box(0.52, 1.15, 0.24, x, h - 1.62, 0.3, F.black); for (const y of [-1.08, -0.66]) { k.bar([x, h + y - 0.12, 0.4], [x, h + y - 0.12, 0.44], 0.17, off, 12); k.bar([x, h + y - 0.12, 0.44], [x, h + y - 0.12, 0.441], 0.17, off, 12, 0); k.box(0.42, 0.02, 0.2, x, h + y + 0.07, 0.5, F.black); } }
}

const laneSkin = () => keep('st-lane', () => surface(512, 512, [4, 4], (u, v, o) => { const c = tileCells(u, v, 90, 2), b = tileFbm(u, v, 4, 5, 7), f = tileNoise(u * 256, v * 256, 256, 256, 3), oil = clamp((tileFbm(u, v, 5, 4, 40) - 0.6) * 4, 0, 1), g = 0.34 + (b - 0.5) * 0.12 + (c[2] - 0.5) * 0.09 + (f - 0.5) * 0.05 - oil * 0.1; o.r = g; o.g = g * 0.995; o.b = g * 0.985; o.h = (0.4 - c[0]) * 0.004; o.rough = 0.92 - oil * 0.35; }));

export function pitLane(S: Stage) {
  const t = S.t, sg = t.pit.side, wet = S.weather === 'wet', a = Math.round(t.pit.from / t.ds) - (t.pit.from > t.pit.to ? t.n : 0), b = Math.round(t.pit.to / t.ds); if (b - a < 10) return;
  rooms(); // what is seen through the lounge windows: asked for here, so that the worker that draws the pits ahead of the race brings it too
  const sk = laneSkin(), mk = (o: number) => alphaHint(new THREE.MeshStandardMaterial({ map: sk.map, normalMap: sk.normalMap, roughnessMap: sk.roughnessMap, vertexColors: true, roughness: wet ? 0.32 : 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -o, polygonOffsetUnits: -2 * o }), wet ? '.45' : '1.'), low = mk(1), high = mk(2), K = wet ? 0.5 : 0.95;
  const bar = sg > 0 ? t.barL : t.barR, band = (i0: number, i1: number, e0: number, e1: number | null, c: number, lift: number) => S.ribbon(i0, i1, (i) => { const f = [0, 0.5, 1].map((q) => { const d = sg * (t.half[i] + lerp(e0, e1 ?? bar[i] - t.half[i] + 1, q)); // null = up to the garage doors
    return { d, y: t.heightAt(i, d) + lift, c: [c, c, c * 0.98] as [number, number, number], u: d / 4 }; }); return sg > 0 ? f.reverse() : f; }, 4);
  const G = plan(S).garage, A = G ? Math.round(G.from) : a, B = G ? Math.round(G.to) : b; S.mesh(band(a, b, PIT_GAP, PIT_GAP + PIT_W, K, 0.02), low); S.mesh(band(A, B, PIT_GAP + PIT_W * 0.5, null, K * 2.6, 0.026), high);
  // Slip roads to the track at both ends
  const slip = Math.floor(PIT_SLIP / t.ds); for (const [i0, dir] of [[a, 1], [b, -1]] as const) S.mesh(band(Math.min(i0, i0 + dir * slip), Math.max(i0, i0 + dir * slip), -0.2, PIT_GAP, K, 0.018), low);
  // Paint: lane edges, the line between fast lane and boxes, a yellow box and stop bars per garage, the drain
  const k = new Kit(), white = fin(0xe2e2dc, 0.62, 0, { dirt: 0.8 }), yel = fin(0xd79a08, 0.62, 0, { dirt: 0.75 }), line = (i0: number, i1: number, e0: number, e1: number, f: typeof white) => { for (let i = i0; i < i1; i++) { const j = wrap(i, t.n), q = wrap(i + 1, t.n), P = (n: number, e: number): [number, number, number] => { const d = sg * (t.half[n] + e); return [t.x[n] + t.lx[n] * d - t.x[j], t.heightAt(n, d) + 0.032, t.z[n] + t.lz[n] * d - t.z[j]]; }; k.at(t.x[j], 0, t.z[j]); if (sg > 0) k.quad(P(j, e1), P(j, e0), P(q, e0), P(q, e1), f); else k.quad(P(j, e0), P(j, e1), P(q, e1), P(q, e0), f); } };
  line(a + slip, b - slip, PIT_GAP - 0.08, PIT_GAP + 0.08, white); for (let i = A; i < B; i += 3) line(i, i + 2, PIT_GAP + PIT_W * 0.5 - 0.07, PIT_GAP + PIT_W * 0.5 + 0.07, white);
  if (G) { line(A, B, PIT_GAP + PIT_W + 2.62, PIT_GAP + PIT_W + 2.8, fin(0x2a2c2e, 0.6, 0.3)); for (let g = 0; g < G.n; g++) { const s = (G.from + ((g + 0.5) * G.unit) / t.ds) * t.ds, o = { x: 0, y: 0, z: 0, yaw: 0 }, j = Math.floor(wrap(s, t.length) / t.ds) % t.n, h = t.half[j]; for (const [x0, x1, e0, e1, f] of [[-2.7, -2.6, 6.2 + 3, 10.9, yel], [2.6, 2.7, 6.2 + 3, 10.9, yel], [-2.7, 2.7, 9.1, 9.2, yel], [-2.7, 2.7, 10.8, 10.9, yel], [1.4, 1.6, 9.3, 10.7, white]] as const) { t.at(s, 0, o); const P = (x: number, e: number): [number, number, number] => { const d = sg * (h + e); return [t.lx[j] * d + t.tx[j] * x, t.heightAt(j, d) + t.slope[j] * x + 0.034, t.lz[j] * d + t.tz[j] * x]; }; k.at(o.x, 0, o.z); if (sg > 0) k.quad(P(x0, e1), P(x0, e0), P(x1, e0), P(x1, e1), f); else k.quad(P(x0, e0), P(x0, e1), P(x1, e1), P(x1, e0), f); } } }
  const pm = kitMaterial(); pm.polygonOffset = true; pm.polygonOffsetFactor = -3; pm.polygonOffsetUnits = -6; S.mesh(k.geometry(), pm);
  for (const [i, s] of [[a + 2, 9], [a + slip, 5], [b - 4, 8]]) { const p = beside(S, i, sg, 0.6), j = p.j; if (plan(S)[sg > 0 ? 'L' : 'R'].open[j]) continue; const q = yard(S).kit(p.x, p.y, p.z, Math.atan2(-t.tx[j], -t.tz[j])); q.box(0.07, 2.6, 0.07, 0, -0.6, -0.05, F.galv); q.box(0.8, 0.8, 0.03, 0, 1.25, 0, F.white, SIGN(s)); }
}

/** Garages you can see into, a glazed floor above them, race control, and the paddock behind. */
export function pitBuilding(S: Stage) {
  const G = plan(S).garage; if (!G) return; const t = S.t, sg = t.pit.side, Y = yard(S), rng = new Rng(t.def.id + 'pit'), W = G.unit, D = 9, H = 3.5, night = S.time === 'night', rich = S.q.level > 0, walls = new Walls(), big = !S.theme.cliff && S.theme.trees < 2000, top = big ? 7.6 : 4.3;
  const wall = fin(0xc9c9c4, 0.7, 0, { dirt: 0.5 }), trim = tint(F.white, 0x2b3036), inn = (hex: number, g = 0.2) => fin(hex, 0.5, 0, { glow: g * (night ? 9 : 2.8), ao: 0.42, dirt: 0.3 }), floor = inn(0x73787b, 0.13), ceil = inn(0x9ea1a1, 0.1), tube = fin(0xfff6e4, 0.4, 0, { glow: 7, dirt: 0 });
  for (let g = 0; g < G.n; g++) {
    const i = G.from + ((g + 0.5) * W) / t.ds, p = beside(S, i, sg, 0.95), team = (g >> 1) % TEAMS_N, col = TEAM_COL[team], k = Y.kit(p.x, p.y, p.z, p.yaw), closed = rng.next() < 0.22, w = W + 0.12, first = g === 0, last = g === G.n - 1; occupy(S, p.x - Math.sin(p.yaw) * D / 2, p.z - Math.cos(p.yaw) * D / 2, p.yaw, W, D + 1);
    // Frame: footing, piers, header with the team's name, back wall, slab over the garages
    k.box(w, 1.6, D, 0, -1.58, -D / 2, F.concrete); for (const x of [-1, 1]) k.box(0.42, H, 0.55, x * (W / 2 - 0.15), 0, -0.28, wall, [CAST[0], CAST[1], CAST[0] + (CAST[2] - CAST[0]) * 0.09, CAST[1] + (CAST[3] - CAST[1]) * 0.7]); k.box(w, 0.95, 0.5, 0, H, -0.25, trim); k.panel(5.2, 0.65, 0, H + 0.15, 0.012, fin(0xffffff, 0.45, 0, { glow: night ? 0.7 : 0, dirt: 0.25 }), TEAM(team)); k.box(w, top, 0.25, 0, 0, -D - 0.1, wall); k.quad([w / 2, 0, -D - 0.24], [-w / 2, 0, -D - 0.24], [-w / 2, top, -D - 0.24], [w / 2, top, -D - 0.24], tint(F.white, 0xb7bbbd, { dirt: 0.6 }), RIBBED); k.box(w, 0.35, D + (big ? 1.3 : 2.2), 0, H + 0.95 - 0.35, -D / 2 + (big ? 0.65 : 1.1) - 0.02, fin(0xb4b4ae, 0.8)); k.box(2.2, 2.4, 0.06, 1, 0, -D - 0.26, tint(F.steel, 0x59616a, { metal: 0.1 })); for (const [on, x] of [[first, -1], [last, 1]] as const) if (on) k.box(0.3, top, D, x * (W / 2 + 0.05), 0, -D / 2, wall);
    if (g % 3 === 0 && big) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), z = -D + 0.5; flag(S, p.x + z * s, p.y + top, p.z + z * c, 4.2, [0xa3161a, 0xdadad4, 0x1b4a93, 0x1d5b48][(g / 3) % 4]); }
    if (closed) for (const x of [-1.6, 0, 1.6]) { k.bar([x, 0.05, 0.35], [x, 0.6, 0.35], 0.13, F.orange, 8, 0.03); k.box(0.36, 0.04, 0.36, x, 0.02, 0.35, F.orange); k.bar([x, 0.28, 0.35], [x, 0.4, 0.35], 0.096, F.white, 8, 0.077); }
    if (closed) k.panel(W - 0.7, H, 0, 0, -0.3, fin(0xb9bdbf, 0.5, 0.3, { dirt: 0.6 }), SHUTTER); else {
      const x = W / 2 - 0.12, z = -D, fit = (n: number) => GARAGE((team * 2 + g + n) % GARAGE_N), clad = inn(0xc4c8ca, 0.17), shade: [number, number] = [0.2, 0.55]; // lit from the ceiling: walls fall off towards the floor
      k.quad([-x, 0.02, 0], [x, 0.02, 0], [x, 0.02, z], [-x, 0.02, z], floor, undefined, [0.5, 0.3]); k.quad([-x, 0.025, -0.5], [x, 0.025, -0.5], [x, 0.025, -0.72], [-x, 0.025, -0.72], inn(col)); k.quad([-x, H, z], [x, H, z], [x, H, -0.5], [-x, H, -0.5], ceil); k.quad([-x, 0, z + 0.06], [x, 0, z + 0.06], [x, H, z + 0.06], [-x, H, z + 0.06], clad, fit(0), shade);
      k.quad([-x, 0, -0.5], [-x, 0, z], [-x, H, z], [-x, H, -0.5], clad, fit(1), shade); k.quad([x, 0, z], [x, 0, -0.5], [x, H, -0.5], [x, H, z], clad, fit(2), shade); for (const s of [-1, 1]) { const a = s * (x - 0.02), q: V3[] = [[a, H - 0.75, -0.5], [a, H - 0.75, z], [a, H - 0.45, z], [a, H - 0.45, -0.5]]; if (s < 0) k.quad(q[0], q[1], q[2], q[3], inn(col, 0.3)); else k.quad(q[1], q[0], q[3], q[2], inn(col, 0.3)); }
      k.panel(W - 0.7, 0.42, 0, H - 0.42, -0.32, fin(0xb9bdbf, 0.5, 0.3), [SHUTTER[0], SHUTTER[1], SHUTTER[2], SHUTTER[1] + (SHUTTER[3] - SHUTTER[1]) * 0.12]);
      for (const a of [-1.5, 1.5]) for (const b of [-2.4, -5.8]) k.box(0.14, 0.05, 2.4, a, H - 0.12, b, tube);
      if (rich) {
        const e = Y.kit(p.x, p.y, p.z, p.yaw, 'near'), i = Y.kit(p.x, p.y, p.z, p.yaw, 'small'), s = rng.next() < 0.5 ? 1 : -1, chest = { ...inn(col, 0.16), rough: 0.25 }, rub = inn(0x17181a, 0.1), rim = { ...inn(0x8d9296, 0.16), rough: 0.35 }, disc = (x: number, cy: number, cz: number, r: number, f: Finish) => { const n = 12, c = s * 1, m = i.vert(x, cy, cz, c, 0, 0, f); for (let q = 0; q <= n; q++) { const a = (q / n) * 6.2832 * -c; i.vert(x, cy + Math.sin(a) * r, cz + Math.cos(a) * r, c, 0, 0, f); if (q && !(q % 2)) i.face(m, m + q - 1, m + q, m + q + 1); } }, wheel = (cx: number, cy: number, cz: number, r = 0.33) => { const f = s; i.bar([cx + 0.15, cy, cz], [cx - 0.15, cy, cz], r, rub, 12); disc(cx + f * 0.153, cy, cz, r * 0.7, rim); disc(cx + f * 0.156, cy, cz, r * 0.56, rub); disc(cx + f * 0.16, cy, cz, r * 0.2, rim); for (let q = 0; q < 5; q++) { const a = q * 1.257; i.bar([cx + f * 0.158, cy, cz], [cx + f * 0.158, cy + Math.sin(a) * r * 0.62, cz + Math.cos(a) * r * 0.62], 0.02, rim, 3); } }; // only their near sides are seen
        e.box(0.6, 0.95, 1.9, s * (x - 0.36), 0.05, -3, chest); e.box(0.66, 0.04, 1.96, s * (x - 0.36), 1, -3, inn(0x9aa0a4)); for (let d = 0; d < 5; d++) e.box(0.02, 0.02, 1.7, s * (x - 0.67), 0.2 + d * 0.16, -3, inn(0xc9ced2, 0.3)); // drawers
        for (let r = 0; r < 2; r++) { for (let q = 0; q < 4; q++) wheel(-s * (x - 0.26), 0.48 + r * 0.8, -1.5 - q * 0.72); for (const a of [0.06, 0.42]) e.bar([-s * (x - a), 0.14 + r * 0.8, -1.05], [-s * (x - a), 0.14 + r * 0.8, -4.1], 0.022, inn(0xb0b4b6), 4); } for (const a of [-1.05, -4.1]) e.box(0.42, 1.7, 0.04, -s * (x - 0.24), 0.02, a, inn(0x3b4045)); // tyre rack
        park(S, p, 0.1, 0.02, -3.9, 0, rng.int(0, 1), rng.pick([col, col, 0xd9dadb]));
        // Outside: the boom that carries air and power over the car, a trolley of wheels, the timing stand
        const bx = -s * 1.9; e.bar([bx, H - 0.35, -0.3], [bx, H - 0.1, 3], 0.05, F.dark, 5); e.bar([bx, H + 0.55, 0.05], [bx, H - 0.1, 3], 0.012, F.steel, 3); e.box(0.3, 0.12, 0.5, bx, H - 0.24, 2.9, F.dark); e.bar([bx, H - 0.2, 2.9], [bx, 1.2, 3], 0.018, F.red, 4);
        if (rng.next() < 0.6) { const tx = s * 2.2; e.box(0.75, 0.06, 1.5, tx, 0.16, 0.95, F.dark); for (const q of [0.55, 1.3]) for (let r = 0; r < 3; r++) e.bar([tx, 0.24 + r * 0.31, q], [tx, 0.52 + r * 0.31, q], 0.33, r === 2 || rng.next() < 0.5 ? tint(F.rubber, col, { rough: 0.8 }) : F.rubber, 14); e.bar([tx, 0.2, 1.75], [tx, 1.1, 1.85], 0.02, F.alu, 4); }
        const lane = (x: number, z: number) => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), j = p.j, dx = p.x + x * c + z * s - t.x[j], dz = p.z - x * s + z * c - t.z[j]; return t.heightAt(j, dx * t.lx[j] + dz * t.lz[j]) + t.slope[j] * (dx * t.tx[j] + dz * t.tz[j]) + 0.03 - p.y; }, out = (x0: number, x1: number, pose: Pose) => { const x = rng.range(x0, x1), z = rng.range(0.3, 1.6); person(S, p, x, lane(x, z), z, pose, col, 0x1a1c20, { ao: 0.8, lamp: night ? 0.25 : 0.05 }); };
        if (rng.next() < 0.75) person(S, p, rng.range(-1.6, 1.6), 0.02, rng.range(-1.8, -0.9), 'mate', col, 0x1a1c20, { ao: 0.6, lamp: night ? 0.5 : 0.14 }); if (rng.next() < 0.6) out(-2, 0, rng.pick(['wheel', 'board', 'mate'] as const)); if (rng.next() < 0.45) out(0.3, 2, rng.pick(['mate', 'jack', 'stand'] as const)); }
    }
    if (big) { // lounge and balcony, flat roof on thin columns
      const y = H + 0.95, z = -1.5, c = Math.cos(p.yaw), s = Math.sin(p.yaw), P = (x: number, zz: number): [number, number] => [p.x + x * c + zz * s, p.z - x * s + zz * c], a = P(-w / 2, z), b = P(w / 2, z); walls.wall(a[0], a[1], b[0], b[1], p.y + y, p.y + top - 0.3, { wall: 0x3a3f44, bay: 1.6, floor: top - 0.3 - y + 0.01, win: [0.97, 0.94], shop: 0, lit: 1, kind: 4, seed: 40 + (g >> 2) }, g * w);
      k.box(w, 0.28, D + 2.6, 0, top - 0.3, -D / 2 + 1.2, fin(0xd4d4cf, 0.55)); k.box(w, 0.42, 0.08, 0, top - 0.38, 2, tint(F.white, col, { rough: 0.4 })); k.bar([-W / 2, H + 0.9, 1.1], [-W / 2, top - 0.3, 1.1], 0.07, F.alu, 7); k.bar([-w / 2, y + 1.05, 1.22], [w / 2, y + 1.05, 1.22], 0.03, F.alu, 5); for (let q = 0; q < 4; q++) k.box(0.035, 1.05, 0.035, -W / 2 + (q * W) / 4, y, 1.22, F.alu); for (const h of [0.25, 0.5, 0.75]) k.bar([-w / 2, y + h, 1.22], [w / 2, y + h, 1.22], 0.009, F.alu, 3);
      if (night) for (const x of [-1.6, 1.6]) k.box(0.9, 0.05, 0.25, x, top - 0.36, 0.9, tube); if (rich) for (let q = 0; q < 2; q++) if (rng.next() < 0.6) person(S, p, rng.range(-2.8, 2.8), y, 0.86, rng.next() < 0.3 ? 'cheer' : 'rail', undefined, undefined, { ao: 0.85, lamp: night ? 0.2 : 0 });
      if (g % 4 === 1) { k.box(2.6, 1.3, 1.8, 0, top, -5, tint(F.galv, 0x9aa0a2)); k.bar([0.6, top + 1.3, -5], [0.6, top + 1.5, -5], 0.5, F.dark, 10); }
    } else k.box(w, 0.4, 0.08, 0, H + 0.62, 1.15, tint(F.white, col));
    // Paddock: transporters nose out, with awnings between
    if (g % 2 === 0) { const q = beside(S, i, sg, D + 13), y = S.groundY(q.x, q.z); if (S.clearance(q.x, q.z) > 9 && Math.abs(y - p.y) < 2.2) { occupy(S, q.x, q.z, q.yaw, 9, 17); truck(Y.kit(q.x, y - 0.05, q.z, q.yaw), team, -2); if (g % 4 === 0) tent(Y.kit(q.x, y - 0.1, q.z, q.yaw), 4.2, 3, col); } }
  }
  if (big) { // race control at the far end: three storeys, a glazed top, aerials
    const p = beside(S, G.to + 4.6 / t.ds, sg, 5.4); if (S.clearance(p.x, p.z) > 2.5 || S.theme.city) { const f = { wall: 0xb9bab6, bay: 1.9, floor: 3.4, win: [0.8, 0.55] as [number, number], shop: 0, lit: 0.6, kind: 2 as const, seed: 77 }, y = p.y; walls.box(p.x, p.z, p.yaw, 8.4, 8.4, y - 1, y + 10.4, f); walls.box(p.x, p.z, p.yaw, 9.6, 9.6, y + 10.4, y + 13.8, { ...f, kind: 4, win: [0.97, 0.86], wall: 0x2a2e33, seed: 78 }); const k = Y.kit(p.x, y, p.z, p.yaw); k.box(10.4, 0.35, 10.4, 0, 13.8, 0, fin(0xd4d4cf, 0.55)); k.box(6, 0.75, 0.06, 0, 9.55, 4.85, fin(0xffffff, 0.5, 0, { glow: night ? 0.7 : 0, dirt: 0.2 }), AD(5)); k.truss([2, 14.1, -2], [2, 21, -2], 0.5, F.galv, 0.7); k.bar([-2, 14.1, 0], [-2, 18, 0], 0.03, F.alu, 5); k.bar([-1, 14.9, -2.6], [-1, 14.9, -2.4], 0.9, F.white, 14); occupy(S, p.x, p.z, p.yaw, 10, 10); }
  }
  if (!walls.empty) S.mesh(walls.geometry(), facadeMaterial(night ? 0.004 : S.time === 'noon' ? 0.16 : 0.07, 0, rich), { cast: casts(S) });
}

/** Race transporter: tractor unit and box trailer in team colours. */
export function truck(k: Kit, team: number, x: number) {
  const col = tint(F.white, TEAM_COL[team], { rough: 0.3, dirt: 0.3 }), w = fin(0xffffff, 0.35, 0, { dirt: 0.35 }); k.box(2.55, 2.9, 13.4, x, 1.15, -1.2, col); for (const s of [-1, 1]) { const a = x + s * 1.285, z0 = 5.4, z1 = -7.8, q = s > 0 ? [z0, z1] : [z1, z0]; k.quad([a, 1.2, q[0]], [a, 1.2, q[1]], [a, 4, q[1]], [a, 4, q[0]], w, LIVERY); const b = x + s * 1.295; k.quad([b, 2.1, s > 0 ? 4.6 : -3.4], [b, 2.1, s > 0 ? -3.4 : 4.6], [b, 3.1, s > 0 ? -3.4 : 4.6], [b, 3.1, s > 0 ? 4.6 : -3.4], w, TEAM(team)); k.box(0.06, 0.7, 6, a - s * 0.05, 0.45, -1, F.dark); }
  k.box(2.45, 2.6, 2.1, x, 0.9, 7, col); k.box(2.3, 1, 0.06, x, 2.25, 8.06, fin(0x0e1216, 0.08, 0.2, { dirt: 0.1 })); k.box(2.35, 0.5, 0.12, x, 0.55, 8.08, F.dark); k.box(2.3, 0.7, 1.4, x, 3.5, 6.6, col); for (const z of [7.2, 4.8, -4.2, -5.4, -6.6]) for (const s of [-1, 1]) k.bar([x + s * 1.24, 0.5, z], [x + s * 0.94, 0.5, z], 0.5, F.rubber, 12); k.box(0.9, 0.4, 14, x, 0.75, 0, F.black);
}
/** Pointed white marquee on four legs. */
export function tent(k: Kit, x: number, r: number, col: number) { const f = fin(0xe6e6e0, 0.75, 0, { dirt: 0.35 }), y = 2.6, c: [number, number][] = [[-r, r], [r, r], [r, -r], [-r, -r]]; c.forEach(([a, b], i) => { const [d, e] = c[(i + 1) % 4]; k.bar([x + a, -0.3, b], [x + a, y, b], 0.04, F.alu, 5); const m = 0.34; k.quad([x + a, y, b], [x + d, y, e], [x + d * m, y + 0.95, e * m], [x + a * m, y + 0.95, b * m], f); k.quad([x + a * m, y + 0.95, b * m], [x + d * m, y + 0.95, e * m], [x, y + 2.3, 0], [x, y + 2.3, 0], f); k.quad([x + a, y - 0.35, b], [x + d, y - 0.35, e], [x + d, y, e], [x + a, y, b], tint(f, col)); }); k.box(1.8, 0.75, 0.7, x, 0, -1, F.white); }
