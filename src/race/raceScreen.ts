import type { WebGLRenderer } from 'three';
import type { Sound } from '../audio/sound';
import type { Input } from '../core/input';
import { clamp, fmtTime, lerp } from '../core/math';
import type { TimeOfDay, Weather } from '../data/types';
import { DirectorCamera, DriveCamera, VIEWS, type ViewName } from '../render/cameras';
import { AirLife } from '../render/effectsAir';
import type { Quality } from '../render/quality';
import { RaceView } from '../render/raceView';
import type { Track } from '../track/track';
import { speedProfile } from '../ai/profile';
import { h, show } from '../ui/dom';
import { Hud } from '../ui/hud';
import type { Focus } from '../ui/nav';
import { GhostPlayer, GhostRecorder, newPose, poseOf, Recorder, type GhostData, type Pose } from './replay';
import { DT, Session, type EntrantDef, type SessionDef } from './session';

export interface RaceConfig {
  title: string; track: Track; weather: Weather; time: TimeOfDay; laps: number; mode: SessionDef['mode']; entrants: EntrantDef[]; segment?: SessionDef['segment']; seed?: number; pits?: boolean; wearScale?: number;
  targets?: [number, number, number]; ghost?: GhostData | null; objective?: string; quitLabel?: string;
}
export interface RaceResult { order: { index: number; name: string; time: number; gap: number | null; finished: boolean; player?: number }[]; position: number; best: number; time: number; pass: boolean; why: string; bestValid: number; ghost: GhostData | null; clean: boolean; km: number }
export interface RaceHost {
  r: WebGLRenderer; input: Input; focus: Focus; sound: Sound; ui: HTMLElement; quality: Quality; mph: boolean; line: boolean; view: ViewName; size(): { w: number; h: number };
  onView(v: ViewName): void;
  /** Panel shown when the race is over. `actions` always include replay. */
  results(res: RaceResult, screen: RaceScreen): HTMLElement;
  quit(screen: RaceScreen): void; settings(close: () => void): void; retry?(): void;
  /** A trial lap beat the stored ghost. */
  onGhost?(g: GhostData): void;
}

/** Runs one session on screen: fixed-step simulation, interpolation, cameras, HUD, pause, finish and replay. */
export class RaceScreen {
  readonly s: Session; readonly view: RaceView; private life: AirLife; private acc = 0; private prev: Pose[]; private cur: Pose[]; private cams: DriveCamera[] = []; private director: DirectorCamera; private huds: Hud[] = []; private rec: Recorder; private recT = 0; private profiles: Float64Array[] = [];
  phase: 'drive' | 'finish' | 'results' | 'replay' = 'drive'; paused = false; private pauseEl: HTMLElement | null = null; private endT = 0; private resultsEl: HTMLElement | null = null; private root = h('div.race'); private replayBar: HTMLElement | null = null;
  private rt = 0; private rSpeed = 1; private rCar = 0; private rCam: 'director' | ViewName = 'director'; private ghostRec = new GhostRecorder(); private ghostPlay: GhostPlayer | null; private ghostPose = newPose(); bestGhost: GhostData | null = null; private bestValid = Infinity; private hits = 0; private dead = false; private dist = 0; lapSamples = 0;
  constructor(readonly c: RaceConfig, readonly host: RaceHost) {
    this.s = new Session({ track: c.track, weather: c.weather, laps: c.laps, entrants: c.entrants, mode: c.mode, seed: c.seed, segment: c.segment, pits: c.pits, wearScale: c.wearScale }); const s = this.s;
    this.view = new RaceView(host.r, s, c.track, c.time, c.weather, host.quality); this.view.models.forEach((m, i) => (m.root.userData.exhaust = { power: s.cars[i].def.car.engine === 'electric' ? 0 : s.cars[i].def.car.power, redline: s.cars[i].def.car.redline })); this.life = new AirLife(c.track, c.time, c.weather, host.quality.level); this.view.scene.add(this.life.group); this.prev = s.cars.map((e) => poseOf(e.v, newPose())); this.cur = s.cars.map((e) => poseOf(e.v, newPose())); this.director = new DirectorCamera(c.track); this.rec = new Recorder(s.cars.length); this.replayCam = new DriveCamera(c.track);
    for (const e of s.players) { const d = new DriveCamera(c.track); d.view = host.view; this.cams.push(d); const hud = new Hud(s, e, c.track, { mph: host.mph, targets: c.targets, stop: c.segment?.stopZone }); this.huds.push(hud); this.root.append(hud.root); this.profiles.push(speedProfile(e.v.p, c.track, s.wet, 1).v); }
    this.root.classList.toggle('two', this.cams.length > 1); host.ui.append(this.root); this.ghostPlay = c.ghost ? new GhostPlayer(c.ghost) : null; if (c.ghost) this.view.setGhost(s.cars[0].def.car, c.ghost.color);
    host.input.driving = true; host.input.split = this.cams.length > 1; host.input.resetDrive(); this.resize(); host.sound.race(s.cars.map((e) => e.def.car), c.weather === 'wet', s.players.map((e) => e.index)); this.rCar = s.players[0]?.index ?? 0;
    if (c.objective) this.huds[0]?.say(c.title, c.objective, 4.5); else this.huds.forEach((q) => q.say(c.title, c.mode === 'race' ? `${c.laps} ${c.laps === 1 ? 'lap' : 'laps'}` : 'Cross the line to start the clock', 3.2));
  }
  private rects() { const { w, h: ht } = this.host.size(); return this.cams.length > 1 && this.phase !== 'replay' && this.phase !== 'results' ? [{ x: 0, y: ht / 2, w, h: ht / 2 }, { x: 0, y: 0, w, h: ht / 2 }] : [{ x: 0, y: 0, w, h: ht }]; }
  resize() { const { w, h: ht } = this.host.size(); this.view.resize(w, ht); this.rects().forEach((r, i) => this.huds[i]?.resize(r.w, r.h)); }

  frame(dt: number) {
    if (this.dead) return; const { host, s } = this;
    for (const a of host.input.frame(dt)) {
      if (this.phase !== 'drive') continue;
      if (a.action === 'pause') this.pause(); else if (this.paused) continue;
      else if (a.action === 'camera') { const c = this.cams[a.player]; c?.next(); if (c && a.player === 0) host.onView(c.view); } else if (a.action === 'reset') { const e = s.players[a.player]; if (e && s.started && !e.finished && !s.def.segment) { s.reset(e); this.huds[a.player].say('Back on track', '', 1.4); } }
    }
    if (this.phase === 'replay') this.replayFrame(dt); else { if (!this.paused) this.simulate(Math.min(dt, 0.1)); this.live(this.paused ? 0 : dt); }
  }
  private simulate(dt: number) {
    const s = this.s; this.acc += dt; let n = Math.min(14, Math.floor(this.acc / DT)); this.acc = Math.min(this.acc - n * DT, DT);
    while (n-- > 0) {
      s.players.forEach((e) => { if (!e.auto) { if (s.over && s.def.segment) { e.v.controls.throttle = 0; e.v.controls.brake = 0.8; } else this.host.input.drive(e.def.player!, e.v, DT); } });
      if (n === 0) s.cars.forEach((e, i) => poseOf(e.v, this.prev[i])); s.step(); if (n === 0) s.cars.forEach((e, i) => poseOf(e.v, this.cur[i]));
      this.recT -= DT; if (this.recT <= 0 && this.phase !== 'results') { this.recT += 1 / Recorder.RATE; this.rec.capture(s.cars.map((e) => e.v)); }
      const p0 = s.players[0]; if (p0 && !p0.finished) this.dist += Math.abs(p0.v.speed) * DT; if (s.def.mode === 'trial' && p0 && p0.progress > 0) this.ghostRec.add(DT, p0.v);
      if (s.events.length) this.events();
    }
  }
  private events() {
    const s = this.s, snd = this.host.sound;
    for (const ev of s.events.splice(0)) {
      const pi = 'e' in ev && ev.e.def.player !== undefined ? s.players.indexOf(ev.e) : -1, hud = this.huds[pi];
      if (ev.type === 'light') { this.huds.forEach((q) => q.light(ev.n)); snd.beep(false); } else if (ev.type === 'go') { this.huds.forEach((q) => q.go()); snd.beep(true); }
      else if (ev.type === 'hit') { const p = this.cur[ev.e.index]; if (ev.speed > 2.4) this.view.sparks(p, Math.min(14, 3 + ev.speed)); if (pi >= 0) { this.cams[pi].bump(ev.speed * 0.09); this.host.input.rumble(ev.e.def.player!, ev.speed * 0.1, ev.speed * 0.05, 180); snd.hit(ev.speed, 0); if (ev.speed > 2) this.hits++; } else snd.hit(ev.speed, this.cams.length ? this.cams[0].cam.position.distanceTo(p.pos) : 40); }
      else if (ev.type === 'lap' && hud) {
        const e = ev.e; if (s.def.mode === 'trial') { const valid = e.lastLapValid; if (valid && ev.time < this.bestValid) { this.bestValid = ev.time; const g = { car: e.def.car.id, color: e.def.color, time: ev.time, data: this.ghostRec.pack() }; if (!this.c.ghost || ev.time < this.c.ghost.time) { this.bestGhost = g; this.view.setGhost(e.def.car, e.def.color); this.ghostPlay = new GhostPlayer(g); this.host.onGhost?.(g); } } this.ghostRec.reset(); hud.say(fmtTime(ev.time), !valid ? 'Left the track: does not count' : ev.best ? 'Best lap' : '', 3); }
        else if (e.lap < s.def.laps) hud.say(e.lap === s.def.laps - 1 ? 'Final lap' : `Lap ${e.lap + 1}`, `${fmtTime(ev.time)}${ev.best && e.laps.length > 1 ? '  Best lap' : ''}`, 2.6);
      } else if (ev.type === 'finish' && hud) { hud.say(s.def.segment ? fmtTime(ev.e.finishTime) : ev.e.position === 1 ? 'You win' : `Finished ${ordinal(ev.e.position)}`, '', 6); snd.finish(ev.e.position === 1 || !!s.def.segment); }
      else if (ev.type === 'fail' && hud) { hud.say('Test failed', ev.why, 6); snd.finish(false); } else if (ev.type === 'pit' && hud) snd.pit();
    }
  }
  private live(dt: number) {
    const s = this.s, u = clamp(this.acc / DT, 0, 1), v = this.view; s.cars.forEach((_, i) => mix(this.prev[i], this.cur[i], u, v.poses[i]));
    if (this.ghostPlay) { const e = s.cars[0], t = s.time - e.lapStart; v.showGhost(e.progress > 0 && this.ghostPlay.sample(t, this.ghostPose) ? this.ghostPose : null); }
    const cam0 = this.cams[0]?.cam.position; v.update(dt, (i, w) => { const c = s.cars[i], q = c.v.wheels[w]; if (!q.contact || dt === 0) return null; if (c.def.player === undefined && cam0 && cam0.distanceToSquared(c.v.pos) > 14400) return null; return { x: q.px, y: q.py, z: q.pz, surface: q.surface, skid: q.skid }; });
    if (this.phase === 'drive' && !this.paused && s.players.length && s.players.every((e) => e.finished)) { this.phase = 'finish'; this.endT = s.def.segment ? 1.6 : 3.4; this.director.cut(); }
    if (this.phase === 'finish' && (this.endT -= dt) <= 0) this.results();
    const over = this.phase !== 'drive' && this.cams.length < 2 && !s.def.segment; const R = this.rects();
    if (over || this.phase === 'results') { const i = s.players[0].index, p = v.poses[i]; this.director.update(dt, p, v.models[i], s.cars[i].v.hit.s, v.poses); s.players.forEach((e) => v.setCockpit(e.index, false)); v.racingLine(false, 0, 0, this.profiles[0]); v.render(this.director.cam, p, R[0], false); this.host.sound.update(dt, v.poses, i, this.director.cam, this.paused); }
    else {
      s.players.forEach((e, k) => {
        const p = v.poses[e.index], c = this.cams[k], rough = e.v.wheels.reduce((a, w) => a + (w.surface === 'grass' || w.surface === 'gravel' ? 0.5 : w.surface === 'kerb' ? 0.3 : 0), 0); c.back = this.host.input.lookBack(e.def.player!); c.update(Math.max(dt, 1e-4), p, v.models[e.index], rough, v.poses);
        s.players.forEach((o) => v.setCockpit(o.index, o === e && c.view === 'cockpit')); v.racingLine(this.host.line && !e.finished, e.v.hit.s, e.v.speed, this.profiles[k]); v.render(c.cam, p, R[k], this.cams.length > 1); this.huds[k].update(dt); this.huds[k].root.classList.toggle('cabin', c.view === 'cockpit' && !this.host.mph);
      });
      const e = s.players[0]; if (e) this.host.sound.update(dt, v.poses, e.index, this.cams[0].cam, this.paused, s.players[1]?.index, this.cams[0].view !== 'chase', e.v.wheels.some((w) => w.surface === 'grass' || w.surface === 'gravel'));
    }
    this.huds.forEach((q) => { const on = this.phase === 'drive' || this.phase === 'finish'; show(q.root, on); q.root.classList.toggle('done', this.phase === 'finish'); });
  }

  pause() {
    if (this.phase !== 'drive') return; if (this.paused) return this.resume(); this.paused = true; const { host } = this; host.input.driving = false;
    const el = (this.pauseEl = h('div.overlay', null, h('div.panel.pause', null, h('h2', null, 'Paused'), h('p', null, this.c.title), h('div.stack', null,
      h('button', { onclick: () => this.resume() }, 'Resume'), host.retry && h('button', { onclick: () => host.retry!() }, 'Restart'), h('button', { onclick: () => host.settings(() => {}) }, 'Settings'), h('button', { onclick: () => host.quit(this) }, this.c.quitLabel ?? 'Retire')),
      h('dl.keys', null, ...keyHelp(host.input.lastDevice === 'gamepad', this.cams.length > 1).flatMap(([k, t]) => [h('dt', null, k), h('dd', null, t)])))));
    this.root.append(el); host.focus.push({ el, back: () => this.resume() });
  }
  resume() { if (!this.pauseEl) return; this.host.focus.pop(this.pauseEl); this.pauseEl.remove(); this.pauseEl = null; this.paused = false; this.host.input.driving = true; }

  result(): RaceResult {
    const s = this.s, p = s.players[0], lead = s.order[0], order = s.order.map((e) => ({ index: e.index, name: e.def.name, time: e.totalTime, gap: e === lead ? null : e.finished && lead.finished ? e.totalTime - lead.totalTime : null, finished: e.finished, player: e.def.player }));
    return { order, position: p.position, best: p.best, time: p.finishTime, pass: s.result === 'pass', why: s.failWhy, bestValid: this.bestValid, ghost: this.bestGhost, clean: this.hits === 0, km: this.dist / 1000 };
  }
  private results() { this.phase = 'results'; this.host.input.driving = false; this.host.input.split = false; this.resultsEl = this.host.results(this.result(), this); this.root.append(this.resultsEl); this.host.focus.push({ el: this.resultsEl }); }

  startReplay() {
    if (this.rec.frames < 30 || !this.resultsEl) return; const { host } = this; host.focus.pop(this.resultsEl); this.resultsEl.hidden = true; this.phase = 'replay'; this.rt = 0; this.rSpeed = 1; this.rCam = 'director'; this.director.cut(); this.view.skids.clear(); this.view.showGhost(null);
    const name = h('strong'), cam = h('span'), time = h('span.t'), fill = h('i'), bar = h('div.scrub', null, fill), play = h('button', { onclick: () => { this.rSpeed = this.rSpeed ? 0 : 1; label(); } }, 'Pause');
    const cars = this.s.cars.length, label = () => { play.textContent = this.rSpeed ? 'Pause' : 'Play'; slow.textContent = this.rSpeed === 0.25 ? 'Normal speed' : 'Slow motion'; name.textContent = `${this.s.cars[this.rCar].def.name}, ${this.s.cars[this.rCar].def.car.name}`; cam.textContent = { director: 'Trackside', chase: 'Chase', bonnet: 'Bonnet', cockpit: 'Cockpit' }[this.rCam]; };
    const slow = h('button', { onclick: () => { this.rSpeed = this.rSpeed === 0.25 ? 1 : 0.25; label(); } }, 'Slow motion'), car = (d: number) => { this.rCar = (this.rCar + d + cars) % cars; this.replayCam.snap(); this.director.cut(); label(); }, seek = (d: number) => { this.rt = clamp(this.rt + d, 0, this.rec.duration); this.view.skids.clear(); this.replayCam.snap(); this.director.cut(); };
    bar.addEventListener('pointerdown', (e) => { const r = bar.getBoundingClientRect(); this.rt = ((e.clientX - r.left) / r.width) * this.rec.duration; seek(0); });
    const el = (this.replayBar = h('div.replay', null, h('div.info', null, name, cam, time), bar, h('div.row', null, play, slow, h('button', { onclick: () => seek(-10) }, 'Back 10 s'), h('button', { onclick: () => seek(10) }, 'Forward 10 s'), h('button', { onclick: () => { const all = ['director', ...VIEWS.filter((v) => v !== 'cockpit')] as const; this.rCam = all[(all.indexOf(this.rCam as 'director') + 1) % all.length]; this.replayCam.snap(); label(); } }, 'Change camera'), cars > 1 && h('button', { onclick: () => car(1) }, 'Next car'), h('button', { onclick: () => this.endReplay() }, 'Close'))));
    this.replayUi = (t) => { time.textContent = `${fmtTime(t).slice(0, -4)} / ${fmtTime(this.rec.duration).slice(0, -4)}`; fill.style.transform = `scaleX(${t / Math.max(0.01, this.rec.duration)})`; }; label(); this.root.append(el); host.focus.push({ el, back: () => this.endReplay(), prev: () => car(-1), next: () => car(1) }); this.resize();
  }
  private replayUi: (t: number) => void = () => {}; private replayCam!: DriveCamera;
  private endReplay() { if (!this.replayBar) return; this.host.focus.pop(this.replayBar); this.replayBar.remove(); this.replayBar = null; this.resultsEl!.hidden = false; this.phase = 'results'; this.view.skids.clear(); this.host.focus.push({ el: this.resultsEl! }); }
  private replayFrame(dt: number) {
    const v = this.view, adv = dt * this.rSpeed; this.rt += adv; if (this.rt >= this.rec.duration) { this.rt = this.rec.duration; if (this.rSpeed) { this.rSpeed = 0; this.replayBar!.querySelector('button')!.textContent = 'Play'; } } else if (this.rSpeed && this.rt <= 0) this.rt = 0;
    if (this.rSpeed && this.rt >= this.rec.duration - 0.02) this.rt = 0; v.poses.forEach((p, i) => this.rec.sample(this.rt, i, p));
    v.update(adv, (i, w) => { const p = v.poses[i]; if (adv === 0 || (i !== this.rCar && p.pos.distanceToSquared(v.poses[this.rCar].pos) > 4900)) return null; const m = v.models[i], e = m.wheels[w].matrixWorld.elements, q = this.c.track.query(e[12], e[14], this.hint[i * 4 + w] ?? -1, HIT); this.hint[i * 4 + w] = q.i; return { x: e[12], y: q.y, z: e[14], surface: q.surface, skid: p.skid[w] }; });
    const p = v.poses[this.rCar], m = v.models[this.rCar]; let cam = this.replayCam.cam; v.racingLine(false, 0, 0, this.profiles[0]);
    if (this.rCam === 'director') { this.director.update(adv, p, m, this.c.track.query(p.pos.x, p.pos.z, this.hint[900] ?? -1, HIT).s, v.poses); this.hint[900] = HIT.i; cam = this.director.cam; } else { this.replayCam.view = this.rCam; this.replayCam.update(Math.max(adv, 1e-4), p, m, 0, v.poses); }
    v.render(cam, p, this.rects()[0], false); this.replayUi(this.rt); this.host.sound.update(dt, v.poses, this.rCar, cam, this.rSpeed === 0, undefined, false, false, this.rSpeed);
  }
  private hint: number[] = [];
  dispose() { this.dead = true; for (const el of [this.pauseEl, this.resultsEl, this.replayBar]) if (el) this.host.focus.pop(el); this.root.remove(); this.life.dispose(); this.view.dispose(); this.host.input.driving = false; this.host.input.split = false; this.host.sound.stopRace(); }
}
const HIT = { y: 0, nx: 0, ny: 1, nz: 0, surface: 'asphalt' as const, s: 0, d: 0, i: 0, t: 0 } as import('../track/track').SurfaceHit;
export const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));
export function keyHelp(pad: boolean, two: boolean): [string, string][] {
  if (pad && !two) return [['RT / LT', 'Accelerate, brake'], ['Left stick', 'Steer'], ['A', 'Handbrake'], ['RB / LB', 'Shift up, down'], ['Y', 'Camera'], ['R3', 'Look back'], ['Back', 'Reset to track']];
  return two ? [['W A S D', 'Player 1 drives'], ['Space, E, Q', 'Handbrake, shifts'], ['Arrow keys', 'Player 2 drives'], ['/ . ,', 'Handbrake, shifts'], ['C, M', 'Cameras']] : [['Arrows or WASD', 'Drive'], ['Space', 'Handbrake'], ['E, Q', 'Shift up, down'], ['C', 'Camera'], ['B', 'Look back'], ['R', 'Reset to track']];
}
function mix(a: Pose, b: Pose, u: number, o: Pose) {
  if (a.pos.distanceToSquared(b.pos) > 9) u = 1; o.pos.lerpVectors(a.pos, b.pos, u); o.q.copy(a.q).slerp(b.q, u); o.vel.copy(b.vel); o.steer = lerp(a.steer, b.steer, u); o.spin = lerp(a.spin, b.spin, u); for (let i = 0; i < 4; i++) { o.comp[i] = lerp(a.comp[i], b.comp[i], u); o.skid[i] = b.skid[i]; } o.brake = b.brake; o.throttle = b.throttle; o.rpm = lerp(a.rpm, b.rpm, u); o.speed = b.speed; o.gear = b.gear;
}
