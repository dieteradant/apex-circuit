import { clamp, wrap } from '../core/math';
import type { VehicleParams } from '../physics/params';
import type { Track } from '../track/track';

const G = 9.81, RHO = 1.2;
/** Lateral grip of the weaker axle once load transfer has worked the outside tyres. */
export function corneringGrip(p: VehicleParams) {
  const roll = [0, 1].map((a) => (p.k[a] + 2 * p.arb[a]) * (a ? p.trackR : p.trackF) ** 2);
  let g = p.mu[0];
  for (let it = 0; it < 4; it++) {
    const axle = [0, 1].map((a) => {
      const share = roll[a] / (roll[0] + roll[1]), d = (share * p.mass * g * G * p.cg) / (a ? p.trackR : p.trackF);
      return p.mu[a] * p.latCamber[a] * (1 - p.loadSens * Math.min(d / p.fz0[a], 1.15) ** 2);
    });
    g = Math.min(axle[0], axle[1]);
  }
  return g * (p.drive === 'FF' ? 0.93 : 0.945);
}

/** Speed the car can carry at each sample of the racing line, using its real grip, aero, brakes and power. */
export function speedProfile(p: VehicleParams, t: Track, wet: number, margin = 1): { v: Float64Array; time: number } {
  const n = t.n, v = new Float64Array(n), wetMul = 1 - wet * (1 - p.wetGrip);
  const mu = corneringGrip(p) * wetMul * margin;
  const cl = 0.5 * RHO * (p.clF + p.clR), cd = 0.5 * RHO * p.cda, m = p.mass;
  const top = Math.min(Math.cbrt((p.power * 745.7 * 0.9) / cd) * 1.02, (p.redline / 9.5493 / (p.gears[p.gears.length - 1] * p.final)) * p.radius);
  // Crests unload the tyres and downhill braking unloads the rear axle; dips do the opposite but are not relied on
  const vert = new Float64Array(n); for (let i = 0; i < n; i++) { let c = 0; for (let o = -6; o <= 6; o += 3) c += (t.slope[wrap(i + o + 3, n)] - t.slope[wrap(i + o - 3, n)]) / (6 * t.ds) / 5; vert[i] = Math.min(c, 0) * m * 1.15; }
  for (let i = 0; i < n; i++) {
    const k = t.lineK[i], bankHelp = -Math.sign(k) * t.bank[i]; // + when the road leans into the turn
    const ak = Math.abs(k), muB = (mu + bankHelp) / Math.max(1 - mu * bankHelp, 0.3);
    const den = ak * m - muB * (cl + vert[i]);
    v[i] = den <= 1e-6 ? top : Math.min(top, Math.sqrt((muB * m * G) / den));
  }
  const ds = t.ds, brakeCap = (p.brake * 0.94) / p.radius / m;
  for (let pass = 0; pass < 2; pass++) for (let i = n - 1; i >= 0; i--) {
    const j = (i + 1) % n, vj = v[j], grip = mu * (G + ((cl + vert[j]) * vj * vj) / m) * (1 - 0.9 * Math.max(0, -t.slope[j]));
    const lat = Math.min(vj * vj * Math.abs(t.lineK[j]), grip), lon = Math.sqrt(Math.max(grip * grip - lat * lat, 0));
    const tail = ((1 - lat / grip) * G * p.a) / (p.cg * (p.drive === 'FF' ? 2.1 : 0.9)); // braking lifts load off the rear axle: a nose-heavy car turning at the limit has little to spare
    const a = Math.max(0.4, Math.min(lon * (0.84 - 0.3 * (lat / grip)), tail, brakeCap) + (cd * vj * vj) / m + G * t.slope[i]);
    v[i] = Math.min(v[i], Math.sqrt(vj * vj + 2 * a * ds));
  }
  // Forward pass only for the predicted lap time
  const f = Float64Array.from(v), driven = p.drive === 'AWD' ? 1 : p.drive === 'FF' ? p.b / p.wheelbase * 0.82 : (p.a / p.wheelbase) * 1.15;
  let time = 0;
  for (let i = 0; i < 2 * n; i++) {
    const a = i % n, b = wrap(i + 1, n), va = Math.max(f[a], 3);
    const grip = mu * (G + (cl * va * va) / m), lat = Math.min(va * va * Math.abs(t.lineK[a]), grip);
    const acc = Math.min((p.power * 745.7 * 0.86) / (m * va), Math.sqrt(Math.max(grip * grip - lat * lat, 0)) * driven) - (cd * va * va) / m - G * t.slope[a];
    f[b] = Math.min(f[b], Math.sqrt(Math.max(va * va + 2 * acc * ds, 9)));
    if (i >= n) time += ds / clamp((f[a] + f[b]) / 2, 3, 200);
  }
  return { v, time };
}
