import type { PerspectiveCamera, Vector3 } from 'three';
import { clamp, lerp, Rng } from '../core/math';
import type { CarSpec, EngineType } from '../data/types';
import type { Pose } from '../race/replay';
import { engineLoop } from './engineTone';

const LAYERS = [1400, 2800, 4800, 7600];
interface Layer { src: AudioBufferSourceNode; g: GainNode; rpm: number; load: boolean }
interface Voice { layers: Layer[]; lp: BiquadFilterNode; out: GainNode; car: CarSpec }
interface Rival { src: AudioBufferSourceNode; g: GainNode; pan: StereoPannerNode; lp: BiquadFilterNode; car: number; type: EngineType | null }
export interface Volumes { master: number; engine: number; effects: number }

/** All sound is synthesised at run time. Nothing plays until the first key press or click, as browsers require. */
export class Sound {
  private ctx: AudioContext | null = null; private master!: GainNode; private eng!: GainNode; private fx!: GainNode; private buf = new Map<string, AudioBuffer>(); private noise!: AudioBuffer; private squealBuf!: AudioBuffer;
  private voice: Voice | null = null; private rivals: Rival[] = []; private wind!: { g: GainNode; f: BiquadFilterNode }; private squeal!: { g: GainNode; src: AudioBufferSourceNode }; private rough!: GainNode; private rain!: GainNode; private road!: GainNode; private turbo!: { g: GainNode; o: OscillatorNode };
  private cars: CarSpec[] | null = null; private wet = false; private load = 0; private prevGear = 1; private camPrev: { x: number; y: number; z: number } | null = null; vol: Volumes = { master: 0.8, engine: 0.8, effects: 0.8 }; private lastPop = 0; private duck = 1;
  constructor() { const go = () => { this.start(); void this.ctx?.resume(); }; addEventListener('pointerdown', go); addEventListener('keydown', go); document.addEventListener('visibilitychange', () => { if (document.hidden) void this.ctx?.suspend(); else if (this.ctx) void this.ctx.resume(); }); }
  private start() {
    if (this.ctx) return; const c = (this.ctx = new AudioContext()); this.master = c.createGain(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; this.master.connect(comp).connect(c.destination); this.eng = c.createGain(); this.eng.connect(this.master); this.fx = c.createGain(); this.fx.connect(this.master); this.volumes(this.vol);
    const rng = new Rng(5), n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = rng.range(-1, 1);
    this.squealBuf = c.createBuffer(1, n, c.sampleRate); const q = this.squealBuf.getChannelData(0); let ph = 0, w = 0; for (let i = 0; i < n; i++) { w += (rng.range(-1, 1) - w) * 0.012; ph += (Math.PI * 2 * (690 + w * 900)) / c.sampleRate; const fade = Math.min(1, i / 900, (n - i) / 900); q[i] = (Math.sin(ph) * 0.5 + Math.sin(ph * 2.02) * 0.3 + Math.sin(ph * 3.1) * 0.16 + w * 1.6) * 0.5 * fade; }
    const loop = (type: BiquadFilterType, f: number, Q: number) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(this.fx); s.start(); return { g, f: b }; };
    this.wind = loop('bandpass', 500, 0.5); this.rough = loop('lowpass', 210, 0.8).g; this.rain = loop('highpass', 2600, 0.3).g; this.road = loop('lowpass', 480, 0.4).g; const s = c.createBufferSource(); s.buffer = this.squealBuf; s.loop = true; const g = c.createGain(); g.gain.value = 0; s.connect(g).connect(this.fx); s.start(); this.squeal = { g, src: s };
    const o = c.createOscillator(); o.type = 'sine'; const tg = c.createGain(); tg.gain.value = 0; o.connect(tg).connect(this.eng); o.start(); this.turbo = { g: tg, o }; if (this.cars) this.build();
  }
  volumes(v: Volumes) { this.vol = v; if (!this.ctx) return; this.master.gain.value = v.master * 0.9; this.eng.gain.value = v.engine; this.fx.gain.value = v.effects; }
  private loop(type: EngineType, rpm: number, load: boolean) { const k = type + rpm + load; let b = this.buf.get(k); if (!b) { const d = engineLoop(type, rpm, load, this.ctx!.sampleRate); b = this.ctx!.createBuffer(1, d.length, this.ctx!.sampleRate); b.copyToChannel(d, 0); this.buf.set(k, b); } return b; }
  private makeVoice(car: CarSpec): Voice {
    const c = this.ctx!, lp = c.createBiquadFilter(), out = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 2000; out.gain.value = 0; lp.connect(out).connect(this.eng);
    const layers: Layer[] = []; for (const rpm of LAYERS) for (const load of [true, false]) { const src = c.createBufferSource(); src.buffer = this.loop(car.engine, rpm, load); src.loop = true; const g = c.createGain(); g.gain.value = 0; src.connect(g).connect(lp); src.start(); layers.push({ src, g, rpm, load }); } return { layers, lp, out, car };
  }
  private killVoice() { this.voice?.layers.forEach((l) => l.src.stop()); this.voice?.out.disconnect(); this.voice = null; this.rivals.forEach((r) => { r.src.stop(); r.g.disconnect(); }); this.rivals = []; }
  /** Called behind the loading screen, so every loop the race needs is synthesised before the lights. */
  race(cars: CarSpec[], wet: boolean, players: number[] = []) { this.cars = cars; this.wet = wet; this.camPrev = null; if (!this.ctx) return; for (const i of players) for (const rpm of LAYERS) for (const load of [true, false]) this.loop(cars[i].engine, rpm, load); for (const c of cars) this.loop(c.engine, 4800, true); this.build(); }
  private build() { this.killVoice(); this.focusCar = -1; }
  private focusCar = -1;
  stopRace() { this.cars = null; if (!this.ctx) return; this.killVoice(); for (const g of [this.wind.g, this.squeal.g, this.rough, this.rain, this.road, this.turbo.g]) g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); }

  update(_dt: number, poses: Pose[], focus: number, cam: PerspectiveCamera, paused: boolean, second?: number, interior = false, offroad = false, rate = 1) {
    const c = this.ctx; if (!c || !this.cars || c.state !== 'running') return; const t = c.currentTime, set = (p: AudioParam, v: number, k = 0.03) => p.setTargetAtTime(v, t, k), p = poses[focus], car = this.cars[focus];
    if (this.focusCar !== focus) { if (this.voice) { this.voice.layers.forEach((l) => l.src.stop()); this.voice.out.disconnect(); } this.voice = this.makeVoice(car); this.focusCar = focus; }
    const V = this.voice!, on = paused ? 0 : 1, el = car.engine === 'electric', sp = Math.abs(p.speed), dCam = cam.position.distanceTo(p.pos), near = 1 / (1 + Math.max(0, dCam - 8) / 14);
    this.load = lerp(this.load, p.throttle, 0.25); const rpm = clamp(p.rpm, el ? 60 : 500, 14000) * rate, dop = this.doppler(cam.position, p), pitch = rpm * dop; let hi = LAYERS.findIndex((r) => r > pitch); if (hi < 0) hi = LAYERS.length; const lo = hi - 1, u = lo < 0 ? 1 : hi >= LAYERS.length ? 0 : (Math.log(pitch) - Math.log(LAYERS[lo])) / (Math.log(LAYERS[hi]) - Math.log(LAYERS[lo]));
    V.layers.forEach((l, i) => { const k = Math.floor(i / 2), w = k === lo ? Math.cos((u * Math.PI) / 2) : k === hi ? Math.sin((u * Math.PI) / 2) : 0; l.src.playbackRate.setTargetAtTime(clamp(pitch / l.rpm, 0.05, 4), t, 0.015); set(l.g.gain, w * (l.load ? Math.sqrt(this.load) : Math.sqrt(1 - this.load) * 0.72), 0.02); });
    const rel = clamp(p.rpm / car.redline, 0, 1.05); set(V.out.gain, on * near * (el ? 0.12 + rel * 0.2 : 0.22 + rel * 0.3 + this.load * 0.16) * this.duck * (interior ? 0.85 : 1)); set(V.lp.frequency, (interior ? 900 : 1500) + rel * (interior ? 2600 : 5200) + this.load * (interior ? 1200 : 3600));
    if (car.aspiration === 'Turbo' || car.aspiration === 'Super') { set(this.turbo.o.frequency, car.aspiration === 'Super' ? 700 + rel * 4200 : 2600 + rel * 5200 * this.load); set(this.turbo.g.gain, on * near * this.load * rel * (car.aspiration === 'Super' ? 0.03 : 0.013), 0.12); } else set(this.turbo.g.gain, 0);
    if (p.gear !== this.prevGear) { if (!el && !paused && p.gear > this.prevGear && this.load > 0.6 && car.power > 220) this.pop(0.16 * near); this.duck = 0.55; this.prevGear = p.gear; } this.duck = Math.min(1, this.duck + 0.07);
    if (!el && !paused && this.load < 0.1 && rel > 0.62 && car.power > 330 && t - this.lastPop > 0.09 && Math.random() < 0.1) { this.lastPop = t; this.pop(0.1 * near); }
    const w2 = clamp(sp / 80, 0, 1.2); set(this.wind.g.gain, on * w2 * w2 * (interior ? 0.16 : 0.24) * near, 0.08); set(this.wind.f.frequency, 350 + w2 * 900, 0.1); set(this.road.gain, on * clamp(sp / 45, 0, 1) * (this.wet ? 0.26 : 0.14) * near, 0.08); set(this.rough.gain, on * (offroad ? clamp(sp / 18, 0, 1) * 0.75 : 0), 0.04); set(this.rain.gain, on * (this.wet ? 0.045 : 0), 0.2);
    let sk = 0; for (let i = 0; i < 4; i++) sk = Math.max(sk, p.skid[i]); set(this.squeal.g.gain, on * (offroad ? 0 : clamp((sk - 0.12) * 1.3, 0, 1)) * (this.wet ? 0.07 : 0.22) * near, 0.04); this.squeal.src.playbackRate.setTargetAtTime((0.82 + sk * 0.25 + clamp(sp / 200, 0, 0.2)) * Math.max(0.4, rate), t, 0.05);
    this.others(poses, focus, cam, on, second, rate); this.camPrev = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
  }
  private doppler(cam: Vector3, p: Pose) { const dx = p.pos.x - cam.x, dz = p.pos.z - cam.z, d = Math.hypot(dx, dz); if (d < 14) return 1; const v = (p.vel.x * dx + p.vel.z * dz) / d; return clamp(343 / (343 + v), 0.8, 1.28); }
  private others(poses: Pose[], focus: number, cam: PerspectiveCamera, on: number, second: number | undefined, rate: number) {
    const c = this.ctx!, t = c.currentTime, N = Math.min(4, poses.length - 1), near = poses.map((p, i) => ({ i, d: i === second ? 0 : p.pos.distanceTo(cam.position) })).filter((q) => q.i !== focus).sort((a, b) => a.d - b.d).slice(0, N), e = cam.matrixWorld.elements;
    while (this.rivals.length < N) { const g = c.createGain(), pan = c.createStereoPanner(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; g.gain.value = 0; lp.connect(pan).connect(g).connect(this.eng); const src = c.createBufferSource(); this.rivals.push({ src, g, pan, lp, car: -1, type: null }); src.start(); }
    const free = this.rivals.filter((r) => !near.some((q) => q.i === r.car)); // keep a voice on the same car while it stays close
    for (const q of near) { let r = this.rivals.find((x) => x.car === q.i); if (!r) { r = free.pop(); if (!r) continue; r.car = q.i; const type = this.cars![q.i].engine; r.src.stop(); r.src = c.createBufferSource(); r.src.buffer = this.loop(type, 4800, true); r.src.loop = true; r.src.connect(r.lp); r.src.start(); r.type = type; r.g.gain.cancelScheduledValues(t); r.g.gain.value = 0; }
      const p = poses[q.i], dx = p.pos.x - cam.position.x, dz = p.pos.z - cam.position.z, side = dx * e[0] + dz * e[2]; r.src.playbackRate.setTargetAtTime(clamp((p.rpm * rate * this.doppler(cam.position, p)) / 4800, 0.08, 3), t, 0.03); r.pan.pan.setTargetAtTime(clamp(side / Math.max(6, q.d), -0.85, 0.85), t, 0.05); r.lp.frequency.setTargetAtTime(clamp(9000 - q.d * 90, 700, 9000), t, 0.05); r.g.gain.setTargetAtTime((on * (0.12 + p.throttle * 0.13)) / (1 + (q.d / 13) ** 1.6), t, 0.05); }
  }
  private burst(f: number, q: number, g: number, dur: number, type: BiquadFilterType = 'bandpass', dest = this.fx) { const c = this.ctx; if (!c || c.state !== 'running') return; const s = c.createBufferSource(), b = c.createBiquadFilter(), a = c.createGain(), t = c.currentTime; s.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(b).connect(a).connect(dest); s.start(t, Math.random() * 1.5, dur + 0.02); }
  private tone(f: number, g: number, dur: number, type: OscillatorType = 'sine', at = 0, to = f) { const c = this.ctx; if (!c || c.state !== 'running') return; const o = c.createOscillator(), a = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + dur); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.006); a.gain.exponentialRampToValueAtTime(0.0006, t + dur); o.connect(a).connect(this.fx); o.start(t); o.stop(t + dur + 0.02); }
  private pop(g: number) { this.burst(420 + Math.random() * 500, 1.1, g, 0.07, 'bandpass', this.eng); }
  hit(speed: number, dist: number) { const g = clamp(speed / 9, 0.04, 1) / (1 + dist / 12); if (g < 0.02) return; this.burst(900, 0.6, g * 0.8, 0.12 + g * 0.15); this.burst(160, 0.7, g, 0.2, 'lowpass'); this.tone(95, g * 0.6, 0.16, 'triangle', 0, 45); }
  beep(go: boolean) { this.tone(go ? 1180 : 590, 0.22, go ? 0.55 : 0.22, 'triangle'); }
  finish(good: boolean) { (good ? [523, 659, 784, 1047] : [440, 370]).forEach((f, i) => this.tone(f, 0.14, 0.4, 'triangle', i * 0.11)); }
  pit() { for (let i = 0; i < 4; i++) setTimeout(() => this.burst(2600, 6, 0.3, 0.32), 500 + i * 900); }
  tick() { this.burst(2300, 3, 0.05, 0.025); } select() { this.burst(1500, 2.2, 0.11, 0.045); this.tone(210, 0.07, 0.06, 'sine'); } backSound() { this.burst(850, 2, 0.08, 0.05); } cash() { this.tone(880, 0.08, 0.14, 'triangle'); this.tone(1318, 0.08, 0.26, 'triangle', 0.07); }
  /** Blip in the showroom when a car is chosen. */
  rev(car: CarSpec) { const c = this.ctx; if (!c || c.state !== 'running' || this.cars) return; const s = c.createBufferSource(), g = c.createGain(), t = c.currentTime, el = car.engine === 'electric', R = car.redline; s.buffer = this.loop(car.engine, 2800, true); s.loop = true; const r = s.playbackRate; r.setValueAtTime((el ? 300 : 900) / 2800, t); r.linearRampToValueAtTime((R * 0.62) / 2800, t + 0.32); r.exponentialRampToValueAtTime((el ? 300 : 900) / 2800, t + 1.3); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(el ? 0.08 : 0.22, t + 0.08); g.gain.linearRampToValueAtTime(0.09, t + 1); g.gain.linearRampToValueAtTime(0, t + 1.5); s.connect(g).connect(this.eng); s.start(); s.stop(t + 1.55); }
}
