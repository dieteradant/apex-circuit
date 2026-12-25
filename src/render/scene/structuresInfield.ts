import { clamp, Rng } from '../../core/math';
import { park } from './structuresCars';
import { person } from './structuresCrowd';
import { flag } from './structuresFlags';
import { F, fin, occupy, tint, yard } from './structuresKit';
import { camper, gazebo, PAINT, site } from './structuresPaddock';
import { TEAM_COL, tent, truck } from './structuresPit';
import { RIBBED } from './structuresPrints';
import { AD, ADS_N, SHUTTER as ROLLER, SIGN, TEAMS_N } from './structuresSheet';
import type { Stage } from './stage';

type Site = { x: number; y: number; z: number; yaw: number };
/** What fills the land beside and inside a circuit on a race weekend: overflow paddocks, hospitality tents, camping fields, the circuit's own sheds. */
export function infield(S: Stage) {
  const t = S.t, oval = t.def.scenery === 'speedway', q = S.q.level; if (S.theme.cliff || S.theme.city || S.theme.sea !== undefined) return;
  // The inside of the lap is on the left where it runs anticlockwise
  let area = 0; for (let i = 0, j = t.n - 1; i < t.n; j = i++) area += t.z[j] * t.x[i] - t.x[j] * t.z[i]; const inner = area * (t.lx[0] * t.tz[0] - t.lz[0] * t.tx[0]) > 0 ? 1 : -1, all = Math.round(oval ? 20 : clamp(t.length / 260, 7, 26)), want = Math.round(all * [0.35, 0.6, 1][q]), used: [number, number][] = [];
  for (let k = 0, made = 0; k < 700 && made < all; k++) {
    const rng = new Rng(`${t.def.id}infield${k}`), kind = (made + (oval ? 0 : 1)) % 4, [w, l] = [[36, 22], [30, 13], [40, 24], [30, 17]][kind], i = rng.int(0, t.n - 1), sg = rng.next() < (oval ? 0.85 : 0.6) ? inner : -inner, p = site(S, i, sg, l / 2 + rng.range(9, oval ? 60 : 34), w, l, 5, 1.5);
    if (!p || used.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 75)) continue; used.push([p.x, p.z]); occupy(S, p.x, p.z, p.yaw, w + 3, l + 3); if (made++ < want) [paddock, lounge, camping, sheds][kind](S, p, rng, w, l); // the ground of the others stays free
  }
}
/** The same spot further along x and z of the site, standing on the ground there. */
const on = (S: Stage, p: Site, x: number, z: number, turn = 0): Site => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), wx = p.x + x * c + z * s, wz = p.z - x * s + z * c; return { x: wx, y: S.groundY(wx, wz), z: wz, yaw: p.yaw + turn }; };
const kit = (S: Stage, q: Site, kind: 'big' | 'near' | 'small' | 'flat' = 'near') => yard(S).kit(q.x, q.y, q.z, q.yaw, kind);
/** Hard standing that follows the land. */
function pad(S: Stage, p: Site, w: number, l: number, hex: number) {
  const k = kit(S, p, 'flat'), f = fin(hex, 0.95, 0, { dirt: 0.8 }), nx = Math.ceil(w / 5), nz = Math.ceil(l / 5), P = (i: number, j: number): [number, number, number] => { const x = (i / nx - 0.5) * w, z = (j / nz - 0.5) * l; return [x, on(S, p, x, z).y - p.y + (i % nx && j % nz ? 0.09 : -0.1), z]; }; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.quad(P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j), f);
}
/** People talking in a ring. */
function chat(S: Stage, p: Site, x: number, z: number, n: number, rng: Rng, top?: number) { const a0 = rng.next() * 6; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.28 + rng.range(-0.3, 0.3), r = 0.45 + n * 0.07; person(S, on(S, p, x + Math.sin(a) * r, z + Math.cos(a) * r, a + Math.PI), 0, 0.08, 0, 'stand', top, top && 0x1a1c20); } }
const row = (S: Stage, p: Site, x: number, z: number, n: number, rng: Rng) => { for (let i = 0; i < n; i++) if (rng.next() < 0.85) park(S, on(S, p, x + i * 2.7, z + rng.range(-0.3, 0.3)), 0, 0.1, 0, rng.next() < 0.5 ? 0 : Math.PI, rng.int(0, 9) % 4, rng.pick(PAINT)); };

function paddock(S: Stage, p: Site, rng: Rng, w: number, l: number) {
  pad(S, p, w, l, 0x5c5a55); const first = rng.int(0, TEAMS_N - 1); for (let i = 0; i < 3; i++) { const x = -w / 2 + 6 + i * 11.4, team = (first + i * 3) % TEAMS_N, col = TEAM_COL[team], q = on(S, p, x, -1.5); truck(kit(S, q, 'big'), team, 0); if (i < 2 || rng.next() < 0.5) { tent(kit(S, on(S, p, x + 5, 3)), 0, 2.4, col); tent(kit(S, on(S, p, x + 5, -2.4)), 0, 2.4, col); chat(S, p, x + 5, 5.6, rng.int(3, 5), rng, rng.next() < 0.7 ? col : undefined); } flag(S, q.x, q.y + 4.2, q.z, 3.2, col); }
  row(S, p, w / 2 - 3 - 2.7 * 2, -6, 3, rng);
}
/** A long white hall of canvas with glass sides, a terrace in front. */
function lounge(S: Stage, p: Site, rng: Rng, w: number, l: number) {
  pad(S, p, w, l, 0x77746d); const W = w - 6, D = 7, H = 3, k = kit(S, p, 'big'), cloth = fin(0xdcdcd6, 0.8, 0, { dirt: 0.35 }), glass = fin(0x10161a, 0.07, 0.25, { dirt: 0.15 }), z0 = -l / 2 + 1, z1 = z0 + D, ad = rng.int(0, ADS_N - 1), n = Math.round(W / 4), b = W / n, y = H + 1.9;
  k.box(W, 0.35, D, 0, -0.1, (z0 + z1) / 2, F.concrete); k.box(W - 0.2, H - 0.2, D - 0.3, 0, 0.2, (z0 + z1) / 2, glass); for (let i = 0; i <= n; i++) for (const z of [z0, z1]) k.box(0.14, H, 0.14, -W / 2 + i * b, 0, z, F.alu); k.box(W, 0.12, 0.08, 0, 1.15, z1, F.alu);
  for (let i = 0; i < n; i++) { const a = -W / 2 + i * b, c = a + b, m = (z0 + z1) / 2; k.quad([a, H, z1 + 0.3], [c, H, z1 + 0.3], [c, y, m], [a, y, m], cloth); k.quad([c, H, z0 - 0.3], [a, H, z0 - 0.3], [a, y, m], [c, y, m], cloth); } for (const e of [-1, 1]) { const x = (e * W) / 2, a: [number, number, number] = [x, H, z1 + 0.3], c: [number, number, number] = [x, H, z0 - 0.3], d: [number, number, number] = [x, y, (z0 + z1) / 2]; if (e > 0) k.quad(a, c, d, d, cloth); else k.quad(c, a, d, d, cloth); }
  k.box(W, 0.55, 0.06, 0, H - 0.3, z1 + 0.32, cloth); for (const x of [-W / 4, W / 4]) k.panel(4.4, 0.55, x, H - 0.3, z1 + 0.36, fin(0xffffff, 0.6, 0, { dirt: 0.2 }), AD(ad));
  const g = kit(S, p); for (let i = 0; i < 5; i++) { const x = (i - 2) * 4.6, z = z1 + 3; g.bar([x, 0, z], [x, 1.05, z], 0.03, F.alu, 5); g.bar([x, 1.05, z], [x, 1.09, z], 0.36, F.white, 10); if (i % 2) { g.bar([x, 1.05, z], [x, 2.5, z], 0.025, F.alu, 4); for (let e = 0; e < 8; e++) { const a = (e / 8) * 6.283, c = ((e + 1) / 8) * 6.283; g.quad([x + Math.cos(c) * 1.4, 2.25, z + Math.sin(c) * 1.4], [x + Math.cos(a) * 1.4, 2.25, z + Math.sin(a) * 1.4], [x, 2.7, z], [x, 2.7, z], cloth); } } chat(S, p, x, z, rng.int(3, 6), rng); }
  for (const x of [-W / 2 - 1.5, W / 2 + 1.5]) { const f = on(S, p, x, z1 + 1); flag(S, f.x, f.y, f.z, 6, rng.pick([0xa3161a, 0x1b4a93, 0x1d5b48, 0xdadad4])); }
}
function camping(S: Stage, p: Site, rng: Rng, w: number, l: number) {
  for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) { const x = -w / 2 + 5 + i * 7.6, z = l / 2 - 6 - r * 11, q = on(S, p, x, z, rng.range(-0.12, 0.12)); q.y += 0.03; if (rng.next() < 0.55) camper(kit(S, q), 0, 0, rng); else park(S, q, 0, 0, 0, 0, rng.int(0, 3), rng.pick(PAINT)); const col = rng.pick([0xa3161a, 0x1b4a93, 0x1d5b48, 0xd6950c, 0x2a2d31]); if (rng.next() < 0.75) { gazebo(kit(S, on(S, p, x + 3.4, z)), 0, 0, 1.45, col); if (rng.next() < 0.7) chat(S, p, x + 3.4, z + 0.8, rng.int(3, 5), rng); } if (rng.next() < 0.3) { const f = on(S, p, x + 2, z - 2.6); flag(S, f.x, f.y, f.z, 5.5, col); } }
}
/** Workshop of the circuit: ribbed sheds with roller doors, containers, spare barriers. */
function sheds(S: Stage, p: Site, rng: Rng, w: number, l: number) {
  pad(S, p, w, l, 0x66625a); const k = kit(S, p, 'big'), wall = tint(F.white, rng.pick([0x8f979b, 0x7d8a80, 0xa79f90]), { rough: 0.55, dirt: 0.7 }), W = 16, D = 8, H = 4.4, x0 = -w / 2 + W / 2 + 1, z = -l / 2 + D / 2 + 1, n = 4;
  k.box(W, H + 0.6, D, x0, -0.6, z, wall); for (let i = 0; i < n; i++) { const x = x0 - W / 2 + (i + 0.5) * (W / n); k.panel(W / n, H, x, 0, z + D / 2 + 0.02, wall, RIBBED); if (i < 3) k.panel(3.1, 3.4, x, 0.05, z + D / 2 + 0.05, fin(0xb4b8ba, 0.5, 0.3, { dirt: 0.6 }), ROLLER); } k.quad([x0 - W / 2 - 0.3, H, z + D / 2 + 0.5], [x0 + W / 2 + 0.3, H, z + D / 2 + 0.5], [x0 + W / 2 + 0.3, H + 1.3, z], [x0 - W / 2 - 0.3, H + 1.3, z], tint(F.galv, 0x8b9194)); k.quad([x0 + W / 2 + 0.3, H, z - D / 2 - 0.5], [x0 - W / 2 - 0.3, H, z - D / 2 - 0.5], [x0 - W / 2 - 0.3, H + 1.3, z], [x0 + W / 2 + 0.3, H + 1.3, z], tint(F.galv, 0x8b9194)); k.panel(0.8, 0.8, x0 + W / 2 - 1, 1.6, z + D / 2 + 0.06, F.white, SIGN(6));
  for (let i = 0; i < 2; i++) { const c = tint(F.white, rng.pick([0x7a2e1e, 0x2c4d63, 0x47584a, 0x8b8578]), { rough: 0.55, dirt: 0.85 }), x = x0 + W / 2 + 4, y = i * 2.6; k.box(6, 2.55, 2.4, x + i * 0.3, y, z - 1, c); k.panel(6, 2.5, x + i * 0.3, y, z + 0.22, c, RIBBED); }
  const g = kit(S, p); for (let i = 0; i < 5; i++) for (let r = 0; r < 4 - (i % 3); r++) g.box(2.4, 0.16, 1, x0 + W / 2 + 1.8 + i * 0.12 + (i % 2) * 2.7, r * 0.18, z + 4.4 + (i >> 1) * 1.2, r % 2 ? F.wood : F.galv); for (let i = 0; i < 9; i++) for (let r = 0; r < 2 + (i % 3); r++) g.bar([x0 - W / 2 + 0.6 + (i % 5) * 0.72, r * 0.22, z + D / 2 + 3.6 + (i > 4 ? 0.7 : 0)], [x0 - W / 2 + 0.6 + (i % 5) * 0.72, r * 0.22 + 0.21, z + D / 2 + 3.6 + (i > 4 ? 0.7 : 0)], 0.33, F.rubber, 9);
  row(S, p, x0 - 2, z + D / 2 + 3.4, 3, rng); chat(S, p, x0 + 7.4, z + D / 2 + 2, 3, rng, 0xb8480a);
}
