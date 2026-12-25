import { Track } from '../src/track/track'; import { TRACKS } from '../src/data/tracks'; import { CARS } from '../src/data/cars';
import { Session } from '../src/race/session'; import { performanceRating } from '../src/physics/params'; import { fmtTime } from '../src/core/math';
const [, , track = 'alder-park', laps = '3', lo = '330', hi = '400', wet = '', n = '12', wear = '1'] = process.argv;
const def = TRACKS.find((t) => t.id === track.split(':')[0])!, t = new Track(def, track.endsWith(':r'));
const pool = CARS.filter((c) => { const p = performanceRating(c); return p >= +lo && p <= +hi; });
const s = new Session({ track: t, weather: wet === 'wet' ? 'wet' : 'dry', laps: +laps, mode: 'race', pits: true, wearScale: +wear, entrants: Array.from({ length: +n }, (_, i) => ({ name: `D${i}`, car: pool[i % pool.length], color: '#fff', level: i / 11 })) });
const T0 = performance.now(), C0 = process.cpuUsage(); let hits = 0, resets = 0, swaps = 0, off = 0, prev = s.order.map((e) => e.index).join();
while (!s.over && s.time < 1500) { s.step(); for (const e of s.events) if (e.type === 'hit') hits++; s.events.length = 0; for (const e of s.cars) { if (e.resetT > 2.49) resets++; if (e.offTime > 0) off++; } const o = s.order.map((e) => e.index).join(); if (o !== prev) { swaps++; prev = o; } }
console.log(t.key, 'sim', s.time.toFixed(0), 's in', ((performance.now() - T0) / 1000).toFixed(1), 's; cpu-us/step', (process.cpuUsage(C0).user / (s.clock * 120)).toFixed(0), 'hits', hits, 'resets', resets, 'swaps', swaps, 'offtrack car-s', (off / 120).toFixed(0));
for (const e of s.order) console.log(e.position, e.def.car.id.padEnd(30), 'lvl', e.def.level!.toFixed(2), 'grid', e.index + 1, e.finished ? fmtTime(e.finishTime) : 'DNF ' + e.progress.toFixed(0), 'best', fmtTime(e.best), 'pits', e.pitStops, 'wear', Math.max(...e.v.wheels.map((w) => w.wear)).toFixed(2));
