import type { Rng } from '../../core/math';
import type { Block } from './city';
import { lit, shrub } from './cityHomes';
import { F, fin, type Finish, type Kit, tint } from './structuresKit';
import { VSIGN, VSIGN_N } from './structuresSheet';

const AWNING = [0x8c1a1a, 0x1c4a3a, 0x27406f, 0xb98a2a, 0x6e2a4a, 0x2a2c30], FRUIT = [0xc8281e, 0xe0951c, 0x5a8a2a, 0xd8c23a, 0x7a2a5a, 0xc95a1e, 0x3c6a2a, 0xe6e0cc];
type Shine = (x: number, y: number, z: number, color: string | number, power: number, size: number, halo: number) => void;

/** Canvas on arms: plain or in stripes, with cheeks and a valance. */
export function awning(k: Kit, x: number, W: number, y: number, z: number, rng: Rng) {
  const a = fin(rng.pick(AWNING), 0.85), b = rng.next() < 0.5 ? fin(0xd9d5c8, 0.85) : a, n = b === a ? 1 : Math.round(W / 0.45), D = rng.range(1.1, 1.6), lo = y - 0.85; for (let i = 0; i < n; i++) { const p = x - W / 2 + (i * W) / n, q = p + W / n, f = i % 2 ? b : a; k.quad([p, lo, z + D], [q, lo, z + D], [q, y, z + 0.05], [p, y, z + 0.05], f); k.quad([p, lo - 0.24, z + D], [q, lo - 0.24, z + D], [q, lo, z + D], [p, lo, z + D], f); k.quad([q, lo - 0.02, z + D - 0.02], [p, lo - 0.02, z + D - 0.02], [p, y - 0.02, z + 0.03], [q, y - 0.02, z + 0.03], tint(f, 0x26241f)); }
  for (const s of [-1, 1]) { const e = x + (s * W) / 2, p: [number, number, number][] = [[e, lo, z + D], [e, lo, z + 0.05], [e, y, z + 0.05]]; if (s > 0) k.quad(p[0], p[1], p[2], p[2], a); else k.quad(p[1], p[0], p[2], p[2], a); }
}

/** What stands and hangs before one shop: x its middle, u its width. */
export function stall(k: Kit, fi: Kit, x: number, u: number, z: number, y: number, rng: Rng, night: boolean, shine: Shine) {
  const r = rng.next(), glow = (hex: number, g: number) => lit(hex, night ? g : 0.12);
  if (r < 0.3) { // a place to eat: paper lanterns, a curtain over the door, the menu
    const n = Math.floor((u - 0.8) / 0.72), c = rng.next() < 0.75 ? 0xff3a1c : 0xffe2b8; for (let i = 0; i < n; i++) { const e = x + (i - (n - 1) / 2) * 0.72, h = y - 1.02; k.bar([e, h, z + 0.52], [e, h + 0.3, z + 0.52], 0.12, glow(c, 1.7), 6, 0.19); k.bar([e, h + 0.3, z + 0.52], [e, h + 0.58, z + 0.52], 0.19, glow(c, 2.1), 6, 0.12); } shine(x, y - 0.8, z + 0.8, c, 0.9, u * 0.2, 2.4);
    const cl = fin(rng.pick([0x1c2c54, 0x7a1c18, 0x28282c, 0xd9d0bc]), 0.95); for (let i = 0; i < 4; i++) k.panel(0.44, 0.8, x + (i - 1.5) * 0.47, 1.35, z + 0.1, cl); k.box(0.5, 0.95, 0.35, x + u * 0.3, 0.1, z + 0.75, F.wood); k.panel(0.44, 0.7, x + u * 0.3, 0.3, z + 0.94, glow(0xfff0d0, 1.3)); for (let i = 0; i < 2; i++) { fi.box(0.36, 0.45, 0.36, x - u * 0.28 + i * 0.5, 0.1, z + 0.6, F.red); }
  } else if (r < 0.52) { // greengrocer: crates on a slope
    const n = Math.floor((u - 0.6) / 0.62); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const e = x + (i - (n - 1) / 2) * 0.62, h = 0.45 + j * 0.24, d = z + 1.25 - j * 0.42, c = fin(rng.pick(FRUIT), 0.6, 0, { glow: night ? 0.12 : 0, dirt: 0.1 }); fi.box(0.58, h, 0.4, e, 0.1, d, j ? F.wood : tint(F.wood, 0x8a7a5c)); for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const p = e - 0.26 + a * 0.175, v = d + 0.18 - b * 0.18, m = h + 0.11 + b * 0.05; fi.quad([p, m, v], [p + 0.165, m, v], [p + 0.165, m + 0.09, v - 0.15], [p, m + 0.09, v - 0.15], { ...c, c: c.c.map((x) => x * rng.range(0.45, 1.15)) as Finish['c'] }); } }
  } else if (r < 0.7) { // clothes on a rail, a mirror
    const c = x - u * 0.1; for (const e of [-0.8, 0.8]) fi.bar([c + e, 0.1, z + 0.9], [c + e, 1.7, z + 0.9], 0.02, F.alu, 4); fi.bar([c - 0.8, 1.68, z + 0.9], [c + 0.8, 1.68, z + 0.9], 0.02, F.alu, 4); for (let i = 0; i < 11; i++) fi.box(0.05, rng.range(0.75, 1.05), 0.42, c - 0.7 + i * 0.14, 0.62, z + 0.9, fin(rng.pick([0x26324a, 0x7a2a24, 0xc9c5ba, 0x1c1e22, 0x5a6a50, 0xb8864a, 0xd8d8d4]), 0.95)); fi.box(0.5, 1.5, 0.06, x + u * 0.33, 0.15, z + 0.55, fin(0xaab4b8, 0.06, 0.8));
  } else if (r < 0.85) for (let i = 0; i < 3; i++) { const e = x + (i - 1) * u * 0.28, g = rng.range(0.7, 1.3); fi.box(0.42, 0.45, 0.42, e, 0.1, z + 0.6, fin(0x4a4c4e, 0.7)); shrub(fi, e, 0.45, z + 0.6, 0.36, g, 0x44632c); shrub(fi, e + 0.16, 0.45, z + 0.72, 0.24, g * 0.7, 0x557a36); }
  if (rng.next() < 0.55) { // a sign on the pavement with a lamp inside
    const e = x + u * rng.range(-0.38, 0.38), d = z + rng.range(1.7, 2.6), h = 1.5, p = VSIGN(rng.int(0, VSIGN_N - 1)); k.box(0.46, h, 0.26, e, 0.16, d, F.dark); for (const s of [1, -1]) { const g = fin(0xffffff, 0.4, 0, { glow: night ? 2 : 0.1, dirt: 0.2 }), a = d + s * 0.14; if (s > 0) k.panel(0.38, h - 0.08, e, 0.2, a, g, p); else k.quad([e + 0.19, 0.2, a], [e - 0.19, 0.2, a], [e - 0.19, h + 0.12, a], [e + 0.19, h + 0.12, a], g, p); } shine(e, 1, d + 0.3, 0xfff0dc, 0.35, 0.5, 1.2);
  }
}

/** A bicycle leaning on its stand, along the wall. */
export function bike(k: Kit, x: number, z: number, rng: Rng) {
  const c = fin(rng.pick([0x1c1e22, 0xa8adb0, 0x7a1c1c, 0x27406f, 0x3a5a4a, 0xc9c5ba]), 0.35, 0.3), y = 0.45; for (const e of [-0.52, 0.52]) for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283, b = ((i + 1) / 7) * 6.283; k.bar([x + e + Math.cos(a) * 0.33, y + Math.sin(a) * 0.33, z], [x + e + Math.cos(b) * 0.33, y + Math.sin(b) * 0.33, z], 0.018, F.rubber, 3); }
  for (const [a, b, d, e] of [[-0.52, 0, -0.12, 0.05], [-0.12, 0.05, -0.2, 0.5], [-0.12, 0.05, 0.4, 0.42], [0.52, 0, 0.36, 0.62], [-0.2, 0.42, 0.38, 0.52], [-0.52, 0, -0.19, 0.4]]) k.bar([x + a, y + b, z], [x + d, y + e, z], 0.018, c, 3); k.box(0.26, 0.07, 0.16, x - 0.22, y + 0.5, z, F.black); k.box(0.05, 0.04, 0.5, x + 0.34, y + 0.62, z, F.alu); if (rng.next() < 0.7) k.box(0.3, 0.24, 0.34, x + 0.58, y + 0.38, z, F.steel);
}

/** Iron stairs folded against the front, from above the shop signs (`from`) to the roof, a lamp on every landing. Each step shows its end and its riser, or a flight would be one dark band from the road. */
export function escape(k: Kit, sm: Kit, b: Block, side: number, from: number, night: boolean, rng: Rng) {
  const { w, f } = b, z = b.l / 2, W = 3.4, x = side * (w / 2 - W / 2 - 0.25), st = tint(F.steel, rng.pick([0x9aa19f, 0x9a5c46, 0xb1b5ae, 0x7f979c]), { metal: 0.1, dirt: 0.7, glow: b.town }), under = { ...st, ao: 0.7 }, D = 1.25; for (const e of [-1, 1]) k.box(0.1, b.h - from + 0.7, 0.1, x + (e * W) / 2, from, z + D, st);
  for (let y = from + 0.1, i = 0; y < b.h - 1.5; y += f.floor, i++) {
    const s = i % 2 ? 1 : -1, H = Math.min(f.floor, b.h - y), p = x - s * (W / 2 - 0.5), e = x + s * (W / 2 - 0.5), n = 9, q0 = z + D - 0.67, q1 = z + D - 0.05, X = (j: number) => p + s * (0.5 + ((W - 2) * j) / n), Y = (j: number) => y + (H * j) / n - 0.1; k.box(1, 0.1, D, p, y - 0.05, z + D / 2, st); k.box(1, 0.1, D, e, y + H - 0.12, z + D / 2, st);
    for (let j = 0; j < n; j++) {
      const a = X(j), c = X(j + 1), h = Y(j + 1), lamp = night ? 1 + 5 * Math.exp(-j * 0.45) : 1, near = { ...st, glow: st.glow * lamp }, rise = { ...near, ao: 0.6 }; // a: foot of the step, c: its far end
      if (s > 0) { k.quad([a, Y(j) - 0.17, q1], [c, h - 0.17, q1], [c, h, q1], [a, h, q1], near); sm.quad([a, h, q1], [c, h, q1], [c, h, q0], [a, h, q0], st); sm.quad([a, Y(j), q0], [a, Y(j), q1], [a, h, q1], [a, h, q0], rise); }
      else { k.quad([c, h - 0.17, q1], [a, Y(j) - 0.17, q1], [a, h, q1], [c, h, q1], near); sm.quad([c, h, q1], [a, h, q1], [a, h, q0], [c, h, q0], st); sm.quad([a, Y(j), q1], [a, Y(j), q0], [a, h, q0], [a, h, q1], rise); }
    }
    const l = s > 0 ? X(0) : X(n), r = s > 0 ? X(n) : X(0), yl = (s > 0 ? Y(0) : Y(n)) - 0.17, yr = (s > 0 ? Y(n) : Y(0)) - 0.17; k.quad([l, yl, q0], [r, yr, q0], [r, yr, q1], [l, yl, q1], under);
    for (const h of [0.55, 1.05]) { sm.bar([p + s * 0.45, y + h, z + D - 0.03], [e - s * 0.45, y + H - 0.1 + h, z + D - 0.03], 0.022, st, 3); sm.bar([x - W / 2, y + h, z + D], [x - W / 2 + (s > 0 ? 1 : 0.01), y + h, z + D], 0.022, st, 3); sm.bar([x + W / 2, y + h, z + D], [x + W / 2 - (s < 0 ? 1 : 0.01), y + h, z + D], 0.022, st, 3); }
    k.panel(0.8, 1.95, p, y + 0.02, z + 0.03, tint(F.steel, 0x59666a)); if (night) { sm.box(0.22, 0.12, 0.1, p + s * 0.6, y + 2.2, z + 0.08, lit(0xfff0d0, 11)); sm.panel(1.5, 1.9, p + s * 0.3, y + 0.35, z + 0.045, lit(0xffd8a0, 0.13), undefined); }
  }
}

/** Kitchen air, led up the front from above the shop signs (`from`) in a sheet-metal pipe to a fan on the roof. */
export function duct(k: Kit, b: Block, x: number, from: number, tone: Finish) { const z = b.l / 2 + 0.36, y = from + 0.55; k.box(0.7, 0.6, 0.5, x, y - 0.5, z - 0.05, tone); k.bar([x, y, z], [x, b.h + 0.6, z], 0.21, tone, 8); for (let h = y + 1.5; h < b.h; h += 2.4) k.bar([x, h, z], [x, h + 0.08, z], 0.235, F.galv, 8); k.box(0.8, 0.75, 0.8, x, b.h + 0.6, z - 0.1, tone); }
