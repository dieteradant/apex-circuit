import { clamp, lerp, loopDelta, wrap, smooth } from '../core/math';

export type Surface = 'asphalt' | 'kerb' | 'grass' | 'gravel';
export type RunoffKind = 'grass' | 'gravel' | 'asphalt';
export type Scenery = 'park' | 'speedway' | 'technical' | 'alpine' | 'coast' | 'city' | 'forest' | 'endurance';
export interface TrackDef {
  id: string; name: string; place: string; kind: string; blurb: string;
  /** Control points: x, z, height, [width], [bank in degrees, + leans into the turn] */
  points: [number, number, number, number?, number?][];
  width: number; runoff: number; scenery: Scenery;
  autoBank?: number;        // max automatic camber, degrees
  runoffKind?: RunoffKind;  // default surface beyond the kerb
  start?: number;           // start line position as fraction of the control-point loop
  pitSide: 1 | -1;          // +1 = left of the track in the default direction
  time: 'dawn' | 'noon' | 'sunset' | 'night';
  laps: number;             // sensible default race length
  cliff?: boolean;          // rock wall on one side, drop on the other
  smoothing?: number;
}
export interface SurfaceHit { y: number; nx: number; ny: number; nz: number; surface: Surface; s: number; d: number; i: number; t: number }

export const KERB_W = 1.3;
export const PIT_GAP = 5, PIT_W = 6;
/** Metres of slip road joining the road to the pit lane at each end, and seconds a tyre change takes. */
export const PIT_SLIP = 44, PIT_STOP = 5;
/** Middle of the driving lane and of the boxes, metres from the road edge. */
export const PIT_LANE = PIT_GAP + 1.5, PIT_BOX = PIT_GAP + 4.6;
const DS = 2;

/** A closed circuit sampled every ~2 m, with one analytic cross-section used by physics and rendering alike. */
export class Track {
  n = 0; ds = DS; length = 0;
  x!: Float64Array; y!: Float64Array; z!: Float64Array;
  tx!: Float64Array; tz!: Float64Array;     // horizontal unit tangent
  lx!: Float64Array; lz!: Float64Array;     // horizontal unit left
  slope!: Float64Array;                      // dy/ds
  bank!: Float64Array;                       // dy/d(left)
  half!: Float64Array;                       // half road width
  kappa!: Float64Array;                      // centreline curvature, + = left
  barL!: Float64Array; barR!: Float64Array;  // barrier distance from centre
  kerbL!: Uint8Array; kerbR!: Uint8Array;
  runL!: RunoffKind[]; runR!: RunoffKind[];
  line!: Float64Array;                       // racing line lateral offset
  lineK!: Float64Array;                      // racing line curvature
  lx2!: Float64Array; lz2!: Float64Array;    // racing line world xz
  pit = { side: 1 as 1 | -1, from: 0, to: 0, boxFrom: 0, boxTo: 0 };
  readonly key: string;

  constructor(readonly def: TrackDef, readonly reverse = false) {
    this.key = def.id + (reverse ? ':r' : '');
    this.buildCentre();
    this.buildEdges();
    this.buildLine();
  }

  private buildCentre() {
    let pts = this.def.points.map((p) => ({ x: p[0], z: p[1], y: p[2], w: (p[3] ?? this.def.width) / 2, b: p[4] ?? 0 }));
    const m = pts.length;
    const shift = Math.floor((this.def.start ?? 0) * m) % m;
    pts = pts.slice(shift).concat(pts.slice(0, shift));
    // Dense centripetal Catmull-Rom
    const dense: { x: number; y: number; z: number; w: number; b: number }[] = [];
    for (let i = 0; i < m; i++) {
      const p0 = pts[(i + m - 1) % m], p1 = pts[i], p2 = pts[(i + 1) % m], p3 = pts[(i + 2) % m];
      const k = (a: typeof p0, b: typeof p0) => Math.max(1e-3, Math.sqrt(Math.hypot(a.x - b.x, a.z - b.z)));
      const t0 = 0, t1 = t0 + k(p0, p1), t2 = t1 + k(p1, p2), t3 = t2 + k(p2, p3);
      const steps = Math.max(8, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z)));
      for (let j = 0; j < steps; j++) {
        const t = lerp(t1, t2, j / steps);
        const cr = (a: number, b: number, c: number, d: number) => {
          const A1 = ((t1 - t) * a + (t - t0) * b) / (t1 - t0), A2 = ((t2 - t) * b + (t - t1) * c) / (t2 - t1), A3 = ((t3 - t) * c + (t - t2) * d) / (t3 - t2);
          const B1 = ((t2 - t) * A1 + (t - t0) * A2) / (t2 - t0), B2 = ((t3 - t) * A2 + (t - t1) * A3) / (t3 - t1);
          return ((t2 - t) * B1 + (t - t1) * B2) / (t2 - t1);
        };
        const u = smooth(j / steps);
        dense.push({ x: cr(p0.x, p1.x, p2.x, p3.x), z: cr(p0.z, p1.z, p2.z, p3.z), y: cr(p0.y, p1.y, p2.y, p3.y), w: lerp(p1.w, p2.w, u), b: lerp(p1.b, p2.b, u) });
      }
    }
    // Uniform resample
    const resample = (src: typeof dense) => {
      const cum = [0];
      for (let i = 1; i <= src.length; i++) cum.push(cum[i - 1] + Math.hypot(src[i % src.length].x - src[i - 1].x, src[i % src.length].z - src[i - 1].z));
      const L = cum[src.length], n = Math.round(L / DS), out: typeof dense = [];
      let j = 0;
      for (let i = 0; i < n; i++) {
        const s = (i * L) / n;
        while (cum[j + 1] < s) j++;
        const f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1), a = src[j], b = src[(j + 1) % src.length];
        out.push({ x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), z: lerp(a.z, b.z, f), w: lerp(a.w, b.w, f), b: lerp(a.b, b.b, f) });
      }
      return { out, L };
    };
    let { out, L } = resample(dense);
    // Smooth curvature and height so corners have entry/exit transitions
    const passes = this.def.smoothing ?? 40;
    for (let p = 0; p < passes; p++) {
      const c = out.map((q) => ({ ...q })), n = out.length;
      for (let i = 0; i < n; i++) {
        const a = c[(i + n - 1) % n], b = c[(i + 1) % n];
        out[i].x = c[i].x * 0.5 + (a.x + b.x) * 0.25;
        out[i].z = c[i].z * 0.5 + (a.z + b.z) * 0.25;
      }
    }
    for (let p = 0; p < 160; p++) {
      const n = out.length, y = out.map((q) => q.y), b = out.map((q) => q.b);
      for (let i = 0; i < n; i++) {
        out[i].y = y[i] * 0.5 + (y[(i + n - 1) % n] + y[(i + 1) % n]) * 0.25;
        out[i].b = b[i] * 0.5 + (b[(i + n - 1) % n] + b[(i + 1) % n]) * 0.25;
      }
    }
    ({ out, L } = resample(out));
    if (this.reverse) out = [out[0], ...out.slice(1).reverse()];
    const n = (this.n = out.length);
    this.length = L; this.ds = L / n;
    const f = () => new Float64Array(n);
    this.x = f(); this.y = f(); this.z = f(); this.tx = f(); this.tz = f(); this.lx = f(); this.lz = f();
    this.slope = f(); this.bank = f(); this.half = f(); this.kappa = f();
    out.forEach((q, i) => { this.x[i] = q.x; this.y[i] = q.y; this.z[i] = q.z; this.half[i] = q.w; });
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n;
      const dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], h = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / h; this.tz[i] = dz / h;
      this.lx[i] = this.tz[i]; this.lz[i] = -this.tx[i]; // up × tangent
      this.slope[i] = (this.y[b] - this.y[a]) / h;
    }
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n;
      this.kappa[i] = (this.tz[a] * this.tx[b] - this.tx[a] * this.tz[b]) / (2 * this.ds);
    }
    this.kappa = blur(this.kappa, 3);
    const maxAuto = ((this.def.autoBank ?? 3) * Math.PI) / 180;
    const k = blur(this.kappa, 10);
    for (let i = 0; i < n; i++) {
      const auto = clamp(k[i] * 60 * maxAuto, -maxAuto, maxAuto);
      const explicit = (Math.sign(k[i]) * out[i].b * Math.PI) / 180 * clamp(Math.abs(k[i]) * 400, 0, 1);
      this.bank[i] = -Math.tan(auto + explicit);
    }
    this.bank = blur(this.bank, 12);
  }

  private buildEdges() {
    const { n, def } = this;
    this.barL = new Float64Array(n); this.barR = new Float64Array(n);
    this.kerbL = new Uint8Array(n); this.kerbR = new Uint8Array(n);
    this.runL = new Array(n); this.runR = new Array(n);
    const base = def.runoffKind ?? 'grass';
    const kb = blur(this.kappa, 6);
    const wantL = new Float64Array(n), wantR = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const w = this.half[i], k = kb[i];
      const sharp = clamp(Math.abs(k) * 60, 0, 1);
      // More room on the outside of (and just after) corners
      let after = 0;
      for (let j = 0; j < 45; j += 3) { const q = kb[(i + n - j) % n]; if (Math.abs(q) > Math.abs(after)) after = q; }
      const out = clamp(Math.abs(after) * 70, 0, 1) * def.runoff * 0.9;
      wantL[i] = w + KERB_W + def.runoff + (after < 0 ? out : 0);
      wantR[i] = w + KERB_W + def.runoff + (after > 0 ? out : 0);
      const kerbHere = Math.abs(k) > 0.0045;
      let nearK = 0;
      for (let j = -10; j <= 14; j += 2) { const q = kb[wrap(i - j, n)]; if (Math.abs(q) > Math.abs(nearK)) nearK = q; }
      if (kerbHere || Math.abs(nearK) > 0.006) { this.kerbL[i] = 1; this.kerbR[i] = 1; }
      const trap: RunoffKind = base === 'grass' && sharp > 0.55 && def.runoff > 6 ? 'gravel' : base;
      this.runL[i] = after < 0 ? trap : base;
      this.runR[i] = after > 0 ? trap : base;
    }
    // Pit lane runs beside the start straight: find how long it stays straight
    const side = (this.reverse ? -def.pitSide : def.pitSide) as 1 | -1;
    let a = 0, b = 0;
    while (a < 170 && Math.abs(kb[wrap(-a - 1, n)]) < 0.0035) a++;
    while (b < 110 && Math.abs(kb[b + 1]) < 0.0035) b++;
    this.pit = { side, from: wrap(-a, n) * this.ds, to: b * this.ds, boxFrom: wrap(Math.round(62 / this.ds) - a, n) * this.ds, boxTo: wrap(b - Math.round(66 / this.ds), n) * this.ds };
    const want = side > 0 ? wantL : wantR, run = side > 0 ? this.runL : this.runR;
    for (let i = -a - 14; i <= b + 14; i++) { // the walls are smoothed over 14 samples: open them that much early, or they close the lane off
      const j = wrap(i, n);
      want[j] = Math.max(want[j], this.half[j] + PIT_GAP + PIT_W + 2.5);
      if (i < -a || i > b) continue;
      run[j] = base === 'gravel' ? 'grass' : run[j] === 'gravel' ? 'grass' : run[j];
    }
    // Never let the verge fold over itself or overlap another part of the circuit
    const cell = 40, grid = new Map<string, number[]>();
    for (let i = 0; i < n; i += 2) {
      const key = `${Math.floor(this.x[i] / cell)},${Math.floor(this.z[i] / cell)}`;
      (grid.get(key) ?? grid.set(key, []).get(key)!).push(i);
    }
    for (let i = 0; i < n; i++) {
      const k = kb[i];
      if (k > 0.004) wantL[i] = Math.min(wantL[i], 0.82 / k);
      if (k < -0.004) wantR[i] = Math.min(wantR[i], -0.82 / k);
      const cx = Math.floor(this.x[i] / cell), cz = Math.floor(this.z[i] / cell);
      for (let gx = -2; gx <= 2; gx++) for (let gz = -2; gz <= 2; gz++) for (const j of grid.get(`${cx + gx},${cz + gz}`) ?? []) {
        if (Math.abs(loopDelta(i, j, n)) * this.ds < 90) continue;
        const dx = this.x[j] - this.x[i], dz = this.z[j] - this.z[i], dist = Math.hypot(dx, dz);
        const lim = dist / 2 - 1.2, onLeft = dx * this.lx[i] + dz * this.lz[i] > 0;
        if (onLeft) wantL[i] = Math.min(wantL[i], lim); else wantR[i] = Math.min(wantR[i], lim);
      }
    }
    const floor = (arr: Float64Array) => { // running minimum then blur keeps walls smooth
      const lo = new Float64Array(n);
      for (let i = 0; i < n; i++) { let v = 1e9; for (let j = -7; j <= 7; j++) v = Math.min(v, arr[wrap(i + j, n)]); lo[i] = v; }
      const s = blur(lo, 7);
      for (let i = 0; i < n; i++) s[i] = Math.max(s[i], this.half[i] + 0.9);
      return s;
    };
    this.barL = floor(wantL); this.barR = floor(wantR);
    for (let i = 0; i < n; i++) {
      if (this.barL[i] < this.half[i] + KERB_W + 0.3) this.kerbL[i] = 0;
      if (this.barR[i] < this.half[i] + KERB_W + 0.3) this.kerbR[i] = 0;
    }
  }

  /** Minimum-curvature racing line by multi-scale biharmonic relaxation. */
  private buildLine() {
    const n = this.n, off = new Float64Array(n), lim = new Float64Array(n);
    for (let i = 0; i < n; i++) lim[i] = this.half[i] - 1.6;
    for (const st of [40, 24, 14, 8, 5, 3, 2, 1]) {
      const iters = st > 10 ? 40 : st > 2 ? 70 : 50;
      for (let it = 0; it < iters; it++) for (let i = 0; i < n; i++) {
        const a = wrap(i - st, n), b = wrap(i + st, n), c = wrap(i - 2 * st, n), d = wrap(i + 2 * st, n);
        const X = (q: number) => this.x[q] + this.lx[q] * off[q], Z = (q: number) => this.z[q] + this.lz[q] * off[q];
        const px = (4 * (X(a) + X(b)) - X(c) - X(d)) / 6, pz = (4 * (Z(a) + Z(b)) - Z(c) - Z(d)) / 6;
        const t = (px - this.x[i]) * this.lx[i] + (pz - this.z[i]) * this.lz[i];
        off[i] = clamp(lerp(off[i], t, 0.8), -lim[i], lim[i]);
      }
    }
    this.line = blur(off, 3);
    this.lx2 = new Float64Array(n); this.lz2 = new Float64Array(n); this.lineK = new Float64Array(n);
    for (let i = 0; i < n; i++) { this.lx2[i] = this.x[i] + this.lx[i] * this.line[i]; this.lz2[i] = this.z[i] + this.lz[i] * this.line[i]; }
    const h = 3;
    for (let i = 0; i < n; i++) {
      const a = wrap(i - h, n), b = wrap(i + h, n);
      const ax = this.lx2[i] - this.lx2[a], az = this.lz2[i] - this.lz2[a], bx = this.lx2[b] - this.lx2[i], bz = this.lz2[b] - this.lz2[i];
      const cross = az * bx - ax * bz, la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), lc = Math.hypot(ax + bx, az + bz);
      this.lineK[i] = (2 * cross) / (la * lb * lc || 1);
    }
    this.lineK = blur(this.lineK, 2);
  }

  /** Nearest sample, searching around a hint; hint < 0 searches everything. */
  locate(x: number, z: number, hint: number): number {
    const n = this.n, D = (i: number) => (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2;
    if (hint < 0) {
      let best = 0, bd = Infinity;
      for (let i = 0; i < n; i++) { const d = D(i); if (d < bd) { bd = d; best = i; } }
      return best;
    }
    let i = hint, d = D(i);
    for (;;) {
      const a = i + 1 === n ? 0 : i + 1, b = i === 0 ? n - 1 : i - 1, da = D(a), db = D(b);
      if (da < d) { i = a; d = da; } else if (db < d) { i = b; d = db; } else return i;
    }
  }

  /** Surface under a world xz position. `hint` must be a sample index near the point. */
  query(x: number, z: number, hint: number, out: SurfaceHit): SurfaceHit {
    const n = this.n;
    let i = this.locate(x, z, hint);
    let d0 = (x - this.x[i]) * this.tx[i] + (z - this.z[i]) * this.tz[i];
    if (d0 < 0) { i = i === 0 ? n - 1 : i - 1; d0 = (x - this.x[i]) * this.tx[i] + (z - this.z[i]) * this.tz[i]; }
    const j = i + 1 === n ? 0 : i + 1;
    const d1 = (x - this.x[j]) * this.tx[j] + (z - this.z[j]) * this.tz[j];
    const t = clamp(d0 / (d0 - d1 || 1), 0, 1);
    const lx = lerp(this.lx[i], this.lx[j], t), lz = lerp(this.lz[i], this.lz[j], t);
    const d = (x - lerp(this.x[i], this.x[j], t)) * lx + (z - lerp(this.z[i], this.z[j], t)) * lz;
    const h0 = this.heightAt(i, d), h1 = this.heightAt(j, d);
    const latA = this.latSlope(i, d), latB = this.latSlope(j, d);
    const lat = lerp(latA, latB, t), lon = lerp(this.slope[i], this.slope[j], t);
    const tx = lz * -1, tz = lx; // tangent from left
    // n = T × L with T=(tx,lon,tz), L=(lx,lat,lz)
    let nx = lon * lz - tz * lat, ny = tz * lx - tx * lz, nz = tx * lat - lon * lx;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    out.y = lerp(h0, h1, t); out.nx = nx; out.ny = ny; out.nz = nz;
    out.i = i; out.t = t; out.d = d; out.s = (i + t) * this.ds;
    out.surface = this.surfaceAt(i, d);
    return out;
  }

  surfaceAt(i: number, d: number): Surface {
    const e = Math.abs(d) - this.half[i];
    if (e <= 0) return 'asphalt';
    const left = d > 0;
    if (e <= KERB_W && (left ? this.kerbL[i] : this.kerbR[i])) return 'kerb';
    if (this.inPitLane(i, d) || this.onSlip(i, d)) return 'asphalt';
    return left ? this.runL[i] : this.runR[i];
  }

  inPitRange(i: number) {
    const s = i * this.ds, { from, to } = this.pit;
    return from > to ? s >= from || s <= to : s >= from && s <= to;
  }
  inPitLane(i: number, d: number) {
    if (!this.inPitRange(i)) return false;
    const e = d * this.pit.side - this.half[i];
    return e > PIT_GAP && e < PIT_GAP + PIT_W;
  }
  /** The paved strip between the road and the pit lane, at either end. */
  onSlip(i: number, d: number) {
    const e = d * this.pit.side - this.half[i];
    if (e < 0 || e > PIT_GAP || !this.inPitRange(i)) return false;
    const s = i * this.ds;
    return wrap(s - this.pit.from, this.length) <= PIT_SLIP || wrap(this.pit.to - s, this.length) <= PIT_SLIP;
  }
  inPitBox(s: number, d: number) {
    const i = Math.floor(wrap(s, this.length) / this.ds) % this.n;
    const { boxFrom: a, boxTo: b } = this.pit;
    return this.inPitLane(i, d) && (a > b ? s >= a || s <= b : s >= a && s <= b);
  }

  /** Height of the cross-section at sample i, lateral offset d (+ = left). */
  heightAt(i: number, d: number): number {
    const w = this.half[i], a = Math.abs(d), sg = d < 0 ? -1 : 1;
    const y = this.y[i] + this.bank[i] * clamp(d, -w, w);
    if (a <= w) return y;
    const e = a - w;
    let h = y + this.bank[i] * sg * ((e * 14) / (e + 14)) - 0.012 * e;
    if (e < KERB_W && (sg > 0 ? this.kerbL[i] : this.kerbR[i])) h += 0.035 * Math.sin((Math.PI * e) / KERB_W);
    return h;
  }
  private latSlope(i: number, d: number): number {
    const w = this.half[i], a = Math.abs(d), sg = d < 0 ? -1 : 1;
    if (a <= w) return this.bank[i];
    const e = a - w;
    let s = this.bank[i] * (196 / ((e + 14) * (e + 14))) - 0.012 * sg;
    if (e < KERB_W && (sg > 0 ? this.kerbL[i] : this.kerbR[i])) s += sg * 0.035 * (Math.PI / KERB_W) * Math.cos((Math.PI * e) / KERB_W);
    return s;
  }
  /** World position at arc length s, lateral d. */
  at(s: number, d: number, out: { x: number; y: number; z: number; yaw: number }) {
    const f = wrap(s, this.length) / this.ds, i = Math.floor(f) % this.n, j = (i + 1) % this.n, t = f - Math.floor(f);
    out.x = lerp(this.x[i] + this.lx[i] * d, this.x[j] + this.lx[j] * d, t);
    out.z = lerp(this.z[i] + this.lz[i] * d, this.z[j] + this.lz[j] * d, t);
    out.y = lerp(this.heightAt(i, d), this.heightAt(j, d), t);
    out.yaw = Math.atan2(this.tx[i], this.tz[i]);
    return out;
  }
  sample(arr: Float64Array, s: number) {
    const f = wrap(s, this.length) / this.ds, i = Math.floor(f) % this.n;
    return lerp(arr[i], arr[(i + 1) % this.n], f - Math.floor(f));
  }
}

export function blur(a: Float64Array, r: number): Float64Array {
  const n = a.length, o = new Float64Array(n);
  let s = 0;
  for (let j = -r; j <= r; j++) s += a[wrap(j, n)];
  for (let i = 0; i < n; i++) { o[i] = s / (2 * r + 1); s += a[wrap(i + r + 1, n)] - a[wrap(i - r, n)]; }
  return o;
}
