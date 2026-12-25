import { clamp, loopDelta, Rng, wrap } from '../core/math';
import type { CarSpec, Setup, UpgradeLevels, Weather } from '../data/types';
import { Driver, skillFor, type Rival } from '../ai/driver';
import { shouldStop, stopCost } from '../ai/strategy';
import { buildParams } from '../physics/params';
import { collideCars } from '../physics/collide';
import { ALL_ASSISTS, Vehicle, type Assists } from '../physics/vehicle';
import { PIT_STOP, type Track } from '../track/track';

export const DT = 1 / 120;
export interface EntrantDef { name: string; car: CarSpec; up?: UpgradeLevels; setup?: Setup; color: string; wheel?: number; player?: number; level?: number; assists?: Assists }
export type Mode = 'race' | 'trial' | 'licence';
export interface SessionDef {
  track: Track; weather: Weather; laps: number; entrants: EntrantDef[]; mode: Mode; seed?: number;
  wearScale?: number; pits?: boolean;
  /** Licence tests: start and finish anywhere on the lap. */
  segment?: { from: number; to: number; speed: number; lane?: number; stopZone?: [number, number] };
}
export class Entrant {
  v: Vehicle; driver: Driver; r: Rival;
  progress = 0;          // metres from the start line, unwrapped
  lap = 0; lapStart = 0; laps: number[] = []; best = Infinity; lapValid = true; lastLapValid = true;
  splits: number[] = []; bestSplits: number[] = []; splitDelta: number | null = null; splitAt = -99;
  position = 1; finished = false; finishTime = 0; totalTime = 0; dnf = false;
  auto: boolean;         // driven by the AI
  pitTime = 0; pitStops = 0; inPit = false; freshAt = 0; asked = -1; private prevS = 0; offTime = 0; wrongWay = false; wrongT = 0; resetT = 0; drafting = 0;
  constructor(readonly def: EntrantDef, readonly index: number, track: Track, rng: Rng, wet: number) {
    this.v = new Vehicle(buildParams(def.car, def.up, def.setup), track);
    this.v.assists = { ...(def.assists ?? ALL_ASSISTS) };
    this.driver = new Driver(this.v, track, skillFor(def.level ?? 0.8, rng), new Rng(rng.int(1, 1e9)), wet);
    this.auto = def.player === undefined;
    if (this.auto) this.v.assists = { ...ALL_ASSISTS };
    this.r = { v: this.v, s: 0, d: 0, ds: 0, active: true };
  }
  sync(track: Track) { const s = this.v.hit.s; const d = loopDelta(s, this.prevS, track.length); this.prevS = s; this.r.ds = d; this.r.s = s; this.r.d = this.v.hit.d; return d; }
  start(track: Track) { this.prevS = this.v.hit.s; this.r.s = this.prevS; this.r.d = this.v.hit.d; this.progress = loopDelta(this.prevS, 0, track.length); }
}
export type SessionEvent = { type: 'light'; n: number } | { type: 'go' } | { type: 'lap'; e: Entrant; time: number; best: boolean } | { type: 'split'; e: Entrant; delta: number | null } | { type: 'finish'; e: Entrant } | { type: 'pit'; e: Entrant } | { type: 'fail'; e: Entrant; why: string } | { type: 'hit'; e: Entrant; speed: number } | { type: 'contact'; a: Entrant; b: Entrant; speed: number };

export class Session {
  track: Track; cars: Entrant[] = []; time = 0; clock = 0; started = false; over = false; wet: number;
  countdown: number; events: SessionEvent[] = []; order: Entrant[] = []; rng: Rng;
  private rivals: Rival[] = [];
  private lights = 0; stopHold = 0; result: 'running' | 'pass' | 'fail' = 'running'; failWhy = '';
  constructor(readonly def: SessionDef) {
    this.track = def.track; this.wet = def.weather === 'wet' ? 1 : 0;
    this.rng = new Rng(def.seed ?? 1);
    const L = this.track.length;
    def.entrants.forEach((d, i) => {
      const e = new Entrant(d, i, this.track, this.rng, this.wet);
      if (def.segment) e.v.place(def.segment.from, def.segment.lane ?? this.track.sample(this.track.line, def.segment.from), def.segment.speed);
      else if (def.mode === 'trial') e.v.place(wrap(-140, L), this.track.sample(this.track.line, L - 140), 25);
      else { // staggered two-wide grid
        const row = i * 7.5 + 7, side = i % 2 ? -1 : 1, i0 = Math.floor(wrap(-row, L) / this.track.ds) % this.track.n;
        e.v.place(wrap(-row, L), side * Math.min(this.track.half[i0] * 0.45, 3.1));
      }
      e.v.p.wearRate *= def.wearScale ?? 1;
      e.start(this.track);
      if (def.segment) e.progress = 0;
      this.cars.push(e);
    });
    this.order = [...this.cars];
    this.rivals = this.cars.map((c) => c.r);
    this.countdown = def.mode === 'race' ? 4.2 : def.segment && def.segment.speed === 0 ? 3.2 : 0;
    const hold = this.countdown > 0;
    for (const e of this.cars) e.v.frozen = hold;
    if (!hold) this.started = true;
  }
  get players() { return this.cars.filter((c) => c.def.player !== undefined); }

  step() {
    const { track: t, def } = this, L = t.length;
    if (!this.started) {
      this.countdown -= DT;
      const n = this.countdown > 3.2 ? 0 : Math.min(3, Math.ceil(3.2 - this.countdown + 1e-6));
      if (n > this.lights) { this.lights = n; this.events.push({ type: 'light', n }); }
      if (this.countdown <= 0) { this.started = true; this.events.push({ type: 'go' }); }
    }
    if (this.started) this.time += DT;
    this.clock += DT;
    const rivals = this.rivals;
    for (const e of this.cars) {
      const v = e.v;
      if (this.started && v.frozen && !e.inPit) { if (!e.auto || this.time > e.driver.skill.reaction) v.frozen = false; }
      if (e.auto) {
        e.driver.update(DT, rivals, e.r, this.time);
        if (v.frozen && !e.inPit) { v.controls.throttle = 0.5; v.controls.brake = 0; }
      }
    }
    this.slipstream();
    for (const e of this.cars) e.v.step(DT, { wet: this.wet });
    const cars = this.cars;
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      if (!cars[i].r.active || !cars[j].r.active || cars[i].resetT > 0 || cars[j].resetT > 0) continue;
      const speed = collideCars(cars[i].v, cars[j].v);
      if (speed > 0) this.events.push({ type: 'contact', a: cars[i], b: cars[j], speed });
    }
    for (const e of cars) this.track1(e, L);
    this.order.sort((a, b) => (a.finished && b.finished ? a.finishTime - b.finishTime : a.finished ? -1 : b.finished ? 1 : b.progress - a.progress));
    this.order.forEach((e, i) => (e.position = i + 1));
    if (def.mode === 'race' && cars.every((c) => c.finished || c.dnf)) this.over = true;
  }

  private track1(e: Entrant, L: number) {
    const v = e.v, t = this.track, def = this.def;
    const ds = e.sync(t);
    e.resetT = Math.max(0, e.resetT - DT);
    if (v.impact > 1.2) this.events.push({ type: 'hit', e, speed: v.impact });
    if (this.started) e.progress += ds;
    // Wheels off
    const off = v.wheels.every((w) => w.surface === 'grass' || w.surface === 'gravel');
    e.offTime = off ? e.offTime + DT : 0;
    if (off && e.offTime > 0.12) e.lapValid = false;
    const facing = v.fwd.x * t.tx[v.hit.i] + v.fwd.z * t.tz[v.hit.i];
    e.wrongT = facing < -0.3 && v.speed > 3 ? e.wrongT + DT : 0; e.wrongWay = e.wrongT > 1;
    if (e.driver.needsReset) { e.driver.needsReset = false; if (e.auto) this.reset(e); }
    v.pitLimiter = !!def.pits && t.inPitLane(v.hit.i, v.hit.d);
    if (e.finished || !this.started) return;
    if (def.segment) return this.segment(e);
    this.pits(e);

    // Sector splits at one third and two thirds
    const now = this.time, lapPos = e.progress - e.lap * L, sector = clamp(Math.floor((lapPos / L) * 3), 0, 2);
    if (e.lap >= 0 && e.progress > 0 && sector > e.splits.length && e.splits.length < 2) {
      const s = now - e.lapStart; e.splits.push(s);
      const ref = e.bestSplits[e.splits.length - 1];
      e.splitDelta = ref === undefined ? null : s - ref; e.splitAt = now;
      this.events.push({ type: 'split', e, delta: e.splitDelta });
    }
    if (def.mode === 'trial' && e.progress > 0 && e.lap === 0 && e.lapStart === 0 && !e.laps.length) { e.lapStart = now - e.progress / Math.max(v.speed, 1); e.lapValid = true; }
    if (e.progress >= (e.lap + 1) * L) {
      const over = (e.progress - (e.lap + 1) * L) / Math.max(v.speed, 1), at = now - over, time = at - e.lapStart;
      const best = time < e.best && (def.mode !== 'trial' || e.lapValid);
      e.lap++; e.laps.push(time); e.lastLapValid = e.lapValid;
      if (best) { e.best = time; e.bestSplits = [...e.splits, time]; }
      e.splits = []; e.lapStart = at; e.lapValid = true;
      this.events.push({ type: 'lap', e, time, best });
      if (def.mode === 'race' && e.lap >= def.laps) {
        e.finished = true; e.finishTime = e.totalTime = at; e.auto = true; v.assists = { ...ALL_ASSISTS }; if (v.pitLimiter) e.driver.comeIn(v.hit.s, true); // finished in the pit lane: drive on out of it
        this.events.push({ type: 'finish', e });
      }
    }
  }

  private segment(e: Entrant) {
    const g = this.def.segment!, v = e.v, L = this.track.length, len = wrap(g.to - g.from, L) || L;
    if (this.result !== 'running') return;
    const fail = (why: string) => { this.result = 'fail'; this.failWhy = why; e.finished = true; this.over = true; this.events.push({ type: 'fail', e, why }); };
    if (e.offTime > 0.12) return fail('All four wheels left the track');
    if (v.impact > 2.5) return fail('Contact with the barrier');
    if (g.stopZone) {
      const p = e.progress + v.p.noseOffset + v.p.halfL;
      if (v.speed < 0.4 && this.time > 1) {
        if (p >= g.stopZone[0] && p <= g.stopZone[1]) { this.stopHold += DT; if (this.stopHold > 0.4) { this.result = 'pass'; e.finishTime = this.time - 0.4; } }
        else if (p > 25) return fail('Stopped outside the box');
      }
      if (p > g.stopZone[1] + 1) return fail('Overshot the box');
    } else if (e.progress >= len) { this.result = 'pass'; e.finishTime = this.time - (e.progress - len) / Math.max(v.speed, 1); }
    if ((this.result as string) === 'pass') { e.finished = true; this.over = true; this.events.push({ type: 'finish', e }); }
  }

  /** Every car has its own box, spread along the lane. */
  boxOf(e: Entrant) { const { boxFrom, boxTo } = this.track.pit, L = this.track.length; return wrap(boxFrom + (((e.index % 12) + 0.5) / 12) * wrap(boxTo - boxFrom, L), L); }

  private pits(e: Entrant) {
    if (!this.def.pits) return;
    const v = e.v, t = this.track, d = e.driver, L = t.length, wear = Math.max(...v.wheels.map((w) => w.wear));
    const toPit = wrap(t.pit.from - e.r.s, L), run = (e.progress - e.freshAt) / L;
    if (e.auto && !d.pit && toPit < 500 && toPit > 400 && e.asked < e.lap && run > 0.4) { // once a lap: stop at the end of this one?
      e.asked = e.lap;
      if (shouldStop(wear, wear / run, this.def.laps - e.lap - 1, d.predicted * 1.02, stopCost(t, d.profile) * (0.85 + 0.3 * d.skill.aggression)))
        d.comeIn(this.boxOf(e));
    }
    // Rivals are served in their own box, a player anywhere along the row
    const ready = !e.auto || (d.pit && !d.pit.done && Math.abs(loopDelta(d.pit.box, e.r.s, L)) < 1.5);
    if (!e.inPit && e.pitTime === 0 && ready && Math.abs(v.speed) < 0.6 && t.inPitBox(v.hit.s, v.hit.d) && wear > 0.03) { e.inPit = true; v.frozen = true; this.events.push({ type: 'pit', e }); }
    if (e.inPit) {
      e.pitTime += DT;
      if (e.pitTime > PIT_STOP) { for (const w of v.wheels) { w.wear = 0; w.temp = 65; } e.inPit = false; v.frozen = false; e.pitStops++; e.freshAt = e.progress; d.needsReset = false; if (d.pit) d.pit.done = true; }
    } else if (e.pitTime > 0 && !v.pitLimiter) e.pitTime = 0;
  }

  /** Cars tucked in behind another run in a hole in the air. */
  private slipstream() {
    for (const a of this.cars) {
      let best = 0;
      if (a.v.speed > 15) for (const b of this.cars) {
        if (a === b || b.v.speed < 12) continue;
        const gap = loopDelta(b.r.s, a.r.s, this.track.length);
        if (gap > 2 && gap < 38) best = Math.max(best, (1 - gap / 38) * clamp(1.5 - Math.abs(a.r.d - b.r.d) / 1.4, 0, 1));
      }
      a.v.draft = a.v.draft + (best - a.v.draft) * 0.03; a.drafting = a.v.draft;
    }
  }

  /** Put a car back on the road, pointing the right way. Costs time, never gains distance. */
  reset(e: Entrant) {
    const s = e.v.hit.s, keep = e.v.wheels.map((w) => [w.temp, w.wear] as const);
    e.v.place(s, this.track.sample(this.track.line, s) * 0.5, 0);
    e.v.wheels.forEach((w, i) => { w.temp = keep[i][0]; w.wear = keep[i][1]; });
    e.resetT = 2.5; e.lapValid = false; e.driver.offset = 0; e.driver.pit = null; e.sync(this.track);
  }

  gapTo(e: Entrant, other: Entrant) { return (other.progress - e.progress) / Math.max(e.v.speed, 12); }

  /** After the player finishes, run the rest of the field to the flag at full speed. */
  fastForward(maxSeconds = 240) {
    for (let i = 0; i < maxSeconds / DT && !this.over; i++) { this.step(); this.events.length = 0; }
    for (const e of this.cars) if (!e.finished) { e.dnf = true; e.totalTime = 0; }
  }
}
