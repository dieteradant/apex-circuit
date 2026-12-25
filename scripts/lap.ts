import { Track } from '../src/track/track';
import { TRACKS } from '../src/data/tracks';
import { CARS } from '../src/data/cars';
import { buildParams, performanceRating } from '../src/physics/params';
import { Vehicle } from '../src/physics/vehicle';
import { Driver } from '../src/ai/driver';
import { Rng } from '../src/core/math';

export function soloLap(car: string, track: Track, wet = 0, pace = 0.985, laps = 2, log: boolean | string = false) {
  const spec = CARS.find((c) => c.id === car)!, v = new Vehicle(buildParams(spec), track);
  v.place(track.length - 20, 0);
  const d = new Driver(v, track, { pace, consistency: 1, aggression: 0.5, reaction: 0 }, new Rng(1), wet);
  const self = { v, s: 0, d: 0, ds: 0, active: true };
  let t = 0, prev = v.hit.s, lap = -1, start = 0, off = 0, was = false, hits = 0, top = 0, resets = 0; const times: number[] = [], ring: string[] = []; let shown = 0;
  while (t < 900 && times.length < laps) {
    self.s = v.hit.s; self.d = v.hit.d;
    d.update(1 / 120, [], self, t); v.step(1 / 120, { wet }); t += 1 / 120;
    if (d.needsReset) { d.needsReset = false; resets++; v.place(v.hit.s, 0); }
    if (v.hit.surface !== 'asphalt') off += 1 / 120; if (v.impact > 1) hits++;
    top = Math.max(top, v.speed);
    if (prev > track.length * 0.8 && v.hit.s < track.length * 0.2) { if (lap >= 0) times.push(t - start); lap++; start = t; }
    prev = v.hit.s;
    if (log && Math.round(t * 120) % 36 === 0) ring.push([t.toFixed(1), v.hit.s.toFixed(0), v.hit.d.toFixed(1), (track.sample(track.line, v.hit.s) + d.offset).toFixed(1), (v.speed * 3.6).toFixed(0), (d.profile[v.hit.i] * 3.6).toFixed(0), v.gear, v.gLat.toFixed(2), v.gLon.toFixed(2), v.controls.steer.toFixed(2), v.throttleOut.toFixed(2), v.brakeOut.toFixed(2), v.wheels.map((w) => w.alpha.toFixed(1)).join('/'), v.wheels.map((w) => w.slip.toFixed(1)).join('/'), v.wheels.map((w) => (w.fz / 1000).toFixed(1)).join('/')].join(' '));
    if (log === 'all' as any && ring.length < 14 && Math.round(t * 120) % 36 === 0) console.log(ring[ring.length - 1], 'rpm', v.rpm.toFixed(0), 'w', v.wheels.map((w) => w.omega.toFixed(0)).join('/'));
    { const o = v.hit.surface === 'grass' || v.hit.surface === 'gravel'; if (log && o && !was && shown++ < 3) console.log('OFF\n' + ring.slice(-9).join('\n')); was = o; }
    if (!isFinite(v.pos.x)) return { times: [NaN], predicted: d.predicted, off, hits, top: top * 3.6, resets, v };
  }
  return { times, predicted: d.predicted, off, hits, top: top * 3.6, resets, v };
}
if (process.argv[1]?.match(/lap\.(ts|mjs)$/)) {
  const [, , car = CARS[0].id, track = 'alder-park', log] = process.argv;
  const def = TRACKS.find((t) => t.id === track)!, tr = new Track(def);
  console.log(def.name, tr.length.toFixed(0), 'm', 'minR', (1 / Math.max(...tr.kappa.map(Math.abs))).toFixed(0), 'line minR', (1 / Math.max(...tr.lineK.map(Math.abs))).toFixed(0), 'PR', performanceRating(CARS.find((c) => c.id === car)!), 'pit', tr.pit);
  const r = soloLap(car, tr, 0, 0.985, 2, log);
  console.log(track.padEnd(12), car.padEnd(28), r.times.map((x) => x.toFixed(2)), 'pred', r.predicted.toFixed(2), 'off', r.off.toFixed(1), 'hits', r.hits, 'top', r.top.toFixed(0), 'resets', r.resets, 'temp', r.v.wheels.map((w) => w.temp.toFixed(0)), 'wear', r.v.wheels.map((w) => w.wear.toFixed(3)));
}
