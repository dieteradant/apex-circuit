import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/math';
import { CELL, badgeCell } from './carAtlas';
import { Mesh, type Stuff } from './carMesh';
import type { V3 } from './carShape';
import { keep } from './texgen';

export const WHEEL_STYLES = ['Five spoke', 'Rally eight', 'Twin six', 'Cross mesh', 'Star seven', 'Split ten', 'Dish and cap', 'Aero disc', 'Centre lock'];
const RUBBER: Stuff = { c: 0x565350, r: 0.9, m: 0, tex: 1 }, SILVER: Stuff = { c: 0xc9cccf, r: 0.24, m: 0.8 }, GUN: Stuff = { c: 0x6c7076, r: 0.26, m: 0.75 }, PIANO: Stuff = { c: 0x141517, r: 0.12, m: 0 }, BLACK: Stuff = { c: 0x26282b, r: 0.28, m: 0.35 }, BARREL: Stuff = { c: 0x5c5751, r: 0.5, m: 0.5, ao: 0.25 }, STEEL: Stuff = { c: 0xa9a7a3, r: 0.4, m: 0.75, tex: 1, ao: 0.6 }, CAST: Stuff = { c: 0x4a4a4b, r: 0.6, m: 0.5, ao: 0.4 }, CHROME: Stuff = { c: 0xd6d9dc, r: 0.09, m: 1 };
/** Rim radius as a share of the tyre's, finish, and how deep the spokes are dished. */
const STYLE: { rim: number; fin: Stuff; dish: number }[] = [{ rim: 0.7, fin: SILVER, dish: 0.03 }, { rim: 0.66, fin: { c: 0xd9dad6, r: 0.4, m: 0.1 }, dish: 0.012 }, { rim: 0.7, fin: SILVER, dish: 0.03 }, { rim: 0.69, fin: { c: 0xcfae62, r: 0.32, m: 0.5 }, dish: 0.05 }, { rim: 0.69, fin: SILVER, dish: 0.034 }, { rim: 0.76, fin: GUN, dish: 0.034 }, { rim: 0.62, fin: SILVER, dish: 0 }, { rim: 0.77, fin: GUN, dish: 0.026 }, { rim: 0.73, fin: BLACK, dish: 0.045 }];
export interface WheelGeo { /** tyre, rim and spokes; turns */ sharp: THREE.BufferGeometry; caliper: THREE.BufferGeometry; /** round parts and caliper, for fast running */ still: THREE.BufferGeometry; /** disc for the spokes smeared by speed */ smear: THREE.BufferGeometry; far: THREE.BufferGeometry }
/** Rework what was added to `m` since vertex `b`, ring by ring (nv points each): how much road dust lies on it, and how much light reaches it. */
function wear(m: Mesh, b: number, nv: number, dust: (j: number, i: number) => number, open: (j: number, i: number) => number = () => 1) { for (let v = b; v < m.count; v++) { const j = (v - b) % nv, i = Math.floor((v - b) / nv), d = clamp(dust(j, i), 0, 1); for (let q = 0; q < 3; q++) m.col[v * 4 + q] = Math.sqrt(lerp((m.col[v * 4 + q] / 255) ** 2, DUST[q], d)) * 255; m.col[v * 4 + 3] *= open(j, i); } }
const DUST = [0.2, 0.178, 0.15], cache = new Map<string, WheelGeo>(), seq = (n: number) => Array.from({ length: n }, (_, i) => i / (n - 1));

/** Spokes, hub and badge. r: rim radius, h: half the wheel's width. */
function spokes(m: Mesh, style: number, r: number, h: number, maker: string, caliper: number, seg: number) {
  const st = STYLE[style] ?? STYLE[0], X: V3 = [1, 0, 0], O: V3 = [0, 0, 0], face = h * 0.8, F = st.fin;
  /** One spoke from hub to rim: a bar with chamfered edges. a: angle, off: sideways shift at the rim, wi, wo: widths. */
  const spoke = (m: Mesh, a: number, wi: number, wo: number, o: { off?: number; offIn?: number; deep?: number; dish?: number; from?: number; n?: number; ch?: number } = {}) => {
    const n = o.n ?? 6, from = o.from ?? 0.12, ch = o.ch ?? 0.005, deep = o.deep ?? 0.03, dish = o.dish ?? st.dish, ca = Math.cos(a), sa = Math.sin(a), sec = seq(n).map((f) => { const rr = r * lerp(from, 0.972, f), ww = (lerp(wi, wo, f) * r) / 2, cx = lerp(o.offIn ?? 0, o.off ?? 0, f) * r, x = face - dish * (1 - smoothstep(0, 1, f)) * 1 - dish * 0.5 * Math.sin(f * Math.PI), P = (t: number, d: number): V3 => { const z = cx + t; return [x - d, rr * ca - z * sa, rr * sa + z * ca]; }; return [P(-ww, deep), P(-ww, ch), P(-ww + ch, 0), P(ww - ch, 0), P(ww, ch), P(ww, deep)]; });
    for (let k = 0; k < 5; k++) m.grid(n, 2, (i, j) => sec[i][k + j]);
  };
  const ring = (n: number, f: (a: number) => void) => { for (let i = 0; i < n; i++) f((i / n) * Math.PI * 2); };
  m.use(F);
  switch (style) {
    case 0: ring(5, (a) => { spoke(m, a, 0.36, 0.25, { deep: 0.035 }); m.use({ ...F, c: 0x2a2c2f }); spoke(m, a, 0.02, 0.09, { deep: 0.01, dish: st.dish + 0.0015, from: 0.4, ch: 0.002, n: 4 }); m.use(F); }); break;
    case 1: ring(8, (a) => spoke(m, a, 0.17, 0.15, { deep: 0.032 })); break;
    case 2: ring(6, (a) => { spoke(m, a, 0.1, 0.085, { off: 0.13, offIn: 0.075 }); spoke(m, a, 0.1, 0.085, { off: -0.13, offIn: -0.075 }); }); break;
    case 3: ring(16, (a) => { spoke(m, a, 0.045, 0.035, { off: 0.3, deep: 0.016, ch: 0.003 }); spoke(m, a, 0.045, 0.035, { off: -0.3, deep: 0.016, ch: 0.003, dish: st.dish + 0.002 }); }); break;
    case 4: ring(7, (a) => spoke(m, a, 0.24, 0.12, { deep: 0.034 })); break;
    case 5: ring(5, (a) => { spoke(m, a, 0.12, 0.07, { off: 0.2, offIn: 0.08, deep: 0.036 }); spoke(m, a, 0.12, 0.07, { off: -0.2, offIn: -0.08, deep: 0.036 }); }); break;
    case 6: m.use({ ...F, c: 0xa2a6aa }); m.turned([[r * 0.32, face * 0.86], [r * 0.4, face * 0.52], [r * 0.62, face * 0.4], [r * 0.8, face * 0.62], [r * 0.94, face * 0.72]], O, X, seg, undefined, true); m.use({ c: 0x101113, r: 0.9, m: 0, ao: 0.2 }); ring(10, (a) => m.turned([[0.001, 0.0035], [r * 0.055, 0.0035], [r * 0.055, 0]], [face * 0.5, Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72], [1, 0.34 * Math.cos(a + Math.PI), 0.34 * Math.sin(a + Math.PI)], 8, undefined, true)); m.use(CHROME); m.turned([[0.001, face * 1.06], [r * 0.14, face * 1.04], [r * 0.25, face * 0.97], [r * 0.32, face * 0.84]], O, X, seg, undefined, true); break;
    case 7: ring(5, (a) => { m.use(PIANO); spoke(m, a, 0.2, 0.42, { deep: 0.034, from: 0.16 }); m.use(SILVER); for (const q of [1, -1]) spoke(m, a, 0.045, 0.05, { offIn: 0.085 * q, off: 0.185 * q, deep: 0.012, dish: st.dish - 0.004, from: 0.2, ch: 0.003 }); m.use(PIANO); spoke(m, a + Math.PI / 5, 0.03, 0.3, { deep: 0.02, dish: st.dish + 0.01, from: 0.7, n: 4 }); }); break; // machined edges on gloss black, with small blades between them
    default: ring(6, (a) => { spoke(m, a, 0.1, 0.07, { off: 0.12, offIn: 0.05, deep: 0.04 }); spoke(m, a, 0.1, 0.07, { off: -0.12, offIn: -0.05, deep: 0.04 }); });
  }
  if (style === 6) return; const hub = face - st.dish * 1;
  m.use(F); m.turned([[0.001, hub + 0.004], [r * 0.15, hub + 0.004], [r * 0.24, hub - 0.004], [r * 0.27, hub - 0.03]], O, X, 20, undefined, true);
  if (style === 8) { m.use({ c: caliper, r: 0.35, m: 0.6 }); m.turned([[0.001, hub + 0.03], [r * 0.085, hub + 0.03], [r * 0.11, hub + 0.02], [r * 0.12, hub]], O, X, 6, undefined, true); return; }
  m.use({ c: 0x232427, r: 0.4, m: 0.6 }); ring(5, (a) => m.turned([[0.001, 0.012], [0.0075, 0.011], [0.009, 0]], [hub, Math.cos(a + 0.3) * r * 0.19, Math.sin(a + 0.3) * r * 0.19], X, 6, undefined, true));
  const [bu0, bv0, bu1, bv1] = badgeCell(maker), q = r * 0.115; m.use({ c: 0xffffff, r: 0.3, m: 0.3, tex: 1 }); m.fan(Array.from({ length: 16 }, (_, i) => { const t = (i / 16) * Math.PI * 2; return [hub + 0.008, Math.cos(t) * q, Math.sin(t) * q] as V3; }), (p) => [lerp(bu0, bu1, 0.5 - p[2] / q / 2), lerp(bv0, bv1, 0.5 - p[1] / q / 2)]);
}
/** Wheel geometry with the axle along x and the outer face at +x. R: tyre radius, w: tyre width, slick: racing tyre. */
export function wheelGeometry(style: number, R: number, w: number, maker: string, caliper: number, slick: boolean): WheelGeo {
  const key = [style, R.toFixed(3), w.toFixed(3), maker, caliper, slick].join('|'), hit = cache.get(key); if (hit) return hit; const st = STYLE[style] ?? STYLE[0], r = R * st.rim, h = w / 2, X: V3 = [1, 0, 0], O: V3 = [0, 0, 0], face = h * 0.8;
  /** How the tyre is drawn: whole, in rapid motion (one clean slice of the picture drawn all the way round, so lettering and cuts blur into plain rings) or simple, for far away. */
  const tyre = (m: Mesh, seg: number, look: 'fine' | 'fast' | 'far') => {
    const fine = look !== 'far', q = Math.min((R - r) * 0.36, h * 0.3), wall: [number, number][] = fine ? [[r * 0.985, h * 0.8], [r * 1.01, h * 0.93], [r * 1.045, h * 0.985], [r * 1.07, h * 0.965], [lerp(r, R, 0.4), h * 1.0], [lerp(r, R, 0.6), h * 1.0], [R - q, h * 0.965], [R - q * 0.55, h * 0.93], [R - q * 0.2, h * 0.85]] : [[r * 0.985, h * 0.9], [lerp(r, R, 0.45), h], [R - q * 0.4, h * 0.9]], [u0, a0, , a1] = CELL.wall, [, b0, , b1] = CELL.tread, rr = (j: number) => clamp((wall[j][0] - r) / (R - r), 0, 1), one = look === 'fast'; m.use(look === 'far' ? { ...RUBBER, tex: 0, c: 0x383634 } : RUBBER);
    // Dust sits in the corner at the rim and is rubbed into the shoulder and the edges of the tread; the wall between them stays dark. On a turning wheel it is even, on a standing one patchy
    const patchy = (i: number) => (look === 'fine' ? 0.95 + 0.3 * Math.sin((i / seg) * 18.85 + 1) + 0.2 * Math.sin((i / seg) * 50.27) : 1), W0 = fine ? [0.3, 0.24, 0.12, 0.14, 0.06, 0.05, 0.16, 0.26, 0.34] : [0.15, 0.06, 0.28], T0 = fine ? [0.34, 0.3, 0.15, 0.15, 0.3, 0.34] : [0.28, 0.15, 0.15, 0.28]; let b = m.count;
    m.turned(wall, O, X, seg, (i, j) => [one ? 0.335 : u0 + (1 - i / seg) * 2, lerp(a1 - 0.002, a0 + 0.002, rr(j))], true); wear(m, b, wall.length, (j, i) => W0[j] * patchy(i), (j) => (fine && j < 2 ? 0.6 : 1));
    const t: [number, number][] = [wall[wall.length - 1], [R - q * 0.05, h * 0.74], [R, h * 0.5], [R, -h * 0.5], [R - q * 0.05, -h * 0.74], [R - q * 0.2, -h * 0.85]]; if (slick) m.use({ ...RUBBER, tex: 0, r: 0.82, c: 0x3d3b39 }); b = m.count; m.turned(fine ? t : [t[0], t[2], t[3], t[5]], O, X, seg, (i, j) => { const x = (fine ? t : [t[0], t[2], t[3], t[5]])[j][1] / h; return [one ? 0.0127 : (i / seg) * 4, lerp(b0 + 0.003, b1 - 0.003, 0.5 - x / 1.7)]; }, true); wear(m, b, T0.length, (j, i) => T0[j] * patchy(i) * (slick ? 0.45 : 1));
    m.use({ ...RUBBER, tex: 0, c: 0x2a2a29, ao: 0.6 }); m.turned([[R - q * 0.2, -h * 0.85], [lerp(r, R, 0.5), -h], [r * 0.98, -h * 0.85]], O, X, seg, undefined, true);
  };
  const round = (m: Mesh, seg: number, /** the disc turns too fast for its holes to show */ quick = false) => {
    const lip = style === 6 ? CHROME : st.fin; m.use(lip); m.turned([[r * 0.98, h * 0.8], [r * 1.015, h * 0.93], [r, h * 0.985], [r * 0.965, h * 0.975], [r * 0.945, h * 0.9], [r * 0.935, h * 0.7]], O, X, seg);
    m.use(style === 3 || style === 5 ? { ...SILVER, c: 0x74787c, ao: 0.28 } : BARREL); m.turned([[r * 0.935, h * 0.7], [r * 0.9, h * 0.3], [r * 0.88, -h * 0.5], [r * 0.95, -h * 0.92]], O, X, seg);
    const D = r * (slick ? 0.82 : 0.74), back = h * 0.04, [, v0, , v1] = CELL.disc; m.use(STEEL); const b = m.count, rows = [0.52, 0.6, 0.74, 0.9, 1]; m.turned(rows.map((q) => [D * q, back]), O, X, seg, (i, j) => [quick ? 0.0654 : (i / seg) * 2, lerp(v1 - 0.004, v0 + 0.004, (rows[j] - 0.52) / 0.48)], true); wear(m, b, 5, () => 0, (j) => [0.35, 0.75, 1, 0.95, 0.6][j]); /* the hub and the caliper keep the light off its inner part */ m.use({ ...STEEL, tex: 0 }); m.turned([[D, back], [D, back - 0.026]], O, X, seg, undefined, true); const hat = Math.min(h * 0.42, face - st.dish - 0.012); m.use(CAST); m.turned([[0.001, hat], [D * 0.42, hat], [D * 0.46, hat - 0.006], [D * 0.53, Math.min(back, hat - 0.01)]], O, X, 40, undefined, true); m.turned([[r * 0.9, -h * 0.35], [0.001, -h * 0.35]], O, X, 20);
  };
  const cal = (m: Mesh) => {
    const D = r * (slick ? 0.82 : 0.74), n = 9, a0 = 0.72, a1 = 1.92, P = (a: number, rr: number, x: number): V3 => [x, Math.cos(a) * rr, -Math.sin(a) * rr], x0 = h * 0.04 - 0.05, x1 = Math.min(h * 0.04 + 0.036, face - st.dish - 0.022);
    // Two swellings where the pistons sit, a waist between them, and an open window onto the pads
    const fat = (f: number) => 1 - 0.3 * smoothstep(0.16, 0.05, Math.abs(f - 0.5)) - 0.35 * smoothstep(0.42, 0.5, Math.abs(f - 0.5)), prof: [number, number][] = [[D * 0.6, 0.1], [D * 0.63, 0.7], [D * 0.69, 1], [D * 0.86, 1], [D * 0.95, 0.86], [D * 1.04, 0.5], [D * 1.08, -0.6]];
    const [, w0, , w1] = CELL.wall, b = m.count; m.use({ c: caliper, r: 0.36, m: 0.1, ao: 1, tex: 1 }, 1.4); m.grid(n, prof.length, (i, j) => { const f = i / (n - 1); return P(lerp(a0, a1, f), prof[j][0], lerp(h * 0.04 + 0.006, x1, prof[j][1] * fat(f))); }, /* the maker's name is cast into it */ (i, j) => [lerp(0.03, 0.36, i / (n - 1)), lerp(w0, w1, clamp(0.5 + (prof[j][0] / D - 0.8) * -2.6, 0.2, 0.8))], true);
    wear(m, b, prof.length, (j) => [0.3, 0.1, 0, 0, 0.05, 0.25, 0.3][j], (j, i) => [0.2, 0.55, 1, 1, 0.8, 0.45, 0.2][j] * lerp(0.45, 1, smoothstep(0.5, 0.36, Math.abs(i / (n - 1) - 0.5)))); m.use({ c: caliper, r: 0.36, m: 0.1, ao: 0.4 }); for (const a of [a0, a1]) m.fan((a === a0 ? [...prof] : [...prof].reverse()).map(([q, k]) => P(a, q, lerp(x0, x1, clamp(k * fat(0), 0, 1)))));
    m.use({ c: 0x8d8a84, r: 0.4, m: 0.8, ao: 0.7 }); for (const f of [0.12, 0.88]) m.turned([[0.0005, 0.008], [0.0075, 0.007], [0.0085, 0]], P(lerp(a0, a1, f), D * 0.78, x1 * 0.88), X, 8, undefined, true);
  };
  const N = SPOKES[style] ?? 5, at = (t: number): [number, number] => [Math.max(0.001, r * 0.95 * t), face - st.dish * (t < 0.45 ? 1 + 0.1 * (t / 0.45) : 1.1 * (1 - smoothstep(0.45, 1, t)))], sharp = new Mesh(); tyre(sharp, 64, 'fine'); round(sharp, 56); spokes(sharp, style, r, h, maker, caliper, 48); const caliperM = new Mesh(); cal(caliperM); const still = new Mesh(); tyre(still, 64, 'fast'); round(still, 56, true); cal(still);
  // The smeared spokes are a dished disc; its picture and relief come from smearPicture. Chart: turns, and radius within this style's row
  const smear = new Mesh().use({ ...st.fin, m: st.fin.m * 0.45 /* faces that lean every way, averaged, look nearly matt */ }), rings = seq(10), rows = STYLE.length + 1; smear.turned(rings.map(at), O, X, 60, (i, j) => [(i / 60) * N, (style + (0.5 + rings[j] * (ROW - 1)) / ROW) / rows], true);
  // and what is left of the lettering on the tyre
  { const f = [0.2, 0.3, 0.4, 0.5, 0.6, 0.72, 0.85], q = Math.min((R - r) * 0.36, h * 0.3); smear.use({ c: 0xffffff, r: 0.9, m: 0 }); smear.turned(f.map((t) => [lerp(r, R - q, t), h * (t < 0.25 ? 0.985 : t > 0.8 ? 0.98 : 1) + 0.004]), O, X, 60, (i, j) => [(i / 60) * 2, (STYLE.length + (0.5 + f[j] * (ROW - 1)) / ROW) / rows], true); }
  smear.col = Array(smear.count * 4).fill(255);
  // Far away one disc shows spokes and gaps as soft light and dark: it does for a standing wheel and for a spinning one
  const far = new Mesh(), seg = N === 1 ? 24 : N * 4, ts = [0, 0.3, 0.62, 1], cv = COVER[style] ?? [1, 1], thick = (t: number) => (style === 6 ? 1 : lerp(lerp(cv[0], cv[1], smoothstep(0.35, 0.95, t)), 0.98, 1 - smoothstep(0.22, 0.34, t))); tyre(far, 18, 'far'); far.use(style === 6 ? CHROME : st.fin); far.turned([[r, h * 0.97], [r * 0.93, h * 0.8]], O, X, 18);
  { const b = far.count; far.use({ ...st.fin, m: st.fin.m * 0.8 }); far.turned(ts.map(at), O, X, seg, undefined, true); for (let i = 0; i <= seg; i++) for (let j = 0; j < ts.length; j++) { const w = thick(ts[j]), k = N === 1 ? 1 : clamp(w + (1 - w) * 0.75 * Math.cos((i / seg) * N * Math.PI * 2), 0, 1) * 0.9 + 0.1, q = (b + i * ts.length + j) * 4; for (let c = 0; c < 3; c++) far.col[q + c] *= Math.sqrt(k); far.col[q + 3] = 255 * lerp(0.4, 1, k); } }
  const out: WheelGeo = { sharp: sharp.build(false), caliper: caliperM.build(false), still: still.build(false), smear: smear.build(false), far: far.build(false) }; cache.set(key, out); return out;
}
/** How often a wheel repeats in one turn, and how much of each ring its spokes cover, near the hub and at the rim. */
const SPOKES = [5, 8, 6, 16, 7, 5, 10, 5, 6], COVER: Record<number, [number, number]> = { 0: [0.85, 0.3], 1: [0.86, 0.26], 2: [0.85, 0.26], 3: [0.8, 0.34], 4: [0.88, 0.24], 5: [0.84, 0.2], 7: [0.9, 0.52], 8: [0.84, 0.2] };
/** Texels from hub to rim and along one spoke's share of the turn; how much of that share passes while the shutter is open. Less than one, so that the spokes still glimmer through. */
const ROW = 48, ALONG = 32, OPEN = 0.74;
/**
 * What a camera sees of a fast wheel: the real spokes, drawn flat from in front, then averaged along the way they travel. One row of the picture per
 * style. Colour + how much of the time something is in the way; and the mean direction of the surface: outwards, along the turn, forwards + how much it varies.
 */
export const smearPicture = () => keep('wheel-smear', () => {
  const S = 150, H = ROW * (STYLE.length + 1), col = new Uint8Array(ALONG * H * 4), nor = new Uint8Array(ALONG * H * 4), z = new Float32Array(S * S), px = new Float32Array(S * S * 6), G = 1.04;
  STYLE.forEach((_, style) => {
    const m = new Mesh(), r = 0.22; spokes(m, style, r, 0.11, '', 0x9a9da0, 20); z.fill(-9); const at = (i: number) => [(m.p[i * 3 + 1] / r / G * 0.5 + 0.5) * S, (m.p[i * 3 + 2] / r / G * 0.5 + 0.5) * S, m.p[i * 3]];
    for (let t = 0; t < m.ix.length; t += 3) {
      const I = [m.ix[t], m.ix[t + 1], m.ix[t + 2]], [a, b, c] = I.map(at), det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(det) < 1e-7) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)); y < S && y + 0.5 <= Math.max(a[1], b[1], c[1]); y++) for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)); x < S && x + 0.5 <= Math.max(a[0], b[0], c[0]); x++) {
        const u = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y + 0.5 - a[1])) / det, v = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (x + 0.5 - a[0]) * (b[1] - a[1])) / det, w = 1 - u - v, k = y * S + x; if (u < 0 || v < 0 || w < 0) continue; const d = w * a[2] + u * b[2] + v * c[2]; if (d <= z[k]) continue; z[k] = d;
        const mixed = (f: (i: number) => number) => w * f(I[0]) + u * f(I[1]) + v * f(I[2]); for (let q = 0; q < 3; q++) { px[k * 6 + q] = mixed((i) => m.n[i * 3 + q]); px[k * 6 + 3 + q] = mixed((i) => (m.col[i * 4 + q] / 255) ** 2 * (m.mat[i * 4 + 3] ? 0.2 : 1) /* the badge in the middle is mostly dark */ * (m.col[i * 4 + 3] / 255)); }
      }
    }
    const share = (Math.PI * 2) / SPOKES[style], way = share * OPEN, n = 20, sum = new Float32Array(ROW * ALONG * 7);
    for (let j = 0; j < ROW; j++) for (let i = 0; i < ALONG; i++) { const s = (j * ALONG + i) * 7; for (let g = 0; g < n; g++) { const a = ((i + 0.5) / ALONG) * share + ((g + 0.5) / n - 0.5) * way, t = ((j / (ROW - 1)) * 0.95) / G, ca = Math.cos(a), sa = Math.sin(a), k = Math.min(S - 1, Math.floor((sa * t * 0.5 + 0.5) * S)) * S + Math.min(S - 1, Math.floor((ca * t * 0.5 + 0.5) * S)); if (z[k] < -8) continue; const P = k * 6, y = px[P + 1], zz = px[P + 2]; sum[s]++; sum[s + 1] += y * ca + zz * sa; sum[s + 2] += zz * ca - y * sa; sum[s + 3] += px[P]; for (let q = 0; q < 3; q++) sum[s + 4 + q] += px[P + 3 + q]; } }
    // Neighbours are mixed in, and where opposite flanks cancel out the surface counts as facing outwards: a direction left over from chance would glitter
    for (let j = 0; j < ROW; j++) for (let i = 0; i < ALONG; i++) {
      const s = [0, 0, 0, 0, 0, 0, 0], o = ((style * ROW + j) * ALONG + i) * 4; for (let b = -1; b < 2; b++) for (let a = -2; a < 3; a++) { const k = (clamp(j + b, 0, ROW - 1) * ALONG + ((i + a + ALONG) % ALONG)) * 7, w = (b ? 1 : 2) * (3 - Math.abs(a)); for (let q = 0; q < 7; q++) s[q] += (sum[k + q] * w) / 36; }
      const c = Math.max(s[0], 1e-3), y = s[1] / c, x = s[2] / c, f = s[3] / c, own = Math.hypot(x, y, f), l = Math.hypot(x, y, f + 0.45); for (let q = 0; q < 3; q++) { col[o + q] = Math.sqrt(Math.min(1, s[4 + q] / c)) * 255; nor[o + q] = ([y, x, f + 0.45][q] / l) * 127 + 128; } col[o + 3] = (s[0] / n) * 255; nor[o + 3] = Math.max(0, 1 - own) * 255;
    }
  });
  // Last row: raised letters on the tyre, a big name and a small one on each half of it
  for (let j = 0; j < ROW; j++) for (let i = 0; i < ALONG; i++) { let s = 0; for (let g = 0; g < 16; g++) { const u = ((i + 0.5) / ALONG + (g / 15 - 0.5) * 0.2 + 1) % 1; s += u > 0.07 && u < 0.32 ? 1 : u > 0.58 && u < 0.8 ? 1 : u > 0.4 && u < 0.49 ? 0.35 : 0; } const o = ((STYLE.length * ROW + j) * ALONG + i) * 4, t = j / (ROW - 1); col.set([100, 97, 93, 255 * 0.26 * (s / 16) * smoothstep(0.2, 0.34, t) * smoothstep(0.86, 0.72, t)], o); nor.set([128, 128, 255, 60], o); }
  const T = (d: Uint8Array<ArrayBuffer>) => { const t = new THREE.DataTexture(d, ALONG, H, THREE.RGBAFormat); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }; return { col: T(col), nor: T(nor) };
});
/** Smeared spokes: a see-through disc lit by the mean of all the surfaces that pass by. */
export function smearMaterial(own?: ReturnType<typeof smearPicture>) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.7, transparent: true, depthWrite: false }); m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  m.onBeforeCompile = (s) => {
    const pic = own ?? smearPicture(); /* asked for only now: a car that stands still needs none, and by the first race a worker has drawn it */ s.uniforms.tSpin = { value: pic.col }; s.uniforms.tLean = { value: pic.nor };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 chart; attribute vec4 aMat; varying vec2 vChart,vMat; varying vec3 vOut,vWay,vAxle;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvChart=chart; vMat=aMat.xy; vec2 q=normalize(position.yz+1e-6); vOut=normalMatrix*vec3(0.,q); vWay=normalMatrix*vec3(0.,-q.y,q.x); vAxle=normalMatrix*vec3(1.,0.,0.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tSpin,tLean; varying vec2 vChart,vMat; varying vec3 vOut,vWay,vAxle;').replace('#include <color_fragment>', 'vec4 spin=texture2D(tSpin,vChart),lean=texture2D(tLean,vChart); if(spin.a<.01) discard; diffuseColor=vec4(min(spin.rgb*spin.rgb*1.35,.9),spin.a); /* light thrown from spoke to spoke */')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=min(max(vMat.x,.36)+lean.a,.85);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.y;').replace('#include <normal_fragment_maps>', '{ vec3 l=lean.xyz*2.-1.; normal=normalize(vOut*l.x*.6+vWay*l.y*.3+vAxle*max(l.z,.55)); } /* passing flanks even out: no mirror */');
  }; m.customProgramCacheKey = () => 'car-smear'; return m;
}
