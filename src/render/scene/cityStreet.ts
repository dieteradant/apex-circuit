import * as THREE from 'three';
import { Rng, wrap } from '../../core/math';
import { glow } from './cityGlow';
import { ROADSIGN } from './citySigns';
import { plan } from './structuresBarriers';
import { beside, F, fin, tint, yard, type Kit } from './structuresKit';
import { AD, ADS_N } from './structuresSheet';
import { wire } from './structuresWires';
import type { Stage } from './stage';

type V3 = [number, number, number];
/** What hangs over the streets: power lines, traffic lights, direction signs, footbridges; and far off, cranes and the bridge over the bay. */
export function overhead(S: Stage) {
  const t = S.t, rng = new Rng(t.def.id + 'wires'), night = S.time === 'night', free = (i: number, sg: number) => !(t.inPitRange(wrap(i, t.n)) && sg === t.pit.side), flat = (i: number) => [-12, -6, 0, 6, 12].every((d) => Math.abs(t.kappa[wrap(i + d, t.n)]) < 0.004);
  if (S.q.level) for (const sg of [1, -1]) wires(S, sg, new Rng(t.def.id + 'poles' + sg), free);
  // Along the straights, in turn: footbridge, signs, lights
  let kind = 0; for (let i = Math.round(150 / t.ds), last = -1e9; i < t.n - 30; i++) { if ((i - last) * t.ds < 210 || !flat(i) || !free(i, 1) || !free(i, -1)) continue; last = i; if (kind % 3 === 1) footbridge(S, i, rng); else if (kind % 3 === 0) signs(S, i, (kind / 3) & 1); else signals(S, i, night); kind++; }
  cranes(S, rng, night); bayBridge(S, night);
}

/** Concrete poles with cross-arms and cans, and the cables that sag between them and to the houses. */
function wires(S: Stage, sg: number, rng: Rng, free: (i: number, sg: number) => boolean) {
  const t = S.t, Y = yard(S), D = 4.35, step = Math.round(27 / t.ds), conc = fin(0x86837c, 0.85, 0, { dirt: 0.8 }); let old: { x: number; y: number; z: number; yaw: number } | null = null;
  for (let i = sg > 0 ? 4 : 11; i < t.n; i += step) {
    if (!free(i, sg) || sg * t.kappa[i] > 0.02) { old = null; continue; } const p = beside(S, i, sg, D); if (S.clearance(p.x, p.z) < 1) { old = null; continue; } const q = { ...p, y: t.heightAt(p.j, sg * (sg > 0 ? t.barL[p.j] : t.barR[p.j])) }, k = Y.kit(q.x, q.y, q.z, q.yaw, 'near'), tiny = Y.kit(q.x, q.y, q.z, q.yaw, 'fine'), H = 10.4;
    k.bar([0, -0.3, 0], [0, H, 0], 0.17, conc, 6, 0.11); for (const [y, w] of [[H - 0.5, 2.3], [H - 1.5, 1.9]]) { k.box(0.09, 0.09, w, 0, y, 0, F.galv); for (const z of [-w / 2 + 0.1, 0, w / 2 - 0.1]) tiny.bar([0, y + 0.09, z], [0, y + 0.24, z], 0.045, F.white, 6); } if (rng.next() < 0.45) { k.bar([0.42, H - 3.4, 0], [0.42, H - 2.4, 0], 0.3, tint(F.galv, 0x8f9596), 10); k.box(0.5, 0.1, 0.5, 0.3, H - 3.5, 0, F.galv); } for (let y = 2; y < H - 3; y += 0.45) tiny.box(0.3, 0.025, 0.025, 0, y, 0.12, F.galv); k.box(0.4, 0.6, 0.02, 0, 1.5, 0.19, tint(F.white, 0xd8b81a));
    if (old) { const P = (e: NonNullable<typeof old>, y: number, z: number) => ({ x: e.x + Math.sin(e.yaw) * z, y: e.y + y, z: e.z + Math.cos(e.yaw) * z }); for (const [y, z, sag, r] of [[H - 0.26, -1, 0.45, 0.012], [H - 0.26, 0, 0.5, 0.012], [H - 0.26, 1, 0.42, 0.012], [H - 1.26, 0.8, 0.6, 0.016], [H - 3.6, 0.1, 0.75, 0.035], [H - 4, 0.1, 0.95, 0.026]]) { const a = P(old, y, z), c = P(q, y, z); let e = a; for (let s = 1; s <= 5; s++) { const f = s / 5, g = { x: a.x + (c.x - a.x) * f, y: a.y + (c.y - a.y) * f - sag * 4 * f * (1 - f), z: a.z + (c.z - a.z) * f }; wire(S, e, g, r); e = g; } } }
    for (let s = 0; s < 2; s++) { const x = rng.range(-6, 6), y = rng.range(5.5, 8.5), c = Math.cos(q.yaw), e = Math.sin(q.yaw); wire(S, { x: q.x, y: q.y + H - 3.6 + s * 0.3, z: q.z }, { x: q.x + x * c - 0.6 * e, y: q.y + y, z: q.z - x * e - 0.6 * c }, 0.014); } old = q;
  }
}
/** Two posts and what is needed to reach across the road from the left wall to the right one. */
function across(S: Stage, i: number) { const t = S.t, P = plan(S), j = wrap(i, t.n), L = t.barL[j] + P.L.off[j] + 1.1, R = t.barR[j] + P.R.off[j] + 1.1, p = S.place(i, (L - R) / 2); return { ...p, y: Math.max(t.heightAt(j, t.barL[j]), t.heightAt(j, -t.barR[j])), half: (L + R) / 2, back: p.yaw + Math.PI, j }; }

function signs(S: Stage, i: number, pic: number) {
  const a = across(S, i), k = yard(S).kit(a.x, a.y, a.z, a.back), st = tint(F.galv, 0x9aa0a3), h = 6.2; for (const x of [-a.half, a.half]) k.bar([x, -0.6, 0], [x, h + 2.2, 0], 0.16, st, 9, 0.12); for (const y of [h + 0.5, h + 1.9]) k.bar([-a.half, y, 0], [a.half, y, 0], 0.09, st, 7); for (let q = -8; q < 8; q++) { const x = (q * a.half) / 8, e = a.half / 8; k.bar([x, h + (q & 1 ? 0.5 : 1.9), 0], [x + e, h + (q & 1 ? 1.9 : 0.5), 0], 0.035, st); }
  const f = fin(0xffffff, 0.4, 0, { glow: S.time === 'night' ? 0.9 : 0, dirt: 0.25 }); for (const [x, p] of [[-a.half * 0.42, pic], [a.half * 0.42, 1 - pic]]) { k.box(4.7, 2.4, 0.08, x, h, 0.2, st); k.panel(4.6, 2.3, x, h + 0.05, 0.25, f, ROADSIGN(p)); } for (const x of [-a.half * 0.42, a.half * 0.42]) for (const e of [-1.2, 1.2]) k.box(0.5, 0.1, 0.24, x + e, h - 0.12, 0.8, F.dark);
}
/** Lights on arms from both sides: green all night, for the race goes through. */
function signals(S: Stage, i: number, night: boolean) {
  const a = across(S, i), st = tint(F.galv, 0x8b9194); for (const sg of [1, -1]) for (const face of [a.back, a.yaw]) {
    const k = yard(S).kit(a.x, a.y, a.z, face), x = sg * a.half, m = sg * Math.max(a.half - 5.5, 1.5), h = 5.9; if (face === a.back) { k.bar([x, -0.6, 0], [x, h + 0.9, 0], 0.13, st, 8, 0.09); k.bar([x, h + 0.7, 0], [m - sg * 0.8, h + 0.95, 0], 0.06, st, 6); k.box(0.4, 0.9, 0.3, x, 1.2, 0.2, F.galv); }
    k.box(1.35, 0.46, 0.2, m, h + 0.3, 0.12, tint(F.white, 0xb9bdbc)); [0x18e0a0, 0xffb010, 0xff2410].forEach((c, q) => { const u = m + (q - 1) * 0.42; k.bar([u, h + 0.53, 0.22], [u, h + 0.53, 0.235], 0.155, q ? fin(new THREE.Color(c).multiplyScalar(0.12), 0.2) : fin(c, 0.2, 0, { glow: night ? 14 : 5, dirt: 0 }), 12); k.box(0.36, 0.02, 0.24, u, h + 0.7, 0.33, F.dark); });
    if (night) { const s = Math.sin(face), c = Math.cos(face); glow(S, { x: a.x + (m - 0.42) * c + 0.4 * s, y: a.y + h + 0.53, z: a.z - (m - 0.42) * s + 0.4 * c, color: 0x30ffb0, power: 0.9, size: 0.2, halo: 1.6, i: a.j }); }
  }
}
/** Steel footbridge with stair towers, adverts on both sides and people looking down. */
function footbridge(S: Stage, i: number, rng: Rng) {
  const a = across(S, i), k: Kit = yard(S).kit(a.x, a.y, a.z, a.back), W = 3.2, h = 6.3, L = a.half * 2 + 3, st = tint(F.steel, 0x5e7476, { metal: 0.15, dirt: 0.8 }), night = S.time === 'night'; k.box(L, 0.9, W, 0, h - 0.9, 0, st); k.box(L, 0.12, W + 0.5, 0, h, 0, F.concrete); for (let q = 0; q <= 12; q++) for (const z of [-1, 1]) k.box(0.09, 0.9, 0.1, -L / 2 + (q * L) / 12, h - 0.9, z * (W / 2 + 0.03), F.steel);
  for (const z of [-1, 1]) { for (const y of [0.35, 0.7, 1.15]) k.bar([-L / 2, h + y, (z * W) / 2], [L / 2, h + y, (z * W) / 2], 0.03, st, 5); for (let x = -L / 2; x <= L / 2; x += 1.2) k.box(0.05, 1.2, 0.05, x, h, (z * W) / 2, st); k.box(L - 1, 0.08, 0.1, 0, h - 0.98, z * 1.2, fin(0xfff1d8, 0.4, 0, { glow: night ? 7 : 0, dirt: 0 })); }
  const n = Math.floor((L - 3) / 8.4), ad = rng.int(0, ADS_N - 1); for (const face of [a.back, a.yaw]) { const f = yard(S).kit(a.x, a.y, a.z, face); for (let q = 0; q < n; q++) { const x = (q - (n - 1) / 2) * 8.4; f.box(8.3, 1.1, 0.08, x, h + 0.05, W / 2 + 0.1, F.dark); f.panel(8.2, 1.02, x, h + 0.09, W / 2 + 0.15, fin(0xffffff, 0.45, 0, { glow: night ? 1.1 : 0, dirt: 0.3 }), AD((ad + q * 5) % ADS_N)); } }
  k.at(a.x, a.y, a.z, a.back); for (const s of [-1, 1]) { const x = s * (a.half + 0.7); k.box(0.7, h - 0.9, 1.6, x, 0, 0, tint(F.concrete, 0x8f8c85)); for (let q = 0; q < 17; q++) k.box(1.7, 0.09, 0.34, x + s * 1.6, h - (q + 1) * 0.36, -0.6 + q * 0.33, F.concrete); for (const e of [0.75, 2.45]) k.bar([x + s * e, h + 0.7, -0.7], [x + s * e, 0.75, 5], 0.035, st, 5); }
  if (night) for (const z of [-1, 1]) glow(S, { x: a.x + Math.sin(a.yaw) * z * 1.8, y: a.y + h - 1, z: a.z + Math.cos(a.yaw) * z * 1.8, color: 0xfff1d8, power: 0.7, size: 1.6, halo: 3, i: a.j });
}
function cranes(S: Stage, rng: Rng, night: boolean) {
  const t = S.t, Y = yard(S), st = tint(F.steel, 0xb5431c, { metal: 0.1 }), red = fin(0xff1408, 0.4, 0, { glow: night ? 18 : 0, dirt: 0 }); let made = 0; for (let q = 0; q < 200 && made < 4; q++) {
    const i = rng.int(0, t.n - 1), sg = rng.next() < 0.5 ? 1 : -1, p = beside(S, i, sg, rng.range(60, 130)); if (S.clearance(p.x, p.z) < 6) continue; made++; const H = rng.range(62, 84), k = Y.kit(p.x, S.groundY(p.x, p.z), p.z, rng.next() * 6.28, 'flat'); k.truss([0, 0, 0], [0, H, 0], 2.2, st, 2.6, 0.12); k.box(2.4, 2.4, 2.4, 1.6, H, 0, F.white); k.truss([-13, H + 1.6, 0], [46, H + 1.6, 0], 1.7, st, 2.4, 0.1); k.box(4, 3, 2.2, -12, H - 1.2, 0, F.concrete); k.bar([0, H + 2, 0], [0, H + 9, 0], 0.4, st); k.bar([0, H + 9, 0], [32, H + 2.5, 0], 0.06, F.steel); k.bar([0, H + 9, 0], [-12, H + 2.5, 0], 0.06, F.steel); k.bar([27, H + 1, 0], [27, H - 24, 0], 0.05, F.steel); for (const [x, y] of [[0, 9.4], [46, 2.8], [-13, 2.8], [20, 2.8]]) k.box(0.7, 0.7, 0.7, x, H + y, 0, red); for (let x = 4; x < 44; x += 6) k.box(1, 0.2, 0.3, x, H + 0.5, 0, fin(0xf4f8ff, 0.4, 0, { glow: night ? 10 : 0, dirt: 0 })); }
}
/** Suspension bridge on the horizon, strung with lamps. */
function bayBridge(S: Stage, night: boolean) {
  const t = S.t, X = Math.max(...t.x) + 420, z = (Math.min(...t.z) + Math.max(...t.z)) / 2, y = Math.min(...t.y), k = yard(S).kit(X, y, z, Math.PI / 2, 'flat'), st = tint(F.white, 0xb9c2c6), lamp = (c: number, g: number) => fin(c, 0.4, 0, { glow: night ? g : 0, dirt: 0 }), T = 260, H = 118, D = 38;
  for (const s of [-1, 1]) { for (const e of [-1, 1]) k.box(5, H, 5, s * T, 0, e * 11, st); for (const h of [D + 6, 78, H - 4]) k.box(4, 5, 22, s * T, h, 0, st); for (const e of [-1, 1]) for (const h of [40, 80, H]) k.box(1.4, 1.4, 1.4, s * T, h, e * 11 + 3, lamp(0xff1a0a, 20)); }
  k.box(1100, 3.4, 24, 0, D, 0, tint(F.steel, 0x6a7276)); const cable = (x: number) => (Math.abs(x) < T ? D + 6 + (H - D - 8) * (x / T) ** 2 : D + 6 + (H - D - 8) * Math.max(0, 1 - (Math.abs(x) - T) / 250) ** 1.3);
  for (const e of [-11, 11]) for (let x = -500; x < 500; x += 20) { k.bar([x, cable(x), e], [x + 20, cable(x + 20), e], 0.55, st, 3); k.bar([x, cable(x), e], [x, D + 3, e], 0.14, st, 3); if (e > 0) k.box(1, 1, 1, x, cable(x) + 0.8, e, lamp(0x9fe0ff, 16)); k.box(1.2, 0.7, 1.2, x, D + 9, e, lamp(0xffc98a, 22)); }
}
