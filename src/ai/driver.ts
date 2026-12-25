import { approach, clamp, curve, lerp, loopDelta, Rng, wrap } from '../core/math';
import { cliff, MAX_STEER, type Vehicle } from '../physics/vehicle';
import { PIT_BOX, PIT_LANE, type Track } from '../track/track';
import { PIT_PACE } from './strategy';
import { speedProfile } from './profile';

/** What makes one rival quicker than another. Nothing here touches the car. */
export interface Skill { pace: number; consistency: number; aggression: number; reaction: number }
export const skillFor = (level: number, rng: Rng): Skill => ({ // level 0..1
  pace: clamp(lerp(0.8, 0.985, level) + rng.range(-0.018, 0.012), 0.7, 1),
  consistency: clamp(lerp(0.45, 0.97, level) + rng.range(-0.06, 0.03), 0, 1),
  aggression: rng.range(0.25, 0.95), reaction: lerp(0.45, 0.16, level) + rng.range(0, 0.15),
});
export interface Rival { v: Vehicle; s: number; d: number; ds: number; active: boolean; gap?: number }

export const TUNE = { approach: 0.3, fix: 0.8, yaw: 2 };
export class Driver {
  profile: Float64Array; predicted: number;
  offset = 0;            // current lateral offset from the racing line
  private want = 0; private wobble = 0; private mistake = 0; private mistakeKind = 0; private nextMistake: number;
  private stuck = 0; private reverseT = 0; private defended = 0; private int = 0;
  private lo = 0; private hi = 0; private loD = 0; private hiD = 0; private roomL = 0; private roomR = 0; // our part of the road beside other cars: limits measured from the line, limits fixed to the road, and metres left free at each edge
  needsReset = false; private wetMul: number; private grip = 1;
  /** The stop under way: where our box is (metres round the lap), whether we have had our tyres or are only driving through, how long before the lane we start moving over, and the offset we leave the line from. */
  pit: { box: number; done: boolean; through: boolean; lead: number; base: number } | null = null;
  constructor(readonly car: Vehicle, readonly track: Track, readonly skill: Skill, private rng: Rng, wet: number) {
    const r = speedProfile(car.p, track, wet);
    this.profile = r.v; this.predicted = r.time;
    this.nextMistake = this.mistakeGap(); this.wetMul = 1 - wet * (1 - car.p.wetGrip);
  }
  private mistakeGap() { return this.rng.range(18, 60) * lerp(0.7, 5, this.skill.consistency ** 2); }

  update(dt: number, others: Rival[], self: Rival, time: number) {
    const { car, track: t, skill } = this, p = car.p, c = car.controls, v = Math.max(car.speed, 0), n = t.n;
    const i = car.hit.i, half = t.half[i];

    // Occasional human error: brake late, or run wide
    this.nextMistake -= dt; this.mistake = Math.max(0, this.mistake - dt);
    if (this.nextMistake < 0) { this.mistake = this.rng.range(0.8, 1.8); this.mistakeKind = this.rng.next() < 0.55 ? 0 : 1; this.nextMistake = this.mistakeGap(); }
    if (this.rng.next() < dt * 0.6) this.wobble = this.rng.range(-1, 1) * (1 - skill.consistency) * 0.9;

    const gone = Math.max(cliff(Math.max(car.wheels[0].wear, car.wheels[1].wear)), cliff(Math.max(car.wheels[2].wear, car.wheels[3].wear))); this.grip = this.wetMul * (1 - gone);
    // Tyre stop
    const out = this.pit ? loopDelta(self.s, t.pit.to, t.length) : 0; if (out > 14 && out < 200) this.pit = null; // back on the road: an ordinary race again
    const pit = this.pit, over = !!pit && loopDelta(self.s, t.pit.from, t.length) > -pit.lead;

    // Traffic
    let goal = this.wobble, cap = Infinity;
    const lineD = t.sample(t.line, self.s);
    const myW = p.halfW;
    let aheadGap = 1e9, near = false, dodge = false, farL = 0, farR = 0;
    this.lo = this.loD = -1e9; this.hi = this.hiD = 1e9; this.roomL = this.roomR = 0;
    const myRel = self.d - lineD, myDrift = drift(t, self), meSoon = clamp(self.d + (myDrift + slopeAt(t, i) * v) * 0.5, myW - half, half - myW);
    for (const o of others) {
      if (o === self || !o.active) continue;
      const gap = loopDelta(o.s, self.s, t.length), len = p.halfL + o.v.p.halfL, lat = o.d - self.d, wide = myW + o.v.p.halfW, clear = wide + 0.45;
      const closing = v - o.v.speed;
      if (gap < -30 || gap > len + 6 + Math.max(v * 1.5, closing * 3.2)) continue;
      const free = Math.abs(gap) - len, side = Math.sign(lat) || 1;
      // Its drift is measured against the racing line, so a bend both cars follow does not count; latSoon is the distance across in half a second
      const oDrift = drift(t, o), latSoon = o.d + (oDrift + slopeAt(t, o.v.hit.i) * o.v.speed) * 0.5 - meSoon;
      // Beside us, or about to be: split the road between the two cars, wherever the line goes, and leave it its width at the edge
      if (Math.abs(o.d) < half + 1.5 && free < 1.5 + Math.max(0, gap > 0 ? closing : -closing) * 0.8 && (free < 0 || Math.abs(lat) > wide * 0.8)) {
        const its = o.d - lineD + oDrift * LEAD, mid = (its + myRel + myDrift * LEAD) / 2, berth = wide + SIDE;
        near = true;
        // It may follow the line, or hold a lane of its own as a player might: allow for both
        const there = o.d + (oDrift + slopeAt(t, o.v.hit.i) * o.v.speed) * LEAD;
        if (side > 0) this.hiD = Math.min(this.hiD, there - berth); else this.loD = Math.max(this.loD, there + berth);
        if (side > 0) { this.hi = Math.min(this.hi, mid - berth / 2, its - berth); this.roomL = Math.max(this.roomL, this.roomL && Math.abs(farL - o.d) > wide * 0.8 ? berth * 2 : berth); farL = o.d; }
        else { this.lo = Math.max(this.lo, mid + berth / 2, its + berth); this.roomR = Math.max(this.roomR, this.roomR && Math.abs(farR - o.d) > wide * 0.8 ? berth * 2 : berth); farR = o.d; }
        // It is in front and there will be no room for both: give way, without stamping on the brakes
        const spare = latSoon * side - wide - 0.2;
        if (gap > 0 && spare < 0) cap = Math.min(cap, Math.max(o.v.speed + 1 + Math.max(spare * 5, -2.8), v - 1.6));
      }
      if (gap > 0 && free > 0) {
        const tta = closing > 0.3 ? free / closing : 9, myFuture = t.sample(t.line, self.s + gap) + this.offset;
        if (gap < aheadGap && Math.abs(o.d - myFuture) < clear + 0.4 && (tta < 3.2 || free < 5)) {
          // Someone ahead in our path: look for the side with room
          aheadGap = gap; dodge = o.v.speed < 5 && time > 8; // all but stopped, and not on the grid: aim round it early and move over briskly
          const roomL = half - 0.4 - myW - (o.d + clear), roomR = o.d - clear - (-half + 0.4 + myW);
          const nextK = t.sample(t.lineK, self.s + gap + v * 1.2);
          let to = Math.abs(roomL - roomR) < 1.2 ? Math.sign(nextK) || 1 : roomL > roomR ? 1 : -1;
          if (Math.abs(lat) > 0.9 && (!dodge || free < 15) && (lat > 0 ? roomR : roomL) > 0) to = -side; // stay on the side already taken
          if ((to > 0 ? roomL : roomR) > -0.15 && closing > -2) goal = o.d + to * (clear + 0.35) - (dodge ? t.sample(t.line, self.s + gap) : lineD);
        }
        // Behind it: only as much faster as the brakes can take off again in the space left
        if (Math.min(Math.abs(lat), Math.max(latSoon * side, 0)) < wide + 0.15 + clamp(closing * 0.04, 0, 0.4)) {
          const room = free - 1, brakes = Math.max(lerp(1.6, 3, skill.aggression) + Math.min(o.v.gLon, 0) * 3 + clamp(closing - 8, 0, 10) * 0.4, 0.4); // less in hand while it is braking too, all of them for a car that has all but stopped
          cap = Math.min(cap, o.v.speed + (room > 0 ? Math.sqrt(2 * brakes * room) : room * 1.5));
        }
      }
      // In the pits everyone uses one narrow lane: keep a car's length of road in hand, and fall in behind whoever is ahead at the entry
      if (over && gap > 0) {
        const e = o.d * t.pit.side - half, ov = Math.max(o.v.speed, 0);
        if (Math.abs(o.d - this.pitPath(o.s)) < wide + 0.3) cap = Math.min(cap, free > 2 ? Math.sqrt(ov * ov + 5 * (free - 2)) : Math.max(ov - (2 - Math.max(free, 0)) * 1.5, 0));
        else if (free < 1.5 && ov > 3 && e > -3 && e < PIT_LANE + 1.2) cap = Math.min(cap, ov - 1.5);
      }
      // Defend: one move to the inside when attacked on a straight
      if (gap < -len && gap > -14 && closing < -1 && Math.abs(t.lineK[i]) < 0.003 && time - this.defended > 9 && this.rng.next() < dt * skill.aggression * 2.2) this.defended = time;
    }
    if (time - this.defended < 2.2 && aheadGap > 60 && v > 20) goal = lerp(goal, (Math.sign(t.sample(t.lineK, self.s + 110)) || 1) * (half - 2.4) - lineD, 0.7);
    if (this.mistake > 0 && this.mistakeKind === 1) goal -= Math.sign(t.lineK[i]) * 1.4;

    const lim = half - myW - 0.25;
    goal = clamp(goal + lineD, -lim, lim) - lineD;
    this.want = goal;
    const relax = Math.abs(goal) < Math.abs(this.offset) ? 1.6 : 3.1;
    this.offset = approach(this.offset, this.want, dt * relax * clamp(v / 12, dodge ? 1 : 0.25, 1.15));

    if (pit && !over) pit.base = this.offset;
    if (over) near = true;
    if (near || aheadGap < 1e9) this.offset = this.lane(self.s, v) - lineD;

    // Steering: follow the curvature of the line, correct by the error at a preview point, damp yaw
    const look = clamp(5 + v * 0.55, 6, 48), ls = self.s + look, lim2 = p.halfW + 0.2;
    const path = (s: number, o: typeof A) => t.at(s, clampLat(t, s, t.sample(t.line, s) + this.offset, lim2), o);
    path(self.s - 2, A); path(self.s + 2, B); path(ls, TMP);
    let turn = 0; // extra bend of the shared path over the line's own
    if (near) {
      t.at(self.s - 2, t.sample(t.line, self.s - 2) + this.offset, A); t.at(self.s + 2, t.sample(t.line, self.s + 2) + this.offset, B); t.at(ls, t.sample(t.line, ls) + this.offset, TMP);
      const own = bow();
      t.at(self.s - 2, this.lane(self.s - 2, v), A); t.at(self.s + 2, this.lane(self.s + 2, v), B); t.at(ls, this.lane(ls, v), TMP);
      turn = (2 * (bow() - own)) / (look * look);
    }
    const hl = Math.hypot(B.x - A.x, B.z - A.z) || 1, px = (B.x - A.x) / hl, pz = (B.z - A.z) / hl;
    const ideal = (TMP.x - (A.x + B.x) / 2) * pz - (TMP.z - (A.z + B.z) / 2) * px;
    const vh = Math.hypot(car.vel.x, car.vel.z), mv = v > 5 && vh > 1;
    const hx = mv ? car.vel.x / vh : car.fwd.x, hz = mv ? car.vel.z / vh : car.fwd.z;
    const dx = TMP.x - car.pos.x, dz = TMP.z - car.pos.z, lat = dx * hz - dz * hx, fwd = dx * hx + dz * hz;
    const bend = Math.min(Math.abs(t.sample(t.lineK, self.s + v * 0.3)) * v * v / (p.mu[0] * this.grip * 9.81), 1);
    // Head back to the line no more steeply than the tyres can straighten up from; a steeper return overshoots and weaves
    const gripAcc = p.mu[0] * this.grip * 9.81, room = gripAcc / Math.max(v * v, 60);
    const side = ((A.x + B.x) / 2 - car.pos.x) * pz - ((A.z + B.z) / 2 - car.pos.z) * px, sideMax = 0.5 * ((dodge ? 1 : TUNE.approach) + 0.4 * bend) * room * look * look;
    const gap = lat - ideal - side + clamp(side, -sideMax, sideMax), fix = TUNE.fix * room;
    const curvature = t.sample(t.lineK, self.s + v * 0.12) + turn + clamp((2 * gap) / (look * look), -fix, fix);
    let steer = fwd > 0 ? Math.atan(curvature * p.wheelbase) + curvature * v * v * 0.0004 : Math.sign(lat) * MAX_STEER;
    steer += (curvature * v - car.yawRate) * clamp(0.04 + v * 0.0012, 0, 0.09) * TUNE.yaw;
    if (v > 6) { // stay within the slip the front tyres can use; this also counter-steers a slide
      const flow = car.frontFlow(), rearA = Math.max(Math.abs(car.wheels[2].alpha), Math.abs(car.wheels[3].alpha));
      const max = p.peakAngle[0] * clamp(1.08 - Math.max(0, rearA - 0.95) * 0.9, 0.25, 1.08);
      steer = clamp(steer, flow - max, flow + max);
    }
    c.steer = clamp(steer / MAX_STEER, -1, 1);

    // Speed
    const j = wrap(Math.floor((self.s + v * 0.12) / t.ds), n);
    let pace = Math.sqrt(skill.pace) * 0.985;
    if (this.mistake > 0 && this.mistakeKind === 0) pace *= 1.05;
    let target = this.profile[j] * pace;
    const kLine = t.lineK[j], tight = 1 + this.offset * kLine; // inside line = smaller radius
    if (this.offset * kLine > 0) target *= Math.sqrt(clamp(1 - this.offset * kLine * 6, 0.72, 1)); else if (tight < 1) target *= 0.985;
    // Cooked or worn tyres need respect
    const wear = (car.wheels[0].wear + car.wheels[1].wear + car.wheels[2].wear + car.wheels[3].wear) / 4;
    const heat = Math.max(...car.wheels.map((w) => w.temp));
    target *= (1 - 0.12 * wear * wear) * (1 - clamp((heat - 125) * 0.0011, 0, 0.05)) * Math.sqrt(1 - gone) * (1 - gone * 0.6);
    // Sharing a corner means a tighter path than the line: slow down for the bend that path really has, less where banking helps to hold the car
    if (near) {
      const h = look * 0.5, cl = 0.6 * (p.clF + p.clR), grip = gripAcc * 0.9;
      let e0 = this.lane(self.s, v) - lineD, e1 = this.lane(self.s + h, v) - t.sample(t.line, self.s + h);
      for (let q = 1; q <= 5; q++) {
        const s = self.s + q * h, e2 = this.lane(s + h, v) - t.sample(t.line, s + h), k = t.sample(t.lineK, s), mu = grip / 9.81, bent = Math.abs(k / Math.max(1 - e1 * k, 0.4) + (e2 - 2 * e1 + e0) / (h * h));
        if (bent > Math.abs(k)) { const help = Math.max(-Math.sign(k) * t.sample(t.bank, s) - 0.08, 0), hold = (grip * (1 + help / mu)) / Math.max(1 - mu * help, 0.3), v2 = (hold * p.mass) / Math.max(bent * p.mass - (hold / 9.81) * cl, 1e-3); cap = Math.min(cap, Math.sqrt(v2 + grip * 1.1 * Math.max(q * h - v * 0.12, 0))); }
        e0 = e1; e1 = e2;
      }
    }
    target = Math.min(target, Math.max(cap, pit ? 0 : 4));
    let waiting = false;
    if (pit) {
      const brakes = 0.5 * gripAcc, into = loopDelta(t.pit.from + 8, self.s, t.length), to = loopDelta(pit.box, self.s, t.length);
      if (loopDelta(t.pit.to, self.s, t.length) > 20) target = Math.min(target, Math.sqrt(PIT_PACE ** 2 + 2 * brakes * Math.max(into, 0)));
      if (!pit.done) target = Math.min(target, to > 0.4 ? Math.sqrt(2 * 3 * (to - 0.3)) : 0);
      else if (!pit.through && Math.abs(to) < 4) { // pull out when the lane beside us is clear
        const mine = t.pit.side * (half + PIT_LANE);
        for (const o of others) if (o !== self && o.active && Math.abs(o.d - mine) < 1.4 && o.v.speed > 2) { const g = loopDelta(o.s, self.s, t.length); if (g < 9 && g > -8 - o.v.speed * 1.8) waiting = true; }
        if (waiting && v < 3) target = 0; else waiting = false;
      }
      if (target < 0.6) waiting = true;
    }
    // Running wide: bring the speed down until the car comes back to its line
    const wide = (lineD + this.offset - self.d) * Math.sign(t.lineK[j]);
    const washing = Math.abs(t.lineK[j]) > 0.002 && wide > 0.9 ? wide - 0.9 : 0;
    target *= 1 - clamp(washing * 0.05, 0, 0.25);
    if (car.hit.surface === 'grass' || car.hit.surface === 'gravel') target = Math.min(target, 24);
    const err = target - v;
    this.int = clamp(this.int + err * dt * 0.1, -0.1, 0.2);
    if (err > 0) { c.brake = 0; c.throttle = clamp(0.22 + err * 0.55 + this.int, 0, 1); }
    else { c.throttle = clamp(0.25 + err * 0.6, 0, 0.3); c.brake = clamp((-err - 0.35) * 0.42, 0, 1); }
    // Two wheels in the dirt at speed: a hard stop would spin the car, so slow it gently and steer it back
    const loose = car.wheels.some((w) => w.surface === 'grass' || w.surface === 'gravel'); if (loose && v > 24) c.brake = Math.min(c.brake, 0.3);
    // Ease off the power while the car is loaded up or sliding
    const use = Math.abs(car.wheels[0].alpha) + Math.abs(car.wheels[1].alpha);
    if (use > 1.9 && v > 10 && c.throttle > 0) c.throttle *= clamp(2.75 - use * 0.95, 0.12, 1);
    // Feed in only the power the driven tyres can take on top of the cornering load
    const force = Math.max(500, (curve(p.torque, car.rpm) * (1 - p.boostShare * (1 - car.boost)) * Math.abs(car.ratio()) * p.efficiency) / p.radius), share = p.drive === 'AWD' ? 0.86 : p.drive === 'FF' ? 0.55 : Math.min(0.62, p.a / p.wheelbase + 0.09);
    const used = clamp(Math.abs(car.gLat) / (p.mu[1] * 0.98 * this.grip), 0, 1), avail = p.mu[1] * this.grip * p.mass * 9.81 * share * Math.sqrt(1 - used * used);
    c.throttle = Math.min(c.throttle, clamp((avail * 0.95) / force, 0.1, 1));
    if (washing > 0.5) c.throttle *= 0.55;
    const rear = Math.max(Math.abs(car.wheels[2].alpha), Math.abs(car.wheels[3].alpha));
    if (v > 8 && rear > 1.1) { c.brake *= clamp(2.4 - rear * 1.3, 0.1, 1); if (Math.abs(car.slipAngle) > 0.12) c.throttle *= 0.4; }
    c.handbrake = 0;
    if (pit && v < 1) { c.brake = 0; if (waiting) { c.throttle = 0; c.handbrake = 1; } } // at a standstill the foot brake would select reverse

    // Recover from a wall or the infield
    const dirErr = Math.sin(car.track.at(self.s, 0, TMP).yaw) * car.fwd.x + Math.cos(TMP.yaw) * car.fwd.z;
    if (Math.abs(car.speed) < 1.5 && !car.frozen) this.stuck += pit ? dt * (waiting ? 0.1 : 0.25) : dt; else this.stuck = Math.max(0, this.stuck - dt * 0.7);
    if (this.reverseT > 0) { this.reverseT -= dt; c.throttle = 0; c.brake = 1; c.steer = -c.steer; }
    else if (this.stuck > 1.8 && !pit) { this.reverseT = 1.6; }
    if (this.stuck > 5 || (dirErr < -0.3 && v < 3 && this.stuck > 2.5) || car.up.y < 0.3) { this.needsReset = true; this.stuck = 0; this.reverseT = 0; }
  }

  /** Where across the road our path runs at s while other cars are near: the line plus our offset, kept to our part of the road. */
  private lane(s: number, v: number) {
    const t = this.track, p = this.car.p, line = t.sample(t.line, s), k = t.sample(t.lineK, s), edge = t.sample(t.half, s) - p.halfW - 0.25;
    const spill = 0.7 * Math.min((Math.abs(k) * v * v) / (p.mu[0] * this.grip * 9.81), 1); // a loaded car runs wide: keep that much more from the outer edge
    const a = -edge + this.roomR + (k > 0 ? spill : 0), b = Math.max(a, edge - this.roomL - (k < 0 ? spill : 0));
    const want = this.pit && loopDelta(s, t.pit.from, t.length) > -this.pit.lead ? this.pitPath(s) : line + this.offset;
    if (this.pit && Math.abs(want) > edge) return want; // off the road, in the pits
    const lo = clamp(Math.max(line + this.lo, this.loD), a, b), hi = clamp(Math.min(line + this.hi, this.hiD), a, b);
    return lo > hi ? (lo + hi) / 2 : // squeezed from both sides: the middle, not one side and then the other
      clamp(want, lo, hi);
  }

  /** Come in for tyres, to the box at this distance round the lap. `through` drives along the lane without stopping. */
  comeIn(box: number, through = false) {
    const t = this.track, v = this.profile[wrap(Math.round((t.pit.from - 150) / t.ds), t.n)];
    let lead = 0; const most = clamp(v * 3.6, 50, 280); // start across the road once the last corner is behind us
    while (lead < most && Math.abs(t.sample(t.lineK, t.pit.from - lead)) < 0.006) lead += 4;
    this.pit = { box, done: through, through, lead, base: this.offset };
  }
  /** Our way across: from the line to the edge of the road, over the slip road, along the lane, into the box and out again. */
  private pitPath(s: number) {
    const t = this.track, { box, through, lead, base } = this.pit!, half = t.sample(t.half, s), x = loopDelta(s, t.pit.from, t.length), y = loopDelta(s, t.pit.to, t.length), b = loopDelta(s, box, t.length), EDGE = -1.7;
    const e = lerp(EDGE, PIT_LANE, ease(x, -12, 50)) + (EDGE - PIT_LANE) * ease(y, -46, 14) + (through ? 0 : PIT_BOX - PIT_LANE) * (ease(b, -16, -2) - ease(b, 2, 16));
    return lerp(t.sample(t.line, s) + base, t.pit.side * (half + e), ease(x, -lead, Math.max(-10, 50 - lead)));
  }
}
/** How far ahead, in seconds, a neighbour's drift is read, and the gap kept beside it. */
const LEAD = 0.35, SIDE = 0.7;
/** 0 to 1 between a and b, with no sudden bend at either end. */
function ease(x: number, a: number, b: number) { const u = clamp((x - a) / (b - a), 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); }
/** Sideways speed of a car against the racing line. */
function drift(t: Track, o: Rival) { const i = o.v.hit.i; return o.v.vel.x * t.lx[i] + o.v.vel.z * t.lz[i] - slopeAt(t, i) * o.v.speed; }
/** How fast the line crosses the road, per metre driven. */
function slopeAt(t: Track, i: number) { return (t.line[i + 1 === t.n ? 0 : i + 1] - t.line[i]) / t.ds; }
const TMP = { x: 0, y: 0, z: 0, yaw: 0 }, A = { ...TMP }, B = { ...TMP };
/** How far TMP lies to the side of the direction from A to B. */
function bow() { const x = B.x - A.x, z = B.z - A.z, h = Math.hypot(x, z) || 1; return ((TMP.x - (A.x + B.x) / 2) * z - (TMP.z - (A.z + B.z) / 2) * x) / h; }
function clampLat(t: Track, s: number, d: number, m: number) { if (m < 0) return d; const h = t.sample(t.half, s) - m; return clamp(d, -h, h); }
