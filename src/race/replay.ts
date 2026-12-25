import { Quaternion, Vector3 } from 'three';
import type { Vehicle } from '../physics/vehicle';

/** Everything the renderer and audio need to show one car at one moment. */
export interface Pose { pos: Vector3; q: Quaternion; vel: Vector3; steer: number; spin: number; comp: number[]; brake: number; throttle: number; rpm: number; speed: number; skid: number[]; gear: number }
export const newPose = (): Pose => ({ pos: new Vector3(), q: new Quaternion(), vel: new Vector3(), steer: 0, spin: 0, comp: [0, 0, 0, 0], brake: 0, throttle: 0, rpm: 900, speed: 0, skid: [0, 0, 0, 0], gear: 1 });
export function poseOf(v: Vehicle, o: Pose): Pose {
  o.pos.copy(v.pos); o.q.copy(v.q); o.vel.copy(v.vel); o.steer = (v.wheels[0].steer + v.wheels[1].steer) / 2; o.brake = v.brakeOut; o.throttle = v.throttleOut; o.rpm = v.rpm; o.speed = v.speed; o.gear = v.gear;
  o.spin = v.wheels[2].angle; for (let i = 0; i < 4; i++) { o.comp[i] = v.wheels[i].visual; o.skid[i] = v.wheels[i].skid; } return o;
}
const F = 23;
/** Records the whole race at 30 Hz so it can be watched again from any camera. */
export class Recorder {
  static readonly RATE = 30; private chunks: Float32Array[] = []; frames = 0; private readonly CH = 900;
  constructor(readonly cars: number) {}
  get duration() { return Math.max(0, (this.frames - 1) / Recorder.RATE); }
  capture(vs: Vehicle[]) {
    if (this.frames >= 30 * 60 * 30) return; const c = Math.floor(this.frames / this.CH), f = this.frames % this.CH; if (!this.chunks[c]) this.chunks[c] = new Float32Array(this.CH * this.cars * F); const a = this.chunks[c];
    vs.forEach((v, i) => { const k = (f * this.cars + i) * F, w = v.wheels; a[k] = v.pos.x; a[k + 1] = v.pos.y; a[k + 2] = v.pos.z; a[k + 3] = v.q.x; a[k + 4] = v.q.y; a[k + 5] = v.q.z; a[k + 6] = v.q.w; a[k + 7] = (w[0].steer + w[1].steer) / 2; a[k + 8] = w[2].angle; for (let j = 0; j < 4; j++) { a[k + 9 + j] = w[j].visual; a[k + 13 + j] = w[j].skid; } a[k + 17] = v.brakeOut; a[k + 18] = v.throttleOut; a[k + 19] = v.rpm; a[k + 20] = v.speed; a[k + 21] = v.gear; a[k + 22] = 0; });
    this.frames++;
  }
  sample(t: number, car: number, o: Pose): Pose {
    const f = Math.min(Math.max(t * Recorder.RATE, 0), this.frames - 1.001), i = Math.floor(f), u = f - i, at = (n: number) => { const c = this.chunks[Math.floor(n / this.CH)], k = ((n % this.CH) * this.cars + car) * F; return [c, k] as const; }, [a, k] = at(i), [b, m] = at(Math.min(i + 1, this.frames - 1)), L = (j: number) => a[k + j] + (b[m + j] - a[k + j]) * u;
    o.pos.set(L(0), L(1), L(2)); o.q.set(a[k + 3], a[k + 4], a[k + 5], a[k + 6]); Q.set(b[m + 3], b[m + 4], b[m + 5], b[m + 6]); o.q.slerp(Q, u); o.vel.set(b[m] - a[k], b[m + 1] - a[k + 1], b[m + 2] - a[k + 2]).multiplyScalar(Recorder.RATE);
    if (o.vel.lengthSq() > 14400) { o.vel.set(0, 0, 0); o.pos.set(a[k], a[k + 1], a[k + 2]); } // a reset, not a movement
    o.steer = L(7); o.spin = L(8); for (let j = 0; j < 4; j++) { o.comp[j] = L(9 + j); o.skid[j] = L(13 + j); } o.brake = L(17); o.throttle = L(18); o.rpm = L(19); o.speed = L(20); o.gear = a[k + 21]; return o;
  }
}
const Q = new Quaternion();

/** Best-lap ghost: position and heading at 10 Hz, packed small enough for localStorage. */
export interface GhostData { car: string; color: string; time: number; data: string }
export class GhostRecorder {
  private d: number[] = []; private t = 0;
  reset() { this.d = []; this.t = 0; }
  add(dt: number, v: Vehicle) { this.t -= dt; if (this.t > 0) return; this.t += 0.1; if (this.d.length > 8 * 6000) return; const s = v.q.w < 0 ? -1 : 1; this.d.push(Math.round(v.pos.x * 8), Math.round(v.pos.y * 32), Math.round(v.pos.z * 8), Math.round(v.q.x * s * 32000), Math.round(v.q.y * s * 32000), Math.round(v.q.z * s * 32000)); }
  pack(): string { const b = new Uint8Array(Int16Array.from(this.d).buffer); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }
}
export class GhostPlayer {
  private a: Int16Array; readonly n: number;
  constructor(readonly g: GhostData) { const s = atob(g.data), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); this.a = new Int16Array(b.buffer); this.n = Math.floor(this.a.length / 6); }
  sample(t: number, o: Pose): boolean {
    const f = t * 10; if (f < 0 || f >= this.n - 1) return false; const i = Math.floor(f), u = f - i, a = this.a, k = i * 6, m = k + 6, q = (j: number, out: Quaternion) => { const x = a[j + 3] / 32000, y = a[j + 4] / 32000, z = a[j + 5] / 32000; return out.set(x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))); };
    o.pos.set(a[k] + (a[m] - a[k]) * u, 0, a[k + 2] + (a[m + 2] - a[k + 2]) * u).multiplyScalar(1 / 8); o.pos.y = (a[k + 1] + (a[m + 1] - a[k + 1]) * u) / 32; q(k, o.q); q(m, Q); o.q.slerp(Q, u);
    o.vel.set((a[m] - a[k]) / 0.8, 0, (a[m + 2] - a[k + 2]) / 0.8); o.speed = o.vel.length(); o.spin += o.speed * 0.05; return true;
  }
}
