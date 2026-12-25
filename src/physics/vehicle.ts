import { Quaternion, Vector3 } from 'three';
import { approach, clamp, curve, lerp } from '../core/math';
import type { SurfaceHit, Track } from '../track/track';
import type { VehicleParams } from './params';

const G = 9.81, RHO = 1.2;
/** Pit lane speed limit, m/s. */
export const PIT_LIMIT = 21;
/** Extra grip a tyre loses once the good rubber is gone. */
export const cliff = (wear: number) => (wear > 0.7 ? 2.6 * (wear - 0.7) ** 2 : 0);
/** Share of its grip a tyre has lost: little at first, then it falls away. */
export const gripLoss = (wear: number) => 0.24 * wear * wear + cliff(wear);
/** Normalised Pacejka: peak of 1 at s = 1, sliding tail towards ~0.76. */
const B = Math.tan(Math.PI / 2.9), C = 1.45;
export const pacejka = (s: number) => Math.sin(C * Math.atan(B * s));

export interface Controls { throttle: number; brake: number; steer: number; handbrake: number; up: boolean; down: boolean } // steer: +1 = left
export interface Assists { abs: boolean; tc: boolean; esc: boolean; auto: boolean }
export const ALL_ASSISTS: Assists = { abs: true, tc: true, esc: true, auto: true };
export interface Env { wet: number } // 0 dry .. 1 soaked

export interface Wheel {
  omega: number; angle: number; comp: number; prevComp: number; fz: number; fx: number; fy: number;
  slip: number; alpha: number; load: number; steer: number; contact: boolean; surface: SurfaceHit['surface'];
  temp: number; wear: number; skid: number; px: number; py: number; pz: number; nx: number; ny: number; nz: number; hint: number; visual: number;
}
const SURF = { asphalt: 1, kerb: 0.94, grass: 0.56, gravel: 0.52 };
const SURF_WET = { asphalt: 1, kerb: 0.78, grass: 0.72, gravel: 0.95 };
const ROLL = { asphalt: 0.013, kerb: 0.02, grass: 0.075, gravel: 0.2 };
export const MAX_STEER = 0.62;

export class Vehicle {
  pos = new Vector3(); q = new Quaternion(); vel = new Vector3(); ang = new Vector3();
  wheels: Wheel[] = [];
  controls: Controls = { throttle: 0, brake: 0, steer: 0, handbrake: 0, up: false, down: false };
  assists: Assists = { ...ALL_ASSISTS };
  gear = 1;              // -1 reverse, 0 neutral, 1..n
  rpm = 900; boost = 0; shiftT = 0; clutchFree = true;
  throttleOut = 0; brakeOut = 0; tcActive = false; absActive = false; escActive = false; limiter = false;
  hit: SurfaceHit = { y: 0, nx: 0, ny: 1, nz: 0, surface: 'asphalt', s: 0, d: 0, i: 0, t: 0 };
  hint = -1;
  draft = 0;             // 0..1 slipstream strength, set by the session
  frozen = false;        // held on the grid / in the pit box
  impact = 0;            // strongest contact this step, for audio and effects
  scrape = 0;
  pitLimiter = false;
  speed = 0;             // signed forward speed, m/s
  slipAngle = 0; yawRate = 0; gLat = 0; gLon = 0;
  private gearHold = 0;
  readonly fwd = new Vector3(0, 0, 1); readonly up = new Vector3(0, 1, 0); readonly left = new Vector3(1, 0, 0);
  private F = new Vector3(); private T = new Vector3(); private r = new Vector3(); private v = new Vector3(); private wf = new Vector3(); private wl = new Vector3(); private n = new Vector3(); private f = new Vector3(); private iq = new Quaternion(); private dq = new Quaternion();

  constructor(public p: VehicleParams, public track: Track) {
    for (let i = 0; i < 4; i++) this.wheels.push({ omega: 0, angle: 0, comp: 0, prevComp: -1, fz: 0, fx: 0, fy: 0, slip: 0, alpha: 0, load: 0, steer: 0, contact: false, surface: 'asphalt', temp: 60, wear: 0, skid: 0, px: 0, py: 0, pz: 0, nx: 0, ny: 1, nz: 0, hint: -1, visual: 0 });
  }

  place(s: number, d: number, speed = 0) {
    const o = this.track.at(s, d, { x: 0, y: 0, z: 0, yaw: 0 });
    this.pos.set(o.x, o.y + this.p.cg, o.z);
    this.hint = this.track.locate(o.x, o.z, -1);
    this.track.query(o.x, o.z, this.hint, this.hit);
    const n = new Vector3(this.hit.nx, this.hit.ny, this.hit.nz);
    this.q.setFromAxisAngle(new Vector3(0, 1, 0), o.yaw).premultiply(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), n));
    this.basis();
    this.vel.copy(this.fwd).multiplyScalar(speed); this.ang.set(0, 0, 0);
    for (const w of this.wheels) { w.omega = speed / this.p.radius; w.prevComp = -1; w.hint = this.hint; w.skid = 0; }
    this.speed = speed; this.shiftT = 0; this.boost = 0;
    this.gear = 1;
    if (speed > 1) { this.gear = this.p.gears.length; for (let g = 1; g <= this.p.gears.length; g++) if (this.rpmAt(speed, g) < this.p.redline * 0.86) { this.gear = g; break; } }
    this.rpm = Math.max(this.p.idle, this.rpmAt(speed, this.gear));
  }
  private basis() {
    this.fwd.set(0, 0, 1).applyQuaternion(this.q); this.up.set(0, 1, 0).applyQuaternion(this.q); this.left.set(1, 0, 0).applyQuaternion(this.q);
  }
  ratio(g = this.gear) { return g === 0 ? 0 : g < 0 ? -this.p.reverse * this.p.final : this.p.gears[g - 1] * this.p.final; }
  /** Direction the front axle is actually travelling, relative to the nose. Steering to this angle means zero slip. */
  frontFlow() { return this.speed > 2 ? Math.atan2(this.vel.dot(this.left) + this.yawRate * this.p.a, this.speed) : 0; }
  rpmAt(speed: number, g: number) { return Math.abs((speed / this.p.radius) * this.ratio(g) * 9.5493); }

  engineTorque(rpm: number, thr: number) {
    const p = this.p;
    const full = curve(p.torque, rpm) * (1 - p.boostShare * (1 - this.boost));
    const cut = rpm > p.redline ? 0 : 1;
    this.limiter = cut === 0 && thr > 0.1;
    const drag = p.electric ? p.peakTorque * 0.1 * clamp(rpm / 3000, 0, 1) : p.peakTorque * (0.045 + 0.075 * (rpm / p.redline)) * (p.peakTorque > 500 ? 500 / p.peakTorque : 1);
    return full * thr * cut - drag * (1 - thr * cut) * (rpm > p.idle * 0.9 ? 1 : 0);
  }

  private shift(g: number) {
    if (g === this.gear || this.shiftT > 0) return;
    this.gear = g; this.shiftT = this.p.shiftTime; this.gearHold = 0.45;
  }

  private gearbox(dt: number, thr: number) {
    const { p, controls: c } = this, n = p.gears.length, v = this.speed;
    this.shiftT = Math.max(0, this.shiftT - dt); this.gearHold = Math.max(0, this.gearHold - dt);
    if (this.assists.auto) {
      if (this.gear > 0 && this.shiftT === 0) {
        const r = this.rpmAt(v, this.gear), upAt = lerp(0.62, 0.975, clamp(thr * 1.25, 0, 1)) * p.redline;
        if (this.gear < n && r > (c.brake > 0.05 || thr < 0.12 ? 0.96 * p.redline : upAt) && this.gearHold === 0 && v > 2) this.shift(this.gear + 1);
        else if (this.gear > 1) {
          const lower = this.rpmAt(v, this.gear - 1), lim = (c.brake > 0.2 ? 0.86 : lerp(0.36, 0.78, clamp(thr, 0, 1))) * p.redline;
          if (lower < lim && (this.gearHold === 0 || c.brake > 0.2)) this.shift(this.gear - 1);
        }
      }
    } else if (this.shiftT === 0) {
      if (c.up && this.gear < n) this.shift(this.gear + 1);
      if (c.down && this.gear > -1) {
        const g = this.gear - 1;
        if (g === -1 ? v < 2 : g === 0 || this.rpmAt(v, g) < p.redline * 1.06) this.shift(g);
      }
    }
    c.up = c.down = false;
  }

  step(dt: number, env: Env) {
    const { p, F, T, r, v } = this, c = this.controls;
    this.impact = 0; this.scrape = 0;
    this.basis();
    this.track.query(this.pos.x, this.pos.z, this.hint, this.hit); this.hint = this.hit.i;
    this.speed = this.vel.dot(this.fwd);
    const vLat = this.vel.dot(this.left), vabs = this.vel.length();
    this.slipAngle = Math.abs(this.speed) > 2 ? Math.atan2(vLat, Math.abs(this.speed)) : 0;
    this.yawRate = this.ang.dot(this.up);

    // Driver intent. With the automatic box, holding the brake at a standstill selects reverse.
    let thr = clamp(c.throttle, 0, 1), brk = clamp(c.brake, 0, 1);
    if (this.assists.auto) {
      if (this.gear > 0 && this.speed < 0.6 && brk > 0.3 && thr < 0.1 && !this.frozen) { this.gear = -1; this.shiftT = 0.15; }
      else if (this.gear === -1 && thr > 0.1 && this.speed > -1.2) { this.gear = 1; this.shiftT = 0.15; }
      if (this.gear === -1) [thr, brk] = [brk, thr];
      if (this.gear === 0) this.gear = 1;
    }
    if (this.pitLimiter && this.speed > PIT_LIMIT) { thr = 0; brk = Math.max(brk, clamp((this.speed - PIT_LIMIT - 1) * 0.2, 0, 0.8)); }
    this.gearbox(dt, thr);

    // Stability control: brake the wheel that opposes unwanted yaw, and ease the throttle
    let escBrake = -1, escAmt = 0; this.escActive = false;
    const steer = clamp(c.steer, -1, 1) * MAX_STEER;
    if (this.assists.esc && this.speed > 9) {
      const want = clamp((this.speed * Math.tan(steer)) / (p.wheelbase * (1 + (this.speed / 28) ** 2)), (-p.mu[0] * G * 1.05) / this.speed, (p.mu[0] * G * 1.05) / this.speed);
      const err = this.yawRate - want;
      if (Math.abs(this.slipAngle) > 0.085 && Math.sign(err) === -Math.sign(this.slipAngle) && Math.abs(err) > 0.1) {
        escAmt = clamp((Math.abs(this.slipAngle) - 0.085) * 5 + Math.abs(err) * 0.4, 0, 1);
        escBrake = err > 0 ? 1 : 0; this.escActive = true; // spinning left -> brake front right
        thr *= 1 - escAmt * 0.85;
      }
    }

    // Traction control works on the worst driven wheel from the previous step
    const dF = p.frontShare > 0, dR = p.frontShare < 1;
    let worst = 0;
    for (let i = 0; i < 4; i++) if (i < 2 ? dF : dR) {
      const sl = this.wheels[i].slip * Math.sign(this.ratio() || 1);
      if (sl > 0.12) worst = Math.max(worst, Math.hypot(sl, this.wheels[i].alpha * 0.8));
    }
    this.tcActive = false;
    if (this.assists.tc && worst > 0.75 && thr > 0) { this.tcActive = worst > 0.95; thr *= clamp(1 - (worst - 0.75) * 1.5, 0.1, 1); }
    // Smooth pedal actuation
    this.throttleOut = approach(this.throttleOut, thr, dt * (thr < this.throttleOut ? 25 : 7));
    this.brakeOut = approach(this.brakeOut, brk, dt * 16);
    thr = this.throttleOut;

    // Engine and clutch
    const ratio = this.ratio(), shifting = this.shiftT > 0 || ratio === 0;
    let drv = 0, nd = 0;
    for (let i = 0; i < 4; i++) if (i < 2 ? dF : dR) { drv += this.wheels[i].omega; nd++; }
    drv /= nd;
    const lineRpm = drv * ratio * 9.5493;
    const spool = p.boostShare ? clamp((this.rpm - p.idle) / (p.peakPowerRpm * 0.5), 0, 1) * clamp(thr * 1.3, 0, 1) : 0;
    this.boost = lerp(this.boost, spool, clamp(dt / p.boostLag, 0, 1));
    let axleT = 0, coupled = false;
    if (shifting || this.frozen) {
      const free = this.frozen ? lerp(p.idle, p.redline * 0.72, thr) : clamp(Math.abs(lineRpm), p.idle, p.redline);
      this.rpm = lerp(this.rpm, free, clamp(dt * (this.frozen ? 6 : 11), 0, 1));
    } else {
      const launch = p.electric ? 0 : lerp(p.idle, p.redline * 0.5, clamp(thr * 1.15, 0, 1));
      if (lineRpm < launch) { // clutch slipping
        this.rpm = lerp(this.rpm, launch, clamp(dt * 8, 0, 1));
        axleT = Math.max(this.engineTorque(this.rpm, thr), 0) * ratio * p.efficiency * (thr > 0.02 ? 1 : 0);
        if (thr <= 0.02) axleT = -p.peakTorque * 0.03 * ratio * clamp(this.speed, -1, 1);
      } else {
        coupled = true;
        this.rpm = lerp(this.rpm, Math.max(lineRpm, p.idle), clamp(dt * 40, 0, 1));
        axleT = this.engineTorque(this.rpm, thr) * ratio * p.efficiency;
      }
    }
    const iAdd = coupled ? (p.engineI * ratio * ratio) / nd : 0;

    // Differentials
    const drive = [0, 0, 0, 0], w = this.wheels;
    const lockF = axleT * (ratio < 0 ? -1 : 1) >= 0 ? p.lockAccel : p.lockDecel;
    // Clutch-pack coupling: as stiff as an explicit step stays stable with, so the torque cap decides how far it locks
    const split = (i: number, tq: number) => {
      const cap = p.preload + lockF * Math.abs(tq), k = (0.55 * (p.wheelI + iAdd)) / dt;
      const lock = clamp((w[i].omega - w[i + 1].omega) * k, -cap, cap) * 0.5;
      drive[i] = tq / 2 - lock; drive[i + 1] = tq / 2 + lock;
    };
    if (dF && dR) {
      const wf = (w[0].omega + w[1].omega) / 2, wr = (w[2].omega + w[3].omega) / 2, cap = 0.35 * Math.abs(axleT) + 40;
      const x = clamp((wf - wr) * 60, -cap, cap) * 0.5;
      split(0, axleT * p.frontShare - x); split(2, axleT * (1 - p.frontShare) + x);
    } else if (dF) split(0, axleT); else split(2, axleT);

    // Body forces: gravity, drag, downforce, rolling out of the slipstream
    F.set(0, -p.mass * G, 0); T.set(0, 0, 0);
    const qd = 0.5 * RHO * vabs * vabs;
    if (vabs > 0.1) F.addScaledVector(this.vel, (-qd * p.cda * (1 - 0.34 * this.draft)) / vabs);
    const air = 1 - 0.12 * this.draft, dfF = qd * p.clF * air, dfR = qd * p.clR * air;
    F.addScaledVector(this.up, -(dfF + dfR));
    T.addScaledVector(this.left, dfF * p.a - dfR * p.b); // nose down is + about left

    // Ackermann steering
    const st = Math.tan(steer), steerL = Math.atan(st / (1 - (st * p.trackF) / (2 * p.wheelbase))), steerR = Math.atan(st / (1 + (st * p.trackF) / (2 * p.wheelbase)));

    // Suspension loads first, so the anti-roll bars can couple each axle
    for (let i = 0; i < 4; i++) {
      const q = w[i], front = i < 2, sx = i % 2 === 0 ? 1 : -1;
      const tw = front ? p.trackF : p.trackR;
      r.copy(this.left).multiplyScalar((sx * tw) / 2).addScaledVector(this.fwd, front ? p.a : -p.b);
      const mx = this.pos.x + r.x, my = this.pos.y + r.y, mz = this.pos.z + r.z;
      const h = this.track.query(mx, mz, q.hint < 0 ? this.hint : q.hint, TMP); q.hint = h.i;
      q.nx = h.nx; q.ny = h.ny; q.nz = h.nz; q.surface = h.surface;
      const un = this.up.x * h.nx + this.up.y * h.ny + this.up.z * h.nz;
      const dist = ((my - h.y) * h.ny) / Math.max(un, 0.25);
      const x0 = p.fz0[front ? 0 : 1] / p.k[front ? 0 : 1];
      let bump = 0;
      if (h.surface === 'kerb') bump = 0.005 * Math.sin(h.s * 5.2); else if (h.surface === 'grass') bump = 0.012 * Math.sin(h.s * 1.7 + h.d) ; else if (h.surface === 'gravel') bump = 0.016 * Math.sin(h.s * 2.3 + h.d * 1.3);
      q.comp = x0 + p.cg - dist + bump;
      q.visual = clamp(q.comp - x0, -0.12, p.travel[front ? 0 : 1] + 0.02);
      q.contact = q.comp > 0 && un > 0.2;
      q.px = mx - this.up.x * dist; q.py = my - this.up.y * dist; q.pz = mz - this.up.z * dist;
    }
    let onRoad = 0;
    for (let i = 0; i < 4; i++) {
      const q = w[i], ax = i < 2 ? 0 : 1, o = w[i ^ 1];
      if (!q.contact) { q.fz = 0; q.prevComp = q.comp; continue; }
      const x0 = p.fz0[ax] / p.k[ax], rate = q.prevComp < 0 ? 0 : clamp((q.comp - q.prevComp) / dt, -2.5, 2.5);
      let f = p.k[ax] * q.comp + p.c[ax] * rate * (rate < 0 ? 1.25 : 0.85) + p.arb[ax] * (q.comp - Math.max(o.comp, 0));
      const over = q.comp - x0 - p.travel[ax];
      if (over > 0) f += p.k[ax] * 7 * over + p.c[ax] * 0.8 * Math.max(rate, 0);
      q.fz = clamp(f, 0, p.fz0[ax] * 6); q.prevComp = q.comp;
      if (q.surface === 'asphalt' || q.surface === 'kerb') onRoad++;
    }

    // Tyres
    this.absActive = false;
    const wet = env.wet;
    for (let i = 0; i < 4; i++) {
      const q = w[i], front = i < 2, ax = front ? 0 : 1;
      q.steer = i === 0 ? steerL : i === 1 ? steerR : 0;
      const I = p.wheelI + ((front ? dF : dR) ? iAdd : 0);
      let tb = this.brakeOut * p.brake * (front ? p.bias : 1 - p.bias) * 0.5;
      if (i === escBrake) tb += escAmt * p.brake * 0.22;
      if (!front && c.handbrake > 0) tb += c.handbrake * p.brake * 0.42;
      if (this.frozen) tb = p.brake;
      if (!q.contact) { // airborne: spin freely
        const free = q.omega + (dt * drive[i]) / I, dec = (dt * tb) / I;
        q.omega = Math.abs(free) <= dec ? 0 : free - Math.sign(free) * dec;
        q.fx = q.fy = q.slip = q.alpha = q.skid = 0; q.angle += q.omega * dt;
        continue;
      }
      const n = this.n.set(q.nx, q.ny, q.nz);
      const cs = Math.cos(q.steer), sn = Math.sin(q.steer);
      const wf = this.wf.copy(this.fwd).multiplyScalar(cs).addScaledVector(this.left, sn);
      wf.addScaledVector(n, -wf.dot(n)).normalize();
      const wl = this.wl.crossVectors(n, wf);
      r.set(q.px - this.pos.x, q.py - this.pos.y, q.pz - this.pos.z);
      v.crossVectors(this.ang, r).add(this.vel);
      const vx = v.dot(wf), vy = v.dot(wl);
      // Grip
      const load = q.fz / p.fz0[ax];
      const heat = q.temp < 85 ? 1 - 0.000012 * (q.temp - 85) ** 2 : 1 - 0.000014 * Math.max(0, q.temp - 100) ** 2;
      const surf = SURF[q.surface] * lerp(1, SURF_WET[q.surface] * p.wetGrip, wet);
      const base = p.mu[ax] * surf * (1 - p.loadSens * (load - 1)) * clamp(heat, 0.8, 1) * (1 - 0.24 * q.wear * q.wear - cliff(q.wear));
      const D = Math.max(base, 0.1) * q.fz, soft = q.surface === 'grass' || q.surface === 'gravel' ? 1.8 : 1;
      const px = p.peakSlip * soft, py = p.peakAngle[ax] * soft;
      const vref = Math.max(Math.abs(vx), 3.2), sy = -vy / vref / py;
      // ABS modulates against last step's slip. The rear is held lower, and lower still while it corners, so the tail stays put.
      const absAt = front ? 0.95 : 0.72 * Math.sqrt(clamp(1 - q.alpha * q.alpha, 0.12, 1)), over = -q.slip * Math.sign(vx) - absAt;
      if (this.assists.abs && !this.frozen && c.handbrake <= 0 && tb > 0 && Math.abs(vx) > 3 && over > 0) { tb *= clamp(1 - over * (front ? 1.6 : 3), 0.05, 1); this.absActive = true; }
      // Implicit wheel spin: freeze the secant stiffness, solve, repeat
      let om = q.omega, K = 0, sx = 0, s = 0;
      for (let it = 0; it < 3; it++) {
        sx = (om * p.radius - vx) / vref / px; s = Math.hypot(sx, sy);
        const m = s > 1e-4 ? pacejka(s) / s : B * C;
        K = (D * p.lonCamber[ax] * m) / (px * vref);
        const den = 1 + (dt / I) * K * p.radius * p.radius;
        const free = (q.omega + (dt / I) * (drive[i] + K * p.radius * vx)) / den, dec = (dt * tb) / I / den;
        om = Math.abs(free) <= dec ? 0 : free - Math.sign(free) * dec;
      }
      sx = (om * p.radius - vx) / vref / px; s = Math.hypot(sx, sy);
      const m = s > 1e-4 ? pacejka(s) / s : B * C;
      let fx = D * p.lonCamber[ax] * m * sx, fy = D * p.latCamber[ax] * m * sy;
      fx = clamp(fx, -D * 1.1, D * 1.1);
      q.omega = om; q.angle += om * dt; q.slip = sx; q.alpha = sy; q.fx = fx; q.fy = fy; q.load = load;
      const roll = ROLL[q.surface] * q.fz * clamp(vx, -1, 1);
      // Heat, wear and skid intensity
      const slide = Math.hypot(om * p.radius - vx, vy), work = slide * Math.hypot(fx, fy);
      q.temp += dt * ((work / 1000) * 0.8 + Math.abs(vx) * load * 0.035 - (q.temp - lerp(32, 20, wet)) * (0.022 + Math.abs(vx) * 0.0011 + wet * 0.03));
      q.temp = clamp(q.temp, 15, 170);
      q.wear = clamp(q.wear + dt * (work / 1e6) * 0.0075 * p.wearRate * (q.temp > 110 ? 1.6 : 1) * (1 - wet * 0.6), 0, 1);
      q.skid = s > 1.15 && slide > 1.2 ? clamp((s - 1.15) * 0.9 + (slide - 1.2) * 0.05, 0, 1) : 0;
      const ff = this.f.copy(n).multiplyScalar(q.fz).addScaledVector(wf, fx - roll).addScaledVector(wl, fy);
      F.add(ff); T.add(v.crossVectors(r, ff));
    }

    // Integrate (semi-implicit Euler; angular in the body frame)
    const pvx = this.vel.x, pvz = this.vel.z, pvy = this.vel.y;
    if (this.frozen) { F.x *= 0; F.z *= 0; this.vel.x *= 0.8; this.vel.z *= 0.8; T.y = 0; }
    this.vel.addScaledVector(F, dt / p.mass);
    this.iq.copy(this.q).invert(); T.applyQuaternion(this.iq);
    T.set(T.x / p.ix, T.y / p.iy, T.z / p.iz).applyQuaternion(this.q);
    this.ang.addScaledVector(T, dt).multiplyScalar(1 - 0.12 * dt);
    this.pos.addScaledVector(this.vel, dt);
    const a = this.ang, al = a.length();
    if (al > 1e-6) { this.dq.setFromAxisAngle(this.v.copy(a).multiplyScalar(1 / al), al * dt); this.q.premultiply(this.dq).normalize(); }
    const ax = (this.vel.x - pvx) / dt, ay = (this.vel.y - pvy) / dt, az = (this.vel.z - pvz) / dt;
    this.gLat = lerp(this.gLat, (ax * this.left.x + ay * this.left.y + az * this.left.z) / G, 0.12);
    this.gLon = lerp(this.gLon, (ax * this.fwd.x + ay * this.fwd.y + az * this.fwd.z) / G, 0.12);
    // Parked: static friction
    if (vabs < 0.35 && thr < 0.03 && onRoad >= 3) { this.vel.multiplyScalar(0.9); this.ang.multiplyScalar(0.9); }
    this.bodyContacts();
  }

  /** Floor contact for the shell, and walls. */
  private bodyContacts() {
    const { p, r } = this, tr = this.track;
    const zf = p.noseOffset + p.halfL, zr = p.noseOffset - p.halfL;
    this.basis();
    // Shell against the ground (kerb strikes, rollovers)
    if (this.up.y < 0.92) for (let i = 0; i < 8; i++) {
      const sx = i & 1 ? 1 : -1, top = i & 2 ? p.height - p.cg : -p.cg + 0.12, z = i & 4 ? zf : zr;
      r.copy(this.left).multiplyScalar(sx * p.halfW * 0.9).addScaledVector(this.up, top).addScaledVector(this.fwd, z * 0.9);
      const h = tr.query(this.pos.x + r.x, this.pos.z + r.z, this.hint, TMP), pen = h.y - (this.pos.y + r.y);
      if (pen > 0) {
        this.v.crossVectors(this.ang, r).add(this.vel);
        const vn = this.v.y;
        if (vn < 0) this.impulse(r, 0, -vn * p.mass * 0.3, 0);
        this.impulse(r, -this.v.x * p.mass * 0.012, 0, -this.v.z * p.mass * 0.012);
        this.pos.y += pen * 0.3;
      }
    }
    // Barriers: vertical walls at the track's barrier offset
    for (let i = 0; i < 4; i++) {
      const sx = i & 1 ? 1 : -1, z = i & 2 ? zf : zr;
      r.copy(this.left).multiplyScalar(sx * p.halfW).addScaledVector(this.fwd, z);
      const h = tr.query(this.pos.x + r.x, this.pos.z + r.z, this.hint, TMP), side = h.d > 0 ? 1 : -1;
      const wall = (side > 0 ? lerp(tr.barL[h.i], tr.barL[(h.i + 1) % tr.n], h.t) : lerp(tr.barR[h.i], tr.barR[(h.i + 1) % tr.n], h.t)) - 0.25;
      const pen = Math.abs(h.d) - wall;
      if (pen <= 0) continue;
      const nx = -side * tr.lx[h.i], nz = -side * tr.lz[h.i];
      this.pos.x += nx * pen; this.pos.z += nz * pen;
      this.v.crossVectors(this.ang, r).add(this.vel);
      const vn = this.v.x * nx + this.v.z * nz;
      if (vn >= 0) continue;
      const tx = -nz, tz = nx, vt = this.v.x * tx + this.v.z * tz;
      const rn = r.z * nx - r.x * nz, rt = r.z * tx - r.x * tz;
      const jn = (-(1 + 0.18) * vn) / (1 / p.mass + (rn * rn) / p.iy);
      const jt = clamp(-vt / (1 / p.mass + (rt * rt) / p.iy), -0.22 * jn, 0.22 * jn);
      this.yawImpulse(r, nx * jn + tx * jt, nz * jn + tz * jt);
      this.impact = Math.max(this.impact, -vn); this.scrape = Math.max(this.scrape, Math.abs(vt));
    }
  }
  private impulse(r: Vector3, x: number, y: number, z: number) {
    const p = this.p;
    this.vel.x += x / p.mass; this.vel.y += y / p.mass; this.vel.z += z / p.mass;
    const t = this.wf.set(r.y * z - r.z * y, r.z * x - r.x * z, r.x * y - r.y * x).applyQuaternion(this.iq.copy(this.q).invert());
    this.ang.add(t.set(t.x / p.ix, t.y / p.iy, t.z / p.iz).applyQuaternion(this.q));
  }
  /** Horizontal impulse that only turns the car in yaw, so contacts never flip it. */
  yawImpulse(r: { x: number; z: number }, x: number, z: number) {
    this.vel.x += x / this.p.mass; this.vel.z += z / this.p.mass;
    this.ang.y += clamp((r.z * x - r.x * z) / this.p.iy, -2.2, 2.2);
  }
}
const TMP: SurfaceHit = { y: 0, nx: 0, ny: 1, nz: 0, surface: 'asphalt', s: 0, d: 0, i: 0, t: 0 };
