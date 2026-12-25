import { clamp, invLerp, lerp, smoothstep } from '../core/math';
import type { BodySpec, BodyType } from '../data/types';
import { Cage, Finder, chain, smoothCage, type Hit, type Skin } from './carCage';

/**
 * The blueprint of a car body. Lines run the length of the car, from its middle over bonnet and roof down to the sill; stations
 * cut across them. Where they meet stand the corners of a cage (carCage.ts), which is then rounded off. The numbers below are
 * the design: a side view (SHAPES), and cross-sections with their creases (SCHOOLS). Axes: +x left, +y up, +z forwards, origin on the
 * ground between the axles. Metres.
 */
export type V3 = [number, number, number];
// Rows of the cage: 0 middle, 1 inner, 2 power line, 3 rail (bonnet, screens, roof), 4 side glass, 5 foot, 6 crest, then round nose and tail as well: 7 shoulder, 8 waist, 9 under, 10 belly, 11 low, 12 rocker, 13 sill, 14 turn.
/** Marks of the faces: which drawing of the mask they use (lowest two bits), and what they belong to. */
export const TAG = { side: 0, top: 1, nose: 2, tail: 3, cabin: 4, front: 8, pane: 16, back: 32, ghost: 64 } as const;
/** Rows 7 to 14 of nose or tail: [height as a share from lower edge to top edge, metres set back in the middle, and at the corner]. */
type Face = [number, number, number][];
/** One school of design. Sides: how far lines 7 to 14 stand back from the widest place, at the door and over the wheels. sharp: creases, 0 round .. 3 a line. The hollow of a side is deepest at one height all along and changes only on the wings: else the horizon sags in the doors. */
interface School { /** height of the waist line, sill to shoulder */ waist: number; door: number[]; hip: number[]; nose: Face; tail: Face; sharp: { shoulder: number; waist: number; rocker: number; power: number; lip: number; shelfF: number; edge: number; lampR: number; shelfR: number } }
const SCHOOLS = {
  /** Now: one crisp waist line from lamp to lamp over an undercut door, a second line low on the door, layered bumpers, a tail that hangs over its lamps. */
  taut: { waist: 0.8, door: [0.075, 0, 0.012, 0.019, 0.013, 0, 0.055, 0.2], hip: [0.05, 0, 0.007, 0.011, 0.0075, 0, 0.05, 0.2], nose: [[1, 0.075, 0.09], [0.88, 0.036, 0.046], [0.665, 0.024, 0.028], [0.62, 0.002, 0.006], [0.38, 0, 0], [0.12, 0.012, 0.008], [0, 0.035, 0.03], [0, 0.16, 0.16]], tail: [[1, 0, 0.034], [0.87, 0.028, 0.03], [0.59, 0.05, 0.05], [0.555, 0.006, 0.01], [0.33, 0, 0.004], [0.12, 0.016, 0.044], [0, 0.05, 0.105], [0, 0.11, 0.15]], sharp: { shoulder: 0.6, waist: 3, rocker: 2.6, power: 2.4, lip: 1.4, shelfF: 2, edge: 2.6, lampR: 2, shelfR: 2.4 } },
  /** Around 2000: full, rounded surfaces, the lines only hinted at. */
  soft: { waist: 0.76, door: [0.075, 0.014, 0.004, 0, 0.01, 0.018, 0.065, 0.2], hip: [0.06, 0.008, 0.002, 0, 0.006, 0.012, 0.06, 0.2], nose: [[1, 0.085, 0.09], [0.86, 0.04, 0.05], [0.64, 0.018, 0.02], [0.6, 0.006, 0.008], [0.36, 0, 0], [0.12, 0.018, 0.014], [0, 0.05, 0.05], [0, 0.17, 0.17]], tail: [[1, 0.02, 0.035], [0.87, 0.02, 0.026], [0.6, 0.026, 0.028], [0.565, 0.004, 0.008], [0.33, 0, 0.004], [0.12, 0.02, 0.048], [0, 0.055, 0.11], [0, 0.11, 0.15]], sharp: { shoulder: 0, waist: 1.6, rocker: 1.8, power: 1.5, lip: 0.8, shelfF: 1.6, edge: 1.8, lampR: 0.5, shelfR: 1.8 } },
  /** The eighties: flat sheet, a pressed line, upright ends, separate bumpers. */
  box: { waist: 0.83, door: [0.03, 0, 0.006, 0.008, 0.014, 0.024, 0.055, 0.2], hip: [0.024, 0, 0.004, 0.005, 0.01, 0.018, 0.05, 0.2], nose: [[1, 0.05, 0.052], [0.9, 0.044, 0.046], [0.56, 0.042, 0.044], [0.53, 0, 0.002], [0.33, 0, 0], [0.12, 0.004, 0.004], [0, 0.03, 0.03], [0, 0.16, 0.16]], tail: [[1, 0.044, 0.046], [0.9, 0.042, 0.044], [0.55, 0.042, 0.044], [0.52, 0, 0.002], [0.33, 0, 0.004], [0.12, 0.006, 0.036], [0, 0.04, 0.095], [0, 0.11, 0.15]], sharp: { shoulder: 1.8, waist: 2.8, rocker: 2, power: 2.4, lip: 2.4, shelfF: 2.8, edge: 2.6, lampR: 0, shelfR: 2.8 } },
  /** Hand-beaten sixties metal: barrel sides, wings as separate volumes. */
  old: { waist: 0.74, door: [0.085, 0.024, 0.006, 0, 0.018, 0.045, 0.1, 0.22], hip: [0.055, 0.012, 0.002, 0, 0.01, 0.03, 0.08, 0.22], nose: [[1, 0.09, 0.075], [0.85, 0.03, 0.02], [0.62, 0.004, 0], [0.56, 0, 0], [0.38, 0.014, 0.012], [0.15, 0.06, 0.05], [0, 0.12, 0.11], [0, 0.24, 0.24]], tail: [[1, 0.1, 0.09], [0.85, 0.04, 0.032], [0.62, 0.006, 0.004], [0.55, 0, 0], [0.36, 0.016, 0.018], [0.15, 0.06, 0.085], [0, 0.12, 0.175], [0, 0.11, 0.15]], sharp: { shoulder: 0, waist: 0, rocker: 0.6, power: 0, lip: 0, shelfF: 0, edge: 0, lampR: 0, shelfR: 0 } },
  /** Detroit: a grille set back under the bonnet's edge, a hip that kicks up, a tail panel under a hard lip. */
  muscle: { waist: 0.8, door: [0.062, 0, 0.012, 0.018, 0.014, 0.03, 0.08, 0.2], hip: [0.03, 0, 0.004, 0.005, 0.008, 0.02, 0.07, 0.2], nose: [[1, 0, 0.004], [0.9, 0.012, 0.012], [0.58, 0.03, 0.022], [0.545, 0.012, 0.01], [0.34, 0.014, 0.012], [0.12, 0.04, 0.035], [0, 0.085, 0.08], [0, 0.2, 0.2]], tail: [[1, 0, 0.004], [0.88, 0.022, 0.022], [0.58, 0.038, 0.034], [0.545, 0.01, 0.01], [0.34, 0.014, 0.018], [0.13, 0.04, 0.07], [0, 0.09, 0.145], [0, 0.11, 0.15]], sharp: { shoulder: 1.2, waist: 2.8, rocker: 1.4, power: 2.4, lip: 2.4, shelfF: 2, edge: 2.8, lampR: 1.6, shelfR: 2 } },
  /** Mid-engined: pointed nose, a scooped flank that feeds the intakes, a tail of layers. */
  wedge: { waist: 0.82, door: [0.065, 0, 0.018, 0.034, 0.022, -0.002, 0.034, 0.2], hip: [0.034, 0, 0.009, 0.017, 0.011, 0, 0.04, 0.2], nose: [[1, 0.17, 0.15], [0.86, 0.095, 0.085], [0.6, 0.036, 0.036], [0.52, 0.014, 0.014], [0.32, 0.014, 0.012], [0.12, 0, 0], [0, 0.02, 0.016], [0, 0.18, 0.18]], tail: [[1, 0, 0.036], [0.9, 0.04, 0.044], [0.6, 0.075, 0.066], [0.56, 0.018, 0.016], [0.36, 0, 0.004], [0.14, 0.03, 0.06], [0, 0.1, 0.155], [0, 0.11, 0.15]], sharp: { shoulder: 0.8, waist: 3, rocker: 2.8, power: 2.6, lip: 0.6, shelfF: 1.6, edge: 3, lampR: 2.6, shelfR: 2.6 } },
  /** Le Mans: wheel pods joined by a hollow flank. */
  pods: { waist: 0.78, door: [0.12, 0.05, 0.075, 0.095, 0.08, 0.01, 0.0, 0.2], hip: [0.05, 0.004, 0, 0, 0, 0, 0, 0.2], nose: [[1, 0.2, 0.16], [0.8, 0.11, 0.09], [0.56, 0.05, 0.045], [0.5, 0.03, 0.028], [0.3, 0.016, 0.014], [0.12, 0, 0], [0, 0, 0], [0, 0.18, 0.18]], tail: [[1, 0, 0.004], [0.88, 0.03, 0.03], [0.58, 0.05, 0.046], [0.54, 0.014, 0.014], [0.34, 0, 0.004], [0.14, 0.03, 0.06], [0, 0.12, 0.175], [0, 0.11, 0.15]], sharp: { shoulder: 0, waist: 1, rocker: 2.6, power: 0, lip: 0, shelfF: 1, edge: 3, lampR: 2, shelfR: 2 } },
} satisfies Record<string, School>;

export interface Shape {
  /** Windscreen foot, roof front, roof rear, rear glass foot: 0 nose .. 1 tail. */
  cabin: [number, number, number, number];
  /** Heights as a share of the car's: bonnet front edge, scuttle, deck at the rear glass, tail edge; shoulder at the windscreen and at the rear wheel. */
  nose: number; hood: number; deck: number; tail: number; belt: number; beltR: number;
  /** Width of the roof, and of the greenhouse's foot at the windscreen and at the tail, as a share of the body's; corner squareness 2 soft .. 6 boxy; ground clearance; body moved forwards. */
  roof: number; cabW: number; cabR: number; round: number; clear: number; shift: number;
  /** Further lean of nose and tail, wing crests, power bulge, waist drawn in between the wheels, bulge of the screens. Metres. */
  lean: number; leanR: number; fendF: number; fendR: number; dome: number; coke: number; arcF: number; arcR: number;
  /** Crown of the roof, its fall to the rear, lift of the tail edge. */
  crown: number; fall: number; lip: number;
  /** Radius with which the rear pillars and the rear glass flow into the body; how far the side glass runs from the roof's end to the foot of the rear glass. */
  flow: number; flowT: number; glass: number;
}
const S = (o: Partial<Shape>): Shape => ({ cabin: [0.28, 0.42, 0.72, 0.92], nose: 0.5, hood: 0.64, deck: 0.69, tail: 0.68, belt: 0.645, beltR: 0.68, roof: 0.71, cabW: 0.945, cabR: 0.88, round: 3.4, clear: 0.17, shift: 0.02, lean: 0.03, leanR: 0.01, fendF: 0.015, fendR: 0.018, dome: 0.016, coke: 0.008, arcF: 0.035, arcR: 0.03, crown: 0.045, fall: 0.03, lip: 0, flow: 0.09, flowT: 0.02, glass: 0.4, ...o });
export const SHAPES: Record<BodyType, Shape> = {
  city: S({ cabin: [0.2, 0.365, 0.9, 0.985], nose: 0.5, hood: 0.605, belt: 0.62, beltR: 0.655, deck: 0.655, tail: 0.64, roof: 0.7, cabR: 0.87, lean: 0.05, leanR: 0.02, crown: 0.05, fall: 0.05, flow: 0.08, flowT: 0.045, glass: -0.2, cabW: 0.9 }),
  kei: S({ cabin: [0.135, 0.235, 0.94, 0.995], nose: 0.525, hood: 0.575, belt: 0.58, beltR: 0.59, deck: 0.59, tail: 0.585, roof: 0.8, cabR: 0.92, round: 5, lean: 0, leanR: 0, arcF: 0.03, arcR: 0.02, dome: 0, fall: 0.02, flow: 0.04, flowT: 0.03, glass: 0.7, cabW: 0.93, crown: 0.04 }),
  hatch: S({ cabin: [0.245, 0.41, 0.875, 0.982], roof: 0.665, cabR: 0.86, hood: 0.635, belt: 0.632, beltR: 0.69, deck: 0.69, tail: 0.675, leanR: 0.02, fall: 0.07, crown: 0.05, flow: 0.13, flowT: 0.05, glass: -0.45, cabW: 0.9 }),
  sedan: S({ cabin: [0.285, 0.425, 0.69, 0.85], shift: -0.02, hood: 0.64, belt: 0.636, beltR: 0.685, deck: 0.71, tail: 0.715, roof: 0.655, cabR: 0.85, lip: 0.014, fall: 0.035, flow: 0.1, flowT: 0.02, glass: 0.42, cabW: 0.9 }),
  wagon: S({ cabin: [0.27, 0.405, 0.93, 0.988], shift: -0.05, hood: 0.635, belt: 0.632, beltR: 0.67, deck: 0.67, tail: 0.655, roof: 0.67, cabR: 0.87, leanR: 0.015, fall: 0.06, flow: 0.06, flowT: 0.05, glass: 0.25, cabW: 0.9 }),
  coupe: S({ cabin: [0.315, 0.455, 0.66, 0.875], nose: 0.5, hood: 0.655, belt: 0.652, beltR: 0.71, deck: 0.735, tail: 0.73, roof: 0.62, cabR: 0.79, fendR: 0.03, dome: 0.02, coke: 0.016, lip: 0.018, fall: 0.03, flow: 0.18, flowT: 0.03, glass: 0.3, cabW: 0.89 }),
  fastback: S({ cabin: [0.32, 0.46, 0.65, 0.93], nose: 0.48, hood: 0.66, belt: 0.665, beltR: 0.72, deck: 0.745, tail: 0.735, roof: 0.61, cabR: 0.76, fendF: 0.024, fendR: 0.034, coke: 0.018, arcR: 0.07, lip: 0.02, fall: 0.02, flow: 0.2, flowT: 0.04, glass: 0.34, lean: 0.04, cabW: 0.89 }),
  roadster: S({ cabin: [0.36, 0.45, 0.62, 0.7], nose: 0.5, hood: 0.685, belt: 0.68, beltR: 0.735, deck: 0.745, tail: 0.725, roof: 0.68, cabR: 0.86, round: 2.4, clear: 0.15, fendF: 0.03, fendR: 0.035, coke: 0.016, lean: 0.04, lip: 0.012, cabW: 0.87 }),
  muscle: S({ cabin: [0.355, 0.48, 0.67, 0.87], nose: 0.6, hood: 0.68, belt: 0.67, beltR: 0.745, deck: 0.76, tail: 0.765, roof: 0.62, cabR: 0.79, round: 4.2, lean: 0, leanR: 0, fendF: 0.012, fendR: 0.045, dome: 0.028, coke: 0.03, lip: 0.022, fall: 0.025, flow: 0.2, flowT: 0.025, glass: 0.2, cabW: 0.89 }),
  classic: S({ cabin: [0.33, 0.44, 0.62, 0.9], nose: 0.47, hood: 0.65, belt: 0.645, beltR: 0.68, deck: 0.69, tail: 0.56, roof: 0.62, cabR: 0.74, round: 2.1, clear: 0.15, fendF: 0.06, fendR: 0.06, lean: 0.04, leanR: 0.02, coke: 0.014, arcR: 0.07, crown: 0.06, dome: 0.004, fall: 0.03, flow: 0.2, flowT: 0.06, glass: 0.36, cabW: 0.87 }),
  supercar: S({ cabin: [0.245, 0.43, 0.58, 0.87], nose: 0.42, hood: 0.61, belt: 0.67, beltR: 0.775, deck: 0.8, tail: 0.755, roof: 0.555, cabW: 0.84, cabR: 0.66, round: 2.8, clear: 0.115, shift: 0.04, fendF: 0.055, fendR: 0.05, lean: 0.05, coke: 0.03, arcR: 0.05, dome: 0.006, lip: 0.016, fall: 0.02, flow: 0.22, flowT: 0.04, glass: 0.2 }),
  gt: S({ cabin: [0.32, 0.46, 0.66, 0.88], nose: 0.45, hood: 0.655, belt: 0.67, beltR: 0.73, deck: 0.75, tail: 0.745, roof: 0.6, cabW: 0.85, cabR: 0.74, round: 3, clear: 0.075, fendF: 0.05, fendR: 0.05, lean: 0.03, dome: 0.016, arcR: 0.04, coke: 0.02, flow: 0.16, flowT: 0.03, glass: 0.3 }),
  prototype: S({ cabin: [0.27, 0.42, 0.5, 0.8], nose: 0.41, hood: 0.6, belt: 0.6, beltR: 0.6, deck: 0.66, tail: 0.7, roof: 0.37, cabW: 0.52, cabR: 0.4, round: 3, clear: 0.05, shift: 0, fendF: 0.07, fendR: 0.06, lean: 0.03, coke: 0, arcF: 0.05, arcR: 0.05, dome: 0, crown: 0.05, fall: 0.02, flow: 0.12, flowT: 0.06, glass: 0 }),
  monovolume: S({ cabin: [0.18, 0.41, 0.8, 0.965], nose: 0.5, hood: 0.605, belt: 0.625, beltR: 0.675, deck: 0.68, tail: 0.675, roof: 0.655, cabR: 0.84, round: 3, lean: 0.05, arcF: 0.05, arcR: 0.045, crown: 0.06, fall: 0.03, flow: 0.12, flowT: 0.05, glass: 0.42, cabW: 0.9 }),
};

/** Smooth curve through points in rising x, without overshoot. */
export function smoothCurve(p: [number, number][]): (x: number) => number {
  p = p.filter((q, i) => !i || q[0] > p[i - 1][0] + 1e-4); const n = p.length, m = new Array<number>(n).fill(0), d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0]));
  for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) { const a = p[i][0] - p[i - 1][0], b = p[i + 1][0] - p[i][0], w1 = 2 * b + a, w2 = b + 2 * a; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
  m[0] = d[0] ?? 0; m[n - 1] = d[n - 2] ?? 0;
  return (x) => { if (x <= p[0][0]) return p[0][1] + m[0] * (x - p[0][0]); if (x >= p[n - 1][0]) return p[n - 1][1] + m[n - 1] * (x - p[n - 1][0]); let i = 0; while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t; return p[i][1] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + p[i + 1][1] * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2); };
}

/** One quarter of a rounded rectangle seen from above: from the middle of the end (0) round the corner to the side (1). */
export class Corner {
  private t: { a: number; k: number; x: boolean }[] = []; len = 0; /** where the outline faces 45 degrees */ mid = 0.5;
  constructor(readonly hw: number, readonly D: number, readonly q: number, readonly p: number) {
    const N = 48, um = 0.5 ** (1 / q), wm = 0.5 ** (1 / p); let px = 0, pz = D, best = 9; this.t.push({ a: 0, k: 0, x: true });
    const add = (k: number, x: boolean) => { const c = this.at0(k, x); this.len += Math.hypot(c.u * hw - px, c.w * D - pz); px = c.u * hw; pz = c.w * D; this.t.push({ a: this.len, k, x }); const e = Math.abs(c.nx - c.nz); if (e < best) { best = e; this.mid = this.len; } };
    for (let i = 1; i <= N; i++) add((um * i) / N, true); for (let i = 1; i <= N; i++) add(wm * (1 - i / N), false); this.mid /= this.len;
  }
  private at0(k: number, isX: boolean) { const { hw, D, q, p } = this, u = isX ? k : Math.max(1 - k ** p, 0) ** (1 / q), w = isX ? Math.max(1 - k ** q, 0) ** (1 / p) : k; let nx = (q * u ** (q - 1)) / hw, nz = (p * w ** (p - 1)) / D; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; return { u, w, nx, nz }; }
  /** Where the outline faces `a` degrees away from straight ahead. */
  turn(a: number) { const k = Math.tan((a * Math.PI) / 180); let lo = 0, hi = 1; for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2, c = this.at(m); if (c.nx < k * c.nz) lo = m; else hi = m; } return (lo + hi) / 2; }
  /** f: 0..1 along the outline. u, w: 0..1 across and along; nx, nz: the outline's normal. */
  at(f: number) { const a = clamp(f, 0, 1) * this.len, t = this.t; let lo = 0, hi = t.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m].a <= a) lo = m; else hi = m; } const A = t[lo], B = t[hi], g = (a - A.a) / (B.a - A.a || 1), x = B.x; const ka = x === A.x ? A.k : 0.5 ** (1 / this.p); return this.at0(lerp(ka, B.k, g), x); }
}

/** The same curve read from a table, 4 mm apart. */
const table = (f: (x: number) => number, a: number, b: number) => { const n = Math.ceil((b - a) / 0.004), t = Array.from({ length: n + 3 }, (_, i) => f(a + (i - 1) * 0.004)); return (x: number) => { const q = clamp((x - a) / 0.004 + 1, 0, n + 1.999), i = Math.floor(q); return t[i] + (t[i + 1] - t[i]) * (q - i); }; };

/** A cut across the car: where it lies on the side, and on the greenhouse (place among the seven key points, see `green`; -1 before it, 99 behind). */
interface Station { z: number; kind: 'end' | 'corner' | 'arch' | 'door'; /** arch: which axle, which of its five columns */ a: number; c: number; k: number }
const ARCH_Z: Record<number, number[]> = { 7: [1, 0.52, 0, -0.52, -1], 8: [0.98, 0.5, 0, -0.5, -0.98], 9: [0.92, 0.47, 0, -0.47, -0.92], 10: [0.8, 0.42, 0, -0.42, -0.8], 11: [0.965, 0, 0, 0, -0.965], 12: [1, 0, 0, 0, -1], 13: [1, 0, 0, 0, -1], 14: [1, 0, 0, 0, -1] };
/** Lines run across a bonnet at these shares of its width. */
const FAN = [0, 0.27, 0.52, 0.68, 0.8, 0.895, 0.955, 1];
/** Extra numbers of lines that run across: feet and heads of the screens, wheel arches. */
export const ROW = { foot: 30, head: 31, rearHead: 32, rearFoot: 33, archF: 50, archR: 51 } as const;

export class BodySurface {
  readonly sh: Shape; readonly W: number; readonly H: number; readonly L: number; readonly zN: number; readonly zT: number; readonly axF: number; readonly axR: number; readonly rim: number; readonly open: boolean; readonly race: boolean; readonly proto: boolean; readonly upright: boolean; readonly k: number;
  /** wheel-arch radius, where the corners begin, flare */ readonly R: number; readonly zF: number; readonly zR: number; readonly flare: number; readonly chin: number; /** lower edge of the tail */ readonly tailLow: number; readonly box: boolean;
  readonly nose: Corner; readonly tail: Corner; readonly style: keyof typeof SCHOOLS; readonly school: School; readonly old: boolean; private W0: number; private yc; private ys; private rt: number; private yw: [number, number]; readonly skin: Skin; private find: Finder; private keys: V3[][] = []; private arcF: number[]; private arcR: number[]; private roofEnd = 5; private rbF: number; private rbR: number; private lines = new Map<number, V3[]>(); private faces: number[] = []; private belts = new Map<number, [number, number][]>();
  constructor(readonly b: BodySpec, readonly year = 2005, readonly swept = false) {
    const sh = (this.sh = { ...SHAPES[b.type] }), H = (this.H = b.height), t = b.type; if (b.cabin) sh.cabin = b.cabin; if (b.round) sh.round = b.round; if (b.hood) sh.hood = clamp(b.hood, 0.5, 0.74); if (b.deck) sh.deck = b.deck;
    this.W = b.width / 2; this.L = b.length; this.zN = b.length / 2 + sh.shift; this.zT = this.zN - b.length; this.axF = b.wheelbase / 2; this.axR = -b.wheelbase / 2; this.rim = b.rim ?? 0.3; this.open = t === 'roadster'; this.proto = t === 'prototype'; this.race = t === 'gt' || this.proto; this.upright = ['hatch', 'wagon', 'city', 'kei', 'monovolume'].includes(t);
    const k = (this.k = clamp((sh.round - 2) / 4.2, 0, 1)), old = (this.old = year < 1980), low = t === 'supercar' || this.race || t === 'classic', mid = t === 'supercar' || (this.race && b.cabin !== undefined && b.cabin[2] < 0.57 && b.cabin[0] < 0.29);
    this.style = this.proto ? 'pods' : t === 'muscle' ? 'muscle' : old && t !== 'supercar' ? 'old' : mid ? 'wedge' : year < 1996 && sh.round >= 3.2 ? 'box' : year < 2005 ? 'soft' : 'taut'; this.school = SCHOOLS[this.style] as School;
    // Over the years belts rose and glass grew lower
    if (!low) { const y = clamp((year - 1998) / 30, -0.6, 0.75) * 0.03; sh.belt += y; sh.beltR += y; sh.hood += y * 0.6; sh.deck += y; sh.tail += y; sh.nose += 0.03 * k + y; }
    this.R = this.rim + (this.race ? 0.024 : old ? 0.045 : year < 2000 ? 0.038 : 0.03); this.flare = clamp((b.flare ?? 0) + (this.proto ? 0 : 0.012), 0, 0.075); this.W0 = this.W - this.flare; this.box = (k > 0.35 || this.race) && !this.proto && (b.flare ?? 0) > 0.025 && year < 2004;
    this.rbF = Math.min(this.R + 0.115, this.zN - this.axF - 0.13); this.rbR = Math.min(this.R + 0.115, this.axR - this.zT - 0.12); this.zF = this.axF + this.rbF; this.zR = this.axR - this.rbR; const sq = old || year < 1995 ? 1 : 0.55;
    this.nose = new Corner(this.hw(this.zF) + this.flare * (this.box ? 0 : 0.6), this.zN - this.zF, lerp(2.3, 4.6, k * sq), lerp(2.2, 4.4, k * sq)); this.tail = new Corner(this.hw(this.zR) + this.flare * (this.box ? 0 : 0.6), this.zR - this.zT, lerp(2.6, 5.2, k * sq), lerp(2.6, 5.4, k * sq));
    // Lines 0 to 7 leave nose and tail at these places, the last ones evenly round the corner; one more station closes the corner
    [this.arcF, this.arcR] = [this.nose, this.tail].map((c) => { const a = c.turn(11); return [0, a * 0.27, a * 0.52, a * 0.74, a * 0.9, lerp(a, c.turn(18), 0.6), c.turn(28), c.turn(46), c.turn(68)]; });
    const [c0, c1, c2, c3] = sh.cabin, z0 = this.z(c0), z3 = this.z(c3); this.chin = sh.clear + (this.race ? 0 : t === 'supercar' ? 0.02 : 0.035); this.tailLow = sh.clear + (this.race ? 0.14 : t === 'supercar' ? 0.17 : old ? 0.12 : 0.15);
    this.yc = table(smoothCurve([[-this.zN, sh.nose * H], [-lerp(this.zN, z0, 0.5), lerp(sh.nose, sh.hood, low ? 0.6 : 0.68) * H], [-z0, sh.hood * H], [-z3, sh.deck * H], [-this.zT, sh.tail * H]]), -this.zN, -this.zT);
    this.ys = table(smoothCurve([[-this.zN, (sh.nose + 0.012) * H], [-this.axF - 0.12, lerp(sh.nose, sh.belt, 0.7) * H], [-Math.min(z0, this.axF - 0.12), sh.belt * H], [-(this.axR + 0.25), sh.beltR * H], [-this.zT, sh.tail * H - (old ? 0.03 : 0.012)]]), -this.zN, -this.zT);
    this.rt = this.W * sh.roof; const waist = (a: number) => { const s = this.shoulder(a), lo = sh.clear; return Math.min(Math.max(lerp(lo, s, this.school.waist), this.rim + this.R + 0.085), s - 0.03); }; this.yw = [waist(this.axF), waist(this.axR)];
    this.skin = smoothCage(this.cage(z0, this.z(c1), this.z(c2), z3), 2); this.trim(this.skin.at); this.trim(this.skin.p, this.skin.n); this.find = new Finder(this.skin);
  }
  /** Nothing hangs below the sill. */
  private trim(p: Float64Array, n?: Float64Array) { const top = Math.max(this.chin, this.sh.clear, this.tailLow) + 0.009; for (let i = 1; i < p.length; i += 3) { if (p[i] >= top) continue; const y = this.edge(p[i + 1]) + 0.009; if (p[i] < y) { p[i] = y; if (n) { n[i - 1] = n[i + 1] = 0; n[i] = -1; } } } }
  z(u: number) { return this.zN - u * this.L; }
  /** Half width of the body between the corners, without flares: drawn in at the waist, and a little towards both ends. */
  hw(z: number) { const m = (this.axF + this.axR) / 2, l = this.axF - this.axR, t = (z - m) / l; return this.W0 * (1 - 0.03 * t * t - (t > 0.45 ? 0.4 * (t - 0.45) ** 2 : 0) - 0.085 * smoothstep(0.1, 1, (this.axR - z) / (this.axR - this.zT))) - this.sh.coke * Math.exp(-((t / 0.24) ** 2)); }
  /** Height of the shoulder seen from the side: the belt line, raised over the wheels where the tyres need it. */
  shoulder(z: number) {
    const b = this.ys(-z), s = this.sh; let y = b;
    for (const [c, f] of [[this.axF, s.fendF], [this.axR, s.fendR]] as const) { const g = Math.exp(-(((z - c) / (this.rim * 1.9)) ** 2)); if (g < 1e-3) continue; const need = (2 * this.rim + (this.race || s.fendF > 0.05 ? 0.1 : 0.135)) * g + b * (1 - g), w = b + f * Math.exp(-(((z - c) / (this.rim * 2.3)) ** 2)), d = need - w, r = 0.05; y = Math.max(y, d > r ? need : d < -r ? w : w + ((d + r) * (d + r)) / (4 * r)); }
    return y;
  }
  /** Bonnet, ledges and deck as a field of heights over the car seen from above. */
  private field(x: number, z: number) { const s = this.sh, f = Math.min(Math.abs(x) / (this.hw(clamp(z, this.zR, this.zF)) - 0.03), 1.05), c = this.yc(-z), e = this.shoulder(z), n = 2.2 + (this.race || s.fendF > 0.04 ? 1.6 : 0) + this.k * 0.8, q = clamp((this.zT + 0.2 - z) / 0.17, 0, 1.1); return c + (e - c) * f ** n + s.lip * q * q * smoothstep(1.02, 0.86, f); }
  /** The side of the body at z, away from the wheels: heights and set-backs of lines 7 to 14. */
  private section(z: number): { y: number[]; v: number[] } {
    const q = this.school, sh = this.sh, top = this.shoulder(z), front = smoothstep(this.axF - 0.2 * this.R, lerp(this.zF, this.zN, 0.7), z), rear = smoothstep(this.axR + 0.2 * this.R, lerp(this.zR, this.zT, 0.7), z), low = this.edge(z), w = Math.min(lerp(this.yw[1], this.yw[0], (z - this.axR) / (this.axF - this.axR)), top - 0.026), rock = sh.clear + (this.race ? 0.09 : 0.125), u = w - (w - rock) * 0.09;
    const wheel = 1 - smoothstep(1, 1.8, Math.min(Math.abs(z - this.axF), Math.abs(z - this.axR)) / this.R), y = [top, w, u, lerp(rock, u, 0.62), lerp(rock, u, 0.24), rock, low, low + 0.012], v = q.door.map((d, i) => lerp(d, q.hip[i], wheel));
    const row = (h: number, end: number) => lerp(low, lerp(end, top, smoothstep(0.55, 1, h)), h); // bumpers run level round the corners
    if (front > 0) q.nose.forEach(([h, , c], i) => { y[i] = lerp(y[i], row(h, sh.nose * this.H), front); v[i] = lerp(v[i], c, front); }); if (rear > 0) q.tail.forEach(([h, , c], i) => { y[i] = lerp(y[i], row(h, sh.tail * this.H + sh.lip), rear); v[i] = lerp(v[i], c, rear); }); return { y, v };
  }
  /** Lower edge of the body: chin, sill, and a tail that ends high enough to show the tyres. */
  edge(z: number) { const c = this.sh.clear; return z > this.axF ? this.chin : z > this.axR ? c : lerp(c + 0.4 * (this.tailLow - c), this.tailLow, smoothstep(this.zR + 0.1, lerp(this.zR, this.zT, 0.5), z)); }
  /** Half width of the side at a height, with the swelling round the wheels. */
  private sideX(y: number, z: number, s = this.section(z)) {
    let i = 0; while (i < 5 && y < s.y[i + 1]) i++; const t = clamp((s.y[i] - y) / Math.max(s.y[i] - s.y[i + 1], 1e-3), 0, 1), v = lerp(s.v[i], s.v[i + 1], t); let out = 0;
    if (!this.box) for (const a of [this.axF, this.axR]) { const r = Math.hypot(z - a, (y - this.rim) * (y > this.rim ? 1 : 0.4)) - this.R; out = Math.max(out, this.flare * (1 - smoothstep(-0.05, 0.32, r)) * lerp(0.45, 1, smoothstep(this.sh.clear, this.rim * 1.1, y))); } return this.hw(z) - v + out;
  }
  // ---- The greenhouse
  private footX(z: number) { const s = this.sh; return this.hw(z) * lerp(s.cabW, s.cabR, smoothstep(this.z(s.cabin[1]), this.z(s.cabin[3]), z)) - 0.012; }
  /** Its key points on lines 0 to 5: windscreen foot, middle, head; roof (1 or 2); rear head, middle, foot. */
  private glasshouse(z0: number, z1: number, z2: number, z3: number) {
    const { H, sh, k } = this, len = z1 - z2, two = len > 0.75, bow = lerp(0.19, 0.075, k), bowR = lerp(0.13, 0.05, k), z = [z0, 0, z1, ...(two ? [lerp(z1, z2, 0.34), lerp(z1, z2, 0.7)] : [lerp(z1, z2, 0.42)]), z2, 0, z3], n = z.length; this.roofEnd = n - 3; z[1] = lerp(z0, z1, 0.5); z[n - 2] = lerp(z2, z3, 0.5);
    const top = [0, 0, H - Math.min(0.04, 0.045 * len + 0.006), ...(two ? [H + 0.002, H - sh.fall * 0.35 + 0.002] : [H]), H - (sh.fall + 0.02) * clamp(len, 0.4, 1), 0, 0], yF = sh.hood * H, yR = this.open ? this.yc(-z3) : sh.deck * H, arcF = sh.arcF * 0.55, arcR = sh.arcR * 0.55; top[0] = yF; top[n - 1] = yR; top[1] = lerp(yF, top[2], 0.5) + arcF * 0.8; z[1] += arcF * 0.6; top[n - 2] = lerp(top[n - 3], yR, 0.5) + arcR; z[n - 2] -= arcR * 0.2;
    // Bow of the screens seen from above, and the rail between them
    const back = z.map((_, i) => (i <= 2 ? -bow * lerp(1, 0.5, i / 2) : i >= n - 3 ? bowR * lerp(1, 0.55, (n - 1 - i) / 2) : 0)), rail: V3[] = [], foot: V3[] = []; const wide = (q: number) => { const t = invLerp(z1, z2, q); return this.rt * (1 - 0.035 * (2 * t - 0.7) ** 2 - 0.05 * t * t); };
    for (let i = 0; i < n; i++) { const zz = z[i] + back[i], fx = this.footX(zz), fy = this.field(fx, zz) + 0.012, rx = wide(z[i]), a = i <= 2 ? i / 2 : i >= n - 3 ? (n - 1 - i) / 2 : 1; foot.push([fx, fy, zz]); rail.push([lerp(fx - (i <= 2 ? 0.05 : 0.075), rx, a) + (a > 0 && a < 1 ? 0.012 : 0), a === 0 ? fy + 0.028 : a === 1 ? top[i] - sh.crown * (i === 2 ? 0.7 : i === n - 3 ? 0.8 : 1) : lerp(fy + 0.028, top[i === 1 ? 2 : n - 3] - sh.crown * 0.75, 0.5) + (i === 1 ? arcF : arcR) * 0.9, zz]); }
    const mid = z.map((q, i): V3 => [0, top[i], q]), row = (f: number) => mid.map((m, i): V3 => [rail[i][0] * f, lerp(m[1], rail[i][1], f ** 2.5), lerp(m[2], rail[i][2], f * f)]);
    this.keys = [mid, row(0.5), row(0.86), rail, rail.map((r, i): V3 => { const f = foot[i], u = clamp((r[1] - f[1]) / 0.35, 0, 1); return [(r[0] + f[0]) / 2 + 0.02 * u, (r[1] + f[1]) / 2 + 0.006 * u, (r[2] + f[2]) / 2]; }), foot];
  }
  /** Point of line j at place k of the greenhouse; smooth within each screen and the roof. */
  private green(j: number, k: number): V3 { const p = this.keys[j], i = Math.min(Math.floor(k), p.length - 2), t = k - i; if (t < 1e-6) return p[i]; const lo = i < 2 ? 0 : i < this.roofEnd ? 2 : this.roofEnd, hi = i < 2 ? 2 : i < this.roofEnd ? this.roofEnd : p.length - 1; return [0, 1, 2].map((q) => { const a = p[i][q], b = p[i + 1][q], m0 = i > lo ? (b - p[i - 1][q]) / 2 : b - a, m1 = i + 1 < hi ? (p[i + 2][q] - a) / 2 : b - a, t2 = t * t, t3 = t2 * t; return a * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + b * (3 * t2 - 2 * t3) + m1 * (t3 - t2); }) as V3; }

  /** Stations from nose to tail. Where a key point of the greenhouse falls close to a station of the body, the two become one. */
  private stations(): Station[] {
    const keys = this.keys[5], S: Station[] = []; const c1 = this.nose.at(this.arcF[8]), c2 = this.tail.at(this.arcR[8]), add = (z: number, kind: Station['kind'], a = 0, c = 0) => S.push({ z, kind, a, c, k: -1 });
    add(this.zF + this.nose.D * this.nose.at(this.arcF[7]).w, 'end'); add(this.zF + this.nose.D * c1.w, 'corner'); for (const [a, rb] of [[this.axF, this.rbF], [this.axR, this.rbR]]) for (let c = 0; c < 5; c++) add(a + rb * ARCH_Z[7][c], 'arch', a, c); add(this.zR - this.tail.D * c2.w, 'corner', 1); add(this.zR - this.tail.D * this.tail.at(this.arcR[7]).w, 'end', 1); let from = 2;
    keys.forEach((p, k) => {
      let best = -1, d = 0.13; for (let i = from; i < S.length - 1; i++) if (S[i].k < 0 && Math.abs(S[i].z - p[2]) < d) { d = Math.abs(S[i].z - p[2]); best = i; } const arch = S.findIndex((s, i) => i + 1 < S.length && s.kind === 'arch' && s.c < 4 && s.z >= p[2] && S[i + 1].z < p[2]); if (best < 0 && arch >= 0) best = Math.max(arch, from) === arch && S[arch].k < 0 ? arch : arch + 1; if (best < from) best = best < 0 ? -1 : from; if (best >= S.length - 1) best = S.length - 2;
      if (best >= 0 && S[best].k < 0) { S[best].k = k; from = best + 1; } else { let i = from; while (i < S.length - 1 && S[i].z > p[2]) i++; S.splice(i, 0, { z: p[2], kind: 'door', a: 0, c: 0, k }); from = i + 1; } });
    for (let i = 1; i < S.length - 2; i++) if (S[i].z - S[i + 1].z > 0.62 && !(S[i].kind === 'arch' && S[i].c < 4)) S.splice(i + 1, 0, { z: (S[i].z + S[i + 1].z) / 2, kind: 'door', a: 0, c: 0, k: -1 });
    // Stations between two key points take their place from the foot of the side glass
    const first = S.findIndex((s) => s.k === 0), last = S.findIndex((s) => s.k === keys.length - 1); S.forEach((s, i) => { if (s.k >= 0) return; if (i < first) return; if (i > last) { s.k = 99; return; } let a = i, b = i; while (S[a].k < 0 || !Number.isInteger(S[a].k)) a--; while (S[b].k < 0 || !Number.isInteger(S[b].k)) b++; s.k = lerp(S[a].k, S[b].k, clamp((keys[S[a].k][2] - s.z) / (keys[S[a].k][2] - keys[S[b].k][2]), 0.2, 0.8)); }); return S;
  }

  /** Put the corners of the cage in their places, join them, and crease the lines. */
  private cage(z0: number, z1: number, z2: number, z3: number): Cage {
    this.glasshouse(z0, z1, z2, z3); const C = new Cage(), T = this.stations(), n = T.length, { school: q, sh } = this, X = q.sharp, kEnd = this.keys[0].length - 1, i0 = T.findIndex((s) => s.k === 0), i1 = T.findIndex((s) => s.k === kEnd), G: number[][] = [], put = (i: number, j: number, p: V3) => ((G[i] ??= [])[j + 1] = C.v(p, i < 2 || i > n - 3 ? 0.25 : j < 6 ? (i >= i0 && i <= i1 ? 0.9 : 0.7) : 0.5));
    // Nose and tail, by rows; row 7 is the front edge of the bonnet, or the edge of the deck
    const face = (rear: boolean, r: number, j: number): V3 => { const arc = rear ? this.arcR : this.arcF, c = (rear ? this.tail : this.nose).at(arc[j]), D = rear ? this.tail.D : this.nose.D, hw = rear ? this.tail.hw : this.nose.hw, z = rear ? this.zR : this.zF, [h, mid, side] = (rear ? q.tail : q.nose)[r - 7], f = arc[j] / arc[7], v = Math.min(lerp(mid, side, f * f) + (rear ? sh.leanR : sh.lean) * h * h, D * 0.55), low = rear ? this.tailLow : this.chin, yt = lerp((rear ? sh.tail : sh.nose) * this.H + (rear ? sh.lip : 0), this.shoulder(rear ? this.zR - D * c.w : this.zF + D * c.w), f ** 2.4 * smoothstep(0.55, 1, h)); return [(hw - v) * c.u, r === 14 ? low + 0.012 : lerp(low, yt, h), z + (rear ? -1 : 1) * (D - v) * c.w]; };
    const flat = (i: number, j: number): V3 => { // bonnet and deck
      const rear = i > i1, a = rear ? i1 : i0, e = rear ? n - 1 : 0, t = clamp((T[i].z - T[a].z) / (T[e].z - T[a].z), 0, 1), k = this.green(Math.min(j, 5), T[a].k), o = face(rear, 7, j), S = T[i], x7 = this.sideX(this.shoulder(S.z), S.z), kx = j === 6 ? lerp(this.green(5, T[a].k)[0], this.sideX(this.shoulder(T[a].z), T[a].z), 0.55) : k[0], f = lerp(kx / this.sideX(this.shoulder(T[a].z), T[a].z), FAN[j], smoothstep(0, 0.8, t)), x = x7 * f * (j < 6 ? 1 : 1), z = lerp(lerp(j === 6 ? lerp(k[2], T[a].z, 0.5) : k[2], o[2], t), S.z, j >= 5 ? 0.5 * (j - 4) : 0); let y = this.field(x, z);
      if (!rear && sh.dome) y += sh.dome * [1, 1, 1.05, 0.1, 0, 0, 0][j] * smoothstep(1, 0.55, t); return [x, y, z]; };
    T.forEach((S, i) => {
      const end = i === 0 || i === n - 1, rear = i === n - 1, z = S.z, sec = this.section(z), rb = S.a === this.axF ? this.rbF : this.rbR, crn = S.kind === 'corner' ? S.a ? this.tail.at(this.arcR[8]) : this.nose.at(this.arcF[8]) : null, sx = (y: number, zz: number, v?: number): V3 => { if (crn) { const c = S.a ? this.tail : this.nose, sv = v ?? 0; return [(c.hw - sv) * crn.u, y, (S.a ? this.zR : this.zF) + (S.a ? -1 : 1) * (c.D - sv) * crn.w]; } return [v === undefined ? this.sideX(y, zz) : this.hw(zz) - v, y, zz]; };
      // Side: lines 7 to 14
      const arch = S.kind === 'arch', y8 = sec.y[1], hub = this.rim, crown = Math.max(Math.min(hub + rb, lerp(hub + this.R, y8, 0.45)), hub + this.R + 0.03);
      for (let j = 7; j <= 14; j++) {
        if (end) { put(i, j, face(rear, j, 7)); continue; } if (arch && S.c > 0 && S.c < 4 && j > 10) continue;
        let y = sec.y[j - 7], zz = z; if (arch) { zz = S.a + rb * ARCH_Z[j][S.c]; const out = S.c === 0 || S.c === 4; if (j === 10) y = out ? hub + rb * 0.74 : hub + (crown - hub) * (S.c === 2 ? 1 : 0.93); else if (j === 9) y = out ? lerp(y, lerp(hub + rb * 0.74, y8, 0.55), 0.5) : lerp(crown, y8, 0.55); else if (j === 11 && out) y = lerp(y, hub + rb * 0.36, 0.7); if (j > 8) y = Math.min(y, y8 - 0.012 * (j - 8)); }
        if (j === 7) { const p = sx(y, zz, crn ? sec.v[0] : undefined); put(i, j, p); } else if (j === 14) { const p = sx(sec.y[6], zz, crn ? sec.v[7] : undefined); if (!crn) p[0] -= sec.v[7] - sec.v[6]; p[1] = y; put(i, j, p); } else put(i, j, sx(y, zz, crn ? sec.v[j - 7] : undefined));
      }
      // Top: lines 0 to 6
      for (let j = 0; j < 7; j++) { if (end) put(i, j, face(rear, 7, j)); else if (i < i0 || i > i1) put(i, j, flat(i, j)); else if (j < 6) put(i, j, this.green(j, S.k)); else { const f = this.green(5, S.k), e = C.p[G[i][8]], u = 0.6; put(i, j, [lerp(f[0], e[0], u), Math.max(lerp(f[1], e[1], u) + 0.006, this.field(lerp(f[0], e[0], u), z)), lerp(f[2], e[2], u)]); } }
      G[i][0] = C.ghost(G[i][2]);
    });
    const F = [false, true].map((rear) => { const A = rear ? n - 1 : 0, R: number[][] = []; for (let r = 7; r <= 14; r++) { R[r] = []; for (let j = 0; j < 7; j++) R[r][j + 1] = r === 7 ? G[A][j + 1] : C.v(face(rear, r, j), j < 5 ? 0.5 : 0.25); R[r][8] = G[A][r + 1]; if (r === 7) R[r][0] = G[A][0]; else R[r][0] = C.ghost(R[r][2]); } return R; });
    // Faces of top and side
    const F0 = this.screenChart(false), B0 = this.screenChart(true), gh = (i: number) => T[i].k >= 0 && T[i].k < kEnd && T[i + 1].k <= kEnd, inArch = (i: number) => T[i].kind === 'arch' && T[i].c < 4 && T[i + 1].kind === 'arch';
    for (let i = 0; i < n - 1; i++) { const g = gh(i), k = T[i].k + 1e-6; for (let j = -1; j < 14; j++) {
      if (j >= 10 && inArch(i)) continue; let t: number = j < 7 ? TAG.top : TAG.side; if (g && j < 5) { const front = k < 2, back = k >= this.roofEnd; if (this.open && (j >= 3 || !front)) continue; t = TAG.cabin | (j >= 3 ? TAG.side | TAG.pane : front ? F0 | TAG.front : back ? B0 | TAG.back : TAG.top); } else if (g && j < 7 && T[i].z > z2 - 0.2) t = TAG.side;
      const a = G[i][j + 1], b = G[i][j + 2], c = G[i + 1][j + 2], d = G[i + 1][j + 1]; C.quad(a, b, c, d, j < 0 ? t | TAG.ghost : t); } }
    F.forEach((R, rear) => { for (let r = 7; r < 14; r++) for (let j = 0; j < 8; j++) { const t = (rear ? TAG.tail : TAG.nose) | (j ? 0 : TAG.ghost), a = R[r][j], b = R[r + 1][j], c = R[r + 1][j + 1], d = R[r][j + 1]; if (rear) C.quad(a, d, c, b, t); else C.quad(a, b, c, d, t); } });
    // Wheel arches: two rings of faces between the opening and the grid
    for (const [ax, rb, id] of [[this.axF, this.rbF, ROW.archF], [this.axR, this.rbR, ROW.archR]] as const) {
      const s = T.findIndex((t) => t.kind === 'arch' && t.a === ax), path = [[0, 13], [0, 12], [0, 11], [0, 10], [1, 10], [2, 10], [3, 10], [4, 10], [4, 11], [4, 12], [4, 13]], R0 = this.R / 0.975, w = this.box ? rb - this.R - 0.03 : Math.min(0.026, (rb - this.R) * 0.4), top = this.sideX(this.rim + this.R + 0.02, ax) + (this.box ? this.flare : 0), rings = [0, w].map((d) => path.map((_, k) => {
        const leg = k === 0 || k === 10, th = ((k - 1) / 8) * Math.PI, sg = k < 5 ? 1 : -1, r = R0 + d, zz = leg ? ax + sg * (r + (k === 10 && ax > 0 ? 0.012 : 0)) : ax + Math.cos(th) * r, y = leg ? this.edge(ax + sg * r) + (d ? 0 : 0.012) : this.rim + Math.sin(th) * r, own = this.sideX(y, zz) + (this.box ? this.flare * (leg ? 0.7 : 1) : 0), m = leg ? 0.15 : 0.35 + 0.35 * Math.sin(th); return C.v([lerp(own, Math.max(own, top - 0.004), m) + (d ? 0.0015 : 0), y, zz]); })), P = path.map(([c, j]) => G[s + c][j + 1]);
      for (let k = 0; k < 10; k++) { C.quad(rings[0][k], rings[0][k + 1], rings[1][k + 1], rings[1][k], TAG.side); C.quad(rings[1][k], rings[1][k + 1], P[k + 1], P[k], TAG.side); C.edge(rings[0][k], rings[0][k + 1], 0, id); C.edge(rings[1][k], rings[1][k + 1], this.box ? 3 : this.old ? 1 : 1.6); if (this.box) C.edge(P[k], P[k + 1], 2); }
    }
    // Creases. Along the car
    const along = (j: number, f: (i: number) => number) => { for (let i = 0; i < n - 1; i++) { const a = G[i][j + 1], b = G[i + 1][j + 1]; if (a !== undefined && b !== undefined && !(j > 10 && inArch(i))) C.edge(a, b, f(i), j + 1); } }, mz = (i: number) => (T[i].z + T[i + 1].z) / 2, body = (z: number, a: number, b: number) => smoothstep(this.axF + this.R * a, this.axF + this.R * (a - 1), z) * smoothstep(this.axR - this.R * b, this.axR - this.R * (b - 1), z);
    for (const j of [0, 1, 4, 6, 9, 10, 11, 14]) along(j, () => 0); along(3, (i) => (gh(i) ? 0.9 : 0)); along(2, (i) => (i < i0 ? X.power * smoothstep(0.98, 0.7, i0 ? (i0 - 1 - i) / i0 : 0) : 0)); along(5, (i) => (gh(i) ? (T[i].k < this.roofEnd ? 2.2 : sh.flow > 0.1 ? 0 : 1.8) : 0)); along(7, () => X.shoulder); along(8, (i) => Math.min(X.waist * smoothstep(this.zN, this.axF + this.R * 1.1, mz(i)), lerp(X.lampR, X.waist, smoothstep(this.zT, this.axR, mz(i))))); along(12, (i) => X.rocker * body(mz(i), 0.6, 0.6)); along(13, () => 2);
    // Across
    F.forEach((R, rear) => { const row = (r: number, s: number) => { for (let j = 0; j < 8; j++) C.edge(R[r][j], R[r][j + 1], s * (j === 7 && r > 7 ? 0.7 : 1), j ? r + 1 : 0); }; row(7, rear ? X.edge : X.lip); row(8, rear ? X.lampR : 0); row(9, rear ? X.lampR : X.shelfF * 0.6); row(10, rear ? X.shelfR : X.shelfF); row(11, 0); row(12, rear ? 0 : 1.4); row(13, 2); row(14, 0); for (const r of [9, 10]) { const a = rear ? n - 1 : 0, b = rear ? n - 2 : 1; const c = rear ? n - 3 : 2, s = rear ? X.shelfR : X.shelfF; C.edge(G[a][r + 1], G[b][r + 1], s * 0.85, r + 1); C.edge(G[b][r + 1], G[c][r + 1], s * 0.4, r + 1); } });
    const cross = (k: number, s: number, id: number, to = 3) => { const i = T.findIndex((t) => t.k === k); for (let j = -1; j < to; j++) C.edge(G[i][j + 1], G[i][j + 2], s, j < 0 ? 0 : id); }; cross(0, 2.6, ROW.foot); cross(2, 0.8, ROW.head); cross(this.roofEnd, sh.flow > 0.12 ? 0.2 : 1, ROW.rearHead); cross(kEnd, sh.flowT > 0.045 ? 1.4 : 2.6, ROW.rearFoot); return C;
  }
  /** Steep screens are drawn from the front in the mask, flat ones from above. */
  screenChart(rear: boolean): 1 | 2 | 3 { const [c0, c1, c2, c3] = this.sh.cabin; return (rear ? c3 - c2 : c1 - c0) * this.L > this.H * 0.36 ? TAG.top : rear ? TAG.tail : TAG.nose; }

  // ---- Questions about the finished surface
  hit(o: V3, d: V3, max = 6, skip: number = TAG.ghost) { return this.find.hit(o, d, max, skip); }
  /** The outline at `a` metres round from the middle of the nose (or tail): place and direction outwards. */
  out(a: number, rear: boolean): { x: number; z: number; nx: number; nz: number } { const c = rear ? this.tail : this.nose, z = rear ? this.zR : this.zF, s = rear ? -1 : 1; if (a >= c.len) { const q = z - s * (a - c.len); return { x: this.hw(q), z: q, nx: 1, nz: 0 }; } const p = c.at(a / c.len); return { x: p.u * c.hw, z: z + s * p.w * c.D, nx: p.nx, nz: s * p.nz }; }
  /** Point on the lower body, `a` metres round and at height y. A negative `a` lies on the car's right. */
  on(a: number, y: number, rear: boolean): Hit { const o = this.out(Math.abs(a), rear); let h: Hit | null = null; for (let k = 0; k < 14 && !h; k++) h = this.find.hit([Math.max(o.x, 2e-4) + o.nx * 0.12, y - k * 0.012, o.z + o.nz * 0.12], [-o.nx, 0, -o.nz], 0.7, TAG.ghost | TAG.cabin); if (!h) h = { p: [o.x, y, o.z], n: [o.nx, 0, o.nz], tag: 0 }; if (a < 0) { h.p[0] = -h.p[0]; h.n[0] = -h.n[0]; } return h; }
  /** Point on the side at z and height y. */
  side(z: number, y: number): Hit { return this.find.hit([2, y, z], [-1, 0, 0], 2.2, TAG.ghost | TAG.cabin) ?? { p: [this.hw(z), y, z], n: [1, 0, 0], tag: 0 }; }
  /** Bonnet, deck or ledge from above; under the cabin the height of the belt. */
  Y(x: number, z: number) { const h = this.find.hit([Math.max(Math.abs(x), 2e-4), 3, z], [0, -1, 0], 3, TAG.ghost | TAG.cabin); const f = this.field(x, z); return h && h.p[1] > f - 0.12 ? h.p[1] : f; }
  /** The point drawn at (a, b) in one of the four views of the mask. */
  from(chart: 0 | 1 | 2 | 3, a: number, b: number): Hit | null { const s = a < 0 ? -1 : 1, h = chart === 0 ? this.find.hit([2, b, a], [-1, 0, 0], 2, TAG.ghost) : chart === 1 ? this.up(b, a) : this.find.hit([Math.max(Math.abs(a), 2e-4), b, chart === 2 ? 4 : -4], [0, 0, chart === 2 ? -1 : 1], 8, TAG.ghost); if (h && ((chart === 1 && b < 0) || (chart > 1 && s < 0))) { h.p[0] = -h.p[0]; h.n[0] = -h.n[0]; } return h; }
  up(x: number, z: number): Hit | null { return this.find.hit([Math.max(Math.abs(x), 2e-4), 3, z], [0, -1, 0], 3, TAG.ghost); }
  roofY(x: number, z: number) { return this.up(x, z)?.p[1] ?? this.H; }
  /** The points of a line, from nose to tail or from the middle outwards. */
  line(id: number): V3[] { let l = this.lines.get(id); if (!l) { const at = this.skin.at; const part = chain(this.skin, id).map((c) => { const o = c.map((v): V3 => [at[v * 3], at[v * 3 + 1], at[v * 3 + 2]]); return id < 30 ? (o[0][2] < o[o.length - 1][2] ? o.reverse() : o) : o[0][0] > o[o.length - 1][0] && id < 50 ? o.reverse() : o; }); l = part.sort((p, q) => q[0][2] - p[0][2]).flat(); this.lines.set(id, l); } return l; }
  /** Where a line that runs along the car passes z. */
  at(j: number, z: number): V3 { const l = this.line(j + 1); let i = l.findIndex((p, k) => k > 0 && p[2] <= z && l[k - 1][2] > z); if (i < 0) i = z > l[0][2] ? 1 : l.length - 1; const a = l[i - 1], b = l[i], t = clamp((a[2] - z) / (a[2] - b[2] || 1), 0, 1); return [0, 1, 2].map((q) => lerp(a[q], b[q], t)) as V3; }
  /** Height of row j (7 to 13), `a` metres round from the middle of nose or tail. */
  row(j: number, a: number, rear: boolean) { const id = j + (rear ? 100 : 0); let l = this.belts.get(id); if (!l) { const c = rear ? this.tail : this.nose, z0 = rear ? this.zR : this.zF; l = this.line(j + 1).filter((p) => (rear ? p[2] < 0 : p[2] > 0)).map((p): [number, number] => { const d = rear ? z0 - p[2] : p[2] - z0; if (d <= 0) return [c.len - d, p[1]]; let lo = 0, hi = 1; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2, q = c.at(m); if (Math.atan2(p[0], d) > Math.atan2(q.u * c.hw, q.w * c.D)) lo = m; else hi = m; } return [lo * c.len, p[1]]; }).sort((p, q) => p[0] - q[0]); this.belts.set(id, l); } a = Math.abs(a); let i = 1; while (i < l.length - 1 && l[i][0] < a) i++; const [p, q] = [l[i - 1], l[i]]; return lerp(p[1], q[1], clamp((a - p[0]) / (q[0] - p[0] || 1), 0, 1)); }
  /** Metres round to the place z on the car's side. */
  round(z: number) { return z > this.zF ? this.nose.len * 0.8 : this.nose.len + this.zF - z; }
  /** Point of a screen or the side glass: `u` across (screens: 0 middle .. 1 pillar; side: z), t 0 foot .. 1 head. */
  screen(rear: boolean, u: number, t: number): Hit { const f = this.line(rear ? ROW.rearFoot : ROW.foot), h = this.line(rear ? ROW.rearHead : ROW.head), pick = (l: V3[]): V3 => { const q = clamp(u, 0, 1) * (l.length - 1), i = Math.min(Math.floor(q), l.length - 2); return [0, 1, 2].map((k) => lerp(l[i][k], l[i + 1][k], q - i)) as V3; }, a = pick(f), b = pick(h), p = [0, 1, 2].map((k) => lerp(a[k], b[k], t)) as V3, d: V3 = [0, 0, 0], ny = Math.hypot(b[2] - a[2]), nz = b[1] - a[1], l = Math.hypot(ny, nz) || 1; d[1] = -ny / l; d[2] = ((rear ? 1 : -1) * nz) / l; return this.find.hit([Math.max(p[0], 2e-4) - d[0] * 0.3, p[1] - d[1] * 0.3, p[2] - d[2] * 0.3], d, 0.8, TAG.ghost) ?? { p, n: [0, -d[1], -d[2]], tag: 0 }; }
  /** How far out the outer face of a wheel may stand so that the arch covers it. */
  wheelFace(a: number) { const k = a > 0 ? 0 : 1; if (!this.faces[k]) { let m = 9; for (const p of this.line(k ? ROW.archR : ROW.archF)) if (p[1] > this.rim * 1.02) m = Math.min(m, p[0]); this.faces[k] = m; } return this.faces[k]; }
}
export function cross(ax: number, ay: number, az: number, bx: number, by: number, bz: number): V3 { const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
