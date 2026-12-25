import { loopDelta, Rng, wrap } from '../../core/math';
import { plan } from './structuresBarriers';
import { person } from './structuresCrowd';
import { beside, F, fin, occupy, tint, vergeY, yard } from './structuresKit';
import { CAST, FANS, FANS_N, RIBBED } from './structuresPrints';
import { AD, ADS_N, SCREEN } from './structuresSheet';
import { flag } from './structuresFlags';
import { addLamp } from './structuresLamps';
import type { Stage } from './stage';

const TREAD = 0.82, RISE = 0.43, M = 38;
/** Grandstands beside the straights, the largest opposite the pits, each with a big screen across the road; and people on the banks. */
export function grandstands(S: Stage) {
  const t = S.t, P = plan(S), rng = new Rng(t.def.id + 'stand'), used: number[] = []; let made = 0; const spots = [6, ...Array.from({ length: 170 }, (_, k) => (k % 2 && P.corners.length ? wrap(rng.pick(P.corners).apex + rng.int(-28, 40), t.n) : rng.int(0, t.n - 1)))], proper = !S.theme.cliff && S.theme.sea === undefined && S.theme.trees < 2000;
  for (const i of spots) {
    if (made >= S.theme.stands) break; const sg = (made === 0 ? -t.pit.side : rng.next() < 0.5 ? 1 : -1) as 1 | -1; if (made > 0 && t.inPitRange(i) && sg === t.pit.side) continue; if (used.some((u) => Math.abs(loopDelta(u, i, t.n)) * t.ds < 105) || Math.abs(t.kappa[i]) > (made ? 0.011 : 0.006)) continue;
    const roof = proper && (made === 0 || rng.next() < 0.55), rows = made === 0 && proper ? 15 : proper ? rng.int(9, 13) : 7; let len = roof ? (made === 0 ? 3 : rng.int(1, 2)) : 1; const dep = rows * TREAD + 2.2;
    const room = (l: number) => { const p = beside(S, i, sg, 3.4 + dep / 2), c = Math.cos(p.yaw), s = Math.sin(p.yaw); for (let x = -(l * M) / 2; x <= (l * M) / 2; x += 9) for (const z of [-dep / 2, 0, dep / 2]) if (S.clearance(p.x + x * c + z * s, p.z - x * s + z * c) < 0.9) return false; return true; }; while (len && !room(len)) len--; if (!len) continue; const D = sg > 0 ? P.L : P.R; if (D.off[i]) continue;
    const at = beside(S, i, sg, 3.4), road = t.heightAt(at.j, sg * (sg > 0 ? t.barL[at.j] : t.barR[at.j])); if (Math.abs(vergeY(S, at.j, sg, dep) - road) > 3.2) continue; used.push(i); made++; const p = { ...at, y: road }; occupy(S, p.x - (Math.sin(p.yaw) * dep) / 2, p.z - (Math.cos(p.yaw) * dep) / 2, p.yaw, len * M + 3, dep + 4);
    stand(S, p, len, rows, roof, made + t.def.id.length, new Rng(t.def.id + 'seats' + made)); // its own dice: how many seats are filled depends on the quality level, where the next stand goes must not
    if (S.theme.stands > 1 && proper) { const i2 = wrap(i + Math.round((len * M * 0.5 + 10) / t.ds), t.n), q = beside(S, i2, -sg, 5); if (!(t.inPitRange(i2) && -sg === t.pit.side) && S.clearance(q.x, q.z) > 3) { occupy(S, q.x, q.z, q.yaw, 10, 3); screen(S, { ...q, y: q.y }, made % 2); } }
  }
  banks(S, new Rng(t.def.id + 'banks'));
}

function stand(S: Stage, p: { x: number; y: number; z: number; yaw: number }, len: number, rows: number, roof: boolean, look: number, rng: Rng) {
  const Y = yard(S), night = S.time === 'night', y0 = 1.55, dep = rows * TREAD, yT = y0 + rows * RISE, conc = fin(0xa4a19a, 0.88, 0, { dirt: 0.7 }), under = fin(0x77746e, 0.9, 0, { dirt: 0.6, ao: 0.35 }), pal = [[0x1b4a93, 0xc7cdd2], [0xa3161a, 0x34383d], [0xc7cdd2, 0x1d5b48], [0x2a3f57, 0xb3b9be]][look % 4], c = Math.cos(p.yaw), s = Math.sin(p.yaw), bays = 6, bay = M / bays, sheetF = tint(F.white, 0xb9bfc2, { rough: 0.5, metal: 0.25 }), high = S.q.level;
  for (let m = 0; m < len; m++) {
    const x0 = (m - (len - 1) / 2) * M, ox = p.x + x0 * c, oz = p.z - x0 * s, k = Y.kit(ox, p.y, oz, p.yaw), here = { x: ox, y: p.y, z: oz, yaw: p.yaw }, seats = Y.kit(ox, p.y, oz, p.yaw, 'small'), E = M / 2;
    // Terrace: treads, risers, underside, aisles with half steps
    for (let r = 0; r < rows; r++) { const y = y0 + r * RISE, z = -r * TREAD; k.quad([-E, y, z], [E, y, z], [E, y, z - TREAD], [-E, y, z - TREAD], conc); k.quad([-E, y, z - TREAD], [E, y, z - TREAD], [E, y + RISE, z - TREAD], [-E, y + RISE, z - TREAD], { ...conc, ao: 0.75 }); for (const e of [-1, 1]) { const x = e * E; k.box(0.22, RISE + 0.35, TREAD, x, y - 0.35, z - TREAD / 2, conc); } }
    k.quad([E, y0 - 0.15, 0], [-E, y0 - 0.15, 0], [-E, yT - 0.15, -dep], [E, yT - 0.15, -dep], under); for (let b = 0; b < bays; b++) k.box(bay, 1.5, 0.16, -E + (b + 0.5) * bay, 0.1, 0.06, conc, CAST); k.box(M, 0.6, 0.3, 0, -0.5, 0.06, F.concrete); for (let a = 0; a < 4; a++) k.panel(9, 1.12, -E + (a + 0.5) * (M / 4), 0.36, 0.16, fin(0xffffff, 0.5, 0, { glow: night ? 0.22 : 0, dirt: 0.45 }), AD((look * 3 + a + m) % ADS_N));
    if (rng.next() < 0.8) for (let a = rng.int(1, 4); a--;) k.panel(3.4, 0.85, rng.range(-E + 2, E - 2), 1.68, 0.12, fin(0xffffff, 0.85, 0, { dirt: 0.25 }), FANS(rng.int(0, FANS_N - 1)));
    for (const h of [2.05, 2.6]) k.bar([-E, h, 0.06], [E, h, 0.06], 0.025, F.galv, 5); for (let q = 0; q <= 12; q++) k.box(0.045, 1.05, 0.045, -E + (q * M) / 12, 1.55, 0.06, F.galv);
    // Raking beams on columns under the terrace
    for (let b = 0; b <= bays; b++) { const x = -E + b * bay; k.bar([x, y0 - 0.45, -0.3], [x, yT - 0.45, -dep], 0.14, F.steel); for (const f of [0.28, 0.62, 0.97]) k.box(0.28, y0 + f * rows * RISE - 0.4 + 2, 0.28, x, -2, -dep * f, F.steel); if (b < bays && b % 2) k.bar([x, 0, -dep * 0.97], [x + bay, yT - 0.8, -dep * 0.97], 0.05, F.steel); }
    const aisles = [-M / 4, M / 4], A = 0.62; for (const a of aisles) for (let r = 0; r < rows; r++) { k.box(A * 2, RISE / 2, TREAD * 0.45, a, y0 + r * RISE, -r * TREAD - TREAD * 0.775, conc); k.box(A * 2, 0.012, 0.06, a, y0 + (r + 1) * RISE, -(r + 1) * TREAD - 0.03, F.yellow); }
    // Seats, and who sits in them: full in the middle, thinner towards the ends
    const pitch = 0.52, full = [0.35, 0.72, 0.8][high], busy = rng.range(0.75, 1);
    for (let r = 0; r < rows; r++) { const y = y0 + r * RISE, z = -r * TREAD - TREAD + 0.3; if (!high) { for (const [a, b] of [[-E + 0.3, aisles[0] - A], [aisles[0] + A, aisles[1] - A], [aisles[1] + A, E - 0.3]]) k.box(b - a, 0.07, 0.4, (a + b) / 2, y + 0.4, z, fin(pal[0], 0.45)); }
      let gap = 0; for (let x = -E + 0.5; x < E - 0.3; x += pitch) { if (aisles.some((a) => Math.abs(x - a) < A + 0.24)) continue; const sec = x < aisles[0] ? 0 : x < aisles[1] ? 1 : 2, band = Math.abs(((x + 100) % 9.5) - 4.7) < r * 0.32 ? 1 : 0, dice = rng.next(); if (gap) gap--; else if (rng.next() < 0.055) gap = rng.int(2, 7); const taken = !gap && dice < 1.12 * full * busy * (0.62 + 0.38 * Math.cos((x0 + x) / (len * M) * 2.6)) * (r < 1 ? 0.6 : 1);
        if (high) { const f = fin(pal[(band + sec) % 2], 0.42, 0, { dirt: 0.35 }), w = 0.22; seats.quad([x - w, y + 0.41, z - 0.16], [x + w, y + 0.41, z - 0.16], [x + w, y + 0.8, z - 0.23], [x - w, y + 0.8, z - 0.23], f, undefined, [0.6, 1]); if (!taken) { seats.quad([x - w, y + 0.42, z + 0.2], [x + w, y + 0.42, z + 0.2], [x + w, y + 0.4, z - 0.16], [x - w, y + 0.4, z - 0.16], f); seats.quad([x - w, y + 0.34, z + 0.2], [x + w, y + 0.34, z + 0.2], [x + w, y + 0.42, z + 0.2], [x - w, y + 0.42, z + 0.2], f); } }
        if (taken) { const up = rng.next(); person(S, here, x + rng.range(-0.05, 0.05), y, z + (up > 0.9 ? 0.16 : -0.02), up > 0.97 ? 'cheer' : up > 0.92 ? 'stand' : 'sit', undefined, undefined, { crowd: r > 0, ao: roof ? 0.68 + 0.3 * (1 - r / rows) : 1 }); } } }
    if (!roof) { k.box(M, 1.1, 0.06, 0, yT + 0.1, -dep - 0.05, tint(F.galv, 0xa5aaad)); continue; }
    // Back wall of profiled sheet with a gap under the roof, cantilever roof on trusses
    const yB = yT + 3.3, yF = yT + 5.2, zF = 1.8, zB = -dep - 1.7, roofY = (z: number) => yF + ((yB - yF) * (z - zF)) / (zB - zF); for (let b = 0; b < bays * 2; b++) { const f = tint(F.white, pal[0], { rough: 0.5, dirt: 0.55 }), w = bay / 2, x = -E + (b + 0.5) * w; k.panel(w, yT + 1.8, x, 0, -dep - 1.54, f, RIBBED); k.quad([x + w / 2, 0, -dep - 1.66], [x - w / 2, 0, -dep - 1.66], [x - w / 2, yT + 1.8, -dep - 1.66], [x + w / 2, yT + 1.8, -dep - 1.66], f, RIBBED); } k.box(M, 0.3, 0.16, 0, yT + 1.8, -dep - 1.6, F.white); k.quad([-E, yT, -dep], [E, yT, -dep], [E, yT, -dep - 1.6], [-E, yT, -dep - 1.6], conc);
    for (const [up, d] of [[0.14, 1], [0, -1]]) { const a: [number, number, number] = [-E, yF + up, zF], b: [number, number, number] = [E, yF + up, zF], e: [number, number, number] = [E, yB + up, zB], f: [number, number, number] = [-E, yB + up, zB]; if (d > 0) k.quad(a, b, e, f, sheetF); else k.quad(f, e, b, a, { ...sheetF, ao: 0.75, dirt: 0.1 }); } k.box(M, 0.62, 0.12, 0, yF - 0.32, zF, tint(F.white, pal[0], { rough: 0.4 })); for (const e of [-1, 1]) if ((e < 0 && m === 0) || (e > 0 && m === len - 1)) k.bar([e * E, yF, zF], [e * E, yB, zB], 0.14, sheetF);
    for (let q = 1; q < 6; q++) { const z = zF + ((zB - zF) * q) / 6; k.bar([-E, roofY(z) - 0.08, z], [E, roofY(z) - 0.08, z], 0.05, F.steel); }
    for (let b = 0; b <= bays; b += 1) { const x = -E + b * bay, low = (z: number) => roofY(z) - 0.25 - 1.35 * ((zF - z) / (zF - zB)); k.box(0.26, yB + 2, 0.32, x, -2, -dep - 1.25, F.white); k.bar([x, roofY(zF) - 0.2, zF - 0.1], [x, roofY(zB) - 0.2, zB], 0.075, F.white); k.bar([x, low(zF), zF - 0.1], [x, low(zB), zB], 0.06, F.white); const n = 8; for (let q = 0; q < n; q++) { const za = zF - 0.1 + ((zB - zF) * q) / n, zb = zF - 0.1 + ((zB - zF) * (q + 1)) / n; k.bar([x, (q % 2 ? low : roofY)(za) - (q % 2 ? 0 : 0.2), za], [x, (q % 2 ? roofY : low)(zb) - (q % 2 ? 0.2 : 0), zb], 0.032, F.white); } }
    const lit = night || S.time === 'sunset' || S.weather === 'wet'; for (let b = 0; b < bays; b++) for (const z of [-1.5, -dep * 0.55]) k.box(1.5, 0.07, 0.22, -E + (b + 0.5) * bay, roofY(z) - 0.24, z, fin(0xfff1d8, 0.4, 0, { glow: lit ? 9 : 0, dirt: 0 }));
    if (night) for (const q of [-0.25, 0.25]) { const x = q * M, z = -dep / 2; addLamp(S, { x: ox + x * c + z * s, y: p.y + yF, z: oz - x * s + z * c, r: 17, color: 0xffe6c4, power: 1.6 }); }
    // Clad gable ends with a handrail up the slope, and a stair tower behind
    for (const e of [-1, 1]) if ((e < 0 && m === 0) || (e > 0 && m === len - 1)) { const x = e * (E + 0.13), clad = tint(F.white, 0xc4c8c9, { rough: 0.55, dirt: 0.6 }), q: [number, number, number][] = [[x, -1.5, -dep], [x, -1.5, 0], [x, y0 - 0.1, 0], [x, yT - 0.1, -dep]]; if (e > 0) k.quad(q[1], q[0], q[3], q[2], clad, RIBBED); else k.quad(q[0], q[1], q[2], q[3], clad, RIBBED); for (const h of [0.55, 1.05]) k.bar([x - e * 0.13, y0 + h, 0], [x - e * 0.13, yT + h, -dep], 0.025, F.galv, 5); for (let r = 0; r <= rows; r += 2) k.box(0.045, 1.05, 0.045, x - e * 0.13, y0 + r * RISE, -r * TREAD, F.galv); k.box(3, yT + 2.6, 3.2, x + e * 0.4, -1.4, -dep - 3.3, tint(F.concrete, 0xa9a7a1)); k.box(0.05, yT + 1.4, 1.5, x + e * 1.92, 0, -dep - 3.3, fin(0x2a363d, 0.12, 0.2)); }
    // Flags along the back edge of the roof, and at night floodlights along the front one
    for (let b = 0; b <= 3; b++) { const x = -E + 1 + ((M - 2) * b) / 3, z = zB + 0.4; flag(S, ox + x * c + z * s, p.y + yB + 0.1, oz - x * s + z * c, 3.6, [0xa3161a, 0xdadad4, 0x1b4a93, 0xd6950c][(b + m) % 4]); }
    if (night) for (const q of [-0.3, 0, 0.3]) { const x = q * M; k.box(1.7, 0.5, 0.4, x, yF - 0.9, zF + 0.15, F.dark); k.quad([x - 0.78, yF - 0.86, zF + 0.36], [x + 0.78, yF - 0.86, zF + 0.36], [x + 0.78, yF - 0.45, zF + 0.355], [x - 0.78, yF - 0.45, zF + 0.355], fin(0xf2f4ff, 0.2, 0, { glow: 18, dirt: 0 })); if (!q) addLamp(S, { x: ox + 15 * s, y: p.y + yF, z: oz + 15 * c, r: 30, color: 0xf1f4ff, power: 1.5 }); }
  }
}

/** Big screen on a trussed frame, showing the order or the leader. */
function screen(S: Stage, p: { x: number; y: number; z: number; yaw: number }, pic: number) {
  const k = yard(S).kit(p.x, p.y, p.z, p.yaw), day = S.time === 'noon' ? 2.2 : S.time === 'night' ? 0.5 : 1.1; for (const x of [-3.4, 3.4]) { k.truss([x, -0.8, -0.5], [x, 7.4, -0.5], 0.5, F.steel, 0.8, 0.04); k.bar([x, 5, -0.7], [x, -0.8, -3], 0.05, F.steel); } k.box(8.4, 4.3, 0.4, 0, 3.1, 0, F.black); k.panel(8, 4, 0, 3.25, 0.21, fin(0xffffff, 0.35, 0, { glow: day, dirt: 0 }), SCREEN(pic)); k.box(8.4, 0.9, 0.12, 0, 7.45, 0.05, F.white, AD(pic * 3 + 2));
}

/** Groups who came on foot and stand together behind the rail, close enough to touch. */
function banks(S: Stage, rng: Rng) {
  const t = S.t, P = plan(S), want = S.theme.city ? 0 : [10, 26, 38][S.q.level]; let n = 0;
  for (let k = 0; k < want * 6 && n < want; k++) {
    const c = rng.pick(P.corners.length ? P.corners.map((q) => q.apex) : [0]), i = wrap(c + rng.int(-70, 60), t.n), sg = rng.next() < 0.5 ? 1 : -1, D = sg > 0 ? P.L : P.R; if ((t.inPitRange(i) && sg === t.pit.side) || D.off[i]) continue; const q = beside(S, i, sg, rng.range(2.2, 3.4)); if (S.clearance(q.x, q.z) < 1.9 || Math.abs(q.y - t.heightAt(i, sg * (sg > 0 ? t.barL[i] : t.barR[i]))) > 1.9) continue;
    const feet: [number, number, number][] = [], c2 = Math.cos(q.yaw), s2 = Math.sin(q.yaw); for (let g = 0, x = 0, G = rng.int(5, 13); g < G; g++) { x += rng.next() < 0.14 ? rng.range(1, 1.6) : rng.range(0.38, 0.62); const z = (g % 2 ? -0.62 : 0) + rng.range(-0.16, 0.16), wx = q.x + (x - G * 0.27) * c2 + z * s2, wz = q.z - (x - G * 0.27) * s2 + z * c2, y = S.footing(wx, wz, i); if (S.clearance(wx, wz) > 1 && [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([a, b]) => Math.abs(S.footing(wx + a, wz + b, i) - y) < 0.3)) feet.push([x - G * 0.27, y, z]); }
    if (feet.length < 4) continue; n++; for (const [x, y, z] of feet) person(S, { ...q, y }, x, -0.03, z, rng.next() < 0.08 ? 'cheer' : 'stand');
  }
}
