import * as THREE from 'three';
import { sign, type Sign } from './cockpitDials';
import { outline, type CabinStyle, type Kit, type V3 } from './cockpitParts';

type Pts = [number, number, number][];
/** Radius of the rim, of its tube, and how far the bottom is flattened. */
export const wheelSize = (s: CabinStyle) => (s === 'race' ? { R: 0.152, tr: 0.0158, flat: 0.78 } : s === 'classic' ? { R: 0.187, tr: 0.0122, flat: 1 } : { R: 0.176, tr: 0.0152, flat: s === 'modern' ? 0.86 : 1 });

/** The steering wheel, seen from the driver along -z, middle of the rim at the origin. */
export function steeringWheel(w: Kit, style: CabinStyle, mark: string) {
  const race = style === 'race', old = style === 'classic', modern = style === 'modern', { R, tr, flat } = wheelSize(style);
  // Middle line of the rim, a from the right counter-clockwise
  const line = (a: number): V3 => { const c = Math.cos(a), s = Math.sin(a); if (race) { const q = 2 / 3.4; return [Math.sign(c) * Math.abs(c) ** q * R * 0.98, Math.sign(s) * Math.abs(s) ** q * R * 0.76, 0]; } const y = s * R, e = R * 0.08, k = y + R * flat - e; return [c * R, flat < 1 && k < 0 ? e * Math.exp(k / e) - R * flat : y, 0]; };
  /** Point on the skin of the rim: a round the wheel, b round the tube (0 = outside, a quarter turn = towards the driver). */
  const thumb = (a: number) => { const e = Math.abs(Math.atan2(Math.sin(a), Math.abs(Math.cos(a)))) - 0.5; return Math.exp(-((e / 0.17) ** 2)) * (Math.sin(a) > 0 ? 1 : 0.4); }, at = (a: number, b: number, up = 0): { p: V3; n: V3 } => {
    const m = line(a), m2 = line(a + 0.004), tx = m2[0] - m[0], ty = m2[1] - m[1], l = Math.hypot(tx, ty) || 1, ox = ty / l, oy = -tx / l, bump = old || race ? 0 : thumb(a), rr = tr * (old ? 1 : 1.02 + 0.1 * bump * Math.max(0, -Math.cos(b))) + up, rz = tr * (old ? 1 : 1.2 + 0.2 * bump) + up; return { p: [m[0] + ox * Math.cos(b) * rr, m[1] + oy * Math.cos(b) * rr, Math.sin(b) * rz], n: [ox * Math.cos(b), oy * Math.cos(b), Math.sin(b)] }; };
  const SEAM = 2.72, groove = (b: number) => { const d = Math.atan2(Math.sin(b - SEAM), Math.cos(b - SEAM)) * tr; return -0.0011 * Math.exp(-((d / 0.0011) ** 2)) + 0.0005 * Math.exp(-(((Math.abs(d) - 0.003) / 0.002) ** 2)); };
  /** A stretch of covering from a0 to a1, drawn in where it meets the next one. */
  const cover = (m: string, a0: number, a1: number, seg: number) => w.sheet(m, (u, v) => { const a = a0 + (a1 - a0) * u, b = SEAM + (v * 2 - 1) * Math.PI, e = Math.min(u, 1 - u) * (a1 - a0) * R; return at(a, b, (old ? 0 : groove(b)) - 0.0016 * Math.exp(-((e / 0.0013) ** 2))).p; }, seg, 28, (_x, _y, z) => (z < -tr * 0.4 ? 0.7 : 1));
  if (old) { cover('rim', 0, Math.PI * 2, 120); for (const a of [0.7, Math.PI - 0.7, 0, Math.PI, -Math.PI / 2]) { const q = at(a, Math.PI / 2, 0.0002); w.turn('satin', [[0.0001, 0.0006], [0.0022, 0.0004], [0.0028, -0.0004]], q.p[0], q.p[1], q.p[2], [0, 0, 0], 10); } }
  else {
    // Leather above and below, punched leather (alcantara in a race car) where the hands lie
    const lo = race ? -0.95 : -0.62, hi = race ? 0.95 : 0.66, z: [string, number, number, number][] = [['grip', lo, hi, 40], ['rim', hi, Math.PI - hi, 70], ['grip', Math.PI - hi, Math.PI - lo, 40], ['rim', Math.PI - lo, Math.PI * 2 + lo, 60]]; for (const [m, a, b, n] of z) cover(m, a, b, n);
    // Cross stitch along the inside: two threads per step, one over the other
    const T: [V3, V3, V3][] = [], N = Math.round((R * 6.1) / 0.0062); for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, d = (Math.PI * 2) / N, k = 0.0031 / tr, q = at(a, SEAM - k, 0.0003), r = at(a + d * 0.62, SEAM + k, 0.0003), s = at(a + d * 0.62, SEAM - k, 0.0005), t = at(a, SEAM + k, 0.0005); T.push([q.p, r.p, q.n]); if (modern || race) T.push([s.p, t.p, s.n]); } w.threads('stitch', T, 0.00085);
    if (modern || race) w.sheet('cap', (u, v) => at(Math.PI / 2 + (u - 0.5) * (race ? 0.045 : 0.07), v * Math.PI * 2, 0.0004).p, 8, 24).setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 9 * 25 }, () => [0.5, 0.045, 0.03]).flat(), 3)); // a band marks straight ahead
  }
  const button = (s: Sign, x: number, y: number, z: number, bw = 0.0165, bh = 0.0105, tint?: THREE.Color) => { w.box('gloss', bw + 0.0022, bh + 0.0022, 0.002, x, y, z, 0.0009, [0, 0, 0], 0.5); w.box('rubber', bw, bh, 0.0045, x, y, z + 0.002, 0.0018); w.icon(sign(s), Math.min(bw * 0.92, bh * 1.8), x, y, z + 0.0044, [0, 0, 0], tint); };
  if (old) {
    for (const a of [0, Math.PI, -Math.PI / 2]) { const L = R - 0.009, s = outline([[0.02, -0.0135, 0.004], [L, -0.0095, 0.002], [L, 0.0095, 0.002], [0.02, 0.0135, 0.004]]); for (const d of [0.055, 0.084, 0.111, 0.136]) { const h = new THREE.Path(); h.absarc(d, 0, 0.0072 - (d - 0.055) * 0.03, 0, Math.PI * 2, true); s.holes.push(h); } w.plate('satin', s, 0.0022, 0, 0, -0.012, 0.0005, 1, [0, 0, a]); }
    w.turn('gloss', [[0.0001, 0.0135], [0.012, 0.0125], [0.021, 0.008], [0.026, 0.002], [0.03, -0.012]], 0, 0, 0, [0, 0, 0], 40); w.turn('metal', [[0.026, 0.002], [0.0285, 0.0055], [0.032, 0.0035], [0.034, -0.001], [0.034, -0.012]], 0, 0, 0, [0, 0, 0], 40); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; w.turn('metal', [[0.0001, 0.003], [0.002, 0.003], [0.0026, 0.0015], [0.0026, 0]], Math.cos(a) * 0.041, Math.sin(a) * 0.041, -0.0105, [0, 0, 0], 6); } w.turn('satin', [[0.034, -0.0095], [0.047, -0.0095], [0.047, -0.013]], 0, 0, 0, [0, 0, 0], 40); emblem(w, mark, 0.0142); return;
  }
  if (race) {
    // Carbon plate, bolted to the hub; coloured buttons with their names, thumb wheels, turn switches
    const pts: Pts = [[-0.075, -0.082, 0.018], [0.075, -0.082, 0.018], [0.118, -0.03, 0.02], [0.128, 0.02, 0.016], [0.108, 0.078, 0.022], [-0.108, 0.078, 0.022], [-0.128, 0.02, 0.016], [-0.118, -0.03, 0.02]]; w.plate('accent', outline(pts), 0.009, 0, 0, -0.012, 0.0022); for (const s of [-1, 1]) for (const y of [0.045, -0.045]) w.box('accent', 0.03, 0.02, 0.008, s * (y > 0 ? 0.133 : 0.127), y, -0.007, 0.003, [0, 0, -s * Math.sign(y) * 0.12]);
    const C: [Sign, number, number, number][] = [['pit', 0x1f9a45, -0.099, 0.052], ['radio', 0x2a62c0, 0.099, 0.052], ['flash', 0xe8e8e4, -0.103, 0.023], ['drink', 0xe0a818, 0.103, 0.023], ['rain', 0x2a62c0, -0.099, -0.006], ['n', 0xc8261a, 0.099, -0.006], ['tcup', 0x26282b, -0.086, -0.036], ['absup', 0x26282b, 0.086, -0.036]].map((q) => q as [Sign, number, number, number]);
    for (const [s, c, x, y] of C) { w.turn('satin', [[0.0108, 0], [0.0108, 0.0038], [0.0095, 0.005], [0.0088, 0.0038]], x, y, -0.001, [0, 0, 0], 24); w.add('cap', new THREE.LatheGeometry([[0.0001, 0.0088], [0.005, 0.0085], [0.0075, 0.0073], [0.0083, 0.0054], [0.0085, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 24).rotateX(Math.PI / 2).translate(x, y, 0), 0.8, new THREE.Color(c)); w.icon(sign(s), 0.0165, x, y - 0.0148, 0.0004); }
    for (const [s, x, y] of [['bias', -0.047, -0.052], ['map', 0, -0.057], ['diff', 0.047, -0.052]] as [Sign, number, number][]) { w.turn('satin', [[0.0165, 0], [0.0165, 0.002], [0.014, 0.003]], x, y, -0.001, [0, 0, 0], 28); w.turn('cap', [[0.0001, 0.016], [0.0092, 0.0156], [0.0108, 0.0135], [0.0125, 0.004], [0.0125, 0.002]], x, y, 0, [0, 0, 0], 14, 0.045); w.box('print', 0.0014, 0.0085, 0.0008, x, y + 0.0045, 0.0162, 0.0003); w.icon(sign(s), 0.02, x, y - 0.0205, 0.0004); }
    for (const s of [-1, 1]) for (const y of [-0.066, 0.064]) w.turn('satin', [[0.0001, 0.001], [0.0022, 0.001], [0.0022, 0.0026], [0.0042, 0.0026], [0.0046, 0]], s * (y < 0 ? 0.066 : 0.09), y, 0, [0, 0, 0], 16);
    w.frame('satin', [[-0.077, -0.0215, 0.005], [0.077, -0.0215, 0.005], [0.077, 0.0475, 0.005], [-0.077, 0.0475, 0.005]], 0.0035, 0.0055, 0, 0, 0, 0.0008); w.box('gloss', 0.149, 0.064, 0.006, 0, 0.013, 0.0035, 0.002);
  } else {
    // Two arms and a leg. Each arm carries a panel of buttons in a thin satin frame
    for (const s of [1, -1]) {
      const M = (p: Pts): Pts => (s > 0 ? p : p.map(([x, y, r]) => [-x, y, r] as [number, number, number]).reverse()), arm = M([[0.03, -0.037, 0.01], [0.085, -0.034, 0.02], [R - 0.004, -0.016, 0.006], [R - 0.003, 0.024, 0.006], [0.09, 0.031, 0.02], [0.03, 0.036, 0.01]]); w.plate('rubber', outline(arm), 0.012, 0, 0, -0.017, 0.0035);
      const pod = M([[0.063, -0.0275, 0.008], [0.119, -0.0215, 0.012], [0.139, -0.007, 0.008], [0.139, 0.014, 0.008], [0.119, 0.0235, 0.01], [0.063, 0.0245, 0.008]]); w.plate('gloss', outline(pod), 0.0015, 0, 0, -0.0012, 0.0007); w.frame('satin', pod, 0.0022, 0.0022, 0, 0, -0.0005, 0.0006, 0.75);
      if (modern) { const L: [Sign, number, number][] = s < 0 ? [['phone', 0.078, 0.0125], ['voice', 0.099, 0.0125], ['left', 0.078, -0.0145], ['right', 0.0985, -0.0135]] : [['plus', 0.078, 0.0125], ['minus', 0.099, 0.0125], ['mode', 0.078, -0.0145], ['lane', 0.0985, -0.0135]]; for (const [q, x, y] of L) button(q, s * x, y, 0.0008, 0.0178, 0.0112); w.turn('satin', [[0.0062, -0.0068], [0.0066, -0.006], [0.0066, 0.006], [0.0062, 0.0068]], s * 0.1235, 0.0005, 0.0002, [0, Math.PI / 2, 0], 26, 0.8); w.box('gloss', 0.016, 0.0165, 0.0015, s * 0.1235, 0.0005, 0.0012, 0.0006, [0, 0, 0], 0.3); }
      else { w.box('rubber', 0.03, 0.017, 0.005, s * 0.085, 0.0, 0.001, 0.003); w.icon(sign(s < 0 ? 'voice' : 'ok'), 0.02, s * 0.085, 0, 0.0037); }
      // Leg of two bars
      const x0 = s * 0.017, x1 = s * 0.0235; w.plate('satin', outline(M([[Math.abs(x0) - 0.0055, -0.04, 0.002], [Math.abs(x1) - 0.0055, -R * flat + 0.004, 0.002], [Math.abs(x1) + 0.006, -R * flat + 0.004, 0.002], [Math.abs(x0) + 0.0065, -0.04, 0.002]].reverse() as Pts)), 0.005, 0, 0, -0.011, 0.0018, 0.8);
    }
    // The pad: a soft cushion with a stitched edge and the maker's sign in a sunk ring
    const pad = (r: number, a: number, h: number): V3 => { const c = Math.cos(a), s = Math.sin(a), q = 2 / 3.2, x = Math.sign(c) * Math.abs(c) ** q, y = Math.sign(s) * Math.abs(s) ** q; return [x * r * (0.0585 - 0.004 * y), y * r * 0.0445 - 0.004, h]; };
    w.sheet(modern ? 'dash' : 'rim', (u, v) => { const r = 1 - (1 - v) ** 1.6, g = Math.exp(-(((r - 0.86) / 0.022) ** 2)), k = Math.exp(-(((r * 0.05 - 0.0165) / 0.0009) ** 2)); return pad(r, u * Math.PI * 2, 0.0185 * Math.sqrt(Math.max(0, 1 - r ** 6)) + 0.0002 - 0.0014 * g - 0.0008 * k); }, 72, 34); { const T: [V3, V3, V3][] = []; for (let i = 0; i < 92; i++) { const a = (i / 92) * Math.PI * 2, r = 0.905, h = 0.0185 * (1 - r ** 6) ** 0.5 + 0.0004; T.push([pad(r, a, h), pad(r, a + 0.042, h), [0, 0, 1]]); } w.threads('stitch', T, 0.0008, 0.9); }
    w.plate('gloss', outline([[-0.066, -0.054, 0.02], [0.066, -0.054, 0.02], [0.066, 0.046, 0.02], [-0.066, 0.046, 0.02]]), 0.004, 0, 0, -0.006, 0.002, 0.4); w.turn('metal', [[0.0135, 0], [0.0148, 0.0016], [0.0162, 0.0004]], 0, -0.004, 0.0184, [0, 0, 0], 36); w.turn('gloss', [[0.0001, 0.0006], [0.0138, 0.0004]], 0, -0.004, 0.0184, [0, 0, 0], 36); emblem(w, mark, 0.0192);
  }
  // Shift paddles behind the wheel, dished, with their sign
  if (style !== 'older') for (const s of [1, -1]) { const x = race ? 0.117 : 0.128; w.sheet(race ? 'accent' : 'rubber', (u, v) => { const y = (v - 0.5) * (race ? 0.088 : 0.074), q = u - 0.5; return [s * (x + 0.012 * v + q * (0.03 - 0.012 * v * v)), y + (race ? 0.018 : 0.024), -0.036 + 0.006 * Math.cos(q * 2.4) - 0.004 * (2 * v - 1) ** 2]; }, 8, 16, 0.85, s < 0); w.icon(sign(s > 0 ? 'plus' : 'minus'), 0.012, s * (x + 0.008), race ? 0.05 : 0.046, -0.0292, [0, 0, 0]); }
}

/** The maker's sign on the horn pad, in relief. */
function emblem(w: Kit, mark: string, z: number) {
  const bar = (x0: number, y0: number, x1: number, y1: number, t = 0.0022) => w.box('metal', Math.hypot(x1 - x0, y1 - y0), t, 0.0016, (x0 + x1) / 2, (y0 + y1) / 2 - 0.004, z, 0.0007, [0, 0, Math.atan2(y1 - y0, x1 - x0)]), r = 0.0085;
  if (mark === 'chevron' || mark === 'peak') { bar(-r, -0.004, 0, 0.005); bar(0, 0.005, r, -0.004); } else if (mark === 'cross') { bar(-r, 0, r, 0); bar(0, -r, 0, r); } else if (mark === 'bar' || mark === 'wave') { bar(-r, 0.002, r, 0.002); bar(-r * 0.7, -0.003, r * 0.7, -0.003); } else if (mark === 'star') for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI + Math.PI / 2; bar(-Math.cos(a) * r, -Math.sin(a) * r, Math.cos(a) * r, Math.sin(a) * r, 0.0016); } else if (mark === 'wing') { bar(-r, 0.004, 0, -0.002); bar(0, -0.002, r, 0.004); } else { bar(-r * 0.7, 0, 0, r * 0.9); bar(0, r * 0.9, r * 0.7, 0); bar(r * 0.7, 0, 0, -r * 0.9); bar(0, -r * 0.9, -r * 0.7, 0); }
}
