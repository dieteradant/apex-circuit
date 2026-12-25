import * as THREE from 'three';
import type { Pose } from '../../race/replay';
import type { Entrant } from '../../race/session';
import { loopDelta } from '../../core/math';
import { PIT_GAP, PIT_W } from '../../track/track';
import type { CarModel } from '../carModel';
import { people } from '../peopleFile';
import { bodies, dress, type Who } from './structuresPeople';
import type { Stage } from './stage';

/** Everybody at one stop: who; side (1 = towards the garages) and at which wheel or end he works; m away from the car's side or end, and m further forward; early: is there before the car comes. */
const TEAM: { name: string; side: number; at: 'front' | 'rear' | 'nose' | 'tail'; out: number; on: number; early: boolean }[] = [
  { name: 'pgun', side: 1, at: 'front', out: 0.86, on: 0, early: true }, { name: 'pgun', side: 1, at: 'rear', out: 0.86, on: 0, early: true }, { name: 'pwheel', side: 1, at: 'front', out: 1.15, on: -0.85, early: true }, { name: 'pwheel', side: 1, at: 'rear', out: 1.15, on: 0.85, early: true },
  { name: 'pgun', side: -1, at: 'front', out: 0.86, on: 0, early: false }, { name: 'pgun', side: -1, at: 'rear', out: 0.86, on: 0, early: false }, { name: 'pjack', side: 0, at: 'tail', out: 1.36, on: 0, early: false }, { name: 'pboard', side: 1, at: 'nose', out: 0.75, on: 0.5, early: true }], STOPS = 3;

/**
 * Mechanics who change the wheels. They belong to the crowd's shapes and cost no draw of their own. Everything is told from how the cars move, so it is the same in a replay:
 * the garage side waits where a rival is about to stop, the others come once a car stands in the boxes, and they are gone when it pulls away.
 */
export function crews(S: Stage, who: Who[], skin: (seed: number) => number) {
  const c = people(); if (!c) return; const t = S.t, { from, to, side } = t.pit, base = who.length, list = [...who];
  if (Math.abs(loopDelta(to, from, t.length)) > 30) for (let k = 0; k < STOPS * TEAM.length; k++) { const m = TEAM[k % TEAM.length], fig = c.far.list.findIndex((q) => q.name === m.name); list.push({ x: 0, y: -99, z: 0, yaw: 0, size: 0.97 + ((k * 0.377) % 1) * 0.07, fig: Math.max(fig, 0), top: 0x9c2228, bottom: 0x1a1c20, ao: 1, lamp: S.time === 'night' ? 0.1 : 0, seed: (k * 0.618) % 1, flip: k % 3 === 1, here: 0 }); }
  const b = bodies(S, list, skin); if (!b || list.length === base) return; const slots = Array.from({ length: STOPS }, (_, k) => ({ car: -1, first: base + k * TEAM.length, stood: false, gone: 0, x: 0, z: 0 })), I0 = Math.floor(from / t.ds), N = Math.ceil((((to - from) % t.length) + t.length) % t.length / t.ds);
  const F = new THREE.Vector3(), ahead = (m: CarModel) => F.set(0, 0, 1).applyQuaternion(m.root.quaternion).setY(0).normalize();
  /** The place on the lap of a spot in the strip of the boxes, at least `min` metres from the road; else -1. */
  const boxed = (x: number, z: number, min: number) => { let best = 1e9, i = 0; for (let k = 0; k <= N; k += 2) { const j = (I0 + k) % t.n, d = (t.x[j] - x) ** 2 + (t.z[j] - z) ** 2; if (d < best) { best = d; i = j; } } const d = (x - t.x[i]) * t.lx[i] + (z - t.z[i]) * t.lz[i], e = d * side - t.half[i]; return e > min && t.inPitBox(i * t.ds, d) ? i : -1; };
  S.stops = (dt: number, cars: CarModel[], poses: Pose[], who: Entrant[]) => {
    cars.forEach((m, i) => {
      const v = Math.hypot(poses[i].vel.x, poses[i].vel.z); if (v > 9 || slots.some((s) => s.car === i)) return; const early = who[i].auto && poses[i].brake > 0.05; if (v > 0.5 && !early) return;
      const f = ahead(m), d = v > 0.5 ? (v * v) / 6 + 0.3 : 0, x = m.root.position.x + f.x * d, z = m.root.position.z + f.z * d; if (boxed(x, z, PIT_GAP + (v > 0.5 ? PIT_W * 0.5 : 0.6)) < 0) return; // where he will come to a halt, see driver.ts
      const s = slots.find((q) => q.car < 0); if (!s) return; s.car = i; s.stood = false; s.gone = 0; s.x = x; s.z = z; const col = new THREE.Color(who[i].def.color).getHex(); for (let k = 0; k < TEAM.length; k++) { list[s.first + k].top = col; dress(b.tints, c, list, s.first + k, skin, S.q.level); } b.tints.needsUpdate = true;
    });
    for (const s of slots) {
      if (s.car < 0) continue; const m = cars[s.car], p = poses[s.car], v = Math.hypot(p.vel.x, p.vel.z), r = m.root, { x: fx, z: fz } = ahead(m), lx = fz, lz = -fx, i = boxed(s.x, s.z, PIT_GAP), j = Math.max(i, 0), g = Math.sign(side * (t.lx[j] * lx + t.lz[j] * lz)) || 1, still = v < 0.5;
      if (still) s.stood = true; const far = Math.hypot(r.position.x - s.x, r.position.z - s.z); if (s.stood ? !still : far > 40) s.gone += dt; if (still) { const k = far > 0.7 ? 1 : 1 - Math.exp(-dt * 5); s.x += (r.position.x - s.x) * k; s.z += (r.position.z - s.z) * k; }
      const over = s.gone > (s.stood ? 1.6 : 0); let left = 0;
      TEAM.forEach((q, k) => {
        const n = s.first + k, w = list[n], hold = q.side > 0 && q.at !== 'nose', want = over || (s.gone > 0 && !hold) || (!s.stood && !q.early) ? 0 : 1, was = w.here!; w.here = Math.max(0, Math.min(1, was + Math.sign(want - was) * dt * 3.5)); if (Math.abs(want - w.here) < 0.02) w.here = want; left += w.here;
        if (!s.gone) { // they turn to the car as it stands
          const W = Math.abs(m.wheels[0].position.x) + 0.1, z = q.at === 'front' ? m.wheels[0].position.z : q.at === 'rear' ? m.wheels[2].position.z : (m.length / 2) * (q.at === 'nose' ? 1 : -1), a = q.side * g * (W + q.out), on = q.at === 'tail' ? z - q.out : z + q.on, yaw = Math.atan2(fx, fz); w.x = s.x + lx * a + fx * on; w.z = s.z + lz * a + fz * on; w.y = t.heightAt(j, (w.x - t.x[j]) * t.lx[j] + (w.z - t.z[j]) * t.lz[j]) + t.slope[j] * ((w.x - t.x[j]) * t.tx[j] + (w.z - t.z[j]) * t.tz[j]) + 0.03; w.yaw = q.at === 'tail' ? yaw : q.at === 'nose' ? yaw + Math.PI + 0.5 * a : Math.atan2(-Math.sign(a) * lx, -Math.sign(a) * lz); b.stand(n);
        }
        if (w.here !== was) { (b.tints.image.data as unknown as Float32Array)[(n * 7 + 6) * 4 + 3] = w.here; b.tints.needsUpdate = true; }
      });
      if (!left && s.gone) s.car = -1;
    }
  };
}
