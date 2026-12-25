import type { Vehicle } from './vehicle';
import { clamp } from '../core/math';

/** Car-to-car contact: oriented boxes in the ground plane, resolved with a yaw-only impulse. */
export function collideCars(a: Vehicle, b: Vehicle): number {
  const dx0 = b.pos.x - a.pos.x, dz0 = b.pos.z - a.pos.z, reach = a.p.halfL + b.p.halfL + 1.2;
  if (dx0 * dx0 + dz0 * dz0 > reach * reach || Math.abs(a.pos.y - b.pos.y) > 1.6) return 0;
  const box = (v: Vehicle) => {
    const l = Math.hypot(v.fwd.x, v.fwd.z) || 1, fx = v.fwd.x / l, fz = v.fwd.z / l;
    return { cx: v.pos.x + fx * v.p.noseOffset, cz: v.pos.z + fz * v.p.noseOffset, fx, fz, lx: fz, lz: -fx, hl: v.p.halfL, hw: v.p.halfW };
  };
  const A = box(a), B = box(b), dx = B.cx - A.cx, dz = B.cz - A.cz;
  let best = 1e9, nx = 0, nz = 0;
  for (const [x, z] of [[A.fx, A.fz], [A.lx, A.lz], [B.fx, B.fz], [B.lx, B.lz]]) {
    const ra = A.hl * Math.abs(A.fx * x + A.fz * z) + A.hw * Math.abs(A.lx * x + A.lz * z);
    const rb = B.hl * Math.abs(B.fx * x + B.fz * z) + B.hw * Math.abs(B.lx * x + B.lz * z);
    const d = dx * x + dz * z, o = ra + rb - Math.abs(d);
    if (o <= 0) return 0;
    if (o < best) { best = o; const s = d < 0 ? -1 : 1; nx = x * s; nz = z * s; }
  }
  // Contact point: average of the corners of each box inside the other
  let px = 0, pz = 0, n = 0;
  const corners = (P: typeof A, Q: typeof A) => {
    for (const sl of [-1, 1]) for (const sw of [-1, 1]) {
      const x = P.cx + P.fx * P.hl * sl + P.lx * P.hw * sw, z = P.cz + P.fz * P.hl * sl + P.lz * P.hw * sw;
      const u = (x - Q.cx) * Q.fx + (z - Q.cz) * Q.fz, w = (x - Q.cx) * Q.lx + (z - Q.cz) * Q.lz;
      if (Math.abs(u) <= Q.hl + 0.02 && Math.abs(w) <= Q.hw + 0.02) { px += x; pz += z; n++; }
    }
  };
  corners(A, B); corners(B, A);
  if (n) { px /= n; pz /= n; } else { px = (A.cx + B.cx) / 2; pz = (A.cz + B.cz) / 2; }
  const tot = a.p.mass + b.p.mass, push = Math.min(best, 0.3) * 0.6;
  a.pos.x -= nx * push * (b.p.mass / tot); a.pos.z -= nz * push * (b.p.mass / tot);
  b.pos.x += nx * push * (a.p.mass / tot); b.pos.z += nz * push * (a.p.mass / tot);
  const ra = { x: px - a.pos.x, z: pz - a.pos.z }, rb = { x: px - b.pos.x, z: pz - b.pos.z };
  const vax = a.vel.x + a.ang.y * ra.z, vaz = a.vel.z - a.ang.y * ra.x, vbx = b.vel.x + b.ang.y * rb.z, vbz = b.vel.z - b.ang.y * rb.x;
  const rvx = vbx - vax, rvz = vbz - vaz, vn = rvx * nx + rvz * nz;
  if (vn >= 0) return 0;
  const an = ra.z * nx - ra.x * nz, bn = rb.z * nx - rb.x * nz;
  const j = (-(1.15) * vn) / (1 / a.p.mass + 1 / b.p.mass + (an * an) / a.p.iy + (bn * bn) / b.p.iy);
  const tx = -nz, tz = nx, vt = rvx * tx + rvz * tz, at = ra.z * tx - ra.x * tz, bt = rb.z * tx - rb.x * tz;
  const jt = clamp(-vt / (1 / a.p.mass + 1 / b.p.mass + (at * at) / a.p.iy + (bt * bt) / b.p.iy), -0.18 * j, 0.18 * j);
  // Soften the yaw kick: panels crumple, they do not act as rigid levers
  a.yawImpulse({ x: ra.x * 0.55, z: ra.z * 0.55 }, -(nx * j + tx * jt), -(nz * j + tz * jt));
  b.yawImpulse({ x: rb.x * 0.55, z: rb.z * 0.55 }, nx * j + tx * jt, nz * j + tz * jt);
  a.impact = Math.max(a.impact, -vn); b.impact = Math.max(b.impact, -vn);
  return -vn;
}
