import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { clamp, lerp, Rng, smoothstep, wrap } from '../core/math';
import type { Pose } from '../race/replay';
import type { SurfaceHit, Track } from '../track/track';
import type { CarModel } from './carModel';

export const VIEWS = ['chase', 'bonnet', 'cockpit'] as const; export type ViewName = (typeof VIEWS)[number];
const UP = new Vector3(0, 1, 0), A = new Vector3(), B = new Vector3(), F = new Vector3(), Q = new Quaternion(), ease = (dt: number, k: number) => 1 - Math.exp(-dt * k), HIT = { y: 0, nx: 0, ny: 1, nz: 0, surface: 'asphalt', s: 0, d: 0, i: 0, t: 0 } as SurfaceHit, turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Slow unrest of a hand or a mount, about -1..1: a few sines that never line up. */
const drift = (t: number, k: number) => Math.sin(t * 1.7 + k) * 0.5 + Math.sin(t * 2.9 + k * 2.3) * 0.3 + Math.sin(t * 6.1 + k * 4.1) * 0.2;

/** A weight on a spring. w: how stiff, z: how much damped (below 1 it swings a little past), go: speed at which the goal itself moves, so that it is not left behind. */
class Spring {
  x = 0; v = 0;
  set(x: number) { this.v = 0; return (this.x = x); }
  to(dt: number, goal: number, w: number, z: number, go = 0) { const n = Math.ceil(dt * 120), h = dt / n; for (let i = 0; i < n; i++) { this.v += (w * w * (goal - this.x) + 2 * z * w * (go - this.v)) * h; this.x += this.v * h; } return this.x; }
}
/** How far a camera at c, looking at car p, sits in or right beside another car, 0..1. */
const crowded = (c: Vector3, p: Pose, field: Pose[], room = 0) => { let k = 0; for (const o of field) { if (o === p || o.pos.distanceToSquared(c) > 40) continue; B.copy(c).sub(o.pos).applyQuaternion(Q.copy(o.q).invert()); k = Math.max(k, smoothstep(1.7 + room, 1 + room, Math.abs(B.x)) * smoothstep(3.6 + room, 2.4 + room, Math.abs(B.z))); } return k; };
/** Quick unrest of the road, about -1..1. */
const buzz = (t: number, k: number) => Math.sin(t * 61 + k) * Math.sin(t * 37 + k * 2.1) * 0.65 + Math.sin(t * 97 + k * 3.7) * Math.sin(t * 23 + k) * 0.35;

/**
 * The three driving cameras. Everything hangs on springs that feel the pull on the driver, so the picture has weight: it is left behind under power,
 * pushed up to the car on the brakes and leans in bends. `cam.userData.lens` is 1 where rain can hit the lens, -1 behind a windscreen.
 */
export class DriveCamera {
  readonly cam = new PerspectiveCamera(50, 1, 0.12, 4200); view: ViewName = 'chase'; back = false; private init = false; private shake = 0; private t = 0; private fast = 0; private g = new Vector3(); private was = new Vector3(); private hint = -1; private lastYaw = 0; private rate = 0;
  private s = { yaw: new Spring(), y: new Spring(), pitch: new Spring(), roll: new Spring(), dist: new Spring(), side: new Spring(), nod: new Spring(), up: new Spring() };
  constructor(private track?: Track) {}
  next() { this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length]; this.init = false; }
  snap() { this.init = false; }
  bump(v: number) { this.shake = Math.min(1, this.shake + v); }
  /** rough: wheels on kerbs, grass or gravel; field: all cars, so that the camera does not sit inside one that follows closely. */
  update(dt: number, p: Pose, m: CarModel, rough = 0, field: Pose[] = []) {
    const c = this.cam, s = this.s, fwd = A.set(0, 0, 1).applyQuaternion(p.q), sp = Math.abs(p.speed), carYaw = Math.atan2(fwd.x, fwd.z), pitch = Math.asin(clamp(fwd.y, -0.5, 0.5)), first = !this.init; this.t += dt; this.shake = Math.max(0, this.shake - dt * 2.6);
    // Pull on the driver, smoothed: x sideways, y up, z along the car. Jumps (reset, restart) count as none
    if (first) { this.g.set(0, 0, 0); this.was.copy(p.vel); this.fast = clamp(sp / 80, 0, 1); this.rate = 0; Object.values(s).forEach((q) => q.set(0)); s.y.set(p.pos.y); s.pitch.set(pitch); this.hint = -1; }
    else if (dt > 0) { B.copy(p.vel).sub(this.was).divideScalar(dt); this.was.copy(p.vel); if (B.lengthSq() < 3600) { B.applyQuaternion(Q.copy(p.q).invert()); this.g.lerp(B, ease(dt, 7)); } this.rate = lerp(this.rate, clamp(turn(carYaw - this.lastYaw) / dt, -2, 2), ease(dt, 6)); }
    this.lastYaw = carYaw; this.fast = lerp(this.fast, clamp(sp / 80, 0, 1), ease(dt, 2.5)); const gx = clamp(this.g.x, -22, 22), gz = clamp(this.g.z, -15, 10), gy = clamp(this.g.y, -14, 14);
    // The road hums through the mount, more with speed; kerbs, gravel and hits come on top. In radians: a thousandth is about a pixel
    const hum = dt > 1e-3 || first ? this.fast ** 2 * 0.0011 + this.shake * 0.016 + rough * 0.0038 * Math.min(1, sp / 14) : 0, jx = buzz(this.t, 1) * hum, jy = buzz(this.t, 4) * hum, jr = buzz(this.t * 0.8, 7) * hum;
    if (this.view === 'chase') {
      const vYaw = sp > 6 ? Math.atan2(p.vel.x, p.vel.z) : carYaw, want = carYaw + clamp(turn(vYaw - carYaw), -0.6, 0.6) * 0.5 + (this.back ? Math.PI : 0);
      if (first || this.back) { s.yaw.set(want); s.y.set(p.pos.y); s.pitch.set(pitch); this.init = !this.back; }
      s.yaw.to(dt, s.yaw.x + turn(want - s.yaw.x), 9, 0.86); s.y.to(dt, p.pos.y, 15, 0.62, p.vel.y); s.pitch.to(dt, pitch, 7, 1);
      // Low enough behind the car to see its tyres stand on the road. The lens opens with speed while the camera moves up, so the car keeps its size and the road rushes past it
      const d = 3.45 + m.length * 0.66 - this.fast * 0.75 + s.dist.to(dt, gz * (gz < 0 ? 0.042 : 0.05), 5.5, 0.6), h = 0.72 + m.length * 0.03 + s.up.to(dt, crowded(c.position, p, field) * 0.75, 7, 1), a = s.yaw.x, S = Math.sin(a), K = Math.cos(a), cp = Math.cos(s.pitch.x), sn = Math.sin(s.pitch.x), out = s.side.to(dt, gx * -0.012, 5, 0.7);
      s.roll.to(dt, gx * 0.0016, 6, 0.7); s.nod.to(dt, gz * 0.0011 - gy * 0.0007, 7, 0.6);
      c.position.set(p.pos.x - S * d * cp + K * out, s.y.x + h - sn * d * 0.9 + jy, p.pos.z - K * d * cp - S * out); if (this.track) this.hold(p); c.up.copy(UP); c.lookAt(B.set(p.pos.x + S * 9, s.y.x + 0.8 + sn * 9, p.pos.z + K * 9));
      c.rotateX(jy + s.nod.x); c.rotateY(jx); c.rotateZ(s.roll.x + jr + drift(this.t, 3) * this.fast * 0.0022); c.fov = lerp(45, 62, this.fast ** 1.2); c.userData.lens = 0;
    } else {
      const cock = this.view === 'cockpit', stub = m.headZ - m.screenZ < 0.85 /* a very short bonnet: sit low at the foot of the windscreen, not behind its glass */, e = cock ? m.eye : B.set(0, m.hoodY + (stub ? 0.14 : 0.24), stub ? m.screenZ - 0.05 : m.headZ * 0.42), k = cock ? 1 : 0.35; this.init = true; // model space, origin on the ground
      // A head on a neck: thrown forward by the brakes, outwards in bends, up and down by the road; the eyes go to the inside of the bend
      A.copy(e); A.y -= m.root.userData.cg; A.z += m.root.userData.nose; A.x += s.side.to(dt, gx * -0.0016 * k, 11, 0.55) + jx * 0.6; A.z += s.dist.to(dt, gz * -0.0026 * k, 9, 0.6); A.y += s.up.to(dt, gy * -0.0016 * k, 13, 0.4) + jy * 0.7 - Math.abs(s.side.x) * 0.15;
      A.applyQuaternion(p.q).add(p.pos); c.position.copy(A);
      c.quaternion.copy(p.q).multiply(Q.setFromAxisAngle(UP, this.back ? 0 : Math.PI)); c.rotateY(s.yaw.to(dt, this.back ? 0 : clamp(this.rate * 0.11, -0.085, 0.085) * k, 5, 1) + jx * 0.7); c.rotateX((cock ? -0.075 : -0.04) + s.nod.to(dt, gz * 0.0014 * k, 9, 0.55) + jy * 0.8); c.rotateZ(s.roll.to(dt, gx * -0.0013 * k, 8, 0.6) + jr * 0.6); c.fov = cock ? lerp(57, 62, this.fast) : lerp(52, 66, this.fast); c.userData.lens = cock ? -1 : 1;
    }
    c.near = this.view === 'chase' ? 0.3 : this.view === 'bonnet' ? 0.18 : 0.12; /* as far out as what is close allows: far signs and their backs need the depth */ c.updateProjectionMatrix();
  }
  /** Stay between the barriers and above the ground. A car in the pits or over the wall takes the camera along. */
  private hold(p: Pose) {
    const tr = this.track!, c = this.cam.position, own = tr.query(p.pos.x, p.pos.z, this.hint, HIT).d; this.hint = HIT.i; const q = tr.query(c.x, c.z, this.hint, HIT), l = Math.max(tr.barL[q.i] - 0.45, own + 0.5), r = Math.min(0.45 - tr.barR[q.i], own - 0.5), d = clamp(q.d, r, l);
    c.x += tr.lx[q.i] * (d - q.d); c.z += tr.lz[q.i] * (d - q.d); c.y = Math.max(c.y, tr.heightAt(q.i, d) + 0.55);
  }
}

const A2 = { x: 0, y: 0, z: 0, yaw: 0 }, B2 = { x: 0, y: 0, z: 0, yaw: 0 };
type Shot = 'lens' | 'low' | 'kerb' | 'follow' | 'wheel' | 'nose' | 'air' | 'orbit'; const fixedLens = (k: Shot) => k === 'lens' || k === 'low' || k === 'kerb';
/**
 * Television director for replays and the finish: fixed cameras along the track with long lenses, low ones behind the kerbs, on-board
 * mounts and a helicopter. Fixed cameras stand between the road and the barrier, so no wall is ever in front of the lens.
 */
export class DirectorCamera {
  readonly cam = new PerspectiveCamera(40, 1, 0.3, 4200); private kind: Shot = 'orbit'; private last: Shot = 'orbit'; private shot = -1; private t = 0; private rng = new Rng(77); private anchor = new Vector3(); private look = new Vector3(); private till = 0; private from = 0; private fov = new Spring(); private rise = new Spring(); private pan = [new Spring(), new Spring(), new Spring()]; private stuck = 0; private side = 1; private focus = new Spring(); /** What the lens is sharp at, metres, and how much the rest blurs, 0..1. */ private sharp = { d: 10, k: 0 };
  constructor(private track: Track) {}
  /** Next picture. Fixed cameras are placed ahead of the car, on the side with more room, outside the bend. */
  private next(p: Pose, s: number) {
    const tr = this.track, r = this.rng, sp = Math.max(Math.abs(p.speed), 8); this.shot++; this.t = this.stuck = 0; this.rise.set(0); this.from = s; this.last = this.kind; const list: [Shot, number][] = [['lens', 5], ['low', 3], ['kerb', 2.4], ['follow', 1.6], ['wheel', 1.5], ['nose', 1.2], ['air', 1.1]]; let sum = 0; for (const [k, w] of list) if (k !== this.last) sum += w; let x = r.next() * sum; this.kind = 'lens'; for (const [k, w] of list) if (k !== this.last && (x -= w) <= 0) { this.kind = k; break; }
    if (this.shot === 0) this.kind = 'orbit'; if (!fixedLens(this.kind)) { this.till = clamp(sp * 4.5, 90, 260); this.side = r.next() < 0.5 ? -1 : 1; return this.look.copy(p.pos); }
    const ahead = clamp(sp * (this.kind === 'kerb' ? 1.8 : 3.2), 45, this.kind === 'lens' ? 190 : 110); let best = -99, at = s + ahead, d = 0; // of a few places, the one with the most space beside the road
    for (let q = 0; q < 6; q++) { const z = s + ahead * (0.75 + q * 0.1), i = Math.floor(wrap(z, tr.length) / tr.ds) % tr.n, bend = tr.kappa[i], sd = Math.abs(bend) > 0.002 ? (bend > 0 ? -1 : 1) : q % 2 ? 1 : -1, wall = sd > 0 ? tr.barL[i] : tr.barR[i], room = wall - tr.half[i], score = Math.min(room, 9) + (Math.abs(bend) > 0.002 ? 2 : 0) + r.next() - 5 * this.hidden(s, z, sd * (wall - 0.8)); if (score > best) { best = score; at = z; this.side = sd; d = sd * (this.kind === 'kerb' ? Math.min(tr.half[i] + 1.9, wall - 0.7) : wall - 0.8); } }
    const o = tr.at(at, d, { x: 0, y: 0, z: 0, yaw: 0 }); this.anchor.set(o.x, o.y + (this.kind === 'kerb' ? 0.5 : this.kind === 'low' ? 0.95 : r.pick([2.1, 3.4, 5.2])), o.z); this.till = at - s + (this.kind === 'kerb' ? 30 : this.kind === 'low' ? 55 : 80); this.look.copy(p.pos);
  }
  /** field: all cars, so that a camera that travels along does not end up in or behind one of them. */
  update(dt: number, p: Pose, m: CarModel, s: number, field: Pose[] = []) {
    const tr = this.track, c = this.cam, gone = turn(((s - this.from) / tr.length) * Math.PI * 2) * tr.length / (Math.PI * 2); this.t += dt; if (this.shot < 0 || gone > this.till || gone < -30 || this.t > 14 || this.stuck > 0.8) this.next(p, s);
    const fwd = F.set(0, 0, 1).applyQuaternion(p.q), cut = this.t === 0 || dt === 0, L = m.length, yaw = Math.atan2(fwd.x, fwd.z); c.up.copy(UP); c.userData.lens = 0;
    /** Mount fixed to the car: place and target in car space, origin on the ground. */
    const mount = (x: number, y: number, z: number, tx: number, ty: number, tz: number, fov: number) => { const cg = m.root.userData.cg, n = m.root.userData.nose; c.up.set(0, 1, 0).applyQuaternion(p.q); c.position.set(x, y - cg, z + n).applyQuaternion(p.q).add(p.pos); c.lookAt(A.set(tx, ty - cg, tz + n).applyQuaternion(p.q).add(p.pos)); c.fov = fov; };
    if (fixedLens(this.kind)) {
      // An operator with a heavy camera: he frames the car a little behind the middle, is late when it brakes or turns, swings a touch too far and corrects
      A.copy(p.pos).addScaledVector(p.vel, 0.07).setY(p.pos.y + 0.35); const goal = [A.x, A.y, A.z], go = [p.vel.x, p.vel.y, p.vel.z], at = this.pan.map((q, i) => (cut ? q.set(goal[i]) : q.to(dt, goal[i], 9, 0.6, go[i]))); this.look.set(at[0], at[1], at[2]); c.position.copy(this.anchor);
      // The zoom is set too wide when the picture opens and is pulled in on the car
      const d = c.position.distanceTo(p.pos), wide = this.kind === 'kerb' ? 9 : this.kind === 'low' ? 6.6 : 5.4, want = clamp((2 * Math.atan(wide / 2 / d) * 180) / Math.PI * 1.15, 4.5, this.kind === 'kerb' ? 52 : 40); c.fov = clamp(cut ? this.fov.set(want * 1.45) : this.fov.to(dt, want, 3.6, 0.72), 4, 60);
      // Hands, and the gust of a car that rushes past close by
      const w = c.fov * 0.00042, gust = smoothstep(26, 5, d) * Math.min(Math.abs(p.speed) / 60, 1) * 0.0035; c.lookAt(this.look); c.rotateY(drift(this.t, 1) * w + buzz(this.t, 2) * gust); c.rotateX(drift(this.t, 5) * w * 0.8 + buzz(this.t, 6) * gust); c.rotateZ(drift(this.t * 0.6, 8) * 0.004);
    } else if (this.kind === 'orbit') { const a = yaw + 2.5 + this.t * 0.16; this.keep(dt, p, s, field, Math.sin(a) * (3.6 + L), 0.75, Math.cos(a) * (3.6 + L)); c.lookAt(p.pos.x, p.pos.y + 0.1, p.pos.z); c.fov = 34; }
    else if (this.kind === 'follow') { const a = yaw + Math.PI + this.side * (0.42 - this.t * 0.03); this.keep(dt, p, s, field, Math.sin(a) * (5.5 + L), 0.9 + drift(this.t, 2) * 0.06, Math.cos(a) * (5.5 + L)); c.lookAt(A.copy(p.pos).addScaledVector(fwd, 1.2)); c.rotateZ(drift(this.t * 0.7, 4) * 0.008); c.rotateX(buzz(this.t, 3) * 0.0012); c.fov = 30; }
    else if (this.kind === 'wheel') mount(this.side * (m.root.userData.half ?? 0.95) * 1.62, 0.78, -L * 0.52, this.side * 0.95, 0.5, L * 0.6, 50);
    else if (this.kind === 'nose') mount(this.side * 0.45, m.hoodY + 0.5, m.headZ + 1.15, 0, m.hoodY - 0.1, -1.2, 58);
    else { this.look.lerp(A.copy(p.pos).addScaledVector(p.vel, 0.18), cut ? 1 : ease(dt, 4)); const a = yaw + Math.PI + this.side * 0.7 + this.t * 0.05; c.position.set(p.pos.x + Math.sin(a) * 46, p.pos.y + 30, p.pos.z + Math.cos(a) * 46); c.lookAt(this.look); c.rotateZ(drift(this.t * 0.4, 3) * 0.02); c.rotateX(drift(this.t * 0.8, 6) * 0.0022); c.fov = lerp(24, 15, smoothstep(0, 5, this.t)); }
    if (this.kind === 'wheel' || this.kind === 'nose') { const b = (Math.abs(p.speed) / 80) ** 2 * 0.0022; c.rotateX(Math.sin(this.t * 71) * Math.sin(this.t * 41) * b); c.rotateY(Math.sin(this.t * 59) * Math.sin(this.t * 33) * b * 0.6); }
    // The focus puller works by hand: he starts a little short, is late when the car rushes at him, goes a touch too far and corrects. The longer the lens, the thinner what is sharp
    const far = this.kind === 'nose' ? 1.6 : this.kind === 'wheel' ? L * 0.8 : Math.max(1, c.position.distanceTo(p.pos) - L * 0.3); this.sharp.d = Math.max(0.8, cut ? this.focus.set(far * (fixedLens(this.kind) ? 0.7 : 1)) : this.focus.to(dt, far, 7, 0.65)); this.sharp.k = { lens: lerp(0.45, 1, smoothstep(26, 7, c.fov)), low: 0.75, kerb: 0.6, follow: 0.45, wheel: 0.3, nose: 0.35, air: 0, orbit: 0.55 }[this.kind]; c.userData.focus = this.sharp;
    c.updateProjectionMatrix();
  }
  /** How much of the road from the car to a camera at (z, d) is behind a barrier or a crest, 0..4. */
  private hidden(s: number, z: number, d: number) {
    const tr = this.track, c = tr.at(z, d, A2), n = Math.floor(wrap(z, tr.length) / tr.ds) % tr.n; let bad = 0; for (let i = 0; i < 4; i++) { const p = tr.at(lerp(s + 8, z, i / 4), 0, B2); for (let k = 1; k < 8; k++) { const t = k / 8, q = tr.query(lerp(c.x, p.x, t), lerp(c.z, p.z, t), n, HIT); if (q.d > tr.barL[q.i] || q.d < -tr.barR[q.i] || lerp(c.y + 1, p.y + 0.8, t) < tr.heightAt(q.i, q.d)) { bad++; break; } } } return bad;
  }
  /** Camera beside the car at an offset, pushed back between the barriers and above the ground. */
  private keep(dt: number, p: Pose, s: number, field: Pose[], x: number, y: number, z: number) {
    const tr = this.track, c = this.cam, near = Math.floor(wrap(s, tr.length) / tr.ds) % tr.n; let k = 1; for (let i = 0; i < 6; i++, k *= 0.86) { const px = p.pos.x + x * k, pz = p.pos.z + z * k, q = tr.query(px, pz, near, HIT); if (q.d < tr.barL[q.i] - 0.6 && q.d > -(tr.barR[q.i] - 0.6)) break; }
    A.set(p.pos.x + x * k, 0, p.pos.z + z * k); const q = tr.query(A.x, A.z, near, HIT); c.position.set(A.x, Math.max(tr.heightAt(q.i, q.d) + 0.4, p.pos.y + y + this.rise.x), A.z);
    const full = crowded(c.position, p, field, 0.5); this.rise.to(dt, full * 1.1, 5, 1); this.stuck = full > 0.3 ? this.stuck + dt : 0; // rise over a car that comes too close, then cut away
  }
  cut() { this.shot = -1; }
}
