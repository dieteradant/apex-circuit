import { Rng } from '../../core/math';
import type { Block } from './city';
import { F, fin, type Finish, type Kit, tint } from './structuresKit';

/** A shrub in few faces. */
export function shrub(k: Kit, x: number, y: number, z: number, r: number, h: number, hex: number) { const f = fin(hex, 0.95), g = tint(f, hex, { ao: 0.6 }); k.bar([x, y, z], [x + r * 0.1, y + h * 0.55, z], r * 0.6, g, 6, r); k.bar([x + r * 0.1, y + h * 0.55, z], [x, y + h, z], r, f, 6, r * 0.35); }
/** Light of a ceiling lamp on the slab round it: from a line across at x to s metres on both sides. */
const pool = (k: Kit, x: number, y: number, z0: number, z1: number, s: number, f: Finish) => { k.quad([x, y, z0], [x, y, z1], [x + s, y, z1], [x + s, y, z0], f, undefined, [1, 0.12]); k.quad([x, y, z1], [x, y, z0], [x - s, y, z0], [x - s, y, z1], f, undefined, [1, 0.12]); };
const CLOTH = [0xd8d8d2, 0xc9ced2, 0x24304c, 0x7d8a96, 0xa8342c, 0xd8c7a4, 0x3a5a4a, 0x8a94b0, 0xe2dfd6, 0x55483e], BEDDING = [0xd9b7ac, 0xb9c6d4, 0xe0d8c2, 0xa9bfa8, 0xd6d2dc];
/** A warm or cool spot of light on a wall or ceiling, strong at one edge and gone at the other. */
export const lit = (hex: number, g: number): Finish => fin(hex, 0.8, 0, { glow: g, dirt: 0 });

/**
 * The street side of a block of flats: decks with rails of five kinds, a lit stair tower, and on every deck what people keep there. big: seen from far, sm: up to
 * about 200 m, fi: up to 100 m.
 */
export function homes(big: Kit, sm: Kit, fi: Kit, b: Block, rng: Rng, night: number, q: number) {
  const { w, f } = b, z = b.l / 2, H = f.floor, from = f.shop || H, n = Math.round((b.h - 0.9 - from) / H), look = b.deck ?? 0, slab = tint(F.concrete, f.wall, { glow: b.town }), steel = tint(F.steel, 0x3b4044), D = look === 4 ? 1.15 : 1.35, white = fin(0xc9cac4, 0.6, 0, { dirt: 0.5 });
  const stair = w > 14.5 && b.h > 15 ? (b.f.seed % 5 === 0 ? 0 : b.f.seed % 2 ? 1 : -1) : 0, a = -w / 2 + (stair < 0 ? 3 : 0.15), e = w / 2 - (stair > 0 ? 3 : 0.15), L = e - a, m = (a + e) / 2, bays = Math.max(1, Math.round(w / f.bay)), u = w / bays, homesN = Math.max(1, Math.round(L / (2 * u))), v = L / homesN;
  for (let i = 0; i < n; i++) {
    const y = from + i * H, edge = z + D; if (look !== 4) { big.box(L, 0.17, D, m, y - 0.1, z + D / 2, slab); big.box(L, 0.05, 0.05, m, y - 0.15, edge - 0.08, slab); }
    if (look === 0 || look === 3) { big.box(L, 1.02, 0.1, m, y + 0.05, edge - 0.05, slab); if (q) sm.bar([a, y + 1.14, edge - 0.05], [e, y + 1.14, edge - 0.05], 0.025, steel); }
    else if (look === 1) { big.panel(L, 0.95, m, y + 0.08, edge, fin(0x39474c, 0.12, 0.2, { dirt: 0.4 })); if (q) { big.bar([a, y + 1.12, edge], [e, y + 1.12, edge], 0.03, F.alu); for (let x = a; x < e + 0.1; x += L / Math.round(L / 1.6)) sm.box(0.04, 1.05, 0.04, x, y + 0.05, edge + 0.02, F.alu); } }
    else if (look === 2) { for (const h of [0.14, 1.1]) big.bar([a, y + h, edge - 0.04], [e, y + h, edge - 0.04], 0.03, steel); if (q) for (let x = a + 0.1; x < e; x += 0.28) sm.panel(0.07, 0.95, x, y + 0.14, edge - 0.03, steel); else big.panel(L, 0.95, m, y + 0.1, edge - 0.05, tint(F.steel, 0x565c60)); }
    for (let h = 0; h < homesN; h++) {
      const x0 = a + h * v, c = x0 + v / 2, W = v - 0.5, r = rng.next(); if (look === 4) { big.box(W, 0.17, D, c, y - 0.1, z + D / 2, slab); if ((h + b.f.seed) % 2) big.box(W, 1, 0.08, c, y + 0.05, edge - 0.04, slab); else { big.bar([c - W / 2, y + 1.08, edge - 0.03], [c + W / 2, y + 1.08, edge - 0.03], 0.03, steel); big.panel(W, 0.92, c, y + 0.1, edge - 0.04, tint(F.steel, b.f.seed % 3 ? 0x4b5357 : 0x7a5a40)); } for (const s of [-1, 1]) big.box(0.08, 1, D, c + (s * W) / 2, y + 0.05, z + D / 2, slab); }
      if (look !== 3 && look !== 4 && h) big.box(0.07, look === 0 ? H - 0.2 : 2, D - 0.25, x0, y + 0.05, z + D / 2 - 0.1, look === 0 ? slab : white); if (!q) continue;
      if (look === 3) { if (night) for (const s of [0.25, 0.75]) { const cool = (b.f.seed * 0.137) % 1 < 0.5, x = x0 + v * s; pool(sm, x, y + H - 0.12, z + D, z + 0.05, v / 4, lit(cool ? 0xdcffee : 0xffd9a0, 0.13)); sm.box(0.5, 0.05, 0.12, x, y + H - 0.17, z + 0.7, lit(cool ? 0xe8fff4 : 0xffe2b0, 9)); } if (r < 0.3) fi.box(0.35, 0.9, 0.35, c + 0.8, y + 0.05, z + 0.25, white); continue; }
      const cool = x0 + (h % 2 ? v - 0.7 : 0.7); if (r < 0.75) { sm.box(0.8, 0.58, 0.3, cool, y + 0.08, z + 0.3, tint(F.white, 0xb4b7b4, { glow: b.town })); fi.panel(0.4, 0.4, cool - 0.12, y + 0.16, z + 0.455, F.dark); }
      if (night && rng.next() < 0.16) { pool(sm, c, y + H - 0.12, z + D - 0.1, z + 0.05, v / 2 - 0.1, lit(0xffcf90, 0.2)); sm.box(0.24, 0.06, 0.24, c, y + H - 0.19, z + 0.6, lit(0xffe0b0, 6)); }
      const k = rng.next(); if (k < (night ? 0.16 : 0.34)) { const p = z + D - 0.35; fi.bar([x0 + 0.4, y + 2.02, p], [x0 + v - 0.4, y + 2.02, p], 0.018, F.alu, 3); for (let x = x0 + 0.6, j = rng.int(3, 7); j-- && x < x0 + v - 0.8; ) { const g = rng.range(0.35, 0.62), t = rng.range(0.5, 0.95); sm.panel(g, t, x + g / 2, y + 2 - t, p + 0.02, fin(rng.pick(CLOTH), 0.9, 0, { dirt: 0.2 })); x += g + rng.range(0.04, 0.3); } }
      else if (k < 0.5 && !night) { const x = c + rng.range(-0.8, 0.8); for (let j = rng.int(1, 2); j--; ) sm.box(1.15, 0.85, 0.16, x + j * 1.25 - 0.6, y + 0.38, z + D + 0.03, fin(rng.pick(BEDDING), 0.95, 0, { dirt: 0.2 })); }
      else if (k < 0.66) for (let j = rng.int(2, 5); j--; ) { const x = x0 + 0.5 + rng.next() * (v - 1), g = rng.range(0.16, 0.3); if (look === 2 || rng.next() < 0.5) { const t = look === 2 ? 0.05 : 1.08; sm.box(g * 1.3, 0.2, 0.2, x, y + t, z + D - 0.2, fin(0x7a4a34, 0.9)); shrub(sm, x, y + t + 0.15, z + D - 0.2, g * 0.95, g * 2.2, rng.pick([0x3c5a2a, 0x4a6a30, 0x34502a])); } }
      else if (k < 0.76) sm.panel(1.5, 1.85, c - 0.5, y + 0.3, z + D - 0.12, fin(0xa88d5c, 0.95, 0, { dirt: 0.4 })); // reed blind
      else if (k < 0.82) { sm.bar([c + 0.9, y + 1.45, z + D - 0.05], [c + 0.98, y + 1.5, z + D + 0.05], 0.26, F.white, 8); }
    }
    if (q && look !== 3) for (let h = 0; h <= homesN; h += 2) big.bar([a + 0.1 + (h / homesN) * (L - 0.2), y, z + D - 0.16], [a + 0.1 + (h / homesN) * (L - 0.2), y + H, z + D - 0.16], 0.045, tint(F.galv, 0x8c8f8e, { dirt: 0.8, glow: b.town }), 3);
  }
  if (look === 4) return stair && tower(big, sm, b, stair, rng, night);
  big.box(L, 0.16, D + 0.1, m, from + n * H - 0.1, z + D / 2, slab); if (stair) tower(big, sm, b, stair, rng, night);
}

/** Stairs in a shaft of their own, lit all night: a window at every landing with the flights crossing behind it. */
function tower(k: Kit, sm: Kit, b: Block, side: number, rng: Rng, night: number) {
  const { w, f } = b, z = b.l / 2, x = side * (w / 2 - 1.42), H = f.floor, tone = tint(F.concrete, rng.next() < 0.5 ? f.wall : rng.pick([0x6d5444, 0x4f5558, 0xb7b2a6]), { glow: b.town }), hue = rng.next() < 0.6 ? 0xe6f2dc : 0xffdca8, glass = night ? lit(hue, 0.3) : fin(0x26323a, 0.08, 0.3, { dirt: 0.2 }), flight = night ? lit(0x6f7468, 0.1) : fin(0x59605f, 0.6), wall = tint(F.concrete, 0x4a4b49, { ao: 0.5 }), P = 1.95, top = b.h + 2.3, cast = b.f.seed % 3; k.box(2.84, top, P, x, 0, z + P / 2, tone); k.box(3.1, 0.16, P + 0.3, x, top, z + P / 2, tone);
  k.quad([x - 0.85, 0.1, z + P + 0.02], [x + 0.85, 0.1, z + P + 0.02], [x + 0.85, 2.4, z + P + 0.02], [x - 0.85, 2.4, z + P + 0.02], night ? lit(0xffe2b4, 0.9) : glass, undefined, [0.25, 1]); sm.box(1.7, 0.06, 0.05, x, 1.95, z + P + 0.04, F.alu); sm.panel(0.5, 0.75, x + 0.45, 1, z + P + 0.035, tint(F.alu, 0x8c8f90)); // letter boxes
  k.box(2.5, 0.12, 1.1, x, 2.7, z + P + 0.5, tone); for (const e of [-0.42, 0.42]) sm.box(0.05, 2.3, 0.05, x + e * 2, 0.1, z + P + 0.04, F.alu);
  for (let y = 3.6 + H * 0.3, i = 0; y < top - 1.6; y += cast === 0 ? H : H / 2, i++) { const W = cast === 0 ? 1.9 : cast === 1 ? 0.7 : 1.5, h = cast === 0 ? 1.9 : 0.95, u = cast === 0 ? x : x + (i % 2 ? 0.45 : -0.45) * (cast === 1 ? 1 : 0.6), a = z + P + 0.02; const dead = (i * 7 + b.f.seed) % 9 === 4, pane = dead ? fin(0x26323a, 0.08, 0.3, { dirt: 0.2 }) : glass, s = 0.09; k.quad([u - W / 2, y, a], [u + W / 2, y, a], [u + W / 2, y + h, a], [u - W / 2, y + h, a], wall); k.quad([u - W / 2 + s, y, a + 0.006], [u + W / 2, y, a + 0.006], [u + W / 2, y + h - s, a + 0.006], [u - W / 2 + s, y + h - s, a + 0.006], pane, undefined, [0.3, 1]); if (night && !dead) sm.panel(W * 0.36, 0.07, u + W * 0.2, y + h - 0.26, a + 0.01, lit(hue, 3.2)); for (const e of [-1, 1]) sm.box(0.05, h, 0.07, u + e * (W / 2 - 0.02), y, a + 0.03, F.alu); if (h > 1) sm.box(W, 0.05, 0.05, u, y + h * 0.5, a + 0.02, F.steel); sm.quad([u - W / 2, y + (i % 2 ? h * 0.75 : 0.05), a + 0.012], [u + W / 2, y + (i % 2 ? 0.05 : h * 0.75), a + 0.012], [u + W / 2, y + (i % 2 ? 0.27 : h * 0.98), a + 0.012], [u - W / 2, y + (i % 2 ? h * 0.98 : 0.27), a + 0.012], flight); sm.box(0.045, h, 0.05, u, y, a + 0.02, F.steel); sm.box(W + 0.14, 0.07, 0.12, u, y - 0.07, a + 0.03, tone); }
}
